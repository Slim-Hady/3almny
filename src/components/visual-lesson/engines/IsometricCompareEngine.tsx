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
  buildIsoArrowPath,
  computeIsoNodeBounds,
  formatIsoMathText,
  getBidirectionalArrowCurveMap,
  ISO_VIEWBOX_WIDTH,
  projectIso,
  relaxIsoPositions,
  resolveCalloutPlacements,
  sortNodesBackToFront,
  truncateIsoText,
  type IsoPoint,
  type IsoRect,
} from "@/lib/visual-lesson/iso-math";
import type { VisualNode } from "@/lib/visual-lesson/types";

function getNodeSide(node: VisualNode): "left" | "right" {
  if (node.group === "left" || node.group === "right") return node.group;
  return node.gridX >= 2.5 ? "right" : "left";
}

function layoutPlatformNodes(
  nodes: VisualNode[],
  platformCenter: IsoPoint,
  minDx: number,
  minDy: number
): Map<string, IsoPoint> {
  const map = new Map<string, IsoPoint>();
  if (nodes.length === 0) return map;

  // Deduplicate by node.id across module steps so positions remain rock-steady
  const uniqueNodes: VisualNode[] = [];
  const seen = new Set<string>();
  for (const n of nodes) {
    if (seen.has(n.id)) continue;
    seen.add(n.id);
    uniqueNodes.push(n);
  }

  const rawMap = new Map<string, IsoPoint>();
  for (const node of uniqueNodes) {
    const pt = projectIso(
      node.gridX,
      node.gridY,
      node.gridZ ?? 0,
      0,
      0,
      160,
      80,
      36
    );
    rawMap.set(node.id, {
      sx: platformCenter.sx + pt.sx,
      sy: platformCenter.sy + pt.sy,
    });
  }

  return relaxIsoPositions(uniqueNodes, rawMap, {
    minDx,
    minDy,
    boundsLeft: platformCenter.sx - 134,
    boundsRight: platformCenter.sx + 134,
    boundsTop: 184,
    boundsBottom: 506,
  });
}

const LEFT_CENTER: IsoPoint = { sx: 238, sy: 354 };
const RIGHT_CENTER: IsoPoint = { sx: 722, sy: 354 };
const PLATFORM_HALF_W = 218;
const PLATFORM_HALF_H = 182;
const PLATFORM_PLAQUE_Y = 58;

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

  const { sortedLeft, sortedRight, nodePositions, cubeSizing } = useMemo(() => {
    const nodes = scene?.nodes ?? [];
    const leftNodes = sortNodesBackToFront(
      nodes.filter((n) => getNodeSide(n) === "left")
    );
    const rightNodes = sortNodesBackToFront(
      nodes.filter((n) => getNodeSide(n) === "right")
    );

    const allLeft = module.steps
      .flatMap((s) => s.sceneState.nodes)
      .filter((n) => getNodeSide(n) === "left");
    const allRight = module.steps
      .flatMap((s) => s.sceneState.nodes)
      .filter((n) => getNodeSide(n) === "right");

    const uniqueLeftCount = new Set(allLeft.map((n) => n.id)).size;
    const uniqueRightCount = new Set(allRight.map((n) => n.id)).size;
    const maxSideCount = Math.max(uniqueLeftCount, uniqueRightCount);

    const sizing =
      maxSideCount <= 2
        ? { halfW: 52, halfH: 26, depth: 30, minDx: 212, minDy: 170 }
        : { halfW: 44, halfH: 22, depth: 26, minDx: 204, minDy: 158 };

    const leftMap = layoutPlatformNodes(
      allLeft.length > 0 ? allLeft : leftNodes,
      LEFT_CENTER,
      sizing.minDx,
      sizing.minDy
    );
    const rightMap = layoutPlatformNodes(
      allRight.length > 0 ? allRight : rightNodes,
      RIGHT_CENTER,
      sizing.minDx,
      sizing.minDy
    );

    const combined = new Map<string, IsoPoint>();
    for (const [k, v] of leftMap.entries()) combined.set(k, v);
    for (const [k, v] of rightMap.entries()) combined.set(k, v);

    for (const n of leftNodes) {
      if (!combined.has(n.id)) combined.set(n.id, LEFT_CENTER);
    }
    for (const n of rightNodes) {
      if (!combined.has(n.id)) combined.set(n.id, RIGHT_CENTER);
    }

    return {
      sortedLeft: leftNodes,
      sortedRight: rightNodes,
      nodePositions: combined,
      cubeSizing: sizing,
    };
  }, [scene?.nodes, module.steps]);

  const compareDiamond = useMemo(
    () => ({ halfW: cubeSizing.halfW, halfH: cubeSizing.halfH }),
    [cubeSizing.halfW, cubeSizing.halfH]
  );

  const arrowCurveMap = useMemo(
    () => getBidirectionalArrowCurveMap(scene?.arrows ?? []),
    [scene?.arrows]
  );

  const calloutPlacements = useMemo(() => {
    if (!scene || scene.callouts.length === 0) return [];
    const nodeBoxes = new Map<string, IsoRect>();
    for (const node of [...sortedLeft, ...sortedRight]) {
      const pt = nodePositions.get(node.id);
      if (!pt) continue;
      nodeBoxes.set(
        node.id,
        computeIsoNodeBounds(
          node,
          pt,
          cubeSizing.halfW,
          cubeSizing.halfH,
          cubeSizing.depth
        )
      );
    }

    // Keep callouts clear of the two platform title plaques at top
    const obstacleBoxes: IsoRect[] = [
      {
        left: LEFT_CENTER.sx - 144,
        right: LEFT_CENTER.sx + 144,
        top: PLATFORM_PLAQUE_Y - 36,
        bottom: PLATFORM_PLAQUE_Y + 22,
      },
      {
        left: RIGHT_CENTER.sx - 144,
        right: RIGHT_CENTER.sx + 144,
        top: PLATFORM_PLAQUE_Y - 36,
        bottom: PLATFORM_PLAQUE_Y + 22,
      },
    ];

    for (const arrow of scene.arrows) {
      if (!arrow.label) continue;
      const fromPt = nodePositions.get(arrow.from);
      const toPt = nodePositions.get(arrow.to);
      if (!fromPt || !toPt) continue;
      const curveInfo = arrowCurveMap.get(arrow.id);
      const geom = buildIsoArrowPath(fromPt, toPt, {
        curved: curveInfo?.curved ?? arrow.curved,
        curveDirection: curveInfo?.curveDirection ?? 1,
        fromDiamond: compareDiamond,
        toDiamond: compareDiamond,
        isSelfLoop: arrow.from === arrow.to,
      });
      const labelText = truncateIsoText(formatIsoMathText(arrow.label), 24);
      const labelW = Math.max(54, labelText.length * 7.6 + 22);
      obstacleBoxes.push({
        left: geom.labelPoint.x - labelW / 2 - 4,
        right: geom.labelPoint.x + labelW / 2 + 4,
        top: geom.labelPoint.y - 15,
        bottom: geom.labelPoint.y + 15,
      });
    }

    return resolveCalloutPlacements(scene.callouts, nodeBoxes, nodePositions, {
      arrowLabelBoxes: obstacleBoxes,
    });
  }, [
    scene,
    sortedLeft,
    sortedRight,
    nodePositions,
    arrowCurveMap,
    cubeSizing.halfW,
    cubeSizing.halfH,
    cubeSizing.depth,
    compareDiamond,
  ]);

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
          cx={LEFT_CENTER.sx}
          cy={LEFT_CENTER.sy}
          halfW={PLATFORM_HALF_W}
          halfH={PLATFORM_HALF_H}
          plaqueY={PLATFORM_PLAQUE_Y}
          title={leftLabel}
          accentColor="#B8E0A8"
          badgeText="SIDE A"
        />
        <IsoPlatform
          cx={RIGHT_CENTER.sx}
          cy={RIGHT_CENTER.sy}
          halfW={PLATFORM_HALF_W}
          halfH={PLATFORM_HALF_H}
          plaqueY={PLATFORM_PLAQUE_Y}
          title={rightLabel}
          accentColor="#F4D37B"
          badgeText="SIDE B"
        />

        {/* Center VS Neo-Brutalist Divider Badge */}
        <g transform={`translate(${ISO_VIEWBOX_WIDTH / 2}, 354)`} pointerEvents="none">
          <line
            x1="0"
            y1="-256"
            x2="0"
            y2="206"
            stroke="#D8CFC0"
            strokeWidth="1.6"
            strokeDasharray="5 5"
          />
          <rect
            x="-21"
            y="-16"
            width="46"
            height="36"
            rx="9"
            fill="#18181B"
          />
          <rect
            x="-23"
            y="-18"
            width="46"
            height="36"
            rx="9"
            fill="#E86F51"
            stroke="#18181B"
            strokeWidth="2.2"
          />
          <text
            x="0"
            y="5"
            textAnchor="middle"
            fill="#FFFDF8"
            fontFamily="var(--font-jetbrains-mono), ui-monospace, monospace"
            fontWeight="700"
            fontSize="14"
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
                halfW={cubeSizing.halfW}
                halfH={cubeSizing.halfH}
                depth={cubeSizing.depth}
                isHighlighted={highlightedNodeId === node.id}
                isTargetable={isTargetMode}
                isWrong={wrongNodeId === node.id}
                isPassed={passedNodeId === node.id}
                onClick={onNodeClick}
                allowShapeInference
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
            const curveInfo = arrowCurveMap.get(arrow.id);
            return (
              <IsoArrow
                key={arrow.id}
                arrow={{
                  ...arrow,
                  curved: curveInfo?.curved ?? arrow.curved,
                }}
                from={fromPt}
                to={toPt}
                curveDirection={curveInfo?.curveDirection ?? 1}
                fromDiamond={compareDiamond}
                toDiamond={compareDiamond}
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

        {/* Collision-Resolved Floating Callouts */}
        <AnimatePresence>
          {scene.callouts.map((callout, idx) => {
            const anchor = nodePositions.get(callout.targetNodeId);
            if (!anchor) return null;
            return (
              <IsoCalloutPill
                key={`${callout.targetNodeId}-${idx}`}
                callout={callout}
                anchor={anchor}
                placement={calloutPlacements[idx]}
              />
            );
          })}
        </AnimatePresence>
      </IsoStageSvg>
    </div>
  );
}
