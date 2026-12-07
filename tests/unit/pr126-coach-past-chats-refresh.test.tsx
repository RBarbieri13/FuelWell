// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { HistoryPane } from "@/components/coach/coach-side-panes";

// New chat archives the open conversation. The pane stays mounted, so it has to read the list
// again or the chat just left cannot be reopened until Coach is reloaded.
const chat = { id: "c1", startedAt: new Date().toISOString(), title: "Dinner ideas" };

const settle = async () => {
  await act(async () => {
    for (let i = 0; i < 10; i += 1) await Promise.resolve();
  });
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Coach past chats after New chat", () => {
  it("reads the list again when the list version moves, and shows the archived chat", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ conversations: [{ ...chat, active: true }] })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ conversations: [{ ...chat, active: false }] })));
    vi.stubGlobal("fetch", fetchMock);
    const props = { signedIn: true, currentTitle: "", openId: null, onOpen: () => {}, onNewChat: () => {} };

    const view = render(<HistoryPane {...props} listVersion={0} />);
    await settle();
    expect(screen.queryByText("Dinner ideas")).toBeNull();

    view.rerender(<HistoryPane {...props} listVersion={1} />);
    await settle();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(screen.getByText("Dinner ideas")).toBeTruthy();
  });
});
