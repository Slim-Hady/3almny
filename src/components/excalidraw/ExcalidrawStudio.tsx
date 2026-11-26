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
  HelpCircle,
  Layers,
  Map as MapIcon,
  Mic,
  MicOff,
  Presentation,
  RefreshCw,
  RotateCcw,
  Shrink,
  Sparkles,
  Type,
} from "lucide-react";
import {
  ExcalidrawCanvas,
  type ExcalidrawCanvasHandle,
  type ExcalidrawSceneSnapshot,
  type StageAnchorPoint,
} from "@/components/excalidraw/ExcalidrawCanvas";
import { AlmyLiveTutorOverlay } from "@/components/excalidraw/AlmyLiveTutorOverlay";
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
  cancelTutorSpeech,
  getSavedTutorVoice,
  isSttSupported,
  prefetchTutorSpeech,
  saveTutorVoice,
  speakTutorLine,
  startVoiceDictation,
  type DictationHandle,
  type SpeechController,
  type SpeechPlaybackRate,
  type TutorVoiceId,
} from "@/lib/excalidraw/speech";
import {
  createEmptyExcalidrawSessionsMap,
  EXCALIDRAW_PALETTE,
  type AlmyStageMood,
  type CompiledExcalidrawBundle,
  type CompiledExcalidrawElement,
  type CompiledTopicLayout,
  type ExcalidrawModeKey,
  type ExcalidrawQaEntry,
  type ExcalidrawSessionsMap,
  type ExcalidrawTranscriptEntry,
  type GenerateExcalidrawPlanResponse,
  type GetExcalidrawReadyResponse,
  type WrittenCheck,
} from "@/lib/excalidraw/types";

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
      "Live green mic meter + sticky notes",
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
  partialNewStepIds?: string[]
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

  return ordered;
}

/**
 * Splits a step's elementIds into micro-draw batches (containers + bound text
 * first, then arrows) so the whiteboard draws visibly piece-by-piece.
 */
function buildMicroDrawBatches(
  stepElementIds: string[],
  elementMap: Map<string, CompiledExcalidrawElement>
): string[][] {
  if (stepElementIds.length <= 2) return [stepElementIds];

  const batchShapes: string[] = [];
  const batchArrows: string[] = [];
  const boundTextByContainer = new Map<string, string[]>();

  for (const id of stepElementIds) {
    const el = elementMap.get(id);
    if (el?.type === "text" && el.containerId) {
      const list = boundTextByContainer.get(el.containerId) ?? [];
      list.push(id);
      boundTextByContainer.set(el.containerId, list);
    }
  }

  const assigned = new Set<string>();
  for (const id of stepElementIds) {
    if (assigned.has(id)) continue;
    const el = elementMap.get(id);
    if (!el) continue;
    if (el.type === "text" && el.containerId) continue;

    if (el.type === "arrow" || el.type === "line") {
      batchArrows.push(id);
      assigned.add(id);
      for (const txtId of boundTextByContainer.get(id) ?? []) {
        batchArrows.push(txtId);
        assigned.add(txtId);
      }
    } else {
      batchShapes.push(id);
      assigned.add(id);
      for (const txtId of boundTextByContainer.get(id) ?? []) {
        batchShapes.push(txtId);
        assigned.add(txtId);
      }
    }
  }

  for (const id of stepElementIds) {
    if (!assigned.has(id)) {
      batchShapes.push(id);
    }
  }

  const batches: string[][] = [];
  if (batchShapes.length > 0) batches.push(batchShapes);
  if (batchArrows.length > 0) batches.push(batchArrows);
  return batches.length > 0 ? batches : [stepElementIds];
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
  const anchorTimersRef = useRef<number[]>([]);
  const autosaveTimerRef = useRef<number | null>(null);
  const dictationRef = useRef<DictationHandle | null>(null);
  const shownPopChecksRef = useRef<Set<number>>(new Set());

  // Mode Chooser FIRST gate: student selects their preferred mode & confirms before starting
  const [modeConfirmed, setModeConfirmed] = useState(false);
  const [chosenStartMode, setChosenStartMode] =
    useState<ExcalidrawModeKey>("LIVE_TUTOR");

  const [canvasReady, setCanvasReady] = useState(false);
  const [activeMode, setActiveMode] = useState<ExcalidrawModeKey>("LIVE_TUTOR");
  const [sessions, setSessions] = useState<ExcalidrawSessionsMap>(() =>
    createEmptyExcalidrawSessionsMap()
  );

  const [topicIndex, setTopicIndex] = useState(0);
  const [stepIndex, setStepIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [showCaptions, setShowCaptions] = useState(true);
  const [rate, setRate] = useState<SpeechPlaybackRate>(1);
  const rateRef = useRef<SpeechPlaybackRate>(1);
  const [voiceId, setVoiceId] = useState<TutorVoiceId>("andrew");

  const [customCaption, setCustomCaption] = useState<string | null>(null);
  const [almyMood, setAlmyMood] = useState<AlmyStageMood>("idle");
  const [speakBeatCount, setSpeakBeatCount] = useState(0);
  const [sparkleTrigger, setSparkleTrigger] = useState(0);
  const [roamOnBoard, setRoamOnBoard] = useState(true);
  const [stageAnchor, setStageAnchor] = useState<StageAnchorPoint | null>(null);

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
  const [explanationDraft, setExplanationDraft] = useState("");
  const [showTypeBox, setShowTypeBox] = useState(false);
  const [isListeningDock, setIsListeningDock] = useState(false);
  const [sttSupported, setSttSupported] = useState(false);
  const [dockNotice, setDockNotice] = useState<string | null>(null);
  const [isGrading, setIsGrading] = useState(false);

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
  }, [sessionData]);

  const clearMicroDrawTimers = useCallback(() => {
    for (const id of microDrawTimersRef.current) {
      window.clearTimeout(id);
    }
    microDrawTimersRef.current = [];
  }, []);

  const clearAnchorTimers = useCallback(() => {
    for (const id of anchorTimersRef.current) {
      window.clearTimeout(id);
    }
    anchorTimersRef.current = [];
  }, []);

  const stopSpeech = useCallback(() => {
    speechCtrlRef.current?.stop();
    speechCtrlRef.current = null;
    cancelTutorSpeech();
  }, []);

  // Refresh 3almny's on-board roaming coordinates beside the active whiteboard box
  const refreshStageAnchor = useCallback(() => {
    if (!isWalkthroughMode || !roamOnBoard || isOverview || !canvasReady) {
      setStageAnchor(null);
      return;
    }
    const handle = canvasHandleRef.current;
    if (!handle || !activeTopic) {
      setStageAnchor(null);
      return;
    }
    const focusIds =
      activeStep && activeStep.elementIds.length > 0
        ? activeStep.elementIds
        : activeTopic.frameElementIds;
    const nextAnchor = handle.getElementsStageAnchor(focusIds);
    setStageAnchor(nextAnchor);
  }, [
    activeStep,
    activeTopic,
    canvasReady,
    isOverview,
    isWalkthroughMode,
    roamOnBoard,
  ]);

  const scheduleAnchorRefreshes = useCallback(() => {
    clearAnchorTimers();
    for (const delay of [140, 360, 620]) {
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
      stopSpeech();
      dictationRef.current?.stop();
      setIsListeningDock(false);
    }
  }, [isVisible, stopSpeech]);

  useEffect(() => {
    return () => {
      clearMicroDrawTimers();
      clearAnchorTimers();
      stopSpeech();
      dictationRef.current?.abort();
      if (autosaveTimerRef.current !== null) {
        window.clearTimeout(autosaveTimerRef.current);
      }
    };
  }, [clearAnchorTimers, clearMicroDrawTimers, stopSpeech]);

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

  // Render progressive reveal on the real Excalidraw canvas (used by BOTH Live Tutor & Guided Check)
  const renderWalkthroughStep = useCallback(
    (
      targetTopicIdx: number,
      targetStepIdx: number,
      options: {
        stagger?: boolean;
        scroll?: boolean;
        qaOverride?: ExcalidrawQaEntry[];
      } = {}
    ) => {
      const handle = canvasHandleRef.current;
      if (!handle || !compiled) return;
      const topic = compiled.topics[targetTopicIdx];
      const slice = topic?.steps[targetStepIdx];
      if (!topic || !slice) return;

      clearMicroDrawTimers();
      const modeQaList =
        activeMode === "GUIDED_CHECK"
          ? sessions.GUIDED_CHECK.qaBoxes
          : sessions.LIVE_TUTOR.qaBoxes;
      const qaList = options.qaOverride ?? modeQaList;
      const shouldStagger = options.stagger && !prefersReduced;

      if (!shouldStagger) {
        const revealed = collectRevealedAiElements(
          compiled,
          elementMap,
          targetTopicIdx,
          targetStepIdx,
          qaList
        );
        handle.updateSceneNonDestructive(revealed);
        setSparkleTrigger((n) => n + 1);
        if (options.scroll !== false) {
          window.setTimeout(() => {
            handle.scrollToElements(
              [
                ...topic.spineElementIds,
                ...topic.frameElementIds,
                ...slice.elementIds,
              ],
              true
            );
            scheduleAnchorRefreshes();
          }, 60);
        } else {
          scheduleAnchorRefreshes();
        }
        return;
      }

      const batches = buildMicroDrawBatches(slice.elementIds, elementMap);
      const accumulatedNewIds: string[] = [];

      batches.forEach((batch, batchIdx) => {
        const timerId = window.setTimeout(() => {
          accumulatedNewIds.push(...batch);
          const revealed = collectRevealedAiElements(
            compiled,
            elementMap,
            targetTopicIdx,
            targetStepIdx,
            qaList,
            [...accumulatedNewIds]
          );
          handle.updateSceneNonDestructive(revealed);
          setSparkleTrigger((n) => n + 1);
          if (batchIdx === batches.length - 1) {
            if (options.scroll !== false) {
              handle.scrollToElements(
                [
                  ...topic.spineElementIds,
                  ...topic.frameElementIds,
                  ...slice.elementIds,
                ],
                true
              );
            }
            scheduleAnchorRefreshes();
          }
        }, batchIdx * 180);
        microDrawTimersRef.current.push(timerId);
      });
    },
    [
      activeMode,
      clearMicroDrawTimers,
      compiled,
      elementMap,
      prefersReduced,
      scheduleAnchorRefreshes,
      sessions.GUIDED_CHECK.qaBoxes,
      sessions.LIVE_TUTOR.qaBoxes,
    ]
  );

  // Open Guided Check comic popup (auto at end of topic in GUIDED_CHECK or manual via "Pop Question")
  const openGuidedCheckPopup = useCallback(
    (topic: CompiledTopicLayout, hasNextTopic: boolean) => {
      setIsPlaying(false);
      stopSpeech();
      setAlmyMood("pop_quiz");
      setPopup({
        kind: "guided_check",
        topicNumber: topic.topicNumber,
        topicTitle: topic.title,
        mcq: topic.quickPopCheck ?? null,
        written: topic.writtenCheck ?? buildFallbackWrittenCheck(topic),
        hasNextTopic,
        gradingWritten: false,
        writtenGrade: null,
        writtenError: null,
      });
    },
    [stopSpeech]
  );

  // Sync canvas whenever canvas mounts, modeConfirmed enters studio, or walkthrough step changes
  useEffect(() => {
    if (!canvasReady || !compiled || !modeConfirmed) return;

    if (activeMode === "TEACH_BACK") {
      setIsOverview(false);
      setStageAnchor(null);
      const savedTeach = sessions.TEACH_BACK;
      canvasHandleRef.current?.replaceSceneElements(savedTeach.elements, {
        viewBackgroundColor: EXCALIDRAW_PALETTE.warmPaper,
        gridSize: 20,
        theme: "light",
      });
      setAlmyMood("idle");
      return;
    }

    setIsOverview(false);
    renderWalkthroughStep(topicIndex, stepIndex, {
      stagger: true,
      scroll: true,
    });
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

  // Playback Neural TTS narration effect for BOTH LIVE_TUTOR & GUIDED_CHECK
  useEffect(() => {
    if (
      !isPlaying ||
      !isWalkthroughMode ||
      !activeTopic ||
      !activeStep ||
      !isVisible ||
      !modeConfirmed
    ) {
      stopSpeech();
      return;
    }

    setCustomCaption(null);
    setAlmyMood(activeStep.almyMood);

    // Prefetch the very next step's Neural TTS MP3 in the background for 0ms transitions!
    if (!isMuted) {
      const nextSliceInTopic = activeTopic.steps[stepIndex + 1];
      const nextTopicFirstSlice = topics[topicIndex + 1]?.steps[0];
      const upcomingText =
        nextSliceInTopic?.spokenLine ?? nextTopicFirstSlice?.spokenLine;
      if (upcomingText) {
        prefetchTutorSpeech(upcomingText, voiceId);
      }
    }

    const ctrl = speakTutorLine({
      text: activeStep.spokenLine,
      rate: rateRef.current,
      muted: isMuted,
      voice: voiceId,
      onWordBoundary: () => {
        setSpeakBeatCount((c) => c + 1);
      },
      onEnd: () => {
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

        // Finished entire lecture board
        setIsPlaying(false);
        setAlmyMood("cheering");
        setCustomCaption(
          activeMode === "LIVE_TUTOR"
            ? "You finished the entire Live Tutor walkthrough! Try Guided Check for topic quizzes or Teach It Back to test your recall."
            : "You completed every Guided Check topic! Ready to try Teach It Back on a blank whiteboard?"
        );
      },
    });

    speechCtrlRef.current = ctrl;
    return () => {
      ctrl.stop();
    };
  }, [
    activeMode,
    activeStep,
    activeTopic,
    isMuted,
    isPlaying,
    isVisible,
    isWalkthroughMode,
    modeConfirmed,
    openGuidedCheckPopup,
    stepIndex,
    stopSpeech,
    topicIndex,
    topics,
    voiceId,
  ]);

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

      // Stop playback & mic before switching
      setIsPlaying(false);
      stopSpeech();
      dictationRef.current?.stop();
      setIsListeningDock(false);
      setPopup({ kind: "none" });
      setDockNotice(null);
      setIsOverview(false);

      // Snapshot & save outgoing mode immediately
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

      setActiveMode(nextMode);

      // Load incoming mode's isolated board state immediately
      if (handle && compiled) {
        if (nextMode === "LIVE_TUTOR" || nextMode === "GUIDED_CHECK") {
          const savedTarget = sessions[nextMode];
          const aiEls = collectRevealedAiElements(
            compiled,
            elementMap,
            topicIndex,
            stepIndex,
            savedTarget.qaBoxes
          );
          const studentTarget = savedTarget.elements.filter(
            (el) =>
              el.customData?.source === "student" ||
              el.customData?.source === "student_voice" ||
              !el.customData
          );
          handle.replaceSceneElements(
            [...aiEls, ...studentTarget],
            savedTarget.appState
          );
          setAlmyMood("idle");
        } else {
          // Mode 2.3 TEACH_BACK: strictly isolated blank canvas (or saved TEACH_BACK canvas)
          const savedTeach = sessions.TEACH_BACK;
          handle.replaceSceneElements(savedTeach.elements, {
            viewBackgroundColor: EXCALIDRAW_PALETTE.warmPaper,
            gridSize: 20,
            theme: "light",
          });
          setStageAnchor(null);
          setAlmyMood("idle");
        }
      }
    },
    [
      activeMode,
      compiled,
      elementMap,
      persistSessionNow,
      sessions,
      stepIndex,
      stopSpeech,
      topicIndex,
    ]
  );

  // Navigation helpers
  const canPrev = topicIndex > 0 || stepIndex > 0;
  const canNext =
    topics.length > 0 &&
    (topicIndex < topics.length - 1 ||
      (activeTopic ? stepIndex < activeTopic.steps.length - 1 : false));

  const handlePrevStep = useCallback(() => {
    setPopup({ kind: "none" });
    setCustomCaption(null);
    if (stepIndex > 0) {
      setStepIndex((s) => s - 1);
    } else if (topicIndex > 0) {
      const prevTopic = topics[topicIndex - 1];
      setTopicIndex((t) => t - 1);
      setStepIndex(Math.max(0, (prevTopic?.steps.length ?? 1) - 1));
    }
  }, [stepIndex, topicIndex, topics]);

  const handleNextStep = useCallback(() => {
    setPopup({ kind: "none" });
    setCustomCaption(null);
    if (activeTopic && stepIndex < activeTopic.steps.length - 1) {
      setStepIndex((s) => s + 1);
    } else if (topicIndex < topics.length - 1) {
      setTopicIndex((t) => t + 1);
      setStepIndex(0);
    }
  }, [activeTopic, stepIndex, topicIndex, topics.length]);

  const handleReplayStep = useCallback(() => {
    setPopup({ kind: "none" });
    setCustomCaption(null);
    if (isWalkthroughMode) {
      renderWalkthroughStep(topicIndex, stepIndex, {
        stagger: true,
        scroll: true,
      });
      setIsPlaying(false);
      window.setTimeout(() => setIsPlaying(true), 40);
    }
  }, [isWalkthroughMode, renderWalkthroughStep, stepIndex, topicIndex]);

  const handleJumpTopic = useCallback(
    (nextIdx: number) => {
      setTopicMenuOpen(false);
      setPopup({ kind: "none" });
      setCustomCaption(null);
      setTopicIndex(nextIdx);
      setStepIndex(0);
      setIsOverview(false);
    },
    []
  );

  // Bird's-Eye Map Toggle
  const handleToggleOverview = useCallback(() => {
    const handle = canvasHandleRef.current;
    if (!handle) return;
    if (isOverview) {
      setIsOverview(false);
      if (activeStep && activeStep.elementIds.length > 0) {
        handle.scrollToElements(activeStep.elementIds, true);
      } else if (activeTopic) {
        handle.scrollToElements(activeTopic.frameElementIds, true);
      }
      scheduleAnchorRefreshes();
    } else {
      setIsOverview(true);
      setStageAnchor(null);
      handle.scrollToOverview(true);
    }
  }, [activeStep, activeTopic, isOverview, scheduleAnchorRefreshes]);

  // Open Hand-Raise Pause & Ask Dialog (works in Live Tutor & Guided Check!)
  const handleOpenPauseAndAsk = useCallback(() => {
    if (!activeTopic) return;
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
  }, [activeTopic, stopSpeech]);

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
          setPopup({ kind: "none" });
          setAlmyMood("idle");
        } else if (isExpanded) {
          setIsExpanded(false);
        }
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isExpanded, isVisible, popup.kind, sessionPhase]);

  // Submit Pause & Ask question -> Col 3 Lavender Margin Card
  const handleSubmitQuestion = useCallback(
    async (question: string) => {
      if (!activeTopic || !compiled || !question.trim()) return;
      const targetModeKey: ExcalidrawModeKey =
        activeMode === "GUIDED_CHECK" ? "GUIDED_CHECK" : "LIVE_TUTOR";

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
          renderWalkthroughStep(topicIndex, stepIndex, {
            stagger: false,
            scroll: false,
            qaOverride: nextQaBoxes,
          });
          window.setTimeout(() => {
            canvasHandleRef.current?.scrollToElements(
              [
                ...activeTopic.frameElementIds,
                ...res.qaEntry.elements.map((el) => el.id),
              ],
              true
            );
            scheduleAnchorRefreshes();
          }, 120);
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
            onWordBoundary: () => setSpeakBeatCount((c) => c + 1),
          });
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
      compiled,
      elementMap,
      isDemoMode,
      isMuted,
      isWalkthroughMode,
      lectureId,
      renderWalkthroughStep,
      scheduleAnchorRefreshes,
      sessions,
      stepIndex,
      stopSpeech,
      topicIndex,
      voiceId,
    ]
  );

  // Submit Written Question inside Mode 2.2 Guided Check Pop-up -> inline AI grading!
  const handleSubmitWrittenCheck = useCallback(
    async (answer: string, question: string) => {
      if (!activeTopic || !answer.trim()) return;

      setAlmyMood("thinking");
      setPopup((prev) =>
        prev.kind === "guided_check"
          ? { ...prev, gradingWritten: true, writtenError: null }
          : prev
      );

      const reqBody = {
        mode: "GUIDED_CHECK" as const,
        scope: "single_topic" as const,
        topicNumber: activeTopic.topicNumber,
        topicNumbers: [activeTopic.topicNumber],
        checkQuestion: question,
        transcript: answer.trim(),
        elementSummary: [],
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

        setAlmyMood(res.grade.almyMood);
        setPopup((prev) =>
          prev.kind === "guided_check"
            ? {
                ...prev,
                gradingWritten: false,
                writtenGrade: res.grade,
                writtenError: null,
              }
            : prev
        );

        if (!isMuted) {
          stopSpeech();
          speechCtrlRef.current = speakTutorLine({
            text: res.grade.spokenFeedback,
            rate: rateRef.current,
            muted: false,
            voice: voiceId,
            onWordBoundary: () => setSpeakBeatCount((c) => c + 1),
          });
        }
      } catch (err) {
        const msg =
          err instanceof ExcalidrawApiError
            ? err.message
            : "3almny couldn't grade your written answer right now. Please try again!";
        setAlmyMood("hint");
        setPopup((prev) =>
          prev.kind === "guided_check"
            ? { ...prev, gradingWritten: false, writtenError: msg }
            : prev
        );
      }
    },
    [activeTopic, isDemoMode, isMuted, lectureId, stopSpeech, voiceId]
  );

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

  // Mode 2.3 Open Mic & Teach -> live green sound meter + drops Virgil Sticky Notes on canvas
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
        setExplanationDraft((prev) =>
          prev.trim() ? `${prev.trim()} ${clean}` : clean
        );
        canvasHandleRef.current?.dropVoiceStickyNote(
          clean,
          undefined,
          activeTopic?.topicNumber ?? 1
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
  }, [activeTopic, isListeningDock]);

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

      setAlmyMood(res.grade.almyMood);
      setPopup({
        kind: "grade_feedback",
        topicTitle: feedbackTitle,
        grade: res.grade,
        hasNextTopic:
          teachScope === "selected_topics" && topicIndex < topics.length - 1,
      });

      if (!isMuted) {
        stopSpeech();
        speechCtrlRef.current = speakTutorLine({
          text: res.grade.spokenFeedback,
          rate: rateRef.current,
          muted: false,
          voice: voiceId,
          onWordBoundary: () => setSpeakBeatCount((c) => c + 1),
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
    selectedTeachTopics,
    stopSpeech,
    teachScope,
    topicIndex,
    topics,
    voiceId,
  ]);

  // Reset Board for current mode (guarded by AlmyConfirmModal)
  const handleConfirmResetBoard = useCallback(() => {
    setResetConfirmOpen(false);
    const handle = canvasHandleRef.current;
    if (!handle) return;

    setIsPlaying(false);
    stopSpeech();
    setPopup({ kind: "none" });
    setExplanationDraft("");
    setDockNotice(null);

    if (isWalkthroughMode && compiled) {
      const targetModeKey: ExcalidrawModeKey =
        activeMode === "GUIDED_CHECK" ? "GUIDED_CHECK" : "LIVE_TUTOR";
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
      handle.replaceSceneElements([]);
      const snap = handle.getSceneSnapshot();
      void persistSessionNow("TEACH_BACK", { snapshot: snap });
    }
  }, [
    activeMode,
    compiled,
    elementMap,
    isWalkthroughMode,
    persistSessionNow,
    stepIndex,
    stopSpeech,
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
      <section className="mt-5 space-y-4">
        <AlmyPixelDeskLoader
          title={
            sessionPhase === "checking"
              ? "Opening your whiteboard studio..."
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
  const activeCaptionText =
    customCaption ??
    activeStep?.spokenLine ??
    activeTopic?.keyTakeaway ??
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
                  TEACH IT BACK · BLANK WHITEBOARD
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
                  Open your mic (or type &amp; sketch) and teach the full arc of{" "}
                  <strong className="text-[#18181B]">{lectureTitle}</strong> in
                  your own words — 3almny will score all {selectedTeachTopicCount}{" "}
                  topics!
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
                <span>{showTypeBox ? "Hide Text" : "Type Explanation"}</span>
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

          {/* Expandable Typed / Dictated Explanation Box */}
          <AnimatePresence>
            {showTypeBox || explanationDraft.length > 0 ? (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                className="mt-2.5 overflow-hidden"
              >
                <textarea
                  data-testid="excalidraw-explanation-input"
                  value={explanationDraft}
                  onChange={(e) => {
                    setExplanationDraft(e.target.value);
                    if (dockNotice) setDockNotice(null);
                  }}
                  rows={2}
                  maxLength={3500}
                  placeholder="Speak or type how you would teach this to a friend (spoken notes also drop onto the whiteboard as sticky notes)..."
                  className="input-tactile resize-none text-xs"
                />
              </motion.div>
            ) : null}
          </AnimatePresence>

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

        {/* Interactive On-Board Roaming 3almny Pixel Presenter */}
        <AlmyLiveTutorOverlay
          mood={almyMood}
          topicNumber={activeTopic?.topicNumber ?? 1}
          isPlaying={isPlaying}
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

        {/* Retro 8-Bit Comic Pop-Up Windows (Guided Check MCQ+Written, Pause & Ask, Grade Feedback) */}
        <AlmyTutorPopup
          popup={popup}
          onDismiss={() => {
            setPopup({ kind: "none" });
            setAlmyMood("idle");
          }}
          onReplayTopic={() => {
            if (activeTopic) {
              shownPopChecksRef.current.delete(activeTopic.topicNumber);
            }
            setPopup({ kind: "none" });
            setStepIndex(0);
            setIsPlaying(true);
          }}
          onNextTopic={() => {
            setPopup({ kind: "none" });
            if (topicIndex < topics.length - 1) {
              setTopicIndex((t) => t + 1);
              setStepIndex(0);
              if (isWalkthroughMode) {
                setIsPlaying(true);
              } else {
                canvasHandleRef.current?.replaceSceneElements([]);
                setExplanationDraft("");
              }
            }
          }}
          onOpenAskFromPopCheck={handleOpenPauseAndAsk}
          onSubmitQuestion={(q) => void handleSubmitQuestion(q)}
          onSubmitWrittenCheck={(ans, q) =>
            void handleSubmitWrittenCheck(ans, q)
          }
          onResumeLesson={() => {
            setPopup({ kind: "none" });
            setCustomCaption(null);
            stopSpeech();
            if (activeStep && activeStep.elementIds.length > 0) {
              canvasHandleRef.current?.scrollToElements(
                activeStep.elementIds,
                true
              );
              scheduleAnchorRefreshes();
            }
            if (isWalkthroughMode) {
              setIsPlaying(true);
            }
          }}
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
          isMuted={isMuted}
          showCaptions={showCaptions}
          rate={rate}
          voiceId={voiceId}
          canPrev={canPrev}
          canNext={canNext}
          onTogglePlay={() => {
            setPopup({ kind: "none" });
            setIsPlaying((p) => !p);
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
            : "This wipes your Teach It Back blank canvas clean so you can explain from scratch."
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
