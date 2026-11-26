import { apiPath } from "@/lib/api/config";
import type {
  ExcalidrawApiErrorEnvelope,
  ExcalidrawGradeRequest,
  ExcalidrawGradeResponse,
  ExcalidrawQaRequest,
  ExcalidrawQaResponse,
  GenerateExcalidrawPlanRequest,
  GenerateExcalidrawPlanResponse,
  GetExcalidrawResponse,
  SaveExcalidrawSessionRequest,
  SaveExcalidrawSessionResponse,
} from "@/lib/excalidraw/types";

export class ExcalidrawApiError extends Error {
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
    this.name = "ExcalidrawApiError";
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
  const envelope = payload as Partial<ExcalidrawApiErrorEnvelope> | null;
  const rawMessage = envelope?.error?.message?.trim();
  return {
    code: envelope?.error?.code ?? "REQUEST_FAILED",
    message: rawMessage || fallbackMessage,
    fieldErrors: envelope?.error?.fieldErrors,
  };
}

/**
 * GET /api/v1/lectures/[id]/excalidraw
 * Loads cached plan + compiled bundle + all 3 per-mode sessions ($0, instant).
 */
export async function fetchExcalidrawTutor(
  lectureId: string
): Promise<GetExcalidrawResponse> {
  const response = await fetch(
    apiPath(`/lectures/${encodeURIComponent(lectureId)}/excalidraw`),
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
      "Unable to open your whiteboard lesson right now."
    );
    throw new ExcalidrawApiError(
      err.message,
      response.status,
      err.code,
      err.fieldErrors
    );
  }

  return data as GetExcalidrawResponse;
}

/**
 * POST /api/v1/lectures/[id]/excalidraw/plan
 * Generates (or returns cached) Excalidraw teaching plan + 3-column layout.
 */
export async function generateExcalidrawPlan(
  lectureId: string,
  body?: GenerateExcalidrawPlanRequest
): Promise<GenerateExcalidrawPlanResponse> {
  const response = await fetch(
    apiPath(`/lectures/${encodeURIComponent(lectureId)}/excalidraw/plan`),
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
      "3almny hit a snag building your whiteboard lesson. Please try again in a moment."
    );
    throw new ExcalidrawApiError(
      err.message,
      response.status,
      err.code,
      err.fieldErrors
    );
  }

  return data as GenerateExcalidrawPlanResponse;
}

/**
 * POST /api/v1/lectures/[id]/excalidraw/qa
 * Pause & Ask: gets a grounded answer + compiled Col 3 lavender Q&A card.
 */
export async function askExcalidrawTutor(
  lectureId: string,
  body: ExcalidrawQaRequest
): Promise<ExcalidrawQaResponse> {
  const response = await fetch(
    apiPath(`/lectures/${encodeURIComponent(lectureId)}/excalidraw/qa`),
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
      "3almny couldn't sketch an answer just now. Try asking again!"
    );
    throw new ExcalidrawApiError(
      err.message,
      response.status,
      err.code,
      err.fieldErrors
    );
  }

  return data as ExcalidrawQaResponse;
}

/**
 * POST /api/v1/lectures/[id]/excalidraw/grade
 * Multimodal sketch + explanation grader for Guided Check & Teach It Back.
 */
export async function gradeExcalidrawSubmission(
  lectureId: string,
  body: ExcalidrawGradeRequest
): Promise<ExcalidrawGradeResponse> {
  const response = await fetch(
    apiPath(`/lectures/${encodeURIComponent(lectureId)}/excalidraw/grade`),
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
      "3almny couldn't check your sketch right now. Please try again."
    );
    throw new ExcalidrawApiError(
      err.message,
      response.status,
      err.code,
      err.fieldErrors
    );
  }

  return data as ExcalidrawGradeResponse;
}

/**
 * PUT /api/v1/lectures/[id]/excalidraw/session
 * Debounced per-mode board & progress auto-save.
 */
export async function saveExcalidrawSession(
  lectureId: string,
  body: SaveExcalidrawSessionRequest
): Promise<SaveExcalidrawSessionResponse> {
  const response = await fetch(
    apiPath(`/lectures/${encodeURIComponent(lectureId)}/excalidraw/session`),
    {
      method: "PUT",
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
      "Could not save your whiteboard notes right now."
    );
    throw new ExcalidrawApiError(
      err.message,
      response.status,
      err.code,
      err.fieldErrors
    );
  }

  return data as SaveExcalidrawSessionResponse;
}
