import https from "node:https";

export interface GoogleHttpsRequestOptions {
  url: string;
  method: "GET" | "POST";
  headers?: Record<string, string>;
  body?: string;
  timeoutMs?: number;
  retries?: number;
}

export interface GoogleHttpsResponse {
  status: number;
  ok: boolean;
  text: string;
  json: () => unknown;
}

const RETRYABLE_NETWORK_CODES = new Set([
  "ETIMEDOUT",
  "ECONNRESET",
  "ECONNREFUSED",
  "EAI_AGAIN",
  "ENETUNREACH",
  "EHOSTUNREACH",
  "EPIPE",
  "ERR_SOCKET_TIMEOUT",
]);

function extractErrorCode(err: unknown): string | undefined {
  if (!err || typeof err !== "object") return undefined;
  const record = err as { code?: unknown; cause?: unknown };
  if (typeof record.code === "string") return record.code;
  if (record.cause && typeof record.cause === "object") {
    const causeCode = (record.cause as { code?: unknown }).code;
    if (typeof causeCode === "string") return causeCode;
  }
  return undefined;
}

function sendSingleIpv4Request(
  options: GoogleHttpsRequestOptions
): Promise<GoogleHttpsResponse> {
  const timeoutMs = options.timeoutMs ?? 15_000;
  const parsedUrl = new URL(options.url);

  return new Promise((resolve, reject) => {
    const headers: Record<string, string> = {
      Accept: "application/json",
      ...options.headers,
    };

    const bodyBuffer =
      options.body !== undefined ? Buffer.from(options.body, "utf8") : undefined;
    if (bodyBuffer) {
      headers["Content-Length"] = String(bodyBuffer.byteLength);
    }

    // Force IPv4 (`family: 4`) to avoid Node's 250ms Happy-Eyeballs timeout
    // failing on networks where IPv6 returns ENETUNREACH while IPv4 TLS is connecting.
    const req = https.request(
      {
        protocol: parsedUrl.protocol,
        hostname: parsedUrl.hostname,
        port: parsedUrl.port ? Number(parsedUrl.port) : 443,
        path: `${parsedUrl.pathname}${parsedUrl.search}`,
        method: options.method,
        headers,
        family: 4,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (chunk: Buffer) => chunks.push(chunk));
        res.on("end", () => {
          const text = Buffer.concat(chunks).toString("utf8");
          const status = res.statusCode ?? 0;
          resolve({
            status,
            ok: status >= 200 && status < 300,
            text,
            json: () => JSON.parse(text) as unknown,
          });
        });
        res.on("error", reject);
      }
    );

    req.setTimeout(timeoutMs, () => {
      const timeoutError = new Error(
        `Google HTTPS request timed out after ${timeoutMs}ms`
      ) as Error & { code?: string };
      timeoutError.code = "ETIMEDOUT";
      req.destroy(timeoutError);
    });

    req.on("error", reject);

    if (bodyBuffer) {
      req.write(bodyBuffer);
    }
    req.end();
  });
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function googleHttpsRequest(
  options: GoogleHttpsRequestOptions
): Promise<GoogleHttpsResponse> {
  const maxRetries = options.retries ?? 1;
  let lastError: unknown;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await sendSingleIpv4Request(options);
    } catch (err) {
      lastError = err;
      const code = extractErrorCode(err);
      const isRetryable = code ? RETRYABLE_NETWORK_CODES.has(code) : false;

      if (!isRetryable || attempt === maxRetries) {
        throw err;
      }

      await sleep(300 * (attempt + 1));
    }
  }

  throw lastError;
}
