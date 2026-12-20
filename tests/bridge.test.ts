import { describe, expect, it } from "vitest";
import {
  advanceBridge,
  type BridgeEvent,
  type BridgeEvents,
  type BridgeRole,
} from "../src/bridge";

describe("Bridge demo workflow", () => {
  const flow = [
    ["client", "invite"],
    ["lawyer", "accept"],
    ["lawyer", "request"],
    ["client", "provide"],
    ["lawyer", "publish"],
    ["lawyer", "draft"],
    ["client", "approve"],
  ] as const satisfies readonly (readonly [BridgeRole, BridgeEvent])[];

  it("requires each step in order and the expected role", () => {
    let history: BridgeEvents = [];
    for (const [index, [role, event]] of flow.entries()) {
      const wrongRole = role === "client" ? "lawyer" : "client";
      expect(advanceBridge(history, wrongRole, event)).toBe(history);
      for (const [laterRole, laterEvent] of flow.slice(index + 1)) {
        expect(advanceBridge(history, laterRole, laterEvent)).toBe(history);
      }
      history = advanceBridge(history, role, event);
      expect(history).toHaveLength(index + 1);
      expect(advanceBridge(history, role, event)).toBe(history);
    }
    expect(history).toEqual(flow.map(([, event]) => event));
  });
});
