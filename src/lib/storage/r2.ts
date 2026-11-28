import https from "node:https";
import {
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { NodeHttpHandler } from "@smithy/node-http-handler";
import { ServiceUnavailableError } from "@/lib/errors";

const DEFAULT_R2_BUCKET = "3almny-lectures";

export interface R2ConfigStatus {
  configured: boolean;
  bucket: string;
  hasEndpoint: boolean;
  missingKeys: string[];
}

interface ResolvedR2Config {
  endpoint: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
}

const globalForR2 = globalThis as unknown as {
  r2Client?: S3Client;
  r2ClientSignature?: string;
};

function readTrimmedEnv(name: string): string {
  return (process.env[name] ?? "").trim();
}

function resolveR2Endpoint(): string {
  const explicitS3Api = readTrimmedEnv("S3_API");
  if (explicitS3Api) {
    return explicitS3Api.replace(/\/+$/, "");
  }

  const accountId =
    readTrimmedEnv("CLOUD_FLARE_R2_ID") || readTrimmedEnv("R2_ACCOUNT_ID");
  if (accountId) {
    return `https://${accountId}.r2.cloudflarestorage.com`;
  }

  return "";
}

export function getR2BucketName(): string {
  return readTrimmedEnv("R2_BUCKET_NAME") || DEFAULT_R2_BUCKET;
}

/**
 * Safe public status summary for UI/API diagnostics (never exposes credentials).
 */
export function getR2ConfigStatus(): R2ConfigStatus {
  const endpoint = resolveR2Endpoint();
  const bucket = getR2BucketName();
  const accessKeyId = readTrimmedEnv("R2_ACCESS_KEY_ID");
  const secretAccessKey = readTrimmedEnv("R2_SECRET_ACCESS_KEY");

  const missingKeys: string[] = [];
  if (!endpoint) missingKeys.push("S3_API");
  if (!accessKeyId) missingKeys.push("R2_ACCESS_KEY_ID");
  if (!secretAccessKey) missingKeys.push("R2_SECRET_ACCESS_KEY");

  return {
    configured: missingKeys.length === 0,
    bucket,
    hasEndpoint: Boolean(endpoint),
    missingKeys,
  };
}

function resolveRequiredR2Config(): ResolvedR2Config {
  const status = getR2ConfigStatus();
  if (!status.configured) {
    console.error(
      `[r2] Storage unavailable. Missing env vars: ${status.missingKeys.join(", ")}`
    );
    throw new ServiceUnavailableError(
      "File uploads are temporarily unavailable. Please try again shortly.",
      "R2_NOT_CONFIGURED"
    );
  }

  return {
    endpoint: resolveR2Endpoint(),
    bucket: status.bucket,
    accessKeyId: readTrimmedEnv("R2_ACCESS_KEY_ID"),
    secretAccessKey: readTrimmedEnv("R2_SECRET_ACCESS_KEY"),
  };
}

export function assertR2Configured(): void {
  resolveRequiredR2Config();
}

function getR2Client(): { client: S3Client; bucket: string } {
  const config = resolveRequiredR2Config();
  const signature = `${config.endpoint}|${config.bucket}|${config.accessKeyId.slice(0, 6)}`;

  if (globalForR2.r2Client && globalForR2.r2ClientSignature === signature) {
    return { client: globalForR2.r2Client, bucket: config.bucket };
  }

  const ipv4HttpsAgent = new https.Agent({
    keepAlive: true,
    family: 4,
    maxSockets: 25,
  });

  const client = new S3Client({
    region: "auto",
    endpoint: config.endpoint,
    forcePathStyle: true,
    credentials: {
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
    },
    requestHandler: new NodeHttpHandler({
      httpsAgent: ipv4HttpsAgent,
      connectionTimeout: 15_000,
      requestTimeout: 60_000,
    }),
  });

  globalForR2.r2Client = client;
  globalForR2.r2ClientSignature = signature;

  return { client, bucket: config.bucket };
}

export function buildLecturePrefix(userId: string, lectureId: string): string {
  return `users/${userId}/lectures/${lectureId}/`;
}

export function buildLecturePdfKey(userId: string, lectureId: string): string {
  return `${buildLecturePrefix(userId, lectureId)}source.pdf`;
}

export function buildLectureSourcePptxKey(
  userId: string,
  lectureId: string
): string {
  return `${buildLecturePrefix(userId, lectureId)}source.pptx`;
}

export function buildSlideImageKey(
  userId: string,
  lectureId: string,
  slideNumber: number
): string {
  const padded = String(slideNumber).padStart(3, "0");
  return `${buildLecturePrefix(userId, lectureId)}slides/slide-${padded}.png`;
}

export async function uploadBufferToR2(
  key: string,
  body: Buffer | Uint8Array,
  contentType: string
): Promise<void> {
  const { client, bucket } = getR2Client();

  await client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: body,
      ContentType: contentType,
      ContentLength: body.byteLength,
    })
  );
}

export async function headR2Object(
  key: string
): Promise<{ exists: boolean; contentLength: number; contentType?: string }> {
  const { client, bucket } = getR2Client();

  try {
    const result = await client.send(
      new HeadObjectCommand({
        Bucket: bucket,
        Key: key,
      })
    );
    return {
      exists: true,
      contentLength: Number(result.ContentLength ?? 0),
      contentType: result.ContentType,
    };
  } catch (error) {
    const statusCode = (error as { $metadata?: { httpStatusCode?: number } })
      ?.$metadata?.httpStatusCode;
    const name = (error as { name?: string })?.name;
    if (statusCode === 404 || name === "NotFound" || name === "NoSuchKey") {
      return { exists: false, contentLength: 0 };
    }
    throw error;
  }
}

export async function getBufferFromR2(
  key: string,
  range?: string
): Promise<Buffer> {
  const { client, bucket } = getR2Client();

  const result = await client.send(
    new GetObjectCommand({
      Bucket: bucket,
      Key: key,
      ...(range ? { Range: range } : {}),
    })
  );

  if (!result.Body) {
    throw new Error(`R2 object body was empty for key "${key}".`);
  }

  const bytes = await result.Body.transformToByteArray();
  return Buffer.from(bytes);
}

export async function getSignedR2PutUrl(
  key: string,
  contentType: string,
  contentLength: number,
  expiresInSeconds = 300
): Promise<string> {
  const { client, bucket } = getR2Client();

  const command = new PutObjectCommand({
    Bucket: bucket,
    Key: key,
    ContentType: contentType,
    ContentLength: contentLength,
  });

  return getSignedUrl(client, command, { expiresIn: expiresInSeconds });
}

export async function getSignedR2GetUrl(
  key: string,
  expiresInSeconds = 3600
): Promise<string> {
  const { client, bucket } = getR2Client();

  const command = new GetObjectCommand({
    Bucket: bucket,
    Key: key,
  });

  return getSignedUrl(client, command, { expiresIn: expiresInSeconds });
}

export async function deleteR2Prefix(prefix: string): Promise<number> {
  const { client, bucket } = getR2Client();
  let deletedCount = 0;
  let continuationToken: string | undefined;

  do {
    const listResponse = await client.send(
      new ListObjectsV2Command({
        Bucket: bucket,
        Prefix: prefix,
        ContinuationToken: continuationToken,
      })
    );

    const keys = (listResponse.Contents ?? [])
      .map((item) => item.Key)
      .filter((key): key is string => Boolean(key));

    if (keys.length > 0) {
      await client.send(
        new DeleteObjectsCommand({
          Bucket: bucket,
          Delete: {
            Objects: keys.map((Key) => ({ Key })),
            Quiet: true,
          },
        })
      );
      deletedCount += keys.length;
    }

    continuationToken = listResponse.IsTruncated
      ? listResponse.NextContinuationToken
      : undefined;
  } while (continuationToken);

  return deletedCount;
}
