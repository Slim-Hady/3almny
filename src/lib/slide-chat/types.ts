export type SlideChatScope = "slide" | "lecture";

export const SLIDE_CHAT_PROMPT_VERSION = "slide_chat_v5";
export const SLIDE_CHAT_MAX_MESSAGE_CHARS = 1500;
export const SLIDE_CHAT_MAX_HIGHLIGHT_CHARS = 500;

export interface SlideChatMessageDto {
  id: string;
  role: "user" | "assistant";
  content: string;
  activeSlideNumber: number;
  highlightedText: string | null;
  citedSlides: number[];
  scope: SlideChatScope;
  modelUsed: string | null;
  createdAt: string;
}

export interface GetSlideChatResponse {
  lectureId: string;
  totalSlides: number;
  messages: SlideChatMessageDto[];
}

export interface SendSlideChatRequest {
  message: string;
  activeSlideNumber: number;
  highlightedText?: string | null;
  scope?: SlideChatScope;
}

export interface SendSlideChatResponse {
  userMessage: SlideChatMessageDto;
  assistantMessage: SlideChatMessageDto;
  suggestedFollowUps: string[];
}

export interface ClearSlideChatResponse {
  ok: true;
  deletedCount: number;
}
