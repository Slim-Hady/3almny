import { apiPath } from "@/lib/api/config";
import type {
  ClearSlideChatResponse,
  GetSlideChatResponse,
  SendSlideChatRequest,
  SendSlideChatResponse,
} from "@/lib/slide-chat/types";

interface ApiErrorEnvelope {
  error?: {
    code?: string;
    message?: string;
    fieldErrors?: Record<string, string[]>;
  };
}

export class SlideChatApiError extends Error {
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
    this.name = "SlideChatApiError";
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

export async function fetchSlideChat(
  lectureId: string
): Promise<GetSlideChatResponse> {
  const response = await fetch(
    apiPath(`/lectures/${encodeURIComponent(lectureId)}/chat`),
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
      "Unable to load your slide chat history right now."
    );
    throw new SlideChatApiError(
      err.message,
      response.status,
      err.code,
      err.fieldErrors
    );
  }

  return data as GetSlideChatResponse;
}

export async function sendSlideChat(
  lectureId: string,
  body: SendSlideChatRequest
): Promise<SendSlideChatResponse> {
  const response = await fetch(
    apiPath(`/lectures/${encodeURIComponent(lectureId)}/chat`),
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
      "3almny couldn't answer right now. Please try sending your question again."
    );
    throw new SlideChatApiError(
      err.message,
      response.status,
      err.code,
      err.fieldErrors
    );
  }

  return data as SendSlideChatResponse;
}

export async function clearSlideChat(
  lectureId: string
): Promise<ClearSlideChatResponse> {
  const response = await fetch(
    apiPath(`/lectures/${encodeURIComponent(lectureId)}/chat`),
    {
      method: "DELETE",
      credentials: "include",
      cache: "no-store",
    }
  );

  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const err = parseErrorEnvelope(
      data,
      "Could not clear chat history right now."
    );
    throw new SlideChatApiError(
      err.message,
      response.status,
      err.code,
      err.fieldErrors
    );
  }

  return data as ClearSlideChatResponse;
}
