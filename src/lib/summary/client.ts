import { apiPath } from "@/lib/api/config";
import type {
  GenerateSummaryRequest,
  GenerateSummaryResponse,
  GetSummaryStateResponse,
  SummaryModeKey,
} from "@/lib/summary/types";

interface ApiErrorEnvelope {
  error?: {
    code?: string;
    message?: string;
    fieldErrors?: Record<string, string[]>;
  };
}

export class SummaryApiError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly fieldErrors?: Record<string, string[]>;

  constructor(
    message: string,
    status: number,
    code = "REQUEST_FAILED",
    fieldErrors?: Record<string, string[]>
  ) {
    super(message);
    this.name = "SummaryApiError";
    this.status = status;
    this.code = code;
    this.fieldErrors = fieldErrors;
  }
}

function parseErrorEnvelope(
  payload: unknown,
  fallbackMessage: string
): {
  code: string;
  message: string;
  fieldErrors?: Record<string, string[]>;
} {
  const envelope = payload as ApiErrorEnvelope | null;
  const rawMessage = envelope?.error?.message?.trim();
  return {
    code: envelope?.error?.code ?? "REQUEST_FAILED",
    message: rawMessage || fallbackMessage,
    fieldErrors: envelope?.error?.fieldErrors,
  };
}

function extractFilenameFromDisposition(
  header: string | null,
  fallback: string
): string {
  if (!header) return fallback;
  const match = header.match(/filename="?([^";\n]+)"?/i);
  return match?.[1]?.trim() || fallback;
}

export async function fetchSummaryState(
  lectureId: string
): Promise<GetSummaryStateResponse> {
  const response = await fetch(
    apiPath(`/lectures/${encodeURIComponent(lectureId)}/summary`),
    {
      method: "GET",
      credentials: "include",
      cache: "no-store",
    }
  );

  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const err = parseErrorEnvelope(
      data,
      "Unable to load lecture summaries right now."
    );
    throw new SummaryApiError(
      err.message,
      response.status,
      err.code,
      err.fieldErrors
    );
  }

  return data as GetSummaryStateResponse;
}

export async function generateSummary(
  lectureId: string,
  body: GenerateSummaryRequest
): Promise<GenerateSummaryResponse> {
  const response = await fetch(
    apiPath(`/lectures/${encodeURIComponent(lectureId)}/summary`),
    {
      method: "POST",
      credentials: "include",
      cache: "no-store",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    }
  );

  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const err = parseErrorEnvelope(
      data,
      "3almny couldn't generate your summary right now. Please try again."
    );
    throw new SummaryApiError(
      err.message,
      response.status,
      err.code,
      err.fieldErrors
    );
  }

  return data as GenerateSummaryResponse;
}

export function getSummaryPdfUrl(
  lectureId: string,
  mode: SummaryModeKey
): string {
  return apiPath(
    `/lectures/${encodeURIComponent(lectureId)}/summary/pdf?mode=${encodeURIComponent(mode)}`
  );
}

export async function downloadSummaryPdf(
  lectureId: string,
  mode: SummaryModeKey,
  fallbackFilename?: string
): Promise<void> {
  const url = getSummaryPdfUrl(lectureId, mode);
  const response = await fetch(url, {
    method: "GET",
    credentials: "include",
    cache: "no-store",
  });

  if (!response.ok) {
    const data = await response.json().catch(() => null);
    const err = parseErrorEnvelope(
      data,
      "Could not generate your summary PDF right now."
    );
    throw new SummaryApiError(
      err.message,
      response.status,
      err.code,
      err.fieldErrors
    );
  }

  const blob = await response.blob();
  const filename = extractFilenameFromDisposition(
    response.headers.get("content-disposition"),
    fallbackFilename || `3almny-${mode.toLowerCase()}-summary.pdf`
  );

  const objectUrl = URL.createObjectURL(blob);
  try {
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
  } finally {
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  }
}
