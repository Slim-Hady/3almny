"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  ArrowRight,
  Award,
  Check,
  Lightbulb,
  Mic,
  MicOff,
  Play,
  RotateCcw,
  Send,
  Sparkles,
  X,
} from "lucide-react";
import { AlmyPixelSprite } from "@/components/mascot/AlmyMascot";
import { AlmyInlineLoader } from "@/components/mascot/AlmyPixelLoader";
import {
  isSttSupported,
  startVoiceDictation,
  type DictationHandle,
} from "@/lib/excalidraw/speech";
import type {
  ExcalidrawGradeResult,
  ExcalidrawQaEntry,
  QuickPopCheck,
} from "@/lib/excalidraw/types";

export type AlmyPopupState =
  | { kind: "none" }
  | {
      kind: "pop_check";
      topicNumber: number;
      topicTitle: string;
      check: QuickPopCheck;
      hasNextTopic: boolean;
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
    };

export interface AlmyTutorPopupProps {
  popup: AlmyPopupState;
  onDismiss: () => void;
  onReplayTopic: () => void;
  onNextTopic: () => void;
  onOpenAskFromPopCheck: () => void;
  onSubmitQuestion: (question: string) => void;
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
          transition={{ duration: 0.95, ease: "easeOut" }}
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

export function AlmyTutorPopup({
  popup,
  onDismiss,
  onReplayTopic,
  onNextTopic,
  onOpenAskFromPopCheck,
  onSubmitQuestion,
  onResumeLesson,
  onRetryGrade,
}: AlmyTutorPopupProps) {
  const prefersReduced = useReducedMotion();

  // Mid-lesson Brain-Check state
  const [selectedOption, setSelectedOption] = useState<0 | 1 | null>(null);

  // Pause & Ask state
  const [questionDraft, setQuestionDraft] = useState("");
  const [listening, setListening] = useState(false);
  const [micNote, setMicNote] = useState<string | null>(null);
  const [sttAvailable, setSttAvailable] = useState(false);
  const dictationRef = useRef<DictationHandle | null>(null);

  useEffect(() => {
    setSttAvailable(isSttSupported());
  }, []);

  // Reset local interactive state whenever popup kind/topic changes
  useEffect(() => {
    setSelectedOption(null);
    setMicNote(null);
    if (popup.kind !== "pause_and_ask") {
      dictationRef.current?.stop();
      dictationRef.current = null;
      setListening(false);
    } else if (!popup.asking && !popup.latestQa) {
      setQuestionDraft("");
    }
  }, [popup.kind, popup.kind === "pop_check" ? popup.topicNumber : 0]);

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

  const toggleMic = () => {
    if (listening) {
      stopMic();
      return;
    }
    setMicNote(null);
    const handle = startVoiceDictation({
      onStart: () => setListening(true),
      onInterim: (interim) => {
        setQuestionDraft((prev) => {
          const base = prev.replace(/\s*\[listening\.\.\.\]$/, "").trim();
          return base ? `${base} ${interim}` : interim;
        });
      },
      onFinal: (finalChunk) => {
        setQuestionDraft((prev) =>
          prev.trim() ? `${prev.trim()} ${finalChunk}` : finalChunk
        );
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
          className="pointer-events-auto absolute right-3 bottom-3 left-3 z-30 mx-auto max-h-[calc(100%-2rem)] w-auto max-w-lg overflow-y-auto sm:right-5 sm:bottom-5 sm:left-auto sm:w-[460px]"
        >
          {/* ---------------- 1. MID-LESSON BRAIN-CHECK POP-UP ---------------- */}
          {popup.kind === "pop_check" ? (
            <div className="relative rounded-[3px] border-2 border-[#18181B] bg-[#FFFDF8] p-4 shadow-[4px_4px_0px_#18181B]">
              {selectedOption !== null &&
              selectedOption === popup.check.correctIndex ? (
                <PixelConfettiBurst
                  triggerKey={`pop_${popup.topicNumber}_${selectedOption}`}
                />
              ) : null}

              {/* Retro RPG Window Header */}
              <div className="flex items-center justify-between gap-2 border-b-[1.5px] border-[#E8E0D0] pb-2">
                <div className="flex items-center gap-2">
                  <span className="flex h-6 w-6 items-center justify-center rounded-[3px] border-[1.5px] border-[#18181B] bg-[#E86F51] font-mono text-xs font-extrabold text-[#FFFDF8]">
                    !
                  </span>
                  <span className="font-mono text-[11px] font-bold tracking-wider text-[#18181B]">
                    QUICK BRAIN CHECK · TOPIC{" "}
                    {String(popup.topicNumber).padStart(2, "0")}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onDismiss}
                  aria-label="Skip quick brain check"
                  className="cursor-pointer rounded p-0.5 text-[#57534E] hover:bg-[#FAF6EE] hover:text-[#18181B]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-3 flex items-start gap-3">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border-2 border-[#18181B] bg-[#F4D37B]">
                  <AlmyPixelSprite
                    size={38}
                    mood={
                      selectedOption === null
                        ? "booped"
                        : selectedOption === popup.check.correctIndex
                          ? "cheering"
                          : "coffee"
                    }
                  />
                </div>
                <p className="font-display text-sm leading-snug font-bold text-[#18181B]">
                  <TypewriterText text={popup.check.question} />
                </p>
              </div>

              {/* 2-Option [A] / [B] Intuition Chips */}
              <div className="mt-3.5 grid gap-2">
                {popup.check.options.map((opt, idx) => {
                  const optIdx = idx as 0 | 1;
                  const chosen = selectedOption === optIdx;
                  const isCorrect = optIdx === popup.check.correctIndex;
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

              {/* Instant $0 Reaction */}
              {selectedOption !== null ? (
                <motion.div
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={`mt-3 rounded-lg border-[1.5px] border-[#18181B] p-2.5 text-xs leading-relaxed text-[#18181B] ${
                    selectedOption === popup.check.correctIndex
                      ? "bg-[#B8E0A8]/45"
                      : "bg-[#F4D37B]/45"
                  }`}
                >
                  {selectedOption === popup.check.correctIndex
                    ? popup.check.reactionRight
                    : popup.check.reactionWrong}
                </motion.div>
              ) : null}

              {/* Footer Actions */}
              <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#E8E0D0] pt-3">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={onReplayTopic}
                    className="cursor-pointer inline-flex items-center gap-1 rounded-md border border-[#D8CFC0] bg-[#FAF6EE] px-2.5 py-1.5 font-mono text-[11px] font-bold text-[#57534E] hover:border-[#18181B] hover:text-[#18181B]"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>Replay Topic</span>
                  </button>
                  <button
                    type="button"
                    onClick={onOpenAskFromPopCheck}
                    className="cursor-pointer inline-flex items-center gap-1 rounded-md border border-[#D8CFC0] bg-[#DDD6FE]/50 px-2.5 py-1.5 font-mono text-[11px] font-bold text-[#18181B] hover:border-[#18181B]"
                  >
                    <Mic className="h-3 w-3" />
                    <span>Ask 3almny</span>
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={onDismiss}
                    className="cursor-pointer px-2 py-1 font-mono text-[11px] font-bold text-[#57534E] hover:text-[#18181B]"
                  >
                    Skip
                  </button>
                  {popup.hasNextTopic ? (
                    <button
                      type="button"
                      data-testid="pop-check-next-topic"
                      onClick={onNextTopic}
                      className="btn-tactile rounded-md bg-[#B8E0A8] px-3 py-1.5 font-mono text-[11px] font-bold text-[#18181B]"
                    >
                      <span>Next Topic</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={onDismiss}
                      className="btn-tactile rounded-md bg-[#F4D37B] px-3 py-1.5 font-mono text-[11px] font-bold text-[#18181B]"
                    >
                      <span>Done!</span>
                    </button>
                  )}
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
                  onClick={onDismiss}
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
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setQuestionDraft("");
                        onSubmitQuestion("");
                      }}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={onDismiss}
                      className="cursor-pointer font-mono text-[11px] font-bold text-[#57534E] hover:text-[#18181B]"
                    >
                      Stay on Margin Note
                    </button>
                    <button
                      type="button"
                      data-testid="qa-resume-lesson"
                      onClick={onResumeLesson}
                      className="btn-tactile rounded-md bg-[#B8E0A8] px-3.5 py-1.5 font-mono text-xs font-bold text-[#18181B]"
                    >
                      <Play className="h-3.5 w-3.5 fill-current" />
                      <span>Resume Lesson</span>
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
                    placeholder="e.g. Why does this step work that way? What happens on an exam edge case?"
                    className="input-tactile resize-none text-xs"
                  />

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
                        onClick={toggleMic}
                        className={`btn-tactile rounded-md px-3 py-1.5 font-mono text-[11px] font-bold ${
                          listening
                            ? "bg-[#E86F51] text-[#FFFDF8]"
                            : "bg-[#FAF6EE] text-[#18181B]"
                        }`}
                      >
                        {listening ? (
                          <>
                            <MicOff className="h-3.5 w-3.5" />
                            <span>Listening... Tap to Stop</span>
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
                        onClick={onResumeLesson}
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
                      {popup.grade.mode === "TEACH_BACK"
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
                    <span>Keep Sketching</span>
                  </button>
                )}
              </div>
            </div>
          ) : null}
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
