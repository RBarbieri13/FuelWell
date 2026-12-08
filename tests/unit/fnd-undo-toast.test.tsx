// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useUndoToast } from "@/components/ui/toast";

function Host({ name, onUndo, onExpire }: { name: string; onUndo: () => void; onExpire?: () => void }) {
  const { showUndo, undoToast } = useUndoToast();
  return (
    <div>
      <button type="button" onClick={() => showUndo(`${name} removed`, onUndo, { onExpire })}>
        remove {name}
      </button>
      {undoToast}
    </div>
  );
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("useUndoToast", () => {
  it("announces the message with an Undo button that restores", () => {
    const onUndo = vi.fn();
    render(<Host name="Oats" onUndo={onUndo} />);
    fireEvent.click(screen.getByText("remove Oats"));
    const status = screen.getByRole("status");
    expect(status.textContent).toContain("Oats removed");
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(onUndo).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("shows one at a time and expires the replaced one", () => {
    const expireA = vi.fn();
    render(
      <>
        <Host name="A" onUndo={vi.fn()} onExpire={expireA} />
        <Host name="B" onUndo={vi.fn()} />
      </>,
    );
    fireEvent.click(screen.getByText("remove A"));
    fireEvent.click(screen.getByText("remove B"));
    expect(screen.getAllByRole("status")).toHaveLength(1);
    expect(screen.getByRole("status").textContent).toContain("B removed");
    expect(expireA).toHaveBeenCalledTimes(1);
  });

  it("times out after the duration and pauses while hovered", () => {
    const onExpire = vi.fn();
    render(<Host name="Oats" onUndo={vi.fn()} onExpire={onExpire} />);
    fireEvent.click(screen.getByText("remove Oats"));
    fireEvent.pointerEnter(screen.getByRole("status"));
    act(() => void vi.advanceTimersByTime(10000));
    expect(onExpire).not.toHaveBeenCalled();
    fireEvent.pointerLeave(screen.getByRole("status"));
    act(() => void vi.advanceTimersByTime(5100));
    expect(onExpire).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("status")).toBeNull();
  });
});
