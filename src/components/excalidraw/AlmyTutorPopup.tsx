"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  ArrowRight,
  Award,
  Check,
  HelpCircle,
  Lightbulb,
  Map as MapIcon,
  Mic,
  MicOff,
  PenLine,
  Play,
  RotateCcw,
  Send,
  Sparkles,
  Volume2,
  X,
} from "lucide-react";
import type { TutorVoiceStatus } from "@/components/excalidraw/AlmyLiveTutorOverlay";
import { LiveMicIndicator } from "@/components/excalidraw/LiveMicIndicator";
import { AlmyPixelSprite } from "@/components/mascot/AlmyMascot";
import { AlmyInlineLoader } from "@/components/mascot/AlmyPixelLoader";
import {
  isSttSupported,
  startVoiceDictation,
  type DictationHandle,
} from "@/lib/excalidraw/speech";
import type {
  ExcalidrawGradeResult,
  ExcalidrawModeKey,
  ExcalidrawQaEntry,
  GuidedCheckItem,
} from "@/lib/excalidraw/types";

export type AlmyPopupState =
  | { kind: "none" }
  | {
      kind: "guided_check";
      topicNumber: number;
      topicTitle: string;
      checks: GuidedCheckItem[];
      checkIndex: number;
      hasNextTopic: boolean;
      gradingWritten: boolean;
      writtenGrade: ExcalidrawGradeResult | null;
      writtenError: string | null;
    }
  | {
      kind: "pause_and_ask";
      topicNumber: number;
      topicTitle: string;
      asking: boolean;
      error: string | null;
      latestQa: ExcalidrawQaEntry | null;
    }
  | {
      kind: "grade_feedback";
      topicTitle: string;
      grade: ExcalidrawGradeResult;
      hasNextTopic: boolean;
    }
  | {
      kind: "lecture_complete";
      lectureTitle: string;
      topicCount: number;
      completedMode: "LIVE_TUTOR" | "GUIDED_CHECK";
    };

export interface AlmyTutorPopupProps {
  popup: AlmyPopupState;
  voiceStatus?: TutorVoiceStatus;
  onDismiss: () => void;
  onReplayTopic: () => void;
  onNextTopic: () => void;
  onFinishLecture?: () => void;
  onReplayLecture?: () => void;
  onSwitchMode?: (mode: ExcalidrawModeKey) => void;
  onOpenOverview?: () => void;
  onStayOnMarginNote?: () => void;
  onOpenAskFromPopCheck: () => void;
  onStartBoardSketchCheck?: () => void;
  onSubmitQuestion: (question: string) => void;
  onSubmitWrittenCheck: (answer: string, question: string) => void;
  onNextCheck: () => void;
  onResumeLesson: () => void;
  onRetryGrade: () => void;
}

const CONFETTI_PIECES = [
  { id: 0, x: -95, y: -70, r: -35, color: "#E86F51" },
  { id: 1, x: -55, y: -92, r: 25, color: "#F4D37B" },
  { id: 2, x: -12, y: -100, r: -15, color: "#B8E0A8" },
  { id: 3, x: 28, y: -95, r: 40, color: "#DDD6FE" },
  { id: 4, x: 72, y: -82, r: -28, color: "#E09A52" },
  { id: 5, x: 102, y: -54, r: 18, color: "#F09AA0" },
  { id: 6, x: -78, y: -42, r: 30, color: "#B8E0A8" },
  { id: 7, x: 54, y: -46, r: -22, color: "#F4D37B" },
] as const;

function PixelConfettiBurst({ triggerKey }: { triggerKey: string }) {
  const prefersReduced = useReducedMotion();
  if (prefersReduced) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute top-10 left-1/2 z-40"
    >
      {CONFETTI_PIECES.map((c) => (
        <motion.span
          key={`${triggerKey}_${c.id}`}
          initial={{ opacity: 1, x: 0, y: 0, rotate: 0, scale: 1 }}
          animate={{
            opacity: [1, 1, 0],
            x: c.x,
            y: [0, c.y, c.y + 38],
            rotate: c.r * 3,
            scale: [1, 1.15, 0.7],
          }}
          transition={{ duration: 0.95, ease: "easeOut", type: "tween" }}
          className="absolute block h-2.5 w-2.5 rounded-[1px] border border-[#18181B]"
          style={{ backgroundColor: c.color }}
        />
      ))}
    </div>
  );
}

function TypewriterText({ text }: { text: string }) {
  const prefersReduced = useReducedMotion();
  const [shownCount, setShownCount] = useState(
    prefersReduced ? text.length : 0
  );

  useEffect(() => {
    if (prefersReduced) {
      setShownCount(text.length);
      return;
    }
    setShownCount(0);
    let idx = 0;
    const step = Math.max(1, Math.ceil(text.length / 36));
    const timer = window.setInterval(() => {
      idx += step;
      if (idx >= text.length) {
        setShownCount(text.length);
        window.clearInterval(timer);
      } else {
        setShownCount(idx);
      }
    }, 18);
    return () => window.clearInterval(timer);
  }, [text, prefersReduced]);

  return <span>{text.slice(0, shownCount)}</span>;
}

function VoiceStatusRibbon({
  voiceStatus,
  autoReturn = false,
}: {
  voiceStatus: TutorVoiceStatus;
  autoReturn?: boolean;
}) {
  if (voiceStatus === "idle") return null;
  const isPreparing = voiceStatus === "preparing";
  return (
    <div
      data-testid="popup-voice-status"
      className={`flex items-center gap-2 rounded-md border-[1.5px] border-[#18181B] px-2.5 py-1.5 font-mono text-[10.5px] font-bold text-[#18181B] ${
        isPreparing ? "bg-[#F4D37B]/70" : "bg-[#B8E0A8]/65"
      }`}
    >
      {isPreparing ? (
        <span className="inline-block h-2 w-2 shrink-0 animate-ping rounded-full bg-[#E86F51]" />
      ) : (
        <Volume2 className="h-3.5 w-3.5 shrink-0 text-[#18181B]" />
      )}
      <span>
        {isPreparing
          ? "3almny is getting ready to speak..."
          : autoReturn
            ? "3almny is explaining — returning to your lesson automatically when done..."
            : "3almny is speaking..."}
      </span>
    </div>
  );
}

export function AlmyTutorPopup({
  popup,
  voiceStatus = "idle",
  onDismiss,
  onReplayTopic,
  onNextTopic,
  onFinishLecture,
  onReplayLecture,
  onSwitchMode,
  onOpenOverview,
  onStayOnMarginNote,
  onOpenAskFromPopCheck,
  onStartBoardSketchCheck,
  onSubmitQuestion,
  onSubmitWrittenCheck,
  onNextCheck,
  onResumeLesson,
  onRetryGrade,
}: AlmyTutorPopupProps) {
  const prefersReduced = useReducedMotion();

  // Guided Check queue state (one adaptive MCQ/written item at a time)
  const [selectedOption, setSelectedOption] = useState<0 | 1 | null>(null);
  const [writtenDraft, setWrittenDraft] = useState("");
  const [showWrittenHint, setShowWrittenHint] = useState(false);

  const activeCheck =
    popup.kind === "guided_check"
      ? popup.checks[popup.checkIndex] ?? null
      : null;
  const isLastCheck =
    popup.kind === "guided_check"
      ? popup.checkIndex >= popup.checks.length - 1
      : true;
  const checkTotal =
    popup.kind === "guided_check" ? popup.checks.length : 0;
  const checkNumber =
    popup.kind === "guided_check" ? popup.checkIndex + 1 : 0;

  // Pause & Ask / Written Mic Dictation state
  const [questionDraft, setQuestionDraft] = useState("");
  const [stayedOnMargin, setStayedOnMargin] = useState(false);
  const [listening, setListening] = useState(false);
  const [micNote, setMicNote] = useState<string | null>(null);
  const [sttAvailable, setSttAvailable] = useState(false);
  const dictationRef = useRef<DictationHandle | null>(null);

  useEffect(() => {
    setSttAvailable(isSttSupported());
  }, []);

  const popupTopicKey =
    popup.kind === "guided_check"
      ? popup.topicNumber
      : popup.kind === "pause_and_ask"
        ? popup.topicNumber
        : 0;

  // Reset local interactive state whenever popup kind/topic/check changes
  useEffect(() => {
    setSelectedOption(null);
    setWrittenDraft("");
    setShowWrittenHint(false);
    setStayedOnMargin(false);
    setMicNote(null);
    dictationRef.current?.stop();
    dictationRef.current = null;
    setListening(false);

    if (popup.kind === "pause_and_ask" && !popup.asking && !popup.latestQa) {
      setQuestionDraft("");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [popup.kind, popupTopicKey, popup.kind === "guided_check" ? popup.checkIndex : -1]);

  useEffect(() => {
    return () => {
      dictationRef.current?.abort();
    };
  }, []);

  const stopMic = () => {
    dictationRef.current?.stop();
    dictationRef.current = null;
    setListening(false);
  };

  const startMicForField = (target: "ask" | "written") => {
    if (listening) {
      stopMic();
      return;
    }
    setMicNote(null);
    const handle = startVoiceDictation({
      onStart: () => setListening(true),
      onFinal: (finalChunk) => {
        const clean = finalChunk.trim();
        if (!clean) return;
        if (target === "ask") {
          setQuestionDraft((prev) => (prev.trim() ? `${prev.trim()} ${clean}` : clean));
        } else {
          setWrittenDraft((prev) => (prev.trim() ? `${prev.trim()} ${clean}` : clean));
        }
      },
      onError: (msg) => {
        setMicNote(msg);
        setListening(false);
      },
      onEnd: () => {
        setListening(false);
        dictationRef.current = null;
      },
    });
    dictationRef.current = handle;
  };

  const handleAskSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    stopMic();
    const cleaned = questionDraft.trim();
    if (!cleaned) return;
    onSubmitQuestion(cleaned);
  };

  const handleWrittenSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (popup.kind !== "guided_check" || !activeCheck || activeCheck.kind !== "written") {
      return;
    }
    stopMic();
    const cleaned = writtenDraft.trim();
    if (!cleaned) return;
    onSubmitWrittenCheck(cleaned, activeCheck.question);
  };

  return (
    <AnimatePresence>
      {popup.kind !== "none" ? (
        <motion.div
          key={`popup-${popup.kind}`}
          initial={
            prefersReduced
              ? { opacity: 0 }
              : { opacity: 0, y: 18, scale: 0.94 }
          }
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={
            prefersReduced
              ? { opacity: 0 }
              : { opacity: 0, y: 12, scale: 0.95 }
          }
          transition={{ type: "spring", stiffness: 400, damping: 26 }}
          role="dialog"
          aria-modal="false"
          data-testid={`almy-popup-${popup.kind}`}
          className="pointer-events-auto absolute right-3 bottom-3 left-3 z-30 mx-auto max-h-[calc(100%-2rem)] w-auto max-w-lg overflow-y-auto sm:right-5 sm:bottom-5 sm:left-auto sm:w-[480px]"
        >
          {/* ---------------- 1. ADAPTIVE GUIDED CHECK POP-UP (AI-CHOSEN MCQ + WRITTEN QUEUE) ---------------- */}
          {popup.kind === "guided_check" ? (
            <div className="relative rounded-[3px] border-2 border-[#18181B] bg-[#FFFDF8] p-4 shadow-[4px_4px_0px_#18181B]">
              {activeCheck?.kind === "mcq" &&
              selectedOption !== null &&
              selectedOption === activeCheck.correctIndex ? (
                <PixelConfettiBurst
                  triggerKey={`gc_${popup.topicNumber}_${popup.checkIndex}_${selectedOption}`}
                />
              ) : null}
              {activeCheck?.kind === "written" && popup.writtenGrade?.passed ? (
                <PixelConfettiBurst
                  triggerKey={`gc_${popup.topicNumber}_${popup.checkIndex}_${popup.writtenGrade.gradedAt}`}
                />
              ) : null}

              <div className="flex items-center justify-between gap-2 border-b-[1.5px] border-[#E8E0D0] pb-2">
                <div className="flex items-center gap-2">
                  <span className="flex h-6 w-6 items-center justify-center rounded-[3px] border-[1.5px] border-[#18181B] bg-[#B8E0A8] font-mono text-xs font-extrabold text-[#18181B]">
                    ?
                  </span>
                  <span className="font-mono text-[11px] font-bold tracking-wider text-[#18181B]">
                    GUIDED CHECK · TOPIC{" "}
                    {String(popup.topicNumber).padStart(2, "0")}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    data-testid="guided-check-progress"
                    className="rounded-[3px] border border-[#18181B] bg-[#DDD6FE] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#18181B]"
                  >
                    CHECK {checkNumber}/{checkTotal}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      stopMic();
                      onDismiss();
                    }}
                    aria-label="Close guided check"
                    className="cursor-pointer rounded p-0.5 text-[#57534E] hover:bg-[#FAF6EE] hover:text-[#18181B]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {checkTotal > 1 ? (
                <div className="mt-2.5 flex items-center gap-1" aria-hidden="true">
                  {popup.checks.map((_, idx) => (
                    <span
                      key={idx}
                      className={`h-1.5 flex-1 rounded-full border border-[#18181B]/40 ${
                        idx < popup.checkIndex
                          ? "bg-[#B8E0A8]"
                          : idx === popup.checkIndex
                            ? "bg-[#F4D37B]"
                            : "bg-[#E8E0D0]"
                      }`}
                    />
                  ))}
                </div>
              ) : null}

              {activeCheck?.kind === "mcq" ? (
                <>
                  <div className="mt-3 flex items-start gap-3">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border-2 border-[#18181B] bg-[#F4D37B]">
                      <AlmyPixelSprite
                        size={38}
                        mood={
                          selectedOption === null
                            ? "booped"
                            : selectedOption === activeCheck.correctIndex
                              ? "cheering"
                              : "coffee"
                        }
                      />
                    </div>
                    <p className="font-display text-sm leading-snug font-bold text-[#18181B]">
                      <TypewriterText text={activeCheck.question} />
                    </p>
                  </div>

                  <div className="mt-3.5 grid gap-2">
                    {activeCheck.options.map((opt, idx) => {
                      const optIdx = idx as 0 | 1;
                      const chosen = selectedOption === optIdx;
                      const isCorrect = optIdx === activeCheck.correctIndex;
                      const answered = selectedOption !== null;

                      let bgClass =
                        "bg-[#FAF6EE] hover:bg-[#F4D37B]/45 text-[#18181B]";
                      if (answered && isCorrect) {
                        bgClass = "bg-[#B8E0A8] text-[#18181B]";
                      } else if (answered && chosen && !isCorrect) {
                        bgClass = "bg-[#F09AA0]/70 text-[#18181B]";
                      }

                      return (
                        <button
                          key={optIdx}
                          type="button"
                          data-testid={`pop-check-option-${optIdx}`}
                          disabled={answered}
                          onClick={() => setSelectedOption(optIdx)}
                          className={`btn-tactile w-full justify-start rounded-[3px] px-3 py-2 text-left text-xs font-semibold ${bgClass}`}
                        >
                          <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-[2px] border border-[#18181B] bg-[#FFFDF8] font-mono text-[10px] font-bold text-[#18181B]">
                            {optIdx === 0 ? "A" : "B"}
                          </span>
                          <span className="flex-1">{opt}</span>
                          {answered && isCorrect ? (
                            <Check className="h-4 w-4 shrink-0 text-[#18181B]" />
                          ) : null}
                        </button>
                      );
                    })}
                  </div>

                  {selectedOption !== null ? (
                    <motion.div
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      className={`mt-3 rounded-lg border-[1.5px] border-[#18181B] p-2.5 text-xs leading-relaxed text-[#18181B] ${
                        selectedOption === activeCheck.correctIndex
                          ? "bg-[#B8E0A8]/45"
                          : "bg-[#F4D37B]/45"
                      }`}
                    >
                      <p>
                        {selectedOption === activeCheck.correctIndex
                          ? activeCheck.reactionRight
                          : activeCheck.reactionWrong}
                      </p>
                    </motion.div>
                  ) : null}
                </>
              ) : activeCheck?.kind === "written" ? (
                <div className="mt-3">
                  <div className="flex items-start gap-3">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border-2 border-[#18181B] bg-[#B8E0A8]">
                      <AlmyPixelSprite
                        size={38}
                        mood={
                          popup.gradingWritten
                            ? "thinking"
                            : popup.writtenGrade
                              ? popup.writtenGrade.passed
                                ? "cheering"
                                : "coffee"
                              : "studying"
                        }
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-display text-sm leading-snug font-bold text-[#18181B]">
                        {activeCheck.question}
                      </p>
                      <button
                        type="button"
                        onClick={() => setShowWrittenHint((h) => !h)}
                        className="mt-1 inline-flex cursor-pointer items-center gap-1 font-mono text-[10.5px] font-bold text-[#E86F51] hover:underline"
                      >
                        <HelpCircle className="h-3 w-3" />
                        <span>{showWrittenHint ? "Hide Hint" : "Need a Hint?"}</span>
                      </button>
                      {showWrittenHint ? (
                        <p className="mt-1 rounded-md border border-[#18181B]/30 bg-[#F4D37B]/35 px-2.5 py-1.5 text-[11px] text-[#18181B]">
                          {activeCheck.hint}
                        </p>
                      ) : null}
                    </div>
                  </div>

                  {popup.gradingWritten ? (
                    <div className="mt-3 flex flex-col items-center gap-2 rounded-lg border-[1.5px] border-[#18181B] bg-[#FAF6EE] px-4 py-4 text-center">
                      <AlmyInlineLoader
                        sentence="3almny is reading your written answer..."
                        size="md"
                        className="font-mono text-xs font-bold text-[#18181B]"
                      />
                    </div>
                  ) : popup.writtenGrade ? (
                    <motion.div
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      data-testid="guided-written-result"
                      className="mt-3 space-y-2.5 rounded-lg border-[1.5px] border-[#18181B] bg-[#FAF6EE] p-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`rounded border border-[#18181B] px-2 py-0.5 font-mono text-[10px] font-bold ${
                            popup.writtenGrade.passed
                              ? "bg-[#B8E0A8] text-[#18181B]"
                              : "bg-[#F4D37B] text-[#18181B]"
                          }`}
                        >
                          {popup.writtenGrade.passed
                            ? "GREAT EXPLANATION!"
                            : "KEEP BUILDING!"}
                        </span>
                        <span className="font-display text-lg font-bold text-[#18181B]">
                          {popup.writtenGrade.score}
                          <span className="text-xs text-[#57534E]">/100</span>
                        </span>
                      </div>
                      <p className="text-xs leading-relaxed text-[#18181B]">
                        {popup.writtenGrade.spokenFeedback}
                      </p>
                      <VoiceStatusRibbon voiceStatus={voiceStatus} />
                      {popup.writtenGrade.gentleHint ? (
                        <p className="rounded border border-[#18181B]/25 bg-[#FFFDF8] px-2.5 py-1.5 text-[11px] text-[#18181B]">
                          <strong className="font-mono text-[10px] text-[#E86F51]">
                            TIP:{" "}
                          </strong>
                          {popup.writtenGrade.gentleHint}
                        </p>
                      ) : null}
                    </motion.div>
                  ) : (
                    <form onSubmit={handleWrittenSubmit} className="mt-3 space-y-2.5">
                      <textarea
                        data-testid="guided-written-input"
                        value={writtenDraft}
                        onChange={(e) => setWrittenDraft(e.target.value)}
                        rows={3}
                        maxLength={2000}
                        placeholder="Write or speak your answer in 1–3 simple sentences..."
                        className="input-tactile resize-none text-xs"
                      />

                      {listening ? <LiveMicIndicator active={listening} /> : null}

                      {micNote ? (
                        <p className="font-mono text-[11px] text-[#B45309]">
                          {micNote}
                        </p>
                      ) : null}

                      {popup.writtenError ? (
                        <p className="rounded-md border border-[#18181B] bg-[#F09AA0]/35 px-2.5 py-1.5 font-mono text-[11px] font-semibold text-[#991B1B]">
                          {popup.writtenError}
                        </p>
                      ) : null}

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {sttAvailable ? (
                            <button
                              type="button"
                              data-testid="guided-written-mic"
                              onClick={() => startMicForField("written")}
                              className={`btn-tactile rounded-md px-3 py-1.5 font-mono text-[11px] font-bold ${
                                listening
                                  ? "bg-[#22C55E] text-[#FFFDF8]"
                                  : "bg-[#FAF6EE] text-[#18181B]"
                              }`}
                            >
                              {listening ? (
                                <>
                                  <MicOff className="h-3.5 w-3.5" />
                                  <span>Mic Live</span>
                                </>
                              ) : (
                                <>
                                  <Mic className="h-3.5 w-3.5" />
                                  <span>Speak</span>
                                </>
                              )}
                            </button>
                          ) : null}

                          {onStartBoardSketchCheck ? (
                            <button
                              type="button"
                              data-testid="guided-sketch-on-board-btn"
                              onClick={() => {
                                stopMic();
                                onStartBoardSketchCheck();
                              }}
                              className="btn-tactile rounded-md bg-[#B8E0A8] px-3 py-1.5 font-mono text-[11px] font-bold text-[#18181B]"
                            >
                              <PenLine className="h-3.5 w-3.5" />
                              <span>Sketch on Board</span>
                            </button>
                          ) : null}
                        </div>

                        <button
                          type="submit"
                          data-testid="guided-written-submit"
                          disabled={!writtenDraft.trim()}
                          className="btn-tactile rounded-md bg-[#E86F51] px-3.5 py-1.5 font-mono text-xs font-bold text-[#FFFDF8]"
                        >
                          <Send className="h-3.5 w-3.5" />
                          <span>Check My Answer</span>
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              ) : (
                <p className="mt-3 rounded-md border border-[#D8CFC0] bg-[#FAF6EE] px-3 py-2 text-xs text-[#57534E]">
                  This topic has no guided checks yet. Continue the lesson or ask
                  3almny a question.
                </p>
              )}

              <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#E8E0D0] pt-3">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      stopMic();
                      onReplayTopic();
                    }}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[#D8CFC0] bg-[#FAF6EE] px-2.5 py-1.5 font-mono text-[11px] font-bold text-[#57534E] hover:border-[#18181B] hover:text-[#18181B]"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>Replay Topic</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      stopMic();
                      onOpenAskFromPopCheck();
                    }}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[#D8CFC0] bg-[#DDD6FE]/50 px-2.5 py-1.5 font-mono text-[11px] font-bold text-[#18181B] hover:border-[#18181B]"
                  >
                    <Mic className="h-3 w-3" />
                    <span>Ask 3almny</span>
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  {!isLastCheck &&
                  ((activeCheck?.kind === "mcq" && selectedOption !== null) ||
                    (activeCheck?.kind === "written" &&
                      popup.writtenGrade !== null)) ? (
                    <button
                      type="button"
                      data-testid="guided-check-next"
                      onClick={() => {
                        stopMic();
                        onNextCheck();
                      }}
                      className="btn-tactile rounded-md bg-[#B8E0A8] px-3.5 py-1.5 font-mono text-[11px] font-bold text-[#18181B]"
                    >
                      <span>Next Check</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  ) : null}

                  {isLastCheck &&
                  ((activeCheck?.kind === "mcq" && selectedOption !== null) ||
                    (activeCheck?.kind === "written" &&
                      popup.writtenGrade !== null) ||
                    !activeCheck) ? (
                    popup.hasNextTopic ? (
                      <button
                        type="button"
                        data-testid="pop-check-next-topic"
                        onClick={() => {
                          stopMic();
                          onNextTopic();
                        }}
                        className="btn-tactile rounded-md bg-[#B8E0A8] px-3.5 py-1.5 font-mono text-[11px] font-bold text-[#18181B]"
                      >
                        <span>Done · Continue Lesson</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        data-testid="pop-check-finish-lecture"
                        onClick={() => {
                          stopMic();
                          if (onFinishLecture) {
                            onFinishLecture();
                          } else {
                            onDismiss();
                          }
                        }}
                        className="btn-tactile rounded-md bg-[#F4D37B] px-3.5 py-1.5 font-mono text-[11px] font-bold text-[#18181B]"
                      >
                        <Award className="h-3.5 w-3.5" />
                        <span>Finish Lecture ★</span>
                      </button>
                    )
                  ) : null}
                </div>
              </div>
            </div>
          ) : null}

          {/* ---------------- 2. HAND-RAISE "PAUSE & ASK" DIALOG ---------------- */}
          {popup.kind === "pause_and_ask" ? (
            <div className="relative rounded-[3px] border-2 border-[#18181B] bg-[#FFFDF8] p-4 shadow-[4px_4px_0px_#18181B]">
              <div className="flex items-center justify-between gap-2 border-b-[1.5px] border-[#E8E0D0] pb-2">
                <div className="flex items-center gap-2">
                  <span className="flex h-6 w-6 items-center justify-center rounded-[3px] border-[1.5px] border-[#18181B] bg-[#F4D37B] text-[#18181B]">
                    <Lightbulb className="h-3.5 w-3.5" />
                  </span>
                  <span className="font-mono text-[11px] font-bold tracking-wider text-[#18181B]">
                    PAUSE &amp; ASK · TOPIC{" "}
                    {String(popup.topicNumber).padStart(2, "0")}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    stopMic();
                    onDismiss();
                  }}
                  aria-label="Close Pause and Ask dialog"
                  className="cursor-pointer rounded p-0.5 text-[#57534E] hover:bg-[#FAF6EE] hover:text-[#18181B]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {popup.asking ? (
                <div className="mt-4 flex flex-col items-center gap-3 rounded-lg border-[1.5px] border-[#18181B] bg-[#FAF6EE] px-4 py-5 text-center">
                  <AlmyInlineLoader
                    sentence="3almny is sketching an answer in the margin..."
                    size="md"
                    className="font-mono text-xs font-bold text-[#18181B]"
                  />
                  <p className="text-[11px] text-[#57534E]">
                    Pinning a tidy lavender side-note next to {popup.topicTitle}.
                  </p>
                </div>
              ) : popup.latestQa ? (
                <div className="mt-3 space-y-3">
                  <div className="rounded-lg border-[1.5px] border-[#18181B] bg-[#DDD6FE]/45 p-3">
                    <p className="font-mono text-[10px] font-bold text-[#6D28D9]">
                      PINNED TO RIGHT MARGIN · Q&amp;A
                    </p>
                    <p className="mt-1 text-xs leading-relaxed font-medium text-[#18181B]">
                      {popup.latestQa.spokenAnswer}
                    </p>
                  </div>
                  <VoiceStatusRibbon
                    voiceStatus={voiceStatus}
                    autoReturn={!stayedOnMargin}
                  />
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      data-testid="qa-stay-margin"
                      onClick={() => {
                        setStayedOnMargin(true);
                        if (onStayOnMarginNote) {
                          onStayOnMarginNote();
                        } else {
                          onDismiss();
                        }
                      }}
                      className={`cursor-pointer font-mono text-[11px] font-bold ${
                        stayedOnMargin
                          ? "text-[#15803D]"
                          : "text-[#57534E] hover:text-[#18181B]"
                      }`}
                    >
                      {stayedOnMargin
                        ? "✓ Staying on Margin Note"
                        : "Stay on Margin Note"}
                    </button>
                    <button
                      type="button"
                      data-testid="qa-resume-lesson"
                      onClick={onResumeLesson}
                      className="btn-tactile rounded-md bg-[#B8E0A8] px-3.5 py-1.5 font-mono text-xs font-bold text-[#18181B]"
                    >
                      <Play className="h-3.5 w-3.5 fill-current" />
                      <span>Resume Lesson Now</span>
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleAskSubmit} className="mt-3 space-y-3">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border-2 border-[#18181B] bg-[#DDD6FE]">
                      <AlmyPixelSprite
                        size={34}
                        mood={listening ? "booped" : "thinking"}
                      />
                    </div>
                    <p className="text-xs leading-snug text-[#57534E]">
                      Ask anything about{" "}
                      <strong className="text-[#18181B]">
                        {popup.topicTitle}
                      </strong>
                      . 3almny will pin the answer neatly in the right margin!
                    </p>
                  </div>

                  <textarea
                    data-testid="pause-ask-input"
                    value={questionDraft}
                    onChange={(e) => setQuestionDraft(e.target.value)}
                    rows={2}
                    maxLength={500}
                    placeholder="e.g. Why does this step work that way? Can you give a simple example?"
                    className="input-tactile resize-none text-xs"
                  />

                  {/* Live Green Mic Signal & Sound Meter */}
                  {listening ? <LiveMicIndicator active={listening} /> : null}

                  {micNote ? (
                    <p className="font-mono text-[11px] text-[#B45309]">
                      {micNote}
                    </p>
                  ) : null}

                  {popup.error ? (
                    <p className="rounded-md border border-[#18181B] bg-[#F09AA0]/35 px-2.5 py-1.5 font-mono text-[11px] font-semibold text-[#991B1B]">
                      {popup.error}
                    </p>
                  ) : null}

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    {sttAvailable ? (
                      <button
                        type="button"
                        data-testid="pause-ask-mic"
                        onClick={() => startMicForField("ask")}
                        className={`btn-tactile rounded-md px-3 py-1.5 font-mono text-[11px] font-bold ${
                          listening
                            ? "bg-[#22C55E] text-[#FFFDF8]"
                            : "bg-[#FAF6EE] text-[#18181B]"
                        }`}
                      >
                        {listening ? (
                          <>
                            <MicOff className="h-3.5 w-3.5" />
                            <span>Mic Live — Tap to Stop</span>
                          </>
                        ) : (
                          <>
                            <Mic className="h-3.5 w-3.5" />
                            <span>Speak Question</span>
                          </>
                        )}
                      </button>
                    ) : (
                      <span className="font-mono text-[10px] text-[#57534E]">
                        Type your question above
                      </span>
                    )}

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          stopMic();
                          onResumeLesson();
                        }}
                        className="cursor-pointer font-mono text-[11px] font-bold text-[#57534E] hover:text-[#18181B]"
                      >
                        Resume
                      </button>
                      <button
                        type="submit"
                        data-testid="pause-ask-submit"
                        disabled={!questionDraft.trim()}
                        className="btn-tactile rounded-md bg-[#E86F51] px-3.5 py-1.5 font-mono text-xs font-bold text-[#FFFDF8]"
                      >
                        <Send className="h-3.5 w-3.5" />
                        <span>Ask 3almny</span>
                      </button>
                    </div>
                  </div>
                </form>
              )}
            </div>
          ) : null}

          {/* ---------------- 3. GRADE FEEDBACK & EXAM READINESS CUT-IN ---------------- */}
          {popup.kind === "grade_feedback" ? (
            <div className="relative rounded-[3px] border-2 border-[#18181B] bg-[#FFFDF8] p-4 shadow-[4px_4px_0px_#18181B]">
              {popup.grade.passed ? (
                <PixelConfettiBurst triggerKey={popup.grade.gradedAt} />
              ) : null}

              <div className="flex items-center justify-between gap-2 border-b-[1.5px] border-[#E8E0D0] pb-2">
                <div className="flex items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1 rounded-[3px] border-[1.5px] border-[#18181B] px-2 py-0.5 font-mono text-[10px] font-bold ${
                      popup.grade.examReady
                        ? "bg-[#E09A52] text-[#18181B]"
                        : popup.grade.passed
                          ? "bg-[#B8E0A8] text-[#18181B]"
                          : "bg-[#F4D37B] text-[#18181B]"
                    }`}
                  >
                    {popup.grade.examReady ? (
                      <>
                        <Award className="h-3 w-3" />
                        <span>EXAM READY!</span>
                      </>
                    ) : popup.grade.passed ? (
                      <>
                        <Sparkles className="h-3 w-3" />
                        <span>CHECK PASSED!</span>
                      </>
                    ) : (
                      <span>ALMOST THERE</span>
                    )}
                  </span>
                  <span className="truncate font-mono text-[11px] font-bold text-[#57534E]">
                    {popup.topicTitle}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onDismiss}
                  aria-label="Close feedback"
                  className="cursor-pointer rounded p-0.5 text-[#57534E] hover:bg-[#FAF6EE] hover:text-[#18181B]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Score Meter + Mascot Reaction */}
              <div className="mt-3 flex items-center gap-3">
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border-2 border-[#18181B] bg-[#FAF6EE]">
                  <AlmyPixelSprite
                    size={42}
                    mood={popup.grade.passed ? "cheering" : "coffee"}
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between">
                    <span className="font-display text-2xl font-bold text-[#18181B]">
                      {popup.grade.score}
                      <span className="text-sm font-semibold text-[#57534E]">
                        /100
                      </span>
                    </span>
                    <span className="font-mono text-[10px] font-bold text-[#57534E]">
                      {popup.grade.scope === "whole_lecture"
                        ? "WHOLE LECTURE"
                        : popup.grade.mode === "TEACH_BACK"
                          ? "TEACH IT BACK"
                          : "GUIDED CHECK"}
                    </span>
                  </div>
                  <div className="mt-1.5 h-3 w-full overflow-hidden rounded-[3px] border-[1.5px] border-[#18181B] bg-[#FAF6EE]">
                    <motion.div
                      initial={{ scaleX: 0 }}
                      animate={{ scaleX: popup.grade.score / 100 }}
                      transition={{
                        duration: prefersReduced ? 0 : 0.65,
                        ease: "easeOut",
                      }}
                      className="h-full origin-left"
                      style={{
                        backgroundColor: popup.grade.passed
                          ? "#B8E0A8"
                          : "#F4D37B",
                      }}
                    />
                  </div>
                </div>
              </div>

              <p className="mt-2.5 text-xs leading-relaxed text-[#18181B]">
                {popup.grade.spokenFeedback}
              </p>

              <div className="mt-2">
                <VoiceStatusRibbon voiceStatus={voiceStatus} />
              </div>

              {/* Strengths (Mint checkmarks) & Missing Links (Butter bullets) */}
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {popup.grade.strengths.length > 0 ? (
                  <div className="rounded-lg border border-[#18181B]/25 bg-[#B8E0A8]/30 p-2.5">
                    <p className="font-mono text-[10px] font-bold text-[#18181B]">
                      STRENGTHS
                    </p>
                    <ul className="mt-1 space-y-1">
                      {popup.grade.strengths.slice(0, 3).map((item, i) => (
                        <li
                          key={i}
                          className="flex items-start gap-1.5 text-[11px] leading-snug text-[#18181B]"
                        >
                          <Check className="mt-0.5 h-3 w-3 shrink-0 text-[#18181B]" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}

                {popup.grade.missingLinks.length > 0 ? (
                  <div className="rounded-lg border border-[#18181B]/25 bg-[#F4D37B]/35 p-2.5">
                    <p className="font-mono text-[10px] font-bold text-[#18181B]">
                      MISSING LINKS
                    </p>
                    <ul className="mt-1 space-y-1">
                      {popup.grade.missingLinks.slice(0, 3).map((item, i) => (
                        <li
                          key={i}
                          className="flex items-start gap-1.5 text-[11px] leading-snug text-[#18181B]"
                        >
                          <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-[1px] bg-[#E86F51]" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </div>

              {/* Gentle Hint Card */}
              {popup.grade.gentleHint ? (
                <div className="mt-2.5 rounded-lg border-[1.5px] border-[#18181B] bg-[#FAF6EE] px-3 py-2 text-[11px] text-[#18181B]">
                  <strong className="font-mono text-[10px] text-[#E86F51]">
                    3ALMNY HINT:{" "}
                  </strong>
                  <span>{popup.grade.gentleHint}</span>
                </div>
              ) : null}

              <div className="mt-3.5 flex items-center justify-end gap-2 border-t border-[#E8E0D0] pt-3">
                <button
                  type="button"
                  onClick={onRetryGrade}
                  className="btn-tactile rounded-md bg-[#FAF6EE] px-3 py-1.5 font-mono text-[11px] font-bold text-[#18181B]"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Try Again</span>
                </button>
                {popup.hasNextTopic ? (
                  <button
                    type="button"
                    onClick={onNextTopic}
                    className="btn-tactile rounded-md bg-[#B8E0A8] px-3.5 py-1.5 font-mono text-[11px] font-bold text-[#18181B]"
                  >
                    <span>Next Topic</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onDismiss}
                    className="btn-tactile rounded-md bg-[#E86F51] px-3.5 py-1.5 font-mono text-[11px] font-bold text-[#FFFDF8]"
                  >
                    <span>Done</span>
                  </button>
                )}
              </div>
            </div>
          ) : null}

          {/* ---------------- 4. LECTURE FINISHED CELEBRATION POP-UP ---------------- */}
          {popup.kind === "lecture_complete" ? (
            <div className="relative rounded-[3px] border-2 border-[#18181B] bg-[#FFFDF8] p-4 shadow-[4px_4px_0px_#18181B]">
              <PixelConfettiBurst triggerKey={`lec_done_${popup.topicCount}_${popup.completedMode}`} />

              <div className="flex items-center justify-between gap-2 border-b-[1.5px] border-[#E8E0D0] pb-2">
                <span className="inline-flex items-center gap-1.5 rounded-[3px] border-[1.5px] border-[#18181B] bg-[#F4D37B] px-2.5 py-0.5 font-mono text-[10.5px] font-bold text-[#18181B]">
                  <Award className="h-3.5 w-3.5 text-[#E86F51]" />
                  <span>LECTURE FINISHED! ★</span>
                </span>
                <button
                  type="button"
                  onClick={onDismiss}
                  aria-label="Close completion celebration"
                  className="cursor-pointer rounded p-0.5 text-[#57534E] hover:bg-[#FAF6EE] hover:text-[#18181B]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-3 flex items-center gap-3.5">
                <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl border-2 border-[#18181B] bg-[#B8E0A8] shadow-[2px_2px_0px_#18181B]">
                  <AlmyPixelSprite size={48} mood="cheering" />
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="font-display text-base font-bold text-[#18181B]">
                    Awesome work — you finished every topic!
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-[#57534E]">
                    All <strong className="text-[#18181B]">{popup.topicCount} topics</strong>{" "}
                    of <strong className="text-[#18181B]">{popup.lectureTitle}</strong> are
                    now mapped out on your whiteboard. Pick your next move!
                  </p>
                </div>
              </div>

              <div className="mt-4 grid gap-2 sm:grid-cols-2">
                {popup.completedMode === "LIVE_TUTOR" && onSwitchMode ? (
                  <button
                    type="button"
                    data-testid="complete-switch-guided"
                    onClick={() => onSwitchMode("GUIDED_CHECK")}
                    className="btn-tactile justify-center rounded-lg bg-[#B8E0A8] px-3 py-2 font-mono text-[11px] font-bold text-[#18181B]"
                  >
                    <HelpCircle className="h-3.5 w-3.5" />
                    <span>Try 2.2 Guided Check</span>
                  </button>
                ) : null}

                {onSwitchMode ? (
                  <button
                    type="button"
                    data-testid="complete-switch-teach"
                    onClick={() => onSwitchMode("TEACH_BACK")}
                    className="btn-tactile justify-center rounded-lg bg-[#DDD6FE] px-3 py-2 font-mono text-[11px] font-bold text-[#18181B]"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>Try 2.3 Teach It Back</span>
                  </button>
                ) : null}

                {onReplayLecture ? (
                  <button
                    type="button"
                    data-testid="complete-replay-lecture"
                    onClick={onReplayLecture}
                    className="btn-tactile justify-center rounded-lg bg-[#FAF6EE] px-3 py-2 font-mono text-[11px] font-bold text-[#18181B]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Replay Lecture</span>
                  </button>
                ) : null}

                {onOpenOverview ? (
                  <button
                    type="button"
                    data-testid="complete-birds-eye"
                    onClick={onOpenOverview}
                    className="btn-tactile justify-center rounded-lg bg-[#F4D37B] px-3 py-2 font-mono text-[11px] font-bold text-[#18181B]"
                  >
                    <MapIcon className="h-3.5 w-3.5" />
                    <span>View Bird&apos;s-Eye Map</span>
                  </button>
                ) : null}
              </div>
            </div>
          ) : null}
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
