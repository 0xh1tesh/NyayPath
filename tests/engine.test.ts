import { describe, it, expect } from "vitest";
import {
  assess,
  errors,
  extract,
  notification,
  parseDate,
  shift,
  samples,
  type Fields,
  type Update,
} from "../src/engine";
import { bounds } from "../src/reader";
import { languages, pack } from "../src/languages";
const consumer = extract(samples[0].join("\n")).data;
const cheque = extract(samples[1].join("\n")).data;
function goods(
  fields: Partial<Fields> = {},
  updates: Update = {},
  sample = true,
) {
  return assess(
    "consumer",
    { ...consumer, ...fields },
    updates,
    sample,
    false,
    true,
  );
}
function bounce(fields: Partial<Fields> = {}) {
  return assess("cheque", { ...cheque, ...fields }, {}, true, false, false);
}
describe("notice facts", () => {
  it("keeps amounts, demand, service and event separate", () => {
    expect(consumer).toMatchObject({
      amount: "4850",
      incident: "2026-12-08",
      notice: "2026-12-12",
      received: "2026-12-14",
      days: "3",
      forum: "state",
    });
    expect(cheque).toMatchObject({
      amount: "28000",
      section: "Section 138, IPC 420",
      days: "5",
    });
  });
  it.each(["12/01/2025", "2025-01-12", "12 Jan 2025", "12 January, 2025"])(
    "interprets %s in the Indian date order",
    (d) => expect(parseDate(d)).toBe("2025-01-12"),
  );
  it("rejects impossible dates", () =>
    expect(parseDate("31/02/2024")).toBe(""));
  it("normalizes Indian digits", () =>
    expect(extract("₹१,५००\n७ दिन").data).toMatchObject({
      amount: "1500",
      days: "7",
    }));
  it("keeps unknown dates blank", () =>
    expect(extract("Refund dated 12/01/2025").data.received).toBe(""));
  it.each(["-3", "1E3", "not known", "0", "4.258"])(
    "blocks invalid payment %s",
    (amount) => expect(errors({ ...consumer, amount })).toContain("amount"),
  );
  it("blocks receipt before notice", () =>
    expect(errors({ ...consumer, received: "2025-02-08" })).toContain(
      "received",
    ));
  it("rejects bad crop coordinates", () => {
    expect(bounds([0, 0, 1, 1])).toBe(true);
    for (const box of [
      [0, 0, 2, 1],
      [0, 1, 1, 0],
      [0, 0, 0.5, NaN],
      [-0.2, 0, 1, 1],
      [0, 0, 0, 0],
      [],
    ])
      expect(bounds(box)).toBe(false);
  });
  it("language packs have a string for every language", () =>
    expect(
      Object.values(pack).every(
        (row) => row.length === languages.length && row.every(Boolean),
      ),
    ).toBe(true));
});
describe("rule routing", () => {
  it("routes unseen and sensitive matters to help", () => {
    for (const text of [
      "divorce refund",
      "eviction notice",
      "refund cheque bounce",
      "something else",
      "",
    ])
      expect(extract(text).kind).toBe("other");
    expect(assess("other", consumer, {}, true, false, false).reason).toBe(
      "unsupported",
    );
  });
  it("withholds unreviewed decisions on actual files", () => {
    expect(goods({}, {}, false)).toMatchObject({
      reason: "unreviewed",
      deadline: "",
      flags: [],
      sourceKeys: [],
    });
  });
  it.each([
    ["5000000", "district"],
    ["5000000.01", "state"],
    ["20000000", "state"],
    ["20000001", "national"],
    ["", ""],
  ])("selects the amount band for %s", (amount, band) =>
    expect(goods({ amount }).band).toBe(band),
  );
  it("uses no modern amount bands before rule coverage", () =>
    expect(goods({ incident: "2021-12-29" }).band).toBe(""));
  it("checks the forum and never uses a seller demand for a filing date", () => {
    expect(goods()).toMatchObject({
      flags: ["mismatch"],
      deadline: "2028-12-08",
    });
    expect(goods({ days: "1", forum: "district" }).flags).toEqual([]);
    expect(assess("consumer", consumer, {}, true, false, false).deadline).toBe(
      "",
    );
  });
  it("does not invent a leap day", () =>
    expect(goods({ incident: "2024-02-29" }).deadline).toBe(""));
  it("checks payment using receipt only", () => {
    expect(bounce()).toMatchObject({
      flags: ["short", "eraCheck"],
      deadline: "2026-12-27",
    });
    expect(
      bounce({ days: "15", section: "Section 138", received: "2026-12-31" }),
    ).toMatchObject({ deadline: "2027-01-15", flags: [] });
    expect(bounce({ received: "" }).deadline).toBe("");
  });
  it("does not force a criminal code onto a civil letter", () =>
    expect(goods().era).toBe(""));
  it("separates pre- and post-July incidents", () => {
    expect(
      bounce({ incident: "2024-06-30", section: "IPC 420", days: "15" }),
    ).toMatchObject({ era: "IPC", flags: [] });
    expect(
      bounce({ incident: "2024-07-01", section: "IPC 420" }).flags,
    ).toContain("eraCheck");
    expect(
      bounce({ incident: "2024-06-30", section: "BNS 318" }).flags,
    ).toContain("eraCheck");
    expect(
      bounce({ incident: "2026-11-01", section: "IPC 420, BNS 318" }).flags,
    ).toContain("eraCheck");
  });
  it("abstains on an uncertain incident or an unsupported version", () => {
    expect(assess("cheque", cheque, {}, true, true, false)).toMatchObject({
      reason: "unknown",
      flags: [],
      deadline: "",
    });
    expect(goods({ incident: "" }).reason).toBe("unknown");
    expect(goods({ incident: "2019-01-01" }).reason).toBe("outside");
  });
  it("isolates version changes and deduplicates tickets", async () => {
    const start = "2026-12-08",
      change = await notification("consumer", start);
    expect(change).toEqual(await notification("consumer", start));
    expect(goods({}, { consumer: change })).toMatchObject({
      reason: "stale",
      flags: [],
      deadline: "",
    });
    const prev = shift(start, -1);
    expect(goods({ incident: prev }, { consumer: change }).trace.through).toBe(
      prev,
    );
    expect(
      assess("cheque", cheque, { consumer: change }, true, false, false).reason,
    ).toBe("");
  });
  it("keeps confirmed values and quoted text out of traces", () => {
    const json = JSON.stringify(goods().trace);
    for (const k of ["Isha", "4850", "2026-12-08", "WinterCare", "heater"])
      expect(json).not.toContain(k);
  });
});
