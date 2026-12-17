import { agrees, type Decision } from "./sample";

export type Check =
  "local" | "cloudWait" | "cloudOK" | "cloudDown" | "cloudMismatch";
export async function checkSample(
  sample: number,
  local: Decision,
  signal: AbortSignal,
  request = fetch,
): Promise<Check> {
  if (![0, 1, 2].includes(sample)) return "local";
  const options: RequestInit = {
    signal,
    credentials: "omit",
    cache: "no-store",
    referrerPolicy: "no-referrer",
    redirect: "error",
  };
  try {
    const config = await request("/nyaypath.json", options);
    if (!config.ok) return "cloudDown";
    const { api } = await config.json();
    if (api === null) return "local";
    if (
      typeof api !== "string" ||
      !/^https:\/\/[a-z0-9]+\.execute-api\.ap-south-1\.amazonaws\.com$/.test(
        api,
      )
    )
      return "cloudDown";
    const result = await request(api + "/v1/samples/" + sample, options);
    if (!result.ok) return "cloudDown";
    return agrees(await result.json(), local) ? "cloudOK" : "cloudMismatch";
  } catch {
    return "cloudDown";
  }
}
