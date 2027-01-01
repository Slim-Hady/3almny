import { z } from "zod";

export const OPENCODE_MODEL_ID = "gpt-6-luna" as const;
export const OPENCODE_MODEL_SPEC = `go:${OPENCODE_MODEL_ID}` as const;
export const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash" as const;

const providerSchema = z.preprocess(
  (value) => (typeof value === "string" ? value.trim().toLowerCase() : value),
  z.enum(["opencode", "gemini"]).default("opencode")
);
const geminiModelSchema = z
  .string()
  .trim()
  .regex(/^gemini-[A-Za-z0-9._-]+$/);

export type SelectedAiProviderConfig =
  | { provider: "opencode"; model: typeof OPENCODE_MODEL_ID }
  | { provider: "gemini"; model: string };

export function getSelectedAiProviderConfig(): SelectedAiProviderConfig {
  const providerResult = providerSchema.safeParse(process.env.AI_PROVIDER);
  if (!providerResult.success) {
    const details = providerResult.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("; ");
    throw new Error(
      `Invalid AI provider configuration: ${details}. Set AI_PROVIDER to "opencode" or "gemini".`
    );
  }

  if (providerResult.data === "opencode") {
    return { provider: "opencode", model: OPENCODE_MODEL_ID };
  }

  const modelResult = geminiModelSchema.safeParse(
    process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL
  );
  if (!modelResult.success) {
    const details = modelResult.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("; ");
    throw new Error(
      `Invalid Gemini model configuration: ${details}. Set GEMINI_MODEL to a Gemini model ID such as "${DEFAULT_GEMINI_MODEL}".`
    );
  }

  return { provider: "gemini", model: modelResult.data };
}
