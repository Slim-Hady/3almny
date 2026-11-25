"use client";

import { useState, type ReactNode } from "react";
import { RotateCw, Layers, CheckCircle2 } from "lucide-react";
import { BrandHeader } from "@/components/auth/BrandHeader";
import { AlmyPixelSprite } from "@/components/mascot/AlmyMascot";

interface AuthShellProps {
  heading: string;
  subheading: string;
  almyNote: string;
  children: ReactNode;
}

const PREVIEW_STEPS = [
  {
    step: "1/3",
    pill: "int x = 42;",
    caption: "Value 42 drops into stack slot 102.",
    highlightSlot: 102,
    showPointer: false,
  },
  {
    step: "2/3",
    pill: "int *p = &x;",
    caption: "Pointer p stores slot 102's address inside slot 105.",
    highlightSlot: 105,
    showPointer: true,
  },
  {
    step: "3/3",
    pill: "*p -> 42",
    caption: "Follow the arc from p to x and read 42 directly.",
    highlightSlot: 102,
    showPointer: true,
  },
] as const;

export function AuthShell({
  heading,
  subheading,
  almyNote,
  children,
}: AuthShellProps) {
  const [stepIdx, setStepIdx] = useState(1);
  const [cardFlipped, setCardFlipped] = useState(false);

  const currentStep = PREVIEW_STEPS[stepIdx];

  return (
    <div className="bg-iso-grid flex min-h-screen flex-col">
      <BrandHeader compact />

      <main className="mx-auto flex w-full max-w-6xl flex-1 items-center px-4 py-8 sm:px-6 lg:py-12">
        <div className="grid w-full items-center gap-8 lg:grid-cols-12 lg:gap-12">
          {/* Left Editorial Showcase — Tactile Study Studio Preview */}
          <section
            aria-label="3almny studio preview"
            className="order-2 flex flex-col gap-5 lg:order-1 lg:col-span-6"
          >
            <div className="panel-calm p-5 sm:p-6">
              <div className="mb-4 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="inline-flex h-6 w-6 items-center justify-center rounded-md border-[1.5px] border-[#18181B] bg-[#DDD6FE]">
                    <Layers className="h-3.5 w-3.5 text-[#18181B]" />
                  </span>
                  <span className="font-mono text-xs font-bold text-[#18181B]">
                    CS201 · Visual Step {currentStep.step}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setStepIdx((prev) => (prev + 1) % PREVIEW_STEPS.length)}
                  className="btn-tactile rounded-md bg-[#B8E0A8] px-2.5 py-1 font-mono text-[11px] font-bold text-[#18181B]"
                >
                  Next step
                </button>
              </div>

              {/* Mini Interactive Memory Strip */}
              <div className="rounded-lg border-[1.5px] border-[#D8CFC0] bg-[#FAF6EE] p-4">
                <div className="grid grid-cols-3 gap-2.5">
                  {[
                    { addr: 102, label: "x", val: "42" },
                    { addr: 104, label: "—", val: "empty" },
                    {
                      addr: 105,
                      label: "p",
                      val: currentStep.showPointer ? "&102" : "empty",
                    },
                  ].map((slot) => {
                    const active = currentStep.highlightSlot === slot.addr;
                    return (
                      <div
                        key={slot.addr}
                        className={`rounded-lg border-2 p-2.5 transition-all ${
                          active
                            ? "border-[#18181B] bg-[#FFFDF8] shadow-[3px_3px_0px_#E86F51]"
                            : "border-[#D8CFC0] bg-[#FFFDF8]/80"
                        }`}
                      >
                        <div className="flex items-center justify-between font-mono text-[10px] text-[#57534E]">
                          <span>slot {slot.addr}</span>
                          {slot.label !== "—" ? (
                            <span className="rounded bg-[#232326] px-1.5 py-0.5 text-[10px] font-bold text-[#FAF6EE]">
                              {slot.label}
                            </span>
                          ) : null}
                        </div>
                        <div
                          className={`mt-2 font-mono text-base font-bold ${
                            slot.val === "empty" ? "text-[#A8A29E]" : "text-[#18181B]"
                          }`}
                        >
                          {slot.val}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-md bg-[#232326] px-3 py-2 font-mono text-xs text-[#FAF6EE]">
                  <span className="text-[#F4D37B]">{currentStep.pill}</span>
                  <span className="text-[11px] text-[#D6D3D1]">{currentStep.caption}</span>
                </div>
              </div>

              {/* Tactile Active Recall Flip Card */}
              <button
                type="button"
                onClick={() => setCardFlipped((prev) => !prev)}
                className="mt-4 w-full cursor-pointer rounded-lg border-2 border-[#18181B] bg-[#F4D37B]/35 p-3.5 text-left transition-colors hover:bg-[#F4D37B]/55"
              >
                <div className="flex items-center justify-between font-mono text-[11px] font-bold text-[#18181B]">
                  <span className="inline-flex items-center gap-1.5">
                    {cardFlipped ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#18181B]" />
                    ) : (
                      <RotateCw className="h-3.5 w-3.5 text-[#E86F51]" />
                    )}
                    {cardFlipped ? "SIMPLE ANSWER" : "QUICK FLIP CARD"}
                  </span>
                  <span className="text-[#57534E]">click to flip</span>
                </div>
                <p className="mt-1.5 text-sm font-medium text-[#18181B]">
                  {cardFlipped
                    ? "So your function edits the real data in place instead of making slow hidden copies."
                    : "Why pass a pointer into a function instead of copying the whole struct?"}
                </p>
              </button>
            </div>

            {/* 3almy Speech Note */}
            <div className="flex items-start gap-3">
              <div className="pill-tactile flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-[#F4D37B]">
                <AlmyPixelSprite size={34} portraitOnly />
              </div>
              <div className="rounded-[2px] border-2 border-[#18181B] bg-[#FFFDF8] px-4 py-3 font-mono text-xs leading-relaxed text-[#18181B] shadow-[3px_3px_0px_#18181B]">
                <p className="font-bold text-[#E86F51]">3almy says:</p>
                <p className="mt-0.5">{almyNote}</p>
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
