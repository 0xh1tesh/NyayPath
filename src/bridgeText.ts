// Translations for the live Bridge workspace. Text is looked up by its English
// form; anything not listed (names, file names, user content) passes through.
import { locales } from "./languages";
import table from "./bridgeText.json";

const rows = table as Record<string, string[]>; // English -> [hi, te, ta, mr, kn, bn, ml]
let current = 0;
let format: Intl.DateTimeFormat | undefined;
export function setBridgeLang(lang: number) {
  if (lang === current && format) return;
  current = lang;
  format = new Intl.DateTimeFormat(locales[lang] ?? "en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
  });
}
export function L(english: string, vars?: Record<string, string | number>) {
  let text = (current && rows[english]?.[current - 1]) || english;
  if (vars) for (const [k, v] of Object.entries(vars)) text = text.replaceAll(`{${k}}`, String(v));
  return text;
}
export const istTime = (date: Date) => {
  if (!format) setBridgeLang(current);
  return format!.format(date);
};
