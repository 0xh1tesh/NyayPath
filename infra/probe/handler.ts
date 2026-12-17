// No event data is echoed or logged. This function cannot evaluate a notice.
export async function handler(event: unknown) {
  if (
    typeof event !== "object" ||
    event === null ||
    !("kind" in event) ||
    event.kind !== "readiness"
  ) {
    throw new Error("Expected a readiness probe");
  }
  return { service: "nyaypath", stage: "foundation", inferenceEnabled: false };
}
