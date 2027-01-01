import assert from "node:assert/strict";
import { resolveTaskRoute } from "@/lib/ai/routes";
import {
  extractGeminiErrorMessage,
  parseGeminiRetryDelayMs,
} from "@/lib/ai/providers/gemini";

const originalProvider = process.env.AI_PROVIDER;
const originalGeminiModel = process.env.GEMINI_MODEL;

function restoreEnv(name: string, value: string | undefined): void {
  if (value === undefined) {
    delete process.env[name];
  } else {
    process.env[name] = value;
  }
}

try {
  delete process.env.AI_PROVIDER;
  const defaultRoute = resolveTaskRoute("visual_lesson");
  assert.equal(defaultRoute.primary.provider, "opencode");
  assert.equal(defaultRoute.primary.model, "gpt-6-luna");
  assert.equal(defaultRoute.candidates.length, 1);
  process.env.GEMINI_MODEL = "";
  assert.equal(resolveTaskRoute("summary_fast").primary.provider, "opencode");

  process.env.AI_PROVIDER = "gemini";
  process.env.GEMINI_MODEL = "gemini-3.5-flash";
  const geminiRoute = resolveTaskRoute("excalidraw_plan");
  assert.equal(geminiRoute.primary.provider, "gemini");
  assert.equal(geminiRoute.primary.model, "gemini-3.5-flash");
  assert.equal(geminiRoute.primary.protocol, "google_generative_ai");
  assert.equal(geminiRoute.candidates.length, 1);
  process.env.GEMINI_MODEL = "not-a-gemini-model";
  assert.throws(
    () => resolveTaskRoute("summary_fast"),
    /Invalid Gemini model configuration/
  );

  process.env.AI_PROVIDER = "unsupported";
  assert.throws(
    () => resolveTaskRoute("summary_fast"),
    /Invalid AI provider configuration/
  );

  assert.equal(
    parseGeminiRetryDelayMs('{"error":{"details":[{"retryDelay":"2.5s"}]}}'),
    2_500
  );
  assert.equal(
    extractGeminiErrorMessage(
      '{"error":{"status":"UNAVAILABLE","message":"Service is overloaded"}}'
    ),
    "UNAVAILABLE: Service is overloaded"
  );

  console.log("AI routing and Gemini error parsing tests passed.");
} finally {
  restoreEnv("AI_PROVIDER", originalProvider);
  restoreEnv("GEMINI_MODEL", originalGeminiModel);
}
