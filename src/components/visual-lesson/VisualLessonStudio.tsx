"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Maximize2, Minimize2, RefreshCw, Sparkles } from "lucide-react";
import {
  AlmyPixelSprite,
  type MascotMood,
} from "@/components/mascot/AlmyMascot";
import {
  AlmyInlineLoader,
  AlmyPixelDeskLoader,
} from "@/components/mascot/AlmyPixelLoader";
import { AlmyInteractiveStage } from "@/components/mascot/InteractiveAlmyCompanion";
import { CheckpointOverlay } from "@/components/visual-lesson/CheckpointOverlay";
import { LessonPlaybackBar } from "@/components/visual-lesson/LessonPlaybackBar";
import { StepDetailPanel } from "@/components/visual-lesson/StepDetailPanel";
import {
  getEngineShortLabel,
  TopicFolderSidebar,
} from "@/components/visual-lesson/TopicFolderSidebar";
import { FlashcardDeckEngine } from "@/components/visual-lesson/engines/FlashcardDeckEngine";
import { IsometricCompareEngine } from "@/components/visual-lesson/engines/IsometricCompareEngine";
import { IsometricFlowEngine } from "@/components/visual-lesson/engines/IsometricFlowEngine";
import { IsometricMemoryEngine } from "@/components/visual-lesson/engines/IsometricMemoryEngine";
import { IsometricStackEngine } from "@/components/visual-lesson/engines/IsometricStackEngine";
import { MathIntuitionEngine } from "@/components/visual-lesson/engines/MathIntuitionEngine";
import type {
  PlaybackSpeed,
  VisualEngineProps,
} from "@/components/visual-lesson/engines/types";
import { gradeDemoCheckpoint } from "@/lib/demo/demo-visual-lessons";
import type { SlideDetail } from "@/lib/lectures/types";
import {
  submitVisualCheckpoint,
  updateVisualLessonProgress,
  VisualLessonApiError,
} from "@/lib/visual-lesson/client";
import {
  createEmptyVisualLessonProgress,
  makeVisualStepKey,
  type FlashcardRecallState,
  type MetricTone,
  type SubmitCheckpointRequest,
  type SubmitCheckpointResponse,
  type VisualLessonBlueprint,
  type VisualLessonMeta,
  type VisualLessonProgressState,
  type VisualLessonReadyResponse,
  type VisualModule,
} from "@/lib/visual-lesson/types";

const GENERATION_MESSAGES = [
  "Sketching your 2.5D study blocks...",
  "Connecting arrows, packets, and formulas...",
  "Turning dense slides into step-by-step visuals...",
  "Adding quick checkpoints so concepts really stick...",
] as const;

const METRIC_TONE_CLASSES: Record<MetricTone, string> = {
  coral: "bg-[#FAD2C6] text-[#18181B]",
  mint: "bg-[#B8E0A8] text-[#18181B]",
  butter: "bg-[#F4D37B] text-[#18181B]",
  lavender: "bg-[#DDD6FE] text-[#18181B]",
  dark: "bg-[#232326] text-[#FAF6EE]",
};

export type VisualLessonSessionPhase =
  | "idle"
  | "checking"
  | "not_generated"
  | "generating"
  | "ready"
  | "error";

interface VisualLessonStudioProps {
  lectureId: string;
  lectureReady: boolean;
  isPreparing: boolean;
  slides: SlideDetail[];
  isDemoMode?: boolean;
  isVisible?: boolean;
  sessionPhase: VisualLessonSessionPhase;
  sessionData: VisualLessonReadyResponse | null;
  sessionError: string | null;
  regenerating: boolean;
  onRequestBuild: () => void;
  onRequestRebuild: () => void;
  onSwitchToSlides: () => void;
}

export function VisualLessonStudio({
  lectureId,
  lectureReady,
  isPreparing,
  slides,
  isDemoMode = false,
  isVisible = true,
  sessionPhase,
  sessionData,
  sessionError,
  regenerating,
  onRequestBuild,
  onRequestRebuild,
  onSwitchToSlides,
}: VisualLessonStudioProps) {
  const [blueprint, setBlueprint] = useState<VisualLessonBlueprint | null>(
    sessionData?.blueprint ?? null
  );
  const [progress, setProgress] = useState<VisualLessonProgressState>(
    sessionData?.progress ?? createEmptyVisualLessonProgress()
  );
  const [meta, setMeta] = useState<VisualLessonMeta | null>(
    sessionData?.meta ?? null
  );

  const [activeModuleId, setActiveModuleId] = useState<string>("");
  const [stepIndex, setStepIndex] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [playbackSpeed, setPlaybackSpeed] = useState<PlaybackSpeed>(1);
  const [replayNonce, setReplayNonce] = useState<number>(0);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(false);
  const [expandedStage, setExpandedStage] = useState<boolean>(false);

  // Interactive node & checkpoint state
  const [inspectedNodeId, setInspectedNodeId] = useState<string | null>(null);
  const [wrongNodeId, setWrongNodeId] = useState<string | null>(null);
  const [passedNodeId, setPassedNodeId] = useState<string | null>(null);
  const [submittingCheckpoint, setSubmittingCheckpoint] = useState(false);
  const [checkpointResult, setCheckpointResult] =
    useState<SubmitCheckpointResponse | null>(null);
  const [checkpointError, setCheckpointError] = useState<string | null>(null);

  // Live 3almny companion mood & reaction message
  const [companionMood, setCompanionMood] = useState<MascotMood>("studying");
  const [companionText, setCompanionText] = useState<string>(
    "Tap any 3D block to inspect it, or use ← / → to step through!"
  );
  const [companionHop, setCompanionHop] = useState(false);

  const hydratedSignatureRef = useRef<string | null>(null);

  const triggerCompanion = useCallback((mood: MascotMood, text: string) => {
    setCompanionMood(mood);
    setCompanionText(text);
    setCompanionHop(true);
    window.setTimeout(() => setCompanionHop(false), 380);
  }, []);

  const slidesByNumber = useMemo(() => {
    const map = new Map<number, SlideDetail>();
    for (const s of slides) {
      map.set(s.slideNumber, s);
    }
    return map;
  }, [slides]);

  const allModules = useMemo<VisualModule[]>(
    () => blueprint?.folders.flatMap((f) => f.modules) ?? [],
    [blueprint]
  );

  // Hydrate cleanly whenever a new blueprint/rebuild arrives from the page session
  useEffect(() => {
    if (!sessionData) return;
    const signature = `${lectureId}::${sessionData.meta.updatedAt}::${sessionData.blueprint.folders.length}`;
    if (hydratedSignatureRef.current === signature) return;
    hydratedSignatureRef.current = signature;

    setBlueprint(sessionData.blueprint);
    setProgress(sessionData.progress);
    setMeta(sessionData.meta);

    const modules = sessionData.blueprint.folders.flatMap((f) => f.modules);
    const savedMod = modules.find(
      (m) => m.moduleId === sessionData.progress.lastModuleId
    );
    const initialMod = savedMod ?? modules[0];
    if (initialMod) {
      setActiveModuleId(initialMod.moduleId);
      const maxStep = Math.max(0, initialMod.steps.length - 1);
      const restoredStep =
        savedMod && sessionData.progress.lastStepIndex <= maxStep
          ? sessionData.progress.lastStepIndex
          : 0;
      setStepIndex(restoredStep);
    } else {
      setActiveModuleId("");
      setStepIndex(0);
    }

    if (!isDemoMode && !sessionData.meta.cached) {
      triggerCompanion(
        "cheering",
        "Your interactive 2.5D visual lesson is ready!"
      );
    }
  }, [lectureId, sessionData, isDemoMode, triggerCompanion]);

  const phase = sessionPhase;
  const errorMsg = sessionError;

  const activeModuleIdx = Math.max(
    0,
    allModules.findIndex((m) => m.moduleId === activeModuleId)
  );
  const activeModule = allModules[activeModuleIdx] ?? null;
  const isFlashcardModule = activeModule?.visualType === "flashcard_deck";
  const activeStep =
    activeModule && !isFlashcardModule
      ? activeModule.steps[stepIndex] ?? activeModule.steps[0] ?? null
      : null;

  const activeStepKey = activeModule
    ? makeVisualStepKey(activeModule.moduleId, stepIndex)
    : "";

  const completedSet = useMemo(
    () => new Set(progress.completedStepKeys),
    [progress.completedStepKeys]
  );
  const unlockedSet = useMemo(
    () => new Set(progress.unlockedCheckpoints),
    [progress.unlockedCheckpoints]
  );

  const activeCheckpoint = activeStep?.checkpoint ?? null;
  const isCheckpointUnlocked =
    !activeCheckpoint || unlockedSet.has(activeStepKey);

  // Reset transient per-step UI feedback when step/module changes
  useEffect(() => {
    setInspectedNodeId(null);
    setWrongNodeId(null);
    setPassedNodeId(null);
    setCheckpointResult(null);
    setCheckpointError(null);
  }, [activeModuleId, stepIndex]);

  // Persist current position & mark visited non-locked step complete
  const persistProgress = useCallback(
    (payload: {
      lastModuleId?: string | null;
      lastStepIndex?: number;
      completedStepKey?: string;
      flashcardUpdate?: { cardId: string; state: FlashcardRecallState };
    }) => {
      setProgress((prev) => {
        const completedStepKeys = payload.completedStepKey
          ? Array.from(
              new Set([...prev.completedStepKeys, payload.completedStepKey])
            )
          : prev.completedStepKeys;
        const flashcardStates = payload.flashcardUpdate
          ? {
              ...prev.flashcardStates,
              [payload.flashcardUpdate.cardId]: payload.flashcardUpdate.state,
            }
          : prev.flashcardStates;
        return {
          ...prev,
          lastModuleId:
            payload.lastModuleId !== undefined
              ? payload.lastModuleId
              : prev.lastModuleId,
          lastStepIndex:
            payload.lastStepIndex !== undefined
              ? payload.lastStepIndex
              : prev.lastStepIndex,
          completedStepKeys,
          flashcardStates,
          updatedAt: new Date().toISOString(),
        };
      });

      if (!isDemoMode) {
        void updateVisualLessonProgress(lectureId, payload).catch(() => {
          // Non-blocking optimistic sync
        });
      }
    },
    [isDemoMode, lectureId]
  );

  useEffect(() => {
    if (phase !== "ready" || !activeModule) return;
    const keyToMark =
      !isFlashcardModule && isCheckpointUnlocked ? activeStepKey : undefined;
    persistProgress({
      lastModuleId: activeModule.moduleId,
      lastStepIndex: stepIndex,
      completedStepKey: keyToMark,
    });
  }, [
    phase,
    activeModule?.moduleId,
    stepIndex,
    isFlashcardModule,
    isCheckpointUnlocked,
    activeStepKey,
    persistProgress,
  ]);

  const handleSelectModule = useCallback(
    (moduleId: string) => {
      const target = allModules.find((m) => m.moduleId === moduleId);
      if (!target) return;
      setActiveModuleId(moduleId);
      setStepIndex(0);
      setReplayNonce((n) => n + 1);
      triggerCompanion(
        "studying",
        `Now studying: ${target.title}`
      );
    },
    [allModules, triggerCompanion]
  );

  const handlePrev = useCallback(() => {
    if (!activeModule) return;
    if (!isFlashcardModule && stepIndex > 0) {
      setStepIndex((i) => Math.max(0, i - 1));
      return;
    }
    if (activeModuleIdx > 0) {
      const prevMod = allModules[activeModuleIdx - 1];
      setActiveModuleId(prevMod.moduleId);
      setStepIndex(Math.max(0, prevMod.steps.length - 1));
    }
  }, [activeModule, isFlashcardModule, stepIndex, activeModuleIdx, allModules]);

  const handleNext = useCallback(() => {
    if (!activeModule) return;
    if (!isFlashcardModule && !isCheckpointUnlocked) return;

    if (!isFlashcardModule && stepIndex < activeModule.steps.length - 1) {
      setStepIndex((i) => i + 1);
      return;
    }
    if (activeModuleIdx < allModules.length - 1) {
      const nextMod = allModules[activeModuleIdx + 1];
      setActiveModuleId(nextMod.moduleId);
      setStepIndex(0);
      triggerCompanion(
        "cheering",
        `Nice work! Moving on to ${nextMod.title}.`
      );
    }
  }, [
    activeModule,
    isFlashcardModule,
    isCheckpointUnlocked,
    stepIndex,
    activeModuleIdx,
    allModules,
    triggerCompanion,
  ]);

  const handleReplay = useCallback(() => {
    setReplayNonce((n) => n + 1);
    setIsPlaying(true);
  }, []);

  // Desktop keyboard shortcuts (←, →, Space, R) — ignored when tab is hidden, inside inputs, or flashcard deck
  useEffect(() => {
    if (!isVisible || phase !== "ready" || isFlashcardModule) return;

    function onKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.key === "ArrowRight") {
        e.preventDefault();
        handleNext();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        handlePrev();
      } else if (e.code === "Space") {
        e.preventDefault();
        setIsPlaying((p) => !p);
      } else if (e.key === "r" || e.key === "R") {
        e.preventDefault();
        handleReplay();
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isVisible, phase, isFlashcardModule, handleNext, handlePrev, handleReplay]);

  const submitCheckpointPayload = useCallback(
    async (req: SubmitCheckpointRequest) => {
      if (!blueprint || !activeModule) return;
      setSubmittingCheckpoint(true);
      setCheckpointError(null);

      try {
        const res = isDemoMode
          ? gradeDemoCheckpoint(blueprint, progress, req)
          : await submitVisualCheckpoint(lectureId, req);

        setCheckpointResult(res);
        setProgress(res.progress);

        if (res.passed) {
          if (req.selectedNodeId) {
            setPassedNodeId(req.selectedNodeId);
          }
          setWrongNodeId(null);
          triggerCompanion(
            "cheering",
            "Boom. You actually own this step now!"
          );
          persistProgress({
            completedStepKey: makeVisualStepKey(req.moduleId, req.stepIndex),
          });
        } else if (res.unlocked) {
          setWrongNodeId(null);
          triggerCompanion(
            "studying",
            "Solution unlocked! Read the takeaway and keep rolling."
          );
          persistProgress({
            completedStepKey: makeVisualStepKey(req.moduleId, req.stepIndex),
          });
        } else {
          if (req.selectedNodeId) {
            setWrongNodeId(req.selectedNodeId);
            window.setTimeout(() => setWrongNodeId(null), 650);
          }
          triggerCompanion(
            "thinking",
            "Almost there! Check the hint below and give it another try."
          );
        }
      } catch (err) {
        const msg =
          err instanceof VisualLessonApiError
            ? err.message
            : "Could not check your answer right now. Try again!";
        setCheckpointError(msg);
      } finally {
        setSubmittingCheckpoint(false);
      }
    },
    [
      blueprint,
      activeModule,
      isDemoMode,
      progress,
      lectureId,
      triggerCompanion,
      persistProgress,
    ]
  );

  const handleStageNodeClick = useCallback(
    (nodeId: string) => {
      if (!activeModule) return;

      if (
        activeCheckpoint?.kind === "click_node" &&
        !isCheckpointUnlocked &&
        !submittingCheckpoint
      ) {
        void submitCheckpointPayload({
          moduleId: activeModule.moduleId,
          stepIndex,
          kind: "click_node",
          selectedNodeId: nodeId,
        });
        return;
      }

      setInspectedNodeId((prev) => (prev === nodeId ? null : nodeId));
    },
    [
      activeModule,
      activeCheckpoint,
      isCheckpointUnlocked,
      submittingCheckpoint,
      stepIndex,
      submitCheckpointPayload,
    ]
  );

  const handleFlashcardRate = useCallback(
    (cardId: string, state: FlashcardRecallState) => {
      persistProgress({ flashcardUpdate: { cardId, state } });
    },
    [persistProgress]
  );

  // Preparing state (PDF slides still extracting)
  if (!isDemoMode && (isPreparing || !lectureReady)) {
    return (
      <section className="mt-5 space-y-3">
        <AlmyPixelDeskLoader
          title="Finishing your slide scan first..."
          messages={[
            "Reading your slides, diagrams, and formulas...",
            "Once your slides are ready, you can build your 2.5D visual lesson anytime!",
          ]}
        />
        <div className="flex justify-center">
          <button
            type="button"
            onClick={onSwitchToSlides}
            className="btn-tactile rounded-lg bg-[#FFFDF8] px-4 py-2 font-mono text-xs font-bold text-[#18181B]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Slides</span>
          </button>
        </div>
      </section>
    );
  }

  // Checking / Generating state (Unified 3almny Pixel Loader — non-blocking!)
  if (phase === "checking" || phase === "generating") {
    return (
      <section className="mt-5 space-y-3" data-testid="visual-lesson-loading">
        <AlmyPixelDeskLoader
          title={
            phase === "generating"
              ? "Building your 2.5D visual lesson"
              : "Checking for saved visual lesson..."
          }
          messages={
            phase === "generating"
              ? GENERATION_MESSAGES
              : [
                  "Checking your saved visual scenes...",
                  "Loading your progress and checkpoints...",
                ]
          }
        />
        {phase === "generating" ? (
          <div className="panel-calm flex flex-wrap items-center justify-between gap-3 px-4 py-3">
            <p className="font-mono text-xs text-[#57534E]">
              Building in the background — feel free to keep browsing Slides or
              other study modes!
            </p>
            <button
              type="button"
              data-testid="browse-slides-while-building"
              onClick={onSwitchToSlides}
              className="btn-tactile shrink-0 rounded-lg bg-[#F4D37B] px-3.5 py-1.5 font-mono text-xs font-bold text-[#18181B]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Browse Slides While Building</span>
            </button>
          </div>
        ) : null}
      </section>
    );
  }

  // Not yet generated (opt-in CTA — never auto-runs without user confirmation)
  if (phase === "not_generated" || phase === "idle") {
    return (
      <section
        className="panel-calm mt-5 p-8 text-center"
        data-testid="visual-lesson-not-generated"
      >
        <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-xl border-2 border-[#18181B] bg-[#F4D37B] shadow-[3px_3px_0px_#18181B]">
          <AlmyPixelSprite size={44} mood="studying" />
        </div>
        <h3 className="font-display text-lg font-bold text-[#18181B]">
          Ready to visualize this lecture in 2.5D?
        </h3>
        <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-[#57534E]">
          3almny will transform your study slides into step-by-step animated
          2.5D diagrams, math breakdowns, flashcards, and quick checkpoints.
        </p>
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={onSwitchToSlides}
            className="btn-tactile rounded-lg bg-[#FAF6EE] px-4 py-2 font-mono text-xs font-bold text-[#18181B]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Slides</span>
          </button>
          <button
            type="button"
            data-testid="visual-lesson-build-cta"
            onClick={onRequestBuild}
            className="btn-tactile rounded-lg bg-[#E86F51] px-4 py-2 font-mono text-xs font-bold text-[#FFFDF8]"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>Build Visual Lesson</span>
          </button>
        </div>
      </section>
    );
  }

  // Error state
  if (phase === "error" || !blueprint) {
    return (
      <section className="panel-calm mt-5 p-8 text-center">
        <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-xl border-2 border-[#18181B] bg-[#F4D37B]">
          <AlmyPixelSprite size={40} mood="thinking" />
        </div>
        <h3 className="font-display text-lg font-bold text-[#18181B]">
          Let&apos;s give that another shot
        </h3>
        <p className="mx-auto mt-1.5 max-w-md text-xs text-[#57534E]">
          {errorMsg ?? "We couldn't build this visual lesson yet."}
        </p>
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={onSwitchToSlides}
            className="btn-tactile rounded-lg bg-[#FAF6EE] px-4 py-2 font-mono text-xs font-bold text-[#18181B]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Slides</span>
          </button>
          <button
            type="button"
            onClick={onRequestBuild}
            className="btn-tactile rounded-lg bg-[#F4D37B] px-4 py-2 font-mono text-xs font-bold text-[#18181B]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Build Visual Lesson</span>
          </button>
        </div>
      </section>
    );
  }

  // Zero study content state (logistics-only PDF)
  if (!blueprint.hasStudyContent || allModules.length === 0 || !activeModule) {
    return (
      <section className="panel-calm mt-5 p-8">
        <AlmyInteractiveStage
          badge="NO STUDY SLIDES FOUND"
          title="Only intro or schedule slides here"
          description="3almny skipped course logistics and intro pages automatically. Upload a lecture deck with concepts, diagrams, or formulas to generate an interactive 2.5D visual lesson."
        />
      </section>
    );
  }

  const inspectedNode =
    inspectedNodeId && activeStep
      ? activeStep.sceneState.nodes.find((n) => n.id === inspectedNodeId) ??
        null
      : null;

  const engineProps: VisualEngineProps = {
    module: activeModule,
    step: activeStep,
    stepIndex,
    isPlaying: isPlaying && isVisible,
    playbackSpeed,
    replayNonce,
    activeCheckpoint,
    isCheckpointUnlocked,
    onNodeClick: handleStageNodeClick,
    highlightedNodeId: inspectedNodeId,
    wrongNodeId,
    passedNodeId,
    flashcardStates: progress.flashcardStates,
    onFlashcardRate: handleFlashcardRate,
    onCompanionReact: triggerCompanion,
  };

  function renderActiveEngine() {
    if (!activeModule) return null;
    switch (activeModule.visualType) {
      case "isometric_flow":
        return <IsometricFlowEngine {...engineProps} />;
      case "isometric_memory":
        return <IsometricMemoryEngine {...engineProps} />;
      case "isometric_stack":
        return <IsometricStackEngine {...engineProps} />;
      case "isometric_compare":
        return <IsometricCompareEngine {...engineProps} />;
      case "math_intuition":
        return <MathIntuitionEngine {...engineProps} />;
      case "flashcard_deck":
        return <FlashcardDeckEngine {...engineProps} />;
    }
  }

  const checkpointAttempts = progress.checkpointAttempts[activeStepKey] ?? 0;

  return (
    <section
      data-testid="visual-lesson-studio"
      className="mt-5 flex flex-col gap-4"
    >
      {/* Top Studio Companion & Module Strip */}
      <div className="panel-calm flex flex-wrap items-center justify-between gap-3 px-4 py-2.5">
        <button
          type="button"
          onClick={() =>
            triggerCompanion(
              companionMood === "cheering" ? "studying" : "cheering",
              "Tip: Press Space to play/pause, R to replay, and ← / → to step!"
            )
          }
          className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 text-left"
        >
          <span
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border-[1.5px] border-[#18181B] bg-[#F4D37B] ${
              companionHop ? "animate-pixel-hop" : ""
            }`}
          >
            <AlmyPixelSprite size={28} mood={companionMood} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold tracking-wider text-[#E86F51] uppercase">
                <Sparkles className="h-3 w-3" />
                <span>3almny Coach</span>
              </span>
              <span className="rounded border border-[#D8CFC0] bg-[#FAF6EE] px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-[#18181B]">
                {getEngineShortLabel(activeModule.visualType)}
              </span>
            </div>
            <p className="truncate text-xs font-medium text-[#18181B]">
              {companionText}
            </p>
          </div>
        </button>

        {!isDemoMode ? (
          <button
            type="button"
            disabled={regenerating}
            onClick={onRequestRebuild}
            title="Rebuild this visual lesson freshly from your slides"
            className="btn-tactile shrink-0 rounded-lg bg-[#FAF6EE] px-3 py-1.5 font-mono text-[11px] font-bold text-[#18181B]"
          >
            {regenerating ? (
              <AlmyInlineLoader
                sentence="Rebuilding lesson..."
                size="xs"
                showDots={false}
              />
            ) : (
              <>
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Rebuild Lesson</span>
              </>
            )}
          </button>
        ) : (
          <span className="rounded-full border border-[#18181B] bg-[#F4D37B] px-2.5 py-1 font-mono text-[10px] font-bold text-[#18181B]">
            Interactive Demo · {meta?.totalSteps ?? 0} steps
          </span>
        )}
      </div>

      {errorMsg ? (
        <div className="rounded-lg border-[1.5px] border-[#18181B] bg-[#F09AA0]/35 px-3.5 py-2 font-mono text-xs text-[#18181B]">
          {errorMsg}
        </div>
      ) : null}

      {/* Main 3-Zone Algo Lab Studio Grid */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
        {/* LEFT: Collapsible Topic Folder Tree */}
        <TopicFolderSidebar
          blueprint={blueprint}
          activeModuleId={activeModule.moduleId}
          progress={progress}
          collapsed={sidebarCollapsed || expandedStage}
          onToggleCollapse={() => {
            if (expandedStage) {
              setExpandedStage(false);
              setSidebarCollapsed(false);
            } else {
              setSidebarCollapsed((c) => !c);
            }
          }}
          onSelectModule={handleSelectModule}
        />

        {/* CENTER + RIGHT Container */}
        <div
          className={`grid min-w-0 flex-1 gap-4 ${
            expandedStage
              ? "grid-cols-1"
              : "xl:grid-cols-[minmax(0,1fr)_316px]"
          }`}
        >
          {/* CENTER: 2.5D Isometric Stage + Live Metrics + Checkpoint Overlay */}
          <div className="min-w-0">
            {/* Top Stage Header + Live Metrics Pills + Expand Stage Toggle */}
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <h2 className="font-display truncate text-lg font-bold tracking-tight text-[#18181B]">
                  {activeModule.title}
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {activeStep?.metrics && activeStep.metrics.length > 0
                  ? activeStep.metrics.map((metric, idx) => {
                      const toneCls =
                        METRIC_TONE_CLASSES[metric.tone ?? "butter"] ??
                        METRIC_TONE_CLASSES.butter;
                      return (
                        <span
                          key={`${metric.label}-${idx}`}
                          className={`inline-flex items-center gap-1.5 rounded-md border-[1.5px] border-[#18181B] px-2.5 py-0.5 font-mono text-[11px] font-bold shadow-[2px_2px_0px_#18181B] ${toneCls}`}
                        >
                          <span className="opacity-75">{metric.label}:</span>
                          <span>{metric.value}</span>
                        </span>
                      );
                    })
                  : null}

                {!isFlashcardModule ? (
                  <button
                    type="button"
                    data-testid="visual-stage-expand-toggle"
                    onClick={() => setExpandedStage((prev) => !prev)}
                    title={
                      expandedStage
                        ? "Return to split view with notes beside the stage"
                        : "Expand the 2.5D diagram across the full workspace width"
                    }
                    className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md border-[1.5px] border-[#18181B] px-2.5 py-0.5 font-mono text-[11px] font-bold shadow-[2px_2px_0px_#18181B] transition-transform hover:-translate-y-0.5 ${
                      expandedStage
                        ? "bg-[#232326] text-[#FAF6EE]"
                        : "bg-[#FFFDF8] text-[#18181B]"
                    }`}
                  >
                    {expandedStage ? (
                      <>
                        <Minimize2 className="h-3 w-3" />
                        <span>Split View</span>
                      </>
                    ) : (
                      <>
                        <Maximize2 className="h-3 w-3" />
                        <span>Expand Stage</span>
                      </>
                    )}
                  </button>
                ) : null}
              </div>
            </div>

            {/* Active Visual Engine Stage */}
            <div className="relative">
              {renderActiveEngine()}

              {/* Inspected Node Quick Pill (when user taps any block outside click_node check) */}
              {inspectedNode ? (
                <div className="animate-bubble-pop pointer-events-auto absolute bottom-3 left-3 z-10 flex items-center gap-2 rounded-lg border-2 border-[#18181B] bg-[#FFFDF8] px-3 py-1.5 font-mono text-xs shadow-[3px_3px_0px_#18181B]">
                  <span className="font-bold text-[#18181B]">
                    {inspectedNode.label}
                  </span>
                  {inspectedNode.value ? (
                    <span className="rounded bg-[#F4D37B] px-1.5 py-0.5 font-bold text-[#18181B]">
                      {inspectedNode.value}
                    </span>
                  ) : null}
                  {inspectedNode.sublabel ? (
                    <span className="text-[11px] text-[#57534E]">
                      {inspectedNode.sublabel}
                    </span>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => setInspectedNodeId(null)}
                    aria-label="Close block info"
                    className="ml-1 cursor-pointer font-bold text-[#57534E] hover:text-[#18181B]"
                  >
                    ×
                  </button>
                </div>
              ) : null}
            </div>

            {/* Interactive Draw-to-Unlock Checkpoint Overlay */}
            {activeCheckpoint ? (
              <CheckpointOverlay
                checkpoint={activeCheckpoint}
                unlocked={isCheckpointUnlocked}
                attempts={checkpointAttempts}
                submitting={submittingCheckpoint}
                lastResult={checkpointResult}
                errorMessage={checkpointError}
                onSubmitOption={(optionIndex) => {
                  void submitCheckpointPayload({
                    moduleId: activeModule.moduleId,
                    stepIndex,
                    kind: "multiple_choice",
                    selectedOptionIndex: optionIndex,
                  });
                }}
                onSubmitShortAnswer={(answerText) => {
                  void submitCheckpointPayload({
                    moduleId: activeModule.moduleId,
                    stepIndex,
                    kind: "short_answer",
                    answerText,
                  });
                }}
                onRevealSolution={() => {
                  void submitCheckpointPayload({
                    moduleId: activeModule.moduleId,
                    stepIndex,
                    kind: activeCheckpoint.kind,
                    revealSolution: true,
                  });
                }}
                onContinueNext={handleNext}
              />
            ) : null}
          </div>

          {/* RIGHT: Synchronized Micro-Step Explanation + Code Trace + Slide Peek */}
          <StepDetailPanel
            module={activeModule}
            step={activeStep}
            stepIndex={stepIndex}
            totalSteps={activeModule.steps.length}
            slidesByNumber={slidesByNumber}
            isDemoMode={isDemoMode}
          />
        </div>
      </div>

      {/* BOTTOM: Playback Bar + IN THIS LESSON Step Timeline */}
      <LessonPlaybackBar
        module={activeModule}
        stepIndex={stepIndex}
        isPlaying={isPlaying}
        playbackSpeed={playbackSpeed}
        completedStepKeys={completedSet}
        unlockedCheckpoints={unlockedSet}
        hasNextModule={activeModuleIdx < allModules.length - 1}
        hasPrevModule={activeModuleIdx > 0}
        onTogglePlay={() => setIsPlaying((p) => !p)}
        onReplay={handleReplay}
        onChangeSpeed={setPlaybackSpeed}
        onSelectStep={(idx) => setStepIndex(idx)}
        onPrev={handlePrev}
        onNext={handleNext}
      />
    </section>
  );
}
