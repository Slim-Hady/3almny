import { z } from "zod";

export const SummaryModeKeySchema = z.enum(["DETAILED", "FAST"]);

export const GenerateSummaryRequestSchema = z.object({
  mode: SummaryModeKeySchema,
  forceRegenerate: z.boolean().optional().default(false),
});

export const DetailedSummarySectionAiSchema = z.object({
  slideNumbers: z
    .array(z.coerce.number().int().positive())
    .min(1, "Each section must cite at least one slide number."),
  primaryImageSlide: z.coerce.number().int().positive(),
  heading: z.string().trim().min(1, "Section heading is required."),
  simpleExplanation: z
    .string()
    .trim()
    .min(1, "Section explanation is required."),
  diagramWalkthrough: z.string().trim().optional().default(""),
  keyBullets: z
    .array(z.string().trim().min(1))
    .min(1, "Each section must include at least one key takeaway."),
  equationsLatex: z.array(z.string().trim()).optional().default([]),
  examTip: z.string().trim().optional().default(""),
});

export const DetailedSummaryAiOutputSchema = z.object({
  _outline: z.array(z.string().trim()).optional().default([]),
  title: z.string().trim().min(1, "Summary title is required."),
  overview: z.string().trim().optional().default(""),
  logisticsNote: z.string().trim().optional().default(""),
  estimatedReadMinutes: z.coerce.number().int().min(1).max(90).optional(),
  sections: z.array(DetailedSummarySectionAiSchema),
});

export type DetailedSummaryAiOutput = z.infer<
  typeof DetailedSummaryAiOutputSchema
>;

export const FastSummaryTopicAiSchema = z.object({
  topicNumber: z.coerce.number().int().positive(),
  headline: z.string().trim().min(1, "Topic headline is required."),
  slideRange: z.string().trim().min(1, "Slide range is required."),
  takeaways: z
    .array(z.string().trim().min(1))
    .min(1, "Each topic must include at least one takeaway."),
  equationsLatex: z.array(z.string().trim()).optional().default([]),
  examSignal: z.string().trim().optional().default(""),
});

export const FastSummaryAiOutputSchema = z.object({
  title: z.string().trim().min(1, "Summary title is required."),
  estimatedReadMinutes: z.coerce.number().int().min(1).max(30).optional().default(3),
  logisticsNote: z.string().trim().optional().default(""),
  topics: z.array(FastSummaryTopicAiSchema),
});

export type FastSummaryAiOutput = z.infer<typeof FastSummaryAiOutputSchema>;
