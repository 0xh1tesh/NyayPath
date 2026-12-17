import { z } from "zod";
import { samples } from "../src/engine";
import { evaluateSample } from "../src/sample";

const request = z.strictObject({
  sample: z
    .number()
    .int()
    .min(0)
    .max(samples.length - 1),
});

/** A demonstration can run on Lambda without transferring any document or user fields. */
export async function handler(input: unknown) {
  const parsed = request.safeParse(input);
  if (!parsed.success) throw new Error("Only a sample number is accepted");
  return evaluateSample(parsed.data.sample);
}
