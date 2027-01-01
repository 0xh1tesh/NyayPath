// Creates the three fictional Bridge demo accounts in the deployed user pool.
// Usage: node scripts/bridge-seed.mjs   (uses the nyaypath AWS profile)
// Prints each generated password once; nothing is written to disk.
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";

const region = "ap-south-1";
const base = ["--profile", process.env.NYAYPATH_PROFILE ?? "nyaypath", "--region", region, "--output", "json"];
const aws = (...args) => {
  const out = execFileSync("aws", [...args, ...base], { encoding: "utf8" });
  return out.trim() ? JSON.parse(out) : null;
};

const outputs = Object.fromEntries(
  aws("cloudformation", "describe-stacks", "--stack-name", "nyaypath-demo").Stacks[0].Outputs.map(
    (o) => [o.OutputKey, o.OutputValue],
  ),
);
const pool = outputs.BridgeUserPool;
if (!/^ap-south-1_[A-Za-z0-9]+$/.test(pool ?? "")) throw new Error("Bridge user pool not deployed");

// Fictional people only (design doc §test data). Never use real contacts.
const people = [
  { email: "ravi.kumar@nyaypath.test", name: "Ravi Kumar", lawyer: false },
  { email: "priya.sharma@nyaypath.test", name: "Adv. Priya Sharma", lawyer: true },
  { email: "user.b@nyaypath.test", name: "User B", lawyer: false },
];

const password = () => "Np-" + randomBytes(12).toString("base64url") + "9a";

for (const p of people) {
  const pass = password();
  try {
    aws(
      "cognito-idp", "admin-create-user", "--user-pool-id", pool, "--username", p.email,
      "--message-action", "SUPPRESS",
      "--user-attributes", `Name=email,Value=${p.email}`, "Name=email_verified,Value=true", `Name=name,Value=${p.name}`,
    );
  } catch (e) {
    if (!String(e.stderr ?? e).includes("UsernameExistsException")) throw e;
  }
  aws("cognito-idp", "admin-set-user-password", "--user-pool-id", pool, "--username", p.email, "--password", pass, "--permanent");
  if (p.lawyer)
    aws("cognito-idp", "admin-add-user-to-group", "--user-pool-id", pool, "--username", p.email, "--group-name", "lawyer");
  console.log(`${p.name.padEnd(18)} ${p.email.padEnd(28)} ${pass}${p.lawyer ? "  (lawyer)" : ""}`);
}
console.log("\nRe-running this script resets these passwords.");
