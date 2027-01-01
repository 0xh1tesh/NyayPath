// No account access unless --aws is explicit. Avoid printing identities or configuration.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import assert from "node:assert/strict";
import { build, transform } from "esbuild";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import "./check-design.mjs";

const pkg = JSON.parse(
  readFileSync(new URL("../package.json", import.meta.url)),
);
const run = (bin, args, cwd) =>
  execFileSync(bin, args, {
    encoding: "utf8",
    timeout: 90000,
    cwd,
    stdio: ["ignore", "pipe", "pipe"],
    env: {
      ...process.env,
      SAM_CLI_TELEMETRY: "0",
      AWS_EC2_METADATA_DISABLED: "true",
      AWS_PAGER: "",
    },
  }).trim();

assert.equal(process.versions.node.split(".")[0], "24", "Use Node.js 24");
for (const name of Object.keys({
  ...pkg.dependencies,
  ...pkg.devDependencies,
})) {
  const installed = JSON.parse(
    readFileSync(join("node_modules", name, "package.json")),
  );
  assert.equal(
    installed.version,
    pkg.dependencies[name] ?? pkg.devDependencies[name],
    name + " needs npm ci",
  );
}
assert.equal(renderToStaticMarkup(createElement("b", null, "OK")), "<b>OK</b>");
await transform("const ready: boolean = true", { loader: "ts" });
for (const dependency of [
  "vite",
  "@vitejs/plugin-react",
  "@aws-sdk/client-bedrock-runtime",
  "@playwright/test",
  "@axe-core/playwright",
])
  await import(dependency);
console.log(
  "OK   Node",
  process.versions.node,
  "and pinned dependencies, React rendering and esbuild",
);
console.log(
  "OK  ",
  run("aws", ["--version"]).split(" ")[0],
  run("sam", ["--version"]),
);

// Validate and package the project stack without creating AWS resources.
try {
  await build({
    entryPoints: ["infra/evaluate.ts"],
    platform: "node",
    target: "node24",
    bundle: true,
    format: "esm",
    outfile: "infra/generated/evaluate.mjs",
  });
  await build({
    entryPoints: ["infra/api.ts"],
    platform: "node",
    target: "node24",
    bundle: true,
    format: "esm",
    banner: {
      js: "import { createRequire as createNodeRequire } from 'node:module'; const require = createNodeRequire(import.meta.url);",
    },
    outfile: "infra/api-build/api.mjs",
  });
  for (const [dir, name] of [
    ["api", "bridge"],
    ["files", "validate"],
    ["remind", "remind"],
  ])
    await build({
      entryPoints: { [name]: "infra/bridge/handlers.ts" },
      platform: "node",
      target: "node24",
      bundle: true,
      format: "esm",
      banner: {
        js: "import { createRequire as createNodeRequire } from 'node:module'; const require = createNodeRequire(import.meta.url);",
      },
      outdir: "infra/bridge-build/" + dir,
      outExtension: { ".js": ".mjs" },
    });
  const flags = [
    "--region",
    "ap-south-1",
    "--template-file",
    "infra/template.yaml",
  ];
  run("sam", ["validate", "--lint", ...flags]);
  run("sam", ["build", ...flags]);
  const { handler } = await import("../.aws-sam/build/Probe/handler.mjs");
  assert.deepEqual(await handler({ kind: "readiness", untrusted: "ignore" }), {
    service: "nyaypath",
    stage: "foundation",
    inferenceEnabled: false,
  });
  await assert.rejects(handler({ kind: "evaluate" }), /readiness/);
  const demo = await import("../.aws-sam/build/DemoRules/evaluate.mjs");
  assert.deepEqual((await demo.handler({ sample: 0 })).flags, ["mismatch"]);
  assert.equal((await demo.handler({ sample: 1 })).deadline, "2026-12-27");
  assert.equal((await demo.handler({ sample: 2 })).reason, "unsupported");
  await assert.rejects(
    demo.handler({ sample: 0, document: "private" }),
    /Only a sample/,
  );
  console.log(
    "OK   Packaged rules, all three synthetic samples and input restriction",
  );
  const { serve } = await import("../.aws-sam/build/Gateway/api.mjs");
  let records = 0;
  for (const sample of [0, 1, 2]) {
    const response = await serve(
      {
        requestContext: { http: { method: "GET" } },
        pathParameters: { sample: String(sample) },
      },
      {
        reserve: async () => {},
        run: (id) => demo.handler({ sample: id }),
        record: async () => {
          records++;
        },
      },
    );
    assert.equal(response.statusCode, 200);
    assert.deepEqual(JSON.parse(response.body), await demo.handler({ sample }));
  }
  assert.equal(records, 3);
  const bridge = await import("../.aws-sam/build/BridgeFunction/bridge.mjs");
  const anonymous = await bridge.api({
    rawPath: "/matters",
    requestContext: { http: { method: "GET" } },
  });
  assert.equal(anonymous.statusCode, 401);
  for (const [fn, file, name] of [
    ["BridgeValidator", "validate", "validate"],
    ["BridgeReminders", "remind", "remind"],
  ])
    assert.equal(
      typeof (await import(`../.aws-sam/build/${fn}/${file}.mjs`))[name],
      "function",
    );
  console.log("OK   Packaged Bridge API rejects unauthenticated calls");
  console.log(
    "OK   SAM lint, build, local probe and packaged API with simulated AWS services",
  );
} catch (error) {
  console.error(
    error.stdout?.slice(-1400) ?? error.message,
    error.stderr?.slice(-850) ?? "",
  );
  process.exitCode = 1;
}

if (process.argv.includes("--aws")) {
  const aws = (...args) =>
    JSON.parse(
      run("aws", [
        ...args,
        "--profile",
        process.env.NYAYPATH_PROFILE ?? "nyaypath",
        "--region",
        "ap-south-1",
        "--output",
        "json",
      ]),
    );
  try {
    const identity = aws("sts", "get-caller-identity");
    console.log(
      "OK   Signed in as",
      identity.Arn.split(":")[5].split("/")[0],
      "(read-only checks)",
    );
    for (const modelId of [
      "amazon.nova-lite-v1:0",
      "mistral.ministral-3-3b-instruct",
    ]) {
      const m = aws(
        "bedrock",
        "get-foundation-model-availability",
        "--model-id",
        modelId,
      );
      console.log(modelId, m.regionAvailability, m.authorizationStatus);
    }
    const voices = aws("polly", "describe-voices").Voices;
    for (const lang of ["hi-IN", "en-IN", "te-IN", "ta-IN"])
      console.log(
        lang,
        voices
          .filter((v) =>
            [v.LanguageCode, ...(v.AdditionalLanguageCodes ?? [])].includes(
              lang,
            ),
          )
          .map((v) => v.Id),
      );
  } catch (error) {
    console.error(
      "AWS check failed. Check the nyaypath profile, region and permissions.",
      error.stderr?.match(/\([\w.]+\)/)?.[0] ?? "",
    );
    process.exitCode = 1;
  }
}
