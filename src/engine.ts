import { z } from "zod";
import library from "./catalog.json";
export const { rules, cases } = library;
export const ids = [
  "amount",
  "incident",
  "notice",
  "received",
  "days",
  "forum",
  "section",
  "sender",
  "recipient",
] as const;
export type Key = (typeof ids)[number];
export type Kind = "consumer" | "cheque" | "other";
export type Fields = Record<Key, string>;
export type Matter = Exclude<Kind, "other">;
export const primary: Kind[] = ["consumer", "cheque", "other"];
export const forums = ["district", "state", "national"] as const;
export type Edition = {
  id: Matter;
  start: string;
  change: string;
  fingerprint: string;
};
export type Update = Partial<Record<Matter, Edition>>;
export async function notification(kind: Matter, start: string) {
  if (!isDate(start) || start <= rules[kind].from)
    throw Error("Invalid start date");
  const change = rules[kind].id;
  const bytes = new TextEncoder().encode(JSON.stringify({ change, start }));
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  const fingerprint = Array.from(new Uint8Array(hash), (x) =>
    x.toString(16).padStart(2, "0"),
  )
    .join("")
    .slice(0, 12);
  return { id: kind, start, change, fingerprint };
}
export const isDate = (date: string) =>
  /^\d{4}-\d\d-\d\d$/.test(date) &&
  !isNaN(Date.parse(date)) &&
  new Date(date).toISOString().slice(0, 10) === date;
export function parseDate(s: string) {
  const m = s.match(
    /\b(\d{4}|\d{1,2})[./ -]([a-zA-Z]{3,9}|\d{1,2})[./ ,\-]+(\d{4}|\d{1,2})\b/,
  );
  if (!m) return "";
  let [, d, mo, y] = m;
  if (d.length === 4) [y, d] = [d, y];
  if (/^[a-z]/i.test(mo))
    mo = String(
      "jan feb mar apr may jun jul aug sep oct nov dec"
        .split(" ")
        .indexOf(mo.slice(0, 3).toLowerCase()) + 1,
    );
  const value = [y, mo.padStart(2, "0"), d.padStart(2, "0")].join("-");
  return isDate(value) ? value : "";
}
export function normalize(text: string) {
  return text.replace(/[०-९౦-౯௦-௯]/g, (x) =>
    String((x.charCodeAt(0) & 15) - 6),
  );
}
export function extract(text: string) {
  const data = Object.fromEntries(ids.map((id) => [id, ""])) as Fields;
  const lines: Partial<Record<Key, number>> = {};
  const raw = normalize(text);
  const money =
    /\b(?:Rs\.?|INR)\s*([\d,]+(?:\.\d{1,2})?)|₹\s*([\d,]+(?:\.\d{1,2})?)|(?:amount|price|paid|राशि|தொகை|మొత్తం)\s*[:=]?\s*([\d,]+(?:\.\d{1,2})?)/i;
  raw.split("\n").forEach((line, i) => {
    const fill = (k: Key, v?: string) => {
      if (v?.trim() && !data[k]) {
        data[k] = v.trim().slice(0, 120);
        lines[k] = i;
      }
    };
    const amt = line.match(money);
    fill("amount", amt?.slice(1).find(Boolean)?.replaceAll(",", ""));
    const date = parseDate(line);
    if (/recei(?:pt|ved)|served|प्राप्त|అందిన|பெற்ற/i.test(line))
      fill("received", date);
    else if (
      /incident|purchase|event|return date|dishonou?r|cause of action|defect|fault|घटना|కొనుగోలు|சம்பவ/i.test(
        line,
      )
    )
      fill("incident", date);
    else if (/date|notice|दिनांक|తేదీ|தேதி/i.test(line)) fill("notice", date);
    fill(
      "days",
      line.match(/(\d{1,4})\s*(?:calendar )?(?:days?\b|दिन|రోజు|நாட்)/i)?.[1],
    );
    fill(
      "forum",
      line
        .match(
          /\b(district|state|national)\s+(?:consumer\s+)?(?:disputes\s+redressal\s+)?commission/i,
        )?.[1]
        ?.toLowerCase(),
    );
    const refs = line.match(
      /(?:\b(?:IPC|BNS|CrPC|BNSS|IEA|BSA)\s*(?:s(?:ec(?:tion)?)?\.?\s*)?\d+[A-Za-z]?|(?:§|section|sec\.)\s*\d+[A-Za-z]?(?:\s+(?:of (?:the )?)?(?:IPC|BNS|CrPC|BNSS|IEA|BSA))?)/gi,
    );
    if (refs?.length && data.section && /\b(IPC|BNS)\b/i.test(refs.join(" "))) {
      data.section = (data.section + ", " + refs.join(", ")).slice(0, 120);
      delete lines.section;
    } else if (!data.section) fill("section", refs?.join(", "));
    fill("sender", line.match(/^(?:from|sender)\s*:\s*(.+)/i)?.[1]);
    fill("recipient", line.match(/^(?:to|recipient)\s*:\s*(.+)/i)?.[1]);
  });
  const cheque =
    /(cheque|check\s+bounce|चेक|చెక్కు|காசோலை)/i.test(raw) &&
    /(bounc|dishonou?r|unpaid|138|insufficient|बाउंस|బౌన్స్|திரும்ப)/i.test(raw);
  const consumer =
    /refund|defective|warranty|consumer complaint|रिफंड|धनवापसी|वापसी|రిఫండ్|திருப்பி|பணத்திரும்ப/i.test(
      raw,
    );
  const sensitive =
    /eviction|custody|divorce|domestic violence|juvenile|minor child|family court|बेदखली|तलाक|விவாகரத்து|విడాకులు/i.test(
      raw,
    );
  const kind: Kind =
    sensitive || cheque === consumer ? "other" : cheque ? "cheque" : "consumer";
  return {
    kind,
    data,
    lines,
    confidence: kind === "other" ? ("low" as const) : ("suggested" as const),
    sensitive,
  };
}
const positive = z
  .string()
  .regex(/^\d{1,10}(\.\d{1,2})?$/)
  .refine((n) => Number(n) > 0);
export function errors(d: Fields) {
  const result: Key[] = [];
  if (d.amount && !positive.safeParse(d.amount).success) result.push("amount");
  if (d.days && !/^[1-9]\d{0,3}$/.test(d.days)) result.push("days");
  for (const key of ["incident", "notice", "received"] as const)
    if (d[key] && !isDate(d[key])) result.push(key);
  if (d.notice && d.received && d.received < d.notice) result.push("received");
  return result;
}
export function shift(date: string, days: number) {
  const dt = new Date(date);
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}
export function assess(
  kind: Kind,
  d: Fields,
  updates: Update,
  example: boolean,
  uncertain: boolean,
  anchor: boolean,
) {
  const k = kind === "cheque" ? "cheque" : "consumer";
  const rule = rules[k],
    change = updates[k];
  const incident = uncertain ? "" : d.incident;
  const stale = !!change && (!incident || incident >= change.start);
  const reason =
    kind === "other"
      ? "unsupported"
      : !incident
        ? "unknown"
        : errors(d).length
          ? "invalid"
          : incident < rule.from
            ? "outside"
            : stale
              ? "stale"
              : !example && (library.status !== "verified" || !library.reviewer)
                ? "unreviewed"
                : "";
  const band =
    d.amount && incident >= rules.forum.from
      ? Number(d.amount) <= rules.forum.district
        ? "district"
        : Number(d.amount) <= rules.forum.state
          ? "state"
          : "national"
      : "";
  const flags: string[] = [];
  const sourceKeys: (keyof typeof rules)[] = [k];
  let deadline = "",
    era = "";
  if (!reason) {
    if (k === "cheque") {
      if (d.days && Number(d.days) < rules.cheque.days) flags.push("short");
      if (d.received) deadline = shift(d.received, rules.cheque.days);
    } else {
      if (band) {
        sourceKeys.push("forum");
        if (d.forum && band !== d.forum) flags.push("mismatch");
      }
      if (anchor) {
        const next =
          String(Number(incident.slice(0, 4)) + rules.consumer.years) +
          incident.slice(4);
        if (isDate(next)) deadline = next;
      }
    }
    if (/\b(IPC|BNS)\b/i.test(d.section)) {
      sourceKeys.push("era");
      era = incident < rules.era.from ? "IPC" : "BNS";
      if (
        new RegExp("\\b" + (era === "IPC" ? "BNS" : "IPC") + "\\b", "i").test(
          d.section,
        )
      )
        flags.push("eraCheck");
    }
  }
  return {
    reason,
    deadline,
    band: !reason && k === "consumer" ? band : "",
    flags,
    era,
    sourceKeys: reason ? [] : sourceKeys,
    trace: {
      fields: ids.filter((i) => d[i] && !(uncertain && i === "incident")),
      route: reason ? "REFER" : rule.id,
      reason: reason || null,
      version: reason ? null : rule.from,
      through: !reason && change ? shift(change.start, -1) : null,
      sources: reason ? [] : sourceKeys.map((id) => rules[id].id),
      checks: flags,
      era: era || null,
      reviewer: library.reviewer,
      checked: library.checked,
      mode: example ? "SYNTHETIC" : "PERSONAL",
    },
  };
}
export const samples = [
  [
    "WINTERCARE APPLIANCES",
    "Response to a refund request",
    "From: WinterCare Appliances",
    "To: Isha Rao",
    "Notice date: 12 December 2026",
    "Received: 14 December 2026",
    "",
    "We decline your request for a refund for the defective room heater.",
    "Incident date: 08 December 2026",
    "Amount paid: Rs. 4,850",
    "We request a reply within 3 days.",
    "We say only the State Consumer Commission can hear this claim.",
    "",
    "Customer relations • WinterCare",
  ],
  [
    "MALHOTRA TRADERS",
    "Notice of dishonoured cheque",
    "From: Malhotra Traders",
    "To: Kiran Shah",
    "Notice date: 10 December 2026",
    "Received: 12 December 2026",
    "",
    "Your cheque was returned unpaid.",
    "Incident date: 07 December 2026",
    "Cheque amount: Rs. 28,000",
    "We demand payment within 5 days of receipt.",
    "We cite Section 138 of the Negotiable Instruments Act and IPC 420.",
    "",
    "Accounts office • Malhotra Traders",
  ],
  [
    "RIVERSIDE PROPERTIES",
    "Notice to vacate",
    "From: Riverside Properties",
    "To: R. Kapoor",
    "Notice date: 09 December 2026",
    "",
    "This eviction notice relates to a residential tenancy.",
    "Please vacate within 7 days.",
    "",
    "Property office • Riverside",
  ],
];
