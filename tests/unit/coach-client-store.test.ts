import { afterEach, describe, expect, it, vi } from "vitest";
import { todayIsoDate } from "@/lib/fuelwell-data";
import { resolveCoachHistoryHydration } from "@/lib/coach/client-store";
import {
  clearCoachChatScope,
  getCoachChatScope,
  setCoachChatScope,
} from "@/lib/coach/chat-storage";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("coach client-store hydration", () => {
  it("treats signed-in empty server history as authoritative over stale local replay", () => {
    const result = resolveCoachHistoryHydration(
      {
        signedIn: true,
        userId: "user-b",
        conversationId: null,
        messages: [],
        hasMore: false,
        nextBefore: null,
      },
      {
        date: todayIsoDate(),
        conversationId: "stale-local-conversation",
        items: [
          {
            id: "chat-1",
            role: "assistant",
            text: "Leaked transcript",
            artifacts: [],
          },
        ],
      },
    );

    expect(result).toMatchObject({
      source: "server",
      scope: "user-b",
      conversationId: undefined,
      hasEarlier: false,
      nextBefore: null,
    });
    expect(result.items).toEqual([]);
  });

  it("keeps the authenticated storage scope after starting a new conversation", () => {
    setCoachChatScope("user-b");
    clearCoachChatScope(getCoachChatScope());
    expect(getCoachChatScope()).toBe("user-b");
  });
});

it("keeps mismatched history out of the active account", () => {
  const result = resolveCoachHistoryHydration({
    signedIn: true, userId: "a", conversationId: "old-thread",
    messages: [{ role: "user", content: "private test message", artifacts: [] }],
  }, null, "b");
  expect(result).toMatchObject({ source: "error", scope: "b", conversationId: undefined });
  expect(result.items.map(item => item.text)).not.toContain("private test message");
});
