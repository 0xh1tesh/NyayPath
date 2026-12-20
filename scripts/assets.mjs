import {
  mkdirSync,
  existsSync,
  copyFileSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { createHash } from "node:crypto";
import { dirname } from "node:path";
const root = "public/runtime/";
function copy(from, to) {
  mkdirSync(dirname(root + to), { recursive: true });
  copyFileSync("node_modules/" + from, root + to);
}
for (const lang of ["eng", "hin", "tel", "tam", "mar", "kan", "ben", "mal"])
  copy(
    "@tesseract.js-data/" +
      lang +
      "/4.0.0_best_int/" +
      lang +
      ".traineddata.gz",
    lang + ".traineddata.gz",
  );
copy("tesseract.js/dist/worker.min.js", "worker.min.js");
copy(
  "tesseract.js-core/tesseract-core-lstm.wasm.js",
  "tesseract-core-lstm.wasm.js",
);
for (const file of ["espeak-ng.js", "espeak-ng.data", "COPYING"])
  copy("@echogarden/espeak-ng-emscripten/" + file, file);
for (const name of [
  "ort-wasm-simd-threaded.jsep.wasm",
  "ort-wasm-simd-threaded.jsep.mjs",
])
  copy("onnxruntime-web/dist/" + name, name);
const notices = [
  "NyayPath runtime components",
  "Bundled module licenses are at /third-party.txt.",
  "eSpeak NG (GPL-3.0) license at /runtime/COPYING",
  "Source and build instructions: https://github.com/echogarden-project/espeak-ng-emscripten",
  "Engine source: https://github.com/echogarden-project/espeak-ng/tree/fork",
  "Tesseract language data: https://github.com/tesseract-ocr/tessdata_fast",
  "Whisper Base: https://huggingface.co/Xenova/whisper-base/tree/64da57285918e20ea79ea5c88eed7197933abaa8",
  "ONNX Runtime Web: https://github.com/microsoft/onnxruntime",
];
for (const pkg of [
  "@fontsource/eb-garamond",
  "@fontsource/lato",
  "@fontsource/noto-sans-devanagari",
  "@fontsource/noto-sans-tamil",
  "@fontsource/noto-sans-telugu",
  "@fontsource/noto-sans-kannada",
  "@fontsource/noto-sans-bengali",
  "@fontsource/noto-sans-malayalam",
  "tesseract.js",
  "tesseract.js-core",
  "@huggingface/transformers",
  "pdfjs-dist",
]) {
  notices.push(
    pkg,
    readFileSync(
      "node_modules/" +
        pkg +
        "/LICENSE" +
        (pkg === "tesseract.js" ? ".md" : ""),
      "utf8",
    ),
  );
}
writeFileSync(root + "notices.txt", notices.join("\n\n"));
const manifest = JSON.parse(readFileSync("scripts/whisper.json"));
for (const [file, sha] of Object.entries(manifest)) {
  const dest = root + "whisper-base/" + file;
  if (existsSync(dest) && digest(readFileSync(dest)) === sha) continue;
  const cache = ".model-cache-base/" + file;
  let data;
  if (existsSync(cache)) data = readFileSync(cache);
  else {
    const res = await fetch(
      "https://huggingface.co/Xenova/whisper-base/resolve/64da57285918e20ea79ea5c88eed7197933abaa8/" +
        file,
    );
    if (!res.ok) throw Error(file + " " + res.status);
    data = Buffer.from(await res.arrayBuffer());
  }
  if (digest(data) !== sha) throw Error("Check failed for " + file);
  mkdirSync(dirname(dest), { recursive: true });
  writeFileSync(dest, data);
}
function digest(data) {
  return createHash("sha256").update(data).digest("hex");
}
