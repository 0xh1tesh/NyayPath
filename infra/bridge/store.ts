// Storage port for the Bridge with a DynamoDB adapter and an in-memory twin
// used by the tests. Every write is conditional: a new record must not exist,
// or an existing record must still have the version that was read.
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import {
  BatchGetCommand,
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  QueryCommand,
  TransactWriteCommand,
} from "@aws-sdk/lib-dynamodb";

export type Item = {
  PK: string;
  SK: string;
  ver?: number;
  [key: string]: unknown;
};
export type Cond = { absent: true } | { ver: number } | undefined;
export type Write = { item: Item; cond?: Cond };
export type Index = "GSI1" | "GSI2";

export class Conflict extends Error {
  name = "Conflict";
}

export interface Store {
  get(pk: string, sk: string): Promise<Item | undefined>;
  query(
    pk: string,
    prefix: string,
    options?: { after?: string; limit?: number; newest?: boolean },
  ): Promise<Item[]>;
  queryIndex(index: Index, pk: string, prefix?: string): Promise<Item[]>;
  batchGet(keys: { PK: string; SK: string }[]): Promise<Item[]>;
  write(writes: Write[]): Promise<void>;
}

const bump = ({ item, cond }: Write): Item => ({
  ...item,
  ver: cond && "ver" in cond ? cond.ver + 1 : 1,
});

export class MemoryStore implements Store {
  rows = new Map<string, Item>();
  private key = (pk: string, sk: string) => pk + "\u0000" + sk;
  async get(pk: string, sk: string) {
    const row = this.rows.get(this.key(pk, sk));
    return row && structuredClone(row);
  }
  async query(
    pk: string,
    prefix: string,
    options: { after?: string; limit?: number; newest?: boolean } = {},
  ) {
    let rows = [...this.rows.values()]
      .filter(
        (r) =>
          r.PK === pk &&
          r.SK.startsWith(prefix) &&
          (!options.after || r.SK > options.after),
      )
      .sort((a, b) => (a.SK < b.SK ? -1 : 1));
    if (options.newest) rows.reverse();
    if (options.limit) rows = rows.slice(0, options.limit);
    return rows.map((r) => structuredClone(r));
  }
  async queryIndex(index: Index, pk: string, prefix = "") {
    return [...this.rows.values()]
      .filter(
        (r) =>
          r[index + "PK"] === pk &&
          String(r[index + "SK"] ?? "").startsWith(prefix),
      )
      .sort((a, b) =>
        String(a[index + "SK"]) < String(b[index + "SK"]) ? -1 : 1,
      )
      .map((r) => structuredClone(r));
  }
  async batchGet(keys: { PK: string; SK: string }[]) {
    const found = await Promise.all(keys.map((k) => this.get(k.PK, k.SK)));
    return found.filter((x): x is Item => !!x);
  }
  async write(writes: Write[]) {
    for (const { item, cond } of writes) {
      const current = this.rows.get(this.key(item.PK, item.SK));
      if (cond && "absent" in cond && current) throw new Conflict("exists");
      if (cond && "ver" in cond && current?.ver !== cond.ver)
        throw new Conflict("changed");
    }
    for (const w of writes)
      this.rows.set(this.key(w.item.PK, w.item.SK), structuredClone(bump(w)));
  }
}

function condition(cond: Cond) {
  if (!cond) return {};
  if ("absent" in cond)
    return { ConditionExpression: "attribute_not_exists(PK)" };
  return {
    ConditionExpression: "#ver = :ver",
    ExpressionAttributeNames: { "#ver": "ver" },
    ExpressionAttributeValues: { ":ver": cond.ver },
  };
}

export class DynamoStore implements Store {
  private db: DynamoDBDocumentClient;
  constructor(
    private table: string,
    client = new DynamoDBClient({ maxAttempts: 3 }),
  ) {
    this.db = DynamoDBDocumentClient.from(client, {
      marshallOptions: { removeUndefinedValues: true },
    });
  }
  async get(pk: string, sk: string) {
    const out = await this.db.send(
      new GetCommand({
        TableName: this.table,
        Key: { PK: pk, SK: sk },
        ConsistentRead: true,
      }),
    );
    return out.Item as Item | undefined;
  }
  async query(
    pk: string,
    prefix: string,
    options: { after?: string; limit?: number; newest?: boolean } = {},
  ) {
    const items: Item[] = [];
    let start: Record<string, unknown> | undefined;
    do {
      const out = await this.db.send(
        new QueryCommand({
          TableName: this.table,
          ConsistentRead: true,
          ScanIndexForward: !options.newest,
          ExclusiveStartKey: start,
          ...(options.after
            ? {
                KeyConditionExpression: "PK = :pk AND SK BETWEEN :lo AND :hi",
                ExpressionAttributeValues: {
                  ":pk": pk,
                  ":lo": options.after + "\u0001",
                  ":hi": prefix + "\uffff",
                },
              }
            : prefix
              ? {
                  KeyConditionExpression: "PK = :pk AND begins_with(SK, :p)",
                  ExpressionAttributeValues: { ":pk": pk, ":p": prefix },
                }
              : {
                  // DynamoDB rejects an empty begins_with operand.
                  KeyConditionExpression: "PK = :pk",
                  ExpressionAttributeValues: { ":pk": pk },
                }),
        }),
      );
      items.push(...((out.Items ?? []) as Item[]));
      start = out.LastEvaluatedKey;
    } while (start && (!options.limit || items.length < options.limit));
    return options.limit ? items.slice(0, options.limit) : items;
  }
  async queryIndex(index: Index, pk: string, prefix = "") {
    const items: Item[] = [];
    let start: Record<string, unknown> | undefined;
    do {
      const out = await this.db.send(
        new QueryCommand({
          TableName: this.table,
          IndexName: index,
          KeyConditionExpression: prefix
            ? `${index}PK = :pk AND begins_with(${index}SK, :p)`
            : `${index}PK = :pk`,
          ExpressionAttributeValues: prefix ? { ":pk": pk, ":p": prefix } : { ":pk": pk },
          ExclusiveStartKey: start,
        }),
      );
      items.push(...((out.Items ?? []) as Item[]));
      start = out.LastEvaluatedKey;
    } while (start);
    return items;
  }
  async batchGet(keys: { PK: string; SK: string }[]) {
    const items: Item[] = [];
    for (let i = 0; i < keys.length; i += 100) {
      let pending: { PK: string; SK: string }[] | undefined = keys.slice(
        i,
        i + 100,
      );
      for (let attempt = 0; pending?.length && attempt < 5; attempt++) {
        const out = await this.db.send(
          new BatchGetCommand({
            RequestItems: {
              [this.table]: { Keys: pending, ConsistentRead: true },
            },
          }),
        );
        items.push(...((out.Responses?.[this.table] ?? []) as Item[]));
        pending = out.UnprocessedKeys?.[this.table]?.Keys as typeof pending;
      }
    }
    return items;
  }
  async write(writes: Write[]) {
    try {
      if (writes.length === 1) {
        await this.db.send(
          new PutCommand({
            TableName: this.table,
            Item: bump(writes[0]),
            ...condition(writes[0].cond),
          }),
        );
        return;
      }
      for (let i = 0; i < writes.length; i += 100)
        await this.db.send(
          new TransactWriteCommand({
            TransactItems: writes.slice(i, i + 100).map((w) => ({
              Put: { TableName: this.table, Item: bump(w), ...condition(w.cond) },
            })),
          }),
        );
    } catch (e) {
      const name = (e as Error).name;
      if (
        name === "ConditionalCheckFailedException" ||
        name === "TransactionCanceledException"
      )
        throw new Conflict(name);
      throw e;
    }
  }
}
