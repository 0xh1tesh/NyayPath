import {
  DynamoDBClient,
  PutItemCommand,
  UpdateItemCommand,
} from "@aws-sdk/client-dynamodb";
import { SFNClient, StartSyncExecutionCommand } from "@aws-sdk/client-sfn";
import type { APIGatewayProxyEventV2 } from "aws-lambda";
import { agrees, evaluateSample, type Decision } from "../src/sample";
import { randomUUID } from "node:crypto";

const database = new DynamoDBClient({ maxAttempts: 1 });
const workflows = new SFNClient({ maxAttempts: 1 });
const table = process.env.TRACE_TABLE;
const ttl = () => ({ N: String(Math.floor(Date.now() / 1000) + 86400) });

export const services = {
  async reserve() {
    // A shared UTC quota on workflow starts. Invalid inputs never enter a workflow.
    const day = new Date().toISOString().slice(0, 10);
    await database.send(
      new UpdateItemCommand({
        TableName: table,
        Key: { sessionId: { S: "quota-" + day }, item: { S: "starts" } },
        UpdateExpression: "SET #expires = :expiry ADD #starts :one",
        ExpressionAttributeNames: {
          "#expires": "expiresAt",
          "#starts": "starts",
        },
        ConditionExpression:
          "attribute_not_exists(#starts) OR #starts < :limit",
        ExpressionAttributeValues: {
          ":expiry": ttl(),
          ":one": { N: "1" },
          ":limit": { N: process.env.MAX_STARTS || "500" },
        },
      }),
    );
  },
  async run(sample: number) {
    const result = await workflows.send(
      new StartSyncExecutionCommand({
        stateMachineArn: process.env.WORKFLOW_ARN,
        input: JSON.stringify({ sample }),
      }),
      { abortSignal: AbortSignal.timeout(8500) },
    );
    if (result.status !== "SUCCEEDED" || !result.output)
      throw Error("Workflow unavailable");
    return JSON.parse(result.output) as unknown;
  },
  async record(trace: Decision["trace"]) {
    await database.send(
      new PutItemCommand({
        TableName: table,
        Item: {
          sessionId: { S: randomUUID() },
          item: { S: "trace" },
          expiresAt: ttl(),
          trace: { S: JSON.stringify(trace) },
        },
      }),
    );
  },
};
function reply(statusCode: number, result: unknown) {
  return {
    statusCode,
    headers: {
      "content-type": "application/json",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
    },
    body: JSON.stringify(result),
  };
}
export async function serve(event: APIGatewayProxyEventV2, backend = services) {
  const id = event.pathParameters?.sample;
  if (
    event.requestContext?.http?.method !== "GET" ||
    !id ||
    !/^[012]$/.test(id) ||
    event.body ||
    event.rawQueryString
  )
    return reply(400, { error: "Expected a built-in sample ID only" });
  try {
    await backend.reserve();
    const result = await backend.run(Number(id));
    if (!agrees(result, evaluateSample(Number(id))))
      return reply(502, { error: "Version mismatch" });
    await backend.record(result.trace);
    return reply(200, result);
  } catch (e) {
    if (e instanceof Error && e.name === "ConditionalCheckFailedException")
      return reply(429, { error: "Demo quota reached" });
    return reply(503, { error: "Use the local result" });
  }
}
export const handler = (event: APIGatewayProxyEventV2) => serve(event);
