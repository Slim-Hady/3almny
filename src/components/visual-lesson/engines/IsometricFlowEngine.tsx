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
  buildIsoArrowPath,
  computeIsoNodeBounds,
  computeIsoOrigin,
  formatIsoMathText,
  getBidirectionalArrowCurveMap,
  getCubeFacePolygons,
  ISO_VIEWBOX_HEIGHT,
  ISO_VIEWBOX_WIDTH,
  projectIso,
  relaxIsoPositions,
  resolveCalloutPlacements,
  sortNodesBackToFront,
  truncateIsoText,
  type IsoPoint,
  type IsoRect,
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

  const uniqueNodeCount = useMemo(() => {
    const ids = new Set<string>();
    for (const n of allModuleNodes) ids.add(n.id);
    return ids.size;
  }, [allModuleNodes]);

  const sizing = useMemo(() => {
    if (uniqueNodeCount <= 3) {
      return {
        cubeHalfW: 64,
        cubeHalfH: 32,
        cubeDepth: 36,
        minDx: 260,
        minDy: 195,
        maxScale: 1.25,
      };
    }
    if (uniqueNodeCount === 4) {
      return {
        cubeHalfW: 58,
        cubeHalfH: 29,
        cubeDepth: 33,
        minDx: 235,
        minDy: 175,
        maxScale: 1.15,
      };
    }
    return {
      cubeHalfW: 50,
      cubeHalfH: 25,
      cubeDepth: 29,
      minDx: 205,
      minDy: 158,
      maxScale: 1.05,
    };
  }, [uniqueNodeCount]);

  const viewport = useMemo(
    () =>
      computeIsoOrigin(allModuleNodes, {
        padX: 142,
        padTop: 132,
        padBottom: 118,
        maxScale: sizing.maxScale,
      }),
    [allModuleNodes, sizing.maxScale]
  );

  // Module-wide deconflicted positions so nodes stay spacious AND never jump across steps
  const stableNodePositions = useMemo(() => {
    const rawMap = new Map<string, IsoPoint>();
    for (const node of allModuleNodes) {
      if (rawMap.has(node.id)) continue;
      rawMap.set(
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

    return relaxIsoPositions(allModuleNodes, rawMap, {
      minDx: sizing.minDx,
      minDy: sizing.minDy,
      boundsLeft: 138,
      boundsRight: ISO_VIEWBOX_WIDTH - 138,
      boundsTop: 128,
      boundsBottom: ISO_VIEWBOX_HEIGHT - 114,
    });
  }, [allModuleNodes, viewport, sizing.minDx, sizing.minDy]);

  const scene = step?.sceneState;
  const sortedNodes = useMemo(
    () => sortNodesBackToFront(scene?.nodes ?? []),
    [scene?.nodes]
  );

  const nodePositions = useMemo(() => {
    const map = new Map<string, IsoPoint>();
    for (const node of sortedNodes) {
      const relaxed = stableNodePositions.get(node.id);
      if (relaxed) {
        map.set(node.id, relaxed);
      } else {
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
    }
    return map;
  }, [sortedNodes, stableNodePositions, viewport]);

  // Ground floor tiles aligned exactly beneath the relaxed module positions
  const floorTiles = useMemo(() => {
    const seen = new Set<string>();
    const tiles: { key: string; pt: IsoPoint }[] = [];
    for (const node of allModuleNodes) {
      if (seen.has(node.id)) continue;
      seen.add(node.id);
      const pt = stableNodePositions.get(node.id);
      if (!pt) continue;
      tiles.push({
        key: node.id,
        pt: { sx: pt.sx, sy: pt.sy + (node.gridZ ?? 0) * viewport.zStep },
      });
    }
    return tiles;
  }, [allModuleNodes, stableNodePositions, viewport.zStep]);

  const { cubeHalfW, cubeHalfH, cubeDepth } = sizing;
  const cubeDiamond = useMemo(
    () => ({ halfW: cubeHalfW, halfH: cubeHalfH }),
    [cubeHalfW, cubeHalfH]
  );

  const arrowCurveMap = useMemo(
    () => getBidirectionalArrowCurveMap(scene?.arrows ?? []),
    [scene?.arrows]
  );

  const calloutPlacements = useMemo(() => {
    if (!scene || scene.callouts.length === 0) return [];
    const nodeBoxes = new Map<string, IsoRect>();
    for (const node of sortedNodes) {
      const pt = nodePositions.get(node.id);
      if (!pt) continue;
      nodeBoxes.set(
        node.id,
        computeIsoNodeBounds(node, pt, cubeHalfW, cubeHalfH, cubeDepth)
      );
    }

    const arrowLabelBoxes: IsoRect[] = [];
    for (const arrow of scene.arrows) {
      if (!arrow.label) continue;
      const fromPt = nodePositions.get(arrow.from);
      const toPt = nodePositions.get(arrow.to);
      if (!fromPt || !toPt) continue;
      const curveInfo = arrowCurveMap.get(arrow.id);
      const geom = buildIsoArrowPath(fromPt, toPt, {
        curved: curveInfo?.curved ?? arrow.curved,
        curveDirection: curveInfo?.curveDirection ?? 1,
        fromDiamond: cubeDiamond,
        toDiamond: cubeDiamond,
        isSelfLoop: arrow.from === arrow.to,
      });
      const labelText = truncateIsoText(formatIsoMathText(arrow.label), 24);
      const labelW = Math.max(54, labelText.length * 7.6 + 22);
      arrowLabelBoxes.push({
        left: geom.labelPoint.x - labelW / 2 - 4,
        right: geom.labelPoint.x + labelW / 2 + 4,
        top: geom.labelPoint.y - 15,
        bottom: geom.labelPoint.y + 15,
      });
    }

    return resolveCalloutPlacements(scene.callouts, nodeBoxes, nodePositions, {
      arrowLabelBoxes,
    });
  }, [
    scene,
    sortedNodes,
    nodePositions,
    cubeHalfW,
    cubeHalfH,
    cubeDepth,
    arrowCurveMap,
    cubeDiamond,
  ]);

  if (!step || !scene) return null;

  const isTargetMode =
    activeCheckpoint?.kind === "click_node" && !isCheckpointUnlocked;

  // Count packets per arrow so multiple packets on the same arrow stay spaced out
  const packetIndexByArrow = new Map<string, number>();

  return (
    <div
      data-testid="engine-isometric-flow"
      className="relative overflow-hidden rounded-xl border-[1.5px] border-[#D8CFC0] bg-[#FAF6EE]"
    >
      <IsoStageSvg ariaLabel={`${module.title} — ${step.heading}`}>
        {/* Subtle Isometric Floor Pads */}
        <g opacity="0.62">
          {floorTiles.map((tile) => {
            const pad = getCubeFacePolygons(
              tile.pt.sx,
              tile.pt.sy + cubeDepth,
              cubeHalfW + 12,
              cubeHalfH + 6,
              0
            );
            return (
              <polygon
                key={tile.key}
                points={pad.top}
                fill="#F4EDE0"
                stroke="#DFD5C3"
                strokeWidth="1.3"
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
                allowShapeInference
              />
            );
          })}
        </AnimatePresence>

        {/* Self-Drawing Isometric Connector Arrows (perimeter-trimmed & bidirectional-aware) */}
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
                fromDiamond={cubeDiamond}
                toDiamond={cubeDiamond}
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

        {/* Collision-Resolved Floating Neo-Brutalist Callout Pills */}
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
