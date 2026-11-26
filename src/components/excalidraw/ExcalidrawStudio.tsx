"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  Award,
  CheckCircle2,
  ChevronDown,
  Download,
  Expand,
  Map as MapIcon,
  Mic,
  MicOff,
  PenTool,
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
} from "@/components/excalidraw/ExcalidrawCanvas";
import { AlmyLiveTutorOverlay } from "@/components/excalidraw/AlmyLiveTutorOverlay";
import {
  AlmyTutorPopup,
  type AlmyPopupState,
} from "@/components/excalidraw/AlmyTutorPopup";
import { ExcalidrawCaptionBar } from "@/components/excalidraw/ExcalidrawCaptionBar";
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
  isSttSupported,
  speakTutorLine,
  startVoiceDictation,
  type DictationHandle,
  type SpeechController,
  type SpeechPlaybackRate,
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
  "Setting up quick intuition checks & margin Q&A...",
  "Almost ready — 3almny is uncapping the coral chalk!",
] as const;

const MODE_TABS: ReadonlyArray<{
  id: ExcalidrawModeKey;
  label: string;
  shortLabel: string;
  icon: typeof Presentation;
  badgeColor: string;
}> = [
  {
    id: "LIVE_TUTOR",
    label: "2.1 Live Tutor",
    shortLabel: "Live Tutor",
    icon: Presentation,
    badgeColor: "#F4D37B",
  },
  {
    id: "GUIDED_CHECK",
    label: "2.2 Guided Check",
    shortLabel: "Guided Check",
    icon: PenTool,
    badgeColor: "#B8E0A8",
  },
  {
    id: "TEACH_BACK",
    label: "2.3 Teach It Back",
    shortLabel: "Teach Back",
    icon: Sparkles,
    badgeColor: "#DDD6FE",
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
 * Splits a step's elementIds into 2–3 micro-draw batches (containers + bound text
 * first, then free labels, then arrows) so the whiteboard draws visibly piece-by-piece.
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

  // Add any remaining elements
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

function getGuidedSeedElements(
  topic: CompiledTopicLayout | undefined,
  elementMap: Map<string, CompiledExcalidrawElement>
): CompiledExcalidrawElement[] {
  if (!topic) return [];
  const seedIds = [...topic.spineElementIds, ...topic.frameElementIds];
  return seedIds
    .map((id) => elementMap.get(id))
    .filter((el): el is CompiledExcalidrawElement => Boolean(el));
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
  const autosaveTimerRef = useRef<number | null>(null);
  const dictationRef = useRef<DictationHandle | null>(null);
  const shownPopChecksRef = useRef<Set<number>>(new Set());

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
  const [customCaption, setCustomCaption] = useState<string | null>(null);
  const [almyMood, setAlmyMood] = useState<AlmyStageMood>("idle");
  const [speakBeatCount, setSpeakBeatCount] = useState(0);
  const [sparkleTrigger, setSparkleTrigger] = useState(0);
  const [isOverview, setIsOverview] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [topicMenuOpen, setTopicMenuOpen] = useState(false);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved">(
    "idle"
  );

  // Over-stage pop-up state
  const [popup, setPopup] = useState<AlmyPopupState>({ kind: "none" });

  // Mode 2.2 / 2.3 active-recall state
  const [explanationDraft, setExplanationDraft] = useState("");
  const [showTypeBox, setShowTypeBox] = useState(false);
  const [isListeningDock, setIsListeningDock] = useState(false);
  const [sttSupported, setSttSupported] = useState(false);
  const [dockNotice, setDockNotice] = useState<string | null>(null);
  const [isGrading, setIsGrading] = useState(false);

  useEffect(() => {
    setSttSupported(isSttSupported());
  }, []);

  const compiled = sessionData?.compiled ?? null;
  const plan = sessionData?.plan ?? null;
  const topics = compiled?.topics ?? [];
  const elementMap = useMemo(() => buildElementLookup(compiled), [compiled]);

  const activeTopic = topics[topicIndex] ?? topics[0];
  const activeStep =
    activeTopic?.steps[stepIndex] ?? activeTopic?.steps[0] ?? null;

  // Hydrate per-mode sessions when sessionData arrives
  useEffect(() => {
    if (!sessionData) return;
    setSessions(sessionData.sessions ?? createEmptyExcalidrawSessionsMap());
    const savedLive = sessionData.sessions?.LIVE_TUTOR;
    if (savedLive && sessionData.compiled.topics.length > 0) {
      const safeTopic = Math.min(
        Math.max(0, savedLive.lastTopicIndex),
        sessionData.compiled.topics.length - 1
      );
      const topicSteps = sessionData.compiled.topics[safeTopic]?.steps.length ?? 1;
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
    shownPopChecksRef.current.clear();
  }, [sessionData]);

  const clearMicroDrawTimers = useCallback(() => {
    for (const id of microDrawTimersRef.current) {
      window.clearTimeout(id);
    }
    microDrawTimersRef.current = [];
  }, []);

  const stopSpeech = useCallback(() => {
    speechCtrlRef.current?.stop();
    speechCtrlRef.current = null;
    cancelTutorSpeech();
  }, []);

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
      stopSpeech();
      dictationRef.current?.abort();
      if (autosaveTimerRef.current !== null) {
        window.clearTimeout(autosaveTimerRef.current);
      }
    };
  }, [clearMicroDrawTimers, stopSpeech]);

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

  // Render progressive reveal on the real Excalidraw canvas in LIVE_TUTOR mode
  const renderLiveTutorStep = useCallback(
    (
      targetTopicIdx: number,
      targetStepIdx: number,
      options: { stagger?: boolean; scroll?: boolean; qaOverride?: ExcalidrawQaEntry[] } = {}
    ) => {
      const handle = canvasHandleRef.current;
      if (!handle || !compiled) return;
      const topic = compiled.topics[targetTopicIdx];
      const slice = topic?.steps[targetStepIdx];
      if (!topic || !slice) return;

      clearMicroDrawTimers();
      const qaList = options.qaOverride ?? sessions.LIVE_TUTOR.qaBoxes;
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
              [...topic.spineElementIds, ...topic.frameElementIds, ...slice.elementIds],
              true
            );
          }, 60);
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
          if (batchIdx === batches.length - 1 && options.scroll !== false) {
            handle.scrollToElements(
              [...topic.spineElementIds, ...topic.frameElementIds, ...slice.elementIds],
              true
            );
          }
        }, batchIdx * 180);
        microDrawTimersRef.current.push(timerId);
      });
    },
    [clearMicroDrawTimers, compiled, elementMap, prefersReduced, sessions.LIVE_TUTOR.qaBoxes]
  );

  // Sync canvas whenever canvas mounts or LIVE_TUTOR step changes
  useEffect(() => {
    if (!canvasReady || !compiled || activeMode !== "LIVE_TUTOR") return;
    setIsOverview(false);
    renderLiveTutorStep(topicIndex, stepIndex, { stagger: true, scroll: true });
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
  }, [canvasReady, compiled, activeMode, topicIndex, stepIndex]);

  // Playback narration effect for LIVE_TUTOR
  useEffect(() => {
    if (
      !isPlaying ||
      activeMode !== "LIVE_TUTOR" ||
      !activeTopic ||
      !activeStep ||
      !isVisible
    ) {
      stopSpeech();
      return;
    }

    setCustomCaption(null);
    setAlmyMood(activeStep.almyMood);

    const ctrl = speakTutorLine({
      text: activeStep.spokenLine,
      rate,
      muted: isMuted,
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

        // End of topic — trigger Mid-Lesson Brain Check Pop-Up if available & unseen!
        if (
          activeTopic.quickPopCheck &&
          !shownPopChecksRef.current.has(activeTopic.topicNumber)
        ) {
          shownPopChecksRef.current.add(activeTopic.topicNumber);
          setIsPlaying(false);
          setAlmyMood("pop_quiz");
          setPopup({
            kind: "pop_check",
            topicNumber: activeTopic.topicNumber,
            topicTitle: activeTopic.title,
            check: activeTopic.quickPopCheck,
            hasNextTopic,
          });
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
          "You finished the whole whiteboard walkthrough! Try Guided Check or Teach It Back to lock it in."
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
    rate,
    stepIndex,
    stopSpeech,
    topicIndex,
    topics.length,
  ]);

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

      // Load incoming mode's isolated board state
      if (handle && compiled) {
        if (nextMode === "LIVE_TUTOR") {
          const savedLive = sessions.LIVE_TUTOR;
          const aiEls = collectRevealedAiElements(
            compiled,
            elementMap,
            topicIndex,
            stepIndex,
            savedLive.qaBoxes
          );
          const studentLive = savedLive.elements.filter(
            (el) =>
              el.customData?.source === "student" ||
              el.customData?.source === "student_voice" ||
              !el.customData
          );
          handle.replaceSceneElements([...aiEls, ...studentLive], savedLive.appState);
          setAlmyMood("idle");
        } else if (nextMode === "GUIDED_CHECK") {
          const savedGuided = sessions.GUIDED_CHECK;
          const initialEls =
            savedGuided.elements.length > 0
              ? savedGuided.elements
              : getGuidedSeedElements(activeTopic, elementMap);
          handle.replaceSceneElements(initialEls, savedGuided.appState);
          window.setTimeout(() => {
            handle.scrollToOverview(true);
          }, 90);
          setAlmyMood("idle");
        } else {
          // Mode 2.3 TEACH_BACK: strictly isolated blank canvas (or saved TEACH_BACK canvas)
          const savedTeach = sessions.TEACH_BACK;
          handle.replaceSceneElements(savedTeach.elements, {
            viewBackgroundColor: EXCALIDRAW_PALETTE.warmPaper,
            gridSize: 20,
            theme: "light",
          });
          setAlmyMood("idle");
        }
      }
    },
    [
      activeMode,
      activeTopic,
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
    renderLiveTutorStep(topicIndex, stepIndex, { stagger: true, scroll: true });
    setIsPlaying(false);
    window.setTimeout(() => setIsPlaying(true), 40);
  }, [renderLiveTutorStep, stepIndex, topicIndex]);

  const handleJumpTopic = useCallback(
    (nextIdx: number) => {
      setTopicMenuOpen(false);
      setPopup({ kind: "none" });
      setCustomCaption(null);
      setTopicIndex(nextIdx);
      setStepIndex(0);
      setIsOverview(false);

      if (activeMode === "GUIDED_CHECK" && canvasHandleRef.current) {
        const nextTopic = topics[nextIdx];
        const seedEls = getGuidedSeedElements(nextTopic, elementMap);
        canvasHandleRef.current.updateSceneNonDestructive(seedEls);
        window.setTimeout(() => {
          canvasHandleRef.current?.scrollToOverview(true);
        }, 80);
      }
    },
    [activeMode, elementMap, topics]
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
    } else {
      setIsOverview(true);
      handle.scrollToOverview(true);
    }
  }, [activeStep, activeTopic, isOverview]);

  // Open Hand-Raise Pause & Ask Dialog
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

  // Keyboard shortcut: Space to open Pause & Ask (or Play/Pause when not typing)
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
      setAlmyMood("thinking");
      setPopup({
        kind: "pause_and_ask",
        topicNumber: activeTopic.topicNumber,
        topicTitle: activeTopic.title,
        asking: true,
        error: null,
        latestQa: null,
      });

      const existingQas = sessions.LIVE_TUTOR.qaBoxes;
      const existingQaBottomY = existingQas.reduce(
        (maxY, qa) => Math.max(maxY, qa.marginBounds.y + qa.marginBounds.height),
        0
      );

      // Locate last nodeId in current step for dashed lavender anchor arrow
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
          ...sessions.LIVE_TUTOR.transcript,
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
          LIVE_TUTOR: {
            ...prev.LIVE_TUTOR,
            qaBoxes: nextQaBoxes,
            transcript: nextTranscript,
          },
        }));

        // Update canvas non-destructively and pan to show active topic + Col 3 lavender card side-by-side!
        renderLiveTutorStep(topicIndex, stepIndex, {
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
        }, 120);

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

        // Speak Q&A answer if unmuted
        if (!isMuted) {
          stopSpeech();
          speechCtrlRef.current = speakTutorLine({
            text: res.spokenAnswer,
            rate,
            muted: false,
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
      activeStep,
      activeTopic,
      compiled,
      elementMap,
      isDemoMode,
      isMuted,
      lectureId,
      rate,
      renderLiveTutorStep,
      sessions.LIVE_TUTOR.qaBoxes,
      sessions.LIVE_TUTOR.transcript,
      stepIndex,
      stopSpeech,
      topicIndex,
    ]
  );

  // Mode 2.2 / 2.3 Hold-to-Speak Mic -> drops Virgil Sticky Notes onto Excalidraw!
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
        setExplanationDraft((prev) => (prev.trim() ? `${prev.trim()} ${clean}` : clean));
        // Drop live spoken words right onto the Excalidraw canvas as a Virgil sticky note!
        canvasHandleRef.current?.dropVoiceStickyNote(
          clean,
          activeMode === "GUIDED_CHECK" ? activeTopic?.frameBounds : undefined,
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
  }, [activeMode, activeTopic, isListeningDock]);

  // Mode 2.2 / 2.3 Grade My Sketch & Explanation
  const handleGradeSubmission = useCallback(async () => {
    if (activeMode === "LIVE_TUTOR" || !activeTopic) return;
    dictationRef.current?.stop();
    setIsListeningDock(false);
    setDockNotice(null);

    const handle = canvasHandleRef.current;
    const elementSummary = handle?.getStudentElementSummary() ?? [];
    const transcript = explanationDraft.trim();

    // $0 client-side empty submission guard before any network call
    if (transcript.length === 0 && elementSummary.length === 0) {
      setDockNotice(
        "Draw a quick sketch or speak/type your idea first so 3almny has something to check!"
      );
      setShowTypeBox(true);
      setAlmyMood("hint");
      return;
    }

    setIsGrading(true);
    setAlmyMood("thinking");

    try {
      const boardPngBase64 = isDemoMode
        ? undefined
        : await handle?.exportPngBase64();
      const gradeMode = activeMode;
      const reqBody = {
        mode: gradeMode,
        topicNumber: activeTopic.topicNumber,
        boardPngBase64,
        transcript,
        elementSummary,
      };

      const res = isDemoMode
        ? gradeDemoExcalidrawSubmission(lectureId, reqBody)
        : await gradeExcalidrawSubmission(lectureId, reqBody);

      setSessions((prev) => ({
        ...prev,
        [gradeMode]: {
          ...prev[gradeMode],
          examReadinessScore: res.grade.score,
          lastGrade: res.grade,
          updatedAt: res.grade.gradedAt,
        },
      }));

      setAlmyMood(res.grade.almyMood);
      setPopup({
        kind: "grade_feedback",
        topicTitle: activeTopic.title,
        grade: res.grade,
        hasNextTopic: topicIndex < topics.length - 1,
      });

      if (!isMuted) {
        stopSpeech();
        speechCtrlRef.current = speakTutorLine({
          text: res.grade.spokenFeedback,
          rate,
          muted: false,
          onWordBoundary: () => setSpeakBeatCount((c) => c + 1),
        });
      }
    } catch (err) {
      const msg =
        err instanceof ExcalidrawApiError
          ? err.message
          : "3almny couldn't check your board right now. Please try again!";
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
    rate,
    stopSpeech,
    topicIndex,
    topics.length,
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

    if (activeMode === "LIVE_TUTOR" && compiled) {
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
        LIVE_TUTOR: {
          ...prev.LIVE_TUTOR,
          elements: snap.elements,
          qaBoxes: [],
        },
      }));
      void persistSessionNow("LIVE_TUTOR", { snapshot: snap, qaBoxes: [] });
    } else if (activeMode === "GUIDED_CHECK") {
      const seedEls = getGuidedSeedElements(activeTopic, elementMap);
      handle.replaceSceneElements(seedEls);
      const snap = handle.getSceneSnapshot();
      void persistSessionNow("GUIDED_CHECK", { snapshot: snap });
    } else {
      handle.replaceSceneElements([]);
      const snap = handle.getSceneSnapshot();
      void persistSessionNow("TEACH_BACK", { snapshot: snap });
    }
  }, [
    activeMode,
    activeTopic,
    compiled,
    elementMap,
    persistSessionNow,
    stepIndex,
    stopSpeech,
    topicIndex,
  ]);

  // ---------------- Non-Ready / Loading / Error / Empty States ----------------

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
    return (
      <section className="mt-5 space-y-4">
        <AlmyPixelDeskLoader
          title={
            sessionPhase === "checking"
              ? "Opening your whiteboard studio..."
              : "Building your Excalidraw Whiteboard Lesson"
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
              3almny builds your 3-column whiteboard in the background — feel
              free to read your Slides while waiting.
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

  if (sessionPhase === "not_generated" || !sessionData || !compiled || !plan) {
    return (
      <section className="card-brutal mt-5 rounded-xl p-6 sm:p-8">
        <div className="flex flex-col items-center gap-5 text-center sm:flex-row sm:text-left">
          <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl border-2 border-[#18181B] bg-[#F4D37B] shadow-[3px_3px_0px_#18181B]">
            <AlmyPixelSprite size={54} mood="studying" />
          </div>
          <div className="flex-1">
            <span className="inline-flex items-center gap-1 rounded-full border border-[#18181B] bg-[#DDD6FE] px-2.5 py-0.5 font-mono text-[10px] font-bold text-[#18181B]">
              INTERACTIVE WHITEBOARD TUTOR
            </span>
            <h2 className="font-display mt-2 text-xl font-bold text-[#18181B]">
              Turn this lecture into a live Excalidraw tutoring session
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#57534E]">
              Watch 3almny sketch each topic step-by-step on a spacious 3-column
              board, pause anytime to ask questions in the margin, and practice
              drawing concepts back for instant feedback.
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5 sm:justify-start">
              <button
                type="button"
                data-testid="excalidraw-build-cta"
                onClick={onRequestBuild}
                className="btn-tactile rounded-lg bg-[#E86F51] px-4 py-2 font-mono text-xs font-bold text-[#FFFDF8]"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Build Whiteboard Lesson</span>
              </button>
              <button
                type="button"
                onClick={onSwitchToSlides}
                className="btn-tactile rounded-lg bg-[#FAF6EE] px-4 py-2 font-mono text-xs font-bold text-[#18181B]"
              >
                Back to Slides
              </button>
            </div>
          </div>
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

  return (
    <section
      data-testid="excalidraw-studio"
      className={studioShellClass}
    >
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
                              : "hover:bg-[#FAF6EE] text-[#18181B]"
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

          {/* Bird's-Eye Map Toggle */}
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

      {/* Mode 2.2 Guided Check & Mode 2.3 Teach It Back Action Prompt Dock */}
      {activeMode !== "LIVE_TUTOR" && activeTopic ? (
        <div
          data-testid="excalidraw-practice-dock"
          className="border-b-2 border-[#18181B] bg-[#FFFDF8] px-3 py-2.5 sm:px-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`rounded-[4px] border border-[#18181B] px-2 py-0.5 font-mono text-[10px] font-bold text-[#18181B] ${
                    activeMode === "GUIDED_CHECK"
                      ? "bg-[#B8E0A8]"
                      : "bg-[#DDD6FE]"
                  }`}
                >
                  {activeMode === "GUIDED_CHECK"
                    ? `GUIDED SKETCH · TOPIC ${String(activeTopic.topicNumber).padStart(2, "0")}`
                    : `BLANK CANVAS · TEACH IT BACK`}
                </span>
                {sessions[activeMode].examReadinessScore !== null ? (
                  <span className="inline-flex items-center gap-1 rounded-full border border-[#18181B] bg-[#E09A52] px-2 py-0.5 font-mono text-[10px] font-bold text-[#18181B]">
                    <Award className="h-3 w-3" />
                    Best: {sessions[activeMode].examReadinessScore}/100
                  </span>
                ) : null}
              </div>
              <p className="mt-1 text-xs font-semibold text-[#18181B] sm:text-[13px]">
                {activeMode === "GUIDED_CHECK"
                  ? activeTopic.guidedCheckPrompt
                  : activeTopic.teachBackPrompt}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {sttSupported ? (
                <button
                  type="button"
                  data-testid="excalidraw-hold-speak"
                  onClick={handleToggleDockMic}
                  className={`btn-tactile rounded-lg px-3 py-1.5 font-mono text-xs font-bold ${
                    isListeningDock
                      ? "bg-[#E86F51] text-[#FFFDF8]"
                      : "bg-[#F4D37B] text-[#18181B]"
                  }`}
                >
                  {isListeningDock ? (
                    <>
                      <MicOff className="h-3.5 w-3.5" />
                      <span>Stop Voice Note</span>
                    </>
                  ) : (
                    <>
                      <Mic className="h-3.5 w-3.5" />
                      <span>Speak Sticky Note</span>
                    </>
                  )}
                </button>
              ) : null}

              <button
                type="button"
                data-testid="excalidraw-toggle-type-note"
                onClick={() => setShowTypeBox((s) => !s)}
                className={`btn-tactile rounded-lg px-3 py-1.5 font-mono text-xs font-bold ${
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
                onClick={() => void handleGradeSubmission()}
                className="btn-tactile rounded-lg bg-[#E86F51] px-4 py-1.5 font-mono text-xs font-bold text-[#FFFDF8]"
              >
                {isGrading ? (
                  <AlmyInlineLoader
                    sentence="3almny is checking..."
                    size="xs"
                    showDots={false}
                  />
                ) : (
                  <>
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>
                      {activeMode === "GUIDED_CHECK"
                        ? "Check My Work"
                        : "Grade My Explanation"}
                    </span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Expandable Typed Explanation Box (Type-Instead-of-Mic) */}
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
                  placeholder="Optional: explain your sketch in simple words here (spoken notes also appear here & drop onto the whiteboard)..."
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
          onSceneChange={(snapshot) =>
            scheduleAutosave(activeMode, snapshot, topicIndex, stepIndex)
          }
        />

        {/* 3almny Pixel Live Presenter Chalk-Ledge Dock (Bottom-Left) */}
        <AlmyLiveTutorOverlay
          mood={almyMood}
          topicNumber={activeTopic?.topicNumber ?? 1}
          isPlaying={isPlaying}
          speakBeatCount={speakBeatCount}
          sparkleTrigger={sparkleTrigger}
          rate={rate}
          onRateChange={setRate}
          onOpenAsk={handleOpenPauseAndAsk}
          onReplayStep={handleReplayStep}
        />

        {/* Retro 8-Bit Comic Pop-Up Windows (Brain Check, Pause & Ask, Grade Feedback) */}
        <AlmyTutorPopup
          popup={popup}
          onDismiss={() => {
            setPopup({ kind: "none" });
            setAlmyMood("idle");
          }}
          onReplayTopic={() => {
            setPopup({ kind: "none" });
            setStepIndex(0);
            setIsPlaying(true);
          }}
          onNextTopic={() => {
            setPopup({ kind: "none" });
            if (topicIndex < topics.length - 1) {
              setTopicIndex((t) => t + 1);
              setStepIndex(0);
              if (activeMode === "LIVE_TUTOR") {
                setIsPlaying(true);
              } else if (activeMode === "GUIDED_CHECK") {
                const nextTopic = topics[topicIndex + 1];
                canvasHandleRef.current?.replaceSceneElements(
                  getGuidedSeedElements(nextTopic, elementMap)
                );
                setExplanationDraft("");
              } else {
                canvasHandleRef.current?.replaceSceneElements([]);
                setExplanationDraft("");
              }
            }
          }}
          onOpenAskFromPopCheck={handleOpenPauseAndAsk}
          onSubmitQuestion={(q) => void handleSubmitQuestion(q)}
          onResumeLesson={() => {
            setPopup({ kind: "none" });
            setCustomCaption(null);
            stopSpeech();
            if (activeStep && activeStep.elementIds.length > 0) {
              canvasHandleRef.current?.scrollToElements(
                activeStep.elementIds,
                true
              );
            }
            if (activeMode === "LIVE_TUTOR") {
              setIsPlaying(true);
            }
          }}
          onRetryGrade={() => {
            setPopup({ kind: "none" });
            setAlmyMood("idle");
          }}
        />
      </div>

      {/* Bottom YouTube-Style CC + Playback Bar (in Live Tutor mode) */}
      {activeMode === "LIVE_TUTOR" && activeTopic ? (
        <ExcalidrawCaptionBar
          captionText={activeCaptionText}
          topicNumber={activeTopic.topicNumber}
          topicTitle={activeTopic.title}
          stepIndex={stepIndex}
          totalStepsInTopic={activeTopic.steps.length}
          isPlaying={isPlaying}
          isMuted={isMuted}
          showCaptions={showCaptions}
          rate={rate}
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
          onPauseAndAsk={handleOpenPauseAndAsk}
        />
      ) : null}

      {/* Guarded Reset Board Confirmation Modal */}
      <AlmyConfirmModal
        open={resetConfirmOpen}
        badge="RESET BOARD"
        title="Clear your notes on this board?"
        description={
          activeMode === "LIVE_TUTOR"
            ? "This removes your custom sketches and margin Q&A cards on the Live Tutor board while keeping the lecture roadmap intact."
            : activeMode === "GUIDED_CHECK"
              ? "This resets your Guided Check canvas back to the topic's starting frame so you can sketch fresh."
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
