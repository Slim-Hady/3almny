"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { BrandHeader } from "@/components/auth/BrandHeader";
import { AlmyPixelSprite } from "@/components/mascot/AlmyMascot";
import "@/components/auth/AlmyPixelDiorama.css";

interface AuthShellProps {
  heading: string;
  subheading: string;
  almyNote: string;
  initialMode?: SceneMode;
  children: ReactNode;
}

type SceneMode = "study" | "coffee" | "cheer";

const SCENE_MODES: readonly {
  id: SceneMode;
  label: string;
  tag: string;
  pillBg: string;
}[] = [
  { id: "study", label: "Study", tag: "DESK MODE", pillBg: "bg-[#B8E0A8]" },
  { id: "coffee", label: "Coffee", tag: "FUEL CHECK", pillBg: "bg-[#F4D37B]" },
  { id: "cheer", label: "Cheer", tag: "EXAM READY", pillBg: "bg-[#DDD6FE]" },
];

/**
 * Pure CSS 8-bit pixel-art study diorama featuring 3almny at his studio desk.
 * 3almny's eyes track the mouse cursor smoothly in all directions (left, right,
 * up, down, and diagonals) using zero-re-render CSS custom properties.
 */
function AlmyPixelDiorama({ mode }: { mode: SceneMode }) {
  const isCheer = mode === "cheer";
  const dioramaRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = dioramaRef.current;
    if (!el) return;

    let targetX = 0;
    let targetY = 0;
    let currentX = 0;
    let currentY = 0;
    let rafId = 0;

    const tick = () => {
      currentX += (targetX - currentX) * 0.24;
      currentY += (targetY - currentY) * 0.24;

      el.style.setProperty("--eye-x", currentX.toFixed(3));
      el.style.setProperty("--eye-y", currentY.toFixed(3));
      el.dataset.gazeX = currentX.toFixed(2);
      el.dataset.gazeY = currentY.toFixed(2);

      if (
        Math.abs(targetX - currentX) > 0.005 ||
        Math.abs(targetY - currentY) > 0.005
      ) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        currentX = targetX;
        currentY = targetY;
        el.style.setProperty("--eye-x", currentX.toFixed(3));
        el.style.setProperty("--eye-y", currentY.toFixed(3));
        el.dataset.gazeX = currentX.toFixed(2);
        el.dataset.gazeY = currentY.toFixed(2);
        rafId = 0;
      }
    };

    const scheduleTick = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const handlePointerMove = (event: PointerEvent | MouseEvent) => {
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;

      // 3almny's glasses center on the 80x54 virtual pixel grid: (40, 25.5)
      const eyeCenterX = rect.left + rect.width * 0.5;
      const eyeCenterY = rect.top + rect.height * 0.472;

      const dx = event.clientX - eyeCenterX;
      const dy = event.clientY - eyeCenterY;
      const dist = Math.hypot(dx, dy);

      if (dist < 6) {
        targetX = 0;
        targetY = 0;
      } else {
        const strength = Math.min(1, dist / 160);
        targetX = (dx / dist) * strength;
        targetY = (dy / dist) * strength;
      }
      scheduleTick();
    };

    const handlePointerLeave = () => {
      targetX = 0;
      targetY = 0;
      scheduleTick();
    };

    window.addEventListener("pointermove", handlePointerMove, { passive: true });
    window.addEventListener("mousemove", handlePointerMove, { passive: true });
    document.addEventListener("mouseleave", handlePointerLeave);

    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("mousemove", handlePointerMove);
      document.removeEventListener("mouseleave", handlePointerLeave);
      if (rafId) {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, []);

  return (
    <div
      ref={dioramaRef}
      data-testid="almy-pixel-diorama"
      className="almy-diorama"
      data-mode={mode}
      data-gaze-x="0.00"
      data-gaze-y="0.00"
      role="img"
      aria-label="8-bit pixel art illustration of 3almny sitting at his desk with coffee and following your cursor"
    >
      <div className="almy-diorama__layer almy-diorama__room" aria-hidden="true" />
      <div className="almy-diorama__layer almy-diorama__board" aria-hidden="true" />
      <div
        className={`almy-diorama__layer ${isCheer ? "animate-almy-bob" : ""}`}
        aria-hidden="true"
      >
        <div className="almy-diorama__layer almy-diorama__character" />
        <div className="almy-diorama__layer almy-diorama__eyes" />
        <div className="almy-diorama__layer almy-diorama__props" />
        <div className="almy-diorama__layer almy-diorama__steam" />
      </div>
      <div
        className="almy-diorama__layer almy-diorama__foreground"
        aria-hidden="true"
      />
    </div>
  );
}

export function AuthShell({
  heading,
  subheading,
  almyNote,
  initialMode = "coffee",
  children,
}: AuthShellProps) {
  const [sceneMode, setSceneMode] = useState<SceneMode>(initialMode);

  const activeModeMeta =
    SCENE_MODES.find((item) => item.id === sceneMode) ?? SCENE_MODES[0];

  const bubbleCopy =
    sceneMode === "coffee"
      ? "Have you eaten something that isn't coffee? Coffee is a bean. Beans are food."
      : sceneMode === "cheer"
        ? "Boom. Drop your lecture PDFs inside and let's turn dense slides into exam points."
        : almyNote;

  return (
    <div className="bg-iso-grid flex min-h-screen flex-col">
      <BrandHeader compact />

      <main className="mx-auto flex w-full max-w-6xl flex-1 items-center px-4 py-8 sm:px-6 lg:py-12">
        <div className="grid w-full items-center gap-8 lg:grid-cols-12 lg:gap-12">
          {/* Left Pixel Art Studio Showcase — 3almny at his Study Desk */}
          <section
            aria-label="3almny pixel study desk"
            className="order-2 flex flex-col gap-5 lg:order-1 lg:col-span-6"
          >
            <div className="card-brutal overflow-hidden rounded-xl">
              {/* Crisp Retro Window Top Bar */}
              <div className="flex items-center justify-between border-b-2 border-[#18181B] bg-[#FAF6EE] px-4 py-2.5">
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-[2px] border border-[#18181B] bg-[#E86F51]" />
                  <span className="h-2.5 w-2.5 rounded-[2px] border border-[#18181B] bg-[#F4D37B]" />
                  <span className="h-2.5 w-2.5 rounded-[2px] border border-[#18181B] bg-[#B8E0A8]" />
                  <span className="ml-1 font-mono text-xs font-bold text-[#18181B]">
                    3almny_studio.px
                  </span>
                </div>
                <span
                  className={`pill-tactile rounded-md px-2 py-0.5 font-mono text-[10px] font-bold text-[#18181B] ${activeModeMeta.pillBg}`}
                >
                  {activeModeMeta.tag}
                </span>
              </div>

              {/* Interactive Pixel Art Canvas */}
              <button
                type="button"
                onClick={() => {
                  const idx = SCENE_MODES.findIndex((m) => m.id === sceneMode);
                  setSceneMode(SCENE_MODES[(idx + 1) % SCENE_MODES.length].id);
                }}
                aria-label="Tap 3almny's pixel scene to switch mood"
                className="group relative block w-full cursor-pointer bg-[#FAF6EE] text-left focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#E86F51]"
              >
                <AlmyPixelDiorama mode={sceneMode} />
              </button>

              {/* Tactile Pixel Mode Switcher Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-t-2 border-[#18181B] bg-[#FFFDF8] px-4 py-3">
                <span className="font-mono text-[11px] font-medium text-[#57534E]">
                  Tap the scene or pick a mood
                </span>
                <div className="flex items-center gap-2" role="group" aria-label="3almny desk mood">
                  {SCENE_MODES.map((item) => {
                    const active = item.id === sceneMode;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setSceneMode(item.id)}
                        aria-pressed={active}
                        className={`rounded-md border-2 border-[#18181B] px-2.5 py-1 font-mono text-[11px] font-bold text-[#18181B] transition-all cursor-pointer ${
                          active
                            ? `${item.pillBg} translate-x-[1px] translate-y-[1px] shadow-[1px_1px_0px_#18181B]`
                            : "bg-[#FAF6EE] shadow-[2px_2px_0px_#18181B] hover:bg-[#FFFDF8]"
                        }`}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* 3almny Retro Comic Speech Note */}
            <div className="flex items-start gap-3">
              <div className="pill-tactile flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-[#F4D37B]">
                <AlmyPixelSprite size={34} portraitOnly />
              </div>
              <div className="rounded-[2px] border-2 border-[#18181B] bg-[#FFFDF8] px-4 py-3 font-mono text-xs leading-relaxed text-[#18181B] shadow-[3px_3px_0px_#18181B]">
                <p className="font-bold text-[#E86F51]">3almny says:</p>
                <p className="mt-0.5">{bubbleCopy}</p>
              </div>
            </div>
          </section>

          {/* Right Auth Form Card */}
          <section className="order-1 lg:order-2 lg:col-span-6">
            <div className="card-brutal mx-auto w-full max-w-md rounded-xl p-6 sm:p-8">
              <div className="mb-6">
                <h1 className="font-display text-3xl font-bold tracking-tight text-[#18181B]">
                  {heading}
                </h1>
                <p className="mt-1.5 text-sm leading-relaxed text-[#57534E]">
                  {subheading}
                </p>
              </div>
              {children}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
