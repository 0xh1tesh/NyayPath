// No CLI, network or AWS credentials are used here. Exercise the real artifact
// and driver with local equivalents of the AWS control plane and HTTP boundary.
import assert from "node:assert/strict";
import { unzipSync, strFromU8 } from "fflate";
import { options, execute } from "./deploy.mjs";
import { verifyRelease, packageRelease } from "./bundle.mjs";

if (process.argv.includes("--package")) packageRelease();
const release = verifyRelease();
const { serve } = await import("../release/Gateway/api.mjs");
const { handler } = await import("../release/DemoRules/evaluate.mjs");
const account = "000000000000";
const args = options(["--account", account, "--credits-confirmed"]);
const app = "dtest000000";
const site = "https://demo." + app + ".amplifyapp.com";
const api = "https://testing.execute-api.ap-south-1.amazonaws.com";
const bridgeUrl = "https://bridgetest.execute-api.ap-south-1.amazonaws.com";
const upload = "https://fixture.s3.ap-south-1.amazonaws.com/site.zip";
const output = {
  ReleaseOwner: "nyaypath-winter-v1",
  SiteUrl: site,
  AppId: app,
  ApiUrl: api,
  BridgeUrl: bridgeUrl,
  BridgeClientId: "abcdefghijklmnopqrstuvwxyz",
  BridgeUserPool: "ap-south-1_AbCdEf123",
};
const config = {
  api,
  bridge: {
    url: bridgeUrl,
    clientId: output.BridgeClientId,
    userPoolId: output.BridgeUserPool,
    region: "ap-south-1",
  },
};
let deployed = false,
  uploaded = false,
  started = false,
  ready = false,
  uploads = 0,
  starts = 0;
const logs = [];
const io = {
  aws(service, command, ...flags) {
    if (service === "sts" && command === "get-caller-identity")
      return { Account: account };
    if (service === "cloudformation" && command === "describe-stacks") {
      assert.deepEqual(flags, ["--stack-name", "nyaypath-demo"]);
      if (!deployed) return null;
      return {
        Stacks: [
          {
            StackName: "nyaypath-demo",
            StackStatus: "CREATE_COMPLETE",
            Tags: [{ Key: "Project", Value: "NyayPath" }],
            Outputs: Object.entries(output).map(([OutputKey, OutputValue]) => ({
              OutputKey,
              OutputValue,
            })),
          },
        ],
      };
    }
    assert.equal(service, "amplify");
    assert(deployed);
    assert.deepEqual(flags.slice(0, 4), [
      "--app-id",
      app,
      "--branch-name",
      "demo",
    ]);
    if (command === "create-deployment")
      return { zipUploadUrl: upload, jobId: "123" };
    assert(uploaded);
    assert.deepEqual(flags.slice(4), ["--job-id", "123"]);
    if (command === "start-deployment") {
      started = true;
      return {};
    }
    assert.equal(command, "get-job");
    assert(started);
    const status = ready ? "SUCCEED" : "RUNNING";
    ready = true;
    return { job: { summary: { status } } };
  },
  sam(flags) {
    assert.equal(flags[0], "deploy");
    for (const [key, value] of Object.entries({
      "--region": "ap-south-1",
      "--profile": "nyaypath",
      "--template-file": "release/template.yaml",
      "--stack-name": "nyaypath-demo",
    })) {
      assert.equal(flags[flags.indexOf(key) + 1], value);
    }
    deployed = true;
  },
  async sleep() {},
  async request(url, init) {
    if (url === upload) {
      assert.equal(init.method, "PUT");
      const zip = unzipSync(init.body, {
        filter: (entry) => ["index.html", "nyaypath.json"].includes(entry.name),
      });
      assert.equal(strFromU8(zip["index.html"]), release.index);
      assert.deepEqual(JSON.parse(strFromU8(zip["nyaypath.json"])), config);
      uploads++;
      uploaded = true;
      return new Response("");
    }
    assert(ready);
    if (url === site + "/")
      return new Response(release.index, {
        headers: { "content-security-policy": "frame-ancestors 'none'" },
      });
    if (url === site + "/nyaypath.json") return Response.json(config);
    if (url.startsWith(bridgeUrl + "/")) {
      assert.equal(init.headers.Origin, site);
      if (init.method === "OPTIONS")
        return new Response(null, {
          status: 204,
          headers: { "access-control-allow-origin": site },
        });
      const { api: bridgeApi } = await import("../release/BridgeFunction/bridge.mjs");
      const response = await bridgeApi({
        rawPath: url.slice(bridgeUrl.length),
        requestContext: { http: { method: "GET" } },
      });
      return new Response(response.body, { status: response.statusCode });
    }
    if (init?.method === "HEAD" && url.startsWith(site + "/"))
      return new Response(null, {
        headers: {
          "content-type": url.endsWith(".wasm")
            ? "application/wasm"
            : "text/javascript",
        },
      });
    assert.equal(init.headers.Origin, site);
    assert(url.startsWith(api + "/v1/samples/"));
    const sample = url.split("/").at(-1);
    const response = await serve(
      {
        requestContext: { http: { method: "GET" } },
        pathParameters: { sample },
      },
      {
        reserve: async () => {
          starts++;
        },
        run: (value) => handler({ sample: value }),
        record: async (trace) => logs.push(trace),
      },
    );
    return new Response(response.body, {
      status: response.statusCode,
      headers: { "access-control-allow-origin": site },
    });
  },
};
assert.throws(() => options(["--account", account]), /credits/);
assert.throws(() => options(["--credits-confirmed"]), /12-digit/);
await assert.rejects(
  execute({ ...args, account: "111111111111" }, io, release),
  /different account/,
);
assert(!deployed);
assert.equal(await execute(args, io, release), site);
assert.equal(uploads, 1);
assert.equal(starts, 3);
assert.equal(logs.length, 3);
assert(logs.every((entry) => entry.mode === "SYNTHETIC"));
const smoke = options(["--account", account, "--smoke"]);
assert.equal(
  await execute(
    smoke,
    {
      ...io,
      sam() {
        throw Error("Unexpected SAM write");
      },
    },
    release,
  ),
  site,
);
assert.equal(uploads, 1);
assert.equal(starts, 6);
output.ReleaseOwner = "different";
await assert.rejects(execute(args, io, release), /unrelated stack/);
assert.equal(uploads, 1);
console.log(
  "OK   Offline rehearsal passed. Verified account and ownership guards, upload ZIP, job polling, smoke checks and local Lambda results.",
);
