"use client";

import { useReducedMotion } from "motion/react";
import type { PenToolMode } from "@/lib/excalidraw/pen-engine";

export interface ViewportPenCursor {
  x: number;
  y: number;
  color: string;
  mode: PenToolMode;
  phaseLabel: string;
  active: boolean;
}

export interface AlmyPenCursorProps {
  cursor: ViewportPenCursor | null;
}

/**
 * Compact 3almny mentor marker.
 *
 * The nib tip is anchored at exact viewport coordinate (0, 0), so the visible
 * tip always touches the ink that Excalidraw is currently revealing. The old
 * large illustrated pen was visually noisy and made small cursor offsets feel
 * much worse; this slim marker keeps the eye on the board.
 */
export function AlmyPenCursor({ cursor }: AlmyPenCursorProps) {
  const prefersReduced = useReducedMotion();

  if (!cursor) return null;

  const accentColor =
    cursor.color && cursor.color !== "transparent" ? cursor.color : "#E86F51";
  const isHighlighter = cursor.mode === "highlight";
  const isPointer = cursor.mode === "point";
  const isWriting = cursor.mode === "write";

  if (isPointer) {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-0 z-25 will-change-transform"
        style={{
          transform: `translate3d(${Math.round(cursor.x)}px, ${Math.round(cursor.y)}px, 0)`,
          transition: prefersReduced
            ? "none"
            : "transform 120ms cubic-bezier(0.22, 1, 0.36, 1)",
        }}
      >
        <span
          className={
            prefersReduced
              ? "absolute -top-[14px] -left-[14px] block h-[28px] w-[28px] rounded-full border-2"
              : "absolute -top-[14px] -left-[14px] block h-[28px] w-[28px] animate-ping rounded-full border-2"
          }
          style={{
            borderColor: accentColor,
            backgroundColor: `${accentColor}22`,
            animationDuration: "1.4s",
          }}
        />
        <span
          data-testid="almy-pen-cursor"
          className="absolute -top-[6px] -left-[6px] block h-[12px] w-[12px] rounded-full border-2 border-[#FFFDF8]"
          style={{
            backgroundColor: accentColor,
            boxShadow: `0 0 10px ${accentColor}, 0 1px 3px rgba(24,24,27,0.45)`,
          }}
        />
      </div>
    );
  }

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute top-0 left-0 z-25 will-change-transform"
      style={{
        transform: `translate3d(${Math.round(cursor.x)}px, ${Math.round(cursor.y)}px, 0)`,
        transition: prefersReduced ? "none" : "transform 28ms linear",
      }}
    >
      {/* Ink-contact glow at the nib tip (0, 0) */}
      <span
        className="absolute rounded-full"
        style={{
          left: isHighlighter ? -8 : -5,
          top: isHighlighter ? -8 : -5,
          width: isHighlighter ? 16 : 10,
          height: isHighlighter ? 16 : 10,
          backgroundColor: accentColor,
          opacity: cursor.active ? 0.42 : 0.16,
          transform: cursor.active ? "scale(1)" : "scale(0.6)",
          transition: "transform 100ms ease, opacity 100ms ease",
          filter: "blur(2px)",
        }}
      />

      <div
        data-testid="almy-pen-cursor"
        className="absolute"
        style={{
          left: -2,
          top: -34,
          width: 36,
          height: 36,
          transformOrigin: "2px 34px",
          transform: cursor.active
            ? isWriting
              ? "rotate(-3deg) scale(1)"
              : "rotate(-1deg) scale(1)"
            : "rotate(7deg) translateY(-3px) scale(0.94)",
          transition: prefersReduced
            ? "none"
            : "transform 110ms cubic-bezier(0.22, 1, 0.36, 1)",
          filter: "drop-shadow(1px 3px 2px rgba(24,24,27,0.25))",
        }}
      >
        <svg
          width="36"
          height="36"
          viewBox="0 0 36 36"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          {isHighlighter ? (
            <>
              {/* Broad chisel highlighter nib at (2, 34) */}
              <path
                d="M2 34L7.5 25L14 31L4 35.5L2 34Z"
                fill={accentColor}
                stroke="#18181B"
                strokeWidth="1.6"
                strokeLinejoin="round"
              />
              <path
                d="M7.5 25L12 19L19 26L14 31L7.5 25Z"
                fill="#232326"
                stroke="#18181B"
                strokeWidth="1.7"
                strokeLinejoin="round"
              />
              <path
                d="M12 19L28 6.5L31.5 10L16 26L12 19Z"
                fill="#FFFDF8"
                stroke="#18181B"
                strokeWidth="1.8"
                strokeLinejoin="round"
              />
              <path
                d="M16 22L28 10L30.5 12.5L19 25L16 22Z"
                fill={accentColor}
                stroke="#18181B"
                strokeWidth="1.4"
                strokeLinejoin="round"
              />
            </>
          ) : (
            <>
              {/* Fine-liner nib at (2, 34) */}
              <path
                d="M2 34L6.5 26.5L10.5 30.5L2 34Z"
                fill={accentColor}
                stroke="#18181B"
                strokeWidth="1.5"
                strokeLinejoin="round"
              />
              {/* Metal cone */}
              <path
                d="M6.5 26.5L11 21L16 26L10.5 30.5L6.5 26.5Z"
                fill="#E8E0D0"
                stroke="#18181B"
                strokeWidth="1.7"
                strokeLinejoin="round"
              />
              {/* Slim dark barrel */}
              <path
                d="M11 21L28 5.5C29.3 4.3 31.4 4.3 32.6 5.5C33.8 6.7 33.8 8.8 32.6 10L16 26L11 21Z"
                fill="#232326"
                stroke="#18181B"
                strokeWidth="1.8"
                strokeLinejoin="round"
              />
              {/* Ink-color band */}
              <path
                d="M15 21L27.5 8.5L30.5 11.5L18 24L15 21Z"
                fill={accentColor}
                stroke="#18181B"
                strokeWidth="1.3"
                strokeLinejoin="round"
              />
              {/* Clip */}
              <path
                d="M27 10L23 14"
                stroke="#FAF6EE"
                strokeWidth="1.3"
                strokeLinecap="round"
                strokeOpacity="0.75"
              />
            </>
          )}
        </svg>
      </div>
    </div>
  );
}
