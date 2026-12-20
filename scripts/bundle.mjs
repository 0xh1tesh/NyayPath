import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  readFileSync,
  readdirSync,
  mkdirSync,
  writeFileSync,
  lstatSync,
} from "node:fs";
import { dirname } from "node:path";
import { zipSync, unzipSync, strToU8, strFromU8 } from "fflate";

export const files = [
  "template.yaml",
  "Gateway/api.mjs",
  "DemoRules/evaluate.mjs",
  "Probe/handler.mjs",
  "BridgeFunction/bridge.mjs",
  "BridgeValidator/validate.mjs",
  "BridgeReminders/remind.mjs",
];
const sha = (data) => createHash("sha256").update(data).digest("hex");
const top = [
  "index.html",
  "capture.js",
  "mark.svg",
  "court.png",
  "nyaypath.json",
  "third-party.txt",
];
const runtime = [
  "worker.min.js",
  "tesseract-core-lstm.wasm.js",
  "eng.traineddata.gz",
  "hin.traineddata.gz",
  "tel.traineddata.gz",
  "tam.traineddata.gz",
  "mar.traineddata.gz",
  "kan.traineddata.gz",
  "ben.traineddata.gz",
  "mal.traineddata.gz",
  "espeak-ng.js",
  "espeak-ng.data",
  "COPYING",
  "notices.txt",
  "ort-wasm-simd-threaded.jsep.wasm",
  "ort-wasm-simd-threaded.jsep.mjs",
  ...Object.keys(JSON.parse(readFileSync("scripts/whisper.json"))).map(
    (x) => "whisper-base/" + x,
  ),
].map((x) => "runtime/" + x);
function list(dir, prefix = "") {
  assert(lstatSync(dir).isDirectory(), "Expected a directory");
  return readdirSync(dir, { withFileTypes: true })
    .flatMap((entry) => {
      const name = prefix + entry.name;
      if (entry.isDirectory()) return list(dir + "/" + entry.name, name + "/");
      assert(
        lstatSync(dir + "/" + entry.name).isFile(),
        "Refusing non-file " + name,
      );
      return [name];
    })
    .sort();
}
function checkSite(site) {
  for (const key of [...top, ...runtime])
    assert(site[key]?.length, "Missing " + key);
  for (const key of Object.keys(site)) {
    assert(
      top.includes(key) ||
        runtime.includes(key) ||
        /^assets\/[\w.-]+-[\w-]{8}\.(?:js|mjs|css|woff2?|wasm)$/.test(key),
      "Unexpected site artifact " + key,
    );
  }
  assert.deepEqual(JSON.parse(strFromU8(site["nyaypath.json"])), {
    api: null,
    bridge: null,
  });
  const html = strFromU8(site["index.html"]);
  assert.match(html, /\/assets\/index-[\w-]+\.js/);
  for (const [, path] of html.matchAll(/(?:src|href)="\/([^"]+)"/g))
    assert(site[path]?.length, "Broken reference " + path);
}
function zip(site) {
  return zipSync(site, { level: 1, mtime: new Date(2020, 0, 1) });
}
export function packageRelease() {
  const dir = "release/";
  mkdirSync(dir, { recursive: true });
  assert(lstatSync(dir).isDirectory());
  const hashes = {};
  function save(name, data) {
    const path = dir + name;
    mkdirSync(dirname(path), { recursive: true });
    assert(lstatSync(dirname(path)).isDirectory());
    const previous = lstatSync(path, { throwIfNoEntry: false });
    assert(!previous || previous.isFile(), "Unexpected output type");
    writeFileSync(path, data);
    hashes[name] = sha(data);
  }
  const site = Object.fromEntries(
    list("dist").map((path) => [path, readFileSync("dist/" + path)]),
  );
  checkSite(site);
  for (const file of files) save(file, readFileSync(".aws-sam/build/" + file));
  save("site.zip", zip(site));
  save("manifest.json", JSON.stringify({ sha256: hashes }, null, 2) + "\n");
  console.log(
    "OK   Packaged",
    Object.keys(site).length,
    "website files, template and six functions in release/",
  );
}

export function verifyRelease() {
  const dir = "release/";
  assert.deepEqual(
    list(dir),
    [...files, "site.zip", "manifest.json"].sort(),
    "Unexpected or missing release files",
  );
  const hashes = JSON.parse(readFileSync(dir + "manifest.json")).sha256;
  let archive;
  for (const file of [...files, "site.zip"]) {
    const data = readFileSync(dir + file);
    assert.equal(sha(data), hashes[file], "Changed artifact " + file);
    if (file === "site.zip") archive = data;
  }
  const site = unzipSync(archive);
  checkSite(site);
  return {
    index: strFromU8(site["index.html"]),
    bind(config) {
      return zip({
        ...site,
        "nyaypath.json": strToU8(JSON.stringify(config)),
      });
    },
  };
}
