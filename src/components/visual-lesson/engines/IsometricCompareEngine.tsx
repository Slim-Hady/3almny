"use client";

import { useCallback, useMemo, useState } from "react";
import { AnimatePresence } from "motion/react";
import {
  IsoArrow,
  IsoCalloutPill,
  IsoCube,
  IsoPacket,
  IsoPlatform,
  IsoStageSvg,
} from "@/components/visual-lesson/IsoPrimitives";
import type { VisualEngineProps } from "@/components/visual-lesson/engines/types";
import {
  projectIso,
  sortNodesBackToFront,
  type IsoPoint,
} from "@/lib/visual-lesson/iso-math";
import type { VisualNode } from "@/lib/visual-lesson/types";

function getNodeSide(node: VisualNode): "left" | "right" {
  if (node.group === "left" || node.group === "right") return node.group;
  return node.gridX >= 2.5 ? "right" : "left";
}

function layoutPlatformNodes(
  nodes: VisualNode[],
  platformCenter: IsoPoint
): Map<string, IsoPoint> {
  const map = new Map<string, IsoPoint>();
  if (nodes.length === 0) return map;

  // Normalize local coordinates inside each platform so left & right sides never collide
  const rawPts = nodes.map((node) => ({
    id: node.id,
    pt: projectIso(
      node.gridX,
      node.gridY,
      node.gridZ ?? 0,
      0,
      0,
      86,
      43,
      26
    ),
  }));

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const item of rawPts) {
    if (item.pt.sx < minX) minX = item.pt.sx;
    if (item.pt.sx > maxX) maxX = item.pt.sx;
    if (item.pt.sy < minY) minY = item.pt.sy;
    if (item.pt.sy > maxY) maxY = item.pt.sy;
  }

  const spanX = Math.max(1, maxX - minX);
  const spanY = Math.max(1, maxY - minY);
  const scale = Math.min(1, 185 / spanX, 110 / spanY);
  const midX = ((minX + maxX) / 2) * scale;
  const midY = ((minY + maxY) / 2) * scale;

  for (const item of rawPts) {
    map.set(item.id, {
      sx: platformCenter.sx + item.pt.sx * scale - midX,
      sy: platformCenter.sy - 14 + item.pt.sy * scale - midY,
    });
  }

  return map;
}

export function IsometricCompareEngine({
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

  const leftCenter: IsoPoint = { sx: 202, sy: 256 };
  const rightCenter: IsoPoint = { sx: 558, sy: 256 };

  const { sortedLeft, sortedRight, nodePositions } = useMemo(() => {
    const nodes = scene?.nodes ?? [];
    const leftNodes = sortNodesBackToFront(
      nodes.filter((n) => getNodeSide(n) === "left")
    );
    const rightNodes = sortNodesBackToFront(
      nodes.filter((n) => getNodeSide(n) === "right")
    );

    // Use all steps' nodes for each side to stabilize positions across steps
    const allLeft = module.steps
      .flatMap((s) => s.sceneState.nodes)
      .filter((n) => getNodeSide(n) === "left");
    const allRight = module.steps
      .flatMap((s) => s.sceneState.nodes)
      .filter((n) => getNodeSide(n) === "right");

    const leftMap = layoutPlatformNodes(
      allLeft.length > 0 ? allLeft : leftNodes,
      leftCenter
    );
    const rightMap = layoutPlatformNodes(
      allRight.length > 0 ? allRight : rightNodes,
      rightCenter
    );

    const combined = new Map<string, IsoPoint>();
    for (const [k, v] of leftMap.entries()) combined.set(k, v);
    for (const [k, v] of rightMap.entries()) combined.set(k, v);

    // Ensure current step nodes always have coordinates
    for (const n of leftNodes) {
      if (!combined.has(n.id)) combined.set(n.id, leftCenter);
    }
    for (const n of rightNodes) {
      if (!combined.has(n.id)) combined.set(n.id, rightCenter);
    }

    return {
      sortedLeft: leftNodes,
      sortedRight: rightNodes,
      nodePositions: combined,
    };
  }, [scene?.nodes, module.steps]);

  if (!step || !scene) return null;

  const leftLabel = scene.compareLabels?.left?.trim() || "Option A";
  const rightLabel = scene.compareLabels?.right?.trim() || "Option B";
  const isTargetMode =
    activeCheckpoint?.kind === "click_node" && !isCheckpointUnlocked;
  const packetIndexByArrow = new Map<string, number>();

  return (
    <div
      data-testid="engine-isometric-compare"
      className="relative overflow-hidden rounded-xl border-[1.5px] border-[#D8CFC0] bg-[#FAF6EE]"
    >
      <IsoStageSvg ariaLabel={`${module.title} — ${leftLabel} vs ${rightLabel}`}>
        {/* Left & Right Raised 2.5D Platforms */}
        <IsoPlatform
          cx={leftCenter.sx}
          cy={leftCenter.sy}
          halfW={156}
          halfH={96}
          title={leftLabel}
          accentColor="#B8E0A8"
          badgeText="SIDE A"
        />
        <IsoPlatform
          cx={rightCenter.sx}
          cy={rightCenter.sy}
          halfW={156}
          halfH={96}
          title={rightLabel}
          accentColor="#F4D37B"
          badgeText="SIDE B"
        />

        {/* Center VS Neo-Brutalist Divider Badge */}
        <g transform="translate(380, 240)" pointerEvents="none">
          <line
            x1="0"
            y1="-140"
            x2="0"
            y2="136"
            stroke="#D8CFC0"
            strokeWidth="1.5"
            strokeDasharray="5 5"
          />
          <rect
            x="-19"
            y="-14"
            width="42"
            height="32"
            rx="8"
            fill="#18181B"
          />
          <rect
            x="-21"
            y="-16"
            width="42"
            height="32"
            rx="8"
            fill="#E86F51"
            stroke="#18181B"
            strokeWidth="2"
          />
          <text
            x="0"
            y="4"
            textAnchor="middle"
            fill="#FFFDF8"
            fontFamily="var(--font-jetbrains-mono), ui-monospace, monospace"
            fontWeight="700"
            fontSize="12"
          >
            VS
          </text>
        </g>

        {/* Left & Right Nodes */}
        <AnimatePresence>
          {[...sortedLeft, ...sortedRight].map((node) => {
            const pt = nodePositions.get(node.id);
            if (!pt) return null;
            return (
              <IsoCube
                key={node.id}
                node={node}
                sx={pt.sx}
                sy={pt.sy}
                halfW={38}
                halfH={19}
                depth={22}
                isHighlighted={highlightedNodeId === node.id}
                isTargetable={isTargetMode}
                isWrong={wrongNodeId === node.id}
                isPassed={passedNodeId === node.id}
                onClick={onNodeClick}
              />
            );
          })}
        </AnimatePresence>

        {/* Arrows Animating Simultaneously on Both Platforms */}
        <g>
          {scene.arrows.map((arrow) => {
            const fromPt = nodePositions.get(arrow.from);
            const toPt = nodePositions.get(arrow.to);
            if (!fromPt || !toPt) return null;
            return (
              <IsoArrow
                key={arrow.id}
                arrow={arrow}
                from={{ sx: fromPt.sx, sy: fromPt.sy - 6 }}
                to={{ sx: toPt.sx, sy: toPt.sy - 6 }}
                replayNonce={replayNonce}
                playbackSpeed={playbackSpeed}
                onPathElement={handlePathElement}
              />
            );
          })}
        </g>

        {/* Animated Packets */}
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
                phaseOffset={prevIdx * 0.34}
              />
            );
          })}
        </g>

        {/* Floating Callouts */}
        <AnimatePresence>
          {scene.callouts.map((callout, idx) => {
            const anchor = nodePositions.get(callout.targetNodeId);
            if (!anchor) return null;
            return (
              <IsoCalloutPill
                key={`${callout.targetNodeId}-${idx}`}
                callout={callout}
                anchor={anchor}
                yOffset={-46}
              />
            );
          })}
        </AnimatePresence>
      </IsoStageSvg>
    </div>
  );
}
