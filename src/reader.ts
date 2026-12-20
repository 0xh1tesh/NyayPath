import { extract, samples, type Key } from "./engine";
import workerPath from "pdfjs-dist/build/pdf.worker.min.mjs?url";
type Line = { text: string; page: number; bbox?: number[] };
export type Paper = {
  name: string;
  images: string[];
  text: string;
  sample: boolean;
  sampleId?: number;
  info: ReturnType<typeof extract>;
  crops: Partial<Record<Key, { image?: string; page: number; quote: string }>>;
};
function canvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = Math.ceil(w);
  c.height = Math.ceil(h);
  const g = c.getContext("2d", { alpha: false })!;
  g.fillStyle = "white";
  g.fillRect(0, 0, w, h);
  return g;
}
export function bounds(box: number[]) {
  return (
    box.length === 4 &&
    box.every((n) => Number.isFinite(n) && n >= 0 && n <= 1) &&
    box[0] < box[2] &&
    box[1] < box[3]
  );
}
function finish(
  name: string,
  pages: HTMLCanvasElement[],
  lines: Line[],
  sample = false,
): Paper {
  const text = lines.map((l) => l.text).join("\n");
  const info = extract(text);
  const crops: Paper["crops"] = {};
  for (const [id, index] of Object.entries(info.lines)) {
    const { text: quote, bbox, page } = lines[index];
    let image;
    if (bbox && bounds(bbox)) {
      const [t, l, b, r] = bbox,
        c = pages[page];
      const x = Math.max(0, Math.floor(l * c.width) - 8),
        y = Math.max(0, Math.floor(t * c.height) - 9);
      const w = Math.min(c.width, Math.ceil(r * c.width) + 8) - x,
        h = Math.min(c.height, Math.ceil(b * c.height) + 9) - y;
      const ctx = canvas(w, h);
      ctx.drawImage(c, x, y, w, h, 0, 0, w, h);
      image = ctx.canvas.toDataURL();
    }
    crops[id as Key] = { image, page, quote };
  }
  return {
    name,
    text,
    images: pages.map((p) => p.toDataURL("image/jpeg", 0.94)),
    info,
    crops,
    sample,
  };
}
export function typed(text: string) {
  return finish(
    "",
    [],
    text
      .trim()
      .split(/\r?\n/)
      .map((text) => ({ text, page: 0 })),
  );
}
export function sampleDoc(n: number) {
  const ctx = canvas(1120, 1410);
  ctx.fillStyle = "#193459";
  ctx.fillRect(80, 120, 960, 4);
  const lines = samples[n].map((text, i) => {
    const y = i === 0 ? 96 : 116 + 74 * i;
    ctx.font =
      i === 0
        ? "bold 36px Georgia"
        : i === 1
          ? "bold 42px Georgia"
          : "30px Georgia";
    const w = Math.min(ctx.measureText(text).width, 940);
    ctx.fillText(text, 82, y, 940);
    return {
      text,
      page: 0,
      bbox: [(y - 35) / 1410, 82 / 1120, (y + 8) / 1410, (82 + w) / 1120],
    };
  });
  ctx.font = "bold 20px Arial";
  ctx.fillStyle = "#89501e";
  ctx.fillText(
    "NYAYPATH    /    FICTIONAL SAMPLE    •    FOR DEMONSTRATION ONLY",
    82,
    1320,
  );
  return { ...finish(samples[n][1], [ctx.canvas], lines, true), sampleId: n };
}
export async function readDoc(
  file: File,
  language: number,
  onUpdate: (n: number) => void,
  signal: AbortSignal,
) {
  if (!file.size || file.size > 15 * 1024 ** 2) throw Error("size");
  const pages: HTMLCanvasElement[] = [];
  const lines: Line[] = [];
  const pdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name);
  if (pdf) {
    const lib = await import("pdfjs-dist");
    lib.GlobalWorkerOptions.workerSrc = workerPath;
    const task = lib.getDocument({
      data: await file.arrayBuffer(),
      useSystemFonts: true,
    });
    const doc = await task.promise;
    try {
      if (doc.numPages > 5) throw Error("size");
      for (let i = 1; i <= doc.numPages; i++) {
        signal.throwIfAborted();
        const p = await doc.getPage(i);
        const v = p.getViewport({ scale: 1 }),
          viewport = p.getViewport({
            scale: Math.min(3, 2150 / Math.max(v.width, v.height)),
          });
        const g = canvas(viewport.width, viewport.height);
        await p.render({ canvas: g.canvas, viewport }).promise;
        pages.push(g.canvas);
      }
    } finally {
      await task.destroy();
    }
  } else {
    if (!/image\/(jpe?g|png|webp)/i.test(file.type)) throw Error("format");
    const image = await createImageBitmap(file, {
      imageOrientation: "from-image",
    });
    const scale = Math.min(2, 2250 / Math.max(image.width, image.height));
    const ctx = canvas(image.width * scale, image.height * scale);
    ctx.drawImage(image, 0, 0, ctx.canvas.width, ctx.canvas.height);
    image.close();
    pages.push(ctx.canvas);
  }
  const { createWorker } = await import("tesseract.js");
  signal.throwIfAborted();
  const root = location.origin + "/runtime/";
  let page = 0;
  const worker = await createWorker(
    ["eng", "eng+hin", "eng+tel", "eng+tam", "eng+mar", "eng+kan", "eng+ben", "eng+mal"][language],
    1,
    {
      workerPath: root + "worker.min.js",
      corePath: root + "tesseract-core-lstm.wasm.js",
      langPath: root,
      cacheMethod: "none",
      logger: (m) => {
        if (m.status === "recognizing text")
          onUpdate(Math.round((100 * (page + m.progress)) / pages.length));
      },
    },
  );
  const abort = () => void worker.terminate();
  signal.addEventListener("abort", abort);
  try {
    for (const c of pages) {
      signal.throwIfAborted();
      const { data } = await worker.recognize(
        c,
        {},
        { text: true, blocks: true },
      );
      const result =
        data.blocks?.flatMap((b) => b.paragraphs.flatMap((p) => p.lines)) ?? [];
      if (!result.length)
        lines.push(...data.text.split("\n").map((text) => ({ text, page })));
      for (const line of result) {
        const { x0, y0, x1, y1 } = line.bbox;
        lines.push({
          page,
          text: line.text.trim(),
          bbox:
            line.confidence >= 65
              ? [y0 / c.height, x0 / c.width, y1 / c.height, x1 / c.width]
              : undefined,
        });
      }
      page++;
    }
    return finish(file.name, pages, lines);
  } finally {
    signal.removeEventListener("abort", abort);
    await worker.terminate();
  }
}
