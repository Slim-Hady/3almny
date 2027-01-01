"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  ArrowRight,
  Award,
  Check,
  CheckCircle2,
  ChevronDown,
  Download,
  Expand,
  FastForward,
  HelpCircle,
  Layers,
  Map as MapIcon,
  Mic,
  MicOff,
  PenLine,
  Presentation,
  RefreshCw,
  RotateCcw,
  Send,
  Shrink,
  Sparkles,
  Trash2,
  Type,
  X,
} from "lucide-react";
import {
  ExcalidrawCanvas,
  type ExcalidrawCanvasHandle,
  type ExcalidrawSceneSnapshot,
  type StageAnchorPoint,
} from "@/components/excalidraw/ExcalidrawCanvas";
import {
  AlmyLiveTutorOverlay,
  type TutorVoiceStatus,
} from "@/components/excalidraw/AlmyLiveTutorOverlay";
import {
  AlmyPenCursor,
  type ViewportPenCursor,
} from "@/components/excalidraw/AlmyPenCursor";
import {
  AlmyTutorPopup,
  type AlmyPopupState,
} from "@/components/excalidraw/AlmyTutorPopup";
import { ExcalidrawCaptionBar } from "@/components/excalidraw/ExcalidrawCaptionBar";
import { LiveMicIndicator } from "@/components/excalidraw/LiveMicIndicator";
import { AlmyPixelSprite } from "@/components/mascot/AlmyMascot";
import {
  AlmyConfirmModal,
  AlmyInlineLoader,
  AlmyPixelDeskLoader,
} from "@/components/mascot/AlmyPixelLoader";
import {
  answerDemoExcalidrawQa,
  gradeDemoExcalidrawSubmission,
} from "@/lib/demo/demo-excalidraw";
import {
  askExcalidrawTutor,
  ExcalidrawApiError,
  gradeExcalidrawSubmission,
  saveExcalidrawSession,
} from "@/lib/excalidraw/client";
import {
  allocateGuidedCheckPadSlot,
  buildMentorFeedbackBoardElements,
  buildTeachBackOutlineElements,
} from "@/lib/excalidraw/layout";
import {
  buildBeatDrawSequences,
  buildCompiledBeatDrawSequences,
  buildPenDrawSequence,
  samplePenSequenceAt,
  samplePenSequenceByFraction,
  type BeatDrawChunk,
  type PenTipState,
} from "@/lib/excalidraw/pen-engine";
import {
  cancelTutorSpeech,
  estimateSpeechDurationMs,
  getSavedTutorVoice,
  isSttSupported,
  prefetchTutorBeats,
  saveTutorVoice,
  speakTutorBeats,
  speakTutorLine,
  splitSpokenLineToBeats,
  startVoiceDictation,
  warmTutorVoice,
  type DictationHandle,
  type SpeechController,
  type SpeechPlaybackRate,
  type TutorVoiceId,
} from "@/lib/excalidraw/speech";
import {
  BOARD_GRID,
  createEmptyExcalidrawSessionsMap,
  EXCALIDRAW_PALETTE,
  isStudentExcalidrawElement,
  type AlmyStageMood,
  type BoardBounds,
  type CompiledExcalidrawBundle,
  type CompiledExcalidrawElement,
  type CompiledStepSlice,
  type CompiledTopicLayout,
  type ExcalidrawModeKey,
  type ExcalidrawQaEntry,
  type ExcalidrawSessionsMap,
  type ExcalidrawTranscriptEntry,
  type GenerateExcalidrawPlanResponse,
  type GetExcalidrawReadyResponse,
  type GuidedCheckItem,
  type WrittenCheck,
} from "@/lib/excalidraw/types";

function getStepSpokenBeats(slice: CompiledStepSlice | null | undefined): string[] {
  if (!slice) return [];
  if (slice.compiledBeats && slice.compiledBeats.length > 0) {
    return slice.compiledBeats.map((b) => b.say.trim()).filter(Boolean);
  }
  return splitSpokenLineToBeats(slice.spokenLine);
}

export type ExcalidrawSessionPhase =
  | "idle"
  | "checking"
  | "not_generated"
  | "generating"
  | "ready"
  | "error";

export type ExcalidrawReadyPayload =
  | GetExcalidrawReadyResponse
  | GenerateExcalidrawPlanResponse;

export interface ExcalidrawStudioProps {
  lectureId: string;
  lectureTitle: string;
  lectureReady: boolean;
  isPreparing: boolean;
  isDemoMode: boolean;
  isVisible: boolean;
  sessionPhase: ExcalidrawSessionPhase;
  sessionData: ExcalidrawReadyPayload | null;
  sessionError: string | null;
  regenerating: boolean;
  onRequestBuild: () => void;
  onRequestRebuild: () => void;
  onSwitchToSlides: () => void;
}

const GENERATING_MESSAGES = [
  "Planning your 3-column whiteboard roadmap...",
  "Sketching dark chalkboard formulas & diagrams...",
  "Writing clear step-by-step spoken explanations & checks...",
  "Almost ready — 3almny is uncapping the coral chalk!",
] as const;

const MODE_TABS: ReadonlyArray<{
  id: ExcalidrawModeKey;
  label: string;
  shortLabel: string;
  icon: typeof Presentation;
  badgeColor: string;
  tagline: string;
  description: string;
  bullets: readonly string[];
}> = [
  {
    id: "LIVE_TUTOR",
    label: "2.1 Live Tutor",
    shortLabel: "Live Tutor",
    icon: Presentation,
    badgeColor: "#F4D37B",
    tagline: "PURE WALKTHROUGH",
    description:
      "Sit back while 3almny sketches every concept step-by-step with warm neural voice narration and roaming on-board guidance.",
    bullets: [
      "Zero interrupting quiz pop-ups",
      "3almny roams beside each diagram",
      "Pause & Ask anytime in Col 3 margin",
    ],
  },
  {
    id: "GUIDED_CHECK",
    label: "2.2 Guided Check",
    shortLabel: "Guided Check",
    icon: HelpCircle,
    badgeColor: "#B8E0A8",
    tagline: "WALKTHROUGH + POP-UP CHECKS",
    description:
      "Full live whiteboard walkthrough PLUS interactive comic pop-up checks after every topic with both Quick MCQ & Written questions.",
    bullets: [
      "Quick [A]/[B] intuition checks",
      "Written Q&A graded inline by 3almny",
      "Voice or typed answers + Pause & Ask",
    ],
  },
  {
    id: "TEACH_BACK",
    label: "2.3 Teach It Back",
    shortLabel: "Teach Back",
    icon: Sparkles,
    badgeColor: "#DDD6FE",
    tagline: "OPEN MIC · EXAM READINESS",
    description:
      "Start on a fresh blank whiteboard, pick the whole lecture or specific parts, open your mic to explain in your own words, and get scored.",
    bullets: [
      "Choose Whole Lecture or Specific Parts",
      "Pinned speaking outline + live transcript",
      "0–100 Exam Readiness rubric feedback",
    ],
  },
];

function buildElementLookup(
  compiled: CompiledExcalidrawBundle | null
): Map<string, CompiledExcalidrawElement> {
  const map = new Map<string, CompiledExcalidrawElement>();
  if (!compiled) return map;
  for (const el of compiled.elements) {
    map.set(el.id, el);
  }
  return map;
}

function collectRevealedAiElements(
  compiled: CompiledExcalidrawBundle,
  elementMap: Map<string, CompiledExcalidrawElement>,
  topicIndex: number,
  stepIndex: number,
  qaBoxes: ExcalidrawQaEntry[],
  partialNewStepIds?: string[],
  extraBoardElements: CompiledExcalidrawElement[] = []
): CompiledExcalidrawElement[] {
  const ids: string[] = [];

  for (let t = 0; t <= topicIndex && t < compiled.topics.length; t += 1) {
    const topic = compiled.topics[t];
    if (!topic) continue;

    ids.push(...topic.spineElementIds, ...topic.frameElementIds);

    if (t < topicIndex) {
      for (const s of topic.steps) {
        ids.push(...s.elementIds);
      }
      ids.push(...topic.takeawayElementIds);
    } else {
      const limit = Math.min(stepIndex, topic.steps.length - 1);
      for (let s = 0; s < limit; s += 1) {
        const slice = topic.steps[s];
        if (slice) ids.push(...slice.elementIds);
      }
      const activeSlice = topic.steps[limit];
      if (activeSlice) {
        ids.push(...(partialNewStepIds ?? activeSlice.elementIds));
      }
      if (limit === topic.steps.length - 1) {
        ids.push(...topic.takeawayElementIds);
      }
    }
  }

  const seen = new Set<string>();
  const ordered: CompiledExcalidrawElement[] = [];

  for (const id of ids) {
    if (seen.has(id)) continue;
    const el = elementMap.get(id);
    if (el) {
      seen.add(id);
      ordered.push(el);
    }
  }

  for (const qa of qaBoxes) {
    for (const el of qa.elements) {
      if (!seen.has(el.id)) {
        seen.add(el.id);
        ordered.push(el);
      }
    }
  }

  for (const el of extraBoardElements) {
    if (!seen.has(el.id)) {
      seen.add(el.id);
      ordered.push(el);
    }
  }

  return ordered;
}

const COVERAGE_STOPWORDS = new Set([
  "about",
  "after",
  "again",
  "being",
  "between",
  "clearly",
  "concept",
  "core",
  "correctly",
  "explain",
  "explains",
  "from",
  "have",
  "identifies",
  "into",
  "main",
  "more",
  "other",
  "should",
  "shows",
  "student",
  "that",
  "their",
  "them",
  "then",
  "these",
  "they",
  "this",
  "through",
  "under",
  "using",
  "what",
  "when",
  "where",
  "which",
  "while",
  "with",
]);

function computeTeachCriteriaCoverage(
  topics: CompiledTopicLayout[],
  spokenText: string
): Array<{ label: string; covered: boolean }> {
  const lower = spokenText.toLowerCase();
  const criteria = topics.flatMap((t) =>
    topics.length > 1 ? t.keyCriteria.slice(0, 2) : t.keyCriteria
  );
  return criteria.slice(0, 6).map((criterion) => {
    const keywords = criterion
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length >= 4 && !COVERAGE_STOPWORDS.has(w));
    const uniqueKw = Array.from(new Set(keywords));
    const hits = uniqueKw.filter((kw) => lower.includes(kw)).length;
    const threshold = uniqueKw.length <= 2 ? 1 : 2;
    return {
      label: criterion.length > 44 ? `${criterion.slice(0, 41)}...` : criterion,
      covered: uniqueKw.length > 0 && hits >= threshold,
    };
  });
}

/**
 * Resolves the tight, cinematic camera focus IDs for an active walkthrough step.
 * NEVER includes the vertical multi-topic spine or the giant topic outer frame
 * so the camera glides smoothly component-to-component like a movie!
 */
function resolveStepFocusIds(
  topic: CompiledTopicLayout,
  targetStepIdx: number,
  elementMap: Map<string, CompiledExcalidrawElement>
): string[] {
  const slice = topic.steps[targetStepIdx];
  if (!slice || slice.elementIds.length === 0) {
    return topic.frameElementIds;
  }

  const focus = new Set<string>(slice.elementIds);
  let hasPrimaryShape = false;

  for (const id of slice.elementIds) {
    const el = elementMap.get(id);
    if (!el) continue;
    if (
      el.type === "rectangle" ||
      el.type === "ellipse" ||
      el.type === "diamond" ||
      (el.type === "text" && !el.containerId)
    ) {
      hasPrimaryShape = true;
    }
  }

  // If this step only draws arrows/edge labels, include connected nodes so the camera shows context
  if (!hasPrimaryShape) {
    let addedConnected = false;
    for (const id of slice.elementIds) {
      const el = elementMap.get(id);
      if (!el || (el.type !== "arrow" && el.type !== "line")) continue;
      if (el.startBinding?.elementId) {
        focus.add(el.startBinding.elementId);
        addedConnected = true;
      }
      if (el.endBinding?.elementId) {
        focus.add(el.endBinding.elementId);
        addedConnected = true;
      }
    }
    if (!addedConnected && targetStepIdx > 0) {
      const prev = topic.steps[targetStepIdx - 1];
      if (prev) {
        for (const id of prev.elementIds) focus.add(id);
      }
    }
  }

  return Array.from(focus);
}

function buildFallbackWrittenCheck(topic: CompiledTopicLayout): WrittenCheck {
  return {
    question: `In 1–2 simple sentences, explain the core idea of ${topic.title} and why it matters.`,
    idealPoints:
      topic.keyCriteria.length > 0
        ? topic.keyCriteria.slice(0, 3)
        : [topic.keyTakeaway],
    hint: topic.keyTakeaway,
  };
}

function buildGuidedChecksForTopic(
  topic: CompiledTopicLayout
): GuidedCheckItem[] {
  if (topic.guidedChecks && topic.guidedChecks.length > 0) {
    return topic.guidedChecks;
  }

  const legacy: GuidedCheckItem[] = [];
  if (topic.quickPopCheck) {
    legacy.push({ ...topic.quickPopCheck, kind: "mcq" });
  }
  if (topic.writtenCheck) {
    legacy.push({ ...topic.writtenCheck, kind: "written" });
  }
  if (legacy.length === 0) {
    legacy.push({
      ...buildFallbackWrittenCheck(topic),
      kind: "written",
    });
  }
  return legacy;
}

export function ExcalidrawStudio({
  lectureId,
  lectureTitle,
  lectureReady,
  isPreparing,
  isDemoMode,
  isVisible,
  sessionPhase,
  sessionData,
  sessionError,
  regenerating,
  onRequestBuild,
  onRequestRebuild,
  onSwitchToSlides,
}: ExcalidrawStudioProps) {
  const prefersReduced = useReducedMotion();

  useEffect(() => {
    if (isVisible) {
      document.body.dataset.almyStagePresenter = "active";
    } else {
      delete document.body.dataset.almyStagePresenter;
    }
    return () => {
      delete document.body.dataset.almyStagePresenter;
    };
  }, [isVisible]);

  const canvasHandleRef = useRef<ExcalidrawCanvasHandle | null>(null);
  const speechCtrlRef = useRef<SpeechController | null>(null);
  const microDrawTimersRef = useRef<number[]>([]);
  const penRafRef = useRef<number | null>(null);
  const penFinishCallbackRef = useRef<(() => void) | null>(null);
  const penTipSceneRef = useRef<PenTipState | null>(null);
  const audioSyncedPenRef = useRef<{
    stepKey: string;
    baseElements: CompiledExcalidrawElement[];
    /** Full voice beats (global indices drive TTS + captions). */
    beats: string[];
    /** Pen chunks aligned 1-to-1 to beats.slice(beatOffset) — remaining ink only. */
    beatChunks: BeatDrawChunk[];
    /** Global beat index where pen chunks start (0 fresh, N on resume). */
    beatOffset: number;
    stepHeight: number;
    currentBeat: number;
    lastPushedAt: number;
    committed: boolean;
    started: boolean;
    frameStepBand: () => void;
  } | null>(null);
  const anchorTimersRef = useRef<number[]>([]);
  const autosaveTimerRef = useRef<number | null>(null);
  const dictationRef = useRef<DictationHandle | null>(null);
  const shownPopChecksRef = useRef<Set<number>>(new Set());
  const qaStayOnNoteRef = useRef(false);
  const qaAutoReturnTimerRef = useRef<number | null>(null);
  const teachBackInitializedRef = useRef(false);
  // When user hits Pause mid-stroke, freeze the partial board exactly as-is.
  // Effect A must NOT repaint the full step (that would reveal the future).
  // Navigation (Prev/Next/jump) clears the freeze so browsing shows full steps.
  const freezeBoardRef = useRef(false);
  // Frozen partial scene captured at pause time so resume continues from it.
  const pausedSnapshotRef = useRef<{
    stepKey: string;
    elements: CompiledExcalidrawElement[];
    startBeat: number;
    startBeatFraction?: number;
  } | null>(null);
  // Beat + fraction to resume voice from after a mid-step pause.
  const resumeBeatRef = useRef<number | null>(null);
  const resumeBeatFractionRef = useRef(0);
  // Latest speaking beat + local audio fraction (mirrors audioSyncedPenRef for pause capture).
  const currentBeatRef = useRef(0);
  const currentBeatFractionRef = useRef(0);
  // Steps already fully drawn this session: replaying them shows the complete
  // board + voice (teacher pointing), never erases + redraws. Play = continue.
  const completedStepsRef = useRef<Set<string>>(new Set());

  // Mode Chooser FIRST gate: student selects their preferred mode & confirms before starting
  const [modeConfirmed, setModeConfirmed] = useState(false);
  const [chosenStartMode, setChosenStartMode] =
    useState<ExcalidrawModeKey>("LIVE_TUTOR");

  const [canvasReady, setCanvasReady] = useState(false);
  const [activeMode, setActiveMode] = useState<ExcalidrawModeKey>("LIVE_TUTOR");
  const [sessions, setSessions] = useState<ExcalidrawSessionsMap>(() =>
    createEmptyExcalidrawSessionsMap()
  );
  const sessionsRef = useRef(sessions);
  useEffect(() => {
    sessionsRef.current = sessions;
  }, [sessions]);

  const [topicIndex, setTopicIndex] = useState(0);
  const [stepIndex, setStepIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [showCaptions, setShowCaptions] = useState(true);
  const [rate, setRate] = useState<SpeechPlaybackRate>(1);
  const rateRef = useRef<SpeechPlaybackRate>(1);
  const [playbackNonce, setPlaybackNonce] = useState(0);
  const [voiceId, setVoiceId] = useState<TutorVoiceId>("andrew");
  const [voiceStatus, setVoiceStatus] = useState<TutorVoiceStatus>("idle");
  const [speechProgress, setSpeechProgress] = useState(0);
  const [beatSpeechProgress, setBeatSpeechProgress] = useState(0);
  const lastReportedProgressRef = useRef(0);
  const lastReportedBeatProgressRef = useRef(0);

  const [customCaption, setCustomCaption] = useState<string | null>(null);
  const [almyMood, setAlmyMood] = useState<AlmyStageMood>("idle");
  const [speakBeatCount, setSpeakBeatCount] = useState(0);
  const [sparkleTrigger, setSparkleTrigger] = useState(0);
  const [roamOnBoard, setRoamOnBoard] = useState(false);
  const [stageAnchor, setStageAnchor] = useState<StageAnchorPoint | null>(null);
  const [penCursor, setPenCursor] = useState<ViewportPenCursor | null>(null);
  const [beatProgress, setBeatProgress] = useState<{
    current: number;
    total: number;
  } | null>(null);

  // Per-mode dynamic mentor board artifacts (Guided Check sketch pads + Mentor Review cards)
  const [extraBoardElsByMode, setExtraBoardElsByMode] = useState<
    Record<ExcalidrawModeKey, CompiledExcalidrawElement[]>
  >({
    LIVE_TUTOR: [],
    GUIDED_CHECK: [],
    TEACH_BACK: [],
  });
  const extraBoardElsRef = useRef(extraBoardElsByMode);
  useEffect(() => {
    extraBoardElsRef.current = extraBoardElsByMode;
  }, [extraBoardElsByMode]);

  // Mode 2.2 Guided Check on-board sketching banner state
  const [guidedSketchCheck, setGuidedSketchCheck] = useState<{
    topicNumber: number;
    topicTitle: string;
    question: string;
    hasNextTopic: boolean;
    padBounds: BoardBounds;
    checkIndex: number;
    checks: GuidedCheckItem[];
  } | null>(null);
  const [guidedBoardAnswerDraft, setGuidedBoardAnswerDraft] = useState("");
  const [guidedBoardListening, setGuidedBoardListening] = useState(false);
  const [guidedBoardGrading, setGuidedBoardGrading] = useState(false);
  const [guidedBoardError, setGuidedBoardError] = useState<string | null>(null);

  const [isOverview, setIsOverview] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [topicMenuOpen, setTopicMenuOpen] = useState(false);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved">(
    "idle"
  );

  // Over-stage comic pop-up state
  const [popup, setPopup] = useState<AlmyPopupState>({ kind: "none" });

  // Mode 2.3 Teach It Back state (Whole Lecture vs Specific Part(s) + Open Mic)
  const [teachScope, setTeachScope] = useState<
    "whole_lecture" | "selected_topics"
  >("whole_lecture");
  const [selectedTeachTopics, setSelectedTeachTopics] = useState<number[]>([]);
  // Independent transcripts per selected scope so explaining Topic A never leaks into Topic B
  const [draftsByScope, setDraftsByScope] = useState<Record<string, string>>(
    {}
  );
  const [showTypeBox, setShowTypeBox] = useState(false);
  const [isListeningDock, setIsListeningDock] = useState(false);
  const [sttSupported, setSttSupported] = useState(false);
  const [dockNotice, setDockNotice] = useState<string | null>(null);
  const [isGrading, setIsGrading] = useState(false);

  const teachScopeKey = useMemo(() => {
    if (teachScope === "whole_lecture") return "whole_lecture";
    const sorted = [...selectedTeachTopics].sort((a, b) => a - b);
    return `topics:${sorted.join(",")}`;
  }, [teachScope, selectedTeachTopics]);

  const teachScopeKeyRef = useRef(teachScopeKey);
  useEffect(() => {
    teachScopeKeyRef.current = teachScopeKey;
  }, [teachScopeKey]);

  const explanationDraft = draftsByScope[teachScopeKey] ?? "";

  const setExplanationDraft = useCallback(
    (updater: string | ((prev: string) => string), scopeKeyOverride?: string) => {
      const key = scopeKeyOverride ?? teachScopeKeyRef.current;
      setDraftsByScope((prev) => {
        const current = prev[key] ?? "";
        const next = typeof updater === "function" ? updater(current) : updater;
        return { ...prev, [key]: next };
      });
    },
    []
  );

  // Hydrate browser capabilities & saved Neural TTS voice on mount
  useEffect(() => {
    setSttSupported(isSttSupported());
    setVoiceId(getSavedTutorVoice());
  }, []);

  // Reset mode chooser gate only when switching to a different lecture
  useEffect(() => {
    setModeConfirmed(false);
    setChosenStartMode("LIVE_TUTOR");
    setCanvasReady(false);
    setStageAnchor(null);
    setPenCursor(null);
    setGuidedSketchCheck(null);
    setGuidedBoardAnswerDraft("");
    setGuidedBoardError(null);
    completedStepsRef.current.clear();
    setExtraBoardElsByMode({
      LIVE_TUTOR: [],
      GUIDED_CHECK: [],
      TEACH_BACK: [],
    });
    setDraftsByScope({});
    teachBackInitializedRef.current = false;
    freezeBoardRef.current = false;
    pausedSnapshotRef.current = null;
    resumeBeatRef.current = null;
    resumeBeatFractionRef.current = 0;
    currentBeatRef.current = 0;
    currentBeatFractionRef.current = 0;
  }, [lectureId]);

  const handleVoiceChange = useCallback((nextVoice: TutorVoiceId) => {
    setVoiceId(nextVoice);
    saveTutorVoice(nextVoice);
  }, []);

  // Update active audio speed smoothly without restarting the spoken line
  useEffect(() => {
    rateRef.current = rate;
    speechCtrlRef.current?.setRate(rate);
  }, [rate]);

  const compiled = sessionData?.compiled ?? null;
  const plan = sessionData?.plan ?? null;
  const topics = compiled?.topics ?? [];
  const elementMap = useMemo(() => buildElementLookup(compiled), [compiled]);

  const activeTopic = topics[topicIndex] ?? topics[0];
  const activeStep =
    activeTopic?.steps[stepIndex] ?? activeTopic?.steps[0] ?? null;

  const isWalkthroughMode =
    activeMode === "LIVE_TUTOR" || activeMode === "GUIDED_CHECK";

  // Pinned left-side speaking outline + organized right-side Topic Sketch Pads for Mode 2.3 Teach It Back
  const teachOutlineElements = useMemo(() => {
    if (topics.length === 0) return [];
    return buildTeachBackOutlineElements({
      lectureTitle,
      topics,
      selectedTopicNumbers: selectedTeachTopics,
      scope: teachScope,
      elementLookup: elementMap,
    });
  }, [elementMap, lectureTitle, selectedTeachTopics, teachScope, topics]);

  // Live Mentor Checklist Coverage for Mode 2.3 Teach It Back
  const teachCriteriaCoverage = useMemo(() => {
    if (activeMode !== "TEACH_BACK" || topics.length === 0) return [];
    const activeTeachTopics =
      teachScope === "whole_lecture"
        ? topics
        : topics.filter((t) => selectedTeachTopics.includes(t.topicNumber));
    const chosen =
      activeTeachTopics.length > 0 ? activeTeachTopics : topics.slice(0, 1);
    return computeTeachCriteriaCoverage(chosen, explanationDraft);
  }, [activeMode, explanationDraft, selectedTeachTopics, teachScope, topics]);

  // Hydrate per-mode sessions & default Teach It Back topic selection when sessionData arrives
  useEffect(() => {
    if (!sessionData) return;
    setSessions(sessionData.sessions ?? createEmptyExcalidrawSessionsMap());
    const savedLive = sessionData.sessions?.LIVE_TUTOR;
    if (savedLive && sessionData.compiled.topics.length > 0) {
      const safeTopic = Math.min(
        Math.max(0, savedLive.lastTopicIndex),
        sessionData.compiled.topics.length - 1
      );
      const topicSteps =
        sessionData.compiled.topics[safeTopic]?.steps.length ?? 1;
      const safeStep = Math.min(
        Math.max(0, savedLive.lastStepIndex),
        Math.max(0, topicSteps - 1)
      );
      setTopicIndex(safeTopic);
      setStepIndex(safeStep);
    } else {
      setTopicIndex(0);
      setStepIndex(0);
    }

    const firstTopicNum = sessionData.compiled.topics[0]?.topicNumber;
    if (typeof firstTopicNum === "number") {
      setSelectedTeachTopics((prev) =>
        prev.length > 0 ? prev : [firstTopicNum]
      );
    }
    shownPopChecksRef.current.clear();
    teachBackInitializedRef.current = false;
    setPopup({ kind: "none" });
    setCustomCaption(null);
    setIsPlaying(false);
    setIsOverview(false);
  }, [sessionData]);

  const clearMicroDrawTimers = useCallback(() => {
    for (const id of microDrawTimersRef.current) {
      window.clearTimeout(id);
    }
    microDrawTimersRef.current = [];
  }, []);

  const stopPenAnimation = useCallback((commitFinal = false) => {
    if (penRafRef.current !== null) {
      window.cancelAnimationFrame(penRafRef.current);
      penRafRef.current = null;
    }
    const finish = penFinishCallbackRef.current;
    penFinishCallbackRef.current = null;
    audioSyncedPenRef.current = null;
    penTipSceneRef.current = null;
    setPenCursor(null);
    if (commitFinal && finish) {
      finish();
    }
  }, []);

  const projectCurrentPenTip = useCallback(() => {
    const tip = penTipSceneRef.current;
    const handle = canvasHandleRef.current;
    if (!tip || !handle) {
      setPenCursor(null);
      return;
    }
    const vp = handle.sceneToViewport(tip.sceneX, tip.sceneY);
    if (!vp) {
      setPenCursor(null);
      return;
    }
    setPenCursor({
      x: vp.x,
      y: vp.y,
      color: tip.color,
      mode: tip.mode,
      phaseLabel: tip.phaseLabel,
      active: tip.active,
    });
  }, []);

  const beginAudioSyncedPen = useCallback(() => {
    const state = audioSyncedPenRef.current;
    const handle = canvasHandleRef.current;
    if (!state || state.committed || !handle) return;
    if (!state.started) {
      state.started = true;
      state.currentBeat = -1;
      state.lastPushedAt = -999;
      handle.updateSceneNonDestructive(state.baseElements);
      try {
        state.frameStepBand();
      } catch {
        // Ignore camera race
      }
    }
  }, []);

  /**
   * ONE-TUTOR beat engine: beat N's pen only moves while beat N's voice speaks.
   * Previous beats stay fully drawn, future beats stay blank — drawing can
   * never run ahead of the narration. beatIndex is the GLOBAL voice beat;
   * chunks are offset by beatOffset on mid-step resume.
   */
  const beginBeatPen = useCallback(
    (beatIndex: number) => {
      const state = audioSyncedPenRef.current;
      const handle = canvasHandleRef.current;
      if (!state || state.committed || !handle) return;
      if (!state.started) beginAudioSyncedPen();
      if (state.currentBeat === beatIndex) return;
      state.currentBeat = beatIndex;
      currentBeatRef.current = beatIndex;
      state.lastPushedAt = -999;
      if (state.beats.length > 0) {
        setBeatProgress({
          current: Math.min(beatIndex + 1, state.beats.length),
          total: state.beats.length,
        });
      }

      // Lock in all previous beats fully drawn before this beat starts.
      const chunkIdx = beatIndex - state.beatOffset;
      const chunk = chunkIdx >= 0 ? state.beatChunks[chunkIdx] : undefined;
      const seen = new Set<string>();
      const merged: CompiledExcalidrawElement[] = [];
      for (const el of [
        ...state.baseElements,
        ...state.beatChunks.slice(0, Math.max(0, chunkIdx)).flatMap((c) => c.elements),
      ]) {
        if (!seen.has(el.id)) {
          seen.add(el.id);
          merged.push(el);
        }
      }
      handle.updateSceneNonDestructive(merged);

      if (chunk?.mood) {
        setAlmyMood(chunk.mood);
      }

      // On tall visual steps (e.g. 4-step worked examples or tall stacks), smoothly glide
      // camera to keep the active beat front-and-center at comfortable reading scale.
      if (chunk?.focusBounds && state.stepHeight > 540) {
        try {
          handle.scrollToBounds(chunk.focusBounds, true, {
            minZoom: 0.86,
            maxZoom: 1.32,
            viewportZoomFactor: 0.94,
            padding: 56,
            duration: 420,
          });
        } catch {
          // Ignore camera race
        }
      }

      // If this beat is a pure pointer / emphasis beat, place the Mentor Laser Pointer immediately!
      if (chunk && chunk.elements.length === 0 && chunk.pointTargetBounds) {
        const pt = chunk.pointTargetBounds;
        penTipSceneRef.current = {
          sceneX: pt.x + pt.width * 0.5,
          sceneY: pt.y + pt.height * 0.5,
          color: EXCALIDRAW_PALETTE.coral,
          mode: "point",
          phaseLabel: chunk.penPhaseLabel || "Pointing to diagram...",
          zone: "diagram",
          active: true,
        };
        projectCurrentPenTip();
      } else {
        penTipSceneRef.current = null;
      }
    },
    [beginAudioSyncedPen, projectCurrentPenTip]
  );

  const syncBeatPenAtFraction = useCallback(
    (beatIndex: number, localFraction: number) => {
      const state = audioSyncedPenRef.current;
      const handle = canvasHandleRef.current;
      if (!state || state.committed || !handle) return;
      if (!state.started) beginAudioSyncedPen();
      if (state.currentBeat !== beatIndex) {
        beginBeatPen(beatIndex);
      }

      const clamped = Math.max(0, Math.min(1, localFraction));
      const chunkIdx = beatIndex - state.beatOffset;
      const chunk =
        chunkIdx >= 0 ? state.beatChunks[chunkIdx] : undefined;
      if (!chunk || chunk.elements.length === 0) {
        // Point-at beat: smoothly glide the Mentor Laser Pointer across the referenced element!
        if (chunk?.pointTargetBounds && clamped < 0.96) {
          const pt = chunk.pointTargetBounds;
          const angle = clamped * Math.PI * 2;
          penTipSceneRef.current = {
            sceneX: pt.x + pt.width * 0.5 + Math.cos(angle) * Math.min(28, pt.width * 0.16),
            sceneY: pt.y + pt.height * 0.5 + Math.sin(angle) * Math.min(16, pt.height * 0.16),
            color: EXCALIDRAW_PALETTE.coral,
            mode: "point",
            phaseLabel: chunk.penPhaseLabel || "Pointing to diagram...",
            zone: "diagram",
            active: true,
          };
          projectCurrentPenTip();
          return;
        }
        penTipSceneRef.current = null;
        setPenCursor(null);
        return;
      }
      if (clamped >= 0.995) {
        // Beat complete: lock its ink in.
        const seen = new Set<string>();
        const merged: CompiledExcalidrawElement[] = [];
        for (const el of [
          ...state.baseElements,
          ...state.beatChunks.slice(0, chunkIdx + 1).flatMap((c) => c.elements),
        ]) {
          if (!seen.has(el.id)) {
            seen.add(el.id);
            merged.push(el);
          }
        }
        handle.updateSceneNonDestructive(merged);
        penTipSceneRef.current = null;
        setPenCursor(null);
        setSparkleTrigger((n) => n + 1);
        return;
      }

      const now = performance.now();
      if (now - state.lastPushedAt < 32 && clamped > 0.01) return;
      state.lastPushedAt = now;

      const frame = samplePenSequenceByFraction(chunk.sequence, clamped);
      const seen = new Set<string>();
      const merged: CompiledExcalidrawElement[] = [];
      for (const el of [
        ...state.baseElements,
        ...state.beatChunks.slice(0, Math.max(0, chunkIdx)).flatMap((c) => c.elements),
        ...frame.elements,
      ]) {
        if (!seen.has(el.id)) {
          seen.add(el.id);
          merged.push(el);
        }
      }
      handle.updateSceneNonDestructive(merged);
      if (frame.penTip && chunk.penPhaseLabel) {
        penTipSceneRef.current = {
          ...frame.penTip,
          phaseLabel: chunk.penPhaseLabel,
        };
      } else if (!frame.penTip && chunk.pointTargetBounds && clamped < 0.96) {
        const pt = chunk.pointTargetBounds;
        penTipSceneRef.current = {
          sceneX: pt.x + pt.width * 0.5,
          sceneY: pt.y + pt.height * 0.5,
          color: EXCALIDRAW_PALETTE.coral,
          mode: "point",
          phaseLabel: chunk.penPhaseLabel || "Highlighting key idea...",
          zone: "diagram",
          active: true,
        };
      } else {
        penTipSceneRef.current = frame.penTip;
      }
      projectCurrentPenTip();
    },
    [beginAudioSyncedPen, beginBeatPen, projectCurrentPenTip]
  );

  const commitBeatPenFinal = useCallback(() => {
    const state = audioSyncedPenRef.current;
    const handle = canvasHandleRef.current;
    if (!state) return;
    state.committed = true;
    completedStepsRef.current.add(state.stepKey);
    audioSyncedPenRef.current = null;
    penFinishCallbackRef.current = null;
    if (handle) {
      const seen = new Set<string>();
      const merged: CompiledExcalidrawElement[] = [];
      for (const el of [
        ...state.baseElements,
        ...state.beatChunks.flatMap((c) => c.elements),
      ]) {
        if (!seen.has(el.id)) {
          seen.add(el.id);
          merged.push(el);
        }
      }
      handle.updateSceneNonDestructive(merged);
    }
    penTipSceneRef.current = null;
    setPenCursor(null);
    setSparkleTrigger((n) => n + 1);
  }, []);

  /**
   * Drives live, stroke-by-stroke & word-by-word pen writing on the real Excalidraw canvas!
   * Throttled to ~28fps scene updates so Excalidraw renders smoothly without CPU spikes.
   */
  const runPenAnimation = useCallback(
    (params: {
      baseElements: CompiledExcalidrawElement[];
      animatedElements: CompiledExcalidrawElement[];
      rate?: number;
      maxDurationMs?: number;
      targetDurationMs?: number;
      onEnterNotesZone?: () => void;
      onComplete?: () => void;
    }) => {
      const handle = canvasHandleRef.current;
      if (!handle) return;

      stopPenAnimation(false);
      const {
        baseElements,
        animatedElements,
        maxDurationMs = 12000,
        targetDurationMs,
        onEnterNotesZone,
        onComplete,
      } = params;

      const commitAll = () => {
        const seen = new Set<string>();
        const merged: CompiledExcalidrawElement[] = [];
        for (const el of [...baseElements, ...animatedElements]) {
          if (!seen.has(el.id)) {
            seen.add(el.id);
            merged.push(el);
          }
        }
        handle.updateSceneNonDestructive(merged);
        penTipSceneRef.current = null;
        setPenCursor(null);
        setSparkleTrigger((n) => n + 1);
        onComplete?.();
      };

      if (prefersReduced || animatedElements.length === 0) {
        commitAll();
        return;
      }

      const seq = buildPenDrawSequence(animatedElements, {
        rate: params.rate ?? rateRef.current,
        maxDurationMs,
        ...(targetDurationMs ? { targetDurationMs } : {}),
      });

      if (seq.segments.length === 0) {
        commitAll();
        return;
      }

      penFinishCallbackRef.current = commitAll;
      const startedAt = performance.now();
      let lastPushAt = -999;
      let enteredNotes = false;

      const tick = (now: number) => {
        const liveHandle = canvasHandleRef.current;
        if (!liveHandle) {
          penRafRef.current = null;
          penFinishCallbackRef.current = null;
          penTipSceneRef.current = null;
          setPenCursor(null);
          return;
        }

        const elapsed = now - startedAt;
        if (elapsed >= seq.totalDurationMs) {
          penRafRef.current = null;
          penFinishCallbackRef.current = null;
          commitAll();
          return;
        }

        // Throttle Excalidraw scene updates to ~28fps (~36ms) for crisp smoothness
        if (now - lastPushAt >= 36) {
          lastPushAt = now;
          const frame = samplePenSequenceAt(seq, elapsed);

          if (!enteredNotes && frame.activeZone === "notes") {
            enteredNotes = true;
            onEnterNotesZone?.();
          }

          const seen = new Set<string>();
          const merged: CompiledExcalidrawElement[] = [];
          for (const el of [...baseElements, ...frame.elements]) {
            if (!seen.has(el.id)) {
              seen.add(el.id);
              merged.push(el);
            }
          }
          liveHandle.updateSceneNonDestructive(merged);
          penTipSceneRef.current = frame.penTip;
          projectCurrentPenTip();
        }

        penRafRef.current = window.requestAnimationFrame(tick);
      };

      penRafRef.current = window.requestAnimationFrame(tick);
    },
    [prefersReduced, projectCurrentPenTip, stopPenAnimation]
  );

  const clearAnchorTimers = useCallback(() => {
    for (const id of anchorTimersRef.current) {
      window.clearTimeout(id);
    }
    anchorTimersRef.current = [];
  }, []);

  const clearQaAutoReturnTimer = useCallback(() => {
    if (qaAutoReturnTimerRef.current !== null) {
      window.clearTimeout(qaAutoReturnTimerRef.current);
      qaAutoReturnTimerRef.current = null;
    }
  }, []);

  const stopSpeech = useCallback(() => {
    speechCtrlRef.current?.stop();
    speechCtrlRef.current = null;
    cancelTutorSpeech();
    setVoiceStatus("idle");
    setBeatProgress(null);
  }, []);

  // Refresh 3almny's pure borderless pixel sprite + live pen cursor projection on pan/zoom
  const refreshStageAnchor = useCallback(() => {
    projectCurrentPenTip();
    if (!isWalkthroughMode || !roamOnBoard || isOverview || !canvasReady) {
      setStageAnchor(null);
      return;
    }
    const handle = canvasHandleRef.current;
    if (!handle || !activeTopic) {
      setStageAnchor(null);
      return;
    }
    const focusIds = resolveStepFocusIds(activeTopic, stepIndex, elementMap);
    const nextAnchor = handle.getElementsStageAnchor(focusIds);
    setStageAnchor(nextAnchor);
  }, [
    activeTopic,
    canvasReady,
    elementMap,
    isOverview,
    isWalkthroughMode,
    projectCurrentPenTip,
    roamOnBoard,
    stepIndex,
  ]);

  const scheduleAnchorRefreshes = useCallback(() => {
    clearAnchorTimers();
    for (const delay of [80, 260, 520]) {
      const id = window.setTimeout(() => {
        refreshStageAnchor();
      }, delay);
      anchorTimersRef.current.push(id);
    }
  }, [clearAnchorTimers, refreshStageAnchor]);

  useEffect(() => {
    if (!roamOnBoard || isOverview || !isWalkthroughMode) {
      setStageAnchor(null);
    } else {
      scheduleAnchorRefreshes();
    }
  }, [isOverview, isWalkthroughMode, roamOnBoard, scheduleAnchorRefreshes]);

  // Stop speech & mic cleanly when tab hides or unmounts
  useEffect(() => {
    if (!isVisible) {
      setIsPlaying(false);
      stopPenAnimation(true);
      clearQaAutoReturnTimer();
      stopSpeech();
      dictationRef.current?.stop();
      setIsListeningDock(false);
      setGuidedBoardListening(false);
    }
  }, [clearQaAutoReturnTimer, isVisible, stopPenAnimation, stopSpeech]);

  useEffect(() => {
    return () => {
      clearMicroDrawTimers();
      stopPenAnimation(false);
      clearAnchorTimers();
      clearQaAutoReturnTimer();
      stopSpeech();
      dictationRef.current?.abort();
      if (autosaveTimerRef.current !== null) {
        window.clearTimeout(autosaveTimerRef.current);
      }
    };
  }, [
    clearAnchorTimers,
    clearMicroDrawTimers,
    clearQaAutoReturnTimer,
    stopPenAnimation,
    stopSpeech,
  ]);

  // Persist a specific mode's session (debounced or immediate)
  const persistSessionNow = useCallback(
    async (
      modeToSave: ExcalidrawModeKey,
      overrides?: {
        snapshot?: ExcalidrawSceneSnapshot;
        qaBoxes?: ExcalidrawQaEntry[];
        transcript?: ExcalidrawTranscriptEntry[];
        lastTopicIndex?: number;
        lastStepIndex?: number;
      }
    ) => {
      if (isDemoMode || sessionPhase !== "ready") return;
      const current = sessions[modeToSave];
      const snapshot = overrides?.snapshot;
      setSaveState("saving");
      try {
        await saveExcalidrawSession(lectureId, {
          mode: modeToSave,
          elements: snapshot?.elements ?? current.elements,
          appState: snapshot?.appState ?? current.appState,
          qaBoxes: overrides?.qaBoxes ?? current.qaBoxes,
          transcript: overrides?.transcript ?? current.transcript,
          lastTopicIndex: overrides?.lastTopicIndex ?? topicIndex,
          lastStepIndex: overrides?.lastStepIndex ?? stepIndex,
        });
        setSaveState("saved");
      } catch {
        setSaveState("idle");
      }
    },
    [isDemoMode, lectureId, sessionPhase, sessions, stepIndex, topicIndex]
  );

  const scheduleAutosave = useCallback(
    (
      modeToSave: ExcalidrawModeKey,
      snapshot: ExcalidrawSceneSnapshot,
      nextTopicIdx: number,
      nextStepIdx: number
    ) => {
      setSessions((prev) => ({
        ...prev,
        [modeToSave]: {
          ...prev[modeToSave],
          elements: snapshot.elements,
          appState: snapshot.appState,
          lastTopicIndex: nextTopicIdx,
          lastStepIndex: nextStepIdx,
        },
      }));

      if (isDemoMode || sessionPhase !== "ready") return;
      if (autosaveTimerRef.current !== null) {
        window.clearTimeout(autosaveTimerRef.current);
      }
      autosaveTimerRef.current = window.setTimeout(() => {
        void persistSessionNow(modeToSave, {
          snapshot,
          lastTopicIndex: nextTopicIdx,
          lastStepIndex: nextStepIdx,
        });
      }, 2000);
    },
    [isDemoMode, persistSessionNow, sessionPhase]
  );

  // Render progressive pen-written reveal on the real Excalidraw canvas (Modes 1 & 2)
  const renderWalkthroughStep = useCallback(
    (
      targetTopicIdx: number,
      targetStepIdx: number,
      options: {
        stagger?: boolean;
        syncWithAudio?: boolean;
        scroll?: boolean;
        qaOverride?: ExcalidrawQaEntry[];
        extraOverride?: CompiledExcalidrawElement[];
      } = {}
    ) => {
      const handle = canvasHandleRef.current;
      if (!handle || !compiled) return;
      const topic = compiled.topics[targetTopicIdx];
      const slice = topic?.steps[targetStepIdx];
      if (!topic || !slice) return;

      clearMicroDrawTimers();
      stopPenAnimation(false);
      const modeKey: ExcalidrawModeKey =
        activeMode === "GUIDED_CHECK" ? "GUIDED_CHECK" : "LIVE_TUTOR";
      const qaList = options.qaOverride ?? sessionsRef.current[modeKey].qaBoxes;
      const extraEls =
        options.extraOverride ?? extraBoardElsRef.current[modeKey] ?? [];
      const shouldSyncAudio = Boolean(options.syncWithAudio && !prefersReduced);
      const shouldAnimatePen = Boolean(options.stagger && !prefersReduced);

      // Calmly frame the unified per-step Mentor Band (Left Sketch + Right Explanation together!)
      const frameStepBand = () => {
        if (options.scroll === false) return;
        handle.scrollToBounds(slice.focusBounds, true, {
          minZoom: 0.82,
          maxZoom: 1.38,
          viewportZoomFactor: 0.96,
          padding: 30,
          duration: 420,
        });
      };

      if (!shouldSyncAudio && !shouldAnimatePen) {
        const revealed = collectRevealedAiElements(
          compiled,
          elementMap,
          targetTopicIdx,
          targetStepIdx,
          qaList,
          undefined,
          extraEls
        );
        handle.updateSceneNonDestructive(revealed);
        setSparkleTrigger((n) => n + 1);
        if (options.scroll !== false) {
          window.setTimeout(() => {
            frameStepBand();
            scheduleAnchorRefreshes();
          }, 50);
        } else {
          scheduleAnchorRefreshes();
        }
        return;
      }

      // Base scene BEFORE this step's Mentor Band writes (Topic frame + previous steps)
      const baseElements = collectRevealedAiElements(
        compiled,
        elementMap,
        targetTopicIdx,
        targetStepIdx,
        qaList,
        [],
        extraEls
      );

      const animatedElements = slice.elementIds
        .map((id) => elementMap.get(id))
        .filter((el): el is CompiledExcalidrawElement => Boolean(el));

      if (shouldSyncAudio) {
        // ONE-TUTOR BEATS: each spoken sentence draws its own ink. HOLD previous
        // board visible until TTS onStart fires. No blank flash, no future reveal.
        const stepKey = `${targetTopicIdx}:${targetStepIdx}:${slice.stepId}`;

        // Continue, never restart: already-drawn steps replay voice over the
        // complete board (teacher pointing) instead of erasing + redrawing.
        if (completedStepsRef.current.has(stepKey)) {
          const seen = new Set<string>();
          const merged: CompiledExcalidrawElement[] = [];
          for (const el of [...baseElements, ...animatedElements]) {
            if (!seen.has(el.id)) {
              seen.add(el.id);
              merged.push(el);
            }
          }
          handle.updateSceneNonDestructive(merged);
          frameStepBand();
          scheduleAnchorRefreshes();
          audioSyncedPenRef.current = null;
          penFinishCallbackRef.current = null;
          penTipSceneRef.current = null;
          setPenCursor(null);
          return;
        }

        // Beat-Locked Mentor Choreography:
        // Prefer first-class 1-to-1 `slice.compiledBeats` (zero heuristic mismatch!);
        // gracefully fall back to sentence beat splitting for older cached plans.
        const hasCompiledBeats =
          Array.isArray(slice.compiledBeats) && slice.compiledBeats.length > 0;
        const beatsForStep = getStepSpokenBeats(slice);
        let effectiveBase = baseElements;
        let effectiveAnimated = animatedElements;
        let alreadyDrawnIds: Set<string> | undefined;
        let usedPausedSnapshot = false;
        const paused = pausedSnapshotRef.current;
        if (paused && paused.stepKey === stepKey && paused.elements.length > 0) {
          const snapIds = new Set(paused.elements.map((el) => el.id));
          const remaining = animatedElements.filter((el) => !snapIds.has(el.id));
          resumeBeatRef.current = Math.max(
            0,
            Math.min(paused.startBeat, Math.max(0, beatsForStep.length - 1))
          );
          resumeBeatFractionRef.current = Math.max(
            0,
            Math.min(0.98, paused.startBeatFraction ?? 0)
          );
          if (remaining.length > 0) {
            effectiveBase = paused.elements;
            effectiveAnimated = remaining;
            alreadyDrawnIds = snapIds;
            usedPausedSnapshot = true;
          } else {
            handle.updateSceneNonDestructive(paused.elements);
            frameStepBand();
            scheduleAnchorRefreshes();
            audioSyncedPenRef.current = null;
            penFinishCallbackRef.current = null;
            penTipSceneRef.current = null;
            setPenCursor(null);
            pausedSnapshotRef.current = null;
            return;
          }
          pausedSnapshotRef.current = null;
        }

        const startBeatIdx = Math.max(
          0,
          Math.min(resumeBeatRef.current ?? 0, Math.max(0, beatsForStep.length - 1))
        );

        // Beat navigation: when jumping forward inside a step (without a pause
        // snapshot), keep all earlier beats of this step visible as the base.
        // This prevents the board from going blank or losing context.
        if (!usedPausedSnapshot && startBeatIdx > 0 && hasCompiledBeats) {
          const previousBeatElements = slice.compiledBeats!
            .slice(0, startBeatIdx)
            .flatMap((beat) => beat.elementIds)
            .map((id) => elementMap.get(id))
            .filter((el): el is CompiledExcalidrawElement => Boolean(el));
          const seen = new Set(effectiveBase.map((el) => el.id));
          effectiveBase = [
            ...effectiveBase,
            ...previousBeatElements.filter((el) => !seen.has(el.id)),
          ];
        }
        const beats = beatsForStep;
        const penBeats = beatsForStep.slice(startBeatIdx);
        const beatChunks: BeatDrawChunk[] = hasCompiledBeats
          ? buildCompiledBeatDrawSequences(slice.compiledBeats!, elementMap, {
              rate: 1,
              startBeat: startBeatIdx,
              alreadyDrawnIds,
            })
          : buildBeatDrawSequences(
              effectiveAnimated,
              penBeats.length > 0 ? penBeats : beatsForStep,
              { rate: 1 }
            );
        const beatOffset = hasCompiledBeats
          ? startBeatIdx
          : beatsForStep.length - penBeats.length;

        const commitFinal = () => {
          completedStepsRef.current.add(stepKey);
          const seen = new Set<string>();
          const merged: CompiledExcalidrawElement[] = [];
          for (const el of [...effectiveBase, ...effectiveAnimated]) {
            if (!seen.has(el.id)) {
              seen.add(el.id);
              merged.push(el);
            }
          }
          handle.updateSceneNonDestructive(merged);
          audioSyncedPenRef.current = null;
          penTipSceneRef.current = null;
          setPenCursor(null);
          setSparkleTrigger((n) => n + 1);
          scheduleAnchorRefreshes();
        };

        audioSyncedPenRef.current = {
          stepKey,
          baseElements: effectiveBase,
          beats,
          beatChunks,
          beatOffset,
          stepHeight: slice.focusBounds.height,
          currentBeat: -1,
          lastPushedAt: -999,
          committed: false,
          started: false,
          frameStepBand,
        };
        penFinishCallbackRef.current = commitFinal;

        // Show hovering tutor pen at step start while voice warms up (no drawing yet).
        const firstChunkEl = beatChunks.flatMap((c) => c.elements)[0];
        if (firstChunkEl) {
          const first = firstChunkEl;
          penTipSceneRef.current = {
            sceneX: first.x + first.width * 0.5,
            sceneY: first.y + Math.min(24, first.height * 0.5),
            color: "#E86F51",
            mode: "sketch",
            phaseLabel: "Warming up voice...",
            zone: "diagram",
            active: false,
          };
          projectCurrentPenTip();
        }
        return;
      }

      handle.updateSceneNonDestructive(baseElements);
      frameStepBand();

      runPenAnimation({
        baseElements,
        animatedElements,
        rate: rateRef.current,
        maxDurationMs: 5200,
        onComplete: () => {
          scheduleAnchorRefreshes();
        },
      });
    },
    [
      activeMode,
      clearMicroDrawTimers,
      compiled,
      elementMap,
      prefersReduced,
      projectCurrentPenTip,
      runPenAnimation,
      scheduleAnchorRefreshes,
      stopPenAnimation,
    ]
  );

  // Open Guided Check comic popup (auto at end of topic in GUIDED_CHECK or manual via "Pop Question")
  const openGuidedCheckPopup = useCallback(
    (topic: CompiledTopicLayout, hasNextTopic: boolean) => {
      setIsPlaying(false);
      clearQaAutoReturnTimer();
      stopSpeech();
      setAlmyMood("pop_quiz");
      setPopup({
        kind: "guided_check",
        topicNumber: topic.topicNumber,
        topicTitle: topic.title,
        checks: buildGuidedChecksForTopic(topic),
        checkIndex: 0,
        hasNextTopic,
        gradingWritten: false,
        writtenGrade: null,
        writtenError: null,
      });
    },
    [clearQaAutoReturnTimer, stopSpeech]
  );

  // Proactive Early Voice Warm-up + Exact-Beat Pre-Fetch!
  // Fires as soon as the plan loads (even while on the Mode Chooser!) so hitting Play starts in 0ms.
  useEffect(() => {
    if (!isVisible || isMuted || !compiled || !activeStep) return;
    warmTutorVoice(voiceId);
    const currentBeats = getStepSpokenBeats(activeStep);
    if (currentBeats.length > 0) {
      prefetchTutorBeats(currentBeats, voiceId, 3);
    }
  }, [activeStep, compiled, isMuted, isVisible, voiceId]);

  // Effect A: Sync walkthrough canvas (LIVE_TUTOR & GUIDED_CHECK)
  useEffect(() => {
    if (!canvasReady || !compiled || !modeConfirmed || !isWalkthroughMode) {
      return;
    }

    teachBackInitializedRef.current = false;
    setIsOverview(false);
    // When paused/browsing manually, render cleanly right away AND prefetch exact step beats
    // so clicking Play starts neural voice + live pen writing instantaneously in 0ms!
    if (!isPlaying) {
      if (freezeBoardRef.current) {
        if (!isMuted && activeStep) {
          prefetchTutorBeats(getStepSpokenBeats(activeStep), voiceId, 3);
        }
      } else {
        renderWalkthroughStep(topicIndex, stepIndex, {
          stagger: false,
          syncWithAudio: false,
          scroll: true,
        });
        if (!isMuted && activeStep) {
          prefetchTutorBeats(getStepSpokenBeats(activeStep), voiceId, 3);
        }
      }
    }
    if (activeStep) {
      setAlmyMood(
        isPlaying
          ? activeStep.almyMood
          : activeStep.almyMood === "formula_gold"
            ? "formula_gold"
            : "idle"
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canvasReady, compiled, modeConfirmed, activeMode, topicIndex, stepIndex]);

  // Effect B: Initialize Teach It Back ONCE on entry (pins left outline + preserves saved student strokes)
  useEffect(() => {
    if (
      !canvasReady ||
      !compiled ||
      !modeConfirmed ||
      activeMode !== "TEACH_BACK"
    ) {
      return;
    }
    if (teachBackInitializedRef.current) return;

    const handle = canvasHandleRef.current;
    if (!handle) return;

    teachBackInitializedRef.current = true;
    setIsOverview(false);
    setStageAnchor(null);
    setAlmyMood("idle");

    const savedStudentOnly = sessions.TEACH_BACK.elements.filter(
      (el) => !el.isDeleted && isStudentExcalidrawElement(el)
    );
    const savedExtras = extraBoardElsRef.current.TEACH_BACK ?? [];
    handle.replaceSceneElements(
      [...teachOutlineElements, ...savedExtras, ...savedStudentOnly],
      {
        viewBackgroundColor: EXCALIDRAW_PALETTE.warmPaper,
        gridSize: 20,
        theme: "light",
      }
    );
    window.setTimeout(() => {
      const firstPadId = topics[0]
        ? `tb_pad_t${topics[0].topicNumber}_box`
        : "tb_sketch_hint";
      handle.scrollToElements(["tb_outline_panel", firstPadId], false, {
        minZoom: 0.68,
        maxZoom: 0.94,
        padding: 36,
      });
    }, 60);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canvasReady, compiled, modeConfirmed, activeMode]);

  // Effect C: Non-destructively update ONLY the left speaking outline & sketch pads when scope/topics change
  // NEVER touches or wipes live student drawings on the Teach It Back board!
  useEffect(() => {
    if (
      !canvasReady ||
      !compiled ||
      !modeConfirmed ||
      activeMode !== "TEACH_BACK" ||
      !teachBackInitializedRef.current
    ) {
      return;
    }
    canvasHandleRef.current?.updateSceneNonDestructive([
      ...teachOutlineElements,
      ...(extraBoardElsRef.current.TEACH_BACK ?? []),
    ]);
  }, [activeMode, canvasReady, compiled, modeConfirmed, teachOutlineElements]);

  // Playback Neural TTS narration + PARALLEL audio-locked pen writing (BOTH LIVE_TUTOR & GUIDED_CHECK)
  useEffect(() => {
    if (
      !isPlaying ||
      !isWalkthroughMode ||
      !activeTopic ||
      !activeStep ||
      !isVisible ||
      !modeConfirmed ||
      !canvasReady
    ) {
      stopSpeech();
      return;
    }

    setCustomCaption(null);
    setAlmyMood(activeStep.almyMood);
    // Playback drives the board; a stale pause-freeze must never block it.
    freezeBoardRef.current = false;

    // Prepare this step's Mentor Band as ONE-TUTOR BEATS: each spoken sentence
    // draws its own ink. Pen for beat N only moves while beat N speaks.
    renderWalkthroughStep(topicIndex, stepIndex, {
      syncWithAudio: true,
      scroll: true,
    });

    // Build cross-step lookahead beats (next step or next topic's first step) for 0ms transitions!
    const nextSliceInTopic = activeTopic.steps[stepIndex + 1];
    const nextTopicFirstSlice = topics[topicIndex + 1]?.steps[0];
    const upcomingSlice = nextSliceInTopic ?? nextTopicFirstSlice;
    const upcomingBeats = upcomingSlice
      ? getStepSpokenBeats(upcomingSlice).slice(0, 3)
      : [];

    // Completed-step replay: voice over the full board, no pen (teacher pointing).
    // Do NOT treat a freshly paused step as completed — pause must resume from
    // the exact beat/fraction instead of replaying the step from the beginning.
    const replayingCompleted = completedStepsRef.current.has(
      `${topicIndex}:${stepIndex}:${activeStep.stepId}`
    );
    const advanceAfterStep = () => {
      const isLastStepInTopic = stepIndex >= activeTopic.steps.length - 1;
        const hasNextTopic = topicIndex < topics.length - 1;

        if (!isLastStepInTopic) {
          setStepIndex((s) => s + 1);
          return;
        }

        // Strict Mode Separation:
        // - 2.1 LIVE_TUTOR: NEVER interrupts with quiz pop-ups! Moves smoothly to the next topic.
        // - 2.2 GUIDED_CHECK: Opens interactive MCQ + Written Question comic pop-up after each topic!
        if (
          activeMode === "GUIDED_CHECK" &&
          !shownPopChecksRef.current.has(activeTopic.topicNumber)
        ) {
          shownPopChecksRef.current.add(activeTopic.topicNumber);
          openGuidedCheckPopup(activeTopic, hasNextTopic);
          return;
        }

        if (hasNextTopic) {
          setTopicIndex((t) => t + 1);
          setStepIndex(0);
          return;
        }

        // Finished entire lecture board — open celebratory Lecture Finished pop-up!
        setIsPlaying(false);
        setAlmyMood("cheering");
        setCustomCaption(
          activeMode === "LIVE_TUTOR"
            ? "Lecture Finished! You completed the full Live Tutor walkthrough."
            : "Lecture Finished! You completed every Guided Check topic."
        );
        setPopup({
          kind: "lecture_complete",
          lectureTitle,
          topicCount: topics.length,
          completedMode:
            activeMode === "GUIDED_CHECK" ? "GUIDED_CHECK" : "LIVE_TUTOR",
        });
      };

    if (replayingCompleted) {
      const replayBeats = getStepSpokenBeats(activeStep);
      const replayStartBeat = resumeBeatRef.current ?? 0;
      const replayStartFraction = resumeBeatFractionRef.current ?? 0;
      resumeBeatRef.current = null;
      resumeBeatFractionRef.current = 0;
      const ctrl = speakTutorBeats({
        beats: replayBeats,
        upcomingBeats,
        rate: rateRef.current,
        muted: isMuted,
        voice: voiceId,
        startBeat: Math.max(0, Math.min(replayStartBeat, replayBeats.length - 1)),
        startBeatFraction: replayStartFraction,
        onLoadingStart: () => {
          setVoiceStatus("preparing");
          lastReportedProgressRef.current = 0;
          lastReportedBeatProgressRef.current = 0;
          setSpeechProgress(0);
          setBeatSpeechProgress(0);
        },
        onStart: () => {
          setVoiceStatus("speaking");
          lastReportedProgressRef.current = 0.02;
          lastReportedBeatProgressRef.current = 0;
          setSpeechProgress(0.02);
          setBeatSpeechProgress(0);
        },
        onBeatStart: (beatIdx) => {
          currentBeatRef.current = beatIdx;
          currentBeatFractionRef.current = 0;
          lastReportedBeatProgressRef.current = 0;
          setBeatSpeechProgress(0);
          if (replayBeats.length > 0) {
            setBeatProgress({
              current: Math.min(beatIdx + 1, replayBeats.length),
              total: replayBeats.length,
            });
          }
          const beatSlice = activeStep.compiledBeats?.[beatIdx];
          const targetBounds = beatSlice?.pointTargetBounds ?? beatSlice?.focusBounds;
          if (targetBounds) {
            penTipSceneRef.current = {
              sceneX: targetBounds.x + targetBounds.width * 0.5,
              sceneY: targetBounds.y + targetBounds.height * 0.5,
              color: EXCALIDRAW_PALETTE.coral,
              mode: "point",
              phaseLabel: beatSlice?.penPhaseLabel || "Pointing to board...",
              zone: "diagram",
              active: true,
            };
            projectCurrentPenTip();
          }
          if (beatSlice?.mood) {
            setAlmyMood(beatSlice.mood);
          }
        },
        onBeatProgress: (_beatIdx, localFraction, globalFraction) => {
          currentBeatFractionRef.current = localFraction;
          if (
            localFraction >= 0.99 ||
            Math.abs(localFraction - lastReportedBeatProgressRef.current) >= 0.01
          ) {
            lastReportedBeatProgressRef.current = localFraction;
            setBeatSpeechProgress(localFraction);
          }
          if (
            globalFraction >= 0.99 ||
            Math.abs(globalFraction - lastReportedProgressRef.current) >= 0.015
          ) {
            lastReportedProgressRef.current = globalFraction;
            setSpeechProgress(globalFraction);
          }
        },
        onWordBoundary: () => {
          setSpeakBeatCount((c) => c + 1);
        },
        onEnd: () => {
          setVoiceStatus("idle");
          setBeatProgress(null);
          penTipSceneRef.current = null;
          setPenCursor(null);
          lastReportedProgressRef.current = 1;
          setSpeechProgress(1);
          lastReportedBeatProgressRef.current = 1;
          setBeatSpeechProgress(1);
          currentBeatFractionRef.current = 0;
          advanceAfterStep();
        },
      });
      speechCtrlRef.current = ctrl;
      return () => {
        penTipSceneRef.current = null;
        setPenCursor(null);
        ctrl.stop();
      };
    }

      const stepBeats =
        audioSyncedPenRef.current?.beats ?? getStepSpokenBeats(activeStep);
      // Mid-step resume: skip already-spoken beats and continue inside the paused beat.
      const resumeFromBeat = resumeBeatRef.current ?? 0;
      const resumeFromFraction = resumeBeatFractionRef.current ?? 0;
      resumeBeatRef.current = null;
      resumeBeatFractionRef.current = 0;
      currentBeatRef.current = resumeFromBeat;
      currentBeatFractionRef.current = resumeFromFraction;

      const beatCtrl = speakTutorBeats({
        beats: stepBeats,
        upcomingBeats,
        rate: rateRef.current,
        muted: isMuted,
        voice: voiceId,
        startBeat: Math.max(
          0,
          Math.min(resumeFromBeat, stepBeats.length - 1)
        ),
        startBeatFraction: resumeFromFraction,
        onLoadingStart: () => {
          setVoiceStatus("preparing");
          lastReportedProgressRef.current = 0;
          lastReportedBeatProgressRef.current = 0;
          setSpeechProgress(0);
          setBeatSpeechProgress(0);
        },
        onStart: () => {
          setVoiceStatus("speaking");
          beginAudioSyncedPen();
          lastReportedProgressRef.current = 0.02;
          lastReportedBeatProgressRef.current = 0;
          setSpeechProgress(0.02);
          setBeatSpeechProgress(0);
        },
        onBeatStart: (beatIndex) => {
          currentBeatFractionRef.current = 0;
          lastReportedBeatProgressRef.current = 0;
          setBeatSpeechProgress(0);
          beginBeatPen(beatIndex);
        },
        onBeatProgress: (beatIndex, localFraction, globalFraction) => {
          currentBeatFractionRef.current = localFraction;
          syncBeatPenAtFraction(beatIndex, localFraction);
          if (
            localFraction >= 0.99 ||
            Math.abs(localFraction - lastReportedBeatProgressRef.current) >= 0.01
          ) {
            lastReportedBeatProgressRef.current = localFraction;
            setBeatSpeechProgress(localFraction);
          }
          if (
            globalFraction >= 0.99 ||
            Math.abs(globalFraction - lastReportedProgressRef.current) >=
              0.015
          ) {
            lastReportedProgressRef.current = globalFraction;
            setSpeechProgress(globalFraction);
          }
        },
        onWordBoundary: () => {
          setSpeakBeatCount((c) => c + 1);
        },
        onEnd: () => {
          setVoiceStatus("idle");
          setBeatProgress(null);
          lastReportedProgressRef.current = 1;
          setSpeechProgress(1);
          lastReportedBeatProgressRef.current = 1;
          setBeatSpeechProgress(1);
          currentBeatFractionRef.current = 0;
          commitBeatPenFinal();
          advanceAfterStep();
        },
      });

    speechCtrlRef.current = beatCtrl;
    return () => {
      beatCtrl.stop();
    };
  }, [
    activeMode,
    activeStep,
    activeTopic,
    beginAudioSyncedPen,
    beginBeatPen,
    canvasReady,
    commitBeatPenFinal,
    isMuted,
    isPlaying,
    isVisible,
    isWalkthroughMode,
    lectureTitle,
    modeConfirmed,
    openGuidedCheckPopup,
    playbackNonce,
    projectCurrentPenTip,
    renderWalkthroughStep,
    stepIndex,
    stopSpeech,
    syncBeatPenAtFraction,
    topicIndex,
    topics,
    voiceId,
  ]);

  // Reset beat-local caption progress whenever the step changes.
  useEffect(() => {
    setBeatSpeechProgress(0);
    lastReportedBeatProgressRef.current = 0;
  }, [activeStep?.stepId]);

  // Confirm Mode Chooser selection
  const handleConfirmStartMode = useCallback(() => {
    setActiveMode(chosenStartMode);
    setModeConfirmed(true);
    setPopup({ kind: "none" });
    setDockNotice(null);

    if (sessionPhase === "not_generated") {
      onRequestBuild();
    }
  }, [chosenStartMode, onRequestBuild, sessionPhase]);

  // Switch between 2.1 Live Tutor, 2.2 Guided Check, and 2.3 Teach It Back
  const handleModeSwitch = useCallback(
    (nextMode: ExcalidrawModeKey) => {
      if (nextMode === activeMode) return;
      const handle = canvasHandleRef.current;

      // Stop playback, pen animation & mic before switching
      setIsPlaying(false);
      stopPenAnimation(true);
      clearQaAutoReturnTimer();
      stopSpeech();
      dictationRef.current?.stop();
      setIsListeningDock(false);
      setGuidedBoardListening(false);
      setGuidedSketchCheck(null);
      setPopup({ kind: "none" });
      setDockNotice(null);
      setIsOverview(false);

      // Snapshot & save outgoing mode immediately (preserving student drawings!)
      if (handle) {
        const outgoingSnap = handle.getSceneSnapshot();
        setSessions((prev) => ({
          ...prev,
          [activeMode]: {
            ...prev[activeMode],
            elements: outgoingSnap.elements,
            appState: outgoingSnap.appState,
            lastTopicIndex: topicIndex,
            lastStepIndex: stepIndex,
          },
        }));
        void persistSessionNow(activeMode, { snapshot: outgoingSnap });
      }

      if (activeMode === "TEACH_BACK" || nextMode === "TEACH_BACK") {
        teachBackInitializedRef.current = false;
      }

      setActiveMode(nextMode);

      // Load incoming walkthrough mode's isolated board state immediately
      // (TEACH_BACK initializes via Effect B with pinned left outline + saved student strokes)
      if (
        handle &&
        compiled &&
        (nextMode === "LIVE_TUTOR" || nextMode === "GUIDED_CHECK")
      ) {
        const savedTarget = sessions[nextMode];
        const aiEls = collectRevealedAiElements(
          compiled,
          elementMap,
          topicIndex,
          stepIndex,
          savedTarget.qaBoxes,
          undefined,
          extraBoardElsRef.current[nextMode] ?? []
        );
        const studentTarget = savedTarget.elements.filter(
          (el) => !el.isDeleted && isStudentExcalidrawElement(el)
        );
        handle.replaceSceneElements(
          [...aiEls, ...studentTarget],
          savedTarget.appState
        );
        setAlmyMood("idle");
      }
    },
    [
      activeMode,
      clearQaAutoReturnTimer,
      compiled,
      elementMap,
      persistSessionNow,
      sessions,
      stepIndex,
      stopPenAnimation,
      stopSpeech,
      topicIndex,
    ]
  );

  // Beat-level navigation helpers (Prev/Next move ONE beat, never a whole section).
  const beatIndexForNav = Math.max(
    0,
    (beatProgress?.current ?? currentBeatRef.current + 1) - 1
  );
  const currentStepBeatsForNav = getStepSpokenBeats(activeStep);
  const canPrev =
    topicIndex > 0 || stepIndex > 0 || beatIndexForNav > 0;
  const canNext =
    topics.length > 0 &&
    (beatIndexForNav < Math.max(0, currentStepBeatsForNav.length - 1) ||
      stepIndex < (activeTopic?.steps.length ?? 1) - 1 ||
      topicIndex < topics.length - 1);

  const jumpToBeat = useCallback(
    (targetTopicIndex: number, targetStepIndex: number, targetBeatIndex: number) => {
      clearQaAutoReturnTimer();
      setPopup({ kind: "none" });
      setCustomCaption(null);
      freezeBoardRef.current = false;
      pausedSnapshotRef.current = null;
      resumeBeatRef.current = Math.max(0, targetBeatIndex);
      resumeBeatFractionRef.current = 0;
      currentBeatRef.current = Math.max(0, targetBeatIndex);
      currentBeatFractionRef.current = 0;
      lastReportedBeatProgressRef.current = 0;
      setBeatSpeechProgress(0);

      if (targetTopicIndex !== topicIndex) setTopicIndex(targetTopicIndex);
      if (targetStepIndex !== stepIndex) setStepIndex(targetStepIndex);
      setIsPlaying(true);
      // Same-step jumps need an explicit restart signal because isPlaying stays true.
      setPlaybackNonce((n) => n + 1);
    },
    [clearQaAutoReturnTimer, stepIndex, topicIndex]
  );

  const handlePrevStep = useCallback(() => {
    if (!activeTopic) return;
    const currentBeat = Math.max(0, currentBeatRef.current);

    if (currentBeat > 0) {
      jumpToBeat(topicIndex, stepIndex, currentBeat - 1);
      return;
    }

    if (stepIndex > 0) {
      const prevStep = activeTopic.steps[stepIndex - 1];
      const prevBeats = getStepSpokenBeats(prevStep);
      jumpToBeat(topicIndex, stepIndex - 1, Math.max(0, prevBeats.length - 1));
      return;
    }

    if (topicIndex > 0) {
      const prevTopic = topics[topicIndex - 1];
      const prevStepIndex = Math.max(0, prevTopic.steps.length - 1);
      const prevBeats = getStepSpokenBeats(prevTopic.steps[prevStepIndex]);
      jumpToBeat(topicIndex - 1, prevStepIndex, Math.max(0, prevBeats.length - 1));
    }
  }, [activeTopic, jumpToBeat, stepIndex, topicIndex, topics]);

  const handleNextStep = useCallback(() => {
    if (!activeTopic) return;
    const currentBeat = Math.max(0, currentBeatRef.current);
    const currentBeats = getStepSpokenBeats(activeTopic.steps[stepIndex]);

    if (currentBeat + 1 < currentBeats.length) {
      jumpToBeat(topicIndex, stepIndex, currentBeat + 1);
      return;
    }

    if (stepIndex + 1 < activeTopic.steps.length) {
      jumpToBeat(topicIndex, stepIndex + 1, 0);
      return;
    }

    if (topicIndex + 1 < topics.length) {
      jumpToBeat(topicIndex + 1, 0, 0);
    }
  }, [activeTopic, jumpToBeat, stepIndex, topicIndex, topics.length]);

  const handleReplayStep = useCallback(() => {
    clearQaAutoReturnTimer();
    setPopup({ kind: "none" });
    setCustomCaption(null);
    if (isWalkthroughMode) {
      // Explicit replay forces a fresh pen redraw of this step.
      if (activeTopic?.steps[stepIndex]?.stepId) {
        completedStepsRef.current.delete(
          `${topicIndex}:${stepIndex}:${activeTopic.steps[stepIndex].stepId}`
        );
      }
      stopPenAnimation(false);
      resumeBeatRef.current = null;
      resumeBeatFractionRef.current = 0;
      currentBeatRef.current = 0;
      currentBeatFractionRef.current = 0;
      setIsPlaying(false);
      window.setTimeout(() => setIsPlaying(true), 40);
    }
  }, [
    activeTopic,
    clearQaAutoReturnTimer,
    isWalkthroughMode,
    stepIndex,
    stopPenAnimation,
    topicIndex,
  ]);

  const handleJumpTopic = useCallback(
    (nextIdx: number) => {
      clearQaAutoReturnTimer();
      setTopicMenuOpen(false);
      setPopup({ kind: "none" });
      setCustomCaption(null);
      freezeBoardRef.current = false;
      pausedSnapshotRef.current = null;
      resumeBeatRef.current = null;
      resumeBeatFractionRef.current = 0;
      currentBeatRef.current = 0;
      currentBeatFractionRef.current = 0;
      setTopicIndex(nextIdx);
      setStepIndex(0);
      setIsOverview(false);
    },
    [clearQaAutoReturnTimer]
  );

  // Bird's-Eye Map Toggle
  const handleToggleOverview = useCallback(() => {
    const handle = canvasHandleRef.current;
    if (!handle) return;
    if (isOverview) {
      setIsOverview(false);
      if (activeTopic) {
        const focusIds = resolveStepFocusIds(activeTopic, stepIndex, elementMap);
        handle.scrollToElements(focusIds, true, {
          minZoom: 0.78,
          maxZoom: 1.15,
          padding: 92,
        });
      }
      scheduleAnchorRefreshes();
    } else {
      setIsOverview(true);
      setStageAnchor(null);
      handle.scrollToOverview(true);
    }
  }, [activeTopic, elementMap, isOverview, scheduleAnchorRefreshes, stepIndex]);

  // Smoothly return from Col 3 Q&A margin card back to active walkthrough node & resume
  const returnFromQaToActiveStep = useCallback(
    (resumePlayback: boolean) => {
      clearQaAutoReturnTimer();
      setPopup({ kind: "none" });
      setCustomCaption(null);
      stopSpeech();
      if (activeTopic) {
        const focusIds = resolveStepFocusIds(activeTopic, stepIndex, elementMap);
        canvasHandleRef.current?.scrollToElements(focusIds, true, {
          minZoom: 0.78,
          maxZoom: 1.15,
          padding: 92,
        });
        scheduleAnchorRefreshes();
      }
      if (resumePlayback && isWalkthroughMode) {
        setIsPlaying(true);
      } else {
        setAlmyMood("idle");
      }
    },
    [
      activeTopic,
      clearQaAutoReturnTimer,
      elementMap,
      isWalkthroughMode,
      scheduleAnchorRefreshes,
      stepIndex,
      stopSpeech,
    ]
  );

  // Open Hand-Raise Pause & Ask Dialog (works in Live Tutor & Guided Check!)
  const handleOpenPauseAndAsk = useCallback(() => {
    if (!activeTopic) return;
    clearQaAutoReturnTimer();
    qaStayOnNoteRef.current = false;
    // Freeze partial board (never reveal the future while asking).
    try {
      const snap = canvasHandleRef.current?.getSceneSnapshot();
      if (snap && activeStep) {
        pausedSnapshotRef.current = {
          stepKey: `${topicIndex}:${stepIndex}:${activeStep.stepId}`,
          elements: snap.elements,
          startBeat: currentBeatRef.current,
          startBeatFraction: currentBeatFractionRef.current,
        };
      }
    } catch {
      // Ignore snapshot race — resume falls back to the exact spoken beat.
    }
    // Always preserve the beat + fraction even when the scene snapshot fails.
    resumeBeatRef.current = Math.max(0, currentBeatRef.current);
    resumeBeatFractionRef.current = currentBeatFractionRef.current;
    freezeBoardRef.current = true;
    setIsPlaying(false);
    stopSpeech();
    setAlmyMood("listening");
    setPopup({
      kind: "pause_and_ask",
      topicNumber: activeTopic.topicNumber,
      topicTitle: activeTopic.title,
      asking: false,
      error: null,
      latestQa: null,
    });
  }, [activeStep, activeTopic, clearQaAutoReturnTimer, stepIndex, stopSpeech, topicIndex]);

  // Escape closes pop-ups or exits expanded stage
  useEffect(() => {
    if (!isVisible || sessionPhase !== "ready") return;
    function onKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      const isEditing =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable);
      if (isEditing) return;

      if (e.key === "Escape") {
        if (popup.kind !== "none") {
          clearQaAutoReturnTimer();
          setPopup({ kind: "none" });
          setAlmyMood("idle");
        } else if (isExpanded) {
          setIsExpanded(false);
        }
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [clearQaAutoReturnTimer, isExpanded, isVisible, popup.kind, sessionPhase]);

  // Submit Pause & Ask question -> Col 3 Lavender Margin Card + Auto-Explain & Auto-Return
  const handleSubmitQuestion = useCallback(
    async (question: string) => {
      if (!activeTopic || !compiled || !question.trim()) return;
      const targetModeKey: ExcalidrawModeKey =
        activeMode === "GUIDED_CHECK" ? "GUIDED_CHECK" : "LIVE_TUTOR";

      clearQaAutoReturnTimer();
      qaStayOnNoteRef.current = false;
      stopSpeech();
      setAlmyMood("thinking");
      setPopup({
        kind: "pause_and_ask",
        topicNumber: activeTopic.topicNumber,
        topicTitle: activeTopic.title,
        asking: true,
        error: null,
        latestQa: null,
      });

      const existingQas = sessions[targetModeKey].qaBoxes;
      const existingQaBottomY = existingQas.reduce(
        (maxY, qa) => Math.max(maxY, qa.marginBounds.y + qa.marginBounds.height),
        0
      );

      const anchorNodeId = activeStep?.elementIds
        .map((id) => elementMap.get(id)?.customData?.nodeId)
        .filter((v): v is string => Boolean(v))
        .pop();

      const reqBody = {
        topicNumber: activeTopic.topicNumber,
        question: question.trim(),
        currentStepId: activeStep?.stepId,
        existingQaCount: existingQas.length,
        existingQaBottomY,
        anchorNodeId,
      };

      try {
        const res = isDemoMode
          ? answerDemoExcalidrawQa(lectureId, reqBody)
          : await askExcalidrawTutor(lectureId, reqBody);

        const nextQaBoxes = [...existingQas, res.qaEntry];
        const nextTranscript: ExcalidrawTranscriptEntry[] = [
          ...sessions[targetModeKey].transcript,
          {
            id: `tr_q_${Date.now()}`,
            role: "student",
            text: question.trim(),
            timestamp: new Date().toISOString(),
          },
          {
            id: `tr_a_${Date.now() + 1}`,
            role: "tutor",
            text: res.spokenAnswer,
            timestamp: new Date().toISOString(),
          },
        ];

        setSessions((prev) => ({
          ...prev,
          [targetModeKey]: {
            ...prev[targetModeKey],
            qaBoxes: nextQaBoxes,
            transcript: nextTranscript,
          },
        }));

        if (isWalkthroughMode) {
          const baseBeforeQa = collectRevealedAiElements(
            compiled,
            elementMap,
            topicIndex,
            stepIndex,
            existingQas,
            undefined,
            extraBoardElsRef.current[targetModeKey] ?? []
          );
          // Glide camera smoothly onto the Col 3 Lavender Q&A slot & write it live with the pen!
          canvasHandleRef.current?.scrollToBounds(res.marginBounds, true, {
            minZoom: 0.82,
            maxZoom: 1.1,
            padding: 84,
            duration: 420,
          });
          runPenAnimation({
            baseElements: baseBeforeQa,
            animatedElements: res.qaEntry.elements,
            rate: rateRef.current,
            targetDurationMs: estimateSpeechDurationMs(
              res.spokenAnswer,
              rateRef.current
            ),
            onComplete: () => {
              scheduleAnchorRefreshes();
            },
          });
        }

        setCustomCaption(res.ccLine);
        setAlmyMood("explaining");
        setPopup({
          kind: "pause_and_ask",
          topicNumber: activeTopic.topicNumber,
          topicTitle: activeTopic.title,
          asking: false,
          error: null,
          latestQa: res.qaEntry,
        });

        if (!isMuted) {
          stopSpeech();
          speechCtrlRef.current = speakTutorLine({
            text: res.spokenAnswer,
            rate: rateRef.current,
            muted: false,
            voice: voiceId,
            onLoadingStart: () => setVoiceStatus("preparing"),
            onStart: () => setVoiceStatus("speaking"),
            onWordBoundary: () => setSpeakBeatCount((c) => c + 1),
            onEnd: () => {
              setVoiceStatus("idle");
              if (!qaStayOnNoteRef.current) {
                qaAutoReturnTimerRef.current = window.setTimeout(() => {
                  if (!qaStayOnNoteRef.current) {
                    returnFromQaToActiveStep(true);
                  }
                }, 900);
              }
            },
          });
        } else {
          // Muted mode: show answer briefly then smoothly return to lesson unless user chose to stay
          qaAutoReturnTimerRef.current = window.setTimeout(() => {
            if (!qaStayOnNoteRef.current) {
              returnFromQaToActiveStep(true);
            }
          }, 3200);
        }
      } catch (err) {
        const msg =
          err instanceof ExcalidrawApiError
            ? err.message
            : "3almny couldn't sketch an answer right now. Try asking again!";
        setAlmyMood("hint");
        setPopup({
          kind: "pause_and_ask",
          topicNumber: activeTopic.topicNumber,
          topicTitle: activeTopic.title,
          asking: false,
          error: msg,
          latestQa: null,
        });
      }
    },
    [
      activeMode,
      activeStep,
      activeTopic,
      clearQaAutoReturnTimer,
      compiled,
      elementMap,
      isDemoMode,
      isMuted,
      isWalkthroughMode,
      lectureId,
      renderWalkthroughStep,
      returnFromQaToActiveStep,
      runPenAnimation,
      scheduleAnchorRefreshes,
      sessions,
      stepIndex,
      stopSpeech,
      topicIndex,
      voiceId,
    ]
  );

  // Mode 2.2 Guided Check: Pin an on-board "Your Turn" sketch pad in Col 3 & minimize popup
  const handleStartGuidedBoardSketch = useCallback(() => {
    if (!activeTopic || !compiled) return;
    stopPenAnimation(true);
    clearQaAutoReturnTimer();
    stopSpeech();

    const existingQas = sessions.GUIDED_CHECK.qaBoxes;
    const existingExtras = extraBoardElsRef.current.GUIDED_CHECK ?? [];
    const col3BottomY = Math.max(
      existingQas.reduce(
        (m, qa) => Math.max(m, qa.marginBounds.y + qa.marginBounds.height),
        0
      ),
      existingExtras.reduce((m, el) => Math.max(m, el.y + el.height), 0)
    );

    const firstWrittenCheck =
      activeTopic.guidedChecks?.find((check) => check.kind === "written") ??
      null;
    const question =
      firstWrittenCheck?.question ||
      activeTopic.guidedCheckPrompt ||
      activeTopic.writtenCheck?.question ||
      `Sketch and explain ${activeTopic.title} in your own words.`;

    const pad = allocateGuidedCheckPadSlot({
      topicNumber: activeTopic.topicNumber,
      topicTitle: activeTopic.title,
      challengePrompt: question,
      topicFrameBounds: activeTopic.frameBounds,
      existingCol3BottomY: col3BottomY,
    });

    const filteredExtras = existingExtras.filter(
      (el) => !el.id.startsWith(`gc_pad_t${activeTopic.topicNumber}_`)
    );
    const nextExtras = [...filteredExtras, ...pad.elements];
    setExtraBoardElsByMode((prev) => ({
      ...prev,
      GUIDED_CHECK: nextExtras,
    }));

    const revealed = collectRevealedAiElements(
      compiled,
      elementMap,
      topicIndex,
      stepIndex,
      existingQas,
      undefined,
      nextExtras
    );
    canvasHandleRef.current?.updateSceneNonDestructive(revealed);
    canvasHandleRef.current?.scrollToBounds(pad.bounds, true, {
      minZoom: 0.78,
      maxZoom: 1.04,
      padding: 64,
      duration: 480,
    });

    setPopup({ kind: "none" });
    setGuidedBoardError(null);
    setGuidedBoardAnswerDraft("");
    setGuidedSketchCheck({
      topicNumber: activeTopic.topicNumber,
      topicTitle: activeTopic.title,
      question,
      hasNextTopic: topicIndex < topics.length - 1,
      padBounds: pad.bounds,
      checkIndex: popup.kind === "guided_check" ? popup.checkIndex : 0,
      checks: buildGuidedChecksForTopic(activeTopic),
    });
    setAlmyMood("listening");
  }, [
    activeTopic,
    clearQaAutoReturnTimer,
    compiled,
    elementMap,
    popup,
    sessions.GUIDED_CHECK.qaBoxes,
    stepIndex,
    stopPenAnimation,
    stopSpeech,
    topicIndex,
    topics.length,
  ]);

  const handleToggleGuidedBoardMic = useCallback(() => {
    if (guidedBoardListening) {
      dictationRef.current?.stop();
      dictationRef.current = null;
      setGuidedBoardListening(false);
      return;
    }
    setGuidedBoardError(null);
    const handle = startVoiceDictation({
      onStart: () => setGuidedBoardListening(true),
      onFinal: (chunk) => {
        const clean = chunk.trim();
        if (!clean) return;
        setGuidedBoardAnswerDraft((prev) =>
          prev.trim() ? `${prev.trim()} ${clean}` : clean
        );
      },
      onError: (msg) => {
        setGuidedBoardError(msg);
        setGuidedBoardListening(false);
      },
      onEnd: () => {
        setGuidedBoardListening(false);
        dictationRef.current = null;
      },
    });
    dictationRef.current = handle;
  }, [guidedBoardListening]);

  // Submit Written / On-Board Sketch Check in Mode 2.2 Guided Check -> Multimodal Grading + Board Pen Review!
  const handleSubmitWrittenCheck = useCallback(
    async (
      answer: string,
      question: string,
      options: { fromBoardBanner?: boolean } = {}
    ) => {
      if (!activeTopic || !compiled) return;
      dictationRef.current?.stop();
      setGuidedBoardListening(false);

      const handle = canvasHandleRef.current;
      const elementSummary = handle?.getStudentElementSummary() ?? [];
      const cleanedAnswer = answer.trim();
      if (!cleanedAnswer && elementSummary.length === 0) {
        if (options.fromBoardBanner) {
          setGuidedBoardError(
            "Sketch on the green pad or speak/type a short explanation first!"
          );
        }
        return;
      }

      setAlmyMood("thinking");
      setGuidedBoardError(null);
      if (options.fromBoardBanner) {
        setGuidedBoardGrading(true);
      } else {
        setPopup((prev) =>
          prev.kind === "guided_check"
            ? { ...prev, gradingWritten: true, writtenError: null }
            : prev
        );
      }

      const boardPngBase64 =
        !isDemoMode && (options.fromBoardBanner || elementSummary.length > 0)
          ? await handle?.exportPngBase64()
          : undefined;

      const reqBody = {
        mode: "GUIDED_CHECK" as const,
        scope: "single_topic" as const,
        topicNumber: activeTopic.topicNumber,
        topicNumbers: [activeTopic.topicNumber],
        checkQuestion: question,
        boardPngBase64,
        transcript: cleanedAnswer,
        elementSummary,
      };

      try {
        const res = isDemoMode
          ? gradeDemoExcalidrawSubmission(lectureId, reqBody)
          : await gradeExcalidrawSubmission(lectureId, reqBody);

        setSessions((prev) => ({
          ...prev,
          GUIDED_CHECK: {
            ...prev.GUIDED_CHECK,
            examReadinessScore: Math.max(
              prev.GUIDED_CHECK.examReadinessScore ?? 0,
              res.grade.score
            ),
            lastGrade: res.grade,
            updatedAt: res.grade.gradedAt,
          },
        }));

        // Write a real handwritten Mentor Review Card onto Column 3 with the live pen!
        const existingQas = sessions.GUIDED_CHECK.qaBoxes;
        const prevExtras = (extraBoardElsRef.current.GUIDED_CHECK ?? []).filter(
          (el) => !el.id.startsWith(`gc_fb_t${activeTopic.topicNumber}_`)
        );
        const col3BottomY = Math.max(
          activeTopic.frameBounds.y,
          existingQas.reduce(
            (m, qa) => Math.max(m, qa.marginBounds.y + qa.marginBounds.height),
            0
          ),
          prevExtras.reduce((m, el) => Math.max(m, el.y + el.height), 0)
        );
        const feedbackAnchorY =
          col3BottomY > activeTopic.frameBounds.y
            ? col3BottomY + 28
            : activeTopic.frameBounds.y;

        const feedbackCard = buildMentorFeedbackBoardElements({
          feedbackId: `gc_fb_t${activeTopic.topicNumber}`,
          topicNumber: activeTopic.topicNumber,
          topicTitle: activeTopic.title,
          grade: res.grade,
          anchorX: BOARD_GRID.col3.x,
          anchorY: feedbackAnchorY,
          width: BOARD_GRID.col3.width,
        });

        const baseBeforeFeedback = collectRevealedAiElements(
          compiled,
          elementMap,
          topicIndex,
          stepIndex,
          existingQas,
          undefined,
          prevExtras
        );
        const nextExtras = [...prevExtras, ...feedbackCard.elements];
        setExtraBoardElsByMode((prev) => ({
          ...prev,
          GUIDED_CHECK: nextExtras,
        }));

        canvasHandleRef.current?.scrollToBounds(feedbackCard.bounds, true, {
          minZoom: 0.78,
          maxZoom: 1.06,
          padding: 72,
          duration: 460,
        });
        runPenAnimation({
          baseElements: baseBeforeFeedback,
          animatedElements: feedbackCard.elements,
          rate: rateRef.current,
          targetDurationMs: estimateSpeechDurationMs(
            res.grade.spokenFeedback,
            rateRef.current
          ),
        });

        setAlmyMood(res.grade.almyMood);
        setGuidedSketchCheck(null);
        setGuidedBoardGrading(false);
        setPopup((prev) => {
          if (prev.kind === "guided_check") {
            return {
              ...prev,
              gradingWritten: false,
              writtenGrade: res.grade,
              writtenError: null,
            };
          }
          if (guidedSketchCheck) {
            return {
              kind: "guided_check",
              topicNumber: activeTopic.topicNumber,
              topicTitle: activeTopic.title,
              checks: guidedSketchCheck.checks,
              checkIndex: guidedSketchCheck.checkIndex,
              hasNextTopic: guidedSketchCheck.hasNextTopic,
              gradingWritten: false,
              writtenGrade: res.grade,
              writtenError: null,
            };
          }
          return prev;
        });

        if (!isMuted) {
          stopSpeech();
          speechCtrlRef.current = speakTutorLine({
            text: res.grade.spokenFeedback,
            rate: rateRef.current,
            muted: false,
            voice: voiceId,
            onLoadingStart: () => setVoiceStatus("preparing"),
            onStart: () => setVoiceStatus("speaking"),
            onWordBoundary: () => setSpeakBeatCount((c) => c + 1),
            onEnd: () => setVoiceStatus("idle"),
          });
        }
      } catch (err) {
        const msg =
          err instanceof ExcalidrawApiError
            ? err.message
            : "3almny couldn't grade your answer right now. Please try again!";
        setAlmyMood("hint");
        setGuidedBoardGrading(false);
        if (options.fromBoardBanner) {
          setGuidedBoardError(msg);
        } else {
          setPopup((prev) =>
            prev.kind === "guided_check"
              ? { ...prev, gradingWritten: false, writtenError: msg }
              : prev
          );
        }
      }
    },
    [
      activeTopic,
      compiled,
      elementMap,
      guidedSketchCheck,
      isDemoMode,
      isMuted,
      lectureId,
      runPenAnimation,
      sessions.GUIDED_CHECK.qaBoxes,
      stepIndex,
      stopSpeech,
      topicIndex,
      topics.length,
      voiceId,
    ]
  );

  // Advance to the next adaptive Guided Check item (MCQ or written).
  const handleNextGuidedCheck = useCallback(() => {
    setPopup((prev) => {
      if (prev.kind !== "guided_check") return prev;
      const nextIndex = prev.checkIndex + 1;
      if (nextIndex >= prev.checks.length) return prev;
      return {
        ...prev,
        checkIndex: nextIndex,
        gradingWritten: false,
        writtenGrade: null,
        writtenError: null,
      };
    });
  }, []);

  // Toggle topic chip inside Mode 2.3 Teach It Back ("Specific Part(s)")
  const handleToggleTeachTopicChip = useCallback((topicNumber: number) => {
    setSelectedTeachTopics((prev) => {
      if (prev.includes(topicNumber)) {
        // Keep at least one topic selected
        return prev.length > 1 ? prev.filter((n) => n !== topicNumber) : prev;
      }
      return [...prev, topicNumber].sort((a, b) => a - b);
    });
  }, []);

  // Mode 2.3 Open Mic & Teach -> streams speech into clean Transcript Ribbon (zero overlapping yellow boxes on canvas!)
  const handleToggleDockMic = useCallback(() => {
    if (isListeningDock) {
      dictationRef.current?.stop();
      dictationRef.current = null;
      setIsListeningDock(false);
      setAlmyMood("idle");
      return;
    }

    setDockNotice(null);
    const handle = startVoiceDictation({
      onStart: () => {
        setIsListeningDock(true);
        setAlmyMood("listening");
      },
      onFinal: (spokenChunk) => {
        const clean = spokenChunk.trim();
        if (!clean) return;
        setExplanationDraft(
          (prev) => (prev.trim() ? `${prev.trim()} ${clean}` : clean),
          teachScopeKeyRef.current
        );
        setSparkleTrigger((n) => n + 1);
      },
      onError: (msg) => {
        setDockNotice(msg);
        setShowTypeBox(true);
        setIsListeningDock(false);
        setAlmyMood("idle");
      },
      onEnd: () => {
        setIsListeningDock(false);
        setAlmyMood("idle");
        dictationRef.current = null;
      },
    });
    dictationRef.current = handle;
  }, [isListeningDock, setExplanationDraft]);

  // Mode 2.3 Teach It Back Grade Submission (Whole Lecture OR Selected Specific Part(s))
  const handleGradeTeachBack = useCallback(async () => {
    if (activeMode !== "TEACH_BACK" || topics.length === 0) return;
    dictationRef.current?.stop();
    setIsListeningDock(false);
    setDockNotice(null);

    const handle = canvasHandleRef.current;
    const elementSummary = handle?.getStudentElementSummary() ?? [];
    const transcript = explanationDraft.trim();

    // $0 client-side empty submission guard
    if (transcript.length === 0 && elementSummary.length === 0) {
      setDockNotice(
        "Open your mic, type your explanation, or sketch a quick diagram first so 3almny has something to score!"
      );
      setShowTypeBox(true);
      setAlmyMood("hint");
      return;
    }

    const targetTopicNumbers =
      teachScope === "whole_lecture"
        ? topics.map((t) => t.topicNumber)
        : selectedTeachTopics.length > 0
          ? selectedTeachTopics
          : [activeTopic?.topicNumber ?? topics[0].topicNumber];

    const primaryTopicNumber = targetTopicNumbers[0] ?? 1;
    const selectedTopicObjs = topics.filter((t) =>
      targetTopicNumbers.includes(t.topicNumber)
    );
    const feedbackTitle =
      teachScope === "whole_lecture"
        ? `Whole Lecture (${topics.length} Topics)`
        : selectedTopicObjs.length === 1
          ? selectedTopicObjs[0].title
          : `${selectedTopicObjs.length} Selected Topics: ${selectedTopicObjs
              .map((t) => t.title)
              .join(" · ")}`;

    setIsGrading(true);
    setAlmyMood("thinking");

    try {
      const boardPngBase64 = isDemoMode
        ? undefined
        : await handle?.exportPngBase64();

      const reqBody = {
        mode: "TEACH_BACK" as const,
        scope: teachScope,
        topicNumber: primaryTopicNumber,
        topicNumbers: targetTopicNumbers,
        boardPngBase64,
        transcript,
        elementSummary,
      };

      const res = isDemoMode
        ? gradeDemoExcalidrawSubmission(lectureId, reqBody)
        : await gradeExcalidrawSubmission(lectureId, reqBody);

      setSessions((prev) => ({
        ...prev,
        TEACH_BACK: {
          ...prev.TEACH_BACK,
          examReadinessScore: res.grade.score,
          lastGrade: res.grade,
          updatedAt: res.grade.gradedAt,
        },
      }));

      // Write a real handwritten Mentor Review Card beside the student's sketch pads using the live pen!
      const feedbackCard = buildMentorFeedbackBoardElements({
        feedbackId: `tb_fb_${primaryTopicNumber}`,
        topicNumber: primaryTopicNumber,
        topicTitle: feedbackTitle,
        grade: res.grade,
        anchorX: 1244,
        anchorY: 76,
        width: 440,
      });
      setExtraBoardElsByMode((prev) => ({
        ...prev,
        TEACH_BACK: feedbackCard.elements,
      }));
      canvasHandleRef.current?.scrollToBounds(feedbackCard.bounds, true, {
        minZoom: 0.72,
        maxZoom: 1.02,
        padding: 72,
        duration: 480,
      });
      runPenAnimation({
        baseElements: teachOutlineElements,
        animatedElements: feedbackCard.elements,
        rate: rateRef.current,
        targetDurationMs: estimateSpeechDurationMs(
          res.grade.spokenFeedback,
          rateRef.current
        ),
      });

      setAlmyMood(res.grade.almyMood);
      setPopup({
        kind: "grade_feedback",
        topicTitle: feedbackTitle,
        grade: res.grade,
        hasNextTopic:
          teachScope === "selected_topics" &&
          selectedTeachTopics.length === 1 &&
          topics.some((t) => t.topicNumber > selectedTeachTopics[0]),
      });

      if (!isMuted) {
        stopSpeech();
        speechCtrlRef.current = speakTutorLine({
          text: res.grade.spokenFeedback,
          rate: rateRef.current,
          muted: false,
          voice: voiceId,
          onLoadingStart: () => setVoiceStatus("preparing"),
          onStart: () => setVoiceStatus("speaking"),
          onWordBoundary: () => setSpeakBeatCount((c) => c + 1),
          onEnd: () => setVoiceStatus("idle"),
        });
      }
    } catch (err) {
      const msg =
        err instanceof ExcalidrawApiError
          ? err.message
          : "3almny couldn't score your explanation right now. Please try again!";
      setDockNotice(msg);
      setAlmyMood("hint");
    } finally {
      setIsGrading(false);
    }
  }, [
    activeMode,
    activeTopic,
    explanationDraft,
    isDemoMode,
    isMuted,
    lectureId,
    runPenAnimation,
    selectedTeachTopics,
    stopSpeech,
    teachOutlineElements,
    teachScope,
    topics,
    voiceId,
  ]);

  // Reset Board for current mode (guarded by AlmyConfirmModal)
  const handleConfirmResetBoard = useCallback(() => {
    setResetConfirmOpen(false);
    const handle = canvasHandleRef.current;
    if (!handle) return;

    setIsPlaying(false);
    stopPenAnimation(false);
    clearQaAutoReturnTimer();
    stopSpeech();
    setPopup({ kind: "none" });
    setGuidedSketchCheck(null);
    setGuidedBoardAnswerDraft("");
    setGuidedBoardError(null);
    setExplanationDraft("");
    setDockNotice(null);

    if (isWalkthroughMode && compiled) {
      const targetModeKey: ExcalidrawModeKey =
        activeMode === "GUIDED_CHECK" ? "GUIDED_CHECK" : "LIVE_TUTOR";
      setExtraBoardElsByMode((prev) => ({
        ...prev,
        [targetModeKey]: [],
      }));
      const aiEls = collectRevealedAiElements(
        compiled,
        elementMap,
        topicIndex,
        stepIndex,
        []
      );
      handle.replaceSceneElements(aiEls);
      const snap = handle.getSceneSnapshot();
      setSessions((prev) => ({
        ...prev,
        [targetModeKey]: {
          ...prev[targetModeKey],
          elements: snap.elements,
          qaBoxes: [],
        },
      }));
      void persistSessionNow(targetModeKey, { snapshot: snap, qaBoxes: [] });
    } else {
      // Keep the helpful left speaking outline & organized sketch pads; wipe student sketches, feedback & active draft
      setExtraBoardElsByMode((prev) => ({
        ...prev,
        TEACH_BACK: [],
      }));
      handle.replaceSceneElements(teachOutlineElements, {
        viewBackgroundColor: EXCALIDRAW_PALETTE.warmPaper,
        gridSize: 20,
        theme: "light",
      });
      const snap = handle.getSceneSnapshot();
      setSessions((prev) => ({
        ...prev,
        TEACH_BACK: {
          ...prev.TEACH_BACK,
          elements: snap.elements,
        },
      }));
      void persistSessionNow("TEACH_BACK", { snapshot: snap });
    }
  }, [
    activeMode,
    clearQaAutoReturnTimer,
    compiled,
    stopPenAnimation,
    elementMap,
    isWalkthroughMode,
    persistSessionNow,
    setExplanationDraft,
    stepIndex,
    stopSpeech,
    teachOutlineElements,
    topicIndex,
  ]);

  // ---------------- Non-Ready / Loading / Error / Mode Chooser States ----------------

  if (isPreparing || !lectureReady) {
    return (
      <section className="mt-5">
        <AlmyPixelDeskLoader
          title="Preparing your lecture slides first..."
          sentence="Once your slides finish preparing, 3almny can sketch them on the whiteboard!"
        />
      </section>
    );
  }

  if (sessionPhase === "checking" || sessionPhase === "generating") {
    const chosenMeta = MODE_TABS.find((m) => m.id === chosenStartMode);
    return (
      <section
        data-testid="excalidraw-building-stage"
        className="mt-5 space-y-4"
      >
        <AlmyPixelDeskLoader
          title={
            sessionPhase === "checking"
              ? "Opening your whiteboard studio..."
              : regenerating
                ? "Rebuilding your Excalidraw whiteboard from scratch..."
                : `Building ${chosenMeta?.label ?? "your Excalidraw Tutor"}...`
          }
          messages={
            sessionPhase === "checking"
              ? ["Checking for your saved whiteboard notes..."]
              : GENERATING_MESSAGES
          }
        />
        {sessionPhase === "generating" ? (
          <div className="panel-calm flex flex-wrap items-center justify-between gap-3 px-4 py-3">
            <p className="font-mono text-xs text-[#57534E]">
              3almny builds your 3-column whiteboard in the background and will
              open{" "}
              <strong className="text-[#18181B]">
                {chosenMeta?.label ?? "your chosen mode"}
              </strong>{" "}
              automatically — feel free to read Slides while waiting.
            </p>
            <button
              type="button"
              onClick={onSwitchToSlides}
              className="btn-tactile rounded-lg bg-[#FAF6EE] px-3 py-1.5 font-mono text-xs font-bold text-[#18181B]"
            >
              Read Slides Meanwhile
            </button>
          </div>
        ) : null}
      </section>
    );
  }

  if (sessionPhase === "error") {
    return (
      <section className="card-brutal mt-5 rounded-xl p-6 text-center">
        <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-xl border-2 border-[#18181B] bg-[#F4D37B]">
          <AlmyPixelSprite size={40} mood="thinking" />
        </div>
        <h2 className="font-display text-lg font-bold text-[#18181B]">
          Whiteboard hit a quick snag
        </h2>
        <p className="mx-auto mt-1 max-w-md text-xs text-[#57534E]">
          {sessionError ??
            "3almny couldn't build this whiteboard lesson right now. Let's try again!"}
        </p>
        <div className="mt-4 flex items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={onSwitchToSlides}
            className="btn-tactile rounded-lg bg-[#FAF6EE] px-4 py-2 font-mono text-xs font-bold text-[#18181B]"
          >
            Back to Slides
          </button>
          <button
            type="button"
            onClick={onRequestBuild}
            className="btn-tactile rounded-lg bg-[#E86F51] px-4 py-2 font-mono text-xs font-bold text-[#FFFDF8]"
          >
            Try Again
          </button>
        </div>
      </section>
    );
  }

  // STEP 1: Choose Mode FIRST, then Confirm! (Applies to both not_generated & ready/demo lectures)
  if (!modeConfirmed || sessionPhase === "not_generated" || !sessionData || !compiled || !plan) {
    const selectedCardMeta =
      MODE_TABS.find((m) => m.id === chosenStartMode) ?? MODE_TABS[0];
    const isAlreadyBuilt =
      sessionPhase === "ready" && Boolean(sessionData && compiled && plan);

    return (
      <section
        data-testid="excalidraw-mode-chooser"
        className="card-brutal mt-5 overflow-hidden rounded-2xl bg-[#FFFDF8]"
      >
        {/* Top Banner */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b-2 border-[#18181B] bg-[#FAF6EE] px-5 py-4 sm:px-6">
          <div className="flex items-center gap-3.5">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border-2 border-[#18181B] bg-[#F4D37B] shadow-[3px_3px_0px_#18181B]">
              <AlmyPixelSprite size={42} mood="studying" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full border border-[#18181B] bg-[#DDD6FE] px-2.5 py-0.5 font-mono text-[10px] font-bold text-[#18181B]">
                  EXCALIDRAW TUTOR · CHOOSE YOUR MODE
                </span>
                {isAlreadyBuilt ? (
                  <span className="inline-flex items-center gap-1 rounded-full border border-[#18181B] bg-[#B8E0A8] px-2 py-0.5 font-mono text-[10px] font-bold text-[#18181B]">
                    <CheckCircle2 className="h-3 w-3" />
                    Board Ready ({topics.length} Topics)
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full border border-[#18181B] bg-[#F4D37B] px-2 py-0.5 font-mono text-[10px] font-bold text-[#18181B]">
                    Builds &amp; Saves Permanently
                  </span>
                )}
              </div>
              <h2 className="font-display mt-1 text-lg font-bold text-[#18181B] sm:text-xl">
                Pick how 3almny should teach{" "}
                <span className="text-[#E86F51]">{lectureTitle}</span>
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onSwitchToSlides}
            className="btn-tactile rounded-lg bg-[#FFFDF8] px-3 py-1.5 font-mono text-xs font-bold text-[#18181B]"
          >
            Back to Slides
          </button>
        </div>

        {/* 3 Mode Cards */}
        <div className="grid gap-4 p-5 sm:p-6 md:grid-cols-3">
          {MODE_TABS.map((mode) => {
            const Icon = mode.icon;
            const isSelected = chosenStartMode === mode.id;
            return (
              <button
                key={mode.id}
                type="button"
                data-testid={`excalidraw-choose-${mode.id}`}
                aria-pressed={isSelected}
                onClick={() => setChosenStartMode(mode.id)}
                className={`group relative flex cursor-pointer flex-col rounded-xl border-2 border-[#18181B] p-4 text-left transition-all ${
                  isSelected
                    ? "-translate-y-0.5 bg-[#FFFDF8] shadow-[5px_5px_0px_#18181B] ring-2 ring-[#E86F51] ring-offset-2 ring-offset-[#FFFDF8]"
                    : "bg-[#FAF6EE]/80 shadow-[2px_2px_0px_#18181B] hover:-translate-y-0.5 hover:bg-[#FFFDF8] hover:shadow-[4px_4px_0px_#18181B]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="inline-flex h-10 w-10 items-center justify-center rounded-lg border-2 border-[#18181B] shadow-[2px_2px_0px_#18181B]"
                    style={{ backgroundColor: mode.badgeColor }}
                  >
                    <Icon className="h-5 w-5 text-[#18181B]" />
                  </span>
                  {isSelected ? (
                    <span className="inline-flex items-center gap-1 rounded-full border-[1.5px] border-[#18181B] bg-[#18181B] px-2.5 py-0.5 font-mono text-[10px] font-bold text-[#FAF6EE]">
                      <Check className="h-3 w-3 text-[#B8E0A8]" />
                      SELECTED
                    </span>
                  ) : (
                    <span className="rounded-full border border-[#D8CFC0] bg-[#FFFDF8] px-2 py-0.5 font-mono text-[9.5px] font-bold text-[#57534E]">
                      {mode.tagline}
                    </span>
                  )}
                </div>

                <h3 className="font-display mt-3 text-base font-bold text-[#18181B]">
                  {mode.label}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[#57534E]">
                  {mode.description}
                </p>

                <ul className="mt-3.5 space-y-1.5 border-t border-[#E8E0D0] pt-3">
                  {mode.bullets.map((b) => (
                    <li
                      key={b}
                      className="flex items-start gap-1.5 font-mono text-[11px] font-medium text-[#18181B]"
                    >
                      <span
                        className="mt-1 h-2 w-2 shrink-0 rounded-[2px] border border-[#18181B]"
                        style={{ backgroundColor: mode.badgeColor }}
                      />
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
              </button>
            );
          })}
        </div>

        {/* Confirm Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t-2 border-[#18181B] bg-[#FAF6EE] px-5 py-4 sm:px-6">
          <div className="min-w-0 flex-1">
            <p className="font-mono text-xs font-bold text-[#18181B]">
              Selected:{" "}
              <span
                className="rounded px-1.5 py-0.5"
                style={{ backgroundColor: selectedCardMeta.badgeColor }}
              >
                {selectedCardMeta.label}
              </span>
            </p>
            <p className="mt-0.5 font-mono text-[11px] text-[#57534E]">
              {isAlreadyBuilt
                ? "Your whiteboard roadmap is already saved — launches instantly, and you can switch modes anytime inside."
                : "Confirming will build your 3-column whiteboard once (~30–60s) and save it permanently so future opens are instant."}
            </p>
          </div>

          <button
            type="button"
            data-testid="excalidraw-confirm-mode-cta"
            onClick={handleConfirmStartMode}
            className="btn-tactile rounded-xl bg-[#E86F51] px-5 py-2.5 font-mono text-xs font-bold text-[#FFFDF8] sm:text-sm"
          >
            <Sparkles className="h-4 w-4" />
            <span>
              {isAlreadyBuilt
                ? `Confirm & Start ${selectedCardMeta.shortLabel}`
                : `Confirm & Build ${selectedCardMeta.shortLabel}`}
            </span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </section>
    );
  }

  if (!plan.hasStudyContent || topics.length === 0) {
    return (
      <section className="panel-calm mt-5 p-8 text-center">
        <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-xl border-2 border-[#18181B] bg-[#F4D37B]">
          <AlmyPixelSprite size={38} mood="coffee" />
        </div>
        <h2 className="font-display text-lg font-bold text-[#18181B]">
          No diagram topics found in this deck
        </h2>
        <p className="mx-auto mt-1 max-w-md text-xs text-[#57534E]">
          Looks like these slides were mostly intro or course-schedule pages.
          Check your Slides tab or upload a content lecture deck!
        </p>
        <button
          type="button"
          onClick={onSwitchToSlides}
          className="btn-tactile mt-4 rounded-lg bg-[#F4D37B] px-4 py-2 font-mono text-xs font-bold text-[#18181B]"
        >
          Return to Slides
        </button>
      </section>
    );
  }

  // ---------------- Ready Interactive Whiteboard Studio ----------------

  const examScore =
    sessions.TEACH_BACK.examReadinessScore ??
    sessions.GUIDED_CHECK.examReadinessScore;
  const activeBeatIndex = beatProgress ? beatProgress.current - 1 : 0;
  const activeCompiledBeat =
    activeBeatIndex >= 0 ? activeStep?.compiledBeats?.[activeBeatIndex] : undefined;
  // The CC bar receives the FULL spoken beat and splits it into short cues itself.
  // Never replace it with a summary, otherwise spoken facts disappear from captions.
  const activeCaptionText =
    customCaption ||
    activeCompiledBeat?.say ||
    activeStep?.spokenLine ||
    activeTopic?.keyTakeaway ||
    "";

  const studioShellClass = isExpanded
    ? "fixed inset-3 z-50 flex flex-col overflow-hidden rounded-xl border-2 border-[#18181B] bg-[#FFFDF8] shadow-[6px_6px_0px_#18181B]"
    : "card-brutal mt-5 flex flex-col overflow-hidden rounded-xl bg-[#FFFDF8]";

  const selectedTeachTopicCount =
    teachScope === "whole_lecture"
      ? topics.length
      : selectedTeachTopics.length;

  return (
    <section data-testid="excalidraw-studio" className={studioShellClass}>
      {/* Stale-plan nudge: this board was built with older tutor rules. */}
      {sessionData?.meta?.stale && sessionPhase === "ready" ? (
        <div
          data-testid="excalidraw-stale-banner"
          className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#18181B] bg-[#FCF4D6] px-3 py-2 sm:px-4"
        >
          <p className="font-mono text-[11px] font-bold text-[#18181B]">
            <Sparkles className="mr-1 inline h-3.5 w-3.5 text-[#E86F51]" />
            Beat-Locked Mentor Studio ready — rebuild this board for synced
            speech+drawing, richer multi-component diagrams, and complete slide
            coverage.
          </p>
          <button
            type="button"
            onClick={onRequestRebuild}
            disabled={regenerating}
            className="btn-tactile rounded-lg bg-[#E86F51] px-3 py-1.5 font-mono text-xs font-bold text-[#FFFDF8] disabled:opacity-60"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${regenerating ? "animate-spin" : ""}`}
            />
            <span>{regenerating ? "Rebuilding..." : "Rebuild board"}</span>
          </button>
        </div>
      ) : null}
      {/* Top Workspace Control Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b-2 border-[#18181B] bg-[#FAF6EE] px-3 py-2.5 sm:px-4">
        {/* Left: 3-Mode Segmented Switcher */}
        <div
          role="tablist"
          aria-label="Excalidraw Tutor Modes"
          className="flex flex-wrap items-center gap-1.5 rounded-lg border-[1.5px] border-[#18181B] bg-[#FFFDF8] p-1"
        >
          {MODE_TABS.map((mode) => {
            const Icon = mode.icon;
            const selected = activeMode === mode.id;
            return (
              <button
                key={mode.id}
                type="button"
                role="tab"
                aria-selected={selected}
                data-testid={`excalidraw-mode-${mode.id}`}
                onClick={() => handleModeSwitch(mode.id)}
                className={`relative inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1.5 font-mono text-[11px] font-bold transition-colors ${
                  selected
                    ? "text-[#18181B]"
                    : "text-[#57534E] hover:text-[#18181B]"
                }`}
              >
                {selected ? (
                  <motion.span
                    layoutId="excalidrawActiveModePill"
                    transition={{
                      type: "spring",
                      stiffness: 500,
                      damping: 32,
                    }}
                    className="absolute inset-0 rounded-md border-[1.5px] border-[#18181B] shadow-[2px_2px_0px_#18181B]"
                    style={{ backgroundColor: mode.badgeColor }}
                  />
                ) : null}
                <Icon className="relative z-10 h-3.5 w-3.5" />
                <span className="relative z-10 hidden sm:inline">
                  {mode.label}
                </span>
                <span className="relative z-10 sm:hidden">
                  {mode.shortLabel}
                </span>
              </button>
            );
          })}
        </div>

        {/* Center/Right: Topic Jump, Bird's-Eye Map, Export, Reset, Expand */}
        <div className="flex flex-wrap items-center gap-1.5">
          {/* Topic Jump Dropdown */}
          <div className="relative">
            <button
              type="button"
              data-testid="excalidraw-topic-jump"
              onClick={() => setTopicMenuOpen((o) => !o)}
              aria-expanded={topicMenuOpen}
              className="btn-tactile rounded-lg bg-[#FFFDF8] px-2.5 py-1.5 font-mono text-[11px] font-bold text-[#18181B]"
            >
              <span className="rounded bg-[#F4D37B] px-1.5 py-0.5 text-[10px]">
                {String(activeTopic?.topicNumber ?? 1).padStart(2, "0")}
              </span>
              <span className="max-w-[145px] truncate">
                {activeTopic?.title ?? "Topics"}
              </span>
              <ChevronDown className="h-3.5 w-3.5" />
            </button>

            <AnimatePresence>
              {topicMenuOpen ? (
                <motion.div
                  initial={
                    prefersReduced ? { opacity: 0 } : { opacity: 0, y: 6 }
                  }
                  animate={{ opacity: 1, y: 0 }}
                  exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 4 }}
                  transition={{ duration: 0.14 }}
                  className="absolute right-0 z-40 mt-1.5 w-72 rounded-xl border-2 border-[#18181B] bg-[#FFFDF8] p-1.5 shadow-[4px_4px_0px_#18181B]"
                >
                  <div className="mb-1 flex items-center justify-between border-b border-[#E8E0D0] px-2 py-1">
                    <span className="font-mono text-[10px] font-bold text-[#57534E]">
                      TOPICS ({topics.length})
                    </span>
                    {examScore !== null ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-[#18181B] bg-[#E09A52] px-2 py-0.5 font-mono text-[9.5px] font-bold text-[#18181B]">
                        <Award className="h-2.5 w-2.5" />
                        {examScore}%
                      </span>
                    ) : null}
                  </div>
                  <div className="max-h-64 space-y-1 overflow-y-auto">
                    {topics.map((t, idx) => {
                      const isCurrent = idx === topicIndex;
                      const isCompleted = idx < topicIndex;
                      return (
                        <button
                          key={t.topicNumber}
                          type="button"
                          onClick={() => handleJumpTopic(idx)}
                          className={`flex w-full cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-left transition-colors ${
                            isCurrent
                              ? "border-[1.5px] border-[#18181B] bg-[#F4D37B]/60 font-bold text-[#18181B]"
                              : "text-[#18181B] hover:bg-[#FAF6EE]"
                          }`}
                        >
                          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-[#18181B] bg-[#FFFDF8] font-mono text-[10px] font-bold">
                            {String(t.topicNumber).padStart(2, "0")}
                          </span>
                          <span className="min-w-0 flex-1 truncate text-xs">
                            {t.title}
                          </span>
                          {isCompleted ? (
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#15803D]" />
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                </motion.div>
              ) : null}
            </AnimatePresence>
          </div>

          {/* Bird's-Eye Map Toggle (only in Walkthrough modes) */}
          {isWalkthroughMode ? (
            <button
              type="button"
              data-testid="excalidraw-overview-toggle"
              onClick={handleToggleOverview}
              title="Zoom out to the full 3-column lecture roadmap"
              className={`btn-tactile rounded-lg px-2.5 py-1.5 font-mono text-[11px] font-bold ${
                isOverview
                  ? "bg-[#E86F51] text-[#FFFDF8]"
                  : "bg-[#FFFDF8] text-[#18181B]"
              }`}
            >
              <MapIcon className="h-3.5 w-3.5" />
              <span className="hidden md:inline">
                {isOverview ? "Focus Topic" : "Bird's-Eye Map"}
              </span>
            </button>
          ) : null}

          {/* Export .excalidraw */}
          <button
            type="button"
            data-testid="excalidraw-export-btn"
            onClick={() =>
              canvasHandleRef.current?.exportExcalidrawFile(
                `${lectureTitle}-${activeMode.toLowerCase()}`
              )
            }
            title="Download editable .excalidraw whiteboard file"
            className="btn-tactile rounded-lg bg-[#FFFDF8] px-2.5 py-1.5 font-mono text-[11px] font-bold text-[#18181B]"
          >
            <Download className="h-3.5 w-3.5" />
            <span className="hidden xl:inline">Export</span>
          </button>

          {/* Reset Board (Guarded by AlmyConfirmModal) */}
          <button
            type="button"
            data-testid="excalidraw-reset-btn"
            onClick={() => setResetConfirmOpen(true)}
            title="Reset your strokes on this board"
            className="btn-tactile rounded-lg bg-[#FFFDF8] px-2.5 py-1.5 font-mono text-[11px] font-bold text-[#18181B]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span className="hidden xl:inline">Reset</span>
          </button>

          {/* Rebuild Plan (Real Lectures Only) */}
          {!isDemoMode ? (
            <button
              type="button"
              data-testid="excalidraw-rebuild-btn"
              disabled={regenerating}
              onClick={onRequestRebuild}
              title="Rebuild this whiteboard lesson from your slides"
              className="btn-tactile rounded-lg bg-[#FFFDF8] px-2.5 py-1.5 font-mono text-[11px] font-bold text-[#18181B]"
            >
              {regenerating ? (
                <AlmyInlineLoader
                  sentence="Rebuilding..."
                  size="xs"
                  showDots={false}
                />
              ) : (
                <>
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span className="hidden 2xl:inline">Rebuild</span>
                </>
              )}
            </button>
          ) : null}

          {/* Expand Stage Toggle */}
          <button
            type="button"
            data-testid="excalidraw-expand-toggle"
            onClick={() => setIsExpanded((e) => !e)}
            aria-label={isExpanded ? "Exit expanded stage" : "Expand stage"}
            title={isExpanded ? "Exit fullscreen stage" : "Expand whiteboard"}
            className="btn-tactile rounded-lg bg-[#F4D37B] px-2.5 py-1.5 font-mono text-[11px] font-bold text-[#18181B]"
          >
            {isExpanded ? (
              <Shrink className="h-3.5 w-3.5" />
            ) : (
              <Expand className="h-3.5 w-3.5" />
            )}
          </button>

          {/* Subtle Auto-Save / Demo Status */}
          {isDemoMode ? (
            <span className="hidden rounded-full border border-[#18181B] bg-[#DDD6FE]/60 px-2 py-0.5 font-mono text-[10px] font-bold text-[#18181B] lg:inline-block">
              DEMO
            </span>
          ) : saveState === "saving" ? (
            <span className="hidden font-mono text-[10px] font-bold text-[#57534E] lg:inline-flex">
              <AlmyInlineLoader sentence="Saving" size="xs" showDots={false} />
            </span>
          ) : saveState === "saved" ? (
            <span className="hidden font-mono text-[10px] font-bold text-[#15803D] lg:inline-block">
              Saved
            </span>
          ) : null}
        </div>
      </div>

      {/* Mode 2.2 Guided Check Subtle Info Strip */}
      {activeMode === "GUIDED_CHECK" && activeTopic ? (
        <div
          data-testid="excalidraw-guided-strip"
          className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#18181B] bg-[#B8E0A8]/35 px-3 py-1.5 sm:px-4"
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-[4px] border border-[#18181B] bg-[#B8E0A8] px-2 py-0.5 font-mono text-[10px] font-bold text-[#18181B]">
              GUIDED CHECK ACTIVE
            </span>
            <p className="font-mono text-[11px] font-medium text-[#18181B]">
              After each topic, 3almny pops up a Quick MCQ + Written Question to
              verify your understanding.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {sessions.GUIDED_CHECK.examReadinessScore !== null ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-[#18181B] bg-[#E09A52] px-2 py-0.5 font-mono text-[10px] font-bold text-[#18181B]">
                <Award className="h-3 w-3" />
                Best: {sessions.GUIDED_CHECK.examReadinessScore}/100
              </span>
            ) : null}
            <button
              type="button"
              data-testid="excalidraw-check-topic-now"
              onClick={() =>
                openGuidedCheckPopup(activeTopic, topicIndex < topics.length - 1)
              }
              className="btn-tactile rounded-md bg-[#FFFDF8] px-2.5 py-1 font-mono text-[10.5px] font-bold text-[#18181B]"
            >
              <HelpCircle className="h-3 w-3 text-[#15803D]" />
              <span>Check Topic Now</span>
            </button>
          </div>
        </div>
      ) : null}

      {/* Mode 2.3 Teach It Back Scope Picker + Open Mic Dock */}
      {activeMode === "TEACH_BACK" && activeTopic ? (
        <div
          data-testid="excalidraw-practice-dock"
          className="border-b-2 border-[#18181B] bg-[#FFFDF8] px-3 py-3 sm:px-4"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            {/* Left: Scope Picker (Whole Lecture vs Specific Part(s)) */}
            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-[4px] border border-[#18181B] bg-[#DDD6FE] px-2 py-0.5 font-mono text-[10px] font-bold text-[#18181B]">
                  TEACH IT BACK · SPEAKING OUTLINE + SKETCH ZONE
                </span>
                {sessions.TEACH_BACK.examReadinessScore !== null ? (
                  <span className="inline-flex items-center gap-1 rounded-full border border-[#18181B] bg-[#E09A52] px-2 py-0.5 font-mono text-[10px] font-bold text-[#18181B]">
                    <Award className="h-3 w-3" />
                    Best: {sessions.TEACH_BACK.examReadinessScore}/100
                  </span>
                ) : null}
              </div>

              {/* Scope Toggle Pills */}
              <div
                data-testid="excalidraw-teach-scope"
                className="flex flex-wrap items-center gap-2"
              >
                <span className="inline-flex items-center gap-1 font-mono text-[10.5px] font-bold text-[#57534E]">
                  <Layers className="h-3 w-3" />
                  Explain:
                </span>
                <button
                  type="button"
                  data-testid="excalidraw-scope-whole"
                  aria-pressed={teachScope === "whole_lecture"}
                  onClick={() => setTeachScope("whole_lecture")}
                  className={`cursor-pointer rounded-full border-[1.5px] border-[#18181B] px-3 py-1 font-mono text-[11px] font-bold transition-all ${
                    teachScope === "whole_lecture"
                      ? "bg-[#18181B] text-[#FAF6EE] shadow-[2px_2px_0px_#E86F51]"
                      : "bg-[#FAF6EE] text-[#18181B] hover:bg-[#F4D37B]/40"
                  }`}
                >
                  Whole Lecture (All {topics.length} Topics)
                </button>
                <button
                  type="button"
                  data-testid="excalidraw-scope-selected"
                  aria-pressed={teachScope === "selected_topics"}
                  onClick={() => setTeachScope("selected_topics")}
                  className={`cursor-pointer rounded-full border-[1.5px] border-[#18181B] px-3 py-1 font-mono text-[11px] font-bold transition-all ${
                    teachScope === "selected_topics"
                      ? "bg-[#18181B] text-[#FAF6EE] shadow-[2px_2px_0px_#DDD6FE]"
                      : "bg-[#FAF6EE] text-[#18181B] hover:bg-[#DDD6FE]/40"
                  }`}
                >
                  Specific Part(s) ({selectedTeachTopics.length} selected)
                </button>
              </div>

              {/* Multi-Select Topic Chips when "Specific Part(s)" is chosen */}
              {teachScope === "selected_topics" ? (
                <div
                  data-testid="excalidraw-teach-topic-chips"
                  className="flex flex-wrap gap-1.5 pt-0.5"
                >
                  {topics.map((t) => {
                    const isPicked = selectedTeachTopics.includes(t.topicNumber);
                    return (
                      <button
                        key={t.topicNumber}
                        type="button"
                        data-testid={`excalidraw-topic-chip-${t.topicNumber}`}
                        aria-pressed={isPicked}
                        onClick={() => handleToggleTeachTopicChip(t.topicNumber)}
                        className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border-[1.5px] border-[#18181B] px-2.5 py-1 font-mono text-[10.5px] font-bold transition-all ${
                          isPicked
                            ? "bg-[#DDD6FE] text-[#18181B] shadow-[2px_2px_0px_#18181B]"
                            : "bg-[#FFFDF8] text-[#57534E] hover:bg-[#FAF6EE]"
                        }`}
                      >
                        <span className="rounded bg-[#FFFDF8] px-1 text-[9.5px] text-[#18181B]">
                          {String(t.topicNumber).padStart(2, "0")}
                        </span>
                        <span className="max-w-[180px] truncate">{t.title}</span>
                        {isPicked ? <Check className="h-3 w-3" /> : null}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs font-medium text-[#57534E]">
                  Follow the pinned outline on the left, sketch freely on the
                  right, and speak or type to teach all {selectedTeachTopicCount}{" "}
                  topics of{" "}
                  <strong className="text-[#18181B]">{lectureTitle}</strong>!
                </p>
              )}
            </div>

            {/* Right: Open Mic & Teach + Type + Grade Controls */}
            <div className="flex flex-wrap items-center gap-2">
              {sttSupported ? (
                <button
                  type="button"
                  data-testid="excalidraw-hold-speak"
                  onClick={handleToggleDockMic}
                  className={`btn-tactile rounded-lg px-3.5 py-2 font-mono text-xs font-bold ${
                    isListeningDock
                      ? "bg-[#22C55E] text-[#18181B]"
                      : "bg-[#F4D37B] text-[#18181B]"
                  }`}
                >
                  {isListeningDock ? (
                    <>
                      <MicOff className="h-3.5 w-3.5" />
                      <span>Stop Teaching Mic</span>
                    </>
                  ) : (
                    <>
                      <Mic className="h-3.5 w-3.5" />
                      <span>Open Mic &amp; Teach</span>
                    </>
                  )}
                </button>
              ) : null}

              <button
                type="button"
                data-testid="excalidraw-toggle-type-note"
                onClick={() => setShowTypeBox((s) => !s)}
                className={`btn-tactile rounded-lg px-3 py-2 font-mono text-xs font-bold ${
                  showTypeBox
                    ? "bg-[#18181B] text-[#FAF6EE]"
                    : "bg-[#FAF6EE] text-[#18181B]"
                }`}
              >
                <Type className="h-3.5 w-3.5" />
                <span>{showTypeBox ? "Hide Transcript" : "Type / Transcript"}</span>
              </button>

              <button
                type="button"
                data-testid="excalidraw-grade-cta"
                disabled={isGrading}
                onClick={() => void handleGradeTeachBack()}
                className="btn-tactile rounded-lg bg-[#E86F51] px-4 py-2 font-mono text-xs font-bold text-[#FFFDF8]"
              >
                {isGrading ? (
                  <AlmyInlineLoader
                    sentence="3almny is grading..."
                    size="xs"
                    showDots={false}
                  />
                ) : (
                  <>
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>Grade My Explanation</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Live Green Mic Sound Activity Meter when mic is open */}
          <AnimatePresence>
            {isListeningDock ? (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                className="mt-2.5 overflow-hidden"
              >
                <LiveMicIndicator active={isListeningDock} />
              </motion.div>
            ) : null}
          </AnimatePresence>

          {/* Clean Live Speech Stream / Independent Per-Scope Transcript Ribbon (Zero Canvas Sticky Clutter!) */}
          <AnimatePresence>
            {isListeningDock || showTypeBox || explanationDraft.length > 0 ? (
              <motion.div
                data-testid="teach-transcript-ribbon"
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                className="mt-2.5 overflow-hidden"
              >
                <div className="rounded-lg border-[1.5px] border-[#18181B] bg-[#FAF6EE] p-2.5">
                  <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-[4px] border border-[#18181B] bg-[#DDD6FE] px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-[#18181B]">
                        {teachScope === "whole_lecture"
                          ? "DRAFT · WHOLE LECTURE"
                          : `DRAFT · TOPIC${selectedTeachTopics.length > 1 ? "S" : ""} ${selectedTeachTopics
                              .map((n) => String(n).padStart(2, "0"))
                              .join(", ")}`}
                      </span>
                      <span
                        data-testid="teach-transcript-word-count"
                        className="font-mono text-[10px] font-bold text-[#57534E]"
                      >
                        {
                          explanationDraft
                            .trim()
                            .split(/\s+/)
                            .filter(Boolean).length
                        }{" "}
                        words captured
                      </span>
                      {isListeningDock ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-[#18181B] bg-[#22C55E] px-1.5 py-0.5 font-mono text-[9px] font-bold text-[#18181B]">
                          LIVE MIC
                        </span>
                      ) : null}
                    </div>
                    {explanationDraft.length > 0 ? (
                      <button
                        type="button"
                        data-testid="teach-clear-draft"
                        onClick={() => setExplanationDraft("")}
                        className="inline-flex cursor-pointer items-center gap-1 rounded border border-[#18181B] bg-[#FFFDF8] px-2 py-0.5 font-mono text-[9.5px] font-bold text-[#18181B] hover:bg-[#E86F51]/20"
                      >
                        <Trash2 className="h-2.5 w-2.5" />
                        Clear Draft
                      </button>
                    ) : null}
                  </div>
                  <textarea
                    data-testid="excalidraw-explanation-input"
                    value={explanationDraft}
                    onChange={(e) => {
                      setExplanationDraft(e.target.value);
                      if (dockNotice) setDockNotice(null);
                    }}
                    rows={2}
                    maxLength={3500}
                    placeholder="Speak with your mic or type your explanation here — your whiteboard stays clean for your own diagrams!"
                    className="input-tactile resize-none bg-[#FFFDF8] text-xs"
                  />
                </div>
              </motion.div>
            ) : null}
          </AnimatePresence>

          {/* Live Mentor Checklist Coverage pills (auto-checks key points as student speaks/types!) */}
          {teachCriteriaCoverage.length > 0 ? (
            <div
              data-testid="teach-live-checklist"
              className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-[#E8E0D0] pt-2"
            >
              <span className="font-mono text-[10px] font-bold text-[#57534E]">
                MENTOR CHECKLIST (
                {teachCriteriaCoverage.filter((c) => c.covered).length}/
                {teachCriteriaCoverage.length}):
              </span>
              {teachCriteriaCoverage.map((item, idx) => (
                <span
                  key={`cov_${idx}`}
                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold transition-colors ${
                    item.covered
                      ? "border-[#18181B] bg-[#B8E0A8] text-[#18181B]"
                      : "border-[#D8CFC0] bg-[#FAF6EE] text-[#57534E]"
                  }`}
                >
                  {item.covered ? (
                    <CheckCircle2 className="h-3 w-3 shrink-0 text-[#15803D]" />
                  ) : (
                    <span className="inline-block h-1.5 w-1.5 rounded-full bg-[#D8CFC0]" />
                  )}
                  <span className="max-w-[200px] truncate">{item.label}</span>
                </span>
              ))}
            </div>
          ) : null}

          {dockNotice ? (
            <p
              role="alert"
              className="mt-2 rounded-md border border-[#18181B] bg-[#F4D37B]/45 px-3 py-1.5 font-mono text-[11px] font-bold text-[#18181B]"
            >
              {dockNotice}
            </p>
          ) : null}
        </div>
      ) : null}

      {/* Main Interactive Whiteboard Stage */}
      <div
        className={`relative w-full overflow-hidden bg-[#FAF6EE] ${
          isExpanded ? "flex-1" : "h-[600px] sm:h-[660px]"
        }`}
      >
        <ExcalidrawCanvas
          handleRef={canvasHandleRef}
          initialAppState={{
            viewBackgroundColor: EXCALIDRAW_PALETTE.warmPaper,
            gridSize: 20,
            theme: "light",
          }}
          onApiReady={() => setCanvasReady(true)}
          onViewportChange={refreshStageAnchor}
          onSceneChange={(snapshot) =>
            scheduleAutosave(activeMode, snapshot, topicIndex, stepIndex)
          }
        />

        {/* Live Animated 3almny Pen / Highlighter Cursor writing directly on the whiteboard */}
        <AlmyPenCursor cursor={penCursor} />

        {/* Compact Top-Right "Finish Sketch" pill while the pen is actively drawing */}
        <AnimatePresence>
          {penCursor ? (
            <motion.button
              key="skip-pen-btn"
              type="button"
              data-testid="excalidraw-finish-sketch-btn"
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              onClick={() => stopPenAnimation(true)}
              className="btn-tactile pointer-events-auto absolute top-3 right-3 z-25 rounded-full bg-[#FFFDF8] px-3 py-1.5 font-mono text-[11px] font-bold text-[#18181B]"
            >
              <FastForward className="h-3.5 w-3.5 text-[#E86F51]" />
              <span>Finish Sketch</span>
            </motion.button>
          ) : null}
        </AnimatePresence>

        {/* Non-Blocking Floating On-Board Guided Check Sketch Banner (Mode 2.2) */}
        <AnimatePresence>
          {guidedSketchCheck ? (
            <motion.div
              key="guided-sketch-banner"
              data-testid="guided-sketch-board-banner"
              initial={{ opacity: 0, y: -12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              className="pointer-events-auto absolute top-3 right-3 left-3 z-30 mx-auto max-w-2xl rounded-xl border-2 border-[#18181B] bg-[#FFFDF8]/95 p-3 shadow-[4px_4px_0px_#18181B] backdrop-blur-sm"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 rounded-[4px] border border-[#18181B] bg-[#B8E0A8] px-2 py-0.5 font-mono text-[10px] font-bold text-[#18181B]">
                      <PenLine className="h-3 w-3" />
                      YOUR TURN · SKETCH ON THE GREEN PAD
                    </span>
                    <span className="font-mono text-[10px] font-bold text-[#57534E]">
                      Topic {String(guidedSketchCheck.topicNumber).padStart(2, "0")}
                    </span>
                  </div>
                  <p className="mt-1 font-display text-xs leading-snug font-bold text-[#18181B] sm:text-sm">
                    {guidedSketchCheck.question}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    dictationRef.current?.stop();
                    setGuidedBoardListening(false);
                    setGuidedSketchCheck(null);
                    if (activeTopic) {
                      openGuidedCheckPopup(
                        activeTopic,
                        guidedSketchCheck.hasNextTopic
                      );
                    }
                  }}
                  aria-label="Return to Guided Check popup"
                  className="cursor-pointer rounded p-1 text-[#57534E] hover:bg-[#FAF6EE] hover:text-[#18181B]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-2 flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  data-testid="guided-board-note-input"
                  value={guidedBoardAnswerDraft}
                  onChange={(e) => {
                    setGuidedBoardAnswerDraft(e.target.value);
                    if (guidedBoardError) setGuidedBoardError(null);
                  }}
                  placeholder="Optional: speak or add a 1-sentence note to go with your sketch..."
                  className="input-tactile min-w-[200px] flex-1 bg-[#FAF6EE] py-1.5 text-xs"
                />
                {sttSupported ? (
                  <button
                    type="button"
                    data-testid="guided-board-mic-btn"
                    onClick={handleToggleGuidedBoardMic}
                    className={`btn-tactile rounded-lg px-2.5 py-1.5 font-mono text-[11px] font-bold ${
                      guidedBoardListening
                        ? "bg-[#22C55E] text-[#18181B]"
                        : "bg-[#F4D37B] text-[#18181B]"
                    }`}
                  >
                    {guidedBoardListening ? (
                      <>
                        <MicOff className="h-3.5 w-3.5" />
                        <span>Stop</span>
                      </>
                    ) : (
                      <>
                        <Mic className="h-3.5 w-3.5" />
                        <span>Speak</span>
                      </>
                    )}
                  </button>
                ) : null}
                <button
                  type="button"
                  data-testid="guided-board-submit-btn"
                  disabled={guidedBoardGrading}
                  onClick={() =>
                    void handleSubmitWrittenCheck(
                      guidedBoardAnswerDraft,
                      guidedSketchCheck.question,
                      { fromBoardBanner: true }
                    )
                  }
                  className="btn-tactile rounded-lg bg-[#E86F51] px-3 py-1.5 font-mono text-[11px] font-bold text-[#FFFDF8]"
                >
                  {guidedBoardGrading ? (
                    <AlmyInlineLoader
                      sentence="Grading sketch..."
                      size="xs"
                      showDots={false}
                    />
                  ) : (
                    <>
                      <Send className="h-3.5 w-3.5" />
                      <span>Grade My Sketch</span>
                    </>
                  )}
                </button>
              </div>
              {guidedBoardError ? (
                <p className="mt-1.5 font-mono text-[10.5px] font-semibold text-[#991B1B]">
                  {guidedBoardError}
                </p>
              ) : null}
            </motion.div>
          ) : null}
        </AnimatePresence>

        {/* Docked Bottom-Left Chalk-Ledge Controls + Pure Floating 3almny Pixel Sprite */}
        <AlmyLiveTutorOverlay
          mood={almyMood}
          topicNumber={activeTopic?.topicNumber ?? 1}
          isPlaying={isPlaying}
          voiceStatus={voiceStatus}
          speakBeatCount={speakBeatCount}
          sparkleTrigger={sparkleTrigger}
          rate={rate}
          voiceId={voiceId}
          stageAnchor={isWalkthroughMode ? stageAnchor : null}
          roamOnBoard={isWalkthroughMode && roamOnBoard}
          onRateChange={setRate}
          onVoiceChange={handleVoiceChange}
          onToggleRoam={() => setRoamOnBoard((r) => !r)}
          onOpenAsk={handleOpenPauseAndAsk}
          onReplayStep={handleReplayStep}
        />

        {/* Retro 8-Bit Comic Pop-Up Windows (Guided Check, Pause & Ask, Grade Feedback, Lecture Complete) */}
        <AlmyTutorPopup
          popup={popup}
          voiceStatus={voiceStatus}
          onDismiss={() => {
            clearQaAutoReturnTimer();
            setPopup({ kind: "none" });
            setAlmyMood("idle");
          }}
          onReplayTopic={() => {
            clearQaAutoReturnTimer();
            if (activeTopic) {
              shownPopChecksRef.current.delete(activeTopic.topicNumber);
            }
            setPopup({ kind: "none" });
            setStepIndex(0);
            setIsPlaying(true);
          }}
          onNextTopic={() => {
            clearQaAutoReturnTimer();
            setPopup({ kind: "none" });
            if (isWalkthroughMode) {
              if (topicIndex < topics.length - 1) {
                setTopicIndex((t) => t + 1);
                setStepIndex(0);
                setIsPlaying(true);
              }
            } else if (teachScope === "selected_topics") {
              const currentNum = selectedTeachTopics[0] ?? 1;
              const nextTopic = topics.find((t) => t.topicNumber > currentNum);
              if (nextTopic) {
                // Switch to the next topic cleanly — independent draft starts fresh, drawings stay preserved!
                setSelectedTeachTopics([nextTopic.topicNumber]);
              }
            }
          }}
          onFinishLecture={() => {
            clearQaAutoReturnTimer();
            stopSpeech();
            setIsPlaying(false);
            setAlmyMood("cheering");
            setPopup({
              kind: "lecture_complete",
              lectureTitle,
              topicCount: topics.length,
              completedMode:
                activeMode === "GUIDED_CHECK" ? "GUIDED_CHECK" : "LIVE_TUTOR",
            });
          }}
          onReplayLecture={() => {
            clearQaAutoReturnTimer();
            stopSpeech();
            shownPopChecksRef.current.clear();
            setPopup({ kind: "none" });
            setCustomCaption(null);
            setIsOverview(false);
            setTopicIndex(0);
            setStepIndex(0);
            setIsPlaying(true);
          }}
          onSwitchMode={handleModeSwitch}
          onOpenOverview={() => {
            clearQaAutoReturnTimer();
            setPopup({ kind: "none" });
            if (!isOverview) {
              handleToggleOverview();
            }
          }}
          onStayOnMarginNote={() => {
            qaStayOnNoteRef.current = true;
            clearQaAutoReturnTimer();
          }}
          onOpenAskFromPopCheck={handleOpenPauseAndAsk}
          onStartBoardSketchCheck={
            activeMode === "GUIDED_CHECK"
              ? handleStartGuidedBoardSketch
              : undefined
          }
          onSubmitQuestion={(q) => void handleSubmitQuestion(q)}
          onSubmitWrittenCheck={(ans, q) =>
            void handleSubmitWrittenCheck(ans, q)
          }
          onNextCheck={handleNextGuidedCheck}
          onResumeLesson={() => returnFromQaToActiveStep(true)}
          onRetryGrade={() => {
            setPopup({ kind: "none" });
            setAlmyMood("idle");
          }}
        />
      </div>

      {/* Bottom YouTube-Style CC + Neural Voice + Playback Bar (BOTH Live Tutor & Guided Check!) */}
      {isWalkthroughMode && activeTopic ? (
        <ExcalidrawCaptionBar
          mode={activeMode === "GUIDED_CHECK" ? "GUIDED_CHECK" : "LIVE_TUTOR"}
          captionText={activeCaptionText}
          topicNumber={activeTopic.topicNumber}
          topicTitle={activeTopic.title}
          stepIndex={stepIndex}
          totalStepsInTopic={activeTopic.steps.length}
          isPlaying={isPlaying}
          voiceStatus={voiceStatus}
          speechProgress={speechProgress}
          beatSpeechProgress={customCaption ? speechProgress : beatSpeechProgress}
          penPhaseLabel={penCursor?.phaseLabel}
          beatProgress={beatProgress}
          isMuted={isMuted}
          showCaptions={showCaptions}
          rate={rate}
          voiceId={voiceId}
          canPrev={canPrev}
          canNext={canNext}
          onTogglePlay={() => {
            clearQaAutoReturnTimer();
            setPopup({ kind: "none" });
            if (isPlaying) {
              // Pause = freeze partial board exactly as-is + remember the beat.
              // Resume continues voice AND pen from there — nothing repeats.
              try {
                const snap = canvasHandleRef.current?.getSceneSnapshot();
                if (snap && activeStep) {
                  pausedSnapshotRef.current = {
                    stepKey: `${topicIndex}:${stepIndex}:${activeStep.stepId}`,
                    elements: snap.elements,
                    startBeat: currentBeatRef.current,
                    startBeatFraction: currentBeatFractionRef.current,
                  };
                }
              } catch {
                // Ignore snapshot race — resume falls back to step start.
              }
              freezeBoardRef.current = true;
              // Even if the scene snapshot fails, resume voice/pen from the exact beat+fraction.
              resumeBeatRef.current = Math.max(0, currentBeatRef.current);
              resumeBeatFractionRef.current = currentBeatFractionRef.current;
              stopPenAnimation(false);
              setIsPlaying(false);
            } else {
              // Resume = continue from frozen partial (consumed by renderWalkthroughStep).
              freezeBoardRef.current = false;
              setIsPlaying(true);
            }
          }}
          onPrevStep={handlePrevStep}
          onNextStep={handleNextStep}
          onReplayStep={handleReplayStep}
          onToggleMute={() => setIsMuted((m) => !m)}
          onToggleCaptions={() => setShowCaptions((c) => !c)}
          onRateChange={setRate}
          onVoiceChange={handleVoiceChange}
          onPauseAndAsk={handleOpenPauseAndAsk}
          onOpenGuidedCheck={
            activeMode === "GUIDED_CHECK"
              ? () =>
                  openGuidedCheckPopup(
                    activeTopic,
                    topicIndex < topics.length - 1
                  )
              : undefined
          }
        />
      ) : null}

      {/* Guarded Reset Board Confirmation Modal */}
      <AlmyConfirmModal
        open={resetConfirmOpen}
        badge="RESET BOARD"
        title="Clear your notes on this board?"
        description={
          isWalkthroughMode
            ? "This removes your custom sketches and margin Q&A cards on this whiteboard while keeping the lecture roadmap intact."
            : "This clears your custom drawings and active transcript while keeping the pinned speaking outline on the left."
        }
        reassurance="Your other Excalidraw modes stay completely untouched!"
        confirmLabel="Reset Board"
        cancelLabel="Keep My Work"
        confirmTone="butter"
        mood="thinking"
        onConfirm={handleConfirmResetBoard}
        onCancel={() => setResetConfirmOpen(false)}
      />
    </section>
  );
}
