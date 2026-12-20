// Lambda entry points for the Bridge API, the S3 upload validator and the
// daily reminder job. AWS clients are created here; the logic lives in service.ts.
import { createHash } from "node:crypto";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import type {
  APIGatewayProxyEventV2WithJWTAuthorizer,
  S3Event,
} from "aws-lambda";
import { Bridge, type Files } from "./service";
import { DynamoStore } from "./store";
import { route } from "./http";
import { maxUpload } from "./model";

const s3 = new S3Client({});
const bucket = process.env.DOCS_BUCKET ?? "";
const files: Files = {
  presignPut: (key, type, size) =>
    getSignedUrl(
      s3,
      new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        ContentType: type,
        ContentLength: size,
      }),
      { expiresIn: 300 },
    ),
  presignGet: (key, filename) =>
    getSignedUrl(
      s3,
      new GetObjectCommand({
        Bucket: bucket,
        Key: key,
        ResponseContentDisposition:
          'attachment; filename="' + filename.replace(/[^\w. -]/g, "_") + '"',
        ResponseCacheControl: "no-store",
      }),
      { expiresIn: 60 },
    ),
};
const bridge = () =>
  new Bridge({
    store: new DynamoStore(process.env.BRIDGE_TABLE ?? ""),
    files,
    inviteMinutes: Number(process.env.INVITE_MINUTES || 4320),
  });

export const api = (event: APIGatewayProxyEventV2WithJWTAuthorizer) =>
  route(bridge(), event);

export async function validate(event: S3Event) {
  const service = bridge();
  for (const record of event.Records ?? []) {
    if (record.s3.bucket.name !== bucket) continue;
    const key = decodeURIComponent(record.s3.object.key.replace(/\+/g, " "));
    const object = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
    const digest = createHash("sha256");
    const head: number[] = [];
    let size = 0;
    for await (const chunk of object.Body as AsyncIterable<Uint8Array>) {
      size += chunk.length;
      if (size > maxUpload + 1) break;
      digest.update(chunk);
      if (head.length < 512) head.push(...chunk.subarray(0, 512 - head.length));
    }
    const result = await service.fileArrived(key, {
      size,
      head: Uint8Array.from(head),
      sha256: digest.digest("hex"),
    });
    // Rejected uploads are removed; earlier versions stay intact.
    if (result === "REJECTED" || result === "IGNORED")
      await s3.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
    console.log("upload_validated", result);
  }
}

export const remind = () => bridge().sendReminders();
