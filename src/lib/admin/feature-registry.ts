import type { AdminAccent } from "@/lib/admin/types";

export interface AdminFeatureDefinition {
  task: string;
  label: string;
  group: string;
  description: string;
  /** What one completed generation produces, e.g. "lesson" or "answer". */
  unit: string;
  accent: AdminAccent;
}

/**
 * Every AI task the product can run, in dashboard order. Keeping this list
 * explicit means a feature still shows up with zeros before its first call.
 */
export const ADMIN_FEATURES: AdminFeatureDefinition[] = [
  {
    task: "ocr_slide",
    label: "Slide Vision OCR",
    group: "Slide Ingestion",
    description:
      "Reads every slide image so diagrams, equations, tables, and logistics are captured.",
    unit: "slide",
    accent: "ochre",
  },
  {
    task: "visual_lesson",
    label: "Isometric 2.5D Lesson",
    group: "Visual Lesson",
    description:
      "Turns study slides into animated topic folders, visual steps, and flashcards.",
    unit: "lesson",
    accent: "coral",
  },
  {
    task: "checkpoint_grade",
    label: "Draw-to-Unlock Checkpoints",
    group: "Visual Lesson",
    description:
      "Checks a student's quick visual answer before unlocking the next step.",
    unit: "check",
    accent: "mint",
  },
  {
    task: "excalidraw_plan",
    label: "Whiteboard Topic Plan",
    group: "Excalidraw Tutor",
    description:
      "Plans the numbered topic frames, handwriting notes, and board layout.",
    unit: "board",
    accent: "lavender",
  },
  {
    task: "excalidraw_qa",
    label: "Pause & Ask Q&A",
    group: "Excalidraw Tutor",
    description:
      "Answers a paused question with a simple-English Q&A note beside the topic.",
    unit: "answer",
    accent: "lavender",
  },
  {
    task: "excalidraw_grade",
    label: "Teach-It-Back Grading",
    group: "Excalidraw Tutor",
    description:
      "Reviews the student's spoken/written explanation and sketch for exam readiness.",
    unit: "grade",
    accent: "mint",
  },
  {
    task: "summary_detailed",
    label: "Detailed Summary",
    group: "Summary",
    description:
      "Writes the slide-by-slide tutor explanation with the professor's real slides.",
    unit: "summary",
    accent: "butter",
  },
  {
    task: "summary_fast",
    label: "Fast Summary",
    group: "Summary",
    description:
      "Builds the compact pre-exam scan of headlines, takeaways, and key formulas.",
    unit: "summary",
    accent: "butter",
  },
  {
    task: "cheat_sheet",
    label: "Colorful Cheat Sheet",
    group: "Cheat Sheet",
    description:
      "Creates the print-ready, color-coded revision card set for the lecture.",
    unit: "sheet",
    accent: "rose",
  },
  {
    task: "slide_chat",
    label: "Slide Chatbot",
    group: "Slide Chatbot",
    description:
      "Answers questions about the slide the student is currently reading.",
    unit: "answer",
    accent: "chalkboard",
  },
];

const FEATURE_BY_TASK = new Map(
  ADMIN_FEATURES.map((feature) => [feature.task, feature])
);

function humanizeTask(task: string): string {
  return task
    .split(/[_\s-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export function getAdminFeatureDefinition(task: string): AdminFeatureDefinition {
  const known = FEATURE_BY_TASK.get(task);
  if (known) return known;

  return {
    task,
    label: humanizeTask(task) || "Unknown feature",
    group: "Other AI",
    description: "AI task discovered in telemetry but not yet in the feature registry.",
    unit: "run",
    accent: "chalkboard",
  };
}

export function getAdminFeatureOrder(task: string): number {
  const index = ADMIN_FEATURES.findIndex((feature) => feature.task === task);
  return index === -1 ? ADMIN_FEATURES.length : index;
}
