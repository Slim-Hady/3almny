import { z } from "zod";

export const CheatSheetCategorySchema = z.enum([
  "formula",
  "definition",
  "exam_trap",
  "steps",
  "comparison",
]);

export const CheatSheetComparisonTableSchema = z.object({
  leftLabel: z.string().trim().min(1),
  rightLabel: z.string().trim().min(1),
  rows: z
    .array(
      z.object({
        aspect: z.string().trim().min(1),
        left: z.string().trim().min(1),
        right: z.string().trim().min(1),
      })
    )
    .min(1)
    .max(6),
});

export const CheatSheetCardAiSchema = z.object({
  id: z.string().trim().optional(),
  category: CheatSheetCategorySchema,
  title: z.string().trim().min(1, "Card title is required."),
  slideRef: z.string().trim().min(1, "Slide reference is required."),
  bullets: z.array(z.string().trim().min(1)).optional().default([]),
  equationsLatex: z.array(z.string().trim()).optional().default([]),
  comparison: CheatSheetComparisonTableSchema.optional(),
});

export const CheatSheetAiOutputSchema = z.object({
  _highYieldPlan: z.array(z.string().trim()).optional().default([]),
  title: z.string().trim().min(1, "Cheat sheet title is required."),
  subtitle: z
    .string()
    .trim()
    .optional()
    .default("Key Formulas, Steps, Comparisons & Exam Traps"),
  cards: z
    .array(CheatSheetCardAiSchema)
    .min(2, "Cheat sheet must contain at least 2 cards.")
    .max(14, "Cheat sheet must contain at most 14 cards."),
  quickChecklist: z.array(z.string().trim().min(1)).optional().default([]),
});

export type CheatSheetAiOutput = z.infer<typeof CheatSheetAiOutputSchema>;

export const GenerateCheatSheetRequestSchema = z.object({
  forceRegenerate: z.boolean().optional().default(false),
});
