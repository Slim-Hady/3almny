export type CheatSheetCategory =
  | "formula"
  | "definition"
  | "exam_trap"
  | "steps"
  | "comparison";

export const CHEAT_SHEET_SCHEMA_VERSION = "1.0";
export const CHEAT_SHEET_PROMPT_VERSION = "cheat_sheet_v2";

export const CHEAT_SHEET_CATEGORY_META: Record<
  CheatSheetCategory,
  {
    label: string;
    shortLabel: string;
    bgHex: string;
    badgeBgHex: string;
    badgeTextHex: string;
    accentHex: string;
  }
> = {
  formula: {
    label: "Formulas & Laws",
    shortLabel: "Formula",
    bgHex: "#FEF6DF",
    badgeBgHex: "#F4D37B",
    badgeTextHex: "#18181B",
    accentHex: "#F4D37B",
  },
  definition: {
    label: "Key Definitions",
    shortLabel: "Definition",
    bgHex: "#EDF7E8",
    badgeBgHex: "#B8E0A8",
    badgeTextHex: "#18181B",
    accentHex: "#B8E0A8",
  },
  exam_trap: {
    label: "Exam Traps",
    shortLabel: "Exam Trap",
    bgHex: "#FDECE7",
    badgeBgHex: "#E86F51",
    badgeTextHex: "#FFFDF8",
    accentHex: "#E86F51",
  },
  steps: {
    label: "Step-by-Step",
    shortLabel: "Steps",
    bgHex: "#F3F0FF",
    badgeBgHex: "#DDD6FE",
    badgeTextHex: "#18181B",
    accentHex: "#DDD6FE",
  },
  comparison: {
    label: "Comparisons",
    shortLabel: "Compare",
    bgHex: "#FFFDF8",
    badgeBgHex: "#18181B",
    badgeTextHex: "#FAF6EE",
    accentHex: "#18181B",
  },
};

export interface CheatSheetComparisonTable {
  leftLabel: string;
  rightLabel: string;
  rows: Array<{
    aspect: string;
    left: string;
    right: string;
  }>;
}

export interface CheatSheetCard {
  id: string;
  category: CheatSheetCategory;
  title: string;
  slideRef: string;
  bullets: string[];
  equationsLatex: string[];
  comparison?: CheatSheetComparisonTable;
}

export interface CheatSheetContent {
  title: string;
  subtitle: string;
  cards: CheatSheetCard[];
  quickChecklist: string[];
}

export interface CheatSheetMeta {
  cached: boolean;
  schemaVersion: string;
  promptVersion: string;
  modelUsed: string;
  providerUsed: string;
  cardCount: number;
  latencyMs?: number;
  updatedAt: string;
}

export type GetCheatSheetResponse =
  | {
      status: "not_generated";
      lectureId: string;
    }
  | {
      status: "ready";
      lectureId: string;
      cheatSheet: CheatSheetContent;
      meta: CheatSheetMeta;
    };

export interface GenerateCheatSheetRequest {
  forceRegenerate?: boolean;
}

export interface GenerateCheatSheetResponse {
  status: "ready";
  lectureId: string;
  cheatSheet: CheatSheetContent;
  meta: CheatSheetMeta;
}
