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
  truncateIsoText,
  type IsoPoint,
} from "@/lib/visual-lesson/iso-math";

export function IsometricMemoryEngine({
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
        baseTileW: 108,
        baseTileH: 54,
        padX: 98,
        padTop: 112,
        padBottom: 88,
      }),
    [allModuleNodes]
  );

  // Build contiguous memory strip slots across the active grid rows
  const stripSlots = useMemo(() => {
    if (allModuleNodes.length === 0) return [];
    const rows = new Map<number, { minX: number; maxX: number }>();
    const addressLabels = new Map<string, string>();

    for (const node of allModuleNodes) {
      const rx = Math.round(node.gridX);
      const ry = Math.round(node.gridY);
      const existing = rows.get(ry);
      if (!existing) {
        rows.set(ry, { minX: rx, maxX: rx });
      } else {
        existing.minX = Math.min(existing.minX, rx);
        existing.maxX = Math.max(existing.maxX, rx);
      }
      if (node.sublabel) {
        addressLabels.set(`${rx}:${ry}`, node.sublabel);
      }
    }

    const out: { key: string; x: number; y: number; addr: string; pt: IsoPoint }[] =
      [];
    for (const [ry, range] of rows.entries()) {
      const startX = Math.max(0, range.minX);
      const endX = Math.min(4, Math.max(range.maxX, startX + 3));
      for (let gx = startX; gx <= endX; gx += 1) {
        const key = `${gx}:${ry}`;
        out.push({
          key,
          x: gx,
          y: ry,
          addr: addressLabels.get(key) ?? `${100 + gx + ry * 4}`,
          pt: projectIso(
            gx,
            ry,
            0,
            viewport.originX,
            viewport.originY,
            viewport.tileW,
            viewport.tileH,
            viewport.zStep
          ),
        });
      }
    }
    return out;
  }, [allModuleNodes, viewport]);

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

  if (!step || !scene) return null;

  const isTargetMode =
    activeCheckpoint?.kind === "click_node" && !isCheckpointUnlocked;
  const cellHalfW = Math.max(36, Math.min(48, viewport.tileW * 0.44));
  const cellHalfH = cellHalfW / 2;
  const cellDepth = Math.max(22, Math.min(28, viewport.tileH * 0.5));
  const packetIndexByArrow = new Map<string, number>();

  return (
    <div
      data-testid="engine-isometric-memory"
      className="relative overflow-hidden rounded-xl border-[1.5px] border-[#D8CFC0] bg-[#FAF6EE]"
    >
      <IsoStageSvg ariaLabel={`${module.title} — ${step.heading}`}>
        {/* Contiguous Memory Strip Tray + Address Markers */}
        <g>
          {stripSlots.map((slot) => {
            const tray = getCubeFacePolygons(
              slot.pt.sx,
              slot.pt.sy + cellDepth - 8,
              cellHalfW + 5,
              cellHalfH + 3,
              9
            );
            return (
              <g key={slot.key}>
                <polygon
                  points={tray.left}
                  fill="#EAE1D0"
                  stroke="#C9BCA6"
                  strokeWidth="1.2"
                />
                <polygon
                  points={tray.right}
                  fill="#DED2BD"
                  stroke="#C9BCA6"
                  strokeWidth="1.2"
                />
                <polygon
                  points={tray.top}
                  fill="#FFFDF8"
                  stroke="#C9BCA6"
                  strokeWidth="1.3"
                  strokeDasharray="3 2"
                />
                <text
                  x={slot.pt.sx}
                  y={slot.pt.sy + cellDepth + cellHalfH + 17}
                  textAnchor="middle"
                  fill="#57534E"
                  fontFamily="var(--font-jetbrains-mono), ui-monospace, monospace"
                  fontWeight="700"
                  fontSize="10"
                >
                  {truncateIsoText(slot.addr, 12)}
                </text>
              </g>
            );
          })}
        </g>

        {/* Dropped 3D Memory Value Blocks */}
        <AnimatePresence>
          {sortedNodes.map((node) => {
            const pt = nodePositions.get(node.id);
            if (!pt) return null;
            return (
              <IsoCube
                key={node.id}
                node={{
                  ...node,
                  // Address already shown neatly on the memory strip underneath
                  sublabel: undefined,
                }}
                sx={pt.sx}
                sy={pt.sy}
                halfW={cellHalfW}
                halfH={cellHalfH}
                depth={cellDepth}
                isHighlighted={highlightedNodeId === node.id}
                isTargetable={isTargetMode}
                isWrong={wrongNodeId === node.id}
                isPassed={passedNodeId === node.id}
                onClick={onNodeClick}
              />
            );
          })}
        </AnimatePresence>

        {/* Arched Pointer Arrows Above the Memory Strip */}
        <g>
          {scene.arrows.map((arrow) => {
            const fromPt = nodePositions.get(arrow.from);
            const toPt = nodePositions.get(arrow.to);
            if (!fromPt || !toPt) return null;
            return (
              <IsoArrow
                key={arrow.id}
                arrow={{
                  ...arrow,
                  curved: arrow.curved ?? true,
                  style: arrow.style ?? "coral",
                }}
                from={{ sx: fromPt.sx, sy: fromPt.sy - 12 }}
                to={{ sx: toPt.sx, sy: toPt.sy - 12 }}
                lift={64}
                replayNonce={replayNonce}
                playbackSpeed={playbackSpeed}
                onPathElement={handlePathElement}
              />
            );
          })}
        </g>

        {/* Animated Dereference / Read Tracer Packets */}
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

        {/* Variable / Dereference Callout Pills */}
        <AnimatePresence>
          {scene.callouts.map((callout, idx) => {
            const anchor = nodePositions.get(callout.targetNodeId);
            if (!anchor) return null;
            return (
              <IsoCalloutPill
                key={`${callout.targetNodeId}-${idx}`}
                callout={callout}
                anchor={anchor}
                yOffset={-cellHalfH - 42}
              />
            );
          })}
        </AnimatePresence>
      </IsoStageSvg>
    </div>
  );
}
