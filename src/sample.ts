import { assess, extract, samples, ids, type Update } from "./engine";
import type { State } from "./common";

export type Decision = ReturnType<typeof assess>;
export function evaluateSample(id: number): Decision {
  const { kind, data } = extract(samples[id].join("\n"));
  return assess(kind, data, {}, true, false, true);
}

// A user marking their own file fictional does not turn it into a server sample.
export function unchangedSample(s: State, changes: Update) {
  const { info, sampleId } = s.paper;
  if (
    sampleId == null ||
    !s.paper.sample ||
    !s.confirmed ||
    !s.fictional ||
    s.kind !== info.kind ||
    s.uncertain ||
    s.anchor !== !info.sensitive ||
    Object.keys(changes).length ||
    !ids.every((key) => s.fields[key] === info.data[key])
  )
    return null;
  return sampleId;
}

// Step Functions can reorder JSON keys. Compare the complete result, including
// sources and rule versions, before presenting a cloud confirmation.
function canonical(value: unknown): string {
  return JSON.stringify(value, (_, item) =>
    item && typeof item === "object" && !Array.isArray(item)
      ? Object.fromEntries(
          Object.keys(item)
            .sort()
            .map((key) => [key, item[key]]),
        )
      : item,
  );
}
export function agrees(remote: unknown, local: Decision): remote is Decision {
  return canonical(remote) === canonical(local);
}
