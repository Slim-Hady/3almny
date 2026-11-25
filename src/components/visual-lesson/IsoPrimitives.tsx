"use client";

import {
  createContext,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { motion, useReducedMotion } from "motion/react";
import {
  buildIsoArrowPath,
  getCubeFacePolygons,
  ISO_ARROW_COLORS,
  ISO_NODE_PALETTE,
  ISO_PACKET_COLORS,
  ISO_VIEWBOX_HEIGHT,
  ISO_VIEWBOX_WIDTH,
  truncateIsoText,
  type IsoPoint,
} from "@/lib/visual-lesson/iso-math";
import type {
  VisualArrow,
  VisualArrowStyle,
  VisualCallout,
  VisualNode,
  VisualPacket,
} from "@/lib/visual-lesson/types";
import type { PlaybackSpeed } from "@/components/visual-lesson/engines/types";

interface IsoDefsIds {
  coralHatchId: string;
  mintHatchId: string;
  arrowMarkerId: (style: VisualArrowStyle) => string;
}

const IsoDefsContext = createContext<IsoDefsIds>({
  coralHatchId: "iso-coral-hatch",
  mintHatchId: "iso-mint-hatch",
  arrowMarkerId: (style) => `iso-arrow-${style}`,
});

export function useIsoDefs(): IsoDefsIds {
  return useContext(IsoDefsContext);
}

/**
 * Shared Warm Paper + faint 30° isometric diamond grid SVG stage with
 * signature Terracotta Coral diagonal hatching pattern and arrowhead markers.
 */
export function IsoStageSvg({
  children,
  ariaLabel = "Interactive 2.5D visual lesson diagram",
  className = "",
  viewBox = `0 0 ${ISO_VIEWBOX_WIDTH} ${ISO_VIEWBOX_HEIGHT}`,
}: {
  children: ReactNode;
  ariaLabel?: string;
  className?: string;
  viewBox?: string;
}) {
  const rawId = useId();
  const prefix = rawId.replace(/[^a-zA-Z0-9_-]/g, "");
  const gridPatternId = `${prefix}-diamond-grid`;
  const fadeGradId = `${prefix}-edge-fade`;
  const coralHatchId = `${prefix}-coral-hatch`;
  const mintHatchId = `${prefix}-mint-hatch`;

  const defsValue: IsoDefsIds = {
    coralHatchId,
    mintHatchId,
    arrowMarkerId: (style) => `${prefix}-arrow-${style}`,
  };

  return (
    <IsoDefsContext.Provider value={defsValue}>
      <svg
        viewBox={viewBox}
        role="img"
        aria-label={ariaLabel}
        className={`block h-auto w-full select-none ${className}`}
      >
        <defs>
          {/* 30° Isometric Diamond Grid Pattern */}
          <pattern
            id={gridPatternId}
            width="56"
            height="32.33"
            patternUnits="userSpaceOnUse"
          >
            <path
              d="M0 16.165 L28 0 L56 16.165 L28 32.33 Z"
              fill="none"
              stroke="#E8E0D0"
              strokeWidth="1"
            />
          </pattern>

          {/* Soft Radial Warm Paper Edge Fade */}
          <radialGradient id={fadeGradId} cx="50%" cy="48%" r="58%">
            <stop offset="52%" stopColor="#FAF6EE" stopOpacity="0" />
            <stop offset="100%" stopColor="#FAF6EE" stopOpacity="0.94" />
          </radialGradient>

          {/* Signature Diagonal Terracotta Coral SVG Hatch Pattern */}
          <pattern
            id={coralHatchId}
            width="8"
            height="8"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(45)"
          >
            <rect width="8" height="8" fill="#FAD2C6" />
            <line
              x1="0"
              y1="0"
              x2="0"
              y2="8"
              stroke="#E86F51"
              strokeWidth="3.2"
            />
          </pattern>

          {/* Subtle Sage Mint Hatch Pattern for checkpoint pass accents */}
          <pattern
            id={mintHatchId}
            width="8"
            height="8"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(45)"
          >
            <rect width="8" height="8" fill="#DCF3D3" />
            <line
              x1="0"
              y1="0"
              x2="0"
              y2="8"
              stroke="#7BC065"
              strokeWidth="2.6"
            />
          </pattern>

          {/* Arrowhead Markers */}
          {(
            Object.entries(ISO_ARROW_COLORS) as [VisualArrowStyle, string][]
          ).map(([style, color]) => (
            <marker
              key={style}
              id={`${prefix}-arrow-${style}`}
              viewBox="0 0 12 12"
              refX="9.5"
              refY="6"
              markerWidth="7.5"
              markerHeight="7.5"
              orient="auto-start-reverse"
            >
              <path
                d="M 1 1.5 L 10.5 6 L 1 10.5 L 3.4 6 Z"
                fill={color}
                stroke="#18181B"
                strokeWidth="0.9"
                strokeLinejoin="round"
              />
            </marker>
          ))}
        </defs>

        {/* Warm Paper Backdrop */}
        <rect
          x="0"
          y="0"
          width={ISO_VIEWBOX_WIDTH}
          height={ISO_VIEWBOX_HEIGHT}
          fill="#FAF6EE"
        />
        <rect
          x="0"
          y="0"
          width={ISO_VIEWBOX_WIDTH}
          height={ISO_VIEWBOX_HEIGHT}
          fill={`url(#${gridPatternId})`}
        />
        <rect
          x="0"
          y="0"
          width={ISO_VIEWBOX_WIDTH}
          height={ISO_VIEWBOX_HEIGHT}
          fill={`url(#${fadeGradId})`}
          pointerEvents="none"
        />

        {children}
      </svg>
    </IsoDefsContext.Provider>
  );
}

/**
 * Animated 2.5D Isometric Cube/Block primitive.
 * Parent engines key this by stable `node.id` so nodes morph smoothly across steps.
 */
export function IsoCube({
  node,
  sx,
  sy,
  halfW = 46,
  halfH = 23,
  depth = 28,
  isHighlighted = false,
  isTargetable = false,
  isWrong = false,
  isPassed = false,
  onClick,
  showPillBelow = false,
}: {
  node: VisualNode;
  sx: number;
  sy: number;
  halfW?: number;
  halfH?: number;
  depth?: number;
  isHighlighted?: boolean;
  isTargetable?: boolean;
  isWrong?: boolean;
  isPassed?: boolean;
  onClick?: (nodeId: string) => void;
  showPillBelow?: boolean;
}) {
  const shouldReduceMotion = useReducedMotion();
  const { coralHatchId, mintHatchId } = useIsoDefs();
  const [hovered, setHovered] = useState(false);

  const palette = ISO_NODE_PALETTE[node.style] ?? ISO_NODE_PALETTE.cream;
  const isActive = node.emphasis === "active";
  const isDimmed = node.emphasis === "dimmed" && !isHighlighted && !isPassed;

  const liftY =
    (isActive ? -8 : 0) +
    (isHighlighted || isPassed ? -4 : 0) +
    (hovered && (isTargetable || onClick) ? -3 : 0);
  const targetOpacity = isDimmed ? 0.46 : 1;

  const polys = getCubeFacePolygons(0, 0, halfW, halfH, depth);

  const topFill = isPassed
    ? `url(#${mintHatchId})`
    : isWrong
      ? "#F9BDC1"
      : palette.useHatch
        ? `url(#${coralHatchId})`
        : palette.top;

  const leftFill = isPassed
    ? "#B8E0A8"
    : isWrong
      ? "#F09AA0"
      : palette.left;
  const rightFill = isPassed
    ? "#91C37D"
    : isWrong
      ? "#D37980"
      : palette.right;

  const labelText = truncateIsoText(node.label, 22);
  const valueText = node.value ? truncateIsoText(node.value, 14) : null;
  const sublabelText = node.sublabel ? truncateIsoText(node.sublabel, 18) : null;

  const pillWidth = Math.max(54, Math.min(136, labelText.length * 6.9 + 18));
  const pillY = showPillBelow ? halfH + depth + 12 : -halfH - 22;

  const animateX = isWrong && !shouldReduceMotion
    ? [sx, sx - 6, sx + 6, sx - 4, sx + 3, sx]
    : sx;

  return (
    <motion.g
      data-testid={`iso-node-${node.id}`}
      initial={
        shouldReduceMotion
          ? { x: sx, y: sy + liftY, opacity: targetOpacity }
          : { x: sx, y: sy - 46, opacity: 0 }
      }
      animate={{
        x: animateX,
        y: sy + liftY,
        opacity: targetOpacity,
      }}
      exit={
        shouldReduceMotion
          ? { opacity: 0 }
          : { y: sy - 24, opacity: 0, transition: { duration: 0.2 } }
      }
      transition={
        shouldReduceMotion
          ? { duration: 0 }
          : isWrong
            ? { duration: 0.36, ease: "easeInOut" }
            : { type: "spring", stiffness: 320, damping: 24 }
      }
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      aria-label={`${node.label}${node.value ? ` (${node.value})` : ""}`}
      onClick={onClick ? () => onClick(node.id) : undefined}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onClick(node.id);
              }
            }
          : undefined
      }
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{ cursor: onClick ? "pointer" : "default", outline: "none" }}
    >
      {/* Tactile Zero-Blur Ground Drop Shadow */}
      <polygon
        points={polys.shadow}
        fill="#18181B"
        opacity={isDimmed ? 0.08 : 0.16}
      />

      {/* Golden / Mint / Targetable Halo Ring */}
      {isActive || isHighlighted || isPassed || (isTargetable && hovered) ? (
        <polygon
          points={polys.topRing}
          fill="none"
          stroke={
            isPassed
              ? "#3B873A"
              : isHighlighted
                ? "#E86F51"
                : isTargetable
                  ? "#E09A52"
                  : "#F4D37B"
          }
          strokeWidth={isHighlighted || isPassed ? 3 : 2.5}
          strokeDasharray={isTargetable && !isActive ? "5 3" : undefined}
          strokeLinejoin="round"
        />
      ) : null}

      {/* Left Shaded Face */}
      <polygon
        points={polys.left}
        fill={leftFill}
        stroke={palette.stroke}
        strokeWidth="2"
        strokeLinejoin="round"
      />

      {/* Right Deeper Shaded Face */}
      <polygon
        points={polys.right}
        fill={rightFill}
        stroke={palette.stroke}
        strokeWidth="2"
        strokeLinejoin="round"
      />

      {/* Top Bright / Hatched Face */}
      <polygon
        points={polys.top}
        fill={topFill}
        stroke={palette.stroke}
        strokeWidth="2"
        strokeLinejoin="round"
      />

      {/* Primary Value or Compact Label on Top Face */}
      {valueText ? (
        <text
          x="0"
          y="4"
          textAnchor="middle"
          fill={palette.text}
          fontFamily="var(--font-jetbrains-mono), ui-monospace, monospace"
          fontWeight="700"
          fontSize={valueText.length > 9 ? "10.5" : "13"}
          pointerEvents="none"
        >
          {valueText}
        </text>
      ) : (
        <text
          x="0"
          y="4"
          textAnchor="middle"
          fill={palette.text}
          fontFamily="var(--font-space-grotesk), ui-sans-serif, sans-serif"
          fontWeight="700"
          fontSize={labelText.length > 13 ? "10" : "11.5"}
          pointerEvents="none"
        >
          {truncateIsoText(node.label, 14)}
        </text>
      )}

      {/* Neo-Brutalist Label Pill (above block or below strip) */}
      {valueText || labelText.length > 12 || showPillBelow ? (
        <g transform={`translate(0, ${pillY})`} pointerEvents="none">
          <rect
            x={-pillWidth / 2 + 2}
            y={-9 + 2}
            width={pillWidth}
            height="19"
            rx="5"
            fill="#18181B"
            opacity="0.9"
          />
          <rect
            x={-pillWidth / 2}
            y="-9"
            width={pillWidth}
            height="19"
            rx="5"
            fill={isActive ? "#F4D37B" : palette.pillBg}
            stroke="#18181B"
            strokeWidth="1.5"
          />
          <text
            x="0"
            y="4"
            textAnchor="middle"
            fill={isActive ? "#18181B" : palette.pillText}
            fontFamily="var(--font-jetbrains-mono), ui-monospace, monospace"
            fontWeight="700"
            fontSize="10"
          >
            {labelText}
          </text>
        </g>
      ) : null}

      {/* Optional Sublabel Badge Below Cube */}
      {sublabelText && !showPillBelow ? (
        <g
          transform={`translate(0, ${halfH + depth + 15})`}
          pointerEvents="none"
        >
          <text
            x="0"
            y="0"
            textAnchor="middle"
            fill="#57534E"
            fontFamily="var(--font-jetbrains-mono), ui-monospace, monospace"
            fontWeight="600"
            fontSize="10"
          >
            {sublabelText}
          </text>
        </g>
      ) : null}
    </motion.g>
  );
}

/**
 * Wide 3D Isometric Slab for `isometric_stack`.
 * Slides smoothly outward along the isometric axis when active.
 */
export function IsoPlate({
  node,
  sx,
  sy,
  halfW = 114,
  halfH = 44,
  depth = 20,
  isHighlighted = false,
  isTargetable = false,
  isWrong = false,
  isPassed = false,
  onClick,
}: {
  node: VisualNode;
  sx: number;
  sy: number;
  halfW?: number;
  halfH?: number;
  depth?: number;
  isHighlighted?: boolean;
  isTargetable?: boolean;
  isWrong?: boolean;
  isPassed?: boolean;
  onClick?: (nodeId: string) => void;
}) {
  const shouldReduceMotion = useReducedMotion();
  const { coralHatchId, mintHatchId } = useIsoDefs();
  const [hovered, setHovered] = useState(false);

  const palette = ISO_NODE_PALETTE[node.style] ?? ISO_NODE_PALETTE.cream;
  const isActive = node.emphasis === "active" || isHighlighted || isPassed;
  const isDimmed = node.emphasis === "dimmed" && !isHighlighted && !isPassed;

  // Slide active layer outward along isometric +X axis so student focuses on it
  const slideX = isActive ? 28 : hovered && onClick ? 10 : 0;
  const slideY = isActive ? 10 : hovered && onClick ? 3 : 0;
  const opacity = isDimmed ? 0.54 : 1;

  const polys = getCubeFacePolygons(0, 0, halfW, halfH, depth);
  const topFill = isPassed
    ? `url(#${mintHatchId})`
    : isWrong
      ? "#F9BDC1"
      : palette.useHatch
        ? `url(#${coralHatchId})`
        : palette.top;
  const leftFill = isPassed ? "#B8E0A8" : isWrong ? "#F09AA0" : palette.left;
  const rightFill = isPassed ? "#91C37D" : isWrong ? "#D37980" : palette.right;

  const labelText = truncateIsoText(node.label, 26);
  const sublabelText = node.sublabel ? truncateIsoText(node.sublabel, 22) : null;
  const valueText = node.value ? truncateIsoText(node.value, 16) : null;

  const animateX =
    isWrong && !shouldReduceMotion
      ? [sx + slideX, sx + slideX - 6, sx + slideX + 6, sx + slideX]
      : sx + slideX;

  return (
    <motion.g
      data-testid={`iso-plate-${node.id}`}
      initial={
        shouldReduceMotion
          ? { x: sx + slideX, y: sy + slideY, opacity }
          : { x: sx - 28, y: sy - 24, opacity: 0 }
      }
      animate={{ x: animateX, y: sy + slideY, opacity }}
      exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: sy - 16 }}
      transition={
        shouldReduceMotion
          ? { duration: 0 }
          : { type: "spring", stiffness: 300, damping: 26 }
      }
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      aria-label={`${node.label}${node.sublabel ? ` — ${node.sublabel}` : ""}`}
      onClick={onClick ? () => onClick(node.id) : undefined}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onClick(node.id);
              }
            }
          : undefined
      }
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{ cursor: onClick ? "pointer" : "default", outline: "none" }}
    >
      <polygon
        points={polys.shadow}
        fill="#18181B"
        opacity={isDimmed ? 0.08 : 0.14}
      />

      {isActive || (isTargetable && hovered) ? (
        <polygon
          points={polys.topRing}
          fill="none"
          stroke={isPassed ? "#3B873A" : "#E86F51"}
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
      ) : null}

      <polygon
        points={polys.left}
        fill={leftFill}
        stroke="#18181B"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <polygon
        points={polys.right}
        fill={rightFill}
        stroke="#18181B"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <polygon
        points={polys.top}
        fill={topFill}
        stroke="#18181B"
        strokeWidth="2"
        strokeLinejoin="round"
      />

      {/* Slab Title */}
      <text
        x="0"
        y={sublabelText ? "-2" : "4"}
        textAnchor="middle"
        fill={palette.text}
        fontFamily="var(--font-space-grotesk), ui-sans-serif, sans-serif"
        fontWeight="700"
        fontSize="12.5"
        pointerEvents="none"
      >
        {labelText}
      </text>

      {sublabelText ? (
        <text
          x="0"
          y="13"
          textAnchor="middle"
          fill={palette.sublabel}
          fontFamily="var(--font-jetbrains-mono), ui-monospace, monospace"
          fontWeight="600"
          fontSize="9.5"
          pointerEvents="none"
        >
          {sublabelText}
        </text>
      ) : null}

      {valueText ? (
        <g transform={`translate(${halfW + 18}, 2)`} pointerEvents="none">
          <rect
            x="2"
            y="-8"
            width={Math.max(46, valueText.length * 6.8 + 14)}
            height="19"
            rx="5"
            fill="#18181B"
          />
          <rect
            x="0"
            y="-10"
            width={Math.max(46, valueText.length * 6.8 + 14)}
            height="19"
            rx="5"
            fill={isActive ? "#F4D37B" : "#FFFDF8"}
            stroke="#18181B"
            strokeWidth="1.5"
          />
          <text
            x={Math.max(46, valueText.length * 6.8 + 14) / 2}
            y="3"
            textAnchor="middle"
            fill="#18181B"
            fontFamily="var(--font-jetbrains-mono), ui-monospace, monospace"
            fontWeight="700"
            fontSize="9.5"
          >
            {valueText}
          </text>
        </g>
      ) : null}
    </motion.g>
  );
}

/**
 * Raised 2.5D Isometric Base Platform for `isometric_compare` side-by-side stages.
 */
export function IsoPlatform({
  cx,
  cy,
  halfW = 152,
  halfH = 92,
  depth = 16,
  title,
  accentColor = "#F4D37B",
  badgeText,
}: {
  cx: number;
  cy: number;
  halfW?: number;
  halfH?: number;
  depth?: number;
  title: string;
  accentColor?: string;
  badgeText?: string;
}) {
  const polys = getCubeFacePolygons(cx, cy, halfW, halfH, depth);
  const displayTitle = truncateIsoText(title, 28);
  const plaqueW = Math.max(122, Math.min(220, displayTitle.length * 7.4 + 28));

  return (
    <g>
      <polygon points={polys.shadow} fill="#18181B" opacity="0.11" />
      <polygon
        points={polys.left}
        fill="#ECE3D3"
        stroke="#18181B"
        strokeWidth="1.75"
        strokeLinejoin="round"
      />
      <polygon
        points={polys.right}
        fill="#DDD1BC"
        stroke="#18181B"
        strokeWidth="1.75"
        strokeLinejoin="round"
      />
      <polygon
        points={polys.top}
        fill="#FFFDF8"
        stroke="#18181B"
        strokeWidth="1.75"
        strokeLinejoin="round"
      />

      {/* Subtle inner diamond accent */}
      <polygon
        points={
          getCubeFacePolygons(cx, cy, halfW - 14, halfH - 9, 0).top
        }
        fill="none"
        stroke="#E8E0D0"
        strokeWidth="1"
        strokeDasharray="4 4"
      />

      {/* Crisp Neo-Brutalist Platform Title Plaque */}
      <g transform={`translate(${cx}, ${cy - halfH - 22})`}>
        <rect
          x={-plaqueW / 2 + 3}
          y={-12 + 3}
          width={plaqueW}
          height="26"
          rx="6"
          fill="#18181B"
        />
        <rect
          x={-plaqueW / 2}
          y="-12"
          width={plaqueW}
          height="26"
          rx="6"
          fill={accentColor}
          stroke="#18181B"
          strokeWidth="2"
        />
        <text
          x="0"
          y="5"
          textAnchor="middle"
          fill="#18181B"
          fontFamily="var(--font-space-grotesk), ui-sans-serif, sans-serif"
          fontWeight="700"
          fontSize="12"
        >
          {displayTitle}
        </text>
        {badgeText ? (
          <text
            x="0"
            y="-18"
            textAnchor="middle"
            fill="#57534E"
            fontFamily="var(--font-jetbrains-mono), ui-monospace, monospace"
            fontWeight="700"
            fontSize="9.5"
          >
            {badgeText}
          </text>
        ) : null}
      </g>
    </g>
  );
}

/**
 * Self-drawing Isometric Arrow connector with optional label pill and
 * SVGPathElement ref registration so `IsoPacket` rides pixel-locked along it.
 */
export function IsoArrow({
  arrow,
  from,
  to,
  replayNonce,
  playbackSpeed,
  onPathElement,
  lift,
}: {
  arrow: VisualArrow;
  from: IsoPoint;
  to: IsoPoint;
  replayNonce: number;
  playbackSpeed: PlaybackSpeed;
  onPathElement?: (arrowId: string, el: SVGPathElement | null) => void;
  lift?: number;
}) {
  const shouldReduceMotion = useReducedMotion();
  const { arrowMarkerId } = useIsoDefs();
  const pathRef = useRef<SVGPathElement | null>(null);

  const style: VisualArrowStyle = arrow.style ?? "ink";
  const strokeColor = ISO_ARROW_COLORS[style] ?? ISO_ARROW_COLORS.ink;
  const geom = buildIsoArrowPath(from, to, {
    curved: arrow.curved,
    lift,
    isSelfLoop: arrow.from === arrow.to,
  });

  useEffect(() => {
    onPathElement?.(arrow.id, pathRef.current);
    return () => {
      onPathElement?.(arrow.id, null);
    };
  }, [arrow.id, geom.d, replayNonce, onPathElement]);

  const shouldAnimate = arrow.animateDraw !== false && !shouldReduceMotion;
  const drawDuration = Math.max(0.28, 0.65 / playbackSpeed);

  const labelText = arrow.label ? truncateIsoText(arrow.label, 22) : null;
  const labelW = labelText ? Math.max(42, labelText.length * 6.5 + 16) : 0;

  return (
    <g data-testid={`iso-arrow-${arrow.id}`}>
      {/* Subtle warm halo beneath arrow for high contrast over grid/blocks */}
      <path
        d={geom.d}
        fill="none"
        stroke="#FAF6EE"
        strokeWidth="6"
        strokeLinecap="round"
        opacity="0.72"
      />

      {/* Animated self-drawing path */}
      <motion.path
        key={`${arrow.id}-${replayNonce}-${geom.d}`}
        ref={pathRef}
        d={geom.d}
        fill="none"
        stroke={strokeColor}
        strokeWidth="2.6"
        strokeLinecap="round"
        markerEnd={`url(#${arrowMarkerId(style)})`}
        initial={shouldAnimate ? { pathLength: 0, opacity: 0.4 } : false}
        animate={{ pathLength: 1, opacity: 1 }}
        transition={
          shouldAnimate
            ? { duration: drawDuration, ease: "easeOut" }
            : { duration: 0 }
        }
      />

      {/* Crisp Monospace Arrow Label Pill */}
      {labelText ? (
        <motion.g
          initial={shouldReduceMotion ? false : { opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.25, delay: shouldAnimate ? 0.2 : 0 }}
          transform={`translate(${geom.labelPoint.x}, ${geom.labelPoint.y})`}
          pointerEvents="none"
        >
          <rect
            x={-labelW / 2 + 1.5}
            y={-9 + 1.5}
            width={labelW}
            height="18"
            rx="9"
            fill="#18181B"
          />
          <rect
            x={-labelW / 2}
            y="-9"
            width={labelW}
            height="18"
            rx="9"
            fill="#FFFDF8"
            stroke="#18181B"
            strokeWidth="1.5"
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
            {labelText}
          </text>
        </motion.g>
      ) : null}
    </g>
  );
}

/**
 * Pixel-locked packet tracer driven by `SVGPathElement.getPointAtLength()`
 * inside `requestAnimationFrame` so packets pause, resume, replay, and scale
 * cleanly with `isPlaying` & `playbackSpeed` at any viewport size.
 */
export function IsoPacket({
  packet,
  pathElement,
  isPlaying,
  playbackSpeed,
  replayNonce,
  phaseOffset = 0,
}: {
  packet: VisualPacket;
  pathElement: SVGPathElement | null;
  isPlaying: boolean;
  playbackSpeed: PlaybackSpeed;
  replayNonce: number;
  phaseOffset?: number;
}) {
  const shouldReduceMotion = useReducedMotion();
  const groupRef = useRef<SVGGElement | null>(null);
  const progressRef = useRef(phaseOffset % 1);
  const lastReplayRef = useRef(replayNonce);
  const [visible, setVisible] = useState(false);

  const colors =
    ISO_PACKET_COLORS[packet.color ?? "coral"] ?? ISO_PACKET_COLORS.coral;
  const labelText = packet.label ? truncateIsoText(packet.label, 18) : null;
  const pillW = labelText ? Math.max(38, labelText.length * 6.4 + 14) : 0;

  useEffect(() => {
    if (lastReplayRef.current !== replayNonce) {
      progressRef.current = phaseOffset % 1;
      lastReplayRef.current = replayNonce;
    }
  }, [replayNonce, phaseOffset]);

  useEffect(() => {
    if (!pathElement) {
      setVisible(false);
      return;
    }

    const totalLen = (() => {
      try {
        return pathElement.getTotalLength();
      } catch {
        return 0;
      }
    })();

    if (totalLen <= 0) {
      setVisible(false);
      return;
    }

    const applyPoint = (t: number) => {
      if (!groupRef.current) return;
      try {
        const pt = pathElement.getPointAtLength(
          Math.max(0, Math.min(totalLen, t * totalLen))
        );
        groupRef.current.setAttribute(
          "transform",
          `translate(${pt.x.toFixed(2)}, ${pt.y.toFixed(2)})`
        );
      } catch {
        // Ignore transient detached SVG measurement errors
      }
    };

    setVisible(true);

    if (shouldReduceMotion) {
      applyPoint((0.55 + phaseOffset) % 1);
      return;
    }

    applyPoint(progressRef.current);

    if (!isPlaying) {
      return;
    }

    let rafId = 0;
    let prevTs: number | null = null;
    const baseCycleMs = 2400;

    const tick = (ts: number) => {
      if (prevTs !== null) {
        const dt = Math.min(80, ts - prevTs);
        progressRef.current =
          (progressRef.current + (dt * playbackSpeed) / baseCycleMs) % 1;
      }
      prevTs = ts;
      applyPoint(progressRef.current);
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [pathElement, isPlaying, playbackSpeed, replayNonce, phaseOffset, shouldReduceMotion]);

  if (!pathElement) return null;

  return (
    <g
      ref={groupRef}
      data-testid={`iso-packet-${packet.id}`}
      style={{ opacity: visible ? 1 : 0 }}
      pointerEvents="none"
    >
      {/* Glowing Outer Pulse Halo */}
      <circle cx="0" cy="0" r="9.5" fill={colors.ring} opacity="0.55" />
      {/* Tactile Packet Dot */}
      <circle
        cx="0"
        cy="0"
        r="6"
        fill={colors.fill}
        stroke="#18181B"
        strokeWidth="2"
      />
      <circle cx="-1.8" cy="-1.8" r="1.5" fill="#FFFDF8" opacity="0.85" />

      {labelText ? (
        <g transform="translate(0, -19)">
          <rect
            x={-pillW / 2 + 1.5}
            y={-8 + 1.5}
            width={pillW}
            height="16"
            rx="4"
            fill="#18181B"
          />
          <rect
            x={-pillW / 2}
            y="-8"
            width={pillW}
            height="16"
            rx="4"
            fill={colors.fill}
            stroke="#18181B"
            strokeWidth="1.4"
          />
          <text
            x="0"
            y="3"
            textAnchor="middle"
            fill={colors.text}
            fontFamily="var(--font-jetbrains-mono), ui-monospace, monospace"
            fontWeight="700"
            fontSize="9"
          >
            {labelText}
          </text>
        </g>
      ) : null}
    </g>
  );
}

const CALLOUT_TONE_STYLES: Record<
  NonNullable<VisualCallout["tone"]>,
  { bg: string; text: string }
> = {
  dark: { bg: "#232326", text: "#FAF6EE" },
  butter: { bg: "#F4D37B", text: "#18181B" },
  coral: { bg: "#E86F51", text: "#FFFDF8" },
  mint: { bg: "#B8E0A8", text: "#18181B" },
};

/**
 * Crisp Neo-Brutalist callout pill hovering above its `targetNodeId`.
 */
export function IsoCalloutPill({
  callout,
  anchor,
  yOffset = -56,
}: {
  callout: VisualCallout;
  anchor: IsoPoint;
  yOffset?: number;
}) {
  const shouldReduceMotion = useReducedMotion();
  const toneStyle =
    CALLOUT_TONE_STYLES[callout.tone ?? "dark"] ?? CALLOUT_TONE_STYLES.dark;
  const text = truncateIsoText(callout.text, 34);
  const pillW = Math.max(66, Math.min(238, text.length * 6.8 + 22));

  // Clamp horizontally so callout never clips outside the 760px viewBox
  const clampedX = Math.max(
    pillW / 2 + 10,
    Math.min(ISO_VIEWBOX_WIDTH - pillW / 2 - 10, anchor.sx)
  );
  const clampedY = Math.max(24, anchor.sy + yOffset);

  return (
    <motion.g
      initial={
        shouldReduceMotion
          ? { x: clampedX, y: clampedY, opacity: 1, scale: 1 }
          : { x: clampedX, y: clampedY + 8, opacity: 0, scale: 0.86 }
      }
      animate={{ x: clampedX, y: clampedY, opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.9 }}
      transition={
        shouldReduceMotion
          ? { duration: 0 }
          : { type: "spring", stiffness: 360, damping: 22 }
      }
      pointerEvents="none"
    >
      {/* Hard Neo-Brutalist Shadow */}
      <rect
        x={-pillW / 2 + 2.5}
        y={-12 + 2.5}
        width={pillW}
        height="24"
        rx="5"
        fill="#18181B"
      />
      {/* Main Pill */}
      <rect
        x={-pillW / 2}
        y="-12"
        width={pillW}
        height="24"
        rx="5"
        fill={toneStyle.bg}
        stroke="#18181B"
        strokeWidth="1.8"
      />
      {/* Pointer Tail */}
      <polygon
        points="-5,11 5,11 0,17"
        fill={toneStyle.bg}
        stroke="#18181B"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      {/* Cover inner border seam between pill and tail */}
      <line
        x1="-4"
        y1="11"
        x2="4"
        y2="11"
        stroke={toneStyle.bg}
        strokeWidth="2.2"
      />
      <text
        x="0"
        y="4"
        textAnchor="middle"
        fill={toneStyle.text}
        fontFamily="var(--font-jetbrains-mono), ui-monospace, monospace"
        fontWeight="700"
        fontSize="10.5"
      >
        {text}
      </text>
    </motion.g>
  );
}
