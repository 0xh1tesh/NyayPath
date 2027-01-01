// Moves the NyayPath stack, Bridge accounts and Bridge records to another AWS account.
//   npm run migrate -- export                                       (old account, read-only)
//   npm run migrate -- import --account <new id> --credits-confirmed (new account)
// Old account: the nyaypath profile. New account: the nyaypath-new profile.
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";

const dumpFile = "private/migration.json";
const stack = "nyaypath-demo";

const client = (profile) => (...args) => {
  try {
    const out = execFileSync(
      "aws",
      [...args, "--profile", profile, "--region", "ap-south-1", "--output", "json"],
      { encoding: "utf8", stdio: "pipe", timeout: 60000, maxBuffer: 1 << 28, env: { ...process.env, AWS_PAGER: "" } },
    );
    return out.trim() ? JSON.parse(out) : {};
  } catch (e) {
    // The original error repeats the arguments, which can hold emails and passwords.
    const code = String(e.stderr ?? "").match(/\((\w+)\)/)?.[1] ?? "";
    throw Object.assign(Error(`aws ${args[0]} ${args[1]} failed ${code} (profile ${profile})`), { code });
  }
};
// Private values go through a short-lived file, not the process list.
function viaFile(value, use) {
  const file = "private/request.json";
  mkdirSync("private", { recursive: true });
  writeFileSync(file, JSON.stringify(value), { mode: 0o600 });
  try {
    return use("file://" + file);
  } finally {
    rmSync(file);
  }
}
const attr = (attributes, name) => attributes.find((a) => a.Name === name)?.Value;
const stackResource = (aws, id) =>
  aws("cloudformation", "describe-stack-resource", "--stack-name", stack, "--logical-resource-id", id)
    .StackResourceDetail.PhysicalResourceId;

export function exportData(aws) {
  const [pool, table, bucket] = ["BridgeUsers", "BridgeTable", "BridgeDocs"].map((id) => stackResource(aws, id));
  // shortcut: no file copy because the demo has none, add one before real uploads exist.
  const files = aws("s3api", "list-object-versions", "--bucket", bucket).Versions ?? [];
  assert.equal(files.length, 0, "The Bridge has uploaded files, which this script does not copy");
  const lawyers = aws("cognito-idp", "list-users-in-group", "--user-pool-id", pool, "--group-name", "lawyer")
    .Users.map((u) => u.Username);
  const found = aws("cognito-idp", "list-users", "--user-pool-id", pool).Users;
  // Import recreates every account as enabled with a verified email, so each must already be that.
  assert(
    found.every((u) => u.Enabled && u.UserStatus !== "UNCONFIRMED" && attr(u.Attributes, "email_verified") === "true"),
    "An account is disabled or has an unverified email. Delete it or fix it first",
  );
  assert.equal(new Set(found.map((u) => attr(u.Attributes, "email").toLowerCase())).size, found.length, "Two accounts share an email");
  const users = found.map((u) => ({
    sub: attr(u.Attributes, "sub"),
    email: attr(u.Attributes, "email"),
    name: attr(u.Attributes, "name"),
    lawyer: lawyers.includes(u.Username),
    google: JSON.parse(attr(u.Attributes, "identities") ?? "[]").find((i) => i.providerName === "Google")?.userId,
  }));
  return {
    account: aws("sts", "get-caller-identity").Account,
    users,
    items: aws("dynamodb", "scan", "--table-name", table, "--consistent-read").Items,
  };
}

export function importData(aws, dump, google) {
  const [pool, table] = ["BridgeUsers", "BridgeTable"].map((id) => stackResource(aws, id));
  const cognito = (command, ...args) => aws("cognito-idp", command, "--user-pool-id", pool, ...args);
  const passwords = [];
  let json = JSON.stringify(dump.items);
  for (const u of dump.users) {
    const who = ["--username", u.email];
    try {
      cognito(
        "admin-create-user", ...who, "--message-action", "SUPPRESS", "--user-attributes",
        ...Object.entries({ email: u.email, email_verified: "true", name: u.name }).map(([Name, Value]) =>
          JSON.stringify({ Name, Value }),
        ),
      );
    } catch (e) {
      if (e.code !== "UsernameExistsException") throw e;
    }
    const created = cognito("admin-get-user", ...who);
    // Sign-up is public, so someone else could already hold this email without having proved it is theirs.
    assert(
      created.Enabled && attr(created.UserAttributes, "email_verified") === "true",
      "An account in the new pool has an unverified email or is disabled. Check it in Cognito before running this again",
    );
    if (created.UserStatus !== "CONFIRMED") {
      const password = "Np-" + randomBytes(12).toString("base64url") + "9a";
      viaFile({ UserPoolId: pool, Username: u.email, Password: password, Permanent: true }, (file) =>
        aws("cognito-idp", "admin-set-user-password", "--cli-input-json", file),
      );
      passwords.push({ email: u.email, password });
    }
    if (u.lawyer) cognito("admin-add-user-to-group", ...who, "--group-name", "lawyer");
    // Linked before the first Google sign-in, so that sign-in opens this account and its matters.
    if (google && u.google && !attr(created.UserAttributes, "identities")?.includes(u.google))
      aws(
        "cognito-idp", "admin-link-provider-for-user", "--user-pool-id", pool,
        "--destination-user", `ProviderName=Cognito,ProviderAttributeValue=${created.Username}`,
        "--source-user", `ProviderName=Google,ProviderAttributeName=Cognito_Subject,ProviderAttributeValue=${u.google}`,
      );
    // Records name people by Cognito ID, and every account gets a new one.
    json = json.replaceAll(u.sub, attr(created.UserAttributes, "sub"));
  }
  const key = (x) => JSON.stringify([x.PK.S, x.SK.S]);
  const missing = () => {
    const have = new Set(aws("dynamodb", "scan", "--table-name", table, "--consistent-read").Items.map(key));
    return JSON.parse(json).filter((x) => !have.has(key(x)));
  };
  const rows = missing();
  for (let i = 0; i < rows.length; i += 25) {
    const batch = { [table]: rows.slice(i, i + 25).map((Item) => ({ PutRequest: { Item } })) };
    viaFile(batch, (file) => aws("dynamodb", "batch-write-item", "--request-items", file));
  }
  // Also catches rows DynamoDB returned as unprocessed.
  assert.equal(missing().length, 0, "Some records were not copied. Run the same command again.");
  return { passwords, copied: rows.length };
}

async function main([command, ...args]) {
  if (command === "export") {
    const dump = exportData(client("nyaypath"));
    mkdirSync("private", { recursive: true });
    writeFileSync(dumpFile, JSON.stringify(dump), { mode: 0o600 });
    console.log(`OK   Saved ${dump.users.length} accounts and ${dump.items.length} records to ${dumpFile}`);
    return;
  }
  assert.equal(command, "import", "Use: npm run migrate -- export | import --account <new id> --credits-confirmed");
  process.env.NYAYPATH_PROFILE = "nyaypath-new";
  const { GOOGLE_CLIENT_ID: id, GOOGLE_CLIENT_SECRET: secret } = process.env;
  assert(!id === !secret, "Set both GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET, or neither");
  const { options, execute } = await import("./deploy.mjs");
  const target = options(args);
  assert(!target.smoke, "Use npm run smoke for a smoke test");
  const dump = JSON.parse(readFileSync(dumpFile, "utf8"));
  assert.notEqual(target.account, dump.account, "That is the old account");
  const aws = client("nyaypath-new");
  assert.equal(aws("sts", "get-caller-identity").Account, target.account, "The nyaypath-new profile points at a different account");
  if (id) {
    const prefix = (process.env.GOOGLE_AUTH_PREFIX = "nyaypath-" + target.account);
    try {
      viaFile({ Name: stack + "/google-oauth", SecretString: JSON.stringify({ client_secret: secret }) }, (file) =>
        aws("secretsmanager", "create-secret", "--cli-input-json", file),
      );
    } catch (e) {
      if (e.code !== "ResourceExistsException") throw e;
    }
    console.log(`Google sign-in needs this redirect URI in the Google Cloud console:\n  https://${prefix}.auth.ap-south-1.amazoncognito.com/oauth2/idpresponse`);
  }
  const url = await execute(target);
  const { passwords, copied } = importData(aws, dump, !!id);
  for (const p of passwords) console.log(p.email.padEnd(32), p.password);
  if (!id && dump.users.some((u) => u.google)) console.log("Google sign-in is off. Set the two GOOGLE_ variables and run this again to turn it on.");
  console.log(`OK   Copied ${copied} records. NyayPath is live at ${url}`);
}

if (import.meta.main) {
  try {
    await main(process.argv.slice(2));
  } catch (e) {
    console.error("Migration stopped.", e.message.replace(/https?:\/\/\S+\?\S+/g, "[redacted URL]"));
    process.exitCode = 1;
  }
}
