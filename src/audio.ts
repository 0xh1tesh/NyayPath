let context: AudioContext | undefined;
let generation = 0;
export function silence() {
  generation++;
  window.speechSynthesis?.cancel();
  if (context) void context.close();
  context = undefined;
}
// Speech codes in the order of languages.ts.
const speech = ["en", "hi", "te", "ta", "mr", "kn", "bn", "ml"];
export async function speak(text: string, lang: number, done: () => void) {
  silence();
  const id = generation,
    locale = (speech[lang] ?? "en") + "-IN";
  const voice = window.speechSynthesis
    ?.getVoices()
    .find((v) => v.localService && v.lang === locale);
  if (voice) {
    const u = new SpeechSynthesisUtterance(text);
    u.voice = voice;
    u.lang = locale;
    u.rate = 0.92;
    u.onend = u.onerror = () => {
      if (id === generation) done();
    };
    window.speechSynthesis.speak(u);
    return;
  }
  const ctx = (context = new AudioContext());
  const path = location.origin + "/runtime/";
  const factory = (await import(/* @vite-ignore */ path + "espeak-ng.js"))
    .default;
  const lib = await factory({ locateFile: (file: string) => path + file });
  if (id !== generation) return;
  const engine = new lib.eSpeakNGWorker();
  const code = speech[lang] ?? "en";
  engine.set_voice(code, code, 0, 0, 0);
  engine.set_rate(150);
  const chunks: Int16Array[] = [];
  engine.synthesize(text, (chunk: Int16Array) => {
    chunks.push(chunk);
    return 0;
  });
  const buffer = ctx.createBuffer(
    1,
    chunks.reduce((s, x) => s + x.length, 0),
    engine.get_samplerate(),
  );
  lib.destroy(engine);
  const data = buffer.getChannelData(0);
  let i = 0;
  for (const chunk of chunks) for (const x of chunk) data[i++] = x / 32768;
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.connect(ctx.destination);
  source.onended = () => {
    if (id === generation) done();
  };
  source.start();
}
export async function captureSpeech(
  stream: MediaStream,
  finish: (samples: Float32Array) => void,
) {
  const ctx = new AudioContext({ sampleRate: 16000 });
  try {
    await ctx.audioWorklet.addModule("/capture.js");
    const input = ctx.createMediaStreamSource(stream);
    const recorder = new AudioWorkletNode(ctx, "nyaypath-capture");
    const samples = new Float32Array(25 * 16000);
    let count = 0,
      stopped = false;
    recorder.port.onmessage = ({ data }: { data: Float32Array }) => {
      const size = Math.min(data.length, samples.length - count);
      samples.set(data.subarray(0, size), count);
      count += size;
    };
    input.connect(recorder).connect(ctx.destination);
    await ctx.resume();
    return {
      stop() {
        if (stopped) return;
        stopped = true;
        stream.getTracks().forEach((t) => t.stop());
        input.disconnect();
        recorder.disconnect();
        recorder.port.close();
        void ctx.close();
        finish(samples.subarray(0, count));
      },
    };
  } catch (e) {
    await ctx.close();
    throw e;
  }
}
export async function dictate(
  samples: Float32Array,
  language: number,
  signal: AbortSignal,
) {
  const audible = (value: number) => Math.abs(value) > 0.012;
  const first = samples.findIndex(audible),
    last = samples.findLastIndex(audible);
  if (first < 0 || last - first < 4000) throw Error("audio");
  const audio = samples.slice(Math.max(0, first - 1600), last + 2400);
  signal.throwIfAborted();
  const worker = new Worker(new URL("./listen.worker.ts", import.meta.url), {
    type: "module",
  });
  return await new Promise<string>((resolve, reject) => {
    const timer = setTimeout(() => end(), 90000);
    const end = (text?: string) => {
      clearTimeout(timer);
      worker.terminate();
      text?.trim() ? resolve(text.trim()) : reject(Error("audio"));
    };
    signal.addEventListener("abort", () => end(), { once: true });
    worker.onmessage = (e) => end(e.data.text);
    worker.onerror = () => end();
    worker.postMessage({ audio, lang: speech[language] ?? "en" });
  });
}
