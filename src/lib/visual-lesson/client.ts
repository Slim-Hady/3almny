import { apiPath } from "@/lib/api/config";
import type {
  ApiErrorEnvelope,
  GenerateVisualLessonRequest,
  GenerateVisualLessonResponse,
  GetVisualLessonResponse,
  SubmitCheckpointRequest,
  SubmitCheckpointResponse,
  UpdateVisualLessonProgressRequest,
  UpdateVisualLessonProgressResponse,
} from "@/lib/visual-lesson/types";

export class VisualLessonApiError extends Error {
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
    this.name = "VisualLessonApiError";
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
  const envelope = payload as Partial<ApiErrorEnvelope> | null;
  const rawMessage = envelope?.error?.message?.trim();
  return {
    code: envelope?.error?.code ?? "REQUEST_FAILED",
    message: rawMessage || fallbackMessage,
    fieldErrors: envelope?.error?.fieldErrors,
  };
}

export async function fetchVisualLesson(
  lectureId: string
): Promise<GetVisualLessonResponse> {
  const response = await fetch(
    apiPath(`/lectures/${encodeURIComponent(lectureId)}/visual-lesson`),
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
      "Unable to open your visual lesson right now."
    );
    throw new VisualLessonApiError(
      err.message,
      response.status,
      err.code,
      err.fieldErrors
    );
  }

  return data as GetVisualLessonResponse;
}

export async function generateVisualLesson(
  lectureId: string,
  body?: GenerateVisualLessonRequest
): Promise<GenerateVisualLessonResponse> {
  const response = await fetch(
    apiPath(`/lectures/${encodeURIComponent(lectureId)}/visual-lesson`),
    {
      method: "POST",
      credentials: "include",
      cache: "no-store",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body ?? { force: false }),
    }
  );

  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const err = parseErrorEnvelope(
      data,
      "3almny hit a snag building this visual lesson. Please try again in a moment."
    );
    throw new VisualLessonApiError(
      err.message,
      response.status,
      err.code,
      err.fieldErrors
    );
  }

  return data as GenerateVisualLessonResponse;
}

export async function submitVisualCheckpoint(
  lectureId: string,
  body: SubmitCheckpointRequest
): Promise<SubmitCheckpointResponse> {
  const response = await fetch(
    apiPath(
      `/lectures/${encodeURIComponent(lectureId)}/visual-lesson/checkpoint`
    ),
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
      "Could not check your answer right now. Please try again."
    );
    throw new VisualLessonApiError(
      err.message,
      response.status,
      err.code,
      err.fieldErrors
    );
  }

  return data as SubmitCheckpointResponse;
}

export async function updateVisualLessonProgress(
  lectureId: string,
  body: UpdateVisualLessonProgressRequest
): Promise<UpdateVisualLessonProgressResponse> {
  const response = await fetch(
    apiPath(
      `/lectures/${encodeURIComponent(lectureId)}/visual-lesson/progress`
    ),
    {
      method: "PATCH",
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
      "Could not save your study progress right now."
    );
    throw new VisualLessonApiError(
      err.message,
      response.status,
      err.code,
      err.fieldErrors
    );
  }

  return data as UpdateVisualLessonProgressResponse;
}
