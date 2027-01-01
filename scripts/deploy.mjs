import { request as httpsRequest } from "node:https";
import { execFileSync } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";
import assert from "node:assert/strict";
import { parseArgs } from "node:util";
import { verifyRelease } from "./bundle.mjs";

const stack = "nyaypath-demo";
const region = "ap-south-1";
const target = ["--region", region, "--profile", process.env.NYAYPATH_PROFILE ?? "nyaypath"];
const stackArgs = ["--stack-name", stack];
const branchArgs = ["--branch-name", "demo"];
const env = {
  ...process.env,
  AWS_PAGER: "",
  AWS_CLI_AUTO_PROMPT: "off",
  SAM_CLI_TELEMETRY: "0",
  AWS_EC2_METADATA_DISABLED: "true",
};
const operations = {
  aws(...args) {
    try {
      const stdout = execFileSync(
        "aws",
        [...args, ...target, "--output", "json"],
        { encoding: "utf8", env, stdio: "pipe", timeout: 60000 },
      );
      return JSON.parse(stdout);
    } catch (e) {
      const message = String(e.stderr ?? "");
      if (
        args[0] === "cloudformation" &&
        args[1] === "describe-stacks" &&
        message.includes("(ValidationError)") &&
        message.includes("does not exist")
      )
        return null;
      // Never echo the account identity, upload URL or service response.
      throw Error(
        "AWS CLI " +
          args[0] +
          " " +
          args[1] +
          " failed " +
          (message.match(/\([\w.]+\)/)?.[0] ?? "") +
          " (check the temporary nyaypath login and its permissions)",
      );
    }
  },
  sam(args) {
    execFileSync("sam", args, {
      stdio: "inherit",
      env,
      timeout: 45 * 60 * 1000,
    });
  },
  request: (url, options) =>
    options?.method === "PUT" ? put(url, options.body) : fetch(url, {
      ...options,
      redirect: "error",
      signal: AbortSignal.timeout(options?.method === "PUT" ? 600000 : 20000),
    }).catch((e) => {
      const why = e.cause?.code ?? e.cause?.message ?? e.message;
      throw Error(`${options?.method ?? "GET"} ${new URL(url).host} failed: ${why}`);
    }),
  sleep,
};
// Large uploads over slow links outlast fetch's 5-minute header timeout,
// so the site ZIP goes through node:https with only an overall deadline.
function put(url, body) {
  return new Promise((resolve, reject) => {
    const req = httpsRequest(url, { method: "PUT", headers: { "content-length": body.length } }, (res) => {
      const chunks = [];
      res.on("data", (c) => chunks.push(c));
      res.on("end", () => {
        const text = Buffer.concat(chunks).toString();
        resolve({ ok: res.statusCode >= 200 && res.statusCode < 300, status: res.statusCode, text: async () => text });
      });
    });
    req.setTimeout(30 * 60 * 1000, () => req.destroy(Error("upload timed out")));
    req.on("error", (e) => reject(Error(`PUT ${new URL(url).host} failed: ${e.code ?? e.message}`)));
    req.end(body);
  });
}

export function options(args) {
  const { values } = parseArgs({
    args,
    options: {
      account: { type: "string" },
      "credits-confirmed": { type: "boolean" },
      smoke: { type: "boolean" },
    },
  });
  assert(
    /^\d{12}$/.test(values.account ?? ""),
    "Pass --account followed by your 12-digit AWS account number",
  );
  assert(
    values.smoke || values["credits-confirmed"],
    "No deployment. Confirm posted credits and spending coverage first, then use --credits-confirmed.",
  );
  return { account: values.account, smoke: !!values.smoke };
}
// The first deployment of the Bridge starts from a stack without its outputs.
function inspect(io, bridge = true) {
  const info = io.aws("cloudformation", "describe-stacks", ...stackArgs);
  if (info === null) return null;
  const current = info.Stacks[0];
  const out = Object.fromEntries(
    current.Outputs.map((x) => [x.OutputKey, x.OutputValue]),
  );
  assert(
    current.StackName === stack &&
      out.ReleaseOwner === "nyaypath-winter-v1" &&
      current.Tags?.some((t) => t.Key === "Project" && t.Value === "NyayPath"),
    "Refusing unrelated stack",
  );
  assert(
    ["CREATE_COMPLETE", "UPDATE_COMPLETE", "UPDATE_ROLLBACK_COMPLETE"].includes(
      current.StackStatus,
    ),
    "Inspect the current stack status before updating",
  );
  assert(
    /^[a-z0-9]+$/.test(out.AppId) &&
      out.SiteUrl === "https://demo." + out.AppId + ".amplifyapp.com",
    "Unexpected Amplify site",
  );
  assert(
    /^https:\/\/[a-z0-9]+\.execute-api\.ap-south-1\.amazonaws\.com$/.test(
      out.ApiUrl,
    ),
    "Unexpected API endpoint",
  );
  assert(
    (!bridge && out.BridgeUrl === undefined) ||
      (/^https:\/\/[a-z0-9]+\.execute-api\.ap-south-1\.amazonaws\.com$/.test(
        out.BridgeUrl,
      ) &&
        /^[a-z0-9]{20,30}$/.test(out.BridgeClientId) &&
        /^ap-south-1_[A-Za-z0-9]{6,12}$/.test(out.BridgeUserPool) &&
        (out.BridgeAuthUrl === undefined ||
          /^https:\/\/[a-z0-9-]+\.auth\.ap-south-1\.amazoncognito\.com$/.test(out.BridgeAuthUrl)) &&
        out.BridgeUrl !== out.ApiUrl),
    "Unexpected Bridge endpoint",
  );
  return out;
}
// Google sign-in is opt-in: set GOOGLE_CLIENT_ID (not secret) and store the
// client secret in Secrets Manager as <stack>/google-oauth {"client_secret": ...}.
// Without the variable, SAM keeps the stack's previous value.
function googleArgs() {
  const id = process.env.GOOGLE_CLIENT_ID;
  if (!id) return [];
  assert(/^[0-9]+-[a-z0-9]+\.apps\.googleusercontent\.com$/.test(id), "GOOGLE_CLIENT_ID is not a Google web client ID");
  const prefix = process.env.GOOGLE_AUTH_PREFIX;
  return ["--parameter-overrides", `GoogleClientId=${id}`, ...(prefix ? [`AuthPrefix=${prefix}`] : [])];
}
export const siteConfig = (out) => ({
  api: out.ApiUrl,
  bridge: {
    url: out.BridgeUrl,
    clientId: out.BridgeClientId,
    userPoolId: out.BridgeUserPool,
    region: "ap-south-1",
    ...(out.BridgeAuthUrl ? { authDomain: out.BridgeAuthUrl } : {}),
  },
});
async function publish(io, out, release) {
  const args = ["--app-id", out.AppId, ...branchArgs];
  const body = release.bind(siteConfig(out));
  const { jobId, zipUploadUrl } = io.aws(
    "amplify",
    "create-deployment",
    ...args,
  );
  const url = new URL(zipUploadUrl);
  assert(
    jobId &&
      url.protocol === "https:" &&
      url.hostname.endsWith(".amazonaws.com"),
    "Invalid upload destination",
  );
  // The presigned URL accepts repeated PUTs, so a stalled upload is retried.
  let uploaded;
  for (let attempt = 1; ; attempt++) {
    try {
      uploaded = await io.request(zipUploadUrl, { method: "PUT", body });
      if (uploaded.ok || attempt === 3 || uploaded.status < 400 || (uploaded.status !== 400 && uploaded.status < 500)) break;
    } catch (e) {
      if (attempt === 3) throw e;
    }
    console.log(`Upload attempt ${attempt} failed; retrying.`);
  }
  if (!uploaded.ok) {
    const detail = String(await uploaded.text?.().catch(() => "")).match(/<Code>([^<]+)<\/Code>/)?.[1];
    throw Error("Upload failed with status " + uploaded.status + (detail ? " (" + detail + ")" : ""));
  }
  io.aws("amplify", "start-deployment", ...args, "--job-id", jobId);
  for (let i = 0; i < 120; i++) {
    const { job } = io.aws("amplify", "get-job", ...args, "--job-id", jobId);
    const state = job.summary.status;
    if (state === "SUCCEED") return;
    assert(
      ["CREATED", "PENDING", "PROVISIONING", "RUNNING"].includes(state),
      "Amplify deployment ended with " + state,
    );
    await io.sleep(5000);
  }
  throw Error(
    "Check Amplify job status before retrying. The job took over 10 minutes.",
  );
}

async function checkSite(io, out, release) {
  const { SiteUrl: base, ApiUrl: api } = out;
  // Allow the domain, TLS and the latest files time to propagate before starting workflows.
  for (let i = 0; ; i++) {
    try {
      const root = await io.request(base + "/");
      assert(
        root.ok && (await root.text()).trim() === release.index.trim(),
        "Unexpected homepage version",
      );
      assert(
        root.headers
          .get("content-security-policy")
          ?.includes("frame-ancestors 'none'"),
        "Missing browser protection headers",
      );
      const config = await io.request(base + "/nyaypath.json");
      assert(
        config.ok &&
          JSON.stringify(await config.json()) ===
            JSON.stringify(siteConfig(out)),
        "Unexpected API binding",
      );
      const main = release.index.match(/src="(\/assets\/index-[\w-]+\.js)"/)[1];
      for (const path of [
        main,
        "/runtime/ort-wasm-simd-threaded.jsep.mjs",
        "/runtime/ort-wasm-simd-threaded.jsep.wasm",
      ]) {
        const asset = await io.request(base + path, { method: "HEAD" });
        const type = asset.headers.get("content-type") || "";
        assert(
          asset.ok &&
            type.includes(
              path.endsWith(".wasm") ? "application/wasm" : "javascript",
            ),
          "Check MIME type and availability of " + path,
        );
      }
      break;
    } catch (error) {
      if (i === 17) throw error;
      await io.sleep(5000);
    }
  }
  // The Bridge must refuse anonymous calls and allow only the site origin.
  const anonymous = await io.request(out.BridgeUrl + "/matters", {
    headers: { Origin: base },
  });
  assert.equal(anonymous.status, 401, "Bridge accepted an anonymous call");
  const preflight = await io.request(out.BridgeUrl + "/matters", {
    method: "OPTIONS",
    headers: {
      Origin: base,
      "Access-Control-Request-Method": "POST",
      "Access-Control-Request-Headers": "authorization,content-type",
    },
  });
  assert(
    preflight.headers.get("access-control-allow-origin") === base,
    "Bridge CORS is not limited to the site",
  );
  for (const [sample, check] of [
    [0, (r) => r.flags.includes("mismatch")],
    [
      1,
      (r) =>
        r.deadline === "2026-12-27" &&
        r.flags.includes("short") &&
        r.flags.includes("eraCheck"),
    ],
    [2, (r) => r.reason === "unsupported" && !r.deadline],
  ]) {
    const response = await io.request(api + "/v1/samples/" + sample, {
      headers: { Origin: base },
    });
    assert(response.ok, "Sample endpoint status " + response.status);
    assert(
      response.headers.get("access-control-allow-origin") === base,
      "Missing expected API origin",
    );
    const result = await response.json();
    assert(
      result.trace.mode === "SYNTHETIC" && check(result),
      "Unexpected result for sample " + sample,
    );
  }
}
export async function execute(
  args,
  io = operations,
  release = verifyRelease(),
) {
  assert(
    io.aws("sts", "get-caller-identity").Account === args.account,
    "The nyaypath profile points at a different account",
  );
  let out = inspect(io, !!args.smoke);
  if (!args.smoke) {
    io.sam([
      "deploy",
      ...target,
      ...stackArgs,
      "--template-file",
      "release/template.yaml",
      "--resolve-s3",
      "--s3-prefix",
      stack,
      "--capabilities",
      "CAPABILITY_IAM",
      "--tags",
      "Project=NyayPath",
      "--no-confirm-changeset",
      "--no-fail-on-empty-changeset",
      ...googleArgs(),
    ]);
    out = inspect(io);
    assert(out, "Stack outputs unavailable");
    await publish(io, out, release);
  }
  assert(out, "The demo stack is missing");
  await checkSite(io, out, release);
  return out.SiteUrl;
}

if (import.meta.main) {
  try {
    const args = options(process.argv.slice(2));
    const url = await execute(args);
    console.log(
      "OK   Website, runtime headers, API origin and all three samples verified at",
      url,
    );
  } catch (e) {
    console.error(
      "Release stopped.",
      e.message.replace(/https?:\/\/\S+\?\S+/g, "[redacted URL]"),
    );
    process.exitCode = 1;
  }
}
