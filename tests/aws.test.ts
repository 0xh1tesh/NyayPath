import { afterEach, describe, it, expect, vi } from "vitest";
import { SFNClient } from "@aws-sdk/client-sfn";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { services } from "../infra/api";
import { evaluateSample } from "../src/sample";

afterEach(() => vi.restoreAllMocks());
describe("AWS service adapters without network access", () => {
  it("sends only the numeric sample to Step Functions and decodes success", async () => {
    const decision = evaluateSample(0);
    const send = vi
      .spyOn(SFNClient.prototype, "send")
      .mockImplementation(async () => ({
        status: "SUCCEEDED",
        output: JSON.stringify(decision),
      }));
    expect(await services.run(0)).toEqual(decision);
    expect(send.mock.calls).toHaveLength(1);
    expect(send.mock.calls[0][0].input).toMatchObject({
      input: '{"sample":0}',
    });
  });
  it.each(["FAILED", "TIMED_OUT", "ABORTED", "SUCCEEDED"])(
    "rejects %s without usable output",
    async (status) => {
      vi.spyOn(SFNClient.prototype, "send").mockImplementation(async () => ({
        status,
        output: status === "SUCCEEDED" ? undefined : "{}",
      }));
      await expect(services.run(0)).rejects.toThrow("Workflow unavailable");
    },
  );
  it("reserves starts atomically per UTC day and expires synthetic metadata", async () => {
    const send = vi
      .spyOn(DynamoDBClient.prototype, "send")
      .mockImplementation(async () => ({}));
    const start = Math.floor(Date.now() / 1000);
    await services.reserve();
    const trace = evaluateSample(1).trace;
    await services.record(trace);
    expect(send.mock.calls).toHaveLength(2);
    const quota = send.mock.calls[0][0].input;
    expect(quota).toMatchObject({
      Key: {
        sessionId: { S: expect.stringMatching(/^quota-\d{4}-\d{2}-\d{2}$/) },
        item: { S: "starts" },
      },
      UpdateExpression: "SET #expires = :expiry ADD #starts :one",
      ConditionExpression: "attribute_not_exists(#starts) OR #starts < :limit",
      ExpressionAttributeValues: {
        ":one": { N: "1" },
        ":limit": { N: process.env.MAX_STARTS || "500" },
      },
    });
    const record = send.mock.calls[1][0].input;
    expect(record).toMatchObject({
      Item: {
        sessionId: { S: expect.stringMatching(/^[0-9a-f-]{36}$/) },
        item: { S: "trace" },
        trace: { S: JSON.stringify(trace) },
      },
    });
    if (!("Item" in record) || !record.Item) throw Error("Missing trace data");
    expect(Object.keys(record.Item).sort()).toEqual([
      "expiresAt",
      "item",
      "sessionId",
      "trace",
    ]);
    expect(Number(record.Item.expiresAt.N)).toBeGreaterThanOrEqual(
      start + 86400,
    );
    expect(Number(record.Item.expiresAt.N)).toBeLessThanOrEqual(
      Math.floor(Date.now() / 1000) + 86400,
    );
  });
});
