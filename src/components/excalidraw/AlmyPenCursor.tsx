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
 * Tactile 3almny Mentor Pen / Highlighter Cursor rendered directly over the
 * Excalidraw canvas at the exact projected viewport coordinates of the stroke
 * or word currently being drawn. Uses pure GPU `translate3d` for 60fps smoothness.
 */
export function AlmyPenCursor({ cursor }: AlmyPenCursorProps) {
  const prefersReduced = useReducedMotion();

  if (!cursor) return null;

  const isHighlighter = cursor.mode === "highlight";
  const accentColor = cursor.color || "#E86F51";

  return (
    <div
      data-testid="almy-pen-cursor"
      aria-hidden="true"
      className="pointer-events-none absolute top-0 left-0 z-25 will-change-transform"
      style={{
        transform: `translate3d(${Math.round(cursor.x)}px, ${Math.round(cursor.y)}px, 0)`,
        transition: prefersReduced ? "none" : "transform 45ms linear",
      }}
    >
      {/* Subtle ink contact dot right at (0, 0) where nib touches paper */}
      <span
        className="absolute -top-1.5 -left-1.5 block h-3 w-3 rounded-full"
        style={{
          backgroundColor: accentColor,
          opacity: cursor.active ? (isHighlighter ? 0.45 : 0.35) : 0.15,
          transform: cursor.active ? "scale(1.25)" : "scale(0.8)",
          transition: "transform 120ms ease, opacity 120ms ease",
        }}
      />

      {/* Hand-crafted tactile felt-tip mentor pen / highlighter SVG (nib tip sits at 0,0) */}
      <svg
        width="44"
        height="44"
        viewBox="0 0 44 44"
        fill="none"
        className="block -translate-y-[42px] drop-shadow-[2px_3px_0px_rgba(24,24,27,0.28)]"
        style={{
          transformOrigin: "0px 42px",
          transform:
            !prefersReduced && cursor.active
              ? "translateY(-42px) rotate(-3deg)"
              : "translateY(-42px) rotate(0deg)",
          transition: "transform 90ms ease-out",
        }}
      >
        {isHighlighter ? (
          <>
            {/* Chisel highlighter body */}
            <path
              d="M2 42 L9 31 L30 10 C32 8 36 8 38 10 L40 12 C42 14 42 18 40 20 L19 41 L2 42 Z"
              fill="#FFFDF8"
              stroke="#18181B"
              strokeWidth="2.2"
              strokeLinejoin="round"
            />
            <path
              d="M15 25 L29 11 L39 21 L25 35 Z"
              fill={accentColor}
              stroke="#18181B"
              strokeWidth="1.8"
            />
            {/* Chisel felt tip */}
            <path
              d="M1 42 L7 33 L13 39 L4 43 Z"
              fill={accentColor}
              stroke="#18181B"
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
          </>
        ) : (
          <>
            {/* Mentor fountain / felt-tip pen barrel */}
            <path
              d="M11 33 L32 12 C34 10 37 10 39 12 C41 14 41 17 39 19 L18 40 L11 33 Z"
              fill="#FFFDF8"
              stroke="#18181B"
              strokeWidth="2.2"
              strokeLinejoin="round"
            />
            {/* Colored ink grip band */}
            <path
              d="M14 30 L27 17 L34 24 L21 37 Z"
              fill={accentColor}
              stroke="#18181B"
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
            {/* Pen cap clip accent */}
            <path
              d="M29 15 L35 9"
              stroke="#18181B"
              strokeWidth="2"
              strokeLinecap="round"
            />
            {/* Tapered cone + ink nib touching (1, 42) */}
            <path
              d="M2 42 L11 33 L18 40 L2 42 Z"
              fill="#FAF6EE"
              stroke="#18181B"
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <circle cx="3.5" cy="40.5" r="2.2" fill={accentColor} />
          </>
        )}
      </svg>

      {/* Compact live mentor action pill beside the pen */}
      <div
        className="absolute -top-11 left-9 inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-[#18181B] bg-[#FFFDF8]/95 px-2.5 py-0.5 font-mono text-[10px] font-bold whitespace-nowrap text-[#18181B] shadow-[2px_2px_0px_#18181B]"
      >
        <span
          className="inline-block h-2 w-2 rounded-full border border-[#18181B]"
          style={{ backgroundColor: accentColor }}
        />
        <span>{cursor.phaseLabel}</span>
      </div>
    </div>
  );
}
