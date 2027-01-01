import { expect, test } from "vitest";
import { readFileSync } from "node:fs";
import { exportData, importData } from "../scripts/migrate.mjs";

const row = (PK, SK, extra = {}) => ({ PK: { S: PK }, SK: { S: SK }, ...extra });
const dump = {
  users: [
    { sub: "old-a", email: "a@nyaypath.test", name: "A, B", lawyer: true },
    { sub: "old-g", email: "g@nyaypath.test", name: "G", lawyer: false, google: "1234" },
  ],
  items: [
    row("USER#old-a", "PROFILE"),
    row("MATTER#1", "MEMBER#old-g", { by: { S: "old-a" } }),
    ...Array.from({ length: 40 }, (_, i) => row("MATTER#1", "MSG#" + i)),
  ],
};
function fakeAws() {
  const users = {}, rows = new Map(), links = [], groups = [];
  const aws = (service, command, ...args) => {
    const flag = (name) => args[args.indexOf(name) + 1];
    const user = users[flag("--username")];
    if (command === "describe-stack-resource") return { StackResourceDetail: { PhysicalResourceId: flag("--logical-resource-id") } };
    if (command === "admin-create-user") {
      if (user) throw Object.assign(Error(), { code: "UsernameExistsException" });
      const email = flag("--username");
      const sub = "new-" + email[0];
      users[email] = { Username: sub, Enabled: true, UserStatus: "FORCE_CHANGE_PASSWORD", UserAttributes: [{ Name: "sub", Value: sub }, { Name: "email_verified", Value: "true" }] };
    } else if (command === "admin-get-user") return structuredClone(user);
    else if (command === "admin-set-user-password") {
      const input = JSON.parse(readFileSync(flag("--cli-input-json").slice(7), "utf8"));
      expect(input).toMatchObject({ UserPoolId: "BridgeUsers", Permanent: true });
      users[input.Username].UserStatus = "CONFIRMED";
    }
    else if (command === "admin-add-user-to-group") groups.push(flag("--username"));
    else if (command === "admin-link-provider-for-user") {
      links.push(flag("--source-user"));
      users["g@nyaypath.test"].UserAttributes.push({ Name: "identities", Value: '[{"userId":"1234"}]' });
    } else if (command === "scan") return { Items: [...rows.values()] };
    else if (command === "batch-write-item") {
      const batch = JSON.parse(readFileSync(flag("--request-items").slice(7), "utf8")).BridgeTable;
      expect(batch.length).toBeLessThanOrEqual(25);
      for (const { PutRequest: { Item } } of batch) rows.set(Item.PK.S + "|" + Item.SK.S, Item);
    } else throw Error("Unexpected " + service + " " + command);
    return {};
  };
  return { aws, users, rows, links, groups };
}

test("moves accounts and records to the new IDs, and a second run changes nothing", () => {
  const { aws, rows, links, groups } = fakeAws();
  const first = importData(aws, dump, true);
  expect(first.copied).toBe(42);
  expect(first.passwords).toHaveLength(2);
  expect(rows.get("MATTER#1|MEMBER#new-g").by.S).toBe("new-a");
  expect(JSON.stringify([...rows.values()])).not.toContain("old-");
  expect(groups).toEqual(["a@nyaypath.test"]);
  expect(links).toHaveLength(1);

  rows.get("USER#new-a|PROFILE").changed = { S: "later" };
  expect(importData(aws, dump, true)).toEqual({ passwords: [], copied: 0 });
  expect(rows.get("USER#new-a|PROFILE").changed.S).toBe("later");
  expect(links).toHaveLength(1);
});

test("without Google sign-in, no Google account is linked", () => {
  const { aws, links } = fakeAws();
  importData(aws, dump, false);
  expect(links).toEqual([]);
});

test("stops before copying anything if someone else holds an unverified copy of an email", () => {
  const { aws, users, rows, groups } = fakeAws();
  users["a@nyaypath.test"] = { Username: "x", Enabled: true, UserStatus: "CONFIRMED", UserAttributes: [{ Name: "sub", Value: "x" }, { Name: "email_verified", Value: "false" }] };
  expect(() => importData(aws, dump, true)).toThrow(/unverified email/);
  expect(groups).toEqual([]);
  expect(rows.size).toBe(0);
});

test("export refuses disabled, unverified and duplicate accounts", () => {
  const user = (email, verified = "true", Enabled = true) => ({
    Username: email, Enabled, UserStatus: "CONFIRMED",
    Attributes: Object.entries({ sub: email, email, name: "N", email_verified: verified }).map(([Name, Value]) => ({ Name, Value })),
  });
  const run = (...Users) => exportData((_service, command) => ({
    "describe-stack-resource": { StackResourceDetail: { PhysicalResourceId: "x" } },
    "list-object-versions": {}, "list-users-in-group": { Users: [] }, "list-users": { Users },
    "get-caller-identity": { Account: "1" }, scan: { Items: [] },
  })[command]);
  expect(run(user("a@x.test")).users).toHaveLength(1);
  expect(() => run(user("a@x.test", "true", false))).toThrow(/disabled/);
  expect(() => run(user("a@x.test", "false"))).toThrow(/unverified/);
  expect(() => run(user("a@x.test"), user("A@x.test"))).toThrow(/share/);
});
