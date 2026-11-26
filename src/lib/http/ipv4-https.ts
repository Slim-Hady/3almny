import https from "node:https";

export interface Ipv4HttpsRequestOptions {
  url: string;
  method: "GET" | "POST" | "PUT" | "DELETE";
  headers?: Record<string, string>;
  body?: string | Buffer;
  /** Per-chunk socket idle timeout (resets whenever data arrives). */
  timeoutMs?: number;
  /** Hard wall-clock cap for the entire request/stream lifecycle. */
  totalTimeoutMs?: number;
  retries?: number;
}

export interface Ipv4HttpsResponse {
  status: number;
  ok: boolean;
  text: string;
  json: <T = unknown>() => T;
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

function sendSingleRequest(
  options: Ipv4HttpsRequestOptions
): Promise<Ipv4HttpsResponse> {
  const timeoutMs = options.timeoutMs ?? 25_000;
  const totalTimeoutMs = options.totalTimeoutMs;
  const parsedUrl = new URL(options.url);

  return new Promise((resolve, reject) => {
    const headers: Record<string, string> = {
      Accept: "application/json",
      ...options.headers,
    };

    const bodyBuffer =
      options.body === undefined
        ? undefined
        : Buffer.isBuffer(options.body)
          ? options.body
          : Buffer.from(options.body, "utf8");

    if (bodyBuffer) {
      headers["Content-Length"] = String(bodyBuffer.byteLength);
    }

    let settled = false;
    let totalTimer: NodeJS.Timeout | undefined;
    const cleanup = () => {
      if (totalTimer) {
        clearTimeout(totalTimer);
        totalTimer = undefined;
      }
    };
    const finishResolve = (res: Ipv4HttpsResponse) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(res);
    };
    const finishReject = (err: unknown) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(err);
    };

    // Force IPv4 (`family: 4`) so networks without IPv6 routing never hit Node's
    // 250ms Happy-Eyeballs timeout / ENETUNREACH failures.
    // Disable `https.globalAgent` (`agent: false`) because Node 22's default
    // globalAgent enforces a 5000ms socket timeout that preempts `req.setTimeout`
    // on long-running LLM and SSE requests.
    const req = https.request(
      {
        protocol: parsedUrl.protocol,
        hostname: parsedUrl.hostname,
        port: parsedUrl.port ? Number(parsedUrl.port) : 443,
        path: `${parsedUrl.pathname}${parsedUrl.search}`,
        method: options.method,
        headers,
        family: 4,
        agent: false,
        timeout: timeoutMs,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (chunk: Buffer) => chunks.push(chunk));
        res.on("end", () => {
          const text = Buffer.concat(chunks).toString("utf8");
          const status = res.statusCode ?? 0;
          finishResolve({
            status,
            ok: status >= 200 && status < 300,
            text,
            json: <T = unknown>() => JSON.parse(text) as T,
          });
        });
        res.on("error", finishReject);
      }
    );

    req.setTimeout(timeoutMs, () => {
      const timeoutError = new Error(
        `HTTPS request to ${parsedUrl.hostname} idled out after ${timeoutMs}ms`
      ) as Error & { code?: string };
      timeoutError.code = "ETIMEDOUT";
      req.destroy(timeoutError);
    });

    if (totalTimeoutMs && totalTimeoutMs > 0) {
      totalTimer = setTimeout(() => {
        const timeoutError = new Error(
          `HTTPS request to ${parsedUrl.hostname} exceeded total limit of ${totalTimeoutMs}ms`
        ) as Error & { code?: string };
        timeoutError.code = "ETIMEDOUT";
        req.destroy(timeoutError);
      }, totalTimeoutMs);
    }

    req.on("error", finishReject);

    if (bodyBuffer) {
      req.write(bodyBuffer);
    }
    req.end();
  });
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function ipv4HttpsRequest(
  options: Ipv4HttpsRequestOptions
): Promise<Ipv4HttpsResponse> {
  const maxRetries = options.retries ?? 1;
  let lastError: unknown;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await sendSingleRequest(options);
    } catch (err) {
      lastError = err;
      const code = extractErrorCode(err);
      const isRetryable = code ? RETRYABLE_NETWORK_CODES.has(code) : false;

      if (!isRetryable || attempt === maxRetries) {
        throw err;
      }

      await sleep(350 * (attempt + 1));
    }
  }

  throw lastError;
}
