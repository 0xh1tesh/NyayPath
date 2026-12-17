import { env, pipeline } from "@huggingface/transformers";
env.allowRemoteModels = false;
env.allowLocalModels = true;
env.useBrowserCache = false;
env.localModelPath = self.location.origin + "/runtime/";
const wasm = env.backends.onnx.wasm!;
wasm.numThreads = 1;
wasm.wasmPaths = env.localModelPath;
self.onmessage = async ({ data }) => {
  try {
    const transcribe = await pipeline(
      "automatic-speech-recognition",
      "whisper-base",
      { dtype: "q8", device: "wasm" },
    );
    const result = await transcribe(data.audio, {
      language: data.lang,
      task: "transcribe",
      max_new_tokens: 180,
    });
    self.postMessage({
      text: Array.isArray(result) ? result[0].text : result.text,
    });
  } catch (e) {
    self.postMessage({
      error: true,
      debug: import.meta.env.DEV ? String(e) : undefined,
    });
  }
};
