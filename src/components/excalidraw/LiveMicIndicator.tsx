"use client";

import { Mic, VolumeX } from "lucide-react";
import { useMicrophoneLevel } from "@/lib/excalidraw/mic-meter";

export interface LiveMicIndicatorProps {
  active: boolean;
  compact?: boolean;
}

const BAR_WEIGHTS = [0.42, 0.7, 0.95, 1.0, 0.88, 0.65, 0.4];

/**
 * Tactile real-time microphone activity badge & sound-level meter.
 * Glows vivid green when speech is detected and warns in amber if the mic
 * has been open with near-zero audio (likely hardware/OS muted).
 */
export function LiveMicIndicator({
  active,
  compact = false,
}: LiveMicIndicatorProps) {
  const { level, isSpeaking, isLikelyMuted, hasAudioStream } =
    useMicrophoneLevel(active);

  if (!active) return null;

  const statusTone = isSpeaking
    ? {
        bg: "bg-[#DCFCE7]",
        border: "border-[#15803D]",
        iconBg: "bg-[#22C55E] text-[#FFFDF8]",
        barColor: "#16A34A",
        label: "Hearing you!",
        labelColor: "text-[#14532D]",
      }
    : isLikelyMuted
      ? {
          bg: "bg-[#FEF3C7]",
          border: "border-[#B45309]",
          iconBg: "bg-[#F59E0B] text-[#18181B]",
          barColor: "#D97706",
          label: "No sound — mic muted?",
          labelColor: "text-[#92400E]",
        }
      : {
          bg: "bg-[#ECFDF5]",
          border: "border-[#18181B]",
          iconBg: "bg-[#B8E0A8] text-[#18181B]",
          barColor: "#22C55E",
          label: hasAudioStream ? "Mic live — speak now" : "Listening...",
          labelColor: "text-[#18181B]",
        };

  return (
    <div
      data-testid="live-mic-indicator"
      role="status"
      aria-live="polite"
      className={`inline-flex items-center gap-2 rounded-lg border-[1.5px] ${statusTone.border} ${statusTone.bg} ${
        compact ? "px-2 py-1" : "px-2.5 py-1.5"
      } shadow-[2px_2px_0px_#18181B] transition-colors`}
    >
      {/* Pulsing Green / Amber Mic Icon */}
      <span
        className={`relative flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-[#18181B] ${statusTone.iconBg} transition-colors`}
      >
        {isSpeaking ? (
          <span
            aria-hidden="true"
            className="absolute inset-0 animate-ping rounded-md bg-[#22C55E]/50"
          />
        ) : null}
        {isLikelyMuted ? (
          <VolumeX className="relative z-10 h-3.5 w-3.5" />
        ) : (
          <Mic className="relative z-10 h-3.5 w-3.5" />
        )}
      </span>

      {/* 7-Bar Real-Time Sound Level Meter */}
      <div
        aria-label={`Microphone sound level ${Math.round(level * 100)} percent`}
        className="flex h-4 items-end gap-[2.5px]"
      >
        {BAR_WEIGHTS.map((weight, idx) => {
          const heightPct = hasAudioStream
            ? Math.max(18, Math.min(100, Math.round(level * weight * 125)))
            : 28;
          return (
            <span
              key={idx}
              className="w-[3px] rounded-[1px] transition-[height] duration-75"
              style={{
                height: `${heightPct}%`,
                backgroundColor:
                  level > 0.045 ? statusTone.barColor : "#A8A29E",
              }}
            />
          );
        })}
      </div>

      {/* Live Status Label */}
      <span
        className={`font-mono text-[10.5px] font-bold whitespace-nowrap ${statusTone.labelColor}`}
      >
        {statusTone.label}
      </span>
    </div>
  );
}
