import { describe, expect, it, vi } from "vitest";
import { serve } from "../infra/api";
import { handler } from "../infra/evaluate";
import { checkSample } from "../src/cloud";
import { unchangedSample, evaluateSample, agrees } from "../src/sample";
import { samples, extract, assess, notification } from "../src/engine";
import type { State } from "../src/common";
import type { APIGatewayProxyEventV2 } from "aws-lambda";

const endpoint = "https://sample123.execute-api.ap-south-1.amazonaws.com";
function event(sample = "0", method = "GET") {
  return {
    requestContext: { http: { method } },
    pathParameters: { sample },
    rawQueryString: "",
  } as unknown as APIGatewayProxyEventV2;
}
function backend() {
  return {
    reserve: vi.fn(async () => {}),
    run: vi.fn(async (sample: number): Promise<unknown> => handler({ sample })),
    record: vi.fn(
      async (_trace: ReturnType<typeof evaluateSample>["trace"]) => {},
    ),
  };
}
function state(id = 0): State {
  const text = samples[id].join("\n"),
    info = extract(text);
  return {
    paper: {
      sample: true,
      sampleId: id,
      info,
      text,
      crops: {},
      name: "sample",
      images: [],
    },
    fields: info.data,
    kind: info.kind,
    confirmed: true,
    anchor: !info.sensitive,
    uncertain: false,
    fictional: true,
  };
}
const signal = new AbortController().signal;
describe("sample verification", () => {
  it.each([0, 1, 2])(
    "matches the actual browser result and sends only ID %i",
    async (id) => {
      const s = state(id);
      const result = assess(
        s.kind,
        s.fields,
        {},
        s.fictional,
        s.uncertain,
        s.anchor,
      );
      expect(unchangedSample(s, {})).toBe(id);
      expect(agrees(evaluateSample(id), result)).toBe(true);
      const cloud = backend();
      const request = vi.fn(
        async (url: RequestInfo | URL, init?: RequestInit) => {
          expect(init?.body).toBeUndefined();
          expect(init?.credentials).toBe("omit");
          expect(init?.referrerPolicy).toBe("no-referrer");
          if (url === "/nyaypath.json") return Response.json({ api: endpoint });
          expect(url).toBe(endpoint + "/v1/samples/" + id);
          const response = await serve(event(String(id)), cloud);
          expect(response.statusCode).toBe(200);
          expect(response.headers["cache-control"]).toBe("no-store");
          return new Response(response.body);
        },
      );
      expect(await checkSample(id, result, signal, request)).toBe("cloudOK");
      expect(request).toHaveBeenCalledTimes(2);
      expect(cloud.record.mock.calls).toEqual([[result.trace]]);
    },
  );
  it("excludes personal documents, unchecked or edited fields and simulated changes", async () => {
    const s = state();
    for (const change of [
      { paper: { ...s.paper, sample: false } },
      { paper: { ...s.paper, sampleId: undefined } },
      { confirmed: false },
      { fictional: false },
      { uncertain: true },
      { anchor: false },
      { fields: { ...s.fields, amount: "11" } },
    ])
      expect(unchangedSample({ ...s, ...change }, {})).toBeNull();
    expect(
      unchangedSample(s, {
        consumer: await notification("consumer", "2026-12-01"),
      }),
    ).toBeNull();
  });
  it.each([
    event("3"),
    event("01"),
    event("0", "POST"),
    { ...event(), rawQueryString: "field=amount" },
    { ...event(), body: "file" },
  ])(
    "rejects unexpected payloads before starting services",
    async (request) => {
      const cloud = backend();
      expect((await serve(request, cloud)).statusCode).toBe(400);
      expect(cloud.reserve).not.toHaveBeenCalled();
      expect(cloud.run).not.toHaveBeenCalled();
    },
  );
  it("stops on a quota refusal", async () => {
    const cloud = backend();
    cloud.reserve.mockRejectedValueOnce(
      Object.assign(Error("limit"), {
        name: "ConditionalCheckFailedException",
      }),
    );
    expect((await serve(event(), cloud)).statusCode).toBe(429);
    expect(cloud.run).not.toHaveBeenCalled();
  });
  it("withholds unexpected workflow output and service error details", async () => {
    const cloud = backend();
    cloud.run
      .mockResolvedValueOnce({ ...evaluateSample(0), extra: "unexpected" })
      .mockRejectedValueOnce(Error("private"));
    expect((await serve(event(), cloud)).statusCode).toBe(502);
    const res = await serve(event(), cloud);
    expect(res.statusCode).toBe(503);
    expect(res.body).not.toContain("private");
    expect(cloud.record).not.toHaveBeenCalled();
  });
  it("handles offline mode, refuses an unrecognized API host and checks all keys", async () => {
    const local = evaluateSample(0);
    const request = vi
      .fn(async () => Response.json({ api: null }))
      .mockResolvedValueOnce(Response.json({ api: "https://example.org" }));
    expect(await checkSample(0, local, signal, request)).toBe("cloudDown");
    expect(await checkSample(0, local, signal, request)).toBe("local");
    expect(await checkSample(4, local, signal, request)).toBe("local");
    expect(request).toHaveBeenCalledTimes(2);
    expect(
      agrees(Object.fromEntries(Object.entries(local).reverse()), local),
    ).toBe(true);
    const configured = vi
      .fn(async () => Response.json({ api: endpoint }))
      .mockResolvedValueOnce(Response.json({ api: endpoint }))
      .mockResolvedValueOnce(Response.json({ ...local, flags: [] }))
      .mockResolvedValueOnce(Response.json({ api: endpoint }))
      .mockResolvedValueOnce(new Response("", { status: 429 }))
      .mockRejectedValueOnce(Error("offline"));
    expect(await checkSample(0, local, signal, configured)).toBe(
      "cloudMismatch",
    );
    expect(await checkSample(0, local, signal, configured)).toBe("cloudDown");
    expect(await checkSample(0, local, signal, configured)).toBe("cloudDown");
  });
});
