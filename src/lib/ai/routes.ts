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
      primary: "go:gemini-4-argon",
      fallback: "gemini:gemini-3.5-flash-lite",
    },
    dev: {
      primary: "gemini:gemini-3.5-flash-lite",
      fallback: "gemini:gemma-4-31b-it",
    },
  },
  checkpoint_grade: {
    prod: {
      primary: "go:deepseek-v4.1-flash",
      fallback: "gemini:gemini-3.5-flash-lite",
    },
    dev: {
      primary: "gemini:gemini-3.5-flash-lite",
      fallback: "gemini:gemma-4-26b-a4b-it",
    },
  },
  excalidraw_plan: {
    prod: {
      primary: "go:gemini-4-argon",
      fallback: "gemini:gemini-3.5-flash-lite",
    },
    dev: {
      primary: "gemini:gemini-3.5-flash-lite",
      fallback: "gemini:gemma-4-31b-it",
    },
  },
  excalidraw_qa: {
    prod: {
      primary: "go:deepseek-v4.1-flash",
      fallback: "gemini:gemini-3.5-flash-lite",
    },
    dev: {
      primary: "gemini:gemini-3.5-flash-lite",
      fallback: "gemini:gemma-4-26b-a4b-it",
    },
  },
  excalidraw_grade: {
    prod: {
      primary: "go:gemini-4-argon",
      fallback: "gemini:gemini-3.5-flash-lite",
    },
    dev: {
      primary: "gemini:gemini-3.5-flash-lite",
      fallback: "gemini:gemma-4-31b-it",
    },
  },
} as const;

export function isDevFreeModelsEnabled(): boolean {
  const raw = (process.env.DEV_FREE_MODELS ?? "").trim().toLowerCase();
  return raw === "true" || raw === "1" || raw === "yes";
}

export function parseModelSpec(spec: ModelSpec): ParsedModelSpec {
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
  const primary = parseModelSpec(pair.primary);
  const fallback = parseModelSpec(pair.fallback);

  const hasOpenCode = (process.env.OPENCODE_API_KEY ?? "").trim().length > 0;
  let orderedSpecs: ModelSpec[];

  if (mode === "dev") {
    if (task === "visual_lesson") {
      orderedSpecs = hasOpenCode
        ? [
            "gemini:gemini-3.5-flash-lite",
            "gemini:gemma-4-31b-it",
            "gemini:gemini-3.5-flash",
            "go:gemini-4-argon",
            "go:deepseek-v4.1-flash",
          ]
        : [
            "gemini:gemini-3.5-flash-lite",
            "gemini:gemma-4-31b-it",
            "gemini:gemini-3.5-flash",
          ];
    } else if (task === "excalidraw_plan") {
      orderedSpecs = hasOpenCode
        ? [
            "gemini:gemini-3.5-flash-lite",
            "gemini:gemma-4-31b-it",
            "gemini:gemini-3.5-flash",
            "go:gemini-4-argon",
            "go:deepseek-v4.1-flash",
          ]
        : [
            "gemini:gemini-3.5-flash-lite",
            "gemini:gemma-4-31b-it",
            "gemini:gemini-3.5-flash",
          ];
    } else if (task === "excalidraw_qa") {
      orderedSpecs = hasOpenCode
        ? [
            "gemini:gemini-3.5-flash-lite",
            "gemini:gemma-4-26b-a4b-it",
            "gemini:gemini-3.5-flash",
            "go:deepseek-v4.1-flash",
          ]
        : [
            "gemini:gemini-3.5-flash-lite",
            "gemini:gemma-4-26b-a4b-it",
            "gemini:gemini-3.5-flash",
          ];
    } else if (task === "excalidraw_grade") {
      orderedSpecs = hasOpenCode
        ? [
            "gemini:gemini-3.5-flash-lite",
            "gemini:gemma-4-31b-it",
            "gemini:gemini-3.5-flash",
            "go:gemini-4-argon",
            "go:deepseek-v4.1-flash",
          ]
        : [
            "gemini:gemini-3.5-flash-lite",
            "gemini:gemma-4-31b-it",
            "gemini:gemini-3.5-flash",
          ];
    } else {
      orderedSpecs = hasOpenCode
        ? [
            "gemini:gemini-3.5-flash-lite",
            "gemini:gemma-4-26b-a4b-it",
            "gemini:gemini-3.5-flash",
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
    if (task === "visual_lesson") {
      orderedSpecs = [
        "go:gemini-4-argon",
        "gemini:gemini-3.5-flash-lite",
        "gemini:gemma-4-31b-it",
        "gemini:gemini-3.5-flash",
        "go:deepseek-v4.1-flash",
      ];
    } else if (task === "excalidraw_plan") {
      orderedSpecs = [
        "go:gemini-4-argon",
        "gemini:gemini-3.5-flash-lite",
        "gemini:gemma-4-31b-it",
        "gemini:gemini-3.5-flash",
        "go:deepseek-v4.1-flash",
      ];
    } else if (task === "excalidraw_qa") {
      orderedSpecs = [
        "go:deepseek-v4.1-flash",
        "gemini:gemini-3.5-flash-lite",
        "gemini:gemma-4-26b-a4b-it",
        "go:gemini-4-argon",
      ];
    } else if (task === "excalidraw_grade") {
      orderedSpecs = [
        "go:gemini-4-argon",
        "gemini:gemini-3.5-flash-lite",
        "gemini:gemma-4-31b-it",
        "gemini:gemini-3.5-flash",
        "go:deepseek-v4.1-flash",
      ];
    } else {
      orderedSpecs = [
        pair.primary,
        pair.fallback,
        "gemini:gemma-4-26b-a4b-it",
        "go:gemini-4-argon",
      ];
    }
  }

  const seen = new Set<ModelSpec>();
  const candidates: ParsedModelSpec[] = [];
  for (const spec of orderedSpecs) {
    if (seen.has(spec)) continue;
    seen.add(spec);
    candidates.push(parseModelSpec(spec));
  }

  return {
    mode,
    primary,
    fallback,
    candidates,
  };
}
