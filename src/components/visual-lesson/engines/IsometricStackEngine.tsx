"use client";

import { useCallback, useMemo, useState } from "react";
import { AnimatePresence } from "motion/react";
import {
  IsoArrow,
  IsoCalloutPill,
  IsoPacket,
  IsoPlate,
  IsoStageSvg,
} from "@/components/visual-lesson/IsoPrimitives";
import type { VisualEngineProps } from "@/components/visual-lesson/engines/types";
import {
  ISO_VIEWBOX_HEIGHT,
  ISO_VIEWBOX_WIDTH,
  type IsoPoint,
} from "@/lib/visual-lesson/iso-math";

export function IsometricStackEngine({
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
  const [pathMap, setPathMap] = useState<Record<string, SVGPathElement | null>>(
    {}
  );

  const handlePathElement = useCallback(
    (arrowId: string, el: SVGPathElement | null) => {
      setPathMap((prev) => {
        if (prev[arrowId] === el) return prev;
        return { ...prev, [arrowId]: el };
      });
    },
    []
  );

  const scene = step?.sceneState;

  // Sort slabs bottom-to-top by gridZ (then gridY/gridX) so top slabs render in front
  const sortedSlabs = useMemo(() => {
    const nodes = scene?.nodes ?? [];
    return [...nodes].sort((a, b) => {
      const zDiff = (a.gridZ ?? 0) - (b.gridZ ?? 0);
      if (zDiff !== 0) return zDiff;
      return a.gridY - b.gridY || a.gridX - b.gridX;
    });
  }, [scene?.nodes]);

  const stackLayout = useMemo(() => {
    const count = Math.max(1, sortedSlabs.length);
    const layerSpacing = Math.min(64, Math.max(46, 250 / Math.max(1, count)));
    const totalSpan = (count - 1) * layerSpacing;
    const baseY = ISO_VIEWBOX_HEIGHT / 2 + totalSpan / 2 - 6;
    const centerX = ISO_VIEWBOX_WIDTH / 2 - 22;

    const map = new Map<string, IsoPoint>();
    sortedSlabs.forEach((node, idx) => {
      map.set(node.id, {
        sx: centerX,
        sy: baseY - idx * layerSpacing,
      });
    });

    return { map, centerX, baseY, layerSpacing };
  }, [sortedSlabs]);

  if (!step || !scene) return null;

  const isTargetMode =
    activeCheckpoint?.kind === "click_node" && !isCheckpointUnlocked;
  const packetIndexByArrow = new Map<string, number>();

  return (
    <div
      data-testid="engine-isometric-stack"
      className="relative overflow-hidden rounded-xl border-[1.5px] border-[#D8CFC0] bg-[#FAF6EE]"
    >
      <IsoStageSvg ariaLabel={`${module.title} — ${step.heading}`}>
        {/* Subtle Vertical Stack Guide Spine */}
        {sortedSlabs.length > 1 ? (
          <line
            x1={stackLayout.centerX - 142}
            y1={
              stackLayout.baseY -
              (sortedSlabs.length - 1) * stackLayout.layerSpacing
            }
            x2={stackLayout.centerX - 142}
            y2={stackLayout.baseY + 12}
            stroke="#D8CFC0"
            strokeWidth="2"
            strokeDasharray="4 4"
          />
        ) : null}

        {/* Vertically Stacked 3D Isometric Plates (bottom-to-top) */}
        <AnimatePresence>
          {sortedSlabs.map((node, idx) => {
            const pt = stackLayout.map.get(node.id);
            if (!pt) return null;
            return (
              <g key={node.id}>
                {/* Layer index marker on left guide spine */}
                <g
                  transform={`translate(${stackLayout.centerX - 166}, ${pt.sy + 4})`}
                  pointerEvents="none"
                >
                  <rect
                    x="-14"
                    y="-9"
                    width="28"
                    height="18"
                    rx="4"
                    fill={node.emphasis === "active" ? "#F4D37B" : "#FFFDF8"}
                    stroke="#18181B"
                    strokeWidth="1.4"
                  />
                  <text
                    x="0"
                    y="3.5"
                    textAnchor="middle"
                    fill="#18181B"
                    fontFamily="var(--font-jetbrains-mono), ui-monospace, monospace"
                    fontWeight="700"
                    fontSize="9.5"
                  >
                    L{idx + 1}
                  </text>
                </g>

                <IsoPlate
                  node={node}
                  sx={pt.sx}
                  sy={pt.sy}
                  isHighlighted={highlightedNodeId === node.id}
                  isTargetable={isTargetMode}
                  isWrong={wrongNodeId === node.id}
                  isPassed={passedNodeId === node.id}
                  onClick={onNodeClick}
                />
              </g>
            );
          })}
        </AnimatePresence>

        {/* Vertical Data Flow Arrows Along Left/Right Flank */}
        <g>
          {scene.arrows.map((arrow) => {
            const fromPt = stackLayout.map.get(arrow.from);
            const toPt = stackLayout.map.get(arrow.to);
            if (!fromPt || !toPt) return null;
            const goingDown = toPt.sy > fromPt.sy;
            const flankOffset = goingDown ? -128 : 138;
            return (
              <IsoArrow
                key={arrow.id}
                arrow={{
                  ...arrow,
                  curved: arrow.curved ?? true,
                }}
                from={{ sx: fromPt.sx + flankOffset, sy: fromPt.sy }}
                to={{ sx: toPt.sx + flankOffset, sy: toPt.sy }}
                lift={18}
                replayNonce={replayNonce}
                playbackSpeed={playbackSpeed}
                onPathElement={handlePathElement}
              />
            );
          })}
        </g>

        {/* Packets Flowing Through Stack Layers */}
        <g>
          {scene.packets.map((packet) => {
            const pathEl = pathMap[packet.arrowId] ?? null;
            const prevIdx = packetIndexByArrow.get(packet.arrowId) ?? 0;
            packetIndexByArrow.set(packet.arrowId, prevIdx + 1);
            return (
              <IsoPacket
                key={packet.id}
                packet={packet}
                pathElement={pathEl}
                isPlaying={isPlaying}
                playbackSpeed={playbackSpeed}
                replayNonce={replayNonce}
                phaseOffset={prevIdx * 0.35}
              />
            );
          })}
        </g>

        {/* Callout Pills */}
        <AnimatePresence>
          {scene.callouts.map((callout, idx) => {
            const anchor = stackLayout.map.get(callout.targetNodeId);
            if (!anchor) return null;
            const targetNode = sortedSlabs.find(
              (n) => n.id === callout.targetNodeId
            );
            const xShift = targetNode?.emphasis === "active" ? 28 : 0;
            return (
              <IsoCalloutPill
                key={`${callout.targetNodeId}-${idx}`}
                callout={callout}
                anchor={{ sx: anchor.sx + xShift, sy: anchor.sy }}
                yOffset={-52}
              />
            );
          })}
        </AnimatePresence>
      </IsoStageSvg>
    </div>
  );
}
