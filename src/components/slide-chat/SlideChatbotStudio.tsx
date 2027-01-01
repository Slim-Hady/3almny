"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import {
  BookOpen,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Copy,
  Expand,
  ExternalLink,
  Focus,
  GripVertical,
  Lightbulb,
  MessageSquare,
  Mic,
  MicOff,
  Quote,
  ScrollText,
  Send,
  Shrink,
  Sigma,
  Sparkles,
  Square,
  Trash2,
  Volume2,
  X,
  ZoomIn,
} from "lucide-react";
import { AlmyPixelSprite } from "@/components/mascot/AlmyMascot";
import {
  AlmyInlineLoader,
  AlmyPixelDeskLoader,
  AlmySlideImage,
} from "@/components/mascot/AlmyPixelLoader";
import {
  MarkdownTableBlock,
  MathBlock,
  RichMathText,
} from "@/components/math/MathRenderer";
import {
  cancelTutorSpeech,
  getSavedTutorVoice,
  isSttSupported,
  speakTutorLine,
  startVoiceDictation,
  type DictationHandle,
  type SpeechController,
} from "@/lib/excalidraw/speech";
import type { SlideDetail } from "@/lib/lectures/types";
import {
  SLIDE_CHAT_MAX_HIGHLIGHT_CHARS,
  SLIDE_CHAT_MAX_MESSAGE_CHARS,
  type SendSlideChatRequest,
  type SlideChatMessageDto,
  type SlideChatScope,
} from "@/lib/slide-chat/types";

export interface SlideChatbotStudioProps {
  lectureId: string;
  lectureTitle: string;
  slides: SlideDetail[];
  pdfUrl: string | null;
  lectureReady: boolean;
  isPreparing: boolean;
  isDemoMode: boolean;
  messages: SlideChatMessageDto[];
  loadingHistory: boolean;
  sending: boolean;
  suggestedFollowUps: string[];
  error: string | null;
  onSendMessage: (req: SendSlideChatRequest) => Promise<void>;
  onClearChat: () => Promise<void>;
  onSwitchToSlides: () => void;
}

type ReaderViewMode = "scroll" | "single";
type ZoomLevel = 1 | 1.15 | 1.35;

interface AttachedHighlight {
  text: string;
  slideNumber: number;
}

interface FloatingAskPill {
  text: string;
  slideNumber: number;
  top: number;
  left: number;
}

function stripMarkdownForSpeech(raw: string): string {
  return raw
    // Replace fenced code blocks with a brief spoken cue
    .replace(/```[\s\S]*?```/g, ". See the code example on screen. ")
    // Replace display math blocks cleanly
    .replace(/\$\$[\s\S]+?\$\$/g, " equation ")
    .replace(/\\\[[\s\S]+?\\\]/g, " equation ")
    // Unwrap inline math delimiters
    .replace(/\\\(([\s\S]+?)\\\)/g, "$1")
    .replace(/\$([^$\n]+)\$/g, "$1")
    // Convert markdown links [label](url) -> label
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    // Remove markdown table separator rows & clean table pipes into natural pauses
    .replace(/^\|?[\s:-]+(\|[\s:-]+)+\|?$/gm, " ")
    .replace(/\|/g, ", ")
    // Strip markdown heading hashes, list markers, blockquote arrows, and emphasis tokens
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/^\s*>\s?/gm, "")
    .replace(/^\s*(?:[-•*]|\d+[.)])\s+/gm, "")
    .replace(/(\*\*\*|\*\*|__|~~|[*_`])/g, "")
    // Turn line breaks into sentence pauses
    .replace(/\n+/g, ". ")
    .replace(/\.\s*\./g, ".")
    .replace(/\s+/g, " ")
    .trim();
}

function buildAdaptiveQuickPrompts(slide: SlideDetail | undefined): string[] {
  const num = slide?.slideNumber ?? 1;
  const prompts: string[] = [
    `Explain Slide ${num} in simple English`,
  ];

  if (slide && slide.equationsLatex.length > 0) {
    prompts.push(`Walk through the equation on Slide ${num}`);
  }
  if (slide && slide.diagramDescription.trim().length > 0) {
    prompts.push(`What does the diagram on Slide ${num} show?`);
  }
  prompts.push(`What exam question could come from Slide ${num}?`);

  if (prompts.length < 4) {
    prompts.push(`Give me a real-world analogy for Slide ${num}`);
  }
  return prompts.slice(0, 4);
}

/**
 * Clean, selectable lecture slide card rendered when no PNG exists (demo/text decks).
 */
function TextSlideVisual({ slide }: { slide: SlideDetail }) {
  const lines = useMemo(
    () =>
      slide.rawText
        .split(/\n+/)
        .map((line) => line.trim())
        .filter(Boolean),
    [slide.rawText]
  );

  const titleLine = (lines[0] ?? `Slide ${slide.slideNumber}`).replace(
    /\*\*/g,
    ""
  );
  const bodyLines = lines.slice(1);

  return (
    <div className="overflow-hidden rounded-xl border-2 border-[#18181B] bg-[#FAF6EE] shadow-[2px_2px_0px_#18181B]">
      <div className="flex items-center justify-between gap-2 border-b-2 border-[#18181B] bg-[#232326] px-4 py-3">
        <div className="flex min-w-0 items-center gap-2">
          <span className="shrink-0 rounded-[4px] border border-[#18181B] bg-[#F4D37B] px-2 py-0.5 font-mono text-[10px] font-bold text-[#18181B]">
            SLIDE {slide.slideNumber}
          </span>
          <h4 className="font-display truncate text-sm font-bold text-[#FAF6EE] sm:text-base">
            {titleLine}
          </h4>
        </div>
      </div>

      <div className="select-text space-y-3 p-4 sm:p-5">
        {bodyLines.length > 0 ? (
          <div className="space-y-2">
            {bodyLines.map((line, idx) => (
              <div
                key={idx}
                className="flex items-start gap-2.5 text-sm leading-relaxed text-[#18181B]"
              >
                <span
                  aria-hidden="true"
                  className="mt-2 h-1.5 w-1.5 shrink-0 rounded-[2px] bg-[#E86F51]"
                />
                <div className="min-w-0 flex-1 [&_p]:text-[13.5px]">
                  <RichMathText text={line} />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs leading-relaxed text-[#57534E]">
            {slide.diagramDescription || "Lecture visual slide."}
          </p>
        )}

        {slide.equationsLatex.length > 0 ? (
          <div className="space-y-2 pt-1">
            {slide.equationsLatex.map((eq, idx) => (
              <MathBlock
                key={idx}
                latex={eq}
                className="border-[1.5px] border-[#18181B]/25 bg-[#FFFDF8]"
              />
            ))}
          </div>
        ) : null}

        {slide.tablesMarkdown.length > 0 ? (
          <div className="space-y-2 pt-1">
            {slide.tablesMarkdown.map((md, idx) => (
              <MarkdownTableBlock key={idx} markdown={md} />
            ))}
          </div>
        ) : null}

        {slide.diagramDescription.trim() ? (
          <div className="rounded-lg border border-[#18181B]/25 bg-[#F3F0FF] px-3 py-2 text-xs leading-relaxed text-[#18181B]">
            <span className="font-mono text-[10px] font-bold uppercase tracking-wide text-[#18181B]">
              Diagram Note:{" "}
            </span>
            <RichMathText text={slide.diagramDescription} />
          </div>
        ) : null}
      </div>
    </div>
  );
}

export function SlideChatbotStudio({
  lectureId,
  lectureTitle,
  slides,
  pdfUrl,
  lectureReady,
  isPreparing,
  isDemoMode,
  messages,
  loadingHistory,
  sending,
  suggestedFollowUps,
  error,
  onSendMessage,
  onClearChat,
  onSwitchToSlides,
}: SlideChatbotStudioProps) {
  const orderedSlides = useMemo(
    () => [...slides].sort((a, b) => a.slideNumber - b.slideNumber),
    [slides]
  );

  const firstSlideNumber = orderedSlides[0]?.slideNumber ?? 1;

  const [viewMode, setViewMode] = useState<ReaderViewMode>("scroll");
  const [activeSlideNumber, setActiveSlideNumber] =
    useState<number>(firstSlideNumber);
  const [zoomScale, setZoomScale] = useState<ZoomLevel>(1);
  const [splitPercent, setSplitPercent] = useState<number>(52);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [mobilePane, setMobilePane] = useState<"slides" | "chat">("slides");

  const [scope, setScope] = useState<SlideChatScope>("slide");
  const [draft, setDraft] = useState<string>("");
  const [attachedHighlight, setAttachedHighlight] =
    useState<AttachedHighlight | null>(null);
  const [floatingPill, setFloatingPill] = useState<FloatingAskPill | null>(
    null
  );
  const [expandedTextSlides, setExpandedTextSlides] = useState<
    Record<number, boolean>
  >({});
  const [spotlightSlideNumber, setSpotlightSlideNumber] = useState<
    number | null
  >(null);
  const [showQuickIdeas, setShowQuickIdeas] = useState<boolean>(false);
  const [confirmClear, setConfirmClear] = useState<boolean>(false);
  const [clearing, setClearing] = useState<boolean>(false);

  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);
  const [preparingSpeechMsgId, setPreparingSpeechMsgId] = useState<string | null>(
    null
  );
  const [speechNotice, setSpeechNotice] = useState<string | null>(null);

  const [sttSupported, setSttSupported] = useState<boolean>(false);
  const [listening, setListening] = useState<boolean>(false);
  const [micError, setMicError] = useState<string | null>(null);
  const [isDraggingSplit, setIsDraggingSplit] = useState<boolean>(false);
  const hasRestoredSlideRef = useRef(false);
  const lastPersistedSlideRef = useRef<number | null>(null);

  const splitContainerRef = useRef<HTMLDivElement | null>(null);
  const readerPaneRef = useRef<HTMLDivElement | null>(null);
  const readerScrollRef = useRef<HTMLDivElement | null>(null);
  const slideElRefs = useRef<Map<number, HTMLElement>>(new Map());
  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const suppressObserverUntilRef = useRef<number>(0);
  const spotlightTimerRef = useRef<number | null>(null);
  const speechControllerRef = useRef<SpeechController | null>(null);
  const dictationRef = useRef<DictationHandle | null>(null);

  // Sync activeSlideNumber if slides array changes
  useEffect(() => {
    if (orderedSlides.length === 0) return;
    const exists = orderedSlides.some(
      (s) => s.slideNumber === activeSlideNumber
    );
    if (!exists) {
      setActiveSlideNumber(orderedSlides[0].slideNumber);
    }
  }, [activeSlideNumber, orderedSlides]);

  // Restore the last slide this student was viewing in Slide Chat.
  // Priority: localStorage (last viewed) -> last chat message's slide -> first slide.
  useEffect(() => {
    if (hasRestoredSlideRef.current) return;
    if (loadingHistory || orderedSlides.length === 0) return;

    let restored: number | null = null;
    try {
      const raw = window.localStorage.getItem(
        `3almny:slide-chat:last-slide:${lectureId}`
      );
      const parsed = Number(raw);
      if (
        Number.isInteger(parsed) &&
        orderedSlides.some((s) => s.slideNumber === parsed)
      ) {
        restored = parsed;
      }
    } catch {
      // Ignore storage restrictions
    }

    if (restored === null) {
      const lastMessage = [...messages]
        .reverse()
        .find((m) =>
          orderedSlides.some((s) => s.slideNumber === m.activeSlideNumber)
        );
      if (lastMessage) restored = lastMessage.activeSlideNumber;
    }

    if (restored !== null) {
      setActiveSlideNumber(restored);
      // Prevent the scroll observer from immediately resetting activeSlide to
      // the first slide before the restored slide scrolls into view.
      suppressObserverUntilRef.current = Date.now() + 1200;
      window.requestAnimationFrame(() => {
        const el = slideElRefs.current.get(restored);
        if (el) {
          el.scrollIntoView({ block: "start" });
        }
      });
    }
    // Keep the pre-restore value here so the persist effect skips this commit;
    // the next render (with the restored slide) writes the correct value.
    lastPersistedSlideRef.current = activeSlideNumber;
    hasRestoredSlideRef.current = true;
  }, [activeSlideNumber, lectureId, loadingHistory, messages, orderedSlides]);

  // Persist slide changes so leaving the tab/page and returning restores them.
  useEffect(() => {
    if (!hasRestoredSlideRef.current || orderedSlides.length === 0) return;
    if (lastPersistedSlideRef.current === activeSlideNumber) return;
    try {
      window.localStorage.setItem(
        `3almny:slide-chat:last-slide:${lectureId}`,
        String(activeSlideNumber)
      );
      lastPersistedSlideRef.current = activeSlideNumber;
    } catch {
      // Ignore storage restrictions
    }
  }, [activeSlideNumber, lectureId, orderedSlides.length]);

  // Detect Web Speech STT support on mount
  useEffect(() => {
    setSttSupported(isSttSupported());
  }, []);

  // Cleanup audio, dictation, and timers on unmount
  useEffect(() => {
    return () => {
      speechControllerRef.current?.stop();
      cancelTutorSpeech();
      dictationRef.current?.abort();
      if (spotlightTimerRef.current !== null) {
        window.clearTimeout(spotlightTimerRef.current);
      }
    };
  }, []);

  // Auto-scroll chat stream when new messages arrive or sending starts
  useEffect(() => {
    const el = chatScrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [messages.length, sending]);

  // IntersectionObserver for Continuous Scroll automatic active slide tracking
  useEffect(() => {
    if (viewMode !== "scroll" || orderedSlides.length === 0) return;
    const root = readerScrollRef.current;
    if (!root || typeof IntersectionObserver === "undefined") return;

    const ratios = new Map<number, number>();

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const numAttr = (entry.target as HTMLElement).dataset.slideNumber;
          const slideNum = numAttr ? Number(numAttr) : NaN;
          if (!Number.isFinite(slideNum)) continue;
          ratios.set(slideNum, entry.isIntersecting ? entry.intersectionRatio : 0);
        }

        if (Date.now() < suppressObserverUntilRef.current) return;

        let bestSlide: number | null = null;
        let bestRatio = 0;
        for (const [num, ratio] of ratios.entries()) {
          if (ratio > bestRatio) {
            bestRatio = ratio;
            bestSlide = num;
          }
        }
        if (bestSlide !== null && bestRatio >= 0.35) {
          setActiveSlideNumber(bestSlide);
        }
      },
      {
        root,
        threshold: [0.35, 0.6],
      }
    );

    for (const slide of orderedSlides) {
      const node = slideElRefs.current.get(slide.slideNumber);
      if (node) observer.observe(node);
    }

    return () => observer.disconnect();
  }, [orderedSlides, viewMode, mobilePane, isFullscreen]);

  // Keyboard navigation in Single Slide mode + Escape to exit fullscreen
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      const isTypingField =
        target &&
        (target.tagName === "TEXTAREA" ||
          target.tagName === "INPUT" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);

      if (e.key === "Escape" && isFullscreen && !isTypingField) {
        setIsFullscreen(false);
        return;
      }

      if (viewMode !== "single" || isTypingField || orderedSlides.length <= 1) {
        return;
      }

      const idx = orderedSlides.findIndex(
        (s) => s.slideNumber === activeSlideNumber
      );
      if (idx === -1) return;

      if (e.key === "ArrowLeft" && idx > 0) {
        e.preventDefault();
        setActiveSlideNumber(orderedSlides[idx - 1].slideNumber);
      } else if (e.key === "ArrowRight" && idx < orderedSlides.length - 1) {
        e.preventDefault();
        setActiveSlideNumber(orderedSlides[idx + 1].slideNumber);
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeSlideNumber, isFullscreen, orderedSlides, viewMode]);

  // Draggable vertical split divider on desktop
  useEffect(() => {
    if (!isDraggingSplit) return;

    function onPointerMove(e: PointerEvent) {
      const container = splitContainerRef.current;
      if (!container) return;
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0) return;
      const pct = ((e.clientX - rect.left) / rect.width) * 100;
      const clamped = Math.min(68, Math.max(34, Math.round(pct)));
      setSplitPercent(clamped);
    }

    function onPointerUp() {
      setIsDraggingSplit(false);
    }

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
    };
  }, [isDraggingSplit]);

  const jumpToSlide = useCallback(
    (slideNumber: number, withSpotlight = false) => {
      setActiveSlideNumber(slideNumber);
      setFloatingPill(null);

      if (withSpotlight) {
        setMobilePane("slides");
        setSpotlightSlideNumber(slideNumber);
        if (spotlightTimerRef.current !== null) {
          window.clearTimeout(spotlightTimerRef.current);
        }
        spotlightTimerRef.current = window.setTimeout(() => {
          setSpotlightSlideNumber(null);
          spotlightTimerRef.current = null;
        }, 1600);
      }

      if (viewMode === "scroll") {
        suppressObserverUntilRef.current = Date.now() + 750;
        // Wait a tick in case mobile pane just switched to slides
        window.requestAnimationFrame(() => {
          const el = slideElRefs.current.get(slideNumber);
          if (el) {
            el.scrollIntoView({ behavior: "smooth", block: "start" });
          }
        });
      }
    },
    [viewMode]
  );

  // Detect highlighted text inside slide reader -> show floating Ask pill
  const handleReaderSelection = useCallback(() => {
    const selection = window.getSelection();
    if (!selection || selection.isCollapsed) {
      setFloatingPill(null);
      return;
    }

    const selectedText = selection.toString().trim();
    if (selectedText.length < 4) {
      setFloatingPill(null);
      return;
    }

    const anchorNode = selection.anchorNode;
    const anchorEl =
      anchorNode instanceof HTMLElement
        ? anchorNode
        : anchorNode?.parentElement ?? null;
    const slideCard = anchorEl?.closest<HTMLElement>("[data-slide-number]");
    const paneEl = readerPaneRef.current;

    if (!slideCard || !paneEl || !paneEl.contains(slideCard)) {
      setFloatingPill(null);
      return;
    }

    const slideNum = Number(slideCard.dataset.slideNumber);
    if (!Number.isFinite(slideNum)) {
      setFloatingPill(null);
      return;
    }

    try {
      const range = selection.getRangeAt(0);
      const rangeRect = range.getBoundingClientRect();
      const paneRect = paneEl.getBoundingClientRect();

      const rawTop = rangeRect.top - paneRect.top - 46;
      const clampedTop = Math.max(8, Math.min(paneRect.height - 48, rawTop));
      const rawLeft =
        rangeRect.left - paneRect.left + rangeRect.width / 2;
      const clampedLeft = Math.max(
        115,
        Math.min(paneRect.width - 115, rawLeft)
      );

      setFloatingPill({
        text: selectedText.slice(0, SLIDE_CHAT_MAX_HIGHLIGHT_CHARS),
        slideNumber: slideNum,
        top: clampedTop,
        left: clampedLeft,
      });
    } catch {
      setFloatingPill(null);
    }
  }, []);

  const handleAttachFloatingHighlight = useCallback(() => {
    if (!floatingPill) return;
    setAttachedHighlight({
      text: floatingPill.text,
      slideNumber: floatingPill.slideNumber,
    });
    setActiveSlideNumber(floatingPill.slideNumber);
    setScope("slide");
    setFloatingPill(null);
    setMobilePane("chat");
    window.getSelection()?.removeAllRanges();
    window.requestAnimationFrame(() => {
      textareaRef.current?.focus();
    });
  }, [floatingPill]);

  const handleSend = useCallback(
    async (override?: {
      message?: string;
      slideNumber?: number;
      scopeOverride?: SlideChatScope;
    }) => {
      if (sending) return;
      const text = (override?.message ?? draft).trim();
      if (!text) return;

      const targetSlide =
        override?.slideNumber ??
        attachedHighlight?.slideNumber ??
        activeSlideNumber;
      const targetScope = override?.scopeOverride ?? scope;
      const highlightToSend = override?.message
        ? null
        : attachedHighlight?.text ?? null;

      if (!override?.message) {
        setDraft("");
        setAttachedHighlight(null);
      }
      setShowQuickIdeas(false);
      setMobilePane("chat");

      await onSendMessage({
        message: text.slice(0, SLIDE_CHAT_MAX_MESSAGE_CHARS),
        activeSlideNumber: targetSlide,
        highlightedText: highlightToSend,
        scope: targetScope,
      });
    },
    [activeSlideNumber, attachedHighlight, draft, onSendMessage, scope, sending]
  );

  const handleTextareaKeyDown = useCallback(
    (e: ReactKeyboardEvent<HTMLTextAreaElement>) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        void handleSend();
      }
    },
    [handleSend]
  );

  const handleToggleSpeech = useCallback(
    (msg: SlideChatMessageDto) => {
      setSpeechNotice(null);
      if (speakingMsgId === msg.id || preparingSpeechMsgId === msg.id) {
        speechControllerRef.current?.stop();
        cancelTutorSpeech();
        setSpeakingMsgId(null);
        setPreparingSpeechMsgId(null);
        return;
      }

      speechControllerRef.current?.stop();
      setSpeakingMsgId(msg.id);
      setPreparingSpeechMsgId(null);

      const cleanText = stripMarkdownForSpeech(msg.content);
      speechControllerRef.current = speakTutorLine({
        text: cleanText,
        voice: getSavedTutorVoice(),
        onLoadingStart: () => {
          setPreparingSpeechMsgId(msg.id);
        },
        onStart: () => {
          setPreparingSpeechMsgId((current) =>
            current === msg.id ? null : current
          );
          setSpeakingMsgId(msg.id);
        },
        onError: (friendlyMsg) => {
          setPreparingSpeechMsgId((current) =>
            current === msg.id ? null : current
          );
          setSpeakingMsgId((current) => (current === msg.id ? null : current));
          setSpeechNotice(friendlyMsg);
        },
        onEnd: () => {
          setPreparingSpeechMsgId((current) =>
            current === msg.id ? null : current
          );
          setSpeakingMsgId((current) => (current === msg.id ? null : current));
        },
      });
    },
    [preparingSpeechMsgId, speakingMsgId]
  );

  const handleCopyMessage = useCallback((msg: SlideChatMessageDto) => {
    if (typeof navigator === "undefined" || !navigator.clipboard) return;
    void navigator.clipboard.writeText(msg.content).then(() => {
      setCopiedMsgId(msg.id);
      window.setTimeout(() => {
        setCopiedMsgId((current) => (current === msg.id ? null : current));
      }, 1800);
    });
  }, []);

  const handleToggleMic = useCallback(() => {
    if (listening) {
      dictationRef.current?.stop();
      dictationRef.current = null;
      setListening(false);
      return;
    }

    setMicError(null);
    const handle = startVoiceDictation({
      onStart: () => setListening(true),
      onFinal: (spoken) => {
        setDraft((prev) => {
          const joined = prev.trim() ? `${prev.trim()} ${spoken}` : spoken;
          return joined.slice(0, SLIDE_CHAT_MAX_MESSAGE_CHARS);
        });
      },
      onError: (friendlyMsg) => {
        setMicError(friendlyMsg);
        setListening(false);
      },
      onEnd: () => {
        setListening(false);
        dictationRef.current = null;
      },
    });
    dictationRef.current = handle;
  }, [listening]);

  const handleConfirmClear = useCallback(async () => {
    if (clearing) return;
    setClearing(true);
    try {
      speechControllerRef.current?.stop();
      cancelTutorSpeech();
      setSpeakingMsgId(null);
      await onClearChat();
      setConfirmClear(false);
    } finally {
      setClearing(false);
    }
  }, [clearing, onClearChat]);

  const activeSlideObj = useMemo(
    () =>
      orderedSlides.find((s) => s.slideNumber === activeSlideNumber) ??
      orderedSlides[0],
    [activeSlideNumber, orderedSlides]
  );

  const activeSlideIdx = useMemo(
    () =>
      orderedSlides.findIndex((s) => s.slideNumber === activeSlideNumber),
    [activeSlideNumber, orderedSlides]
  );

  const adaptivePrompts = useMemo(
    () => buildAdaptiveQuickPrompts(activeSlideObj),
    [activeSlideObj]
  );

  const totalSlides = Math.max(
    orderedSlides.length,
    orderedSlides[orderedSlides.length - 1]?.slideNumber ?? 0
  );

  // 1. Preparing / Lecture not ready
  if (isPreparing || !lectureReady) {
    return (
      <section className="mt-5">
        <AlmyPixelDeskLoader
          title="Preparing your lecture slides first..."
          sentence="Once your slides finish preparing, you can read them side-by-side with 3almny!"
        />
      </section>
    );
  }

  // 2. Empty deck fallback
  if (totalSlides === 0) {
    return (
      <section className="card-brutal mt-5 rounded-2xl p-6 text-center">
        <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-xl border-2 border-[#18181B] bg-[#F4D37B]">
          <AlmyPixelSprite size={40} mood="coffee" />
        </div>
        <h2 className="font-display text-lg font-bold text-[#18181B]">
          No slides available for this lecture yet
        </h2>
        <button
          type="button"
          onClick={onSwitchToSlides}
          className="btn-tactile mt-4 rounded-lg bg-[#FAF6EE] px-4 py-2 font-mono text-xs font-bold text-[#18181B]"
        >
          Back to Slides
        </button>
      </section>
    );
  }

  const renderSlideCard = (slide: SlideDetail) => {
    const isActive = slide.slideNumber === activeSlideNumber;
    const isSpotlight = slide.slideNumber === spotlightSlideNumber;
    const hasImage = Boolean(slide.imageUrl);
    const hasTextOrNotes =
      Boolean(slide.rawText.trim()) ||
      slide.equationsLatex.length > 0 ||
      slide.tablesMarkdown.length > 0 ||
      Boolean(slide.diagramDescription.trim());
    const isTextDrawerOpen = Boolean(expandedTextSlides[slide.slideNumber]);

    return (
      <article
        key={slide.id}
        ref={(node) => {
          if (node) {
            slideElRefs.current.set(slide.slideNumber, node);
          } else {
            slideElRefs.current.delete(slide.slideNumber);
          }
        }}
        data-testid={`chat-slide-item-${slide.slideNumber}`}
        data-slide-number={slide.slideNumber}
        className={`scroll-mt-3 rounded-2xl border-2 bg-[#FFFDF8] transition-all ${
          isSpotlight
            ? "border-[#E86F51] shadow-[0_0_0_4px_rgba(232,111,81,0.35),4px_4px_0px_#E86F51]"
            : isActive
              ? "border-[#18181B] shadow-[4px_4px_0px_#18181B]"
              : "border-[#18181B]/45 shadow-[2px_2px_0px_rgba(24,24,27,0.35)]"
        }`}
      >
        {/* Slide Card Top Action Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b-[1.5px] border-[#E8E0D0] bg-[#FAF6EE] px-3.5 py-2.5 rounded-t-[14px]">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`rounded-md border-[1.5px] border-[#18181B] px-2 py-0.5 font-mono text-[11px] font-bold text-[#18181B] ${
                isActive ? "bg-[#F4D37B]" : "bg-[#FFFDF8]"
              }`}
            >
              Slide {slide.slideNumber}
            </span>
            <span className="rounded-full border border-[#D8CFC0] bg-[#FFFDF8] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#57534E]">
              {slide.slideCategory === "logistics" ? "Intro" : "Study Slide"}
            </span>
          </div>

          {/* 1-Click Study Micro-Actions */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setActiveSlideNumber(slide.slideNumber);
                setScope("slide");
                setMobilePane("chat");
                window.requestAnimationFrame(() => textareaRef.current?.focus());
              }}
              className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[#18181B] bg-[#FFFDF8] px-2 py-1 font-mono text-[10px] font-bold text-[#18181B] transition-colors hover:bg-[#F4D37B]"
              title={`Focus chat on Slide ${slide.slideNumber}`}
            >
              <Focus className="h-3 w-3 text-[#E86F51]" />
              <span>Focus Chat Here</span>
            </button>

            {slide.diagramDescription.trim() ? (
              <button
                type="button"
                disabled={sending}
                onClick={() =>
                  void handleSend({
                    message: `Walk me through the diagram on Slide ${slide.slideNumber} step-by-step.`,
                    slideNumber: slide.slideNumber,
                    scopeOverride: "slide",
                  })
                }
                className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[#18181B] bg-[#DDD6FE] px-2 py-1 font-mono text-[10px] font-bold text-[#18181B] transition-transform hover:-translate-y-0.5 disabled:opacity-50"
              >
                <Sparkles className="h-3 w-3" />
                <span>Explain Diagram</span>
              </button>
            ) : null}

            {slide.equationsLatex.length > 0 ? (
              <button
                type="button"
                disabled={sending}
                onClick={() =>
                  void handleSend({
                    message: `Break down the math equation on Slide ${slide.slideNumber} and explain what every symbol means.`,
                    slideNumber: slide.slideNumber,
                    scopeOverride: "slide",
                  })
                }
                className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[#18181B] bg-[#F4D37B] px-2 py-1 font-mono text-[10px] font-bold text-[#18181B] transition-transform hover:-translate-y-0.5 disabled:opacity-50"
              >
                <Sigma className="h-3 w-3" />
                <span>Explain Math</span>
              </button>
            ) : null}
          </div>
        </div>

        {/* High-Clarity Slide Visual (Zoomable inside container) */}
        <div className="p-3 sm:p-4">
          <div className="overflow-x-auto">
            <div
              style={{
                width:
                  zoomScale === 1 ? "100%" : `${Math.round(zoomScale * 100)}%`,
              }}
            >
              {hasImage && slide.imageUrl ? (
                <div className="[&_img]:max-h-none">
                  <AlmySlideImage
                    src={slide.imageUrl}
                    slideNumber={slide.slideNumber}
                    loadingSentence={`Rendering Slide ${slide.slideNumber}...`}
                  />
                </div>
              ) : (
                <TextSlideVisual slide={slide} />
              )}
            </div>
          </div>

          {/* Selectable Text & Notes Drawer on Image Slides */}
          {hasImage && hasTextOrNotes ? (
            <div className="mt-3">
              <button
                type="button"
                onClick={() =>
                  setExpandedTextSlides((prev) => ({
                    ...prev,
                    [slide.slideNumber]: !prev[slide.slideNumber],
                  }))
                }
                aria-expanded={isTextDrawerOpen}
                className="flex w-full cursor-pointer items-center justify-between rounded-lg border border-[#D8CFC0] bg-[#FAF6EE] px-3 py-2 font-mono text-[11px] font-bold text-[#18181B] transition-colors hover:border-[#18181B]"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Quote className="h-3.5 w-3.5 text-[#E86F51]" />
                  <span>
                    {isTextDrawerOpen
                      ? "Hide Selectable Text & Equations"
                      : "Show Selectable Text & Equations (highlight any line to ask)"}
                  </span>
                </span>
                {isTextDrawerOpen ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
              </button>

              {isTextDrawerOpen ? (
                <div className="mt-2 select-text space-y-2.5 rounded-xl border border-[#D8CFC0] bg-[#FAF6EE]/80 p-3.5">
                  {slide.rawText.trim() ? (
                    <div className="[&_p]:text-[13px]">
                      <RichMathText text={slide.rawText} />
                    </div>
                  ) : null}

                  {slide.equationsLatex.length > 0 ? (
                    <div className="space-y-1.5">
                      {slide.equationsLatex.map((eq, idx) => (
                        <MathBlock
                          key={idx}
                          latex={eq}
                          className="bg-[#FFFDF8]"
                        />
                      ))}
                    </div>
                  ) : null}

                  {slide.tablesMarkdown.length > 0 ? (
                    <div className="space-y-1.5">
                      {slide.tablesMarkdown.map((md, idx) => (
                        <MarkdownTableBlock key={idx} markdown={md} />
                      ))}
                    </div>
                  ) : null}

                  {slide.diagramDescription.trim() ? (
                    <p className="rounded-md border border-[#18181B]/20 bg-[#F3F0FF] px-2.5 py-1.5 text-xs text-[#18181B]">
                      <strong className="font-mono text-[10px] uppercase">
                        Diagram:{" "}
                      </strong>
                      {slide.diagramDescription}
                    </p>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      </article>
    );
  };

  const splitStyle = {
    "--desk-split": `${splitPercent}%`,
  } as CSSProperties;

  return (
    <section
      data-testid="slide-chatbot-studio"
      className={
        isFullscreen
          ? "fixed inset-0 z-[80] flex flex-col bg-[#FAF6EE] p-2.5 sm:p-4"
          : "mb-16 mt-5 flex flex-col"
      }
    >
      {/* TOP STUDY DESK TOOLBAR */}
      <div className="card-brutal mb-3 flex flex-col gap-2.5 rounded-2xl bg-[#FFFDF8] p-3 sm:p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          {/* Left Controls: View Toggle, Slide Jump, Zoom, Original PDF */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Continuous Scroll vs Single Slide */}
            <div className="inline-flex rounded-lg border-2 border-[#18181B] bg-[#FAF6EE] p-0.5 shadow-[2px_2px_0px_#18181B]">
              <button
                type="button"
                data-testid="chat-view-scroll"
                aria-pressed={viewMode === "scroll"}
                onClick={() => setViewMode("scroll")}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1 font-mono text-[11px] font-bold transition-colors ${
                  viewMode === "scroll"
                    ? "bg-[#F4D37B] text-[#18181B]"
                    : "text-[#57534E] hover:text-[#18181B]"
                }`}
              >
                <ScrollText className="h-3.5 w-3.5" />
                <span>Continuous Scroll</span>
              </button>
              <button
                type="button"
                data-testid="chat-view-single"
                aria-pressed={viewMode === "single"}
                onClick={() => setViewMode("single")}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1 font-mono text-[11px] font-bold transition-colors ${
                  viewMode === "single"
                    ? "bg-[#B8E0A8] text-[#18181B]"
                    : "text-[#57534E] hover:text-[#18181B]"
                }`}
              >
                <BookOpen className="h-3.5 w-3.5" />
                <span>Single Slide</span>
              </button>
            </div>

            {/* Quick Slide Jump Dropdown */}
            <label className="inline-flex items-center gap-1.5 rounded-lg border-[1.5px] border-[#18181B] bg-[#FFFDF8] px-2.5 py-1 font-mono text-[11px] font-bold text-[#18181B]">
              <span className="sr-only">Jump to slide</span>
              <select
                aria-label="Jump to slide"
                value={activeSlideNumber}
                onChange={(e) => jumpToSlide(Number(e.target.value), false)}
                className="cursor-pointer bg-transparent font-mono text-[11px] font-bold text-[#18181B] focus:outline-none"
              >
                {orderedSlides.map((s) => (
                  <option key={s.id} value={s.slideNumber}>
                    Slide {s.slideNumber} / {totalSlides}
                  </option>
                ))}
              </select>
            </label>

            {/* Zoom Selector */}
            <div className="inline-flex items-center rounded-lg border-[1.5px] border-[#18181B] bg-[#FAF6EE] p-0.5">
              <ZoomIn className="mx-1.5 h-3.5 w-3.5 text-[#57534E]" />
              {([1, 1.15, 1.35] as const).map((level) => (
                <button
                  key={level}
                  type="button"
                  aria-pressed={zoomScale === level}
                  onClick={() => setZoomScale(level)}
                  className={`cursor-pointer rounded px-2 py-0.5 font-mono text-[10px] font-bold transition-colors ${
                    zoomScale === level
                      ? "bg-[#18181B] text-[#FAF6EE]"
                      : "text-[#57534E] hover:text-[#18181B]"
                  }`}
                >
                  {level === 1 ? "Fit" : `${Math.round(level * 100)}%`}
                </button>
              ))}
            </div>

            {pdfUrl ? (
              <a
                href={pdfUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-lg border-[1.5px] border-[#18181B] bg-[#FFFDF8] px-2.5 py-1 font-mono text-[11px] font-bold text-[#18181B] transition-colors hover:bg-[#FAF6EE]"
              >
                <ExternalLink className="h-3 w-3 text-[#E86F51]" />
                <span className="hidden sm:inline">Open Original PDF</span>
                <span className="sm:hidden">PDF</span>
              </a>
            ) : null}
          </div>

          {/* Right Controls: Split Ratio Pills (desktop) + Fullscreen Toggle */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="hidden items-center rounded-lg border-[1.5px] border-[#18181B] bg-[#FAF6EE] p-0.5 lg:inline-flex">
              {[
                { label: "50/50", value: 50 },
                { label: "Wide Slides", value: 62 },
                { label: "Wide Chat", value: 38 },
              ].map((preset) => {
                const isSelected = Math.abs(splitPercent - preset.value) <= 3;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setSplitPercent(preset.value)}
                    className={`cursor-pointer rounded px-2 py-0.5 font-mono text-[10px] font-bold transition-colors ${
                      isSelected
                        ? "bg-[#18181B] text-[#FAF6EE]"
                        : "text-[#57534E] hover:text-[#18181B]"
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              data-testid="chat-fullscreen-toggle"
              onClick={() => setIsFullscreen((prev) => !prev)}
              className="btn-tactile rounded-lg bg-[#FFFDF8] px-2.5 py-1 font-mono text-[11px] font-bold text-[#18181B]"
              title={
                isFullscreen
                  ? "Exit Fullscreen Study Desk"
                  : "Enter Fullscreen Study Desk"
              }
            >
              {isFullscreen ? (
                <>
                  <Shrink className="h-3.5 w-3.5 text-[#E86F51]" />
                  <span>Exit Fullscreen</span>
                </>
              ) : (
                <>
                  <Expand className="h-3.5 w-3.5 text-[#E86F51]" />
                  <span className="hidden sm:inline">Fullscreen Study Desk</span>
                  <span className="sm:hidden">Fullscreen</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Mobile Segmented Switcher (< lg) */}
        <div className="grid grid-cols-2 gap-1.5 rounded-xl border-2 border-[#18181B] bg-[#FAF6EE] p-1 lg:hidden">
          <button
            type="button"
            onClick={() => setMobilePane("slides")}
            aria-pressed={mobilePane === "slides"}
            className={`inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg py-2 font-mono text-xs font-bold transition-colors ${
              mobilePane === "slides"
                ? "border-[1.5px] border-[#18181B] bg-[#F4D37B] text-[#18181B] shadow-[2px_2px_0px_#18181B]"
                : "text-[#57534E]"
            }`}
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span>Lecture Slides</span>
          </button>
          <button
            type="button"
            onClick={() => setMobilePane("chat")}
            aria-pressed={mobilePane === "chat"}
            className={`inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg py-2 font-mono text-xs font-bold transition-colors ${
              mobilePane === "chat"
                ? "border-[1.5px] border-[#18181B] bg-[#E86F51] text-[#FFFDF8] shadow-[2px_2px_0px_#18181B]"
                : "text-[#57534E]"
            }`}
          >
            <MessageSquare className="h-3.5 w-3.5" />
            <span>Ask 3almny</span>
            {messages.length > 0 ? (
              <span className="rounded-full bg-[#18181B]/20 px-1.5 py-0.5 text-[10px]">
                {messages.length}
              </span>
            ) : null}
          </button>
        </div>
      </div>

      {/* RESIZABLE SPLIT-SCREEN DESK */}
      <div
        ref={splitContainerRef}
        style={splitStyle}
        className={`flex min-h-0 flex-1 flex-col gap-3 lg:flex-row lg:gap-0 ${
          isFullscreen
            ? "h-full"
            : "h-[calc(100vh-220px)] min-h-[560px] max-h-[860px]"
        } ${isDraggingSplit ? "select-none" : ""}`}
      >
        {/* LEFT PANE: INTERACTIVE LECTURE SLIDE READER */}
        <div
          ref={readerPaneRef}
          data-testid="slide-chat-reader"
          onMouseUp={handleReaderSelection}
          onKeyUp={handleReaderSelection}
          className={`relative min-h-0 min-w-0 flex-col overflow-hidden rounded-2xl border-2 border-[#18181B] bg-[#FAF6EE] shadow-[4px_4px_0px_#18181B] w-full lg:w-[var(--desk-split)] lg:shrink-0 ${
            mobilePane === "slides" ? "flex flex-1 lg:flex-none" : "hidden lg:flex"
          }`}
        >
          {/* Reader Sub-Header */}
          <div className="flex items-center justify-between gap-2 border-b-2 border-[#18181B] bg-[#FFFDF8] px-3.5 py-2">
            <div className="flex min-w-0 items-center gap-2">
              <span className="h-2.5 w-2.5 shrink-0 rounded-[2px] border border-[#18181B] bg-[#F4D37B]" />
              <span className="truncate font-mono text-[11px] font-bold text-[#18181B]">
                {lectureTitle}
              </span>
            </div>
            <span className="shrink-0 font-mono text-[10px] font-medium text-[#57534E]">
              Highlight text to ask 3almny
            </span>
          </div>

          {/* Floating Highlight-to-Ask Pill */}
          {floatingPill ? (
            <button
              type="button"
              data-testid="highlight-ask-pill"
              onMouseDown={(e) => e.preventDefault()}
              onClick={handleAttachFloatingHighlight}
              style={{
                top: `${floatingPill.top}px`,
                left: `${floatingPill.left}px`,
              }}
              className="btn-tactile animate-bubble-pop absolute z-30 -translate-x-1/2 rounded-full bg-[#E86F51] px-3.5 py-1.5 font-mono text-[11px] font-bold whitespace-nowrap text-[#FFFDF8]"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Ask 3almny about Slide {floatingPill.slideNumber}</span>
            </button>
          ) : null}

          {/* Reader Scrollable Content */}
          {viewMode === "scroll" ? (
            <div
              ref={readerScrollRef}
              onScroll={() => {
                if (floatingPill) setFloatingPill(null);
              }}
              className="flex-1 space-y-4 overflow-y-auto p-3 sm:p-4"
            >
              {orderedSlides.map((slide) => renderSlideCard(slide))}
            </div>
          ) : (
            <div className="flex min-h-0 flex-1 flex-col">
              {/* Single Slide Focus Body */}
              <div className="flex-1 overflow-y-auto p-3 sm:p-4">
                {activeSlideObj ? renderSlideCard(activeSlideObj) : null}
              </div>

              {/* Single Slide Bottom Controls + Number Strip */}
              <div className="border-t-2 border-[#18181B] bg-[#FFFDF8] px-3 py-2.5">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    disabled={activeSlideIdx <= 0}
                    onClick={() => {
                      if (activeSlideIdx > 0) {
                        setActiveSlideNumber(
                          orderedSlides[activeSlideIdx - 1].slideNumber
                        );
                      }
                    }}
                    className="btn-tactile rounded-lg bg-[#FAF6EE] px-3 py-1.5 font-mono text-xs font-bold text-[#18181B]"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    <span>Prev</span>
                  </button>

                  <span className="font-mono text-xs font-bold text-[#18181B]">
                    Slide {activeSlideNumber} of {totalSlides}
                  </span>

                  <button
                    type="button"
                    disabled={
                      activeSlideIdx === -1 ||
                      activeSlideIdx >= orderedSlides.length - 1
                    }
                    onClick={() => {
                      if (
                        activeSlideIdx !== -1 &&
                        activeSlideIdx < orderedSlides.length - 1
                      ) {
                        setActiveSlideNumber(
                          orderedSlides[activeSlideIdx + 1].slideNumber
                        );
                      }
                    }}
                    className="btn-tactile rounded-lg bg-[#FAF6EE] px-3 py-1.5 font-mono text-xs font-bold text-[#18181B]"
                  >
                    <span>Next</span>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>

                {/* Compact Clickable Slide Number Strip */}
                <div className="mt-2 flex items-center gap-1 overflow-x-auto pb-0.5">
                  {orderedSlides.map((s) => {
                    const isCurrent = s.slideNumber === activeSlideNumber;
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setActiveSlideNumber(s.slideNumber)}
                        aria-current={isCurrent ? "page" : undefined}
                        className={`h-7 min-w-7 shrink-0 cursor-pointer rounded-md border-[1.5px] px-2 font-mono text-[11px] font-bold transition-all ${
                          isCurrent
                            ? "border-[#18181B] bg-[#F4D37B] text-[#18181B] shadow-[1.5px_1.5px_0px_#18181B]"
                            : "border-[#D8CFC0] bg-[#FAF6EE] text-[#57534E] hover:border-[#18181B] hover:text-[#18181B]"
                        }`}
                      >
                        {s.slideNumber}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* DRAGGABLE VERTICAL SPLIT HANDLE (Desktop lg:) */}
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize lecture slides and chat panes"
          tabIndex={0}
          onPointerDown={(e) => {
            e.preventDefault();
            setIsDraggingSplit(true);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowLeft") {
              e.preventDefault();
              setSplitPercent((p) => Math.max(34, p - 4));
            } else if (e.key === "ArrowRight") {
              e.preventDefault();
              setSplitPercent((p) => Math.min(68, p + 4));
            }
          }}
          className="group hidden w-4 shrink-0 cursor-col-resize items-center justify-center lg:flex"
          title="Drag to resize panes"
        >
          <div
            className={`flex h-16 w-2.5 items-center justify-center rounded-full border-[1.5px] border-[#18181B] transition-colors ${
              isDraggingSplit
                ? "bg-[#E86F51] text-[#FFFDF8]"
                : "bg-[#FFFDF8] text-[#57534E] group-hover:bg-[#F4D37B] group-hover:text-[#18181B]"
            }`}
          >
            <GripVertical className="h-3.5 w-3.5" />
          </div>
        </div>

        {/* RIGHT PANE: 3ALMNY SLIDE TUTOR CHAT */}
        <div
          data-testid="slide-chat-panel"
          className={`min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-2xl border-2 border-[#18181B] bg-[#FFFDF8] shadow-[4px_4px_0px_#18181B] ${
            mobilePane === "chat" ? "flex" : "hidden lg:flex"
          }`}
        >
          {/* Live Context Banner */}
          <div className="border-b-2 border-[#18181B] bg-[#FAF6EE] px-3.5 py-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border-2 border-[#18181B] bg-[#F4D37B] shadow-[2px_2px_0px_#18181B]">
                  <AlmyPixelSprite
                    size={28}
                    mood={sending ? "studying" : "cheering"}
                  />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      data-testid="slide-chat-active-badge"
                      className="inline-flex items-center gap-1 rounded-full border-[1.5px] border-[#18181B] bg-[#B8E0A8] px-2.5 py-0.5 font-mono text-[10px] font-bold text-[#18181B]"
                    >
                      Focused on Slide {activeSlideNumber} of {totalSlides}
                    </span>
                    {isDemoMode ? (
                      <span className="rounded-full border border-[#18181B]/40 bg-[#DDD6FE] px-2 py-0.5 font-mono text-[9px] font-bold text-[#18181B]">
                        Demo Tutor
                      </span>
                    ) : null}
                  </div>
                </div>
              </div>

              {/* Scope Toggle + Clear */}
              <div className="flex flex-wrap items-center gap-1.5">
                <div className="inline-flex rounded-md border-[1.5px] border-[#18181B] bg-[#FFFDF8] p-0.5">
                  <button
                    type="button"
                    aria-pressed={scope === "slide"}
                    onClick={() => setScope("slide")}
                    className={`cursor-pointer rounded px-2 py-0.5 font-mono text-[10px] font-bold transition-colors ${
                      scope === "slide"
                        ? "bg-[#F4D37B] text-[#18181B]"
                        : "text-[#57534E] hover:text-[#18181B]"
                    }`}
                  >
                    Slide {activeSlideNumber} + Context
                  </button>
                  <button
                    type="button"
                    aria-pressed={scope === "lecture"}
                    onClick={() => setScope("lecture")}
                    className={`cursor-pointer rounded px-2 py-0.5 font-mono text-[10px] font-bold transition-colors ${
                      scope === "lecture"
                        ? "bg-[#DDD6FE] text-[#18181B]"
                        : "text-[#57534E] hover:text-[#18181B]"
                    }`}
                  >
                    Whole Lecture
                  </button>
                </div>

                {messages.length > 0 ? (
                  confirmClear ? (
                    <div className="inline-flex items-center gap-1 rounded-md border-[1.5px] border-[#18181B] bg-[#FDECE7] px-2 py-0.5">
                      <span className="font-mono text-[10px] font-bold text-[#18181B]">
                        Clear chat?
                      </span>
                      <button
                        type="button"
                        disabled={clearing}
                        onClick={() => void handleConfirmClear()}
                        className="cursor-pointer rounded bg-[#E86F51] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#FFFDF8]"
                      >
                        {clearing ? "..." : "Yes"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmClear(false)}
                        className="cursor-pointer rounded bg-[#FFFDF8] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#18181B]"
                      >
                        No
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmClear(true)}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[#D8CFC0] bg-[#FFFDF8] px-2 py-1 font-mono text-[10px] font-bold text-[#57534E] transition-colors hover:border-[#18181B] hover:text-[#18181B]"
                      title="Clear conversation"
                    >
                      <Trash2 className="h-3 w-3" />
                      <span>Clear</span>
                    </button>
                  )
                ) : null}
              </div>
            </div>
          </div>

          {/* Chat Stream */}
          <div
            ref={chatScrollRef}
            className="flex-1 space-y-3.5 overflow-y-auto p-3.5 sm:p-4"
          >
            {loadingHistory ? (
              <div className="flex h-full items-center justify-center py-10">
                <AlmyInlineLoader
                  size="md"
                  sentence="Loading your saved study chat..."
                  className="font-mono text-xs font-bold text-[#18181B]"
                />
              </div>
            ) : messages.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-6 text-center">
                <div className="flex h-14 w-14 items-center justify-center rounded-xl border-2 border-[#18181B] bg-[#F4D37B] shadow-[3px_3px_0px_#18181B]">
                  <AlmyPixelSprite size={40} mood="cheering" />
                </div>
                <h3 className="font-display mt-3 text-base font-bold text-[#18181B]">
                  Ask 3almny anything about Slide {activeSlideNumber}
                </h3>
                <p className="mt-1 max-w-sm text-xs leading-relaxed text-[#57534E]">
                  Scroll through the lecture on the left — I automatically follow
                  the slide you&apos;re reading. Highlight any confusing line to
                  quote it right here!
                </p>

                {/* Slide-Adaptive Quick Prompts */}
                <div className="mt-4 grid w-full max-w-md gap-2">
                  {adaptivePrompts.map((idea) => (
                    <button
                      key={idea}
                      type="button"
                      disabled={sending}
                      onClick={() =>
                        void handleSend({
                          message: idea,
                          slideNumber: activeSlideNumber,
                        })
                      }
                      className="btn-tactile justify-start rounded-xl bg-[#FAF6EE] px-3.5 py-2.5 text-left font-mono text-xs font-bold text-[#18181B]"
                    >
                      <Lightbulb className="h-3.5 w-3.5 shrink-0 text-[#E86F51]" />
                      <span className="min-w-0 flex-1">{idea}</span>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <>
                {messages.map((msg, idx) => {
                  const isUser = msg.role === "user";
                  const isLatestAssistant =
                    !isUser && idx === messages.length - 1;
                  const isPreparingSpeech = preparingSpeechMsgId === msg.id;
                  const isSpeaking = speakingMsgId === msg.id;
                  const isCopied = copiedMsgId === msg.id;

                  if (isUser) {
                    return (
                      <div key={msg.id} className="flex justify-end">
                        <div className="max-w-[88%] space-y-1.5 rounded-2xl rounded-tr-sm border-2 border-[#18181B] bg-[#FAF6EE] px-3.5 py-2.5 shadow-[2px_2px_0px_#18181B]">
                          <div className="flex flex-wrap items-center justify-end gap-1.5">
                            <span className="rounded-full border border-[#18181B]/30 bg-[#FFFDF8] px-2 py-0.5 font-mono text-[9.5px] font-bold text-[#57534E]">
                              {msg.scope === "lecture"
                                ? "Whole Lecture"
                                : `Slide ${msg.activeSlideNumber}`}
                            </span>
                          </div>

                          {msg.highlightedText ? (
                            <div className="flex items-start gap-1.5 rounded-lg border border-[#18181B]/30 bg-[#FEF6DF] px-2.5 py-1.5 text-[11px] italic text-[#18181B]">
                              <Quote className="mt-0.5 h-3 w-3 shrink-0 text-[#E86F51]" />
                              <span className="line-clamp-3">
                                &ldquo;{msg.highlightedText}&rdquo;
                              </span>
                            </div>
                          ) : null}

                          <p className="whitespace-pre-wrap text-xs leading-relaxed font-medium text-[#18181B] sm:text-[13px]">
                            {msg.content}
                          </p>
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div key={msg.id} className="space-y-2">
                      <div className="flex items-start gap-2.5">
                        <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border-[1.5px] border-[#18181B] bg-[#F4D37B] shadow-[2px_2px_0px_#18181B]">
                          <AlmyPixelSprite size={22} mood="studying" portraitOnly />
                        </div>

                        <div className="min-w-0 flex-1 space-y-2.5 rounded-2xl rounded-tl-sm border-2 border-[#18181B] bg-[#FFFDF8] px-3.5 py-3 shadow-[3px_3px_0px_#18181B]">
                          <div className="text-xs leading-relaxed text-[#18181B] [&_p]:text-[13px]">
                            <RichMathText text={msg.content} />
                          </div>

                          {/* Clickable Slide Citation Pills */}
                          {msg.citedSlides.length > 0 ? (
                            <div className="flex flex-wrap items-center gap-1.5 border-t border-[#E8E0D0] pt-2">
                              <span className="font-mono text-[10px] font-bold text-[#57534E]">
                                Referenced:
                              </span>
                              {msg.citedSlides.map((slideNum) => (
                                <button
                                  key={slideNum}
                                  type="button"
                                  data-testid="chat-slide-citation"
                                  onClick={() => jumpToSlide(slideNum, true)}
                                  className="inline-flex cursor-pointer items-center gap-1 rounded-full border-[1.5px] border-[#18181B] bg-[#F4D37B] px-2.5 py-0.5 font-mono text-[10px] font-bold text-[#18181B] transition-transform hover:-translate-y-0.5"
                                >
                                  <span>Slide {slideNum}</span>
                                </button>
                              ))}
                            </div>
                          ) : null}

                          {/* Micro-Action Bar: Copy + Read Aloud */}
                          <div className="flex flex-wrap items-center gap-2 border-t border-[#E8E0D0] pt-2">
                            <button
                              type="button"
                              onClick={() => handleCopyMessage(msg)}
                              className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[#D8CFC0] bg-[#FAF6EE] px-2 py-0.5 font-mono text-[10px] font-bold text-[#57534E] transition-colors hover:border-[#18181B] hover:text-[#18181B]"
                            >
                              {isCopied ? (
                                <>
                                  <Check className="h-3 w-3 text-[#18181B]" />
                                  <span className="text-[#18181B]">Copied!</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3 w-3" />
                                  <span>Copy</span>
                                </>
                              )}
                            </button>

                            <button
                              type="button"
                              onClick={() => handleToggleSpeech(msg)}
                              className={`inline-flex cursor-pointer items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[10px] font-bold transition-colors ${
                                isPreparingSpeech
                                  ? "border-[#18181B] bg-[#F4D37B] text-[#18181B]"
                                  : isSpeaking
                                    ? "border-[#18181B] bg-[#E86F51] text-[#FFFDF8]"
                                    : "border-[#D8CFC0] bg-[#FAF6EE] text-[#57534E] hover:border-[#18181B] hover:text-[#18181B]"
                              }`}
                            >
                              {isPreparingSpeech ? (
                                <>
                                  <span className="inline-block h-2 w-2 animate-ping rounded-full bg-[#E86F51]" />
                                  <span>Preparing voice...</span>
                                </>
                              ) : isSpeaking ? (
                                <>
                                  <Square className="h-2.5 w-2.5 fill-current" />
                                  <span>Stop</span>
                                </>
                              ) : (
                                <>
                                  <Volume2 className="h-3 w-3" />
                                  <span>Listen</span>
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* Suggested Follow-Ups below latest assistant message */}
                      {isLatestAssistant &&
                      !sending &&
                      suggestedFollowUps.length > 0 ? (
                        <div className="flex flex-wrap items-center gap-1.5 pl-10">
                          {suggestedFollowUps.map((followUp) => (
                            <button
                              key={followUp}
                              type="button"
                              onClick={() =>
                                void handleSend({
                                  message: followUp,
                                  slideNumber: activeSlideNumber,
                                })
                              }
                              className="cursor-pointer rounded-full border-[1.5px] border-[#18181B] bg-[#FAF6EE] px-3 py-1 font-mono text-[11px] font-semibold text-[#18181B] transition-all hover:-translate-y-0.5 hover:bg-[#F4D37B]"
                            >
                              {followUp}
                            </button>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </>
            )}

            {/* Cute 3almny Typing Card while sending */}
            {sending ? (
              <div className="flex items-start gap-2.5">
                <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border-[1.5px] border-[#18181B] bg-[#F4D37B]">
                  <AlmyPixelSprite size={22} mood="thinking" portraitOnly />
                </div>
                <div className="rounded-2xl rounded-tl-sm border-2 border-[#18181B] bg-[#FAF6EE] px-3.5 py-2.5 shadow-[2px_2px_0px_#18181B]">
                  <AlmyInlineLoader
                    size="sm"
                    sentence={`3almny is reading Slide ${activeSlideNumber} and writing a clear explanation...`}
                    className="font-mono text-xs font-bold text-[#18181B]"
                  />
                </div>
              </div>
            ) : null}

            {/* Inline Speech Notice (if neural TTS couldn't connect) */}
            {speechNotice ? (
              <div className="flex items-center justify-between gap-2 rounded-xl border-[1.5px] border-[#18181B] bg-[#FEF6DF] px-3.5 py-2 font-mono text-[11px] font-bold text-[#18181B]">
                <span>{speechNotice}</span>
                <button
                  type="button"
                  onClick={() => setSpeechNotice(null)}
                  className="cursor-pointer rounded p-0.5 hover:bg-[#F4D37B]"
                  aria-label="Dismiss voice notice"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : null}

            {/* Inline Chat Error */}
            {error ? (
              <div className="rounded-xl border-2 border-[#18181B] bg-[#FDECE7] px-3.5 py-2.5 font-mono text-xs text-[#18181B]">
                {error}
              </div>
            ) : null}
          </div>

          {/* COMPOSER AREA */}
          <div className="border-t-2 border-[#18181B] bg-[#FAF6EE] p-3">
            {/* Compact Quick Ideas Drawer (available anytime!) */}
            {messages.length > 0 ? (
              <div className="mb-2">
                <button
                  type="button"
                  onClick={() => setShowQuickIdeas((prev) => !prev)}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[#18181B]/30 bg-[#FFFDF8] px-2.5 py-0.5 font-mono text-[10px] font-bold text-[#18181B] hover:border-[#18181B]"
                >
                  <Lightbulb className="h-3 w-3 text-[#E86F51]" />
                  <span>Quick Ideas for Slide {activeSlideNumber}</span>
                  {showQuickIdeas ? (
                    <ChevronDown className="h-3 w-3" />
                  ) : (
                    <ChevronUp className="h-3 w-3" />
                  )}
                </button>

                {showQuickIdeas ? (
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {adaptivePrompts.map((idea) => (
                      <button
                        key={idea}
                        type="button"
                        disabled={sending}
                        onClick={() =>
                          void handleSend({
                            message: idea,
                            slideNumber: activeSlideNumber,
                          })
                        }
                        className="cursor-pointer rounded-full border border-[#18181B] bg-[#FFFDF8] px-2.5 py-1 font-mono text-[10.5px] font-semibold text-[#18181B] hover:bg-[#F4D37B]"
                      >
                        {idea}
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : null}

            {/* Attached Highlighted Quote Pill */}
            {attachedHighlight ? (
              <div className="mb-2 flex items-start justify-between gap-2 rounded-xl border-[1.5px] border-[#18181B] bg-[#FEF6DF] px-3 py-2 text-xs text-[#18181B]">
                <div className="flex min-w-0 items-start gap-2">
                  <Quote className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#E86F51]" />
                  <div className="min-w-0">
                    <span className="font-mono text-[10px] font-bold uppercase text-[#57534E]">
                      Highlighted Quote · Slide {attachedHighlight.slideNumber}
                    </span>
                    <p className="line-clamp-2 italic">
                      &ldquo;{attachedHighlight.text}&rdquo;
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  aria-label="Remove highlighted quote"
                  onClick={() => setAttachedHighlight(null)}
                  className="shrink-0 cursor-pointer rounded p-0.5 text-[#57534E] hover:bg-[#F4D37B] hover:text-[#18181B]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : null}

            {micError ? (
              <p className="mb-1.5 font-mono text-[10.5px] font-medium text-[#B91C1C]">
                {micError}
              </p>
            ) : null}

            <div className="flex items-end gap-2">
              <textarea
                ref={textareaRef}
                data-testid="slide-chat-input"
                rows={2}
                value={draft}
                maxLength={SLIDE_CHAT_MAX_MESSAGE_CHARS}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={handleTextareaKeyDown}
                placeholder={
                  scope === "lecture"
                    ? "Ask about anything across the whole lecture... (Enter to send)"
                    : `Ask about Slide ${activeSlideNumber}... (Enter to send)`
                }
                className="input-tactile min-h-[46px] max-h-32 flex-1 resize-none py-2 text-xs sm:text-sm"
              />

              {sttSupported ? (
                <button
                  type="button"
                  onClick={handleToggleMic}
                  aria-label={
                    listening ? "Stop voice input" : "Speak your question"
                  }
                  title={listening ? "Stop listening" : "Speak your question"}
                  className={`btn-tactile h-[46px] w-[46px] shrink-0 rounded-xl p-0 ${
                    listening
                      ? "bg-[#F09AA0] text-[#18181B]"
                      : "bg-[#FFFDF8] text-[#18181B]"
                  }`}
                >
                  {listening ? (
                    <MicOff className="h-4 w-4" />
                  ) : (
                    <Mic className="h-4 w-4" />
                  )}
                </button>
              ) : null}

              <button
                type="button"
                data-testid="slide-chat-send"
                disabled={sending || !draft.trim()}
                onClick={() => void handleSend()}
                className="btn-tactile h-[46px] shrink-0 rounded-xl bg-[#E86F51] px-4 font-mono text-xs font-bold text-[#FFFDF8]"
              >
                <Send className="h-3.5 w-3.5" />
                <span>Ask</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
