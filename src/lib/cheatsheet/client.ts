import { apiPath } from "@/lib/api/config";
import type {
  GenerateCheatSheetRequest,
  GenerateCheatSheetResponse,
  GetCheatSheetResponse,
} from "@/lib/cheatsheet/types";

interface ApiErrorEnvelope {
  error?: {
    code?: string;
    message?: string;
    fieldErrors?: Record<string, string[]>;
  };
}

export class CheatSheetApiError extends Error {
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
    this.name = "CheatSheetApiError";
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

export async function fetchCheatSheet(
  lectureId: string
): Promise<GetCheatSheetResponse> {
  const response = await fetch(
    apiPath(`/lectures/${encodeURIComponent(lectureId)}/cheatsheet`),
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
      "Unable to load the cheat sheet right now."
    );
    throw new CheatSheetApiError(
      err.message,
      response.status,
      err.code,
      err.fieldErrors
    );
  }

  return data as GetCheatSheetResponse;
}

export async function generateCheatSheet(
  lectureId: string,
  body?: GenerateCheatSheetRequest
): Promise<GenerateCheatSheetResponse> {
  const response = await fetch(
    apiPath(`/lectures/${encodeURIComponent(lectureId)}/cheatsheet`),
    {
      method: "POST",
      credentials: "include",
      cache: "no-store",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body ?? { forceRegenerate: false }),
    }
  );

  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const err = parseErrorEnvelope(
      data,
      "3almny couldn't build your colorful cheat sheet right now. Please try again."
    );
    throw new CheatSheetApiError(
      err.message,
      response.status,
      err.code,
      err.fieldErrors
    );
  }

  return data as GenerateCheatSheetResponse;
}

export function getCheatSheetPdfUrl(lectureId: string): string {
  return apiPath(`/lectures/${encodeURIComponent(lectureId)}/cheatsheet/pdf`);
}

export async function downloadCheatSheetPdf(
  lectureId: string,
  fallbackFilename?: string
): Promise<void> {
  const url = getCheatSheetPdfUrl(lectureId);
  const response = await fetch(url, {
    method: "GET",
    credentials: "include",
    cache: "no-store",
  });

  if (!response.ok) {
    const data = await response.json().catch(() => null);
    const err = parseErrorEnvelope(
      data,
      "Could not generate your colorful cheat sheet PDF right now."
    );
    throw new CheatSheetApiError(
      err.message,
      response.status,
      err.code,
      err.fieldErrors
    );
  }

  const blob = await response.blob();
  const filename = extractFilenameFromDisposition(
    response.headers.get("content-disposition"),
    fallbackFilename || "3almny-cheat-sheet.pdf"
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
