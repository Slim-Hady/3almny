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
  formatIsoMathText,
  getCubeFacePolygons,
  ISO_ARROW_COLORS,
  ISO_NODE_PALETTE,
  ISO_PACKET_COLORS,
  ISO_VIEWBOX_HEIGHT,
  ISO_VIEWBOX_WIDTH,
  truncateIsoText,
  type IsoDiamondBounds,
  type IsoPoint,
  type ResolvedCalloutPlacement,
} from "@/lib/visual-lesson/iso-math";
import type {
  VisualArrow,
  VisualArrowStyle,
  VisualCallout,
  VisualNode,
  VisualPacket,
} from "@/lib/visual-lesson/types";
import {
  IsoRealWorldTopper,
  resolveVisualNodeShape,
} from "@/components/visual-lesson/IsoRealWorldObject";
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
          {/* 30° Isometric Diamond Grid Pattern (calm low-contrast paper lines) */}
          <pattern
            id={gridPatternId}
            width="64"
            height="36.95"
            patternUnits="userSpaceOnUse"
          >
            <path
              d="M0 18.475 L32 0 L64 18.475 L32 36.95 Z"
              fill="none"
              stroke="#ECE4D6"
              strokeWidth="1"
            />
          </pattern>

          {/* Soft Radial Warm Paper Edge Fade */}
          <radialGradient id={fadeGradId} cx="50%" cy="48%" r="60%">
            <stop offset="56%" stopColor="#FAF6EE" stopOpacity="0" />
            <stop offset="100%" stopColor="#FAF6EE" stopOpacity="0.92" />
          </radialGradient>

          {/* Signature Diagonal Terracotta Coral SVG Hatch Pattern */}
          <pattern
            id={coralHatchId}
            width="9"
            height="9"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(45)"
          >
            <rect width="9" height="9" fill="#FAD2C6" />
            <line
              x1="0"
              y1="0"
              x2="0"
              y2="9"
              stroke="#E86F51"
              strokeWidth="3.4"
            />
          </pattern>

          {/* Subtle Sage Mint Hatch Pattern for checkpoint pass accents */}
          <pattern
            id={mintHatchId}
            width="9"
            height="9"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(45)"
          >
            <rect width="9" height="9" fill="#DCF3D3" />
            <line
              x1="0"
              y1="0"
              x2="0"
              y2="9"
              stroke="#7BC065"
              strokeWidth="2.8"
            />
          </pattern>

          {/* Bold Arrowhead Markers */}
          {(
            Object.entries(ISO_ARROW_COLORS) as [VisualArrowStyle, string][]
          ).map(([style, color]) => (
            <marker
              key={style}
              id={`${prefix}-arrow-${style}`}
              viewBox="0 0 12 12"
              refX="9.5"
              refY="6"
              markerWidth="9.5"
              markerHeight="9.5"
              orient="auto-start-reverse"
            >
              <path
                d="M 1 1.5 L 10.5 6 L 1 10.5 L 3.4 6 Z"
                fill={color}
                stroke="#18181B"
                strokeWidth="1"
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
  halfW = 58,
  halfH = 29,
  depth = 34,
  isHighlighted = false,
  isTargetable = false,
  isWrong = false,
  isPassed = false,
  onClick,
  showPillBelow = false,
  allowShapeInference = false,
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
  allowShapeInference?: boolean;
}) {
  const shouldReduceMotion = useReducedMotion();
  const { coralHatchId, mintHatchId } = useIsoDefs();
  const [hovered, setHovered] = useState(false);

  const palette = ISO_NODE_PALETTE[node.style] ?? ISO_NODE_PALETTE.cream;
  const resolvedShape = resolveVisualNodeShape(node, allowShapeInference);
  const hasRealWorldTopper = resolvedShape !== "cube";
  const isActive = node.emphasis === "active";
  const isDimmed = node.emphasis === "dimmed" && !isHighlighted && !isPassed;

  const liftY =
    (isActive ? -10 : 0) +
    (isHighlighted || isPassed ? -5 : 0) +
    (hovered && (isTargetable || onClick) ? -3 : 0);
  const targetOpacity = isDimmed ? 0.46 : 1;

  // Slightly flatter pedestal when carrying a taller 2.5D real-world topper object
  const effectiveDepth = hasRealWorldTopper ? Math.max(16, Math.round(depth * 0.58)) : depth;
  const polys = getCubeFacePolygons(0, 0, halfW, halfH, effectiveDepth);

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

  const labelText = truncateIsoText(formatIsoMathText(node.label), 22);
  const valueText = node.value
    ? truncateIsoText(formatIsoMathText(node.value), 14)
    : null;
  const sublabelText = node.sublabel
    ? truncateIsoText(formatIsoMathText(node.sublabel), 22)
    : null;

  const pillWidth = Math.max(76, Math.min(204, labelText.length * 8.4 + 26));
  const pillY = showPillBelow
    ? halfH + effectiveDepth + 22
    : hasRealWorldTopper
      ? -halfH - 44
      : -halfH - 28;
  const sublabelWidth = sublabelText
    ? Math.max(64, Math.min(212, sublabelText.length * 7.4 + 22))
    : 0;

  const animateX =
    isWrong && !shouldReduceMotion
      ? [sx, sx - 6, sx + 6, sx - 4, sx + 3, sx]
      : sx;

  return (
    <motion.g
      data-testid={`iso-node-${node.id}`}
      initial={
        shouldReduceMotion
          ? { x: sx, y: sy + liftY, opacity: targetOpacity }
          : { x: sx, y: sy - 48, opacity: 0 }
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
        opacity={isDimmed ? 0.09 : 0.18}
      />

      {/* Double Active / Highlighted / Targetable Halo Ring */}
      {isActive || isHighlighted || isPassed || (isTargetable && hovered) ? (
        <g pointerEvents="none">
          <polygon
            points={polys.topRing}
            fill="none"
            stroke={isPassed ? "#B8E0A8" : "#F4D37B"}
            strokeWidth={isHighlighted || isPassed ? 5 : 4.5}
            strokeLinejoin="round"
            opacity="0.9"
          />
          <polygon
            points={polys.topRing}
            fill="none"
            stroke={
              isPassed
                ? "#3B873A"
                : isTargetable && !isActive && !isHighlighted
                  ? "#E09A52"
                  : "#E86F51"
            }
            strokeWidth="2.2"
            strokeDasharray={isTargetable && !isActive ? "6 4" : undefined}
            strokeLinejoin="round"
          />
        </g>
      ) : null}

      {/* Left Shaded Face */}
      <polygon
        points={polys.left}
        fill={leftFill}
        stroke={palette.stroke}
        strokeWidth="2.4"
        strokeLinejoin="round"
      />

      {/* Right Deeper Shaded Face */}
      <polygon
        points={polys.right}
        fill={rightFill}
        stroke={palette.stroke}
        strokeWidth="2.4"
        strokeLinejoin="round"
      />

      {/* Top Bright / Hatched Face */}
      <polygon
        points={polys.top}
        fill={topFill}
        stroke={palette.stroke}
        strokeWidth="2.4"
        strokeLinejoin="round"
      />

      {/* Real-world 2.5D Object Topper OR Classic Cube Top Face Text */}
      {hasRealWorldTopper ? (
        <IsoRealWorldTopper
          shape={resolvedShape}
          isActive={isActive || isHighlighted}
          shouldReduceMotion={Boolean(shouldReduceMotion)}
          accentFill={palette.top}
        />
      ) : valueText ? (
        <text
          x="0"
          y="5"
          textAnchor="middle"
          fill={palette.text}
          fontFamily="var(--font-jetbrains-mono), ui-monospace, monospace"
          fontWeight="700"
          fontSize={
            valueText.length > 10
              ? "12.5"
              : valueText.length > 6
                ? "14"
                : "16.5"
          }
          pointerEvents="none"
        >
          {valueText}
        </text>
      ) : (
        <text
          x="0"
          y="5"
          textAnchor="middle"
          fill={palette.text}
          fontFamily="var(--font-space-grotesk), ui-sans-serif, sans-serif"
          fontWeight="700"
          fontSize={labelText.length > 11 ? "12" : "13.5"}
          pointerEvents="none"
        >
          {truncateIsoText(formatIsoMathText(node.label), 14)}
        </text>
      )}

      {/* Neo-Brutalist Label Pill (always shown for real-world objects, values, or longer labels) */}
      {hasRealWorldTopper || valueText || labelText.length > 12 || showPillBelow ? (
        <g transform={`translate(0, ${pillY})`} pointerEvents="none">
          <rect
            x={-pillWidth / 2 + 2.5}
            y={-13 + 2.5}
            width={pillWidth}
            height="26"
            rx="7"
            fill="#18181B"
            opacity="0.92"
          />
          <rect
            x={-pillWidth / 2}
            y="-13"
            width={pillWidth}
            height="26"
            rx="7"
            fill={isActive ? "#F4D37B" : palette.pillBg}
            stroke="#18181B"
            strokeWidth="2"
          />
          <text
            x="0"
            y="4.5"
            textAnchor="middle"
            fill={isActive ? "#18181B" : palette.pillText}
            fontFamily="var(--font-jetbrains-mono), ui-monospace, monospace"
            fontWeight="700"
            fontSize="12.5"
          >
            {labelText}
          </text>
        </g>
      ) : null}

      {/* Crisp Rounded Sublabel / Value Badge Below Pedestal */}
      {(sublabelText || (hasRealWorldTopper && valueText)) && !showPillBelow ? (
        <g
          transform={`translate(0, ${halfH + effectiveDepth + 22})`}
          pointerEvents="none"
        >
          <rect
            x={
              -Math.max(
                sublabelWidth,
                valueText ? Math.max(58, valueText.length * 7.6 + 22) : 0
              ) / 2
            }
            y="-11"
            width={Math.max(
              sublabelWidth,
              valueText ? Math.max(58, valueText.length * 7.6 + 22) : 0
            )}
            height="22"
            rx="6"
            fill="#FFFDF8"
            stroke="#D8CFC0"
            strokeWidth="1.5"
          />
          <text
            x="0"
            y="4"
            textAnchor="middle"
            fill="#27272A"
            fontFamily="var(--font-jetbrains-mono), ui-monospace, monospace"
            fontWeight="700"
            fontSize="11.5"
          >
            {hasRealWorldTopper && valueText
              ? valueText
              : sublabelText}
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
  halfW = 144,
  halfH = 54,
  depth = 24,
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
  const slideX = isActive ? 32 : hovered && onClick ? 12 : 0;
  const slideY = isActive ? 11 : hovered && onClick ? 4 : 0;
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

  const labelText = truncateIsoText(formatIsoMathText(node.label), 26);
  const sublabelText = node.sublabel
    ? truncateIsoText(formatIsoMathText(node.sublabel), 26)
    : null;
  const valueText = node.value
    ? truncateIsoText(formatIsoMathText(node.value), 16)
    : null;
  const valW = valueText ? Math.max(58, valueText.length * 8 + 20) : 0;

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
        opacity={isDimmed ? 0.08 : 0.16}
      />

      {isActive || (isTargetable && hovered) ? (
        <polygon
          points={polys.topRing}
          fill="none"
          stroke={isPassed ? "#3B873A" : "#E86F51"}
          strokeWidth="3"
          strokeLinejoin="round"
        />
      ) : null}

      <polygon
        points={polys.left}
        fill={leftFill}
        stroke="#18181B"
        strokeWidth="2.3"
        strokeLinejoin="round"
      />
      <polygon
        points={polys.right}
        fill={rightFill}
        stroke="#18181B"
        strokeWidth="2.3"
        strokeLinejoin="round"
      />
      <polygon
        points={polys.top}
        fill={topFill}
        stroke="#18181B"
        strokeWidth="2.3"
        strokeLinejoin="round"
      />

      {/* Slab Title */}
      <text
        x="0"
        y={sublabelText ? "-3" : "5"}
        textAnchor="middle"
        fill={palette.text}
        fontFamily="var(--font-space-grotesk), ui-sans-serif, sans-serif"
        fontWeight="700"
        fontSize="15"
        pointerEvents="none"
      >
        {labelText}
      </text>

      {sublabelText ? (
        <text
          x="0"
          y="16"
          textAnchor="middle"
          fill={palette.sublabel}
          fontFamily="var(--font-jetbrains-mono), ui-monospace, monospace"
          fontWeight="600"
          fontSize="11.5"
          pointerEvents="none"
        >
          {sublabelText}
        </text>
      ) : null}

      {valueText ? (
        <g transform={`translate(${halfW + 20}, 2)`} pointerEvents="none">
          <rect
            x="2.5"
            y="-9.5"
            width={valW}
            height="24"
            rx="6"
            fill="#18181B"
          />
          <rect
            x="0"
            y="-12"
            width={valW}
            height="24"
            rx="6"
            fill={isActive ? "#F4D37B" : "#FFFDF8"}
            stroke="#18181B"
            strokeWidth="1.8"
          />
          <text
            x={valW / 2}
            y="4"
            textAnchor="middle"
            fill="#18181B"
            fontFamily="var(--font-jetbrains-mono), ui-monospace, monospace"
            fontWeight="700"
            fontSize="11.5"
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
  halfW = 216,
  halfH = 148,
  depth = 18,
  title,
  accentColor = "#F4D37B",
  badgeText,
  plaqueY,
}: {
  cx: number;
  cy: number;
  halfW?: number;
  halfH?: number;
  depth?: number;
  title: string;
  accentColor?: string;
  badgeText?: string;
  plaqueY?: number;
}) {
  const polys = getCubeFacePolygons(cx, cy, halfW, halfH, depth);
  const displayTitle = truncateIsoText(formatIsoMathText(title), 28);
  const plaqueW = Math.max(150, Math.min(276, displayTitle.length * 9 + 34));
  const resolvedPlaqueY = plaqueY ?? cy - halfH - 26;

  return (
    <g>
      <polygon points={polys.shadow} fill="#18181B" opacity="0.12" />
      <polygon
        points={polys.left}
        fill="#ECE3D3"
        stroke="#18181B"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <polygon
        points={polys.right}
        fill="#DDD1BC"
        stroke="#18181B"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <polygon
        points={polys.top}
        fill="#FFFDF8"
        stroke="#18181B"
        strokeWidth="2"
        strokeLinejoin="round"
      />

      {/* Subtle inner diamond accent */}
      <polygon
        points={
          getCubeFacePolygons(cx, cy, halfW - 16, halfH - 11, 0).top
        }
        fill="none"
        stroke="#E8E0D0"
        strokeWidth="1.2"
        strokeDasharray="5 5"
      />

      {/* Crisp Neo-Brutalist Platform Title Plaque */}
      <g transform={`translate(${cx}, ${resolvedPlaqueY})`}>
        <rect
          x={-plaqueW / 2 + 3}
          y={-16 + 3}
          width={plaqueW}
          height="32"
          rx="8"
          fill="#18181B"
        />
        <rect
          x={-plaqueW / 2}
          y="-16"
          width={plaqueW}
          height="32"
          rx="8"
          fill={accentColor}
          stroke="#18181B"
          strokeWidth="2.2"
        />
        <text
          x="0"
          y="5.5"
          textAnchor="middle"
          fill="#18181B"
          fontFamily="var(--font-space-grotesk), ui-sans-serif, sans-serif"
          fontWeight="700"
          fontSize="14.5"
        >
          {displayTitle}
        </text>
        {badgeText ? (
          <text
            x="0"
            y="-22"
            textAnchor="middle"
            fill="#57534E"
            fontFamily="var(--font-jetbrains-mono), ui-monospace, monospace"
            fontWeight="700"
            fontSize="11"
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
  curveDirection,
  fromDiamond,
  toDiamond,
}: {
  arrow: VisualArrow;
  from: IsoPoint;
  to: IsoPoint;
  replayNonce: number;
  playbackSpeed: PlaybackSpeed;
  onPathElement?: (arrowId: string, el: SVGPathElement | null) => void;
  lift?: number;
  curveDirection?: 1 | -1;
  fromDiamond?: IsoDiamondBounds;
  toDiamond?: IsoDiamondBounds;
}) {
  const shouldReduceMotion = useReducedMotion();
  const { arrowMarkerId } = useIsoDefs();
  const pathRef = useRef<SVGPathElement | null>(null);

  const style: VisualArrowStyle = arrow.style ?? "ink";
  const strokeColor = ISO_ARROW_COLORS[style] ?? ISO_ARROW_COLORS.ink;
  const geom = buildIsoArrowPath(from, to, {
    curved: arrow.curved,
    lift,
    curveDirection,
    fromDiamond,
    toDiamond,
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

  const labelText = arrow.label
    ? truncateIsoText(formatIsoMathText(arrow.label), 24)
    : null;
  const labelW = labelText ? Math.max(54, labelText.length * 7.6 + 22) : 0;

  return (
    <g data-testid={`iso-arrow-${arrow.id}`}>
      {/* Subtle warm halo beneath arrow for high contrast over grid/blocks */}
      <path
        d={geom.d}
        fill="none"
        stroke="#FAF6EE"
        strokeWidth="8.5"
        strokeLinecap="round"
        opacity="0.78"
      />

      {/* Animated self-drawing path */}
      <motion.path
        key={`${arrow.id}-${replayNonce}-${geom.d}`}
        ref={pathRef}
        d={geom.d}
        fill="none"
        stroke={strokeColor}
        strokeWidth="3.2"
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
            x={-labelW / 2 + 2}
            y={-12 + 2}
            width={labelW}
            height="24"
            rx="12"
            fill="#18181B"
          />
          <rect
            x={-labelW / 2}
            y="-12"
            width={labelW}
            height="24"
            rx="12"
            fill="#FFFDF8"
            stroke="#18181B"
            strokeWidth="1.8"
          />
          <text
            x="0"
            y="4"
            textAnchor="middle"
            fill="#18181B"
            fontFamily="var(--font-jetbrains-mono), ui-monospace, monospace"
            fontWeight="700"
            fontSize="11.5"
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
  const labelText = packet.label
    ? truncateIsoText(formatIsoMathText(packet.label), 18)
    : null;
  const pillW = labelText ? Math.max(48, labelText.length * 7.4 + 18) : 0;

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
      <circle cx="0" cy="0" r="12.5" fill={colors.ring} opacity="0.58" />
      {/* Tactile Packet Dot */}
      <circle
        cx="0"
        cy="0"
        r="7.5"
        fill={colors.fill}
        stroke="#18181B"
        strokeWidth="2.2"
      />
      <circle cx="-2.2" cy="-2.2" r="2" fill="#FFFDF8" opacity="0.88" />

      {labelText ? (
        <g transform="translate(0, -24)">
          <rect
            x={-pillW / 2 + 2}
            y={-11 + 2}
            width={pillW}
            height="22"
            rx="6"
            fill="#18181B"
          />
          <rect
            x={-pillW / 2}
            y="-11"
            width={pillW}
            height="22"
            rx="6"
            fill={colors.fill}
            stroke="#18181B"
            strokeWidth="1.6"
          />
          <text
            x="0"
            y="4"
            textAnchor="middle"
            fill={colors.text}
            fontFamily="var(--font-jetbrains-mono), ui-monospace, monospace"
            fontWeight="700"
            fontSize="11"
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
 * Crisp Neo-Brutalist callout pill positioned via collision-aware placement
 * around its `targetNodeId` with directional pointer tail (down/up/left/right).
 */
export function IsoCalloutPill({
  callout,
  anchor,
  yOffset = -84,
  placement,
}: {
  callout: VisualCallout;
  anchor: IsoPoint;
  yOffset?: number;
  placement?: ResolvedCalloutPlacement;
}) {
  const shouldReduceMotion = useReducedMotion();
  const toneStyle =
    CALLOUT_TONE_STYLES[callout.tone ?? "dark"] ?? CALLOUT_TONE_STYLES.dark;

  const text =
    placement?.text ?? truncateIsoText(formatIsoMathText(callout.text), 36);
  const pillW =
    placement?.pillW ?? Math.max(96, Math.min(312, text.length * 8.2 + 30));
  const tail = placement?.tail ?? "down";

  const clampedX =
    placement?.x ??
    Math.max(
      pillW / 2 + 14,
      Math.min(ISO_VIEWBOX_WIDTH - pillW / 2 - 14, anchor.sx)
    );
  const clampedY =
    placement?.y ??
    Math.max(28, Math.min(ISO_VIEWBOX_HEIGHT - 28, anchor.sy + yOffset));

  const halfW = pillW / 2;

  return (
    <motion.g
      initial={
        shouldReduceMotion
          ? { x: clampedX, y: clampedY, opacity: 1, scale: 1 }
          : {
              x: clampedX,
              y: clampedY + (tail === "up" ? -8 : 8),
              opacity: 0,
              scale: 0.88,
            }
      }
      animate={{ x: clampedX, y: clampedY, opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.9 }}
      transition={
        shouldReduceMotion
          ? { duration: 0 }
          : { type: "spring", stiffness: 360, damping: 24 }
      }
      pointerEvents="none"
    >
      {/* Hard Neo-Brutalist Shadow */}
      <rect
        x={-halfW + 3}
        y={-16 + 3}
        width={pillW}
        height="32"
        rx="8"
        fill="#18181B"
      />
      {/* Main Pill */}
      <rect
        x={-halfW}
        y="-16"
        width={pillW}
        height="32"
        rx="8"
        fill={toneStyle.bg}
        stroke="#18181B"
        strokeWidth="2.2"
      />

      {/* Directional Pointer Tail */}
      {tail === "down" ? (
        <>
          <polygon
            points="-7,15 7,15 0,23"
            fill={toneStyle.bg}
            stroke="#18181B"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <line
            x1="-5.5"
            y1="15"
            x2="5.5"
            y2="15"
            stroke={toneStyle.bg}
            strokeWidth="3"
          />
        </>
      ) : tail === "up" ? (
        <>
          <polygon
            points="-7,-15 7,-15 0,-23"
            fill={toneStyle.bg}
            stroke="#18181B"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <line
            x1="-5.5"
            y1="-15"
            x2="5.5"
            y2="-15"
            stroke={toneStyle.bg}
            strokeWidth="3"
          />
        </>
      ) : tail === "left" ? (
        <>
          <polygon
            points={`${-halfW + 1},-7 ${-halfW + 1},7 ${-halfW - 8},0`}
            fill={toneStyle.bg}
            stroke="#18181B"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <line
            x1={-halfW + 1}
            y1="-5.5"
            x2={-halfW + 1}
            y2="5.5"
            stroke={toneStyle.bg}
            strokeWidth="3"
          />
        </>
      ) : (
        <>
          <polygon
            points={`${halfW - 1},-7 ${halfW - 1},7 ${halfW + 8},0`}
            fill={toneStyle.bg}
            stroke="#18181B"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <line
            x1={halfW - 1}
            y1="-5.5"
            x2={halfW - 1}
            y2="5.5"
            stroke={toneStyle.bg}
            strokeWidth="3"
          />
        </>
      )}

      <text
        x="0"
        y="4.5"
        textAnchor="middle"
        fill={toneStyle.text}
        fontFamily="var(--font-jetbrains-mono), ui-monospace, monospace"
        fontWeight="700"
        fontSize="13"
      >
        {text}
      </text>
    </motion.g>
  );
}
