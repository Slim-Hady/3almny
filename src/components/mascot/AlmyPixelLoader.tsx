"use client";

import { useEffect, useRef, useState } from "react";
import { RotateCcw, Sparkles } from "lucide-react";
import {
  AlmyPixelSprite,
  type MascotMood,
} from "@/components/mascot/AlmyMascot";

const DEFAULT_LOADING_MESSAGES = [
  "Opening your lecture deck...",
  "Unpacking slides & visual notes...",
  "Polishing equations & diagrams...",
  "Setting up your warm study desk...",
] as const;

const TAP_BOOST_QUIPS = [
  "Turbo stylus activated!",
  "Grabbing the slides faster!",
  "Coffee boost +10 speed!",
  "Almost on your desk!",
] as const;

const PIXEL_BLOCK_COLORS = [
  "#E86F51",
  "#F4D37B",
  "#B8E0A8",
  "#DDD6FE",
  "#E09A52",
  "#F09AA0",
  "#B8E0A8",
  "#F4D37B",
] as const;

/**
 * Creative 8-bit 3almny pixel loading card for page, section, and pop-up loads.
 * Uses the unified 3almny pixel icon + cascading block animation — only `title`
 * and `sentence` / `messages` change per context. Interactive even while loading:
 * students can tap 3almny for a playful speed-boost hop!
 */
export function AlmyPixelDeskLoader({
  title = "Loading your study studio",
  sentence,
  messages = DEFAULT_LOADING_MESSAGES,
  compact = false,
  showTip = true,
}: {
  title?: string;
  sentence?: string;
  messages?: readonly string[];
  compact?: boolean;
  showTip?: boolean;
}) {
  const effectiveMessages = sentence ? [sentence] : messages;
  const [msgIndex, setMsgIndex] = useState(0);
  const [tapCount, setTapCount] = useState(0);
  const [hopping, setHopping] = useState(false);

  useEffect(() => {
    if (effectiveMessages.length <= 1) return;
    const timer = window.setInterval(() => {
      setMsgIndex((prev) => (prev + 1) % effectiveMessages.length);
    }, 1800);
    return () => window.clearInterval(timer);
  }, [effectiveMessages.length]);

  const moods: MascotMood[] = ["studying", "cheering", "coffee", "thinking"];
  const activeMood =
    tapCount > 0
      ? moods[tapCount % moods.length]
      : msgIndex % 2 === 0
        ? "studying"
        : "thinking";

  const activeCaption =
    tapCount > 0
      ? TAP_BOOST_QUIPS[(tapCount - 1) % TAP_BOOST_QUIPS.length]
      : effectiveMessages[msgIndex % effectiveMessages.length];

  function handleTap() {
    setTapCount((prev) => prev + 1);
    setHopping(true);
    window.setTimeout(() => setHopping(false), 380);
  }

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="almy-pixel-loader"
      className={`card-brutal overflow-hidden rounded-xl ${compact ? "p-4 sm:p-5" : "p-5 sm:p-6"}`}
    >
      {/* Retro Pixel Studio Header Bar */}
      <div className="flex items-center justify-between gap-2 border-b-[1.5px] border-[#E8E0D0] pb-2.5">
        <div className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-[2px] border border-[#18181B] bg-[#E86F51]" />
          <span className="h-2.5 w-2.5 rounded-[2px] border border-[#18181B] bg-[#F4D37B]" />
          <span className="h-2.5 w-2.5 rounded-[2px] border border-[#18181B] bg-[#B8E0A8]" />
          <span className="ml-1.5 font-mono text-[11px] font-bold text-[#57534E]">
            3almny_loader.px
          </span>
        </div>
        <span className="inline-flex items-center gap-1 rounded-[4px] border border-[#18181B] bg-[#F4D37B] px-2 py-0.5 font-mono text-[10px] font-bold text-[#18181B]">
          <Sparkles className="h-2.5 w-2.5" />
          LOADING
        </span>
      </div>

      {/* Main Pixel Desk Scene */}
      <div className="mt-4 flex flex-col items-center gap-5 sm:flex-row sm:items-center">
        {/* Interactive Animated 3almny Pixel Diorama */}
        <button
          type="button"
          onClick={handleTap}
          aria-label="Tap 3almny while loading"
          title="Tap 3almny!"
          className="group relative flex h-24 w-32 shrink-0 cursor-pointer flex-col items-center justify-end overflow-hidden rounded-xl border-2 border-[#18181B] bg-[#FAF6EE] p-2 shadow-[3px_3px_0px_#18181B] transition-transform hover:-translate-y-0.5 active:translate-y-0.5"
        >
          {/* Floating Pixel Sparkles & Flying Mini Slide Pages */}
          <svg
            viewBox="0 0 64 44"
            shapeRendering="crispEdges"
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 h-full w-full"
          >
            {/* Warm lamp glow */}
            <rect x="6" y="4" width="22" height="22" fill="#F4D37B" opacity="0.22" />
            {/* Mini chalkboard on wall */}
            <rect x="34" y="4" width="24" height="14" fill="#18181B" />
            <rect x="35" y="5" width="22" height="12" fill="#232326" />
            {/* Animated pixel lines being written on chalkboard */}
            <rect x="37" y="8" width="10" height="1" fill="#F4D37B" className="animate-pixel-pulse" />
            <rect x="37" y="11" width="14" height="1" fill="#B8E0A8" className="animate-pixel-pulse" style={{ animationDelay: "180ms" }} />
            <rect x="37" y="14" width="8" height="1" fill="#DDD6FE" className="animate-pixel-pulse" style={{ animationDelay: "360ms" }} />
            {/* Floating tiny slide card */}
            <g className="animate-pixel-float">
              <rect x="7" y="7" width="11" height="8" fill="#18181B" />
              <rect x="8" y="8" width="9" height="6" fill="#FFFDF8" />
              <rect x="9" y="9" width="5" height="1" fill="#E86F51" />
              <rect x="9" y="11" width="7" height="1" fill="#18181B" opacity="0.45" />
            </g>
            {/* Desk strip */}
            <rect x="0" y="38" width="64" height="6" fill="#E09A52" />
            <rect x="0" y="37" width="64" height="1" fill="#18181B" />
          </svg>

          {/* 3almny Pixel Character */}
          <div
            className={`relative z-10 mb-0.5 ${
              hopping ? "animate-pixel-hop" : "animate-almy-bob"
            }`}
          >
            <AlmyPixelSprite size={52} mood={activeMood} />
          </div>

          <span className="pointer-events-none absolute top-1.5 right-1.5 rounded-[3px] border border-[#18181B] bg-[#FFFDF8] px-1 font-mono text-[8px] font-bold text-[#18181B] opacity-0 transition-opacity group-hover:opacity-100">
            BOOP
          </span>
        </button>

        {/* Status Copy + Retro 8-Bit Block Progress Bar */}
        <div className="min-w-0 flex-1 text-center sm:text-left">
          <h2 className="font-display text-lg font-bold tracking-tight text-[#18181B] sm:text-xl">
            {title}
          </h2>
          <p className="mt-1 font-mono text-xs font-medium text-[#57534E]">
            {activeCaption}
          </p>

          {/* Animated 8-Bit Cascading Pixel Progress Blocks */}
          <div
            aria-hidden="true"
            className="mt-3.5 inline-flex items-center gap-1.5 rounded-lg border-[1.5px] border-[#18181B] bg-[#FAF6EE] px-2.5 py-2"
          >
            {PIXEL_BLOCK_COLORS.map((color, idx) => (
              <span
                key={idx}
                className="animate-pixel-wave h-3 w-3 rounded-[2px] border border-[#18181B]"
                style={{
                  backgroundColor: color,
                  animationDelay: `${idx * 110}ms`,
                }}
              />
            ))}
          </div>

          {showTip ? (
            <p className="mt-2 font-mono text-[10px] text-[#8C857B]">
              Tip: tap 3almny while we get things ready
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
}

/**
 * Full-screen pop-up loading modal wrapping the exact same 3almny pixel icon
 * and cascading block animation. Use whenever an action needs a modal/overlay
 * loader — only change `title` and `sentence` (or `messages`).
 */
export function AlmyLoadingModal({
  open,
  title = "Getting things ready",
  sentence,
  messages = DEFAULT_LOADING_MESSAGES,
}: {
  open: boolean;
  title?: string;
  sentence?: string;
  messages?: readonly string[];
}) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-busy="true"
      aria-label={title}
      data-testid="almy-loading-modal"
      className="fixed inset-0 z-[90] flex items-center justify-center bg-[#18181B]/35 p-4 backdrop-blur-[2px]"
    >
      <div className="w-full max-w-lg">
        <AlmyPixelDeskLoader
          title={title}
          sentence={sentence}
          messages={messages}
          compact
        />
      </div>
    </div>
  );
}

/**
 * Reusable 3almny Pixel Confirmation Pop-Up Modal.
 * Matches the unified 3almny retro pixel studio frame (`card-brutal`, warm cream,
 * ink border, interactive boop-able 3almny pixel mascot) for confirming visual
 * lesson generation, rebuilds, and slide re-scans.
 */
export function AlmyConfirmModal({
  open,
  badge = "READY TO BUILD",
  title,
  description,
  highlights,
  reassurance,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  confirmTone = "coral",
  mood = "studying",
  onConfirm,
  onCancel,
}: {
  open: boolean;
  badge?: string;
  title: string;
  description: string;
  highlights?: readonly string[];
  reassurance?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  confirmTone?: "coral" | "butter";
  mood?: MascotMood;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const [boopCount, setBoopCount] = useState(0);
  const [hopping, setHopping] = useState(false);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        onCancel();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onCancel]);

  if (!open) return null;

  const moods: MascotMood[] = [mood, "cheering", "coffee", "thinking"];
  const activeMood = boopCount > 0 ? moods[boopCount % moods.length] : mood;
  const confirmBtnCls =
    confirmTone === "coral"
      ? "bg-[#E86F51] text-[#FFFDF8]"
      : "bg-[#F4D37B] text-[#18181B]";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="almy-confirm-title"
      data-testid="almy-confirm-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
      className="fixed inset-0 z-[90] flex items-center justify-center bg-[#18181B]/45 p-4 backdrop-blur-[2px]"
    >
      <div className="card-brutal animate-bubble-pop w-full max-w-lg overflow-hidden rounded-xl bg-[#FFFDF8] p-5 sm:p-6">
        {/* Retro Pixel Studio Header Bar */}
        <div className="flex items-center justify-between gap-2 border-b-[1.5px] border-[#E8E0D0] pb-2.5">
          <div className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-[2px] border border-[#18181B] bg-[#E86F51]" />
            <span className="h-2.5 w-2.5 rounded-[2px] border border-[#18181B] bg-[#F4D37B]" />
            <span className="h-2.5 w-2.5 rounded-[2px] border border-[#18181B] bg-[#B8E0A8]" />
            <span className="ml-1.5 font-mono text-[11px] font-bold text-[#57534E]">
              3almny_confirm.px
            </span>
          </div>
          <span className="inline-flex items-center gap-1 rounded-[4px] border border-[#18181B] bg-[#F4D37B] px-2 py-0.5 font-mono text-[10px] font-bold text-[#18181B]">
            <Sparkles className="h-2.5 w-2.5" />
            {badge}
          </span>
        </div>

        {/* Main Pixel Scene + Message */}
        <div className="mt-4 flex flex-col items-center gap-4 sm:flex-row sm:items-start">
          <button
            type="button"
            onClick={() => {
              setBoopCount((c) => c + 1);
              setHopping(true);
              window.setTimeout(() => setHopping(false), 380);
            }}
            aria-label="Tap 3almny mascot"
            title="Boop 3almny!"
            className="group relative flex h-24 w-28 shrink-0 cursor-pointer flex-col items-center justify-end overflow-hidden rounded-xl border-2 border-[#18181B] bg-[#FAF6EE] p-2 shadow-[3px_3px_0px_#18181B] transition-transform hover:-translate-y-0.5 active:translate-y-0.5"
          >
            <svg
              viewBox="0 0 64 44"
              shapeRendering="crispEdges"
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 h-full w-full"
            >
              <rect x="6" y="4" width="22" height="22" fill="#F4D37B" opacity="0.22" />
              <rect x="34" y="4" width="24" height="14" fill="#18181B" />
              <rect x="35" y="5" width="22" height="12" fill="#232326" />
              <rect x="37" y="8" width="12" height="1" fill="#F4D37B" />
              <rect x="37" y="11" width="15" height="1" fill="#B8E0A8" />
              <rect x="37" y="14" width="9" height="1" fill="#E86F51" />
              <rect x="0" y="38" width="64" height="6" fill="#E09A52" />
              <rect x="0" y="37" width="64" height="1" fill="#18181B" />
            </svg>
            <div
              className={`relative z-10 mb-0.5 ${
                hopping ? "animate-pixel-hop" : "animate-almy-bob"
              }`}
            >
              <AlmyPixelSprite size={50} mood={activeMood} />
            </div>
          </button>

          <div className="min-w-0 flex-1 text-center sm:text-left">
            <h2
              id="almy-confirm-title"
              className="font-display text-lg font-bold tracking-tight text-[#18181B]"
            >
              {title}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#57534E]">
              {description}
            </p>

            {highlights && highlights.length > 0 ? (
              <ul className="mt-3 space-y-1.5 text-left">
                {highlights.map((item, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-2 text-xs text-[#18181B]"
                  >
                    <span
                      aria-hidden="true"
                      className="mt-1.5 h-2 w-2 shrink-0 rounded-[2px] border border-[#18181B]"
                      style={{
                        backgroundColor:
                          PIXEL_BLOCK_COLORS[idx % PIXEL_BLOCK_COLORS.length],
                      }}
                    />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            ) : null}

            {reassurance ? (
              <p className="mt-3 rounded-lg border border-[#18181B]/20 bg-[#B8E0A8]/35 px-3 py-2 font-mono text-[11px] font-medium text-[#18181B]">
                {reassurance}
              </p>
            ) : null}
          </div>
        </div>

        {/* Action Buttons */}
        <div className="mt-5 flex flex-wrap items-center justify-end gap-2.5 border-t-[1.5px] border-[#E8E0D0] pt-4">
          <button
            type="button"
            data-testid="almy-confirm-cancel"
            onClick={onCancel}
            className="btn-tactile rounded-lg bg-[#FAF6EE] px-4 py-2 font-mono text-xs font-bold text-[#18181B]"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            data-testid="almy-confirm-accept"
            onClick={onConfirm}
            className={`btn-tactile rounded-lg px-4 py-2 font-mono text-xs font-bold ${confirmBtnCls}`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * Compact inline 3almny pixel loader for buttons, status pills, and small
 * panels. Keeps the exact same animated 3almny pixel sprite and cascading
 * pixel blocks — only `sentence` changes.
 */
export function AlmyInlineLoader({
  sentence,
  size = "sm",
  showDots = true,
  className = "",
}: {
  sentence: string;
  size?: "xs" | "sm" | "md";
  showDots?: boolean;
  className?: string;
}) {
  const spriteSize = size === "xs" ? 16 : size === "sm" ? 18 : 22;
  const dotClass = size === "xs" ? "h-1.5 w-1.5" : "h-2 w-2";

  return (
    <span
      role="status"
      aria-live="polite"
      data-testid="almy-inline-loader"
      className={`inline-flex items-center gap-1.5 ${className}`}
    >
      <span className="animate-almy-bob inline-flex shrink-0 items-center justify-center">
        <AlmyPixelSprite size={spriteSize} mood="studying" />
      </span>
      <span>{sentence}</span>
      {showDots ? (
        <span aria-hidden="true" className="inline-flex items-center gap-0.5">
          {["#E86F51", "#F4D37B", "#B8E0A8"].map((color, i) => (
            <span
              key={i}
              className={`animate-pixel-wave ${dotClass} rounded-[1px] border border-[#18181B]`}
              style={{
                backgroundColor: color,
                animationDelay: `${i * 120}ms`,
              }}
            />
          ))}
        </span>
      ) : null}
    </span>
  );
}

/**
 * Creative 3almny pixel slide-image loader for individual slide cards.
 * Eliminates blank/empty white boxes on slow connections by showing 3almny
 * actively sketching the slide on an 8-bit pixel canvas until the image
 * finishes downloading, then smoothly fading the slide in.
 */
export function AlmySlideImage({
  src,
  slideNumber,
  loadingSentence,
}: {
  src: string;
  slideNumber: number;
  loadingSentence?: string;
}) {
  const imgRef = useRef<HTMLImageElement>(null);
  const [loaded, setLoaded] = useState(false);
  const [errored, setErrored] = useState(false);
  const [retryKey, setRetryKey] = useState(0);
  const [booped, setBooped] = useState(false);

  // Handle already-cached images immediately on mount / src change
  useEffect(() => {
    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth > 0) {
      setLoaded(true);
      setErrored(false);
    } else {
      setLoaded(false);
      setErrored(false);
    }
  }, [src, retryKey]);

  const effectiveSrc =
    retryKey === 0
      ? src
      : `${src}${src.includes("?") ? "&" : "?"}_r=${retryKey}`;

  return (
    <div className="relative flex min-h-[188px] w-full items-center justify-center overflow-hidden rounded-lg border-[1.5px] border-[#18181B] bg-[#FAF6EE]">
      {/* Creative 3almny Pixel Sketching Overlay while Slide PNG Downloads */}
      {!loaded && !errored ? (
        <div
          data-testid={`slide-image-loader-${slideNumber}`}
          className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2.5 bg-[#FAF6EE] p-4 text-center"
        >
          {/* Subtle 8-bit pixel scan shimmer behind 3almny */}
          <div
            aria-hidden="true"
            className="animate-pixel-scan pointer-events-none absolute inset-x-0 top-0 h-10 bg-gradient-to-b from-[#F4D37B]/35 to-transparent"
          />

          <button
            type="button"
            onClick={() => {
              setBooped(true);
              window.setTimeout(() => setBooped(false), 450);
            }}
            aria-label={`3almny is loading Slide ${slideNumber}`}
            className={`pill-tactile relative flex h-12 w-12 cursor-pointer items-center justify-center rounded-xl bg-[#F4D37B] ${
              booped ? "animate-pixel-hop" : "animate-almy-bob"
            }`}
          >
            <AlmyPixelSprite
              size={34}
              mood={booped ? "cheering" : "studying"}
            />
          </button>

          <div className="space-y-1.5">
            <p className="font-mono text-[11px] font-bold text-[#18181B]">
              {loadingSentence ?? `Sketching Slide ${slideNumber}...`}
            </p>
            <div
              aria-hidden="true"
              className="flex items-center justify-center gap-1"
            >
              {["#E86F51", "#F4D37B", "#B8E0A8", "#DDD6FE"].map((color, i) => (
                <span
                  key={i}
                  className="animate-pixel-wave h-2 w-2 rounded-[1px] border border-[#18181B]"
                  style={{
                    backgroundColor: color,
                    animationDelay: `${i * 120}ms`,
                  }}
                />
              ))}
            </div>
          </div>
        </div>
      ) : null}

      {/* Friendly Slow-Network Error Fallback with One-Click Retry */}
      {errored ? (
        <div className="flex flex-col items-center justify-center gap-2.5 p-5 text-center">
          <div className="pill-tactile flex h-12 w-12 items-center justify-center rounded-xl bg-[#F4D37B]">
            <AlmyPixelSprite size={34} mood="thinking" />
          </div>
          <p className="font-mono text-[11px] font-medium text-[#57534E]">
            Slide {slideNumber} took too long to load.
          </p>
          <button
            type="button"
            onClick={() => {
              setErrored(false);
              setLoaded(false);
              setRetryKey((prev) => prev + 1);
            }}
            className="btn-tactile rounded-md bg-[#FFFDF8] px-2.5 py-1 font-mono text-[11px] font-bold text-[#18181B]"
          >
            <RotateCcw className="h-3 w-3" />
            <span>Retry image</span>
          </button>
        </div>
      ) : (
        <img
          ref={imgRef}
          key={retryKey}
          src={effectiveSrc}
          alt={`Slide ${slideNumber}`}
          loading="lazy"
          onLoad={() => {
            setLoaded(true);
            setErrored(false);
          }}
          onError={() => {
            setLoaded(false);
            setErrored(true);
          }}
          className={`block max-h-72 w-full bg-white object-contain transition-opacity duration-300 ${
            loaded ? "opacity-100" : "opacity-0"
          }`}
        />
      )}
    </div>
  );
}
