"use client";

import { useCallback, useMemo, useState } from "react";
import { AnimatePresence } from "motion/react";
import {
  IsoArrow,
  IsoCalloutPill,
  IsoCube,
  IsoPacket,
  IsoStageSvg,
} from "@/components/visual-lesson/IsoPrimitives";
import type { VisualEngineProps } from "@/components/visual-lesson/engines/types";
import {
  computeIsoOrigin,
  getCubeFacePolygons,
  projectIso,
  sortNodesBackToFront,
  type IsoPoint,
} from "@/lib/visual-lesson/iso-math";

export function IsometricFlowEngine({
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

  const allModuleNodes = useMemo(
    () => module.steps.flatMap((s) => s.sceneState.nodes),
    [module.steps]
  );

  const viewport = useMemo(
    () =>
      computeIsoOrigin(allModuleNodes, {
        padX: 108,
        padTop: 94,
        padBottom: 94,
      }),
    [allModuleNodes]
  );

  const scene = step?.sceneState;
  const sortedNodes = useMemo(
    () => sortNodesBackToFront(scene?.nodes ?? []),
    [scene?.nodes]
  );

  const nodePositions = useMemo(() => {
    const map = new Map<string, IsoPoint>();
    for (const node of sortedNodes) {
      map.set(
        node.id,
        projectIso(
          node.gridX,
          node.gridY,
          node.gridZ ?? 0,
          viewport.originX,
          viewport.originY,
          viewport.tileW,
          viewport.tileH,
          viewport.zStep
        )
      );
    }
    return map;
  }, [sortedNodes, viewport]);

  // Ground floor tiles for visual depth grounding
  const floorTiles = useMemo(() => {
    const seen = new Set<string>();
    const tiles: { key: string; pt: IsoPoint }[] = [];
    for (const node of allModuleNodes) {
      const k = `${Math.round(node.gridX)}:${Math.round(node.gridY)}`;
      if (seen.has(k)) continue;
      seen.add(k);
      tiles.push({
        key: k,
        pt: projectIso(
          node.gridX,
          node.gridY,
          0,
          viewport.originX,
          viewport.originY,
          viewport.tileW,
          viewport.tileH,
          viewport.zStep
        ),
      });
    }
    return tiles;
  }, [allModuleNodes, viewport]);

  if (!step || !scene) return null;

  const isTargetMode =
    activeCheckpoint?.kind === "click_node" && !isCheckpointUnlocked;
  const cubeHalfW = Math.max(36, Math.min(48, viewport.tileW * 0.42));
  const cubeHalfH = cubeHalfW / 2;
  const cubeDepth = Math.max(22, Math.min(30, viewport.tileH * 0.5));

  // Count packets per arrow so multiple packets on the same arrow stay spaced out
  const packetIndexByArrow = new Map<string, number>();

  return (
    <div
      data-testid="engine-isometric-flow"
      className="relative overflow-hidden rounded-xl border-[1.5px] border-[#D8CFC0] bg-[#FAF6EE]"
    >
      <IsoStageSvg ariaLabel={`${module.title} — ${step.heading}`}>
        {/* Subtle Isometric Floor Pads */}
        <g opacity="0.65">
          {floorTiles.map((tile) => {
            const pad = getCubeFacePolygons(
              tile.pt.sx,
              tile.pt.sy + cubeDepth,
              cubeHalfW + 8,
              cubeHalfH + 4,
              0
            );
            return (
              <polygon
                key={tile.key}
                points={pad.top}
                fill="#F4EDE0"
                stroke="#DFD5C3"
                strokeWidth="1.2"
              />
            );
          })}
        </g>

        {/* 2.5D Isometric Cubes (Painter's Algorithm sorted, keyed by stable node.id) */}
        <AnimatePresence>
          {sortedNodes.map((node) => {
            const pt = nodePositions.get(node.id);
            if (!pt) return null;
            return (
              <IsoCube
                key={node.id}
                node={node}
                sx={pt.sx}
                sy={pt.sy}
                halfW={cubeHalfW}
                halfH={cubeHalfH}
                depth={cubeDepth}
                isHighlighted={highlightedNodeId === node.id}
                isTargetable={isTargetMode}
                isWrong={wrongNodeId === node.id}
                isPassed={passedNodeId === node.id}
                onClick={onNodeClick}
              />
            );
          })}
        </AnimatePresence>

        {/* Self-Drawing Isometric Connector Arrows */}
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

        {/* Animated Packets Riding Exact Arrow Curves */}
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

        {/* Floating Neo-Brutalist Callout Pills */}
        <AnimatePresence>
          {scene.callouts.map((callout, idx) => {
            const anchor = nodePositions.get(callout.targetNodeId);
            if (!anchor) return null;
            return (
              <IsoCalloutPill
                key={`${callout.targetNodeId}-${idx}`}
                callout={callout}
                anchor={anchor}
                yOffset={-cubeHalfH - 36}
              />
            );
          })}
        </AnimatePresence>
      </IsoStageSvg>
    </div>
  );
}
