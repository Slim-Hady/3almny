import type {
  AiTaskName,
  ModelSpec,
  ParsedModelSpec,
} from "@/lib/ai/types";

export interface TaskRoutePair {
  primary: ModelSpec;
  fallback: ModelSpec;
}

export const TASK_ROUTES: Record<
  AiTaskName,
  { prod: TaskRoutePair; dev: TaskRoutePair }
> = {
  visual_lesson: {
    prod: {
      primary: "go:gpt-6-luna",
      fallback: "go:gemini-4-argon",
    },
    dev: {
      primary: "gemini:gemini-3.5-flash-lite",
      fallback: "gemini:gemma-4-31b-it",
    },
  },
  checkpoint_grade: {
    prod: {
      primary: "go:gpt-6-luna",
      fallback: "go:deepseek-v4.1-flash",
    },
    dev: {
      primary: "gemini:gemini-3.5-flash-lite",
      fallback: "gemini:gemma-4-26b-a4b-it",
    },
  },
  excalidraw_plan: {
    prod: {
      primary: "go:gpt-6-luna",
      fallback: "go:gemini-4-argon",
    },
    dev: {
      primary: "gemini:gemini-3.5-flash-lite",
      fallback: "gemini:gemma-4-31b-it",
    },
  },
  excalidraw_qa: {
    prod: {
      primary: "go:gpt-6-luna",
      fallback: "go:deepseek-v4.1-flash",
    },
    dev: {
      primary: "gemini:gemini-3.5-flash-lite",
      fallback: "gemini:gemma-4-26b-a4b-it",
    },
  },
  excalidraw_grade: {
    prod: {
      primary: "go:gpt-6-luna",
      fallback: "go:gemini-4-argon",
    },
    dev: {
      primary: "gemini:gemini-3.5-flash-lite",
      fallback: "gemini:gemma-4-31b-it",
    },
  },
  summary_detailed: {
    prod: {
      primary: "go:gpt-6-luna",
      fallback: "go:deepseek-v4.1-flash",
    },
    dev: {
      primary: "gemini:gemini-3.5-flash-lite",
      fallback: "gemini:gemma-4-31b-it",
    },
  },
  summary_fast: {
    prod: {
      primary: "go:gpt-6-luna",
      fallback: "go:deepseek-v4.1-flash",
    },
    dev: {
      primary: "gemini:gemini-3.5-flash-lite",
      fallback: "gemini:gemma-4-26b-a4b-it",
    },
  },
  cheat_sheet: {
    prod: {
      primary: "go:gpt-6-luna",
      fallback: "go:deepseek-v4.1-flash",
    },
    dev: {
      primary: "gemini:gemini-3.5-flash-lite",
      fallback: "gemini:gemma-4-31b-it",
    },
  },
  slide_chat: {
    prod: {
      primary: "go:gpt-6-luna",
      fallback: "go:gemini-4-argon",
    },
    dev: {
      primary: "gemini:gemini-3.5-flash-lite",
      fallback: "gemini:gemma-4-26b-a4b-it",
    },
  },
} as const;

export function isDevFreeModelsEnabled(): boolean {
  const raw = (process.env.DEV_FREE_MODELS ?? "").trim().toLowerCase();
  return raw === "true" || raw === "1" || raw === "yes";
}

function getPrimaryLunaSpec(): ModelSpec {
  const override = (process.env.OPENCODE_PRIMARY_MODEL ?? "").trim();
  if (override === "gpt-5.6-luna" || override === "go:gpt-5.6-luna") {
    return "go:gpt-5.6-luna";
  }
  return "go:gpt-6-luna";
}

export function parseModelSpec(spec: ModelSpec): ParsedModelSpec {
  if (spec === "go:gpt-6-luna") {
    return {
      spec,
      provider: "opencode",
      model: "gpt-6-luna",
      protocol: "opencode_openai",
    };
  }

  if (spec === "go:gpt-5.6-luna") {
    return {
      spec,
      provider: "opencode",
      model: "gpt-5.6-luna",
      protocol: "opencode_openai",
    };
  }

  if (spec === "go:gemini-4-argon") {
    return {
      spec,
      provider: "opencode",
      model: "gemini-4-argon",
      protocol: "opencode_google",
    };
  }

  if (spec === "go:deepseek-v4.1-flash") {
    return {
      spec,
      provider: "opencode",
      model: "deepseek-v4.1-flash",
      protocol: "opencode_openai",
    };
  }

  if (spec.startsWith("gemini:")) {
    return {
      spec,
      provider: "gemini",
      model: spec.slice("gemini:".length),
      protocol: "gemini_free",
    };
  }

  throw new Error(`Unsupported AI model spec: ${String(spec)}`);
}

export interface ResolvedTaskRoute {
  mode: "dev" | "prod";
  primary: ParsedModelSpec;
  fallback: ParsedModelSpec;
  candidates: ParsedModelSpec[];
}

export function resolveTaskRoute(task: AiTaskName): ResolvedTaskRoute {
  const mode: "dev" | "prod" = isDevFreeModelsEnabled() ? "dev" : "prod";
  const pair = TASK_ROUTES[task][mode];
  const lunaSpec = getPrimaryLunaSpec();
  const hasOpenCode = (process.env.OPENCODE_API_KEY ?? "").trim().length > 0;
  let orderedSpecs: ModelSpec[];

  if (mode === "dev") {
    if (
      task === "visual_lesson" ||
      task === "excalidraw_plan" ||
      task === "excalidraw_grade" ||
      task === "summary_detailed" ||
      task === "cheat_sheet"
    ) {
      orderedSpecs = hasOpenCode
        ? [
            "gemini:gemini-3.5-flash-lite",
            "gemini:gemma-4-31b-it",
            "gemini:gemini-3.5-flash",
            lunaSpec,
            "go:gemini-4-argon",
            "go:deepseek-v4.1-flash",
          ]
        : [
            "gemini:gemini-3.5-flash-lite",
            "gemini:gemma-4-31b-it",
            "gemini:gemini-3.5-flash",
          ];
    } else if (
      task === "excalidraw_qa" ||
      task === "slide_chat" ||
      task === "summary_fast"
    ) {
      orderedSpecs = hasOpenCode
        ? [
            "gemini:gemini-3.5-flash-lite",
            "gemini:gemma-4-26b-a4b-it",
            "gemini:gemini-3.5-flash",
            lunaSpec,
            "go:deepseek-v4.1-flash",
          ]
        : [
            "gemini:gemini-3.5-flash-lite",
            "gemini:gemma-4-26b-a4b-it",
            "gemini:gemini-3.5-flash",
          ];
    } else {
      orderedSpecs = hasOpenCode
        ? [
            "gemini:gemini-3.5-flash-lite",
            "gemini:gemma-4-26b-a4b-it",
            "gemini:gemini-3.5-flash",
            lunaSpec,
            "go:deepseek-v4.1-flash",
            "go:gemini-4-argon",
          ]
        : [
            "gemini:gemini-3.5-flash-lite",
            "gemini:gemma-4-26b-a4b-it",
            "gemini:gemini-3.5-flash",
          ];
    }
  } else {
    // Production mode: OpenCode Go models ALWAYS primary (gpt-6-luna -> gemini-4-argon -> deepseek-v4.1-flash).
    // All Gemini Free models are strictly last-resort fallback only.
    const visionOrSpatialTask =
      task === "visual_lesson" ||
      task === "excalidraw_plan" ||
      task === "excalidraw_grade" ||
      task === "slide_chat";

    const goChain: ModelSpec[] = visionOrSpatialTask
      ? [lunaSpec, "go:gemini-4-argon", "go:deepseek-v4.1-flash"]
      : [lunaSpec, "go:deepseek-v4.1-flash", "go:gemini-4-argon"];

    const geminiFallbackChain: ModelSpec[] =
      task === "excalidraw_qa" || task === "summary_fast" || task === "checkpoint_grade"
        ? [
            "gemini:gemini-3.5-flash-lite",
            "gemini:gemma-4-26b-a4b-it",
            "gemini:gemini-3.5-flash",
          ]
        : [
            "gemini:gemini-3.5-flash-lite",
            "gemini:gemma-4-31b-it",
            "gemini:gemini-3.5-flash",
          ];

    orderedSpecs = hasOpenCode
      ? [...goChain, ...geminiFallbackChain]
      : geminiFallbackChain;
  }

  const seen = new Set<ModelSpec>();
  const candidates: ParsedModelSpec[] = [];
  for (const spec of orderedSpecs) {
    if (seen.has(spec)) continue;
    seen.add(spec);
    candidates.push(parseModelSpec(spec));
  }

  const primary = candidates[0] ?? parseModelSpec(pair.primary);
  const fallback = candidates[1] ?? parseModelSpec(pair.fallback);

  return {
    mode,
    primary,
    fallback,
    candidates,
  };
}
