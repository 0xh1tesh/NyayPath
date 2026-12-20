export type BridgeRole = "client" | "lawyer";
export type BridgeEvent =
  "invite" | "accept" | "request" | "provide" | "publish" | "draft" | "approve";
export type BridgeEvents = readonly BridgeEvent[];

export function advanceBridge(
  history: BridgeEvents,
  role: BridgeRole,
  event: BridgeEvent,
): BridgeEvents {
  const previous = history.at(-1);
  if (event === "invite" && !previous && role === "client")
    return [...history, event];
  if (event === "accept" && previous === "invite" && role === "lawyer")
    return [...history, event];
  if (event === "request" && previous === "accept" && role === "lawyer")
    return [...history, event];
  if (event === "provide" && previous === "request" && role === "client")
    return [...history, event];
  if (event === "publish" && previous === "provide" && role === "lawyer")
    return [...history, event];
  if (event === "draft" && previous === "publish" && role === "lawyer")
    return [...history, event];
  if (event === "approve" && previous === "draft" && role === "client")
    return [...history, event];
  return history;
}
