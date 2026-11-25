"use client";

import { useEffect, useMemo, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { Sparkles } from "lucide-react";
import {
  IsoCube,
  IsoStageSvg,
  useIsoDefs,
} from "@/components/visual-lesson/IsoPrimitives";
import type { VisualEngineProps } from "@/components/visual-lesson/engines/types";
import {
  MathBlock,
  MathInline,
  RichMathText,
} from "@/components/math/MathRenderer";
import {
  getCubeFacePolygons,
  ISO_VIEWBOX_WIDTH,
  projectIso,
  truncateIsoText,
} from "@/lib/visual-lesson/iso-math";
import type {
  MathSpec,
  MathTokenColor,
  VisualNode,
} from "@/lib/visual-lesson/types";

const TOKEN_COLOR_CLASSES: Record<
  MathTokenColor,
  { idle: string; active: string; dot: string }
> = {
  coral: {
    idle: "bg-[#FAD2C6]/65 border-[#18181B] text-[#18181B]",
    active: "bg-[#E86F51] border-[#18181B] text-[#FFFDF8] shadow-[2px_2px_0px_#18181B]",
    dot: "#E86F51",
  },
  butter: {
    idle: "bg-[#F4D37B]/55 border-[#18181B] text-[#18181B]",
    active: "bg-[#F4D37B] border-[#18181B] text-[#18181B] shadow-[2px_2px_0px_#18181B]",
    dot: "#E09A52",
  },
  mint: {
    idle: "bg-[#B8E0A8]/55 border-[#18181B] text-[#18181B]",
    active: "bg-[#B8E0A8] border-[#18181B] text-[#18181B] shadow-[2px_2px_0px_#18181B]",
    dot: "#3B873A",
  },
  lavender: {
    idle: "bg-[#DDD6FE]/65 border-[#18181B] text-[#18181B]",
    active: "bg-[#DDD6FE] border-[#18181B] text-[#18181B] shadow-[2px_2px_0px_#18181B]",
    dot: "#7C3AED",
  },
  ochre: {
    idle: "bg-[#E09A52]/45 border-[#18181B] text-[#18181B]",
    active: "bg-[#E09A52] border-[#18181B] text-[#18181B] shadow-[2px_2px_0px_#18181B]",
    dot: "#C27D35",
  },
};

export function MathIntuitionEngine({
  module,
  step,
  isPlaying,
  playbackSpeed,
  replayNonce,
  activeCheckpoint,
  isCheckpointUnlocked,
  onNodeClick,
  highlightedNodeId,
  wrongNodeId,
  passedNodeId,
}: VisualEngineProps) {
  const [selectedTokenIdx, setSelectedTokenIdx] = useState<number>(0);

  const mathSpec = step?.sceneState.mathSpec ?? null;
  const tokens = mathSpec?.tokens ?? [];

  // Reset selected token cleanly when stepping to a new step
  useEffect(() => {
    setSelectedTokenIdx(0);
  }, [step?.stepIndex, module.moduleId]);

  const activeToken = tokens[selectedTokenIdx] ?? tokens[0] ?? null;
  const effectiveHighlightId =
    highlightedNodeId ?? activeToken?.linkedNodeId ?? null;

  if (!step) return null;

  const isTargetMode =
    activeCheckpoint?.kind === "click_node" && !isCheckpointUnlocked;

  return (
    <div
      data-testid="engine-math-intuition"
      className="flex flex-col gap-3 rounded-xl border-[1.5px] border-[#D8CFC0] bg-[#FAF6EE] p-3 sm:p-4"
    >
      {/* Top: Equation Anatomy Bar */}
      {mathSpec ? (
        <div className="rounded-xl border-[1.5px] border-[#18181B] bg-[#FFFDF8] p-3.5 shadow-[3px_3px_0px_#18181B]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1 rounded-[4px] border border-[#18181B] bg-[#DDD6FE] px-2 py-0.5 font-mono text-[10px] font-bold tracking-wider text-[#18181B] uppercase">
              <Sparkles className="h-3 w-3 text-[#18181B]" />
              Formula Anatomy · Tap any symbol
            </span>
            {mathSpec.plotType ? (
              <span className="font-mono text-[10px] font-bold text-[#57534E] uppercase">
                {mathSpec.plotType.replace("_", " ")}
              </span>
            ) : null}
          </div>

          <div className="mt-2.5">
            <MathBlock
              latex={mathSpec.equationLatex}
              className="border-[#18181B]/20 bg-[#FAF6EE]"
            />
          </div>

          {/* Clickable Symbol Chips */}
          {tokens.length > 0 ? (
            <div className="mt-3 flex flex-wrap gap-2">
              {tokens.map((token, idx) => {
                const isSelected = idx === selectedTokenIdx;
                const styles =
                  TOKEN_COLOR_CLASSES[token.color] ??
                  TOKEN_COLOR_CLASSES.butter;
                return (
                  <button
                    key={`${token.name}-${idx}`}
                    type="button"
                    aria-pressed={isSelected}
                    data-testid={`math-token-chip-${idx}`}
                    onClick={() => setSelectedTokenIdx(idx)}
                    className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border-[1.5px] px-2.5 py-1 text-xs font-bold transition-transform hover:-translate-y-0.5 ${
                      isSelected ? styles.active : styles.idle
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className="h-2 w-2 rounded-full border border-[#18181B]"
                      style={{ backgroundColor: styles.dot }}
                    />
                    <MathInline latex={token.symbolLatex} />
                    <span className="font-mono text-[11px]">{token.name}</span>
                  </button>
                );
              })}
            </div>
          ) : null}

          {/* Plain-English Symbol Intuition Strip */}
          {activeToken ? (
            <div
              data-testid="math-token-meaning"
              className="mt-2.5 rounded-lg border border-[#D8CFC0] bg-[#FAF6EE] px-3 py-2 text-xs text-[#18181B]"
            >
              <div className="flex items-center gap-2 font-mono text-[11px] font-bold text-[#18181B]">
                <MathInline latex={activeToken.symbolLatex} />
                <span>— {activeToken.name}</span>
              </div>
              <div className="mt-0.5">
                <RichMathText text={activeToken.meaning} />
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Bottom: 2.5D Geometric Intuition Plot */}
      <div className="overflow-hidden rounded-xl border-[1.5px] border-[#D8CFC0] bg-[#FAF6EE]">
        <IsoStageSvg
          viewBox={`0 0 ${ISO_VIEWBOX_WIDTH} 340`}
          ariaLabel={`${module.title} geometric math intuition`}
        >
          <MathGeometricPlot
            mathSpec={mathSpec}
            nodes={step.sceneState.nodes}
            isPlaying={isPlaying}
            playbackSpeed={playbackSpeed}
            replayNonce={replayNonce}
            highlightedNodeId={effectiveHighlightId}
            isTargetMode={isTargetMode}
            wrongNodeId={wrongNodeId}
            passedNodeId={passedNodeId}
            onNodeClick={onNodeClick}
          />
        </IsoStageSvg>
      </div>
    </div>
  );
}

function MathGeometricPlot({
  mathSpec,
  nodes,
  isPlaying,
  playbackSpeed,
  replayNonce,
  highlightedNodeId,
  isTargetMode,
  wrongNodeId,
  passedNodeId,
  onNodeClick,
}: {
  mathSpec: MathSpec | null;
  nodes: VisualNode[];
  isPlaying: boolean;
  playbackSpeed: number;
  replayNonce: number;
  highlightedNodeId?: string | null;
  isTargetMode: boolean;
  wrongNodeId?: string | null;
  passedNodeId?: string | null;
  onNodeClick?: (nodeId: string) => void;
}) {
  const plotType = mathSpec?.plotType ?? "curve_descent";
  const rawValues = mathSpec?.plotValues ?? [];
  const plotValues =
    rawValues.length >= 2 ? rawValues : [0.92, 0.58, 0.31, 0.14, 0.08];
  const plotLabels = mathSpec?.plotLabels ?? [];
  const activePlotIndex = Math.max(
    0,
    Math.min(
      plotValues.length - 1,
      mathSpec?.activePlotIndex ?? Math.floor(plotValues.length / 2)
    )
  );

  if (plotType === "bar_weights") {
    return (
      <BarWeightsPlot
        values={plotValues}
        labels={plotLabels}
        nodes={nodes}
        activeIndex={activePlotIndex}
        replayNonce={replayNonce}
        highlightedNodeId={highlightedNodeId}
        isTargetMode={isTargetMode}
        wrongNodeId={wrongNodeId}
        passedNodeId={passedNodeId}
        onNodeClick={onNodeClick}
      />
    );
  }

  if (plotType === "state_grid") {
    return (
      <StateGridPlot
        values={plotValues}
        labels={plotLabels}
        nodes={nodes}
        activeIndex={activePlotIndex}
        highlightedNodeId={highlightedNodeId}
        isTargetMode={isTargetMode}
        wrongNodeId={wrongNodeId}
        passedNodeId={passedNodeId}
        onNodeClick={onNodeClick}
      />
    );
  }

  if (plotType === "tree_branches") {
    return (
      <TreeBranchesPlot
        values={plotValues}
        labels={plotLabels}
        nodes={nodes}
        activeIndex={activePlotIndex}
        replayNonce={replayNonce}
        playbackSpeed={playbackSpeed}
        highlightedNodeId={highlightedNodeId}
        isTargetMode={isTargetMode}
        wrongNodeId={wrongNodeId}
        passedNodeId={passedNodeId}
        onNodeClick={onNodeClick}
      />
    );
  }

  return (
    <CurveDescentPlot
      values={plotValues}
      labels={plotLabels}
      nodes={nodes}
      activeIndex={activePlotIndex}
      isPlaying={isPlaying}
      playbackSpeed={playbackSpeed}
      replayNonce={replayNonce}
      highlightedNodeId={highlightedNodeId}
      isTargetMode={isTargetMode}
      wrongNodeId={wrongNodeId}
      passedNodeId={passedNodeId}
      onNodeClick={onNodeClick}
    />
  );
}

function CurveDescentPlot({
  values,
  labels,
  nodes,
  activeIndex,
  isPlaying,
  playbackSpeed,
  replayNonce,
  highlightedNodeId,
  isTargetMode,
  wrongNodeId,
  passedNodeId,
  onNodeClick,
}: {
  values: number[];
  labels: string[];
  nodes: VisualNode[];
  activeIndex: number;
  isPlaying: boolean;
  playbackSpeed: number;
  replayNonce: number;
  highlightedNodeId?: string | null;
  isTargetMode: boolean;
  wrongNodeId?: string | null;
  passedNodeId?: string | null;
  onNodeClick?: (nodeId: string) => void;
}) {
  const shouldReduceMotion = useReducedMotion();
  const [animatedIdx, setAnimatedIdx] = useState(activeIndex);

  useEffect(() => {
    setAnimatedIdx(0);
    if (shouldReduceMotion || !isPlaying || activeIndex === 0) {
      setAnimatedIdx(activeIndex);
      return;
    }

    let current = 0;
    const stepMs = Math.max(240, Math.round(520 / playbackSpeed));
    const timer = window.setInterval(() => {
      current += 1;
      setAnimatedIdx(current);
      if (current >= activeIndex) {
        window.clearInterval(timer);
      }
    }, stepMs);

    return () => window.clearInterval(timer);
  }, [activeIndex, isPlaying, playbackSpeed, replayNonce, shouldReduceMotion]);

  const points = useMemo(() => {
    const minVal = Math.min(...values);
    const maxVal = Math.max(...values);
    const range = Math.max(0.001, maxVal - minVal);
    const leftX = 110;
    const rightX = ISO_VIEWBOX_WIDTH - 110;
    const topY = 66;
    const bottomY = 236;

    return values.map((v, idx) => {
      const ratio = values.length > 1 ? idx / (values.length - 1) : 0.5;
      const norm = (v - minVal) / range;
      const x = leftX + ratio * (rightX - leftX);
      const y = bottomY - norm * (bottomY - topY);
      const linkedNode = nodes[idx];
      return {
        id: linkedNode?.id ?? `plot_${idx}`,
        x,
        y,
        val: v,
        label:
          labels[idx] ??
          linkedNode?.label ??
          `t=${idx}`,
      };
    });
  }, [values, labels, nodes]);

  const curveD = useMemo(() => {
    if (points.length === 0) return "";
    if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
    let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
    for (let i = 1; i < points.length; i += 1) {
      const prev = points[i - 1];
      const curr = points[i];
      const cx = (prev.x + curr.x) / 2;
      d += ` C ${cx.toFixed(1)} ${prev.y.toFixed(1)}, ${cx.toFixed(1)} ${curr.y.toFixed(1)}, ${curr.x.toFixed(1)} ${curr.y.toFixed(1)}`;
    }
    return d;
  }, [points]);

  const ribbonD = useMemo(() => {
    if (points.length < 2) return "";
    const last = points[points.length - 1];
    const first = points[0];
    return `${curveD} L ${last.x.toFixed(1)} 274 L ${first.x.toFixed(1)} 274 Z`;
  }, [curveD, points]);

  const activePt = points[animatedIdx] ?? points[activeIndex] ?? points[0];

  return (
    <g>
      {/* 2.5D Isometric Valley Floor Plane */}
      <polygon
        points="68,268 380,308 692,268 380,226"
        fill="#F3EBDC"
        stroke="#D8CFC0"
        strokeWidth="1.5"
      />

      {/* Shaded Loss Ribbon Under Curve */}
      {ribbonD ? (
        <path d={ribbonD} fill="#F4D37B" opacity="0.22" />
      ) : null}

      {/* Main Loss Landscape Curve */}
      <motion.path
        key={`curve-${replayNonce}-${curveD}`}
        d={curveD}
        fill="none"
        stroke="#18181B"
        strokeWidth="3.5"
        strokeLinecap="round"
        initial={shouldReduceMotion ? false : { pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 0.7 / playbackSpeed, ease: "easeOut" }}
      />

      {/* Clickable Milestone Nodes Along the Curve */}
      {points.map((pt, idx) => {
        const isCurrent = idx === animatedIdx;
        const isHighlighted = highlightedNodeId === pt.id;
        const isPassed = passedNodeId === pt.id;
        const isWrong = wrongNodeId === pt.id;
        return (
          <g
            key={pt.id}
            data-testid={`iso-node-${pt.id}`}
            role={onNodeClick ? "button" : undefined}
            tabIndex={onNodeClick ? 0 : undefined}
            onClick={onNodeClick ? () => onNodeClick(pt.id) : undefined}
            onKeyDown={
              onNodeClick
                ? (e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onNodeClick(pt.id);
                    }
                  }
                : undefined
            }
            style={{ cursor: onNodeClick ? "pointer" : "default", outline: "none" }}
          >
            {/* Vertical drop stem to floor */}
            <line
              x1={pt.x}
              y1={pt.y + 8}
              x2={pt.x}
              y2={268}
              stroke="#C9BCA6"
              strokeWidth="1.3"
              strokeDasharray="3 3"
            />
            {isHighlighted || isPassed || isTargetMode ? (
              <circle
                cx={pt.x}
                cy={pt.y}
                r={isHighlighted || isPassed ? 15 : 13}
                fill="none"
                stroke={isPassed ? "#3B873A" : isHighlighted ? "#E86F51" : "#E09A52"}
                strokeWidth="2.2"
                strokeDasharray={isTargetMode && !isHighlighted ? "4 3" : undefined}
              />
            ) : null}
            <circle
              cx={pt.x}
              cy={pt.y}
              r={isCurrent ? 10 : 7.5}
              fill={
                isPassed
                  ? "#B8E0A8"
                  : isWrong
                    ? "#F09AA0"
                    : isCurrent
                      ? "#E86F51"
                      : "#FFFDF8"
              }
              stroke="#18181B"
              strokeWidth="2"
            />
            {/* Label pill underneath */}
            <text
              x={pt.x}
              y={288}
              textAnchor="middle"
              fill={isCurrent || isHighlighted ? "#18181B" : "#57534E"}
              fontFamily="var(--font-jetbrains-mono), ui-monospace, monospace"
              fontWeight="700"
              fontSize="10.5"
            >
              {truncateIsoText(pt.label, 14)}
            </text>
          </g>
        );
      })}

      {/* Animated Descending Ball Marker */}
      {activePt ? (
        <motion.g
          animate={{ x: activePt.x, y: activePt.y - 26 }}
          transition={
            shouldReduceMotion
              ? { duration: 0 }
              : { type: "spring", stiffness: 280, damping: 22 }
          }
          pointerEvents="none"
        >
          <rect x="-34" y="-13" width="70" height="22" rx="5" fill="#18181B" />
          <rect
            x="-36"
            y="-15"
            width="70"
            height="22"
            rx="5"
            fill="#F4D37B"
            stroke="#18181B"
            strokeWidth="1.6"
          />
          <text
            x="-1"
            y="0"
            textAnchor="middle"
            fill="#18181B"
            fontFamily="var(--font-jetbrains-mono), ui-monospace, monospace"
            fontWeight="700"
            fontSize="10"
          >
            {Number.isInteger(activePt.val)
              ? activePt.val
              : activePt.val.toFixed(2)}
          </text>
        </motion.g>
      ) : null}
    </g>
  );
}

function BarWeightsPlot({
  values,
  labels,
  nodes,
  activeIndex,
  replayNonce,
  highlightedNodeId,
  isTargetMode,
  wrongNodeId,
  passedNodeId,
  onNodeClick,
}: {
  values: number[];
  labels: string[];
  nodes: VisualNode[];
  activeIndex: number;
  replayNonce: number;
  highlightedNodeId?: string | null;
  isTargetMode: boolean;
  wrongNodeId?: string | null;
  passedNodeId?: string | null;
  onNodeClick?: (nodeId: string) => void;
}) {
  const shouldReduceMotion = useReducedMotion();
  const { coralHatchId, mintHatchId } = useIsoDefs();

  const maxVal = Math.max(0.001, ...values.map((v) => Math.abs(v)));
  const count = values.length;
  const spacing = Math.min(98, 540 / Math.max(1, count));
  const startX = ISO_VIEWBOX_WIDTH / 2 - ((count - 1) * spacing) / 2;
  const baseY = 248;

  return (
    <g>
      {/* Ground Baseline */}
      <line
        x1={startX - 52}
        y1={baseY + 18}
        x2={startX + (count - 1) * spacing + 52}
        y2={baseY + 18}
        stroke="#18181B"
        strokeWidth="2"
        strokeLinecap="round"
      />

      {values.map((val, idx) => {
        const nodeId = nodes[idx]?.id ?? `plot_${idx}`;
        const cx = startX + idx * spacing;
        const barH = Math.max(24, Math.round((Math.abs(val) / maxVal) * 145));
        const isActive = idx === activeIndex || highlightedNodeId === nodeId;
        const isPassed = passedNodeId === nodeId;
        const isWrong = wrongNodeId === nodeId;
        const topY = baseY - barH;
        const polys = getCubeFacePolygons(0, 0, 26, 13, barH);
        const labelText =
          labels[idx] ?? nodes[idx]?.label ?? `w${idx + 1}`;

        return (
          <motion.g
            key={`${nodeId}-${replayNonce}`}
            data-testid={`iso-node-${nodeId}`}
            initial={
              shouldReduceMotion
                ? { x: cx, y: topY, opacity: 1 }
                : { x: cx, y: baseY - 12, opacity: 0 }
            }
            animate={{ x: cx, y: topY, opacity: 1 }}
            transition={
              shouldReduceMotion
                ? { duration: 0 }
                : {
                    type: "spring",
                    stiffness: 280,
                    damping: 22,
                    delay: idx * 0.06,
                  }
            }
            role={onNodeClick ? "button" : undefined}
            tabIndex={onNodeClick ? 0 : undefined}
            onClick={onNodeClick ? () => onNodeClick(nodeId) : undefined}
            onKeyDown={
              onNodeClick
                ? (e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onNodeClick(nodeId);
                    }
                  }
                : undefined
            }
            style={{ cursor: onNodeClick ? "pointer" : "default", outline: "none" }}
          >
            <polygon
              points={polys.left}
              fill={
                isPassed
                  ? "#B8E0A8"
                  : isWrong
                    ? "#F09AA0"
                    : isActive
                      ? "#E86F51"
                      : "#DDD6FE"
              }
              stroke="#18181B"
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
            <polygon
              points={polys.right}
              fill={
                isPassed
                  ? "#91C37D"
                  : isWrong
                    ? "#D37980"
                    : isActive
                      ? "#C85538"
                      : "#BDB2EB"
              }
              stroke="#18181B"
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
            <polygon
              points={polys.top}
              fill={
                isPassed
                  ? `url(#${mintHatchId})`
                  : isActive
                    ? `url(#${coralHatchId})`
                    : "#ECE7FF"
              }
              stroke="#18181B"
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
            {isTargetMode && !isActive ? (
              <polygon
                points={polys.topRing}
                fill="none"
                stroke="#E09A52"
                strokeWidth="2"
                strokeDasharray="4 3"
              />
            ) : null}

            {/* Value pill above bar */}
            <text
              x="0"
              y="-20"
              textAnchor="middle"
              fill="#18181B"
              fontFamily="var(--font-jetbrains-mono), ui-monospace, monospace"
              fontWeight="700"
              fontSize="10.5"
            >
              {Number.isInteger(val) ? val : val.toFixed(2)}
            </text>

            {/* Label below baseline */}
            <text
              x="0"
              y={barH + 34}
              textAnchor="middle"
              fill={isActive ? "#18181B" : "#57534E"}
              fontFamily="var(--font-jetbrains-mono), ui-monospace, monospace"
              fontWeight="700"
              fontSize="10.5"
            >
              {truncateIsoText(labelText, 12)}
            </text>
          </motion.g>
        );
      })}
    </g>
  );
}

function StateGridPlot({
  values,
  labels,
  nodes,
  activeIndex,
  highlightedNodeId,
  isTargetMode,
  wrongNodeId,
  passedNodeId,
  onNodeClick,
}: {
  values: number[];
  labels: string[];
  nodes: VisualNode[];
  activeIndex: number;
  highlightedNodeId?: string | null;
  isTargetMode: boolean;
  wrongNodeId?: string | null;
  passedNodeId?: string | null;
  onNodeClick?: (nodeId: string) => void;
}) {
  const cols = values.length <= 4 ? 2 : 3;
  const originX = ISO_VIEWBOX_WIDTH / 2;
  const originY = 104;

  return (
    <g>
      {values.map((val, idx) => {
        const gx = idx % cols;
        const gy = Math.floor(idx / cols);
        const pt = projectIso(gx, gy, 0, originX, originY, 108, 54, 24);
        const nodeId = nodes[idx]?.id ?? `plot_${idx}`;
        const isActive = idx === activeIndex || highlightedNodeId === nodeId;
        const syntheticNode: VisualNode = nodes[idx] ?? {
          id: nodeId,
          label: labels[idx] ?? `S(${gx},${gy})`,
          value: Number.isInteger(val) ? String(val) : val.toFixed(2),
          gridX: gx,
          gridY: gy,
          style: isActive ? "coral_hatch" : val > 0 ? "mint" : "cream",
          emphasis: isActive ? "active" : "normal",
        };
        return (
          <IsoCube
            key={nodeId}
            node={syntheticNode}
            sx={pt.sx}
            sy={pt.sy}
            halfW={44}
            halfH={22}
            depth={isActive ? 26 : 18}
            isHighlighted={highlightedNodeId === nodeId}
            isTargetable={isTargetMode}
            isWrong={wrongNodeId === nodeId}
            isPassed={passedNodeId === nodeId}
            onClick={onNodeClick}
          />
        );
      })}
    </g>
  );
}

function TreeBranchesPlot({
  values,
  labels,
  nodes,
  activeIndex,
  replayNonce,
  playbackSpeed,
  highlightedNodeId,
  isTargetMode,
  wrongNodeId,
  passedNodeId,
  onNodeClick,
}: {
  values: number[];
  labels: string[];
  nodes: VisualNode[];
  activeIndex: number;
  replayNonce: number;
  playbackSpeed: number;
  highlightedNodeId?: string | null;
  isTargetMode: boolean;
  wrongNodeId?: string | null;
  passedNodeId?: string | null;
  onNodeClick?: (nodeId: string) => void;
}) {
  const shouldReduceMotion = useReducedMotion();
  const rootPos = { sx: ISO_VIEWBOX_WIDTH / 2, sy: 84 };
  const childCount = Math.max(2, Math.min(4, values.length - 1));
  const span = Math.min(460, childCount * 140);
  const startX = ISO_VIEWBOX_WIDTH / 2 - span / 2;

  const treeNodes = useMemo(() => {
    const rootNode: VisualNode = nodes[0] ?? {
      id: "plot_0",
      label: labels[0] ?? "Root",
      value: String(values[0] ?? 0),
      gridX: 1,
      gridY: 0,
      style: "butter",
      emphasis: activeIndex === 0 ? "active" : "normal",
    };

    const children = Array.from({ length: childCount }, (_, i) => {
      const idx = i + 1;
      const x =
        childCount > 1
          ? startX + (i / (childCount - 1)) * span
          : ISO_VIEWBOX_WIDTH / 2;
      const n: VisualNode = nodes[idx] ?? {
        id: `plot_${idx}`,
        label: labels[idx] ?? `Branch ${idx}`,
        value:
          values[idx] !== undefined
            ? Number.isInteger(values[idx])
              ? String(values[idx])
              : values[idx].toFixed(2)
            : "",
        gridX: i,
        gridY: 2,
        style: activeIndex === idx ? "coral_hatch" : "mint",
        emphasis: activeIndex === idx ? "active" : "normal",
      };
      return { node: n, sx: x, sy: 222 };
    });

    return { rootNode, children };
  }, [nodes, labels, values, activeIndex, childCount, startX, span]);

  return (
    <g>
      {/* Self-drawing tree branch lines */}
      {treeNodes.children.map((child, idx) => {
        const d = `M ${rootPos.sx} ${rootPos.sy + 26} Q ${rootPos.sx} ${(rootPos.sy + child.sy) / 2}, ${child.sx} ${child.sy - 24}`;
        return (
          <motion.path
            key={`branch-${child.node.id}-${replayNonce}`}
            d={d}
            fill="none"
            stroke={idx + 1 === activeIndex ? "#E86F51" : "#18181B"}
            strokeWidth={idx + 1 === activeIndex ? 3 : 2.2}
            strokeLinecap="round"
            initial={shouldReduceMotion ? false : { pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{
              duration: 0.5 / playbackSpeed,
              delay: idx * 0.08,
            }}
          />
        );
      })}

      {/* Root & Child Isometric Nodes */}
      <IsoCube
        node={treeNodes.rootNode}
        sx={rootPos.sx}
        sy={rootPos.sy}
        halfW={46}
        halfH={22}
        depth={22}
        isHighlighted={highlightedNodeId === treeNodes.rootNode.id}
        isTargetable={isTargetMode}
        isWrong={wrongNodeId === treeNodes.rootNode.id}
        isPassed={passedNodeId === treeNodes.rootNode.id}
        onClick={onNodeClick}
      />

      {treeNodes.children.map((child) => (
        <IsoCube
          key={child.node.id}
          node={child.node}
          sx={child.sx}
          sy={child.sy}
          halfW={42}
          halfH={20}
          depth={20}
          isHighlighted={highlightedNodeId === child.node.id}
          isTargetable={isTargetMode}
          isWrong={wrongNodeId === child.node.id}
          isPassed={passedNodeId === child.node.id}
          onClick={onNodeClick}
        />
      ))}
    </g>
  );
}
