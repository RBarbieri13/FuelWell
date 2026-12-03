// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

type Listener = (value: number) => void;

function createSource() {
  const listeners = new Map<string, Set<Listener>>();
  return {
    subscribe(channel: string, listener: Listener) {
      const set = listeners.get(channel) ?? new Set<Listener>();
      set.add(listener);
      listeners.set(channel, set);
      return () => {
        set.delete(listener);
      };
    },
    emit(channel: string, value: number) {
      listeners.get(channel)?.forEach((listener) => listener(value));
    },
    count(channel: string) {
      return listeners.get(channel)?.size ?? 0;
    },
  };
}

type Source = ReturnType<typeof createSource>;
const SourceContext = createContext<Source | null>(null);

function useChannel(channel: string, onSubscribe: (channel: string) => void) {
  const source = useContext(SourceContext);
  const [value, setValue] = useState<number | null>(null);
  useEffect(() => {
    if (!source) return;
    onSubscribe(channel);
    return source.subscribe(channel, setValue);
  }, [source, channel, onSubscribe]);
  return value;
}

function harness() {
  const source = createSource();
  const onSubscribe = vi.fn();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <SourceContext.Provider value={source}>{children}</SourceContext.Provider>
  );
  return { source, onSubscribe, wrapper };
}

afterEach(() => {
  cleanup();
  sessionStorage.clear();
  localStorage.clear();
});

describe("DOM test harness", () => {
  it("runs the effect, re-renders on a state update, re-subscribes on a prop change and cleans up on unmount", () => {
    const { source, onSubscribe, wrapper } = harness();
    const { result, rerender, unmount } = renderHook(
      ({ channel }: { channel: string }) => useChannel(channel, onSubscribe),
      { wrapper, initialProps: { channel: "user-a" } },
    );

    expect(onSubscribe).toHaveBeenCalledTimes(1);
    expect(onSubscribe).toHaveBeenLastCalledWith("user-a");
    expect(source.count("user-a")).toBe(1);
    expect(result.current).toBeNull();

    act(() => source.emit("user-a", 7));
    expect(result.current).toBe(7);

    rerender({ channel: "user-b" });
    expect(onSubscribe).toHaveBeenCalledTimes(2);
    expect(onSubscribe).toHaveBeenLastCalledWith("user-b");
    expect(source.count("user-a")).toBe(0);
    expect(source.count("user-b")).toBe(1);

    act(() => source.emit("user-a", 99));
    expect(result.current).toBe(7);
    act(() => source.emit("user-b", 3));
    expect(result.current).toBe(3);

    unmount();
    expect(source.count("user-b")).toBe(0);
  });

  it("provides sessionStorage and localStorage and lets a test write to them", () => {
    expect(typeof window).toBe("object");
    sessionStorage.setItem("harness", "session");
    localStorage.setItem("harness", "local");
    expect(sessionStorage.getItem("harness")).toBe("session");
    expect(localStorage.getItem("harness")).toBe("local");
  });

  it("starts each test with empty storage", () => {
    expect(sessionStorage.length).toBe(0);
    expect(localStorage.length).toBe(0);
  });
});
