import { z } from "zod";
import {
  SLIDE_CHAT_MAX_HIGHLIGHT_CHARS,
  SLIDE_CHAT_MAX_MESSAGE_CHARS,
} from "@/lib/slide-chat/types";

export const SlideChatScopeSchema = z.enum(["slide", "lecture"]);

export const SendSlideChatRequestSchema = z.object({
  message: z
    .string()
    .trim()
    .min(1, "Please enter a question before sending.")
    .max(
      SLIDE_CHAT_MAX_MESSAGE_CHARS,
      `Question must be ${SLIDE_CHAT_MAX_MESSAGE_CHARS} characters or fewer.`
    ),
  activeSlideNumber: z.coerce.number().int().min(1).default(1),
  highlightedText: z
    .string()
    .trim()
    .max(SLIDE_CHAT_MAX_HIGHLIGHT_CHARS + 500)
    .nullable()
    .optional(),
  scope: SlideChatScopeSchema.optional().default("slide"),
});

export const SlideChatAiOutputSchema = z.object({
  reply: z.string().trim().min(1, "Reply cannot be empty."),
  citedSlides: z.array(z.coerce.number().int()).optional().default([]),
  suggestedFollowUps: z.array(z.string().trim().min(1)).optional().default([]),
});

export type SlideChatAiOutput = z.infer<typeof SlideChatAiOutputSchema>;
