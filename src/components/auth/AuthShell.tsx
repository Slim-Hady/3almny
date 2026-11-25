"use client";

import { useState, type ReactNode } from "react";
import { BrandHeader } from "@/components/auth/BrandHeader";
import { AlmyPixelSprite } from "@/components/mascot/AlmyMascot";

interface AuthShellProps {
  heading: string;
  subheading: string;
  almyNote: string;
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
 * Hand-crafted 8-bit pixel-art study diorama featuring 3almny at his studio desk.
 * Strictly uses 3almny's Tactile Study Studio palette with crisp pixel edges.
 */
function AlmyPixelDiorama({ mode }: { mode: SceneMode }) {
  const isCoffee = mode === "coffee";
  const isCheer = mode === "cheer";

  return (
    <svg
      viewBox="0 0 80 54"
      shapeRendering="crispEdges"
      role="img"
      aria-label="8-bit pixel art illustration of 3almny studying at his warm paper desk"
      className="block h-auto w-full select-none"
    >
      {/* Warm Paper Room Wall */}
      <rect x="0" y="0" width="80" height="39" fill="#FAF6EE" />
      {/* Subtle wall trim & pixel window light */}
      <rect x="0" y="38" width="80" height="1" fill="#E8E0D0" />
      {/* Soft warm lamp glow wash */}
      <rect x="4" y="13" width="24" height="25" fill="#F4D37B" opacity="0.18" />
      <rect x="8" y="18" width="18" height="20" fill="#F4D37B" opacity="0.2" />

      {/* Chalkboard Slate Mini Whiteboard mounted on wall */}
      <rect x="23" y="4" width="38" height="22" fill="#18181B" />
      <rect x="24" y="5" width="36" height="20" fill="#232326" />
      {/* Board marker ledge */}
      <rect x="22" y="25" width="40" height="2" fill="#18181B" />
      <rect x="24" y="25" width="36" height="1" fill="#E09A52" />
      {/* Chalk/stylus resting on ledge */}
      <rect x="52" y="24" width="4" height="1" fill="#E86F51" />
      <rect x="46" y="24" width="4" height="1" fill="#B8E0A8" />

      {/* Pixel drawings on the Chalkboard (changes subtly by mode!) */}
      {isCheer ? (
        <g>
          {/* Pixel trophy / A+ check & sparkles on board */}
          <rect x="27" y="8" width="3" height="1" fill="#F4D37B" />
          <rect x="26" y="9" width="1" height="4" fill="#F4D37B" />
          <rect x="30" y="9" width="1" height="4" fill="#F4D37B" />
          <rect x="27" y="11" width="3" height="1" fill="#F4D37B" />
          <rect x="33" y="10" width="3" height="1" fill="#B8E0A8" />
          <rect x="34" y="9" width="1" height="3" fill="#B8E0A8" />
          {/* Rising progress bar */}
          <rect x="40" y="15" width="3" height="6" fill="#DDD6FE" />
          <rect x="45" y="12" width="3" height="9" fill="#B8E0A8" />
          <rect x="50" y="9" width="3" height="12" fill="#E86F51" />
          {/* Pixel stars */}
          <rect x="55" y="8" width="1" height="3" fill="#F4D37B" />
          <rect x="54" y="9" width="3" height="1" fill="#F4D37B" />
          <rect x="28" y="18" width="8" height="1" fill="#FAF6EE" opacity="0.7" />
          <rect x="28" y="20" width="6" height="1" fill="#B8E0A8" />
        </g>
      ) : isCoffee ? (
        <g>
          {/* Pixel flowchart: PDF -> COFFEE -> BRAIN */}
          <rect x="27" y="9" width="7" height="5" fill="#E86F51" />
          <rect x="28" y="10" width="5" height="3" fill="#FAF6EE" />
          <rect x="35" y="11" width="4" height="1" fill="#F4D37B" />
          <rect x="38" y="10" width="1" height="3" fill="#F4D37B" />
          <rect x="40" y="9" width="7" height="5" fill="#F4D37B" />
          <rect x="42" y="10" width="3" height="3" fill="#18181B" />
          <rect x="48" y="11" width="4" height="1" fill="#B8E0A8" />
          <rect x="51" y="10" width="1" height="3" fill="#B8E0A8" />
          <rect x="53" y="9" width="5" height="5" fill="#B8E0A8" />
          <rect x="27" y="18" width="18" height="1" fill="#DDD6FE" />
          <rect x="27" y="20" width="12" height="1" fill="#FAF6EE" opacity="0.6" />
        </g>
      ) : (
        <g>
          {/* Tiny pixel isometric cube + node graph on chalkboard */}
          <rect x="29" y="8" width="6" height="2" fill="#F4D37B" />
          <rect x="28" y="10" width="4" height="5" fill="#E86F51" />
          <rect x="32" y="10" width="4" height="5" fill="#FAF6EE" />
          <rect x="29" y="15" width="6" height="1" fill="#18181B" />
          {/* Dashed pixel arrow */}
          <rect x="38" y="11" width="2" height="1" fill="#B8E0A8" />
          <rect x="41" y="11" width="2" height="1" fill="#B8E0A8" />
          <rect x="44" y="11" width="2" height="1" fill="#B8E0A8" />
          <rect x="45" y="10" width="1" height="3" fill="#B8E0A8" />
          {/* Second pixel node */}
          <rect x="48" y="8" width="8" height="7" fill="#DDD6FE" />
          <rect x="49" y="9" width="6" height="5" fill="#232326" />
          <rect x="50" y="11" width="4" height="1" fill="#F4D37B" />
          {/* Chalk lines */}
          <rect x="27" y="19" width="14" height="1" fill="#FAF6EE" opacity="0.7" />
          <rect x="43" y="19" width="12" height="1" fill="#E86F51" />
          <rect x="27" y="21" width="20" height="1" fill="#B8E0A8" opacity="0.75" />
        </g>
      )}

      {/* Pixel Sticky Notes pinned right of board */}
      <rect x="65" y="6" width="9" height="8" fill="#18181B" />
      <rect x="66" y="7" width="7" height="6" fill="#F4D37B" />
      <rect x="69" y="6" width="1" height="1" fill="#E86F51" />
      <rect x="67" y="9" width="5" height="1" fill="#18181B" opacity="0.55" />
      <rect x="67" y="11" width="3" height="1" fill="#18181B" opacity="0.55" />

      <rect x="67" y="16" width="9" height="8" fill="#18181B" />
      <rect x="68" y="17" width="7" height="6" fill="#DDD6FE" />
      <rect x="71" y="16" width="1" height="1" fill="#18181B" />
      <rect x="69" y="19" width="5" height="1" fill="#18181B" opacity="0.55" />
      <rect x="69" y="21" width="4" height="1" fill="#18181B" opacity="0.55" />

      {/* Warm Retro Desk Lamp (left side) */}
      <rect x="6" y="36" width="8" height="2" fill="#18181B" />
      <rect x="7" y="37" width="6" height="1" fill="#E86F51" />
      <rect x="9" y="23" width="2" height="13" fill="#18181B" />
      <rect x="10" y="18" width="2" height="6" fill="#18181B" />
      <rect x="11" y="16" width="4" height="2" fill="#18181B" />
      {/* Lamp shade */}
      <rect x="13" y="13" width="6" height="4" fill="#18181B" />
      <rect x="14" y="14" width="4" height="2" fill="#E86F51" />
      {/* Glowing pixel bulb */}
      <rect x="15" y="17" width="3" height="2" fill="#F4D37B" />

      {/* Pixel Wooden Desk */}
      <rect x="0" y="38" width="80" height="2" fill="#18181B" />
      <rect x="0" y="40" width="80" height="4" fill="#E09A52" />
      <rect x="0" y="44" width="80" height="2" fill="#18181B" />
      {/* Desk lower shadow body */}
      <rect x="0" y="46" width="80" height="8" fill="#E8E0D0" />
      <rect x="4" y="46" width="4" height="8" fill="#18181B" />
      <rect x="72" y="46" width="4" height="8" fill="#18181B" />
      <rect x="5" y="46" width="2" height="8" fill="#57534E" />
      <rect x="73" y="46" width="2" height="8" fill="#57534E" />

      {/* Stacked Pixel Lecture Books on Left of Desk */}
      <rect x="4" y="33" width="14" height="5" fill="#18181B" />
      <rect x="5" y="34" width="12" height="3" fill="#B8E0A8" />
      <rect x="7" y="35" width="7" height="1" fill="#18181B" />
      <rect x="6" y="29" width="11" height="4" fill="#18181B" />
      <rect x="7" y="30" width="9" height="2" fill="#DDD6FE" />

      {/* === 3ALMNY PIXEL CHARACTER (Centerpiece!) === */}
      <g className={isCheer ? "animate-almy-bob" : ""}>
        {/* Hoodie hood + outer ink outline */}
        <rect x="33" y="18" width="14" height="1" fill="#18181B" />
        <rect x="32" y="19" width="16" height="1" fill="#18181B" />
        <rect x="31" y="20" width="18" height="11" fill="#232326" />
        <rect x="31" y="20" width="1" height="11" fill="#18181B" />
        <rect x="48" y="20" width="1" height="11" fill="#18181B" />

        {/* Hair bangs */}
        <rect x="33" y="20" width="14" height="3" fill="#18181B" />
        <rect x="35" y="20" width="3" height="1" fill="#3F3F46" />
        <rect x="41" y="21" width="2" height="1" fill="#3F3F46" />

        {/* Warm pixel face */}
        <rect x="33" y="23" width="14" height="7" fill="#F6D4B1" />
        <rect x="34" y="30" width="12" height="1" fill="#E8BE96" />

        {/* Signature Round 8-bit Glasses */}
        <rect x="33" y="24" width="6" height="4" fill="#18181B" />
        <rect x="41" y="24" width="6" height="4" fill="#18181B" />
        <rect x="39" y="25" width="2" height="1" fill="#18181B" />
        {/* Lenses + bright pixel glint */}
        <rect x="34" y="25" width="4" height="2" fill="#FFFDF8" />
        <rect x="42" y="25" width="4" height="2" fill="#FFFDF8" />
        {/* Pupils */}
        <rect x="36" y="25" width="2" height="2" fill="#18181B" />
        <rect x="44" y="25" width="2" height="2" fill="#18181B" />
        <rect x="36" y="25" width="1" height="1" fill="#FFFDF8" />
        <rect x="44" y="25" width="1" height="1" fill="#FFFDF8" />

        {/* Rosy pixel cheeks + expression */}
        <rect x="34" y="28" width="2" height="1" fill="#F09AA0" />
        <rect x="44" y="28" width="2" height="1" fill="#F09AA0" />
        {isCheer ? (
          <>
            <rect x="38" y="28" width="4" height="2" fill="#18181B" />
            <rect x="39" y="29" width="2" height="1" fill="#E86F51" />
          </>
        ) : (
          <rect x="38" y="28" width="4" height="1" fill="#18181B" />
        )}

        {/* Hoodie Torso behind desk */}
        <rect x="30" y="31" width="20" height="7" fill="#18181B" />
        <rect x="31" y="31" width="18" height="7" fill="#232326" />
        {/* Coral collar accent + cream hoodie drawstrings */}
        <rect x="35" y="31" width="10" height="1" fill="#E86F51" />
        <rect x="36" y="32" width="1" height="5" fill="#FAF6EE" />
        <rect x="43" y="32" width="1" height="5" fill="#FAF6EE" />

        {/* Mode-specific pixel hands & props */}
        {isCheer ? (
          <g>
            {/* Raised cheering arms */}
            <rect x="27" y="26" width="4" height="7" fill="#18181B" />
            <rect x="28" y="27" width="2" height="5" fill="#232326" />
            <rect x="27" y="24" width="4" height="3" fill="#F6D4B1" />
            <rect x="49" y="26" width="4" height="7" fill="#18181B" />
            <rect x="50" y="27" width="2" height="5" fill="#232326" />
            <rect x="49" y="24" width="4" height="3" fill="#F6D4B1" />
            {/* Tiny floating Ochre pixel stars */}
            <rect x="24" y="19" width="3" height="1" fill="#F4D37B" />
            <rect x="25" y="18" width="1" height="3" fill="#F4D37B" />
            <rect x="53" y="18" width="3" height="1" fill="#E86F51" />
            <rect x="54" y="17" width="1" height="3" fill="#E86F51" />
          </g>
        ) : isCoffee ? (
          <g>
            {/* Left hand resting, right hand holding steaming pixel mug beside hoodie */}
            <rect x="28" y="34" width="3" height="4" fill="#232326" />
            <rect x="29" y="36" width="3" height="2" fill="#F6D4B1" />
            <rect x="49" y="32" width="3" height="6" fill="#232326" />
            <rect x="50" y="33" width="2" height="3" fill="#F6D4B1" />
            <rect x="51" y="31" width="7" height="6" fill="#18181B" />
            <rect x="52" y="32" width="5" height="4" fill="#FFFDF8" />
            <rect x="53" y="33" width="3" height="1" fill="#E86F51" />
            <rect x="58" y="32" width="2" height="4" fill="#18181B" />
            <rect x="58" y="33" width="1" height="2" fill="#FAF6EE" />
            {/* Clean rising steam curls in open space */}
            <rect x="53" y="28" width="1" height="2" fill="#E09A52" />
            <rect x="55" y="27" width="1" height="3" fill="#E09A52" />
          </g>
        ) : (
          <g>
            {/* Resting left hand + right hand holding glowing Coral stylus */}
            <rect x="28" y="34" width="3" height="4" fill="#232326" />
            <rect x="29" y="36" width="3" height="2" fill="#F6D4B1" />
            <rect x="49" y="32" width="3" height="6" fill="#232326" />
            <rect x="50" y="33" width="3" height="3" fill="#F6D4B1" />
            {/* Glowing Coral Stylus */}
            <rect x="52" y="27" width="2" height="7" fill="#E86F51" />
            <rect x="53" y="25" width="2" height="2" fill="#F4D37B" />
            <rect x="54" y="24" width="1" height="1" fill="#FFFDF8" />
          </g>
        )}
      </g>

      {/* Open Pixel Study Notebook in front of 3almny */}
      <rect x="24" y="37" width="32" height="3" fill="#18181B" />
      <rect x="25" y="38" width="14" height="1" fill="#FFFDF8" />
      <rect x="41" y="38" width="14" height="1" fill="#FFFDF8" />
      <rect x="39" y="38" width="2" height="1" fill="#E86F51" />

      {/* Steaming Coffee Mug on Right Side of Desk (visible in Study & Cheer) */}
      {!isCoffee ? (
        <g>
          <rect x="62" y="32" width="7" height="6" fill="#18181B" />
          <rect x="63" y="33" width="5" height="4" fill="#FFFDF8" />
          <rect x="64" y="34" width="3" height="1" fill="#E86F51" />
          <rect x="69" y="33" width="2" height="4" fill="#18181B" />
          <rect x="69" y="34" width="1" height="2" fill="#FAF6EE" />
          {/* Tiny pixel steam */}
          <rect x="64" y="29" width="1" height="2" fill="#E09A52" opacity="0.85" />
          <rect x="66" y="28" width="1" height="2" fill="#E09A52" opacity="0.85" />
        </g>
      ) : (
        /* Cute pixel plant when mug is in 3almny's hands */
        <g>
          <rect x="63" y="34" width="6" height="4" fill="#18181B" />
          <rect x="64" y="35" width="4" height="2" fill="#E86F51" />
          <rect x="64" y="30" width="2" height="4" fill="#B8E0A8" />
          <rect x="66" y="29" width="2" height="5" fill="#B8E0A8" />
          <rect x="63" y="31" width="1" height="2" fill="#18181B" />
          <rect x="68" y="31" width="1" height="2" fill="#18181B" />
        </g>
      )}
    </svg>
  );
}

export function AuthShell({
  heading,
  subheading,
  almyNote,
  children,
}: AuthShellProps) {
  const [sceneMode, setSceneMode] = useState<SceneMode>("study");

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
