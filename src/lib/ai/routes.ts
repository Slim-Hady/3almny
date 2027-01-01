import type {
  AiTaskName,
  ModelSpec,
  ParsedModelSpec,
} from "@/lib/ai/types";
import {
  getSelectedAiProviderConfig,
  OPENCODE_MODEL_ID,
  OPENCODE_MODEL_SPEC,
} from "@/lib/ai/model-policy";

export interface TaskRoutePair {
  primary: ModelSpec;
  fallback: ModelSpec;
}

const OPENCODE_ROUTE: TaskRoutePair = {
  primary: OPENCODE_MODEL_SPEC,
  fallback: OPENCODE_MODEL_SPEC,
};

export const TASK_ROUTES: Record<AiTaskName, TaskRoutePair> = {
  visual_lesson: OPENCODE_ROUTE,
  checkpoint_grade: OPENCODE_ROUTE,
  excalidraw_plan: OPENCODE_ROUTE,
  excalidraw_qa: OPENCODE_ROUTE,
  excalidraw_grade: OPENCODE_ROUTE,
  summary_detailed: OPENCODE_ROUTE,
  summary_fast: OPENCODE_ROUTE,
  cheat_sheet: OPENCODE_ROUTE,
  slide_chat: OPENCODE_ROUTE,
};

export function parseModelSpec(spec: string): ParsedModelSpec {
  const normalized = spec.trim();
  if (normalized === OPENCODE_MODEL_SPEC) {
    return {
      spec: OPENCODE_MODEL_SPEC,
      provider: "opencode",
      model: OPENCODE_MODEL_ID,
      protocol: "opencode_openai",
    };
  }

  const geminiModel = normalized.match(/^gemini:(gemini-[A-Za-z0-9._-]+)$/)?.[1];
  if (geminiModel) {
    return {
      spec: `gemini:${geminiModel}`,
      provider: "gemini",
      model: geminiModel,
      protocol: "google_generative_ai",
    };
  }

  throw new Error(
    `Unsupported AI model route "${spec}". Use ${OPENCODE_MODEL_SPEC} or gemini:<model-id>.`
  );
}

export interface ResolvedTaskRoute {
  mode: "prod";
  primary: ParsedModelSpec;
  fallback: ParsedModelSpec;
  candidates: ParsedModelSpec[];
}

export function resolveTaskRoute(task: AiTaskName): ResolvedTaskRoute {
  const pair = TASK_ROUTES[task];
  if (!pair) {
    throw new Error(`No AI route is configured for task "${task}".`);
  }

  const selected = getSelectedAiProviderConfig();
  const primary = parseModelSpec(
    selected.provider === "opencode"
      ? pair.primary
      : `gemini:${selected.model}`
  );

  return {
    mode: "prod",
    primary,
    fallback: primary,
    candidates: [primary],
  };
}
