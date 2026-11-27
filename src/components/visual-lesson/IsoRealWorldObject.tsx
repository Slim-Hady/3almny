"use client";

import { memo } from "react";
import { motion } from "motion/react";
import type { VisualNode, VisualNodeShape } from "@/lib/visual-lesson/types";

/**
 * Infers a vivid real-world 2.5D object shape from a node's label when the
 * blueprint did not specify an explicit `shape` (used only on flow/compare stages,
 * never on memory strips where plain cubes represent contiguous slots).
 */
export function resolveVisualNodeShape(
  node: VisualNode,
  allowInference = false
): VisualNodeShape {
  if (node.shape && node.shape !== "cube") {
    return node.shape;
  }
  if (!allowInference || node.shape === "cube") {
    return node.shape ?? "cube";
  }

  const text = `${node.label} ${node.sublabel ?? ""}`.toLowerCase();
  if (/\b(sensor|thermometer|detector|radar|lidar|camera|temp|humidity|probe)\b/.test(text)) {
    return "sensor";
  }
  if (/\b(mcu|microcontroller|arduino|esp32|cpu|chip|processor|fpga|soc|alu)\b/.test(text)) {
    return "microcontroller";
  }
  if (/\b(gateway|router|broker|bridge|hub|wifi|wi-fi|zigbee|lora|bluetooth|antenna|switch|proxy|load balancer)\b/.test(text)) {
    return "gateway";
  }
  if (/\b(actuator|motor|fan|valve|lamp|bulb|relay|speaker|servo|pump|heater)\b/.test(text)) {
    return "actuator";
  }
  if (/\b(cloud|aws|azure|gcp|saas|fog)\b/.test(text)) {
    return "cloud";
  }
  if (/\b(database|db|sql|storage|redis|cache|warehouse|bucket|store)\b/.test(text)) {
    return "database";
  }
  if (/\b(server|backend|api|worker|cluster|host|vm|container|node\.js|service)\b/.test(text)) {
    return "server";
  }
  if (/\b(phone|mobile|laptop|app|browser|client|dashboard|screen|tablet|display)\b/.test(text)) {
    return "device";
  }
  if (/\b(user|student|human|person|customer|operator|admin|doctor|driver)\b/.test(text)) {
    return "user";
  }
  if (/\b(security|shield|firewall|auth|tls|ssl|encrypt|key|lock|token|jwt)\b/.test(text)) {
    return "shield";
  }
  if (/\b(ai|ml|agent|model|neural|brain|policy|llm|classifier|inference)\b/.test(text)) {
    return "brain";
  }
  if (/\b(queue|buffer|fifo|kafka|stream|pipe|channel|topic|bus)\b/.test(text)) {
    return "queue";
  }
  if (/\b(battery|power|energy|solar|volt|watt|sleep)\b/.test(text)) {
    return "battery";
  }
  if (/\b(internet|network|web|wan|lan|mesh|globe|world|environment)\b/.test(text)) {
    return "globe";
  }
  if (/\b(home|house|room|building|factory|greenhouse|city|smart home|car)\b/.test(text)) {
    return "home";
  }
  if (/\b(packet|frame|message|payload|json|file|doc|log|ledger|record)\b/.test(text)) {
    return "document";
  }
  if (/\b(engine|process|scheduler|controller|compiler|kernel|os|gear)\b/.test(text)) {
    return "gear";
  }
  return "cube";
}

interface IsoRealWorldTopperProps {
  shape: Exclude<VisualNodeShape, "cube">;
  isActive: boolean;
  shouldReduceMotion: boolean;
  accentFill: string;
}

/**
 * Crisp, GPU-friendly 2.5D Isometric real-world SVG mini-objects perched on top
 * of an isometric base pedestal (`IsoCube`) so students immediately picture real
 * physical & engineering components instead of identical plain boxes.
 */
export const IsoRealWorldTopper = memo(function IsoRealWorldTopper({
  shape,
  isActive,
  shouldReduceMotion,
  accentFill,
}: IsoRealWorldTopperProps) {
  const pulseAnim =
    isActive && !shouldReduceMotion
      ? { opacity: [0.35, 1, 0.35], scale: [0.94, 1.08, 0.94] }
      : { opacity: 0.9, scale: 1 };

  switch (shape) {
    case "sensor":
      return (
        <g transform="translate(0, -14)" pointerEvents="none">
          {/* Isometric sensor pod */}
          <ellipse cx="0" cy="4" rx="18" ry="9" fill="#FFFDF8" stroke="#18181B" strokeWidth="2.1" />
          <path d="M-14 3 C-14 -12 14 -12 14 3 Z" fill={accentFill} stroke="#18181B" strokeWidth="2.1" />
          <circle cx="0" cy="-4" r="4" fill="#F4D37B" stroke="#18181B" strokeWidth="1.6" />
          {/* Pulsing wireless sensing arcs */}
          <motion.g
            animate={pulseAnim}
            transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }}
          >
            <path d="M-11 -16 Q0 -25 11 -16" fill="none" stroke="#E86F51" strokeWidth="2.2" strokeLinecap="round" />
            <path d="M-17 -22 Q0 -34 17 -22" fill="none" stroke="#E86F51" strokeWidth="1.8" strokeLinecap="round" opacity="0.75" />
          </motion.g>
        </g>
      );

    case "microcontroller":
      return (
        <g transform="translate(0, -10)" pointerEvents="none">
          {/* Metallic pins */}
          {[-14, -5, 5, 14].map((px) => (
            <g key={px}>
              <line x1={px - 10} y1={px * 0.48 + 4} x2={px - 17} y2={px * 0.48 + 8} stroke="#52525B" strokeWidth="2.4" strokeLinecap="round" />
              <line x1={px + 10} y1={-px * 0.48 + 4} x2={px + 17} y2={-px * 0.48 + 8} stroke="#52525B" strokeWidth="2.4" strokeLinecap="round" />
            </g>
          ))}
          {/* Dark 2.5D IC Chip package */}
          <polygon points="0,-16 24,-4 0,8 -24,-4" fill="#232326" stroke="#18181B" strokeWidth="2.2" strokeLinejoin="round" />
          <polygon points="-24,-4 0,8 0,15 -24,3" fill="#3F3F46" stroke="#18181B" strokeWidth="2" strokeLinejoin="round" />
          <polygon points="24,-4 0,8 0,15 24,3" fill="#18181B" stroke="#18181B" strokeWidth="2" strokeLinejoin="round" />
          <polygon points="0,-10 10,-5 0,0 -10,-5" fill="#F4D37B" stroke="#18181B" strokeWidth="1.4" />
        </g>
      );

    case "gateway":
      return (
        <g transform="translate(0, -12)" pointerEvents="none">
          {/* Dual antennas */}
          <line x1="-13" y1="-6" x2="-19" y2="-28" stroke="#18181B" strokeWidth="2.6" strokeLinecap="round" />
          <line x1="13" y1="-6" x2="19" y2="-28" stroke="#18181B" strokeWidth="2.6" strokeLinecap="round" />
          <circle cx="-19" cy="-29" r="3" fill="#E86F51" stroke="#18181B" strokeWidth="1.5" />
          <circle cx="19" cy="-29" r="3" fill="#E86F51" stroke="#18181B" strokeWidth="1.5" />
          {/* Router chassis */}
          <polygon points="0,-12 24,0 0,12 -24,0" fill="#FFFDF8" stroke="#18181B" strokeWidth="2.1" strokeLinejoin="round" />
          <polygon points="-24,0 0,12 0,20 -24,8" fill="#E8E0D0" stroke="#18181B" strokeWidth="2" strokeLinejoin="round" />
          <polygon points="24,0 0,12 0,20 24,8" fill="#D4C9B5" stroke="#18181B" strokeWidth="2" strokeLinejoin="round" />
          {/* Status LEDs */}
          <circle cx="-9" cy="11" r="2.2" fill="#7BC065" />
          <circle cx="-3" cy="14" r="2.2" fill="#F4D37B" />
          <motion.path
            d="M-9 -24 Q0 -33 9 -24"
            fill="none"
            stroke="#E86F51"
            strokeWidth="2.2"
            strokeLinecap="round"
            animate={pulseAnim}
            transition={{ duration: 1.5, repeat: Infinity, ease: "easeInOut" }}
          />
        </g>
      );

    case "actuator":
      return (
        <g transform="translate(0, -14)" pointerEvents="none">
          {/* Glowing bulb / physical actuator dome */}
          <path d="M-9 2 L9 2 L7 10 L-7 10 Z" fill="#52525B" stroke="#18181B" strokeWidth="2" />
          <circle cx="0" cy="-9" r="13" fill={isActive ? "#F4D37B" : "#FFFDF8"} stroke="#18181B" strokeWidth="2.2" />
          <path d="M-4 -8 L0 -14 L4 -8" fill="none" stroke="#E86F51" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          {isActive ? (
            <motion.g animate={pulseAnim} transition={{ duration: 1.4, repeat: Infinity }}>
              <line x1="0" y1="-29" x2="0" y2="-25" stroke="#E86F51" strokeWidth="2.3" strokeLinecap="round" />
              <line x1="-18" y1="-16" x2="-15" y2="-14" stroke="#E86F51" strokeWidth="2.3" strokeLinecap="round" />
              <line x1="18" y1="-16" x2="15" y2="-14" stroke="#E86F51" strokeWidth="2.3" strokeLinecap="round" />
            </motion.g>
          ) : null}
        </g>
      );

    case "server":
      return (
        <g transform="translate(0, -16)" pointerEvents="none">
          {/* Tall 2.5D Server Rack */}
          <polygon points="0,-24 20,-14 0,-4 -20,-14" fill="#3F3F46" stroke="#18181B" strokeWidth="2.1" strokeLinejoin="round" />
          <polygon points="-20,-14 0,-4 0,22 -20,12" fill="#232326" stroke="#18181B" strokeWidth="2.1" strokeLinejoin="round" />
          <polygon points="20,-14 0,-4 0,22 20,12" fill="#18181B" stroke="#18181B" strokeWidth="2.1" strokeLinejoin="round" />
          {/* Blade slots + LEDs */}
          <line x1="-16" y1="-4" x2="-4" y2="2" stroke="#FAF6EE" strokeWidth="1.6" opacity="0.65" />
          <line x1="-16" y1="4" x2="-4" y2="10" stroke="#FAF6EE" strokeWidth="1.6" opacity="0.65" />
          <circle cx="7" cy="1" r="2.2" fill="#B8E0A8" />
          <circle cx="13" cy="-2" r="2.2" fill="#E86F51" />
          <circle cx="7" cy="9" r="2.2" fill="#F4D37B" />
        </g>
      );

    case "database":
      return (
        <g transform="translate(0, -14)" pointerEvents="none">
          {/* Stacked 3D Isometric Cylinder */}
          <path d="M-20 -12 L-20 12 A20 10 0 0 0 20 12 L20 -12 Z" fill={accentFill} stroke="#18181B" strokeWidth="2.2" strokeLinejoin="round" />
          <path d="M-20 0 A20 10 0 0 0 20 0" fill="none" stroke="#18181B" strokeWidth="1.8" />
          <ellipse cx="0" cy="-12" rx="20" ry="9.5" fill="#FFFDF8" stroke="#18181B" strokeWidth="2.2" />
          <ellipse cx="0" cy="-12" rx="11" ry="4.5" fill={accentFill} opacity="0.55" />
        </g>
      );

    case "cloud":
      return (
        <g transform="translate(0, -14)" pointerEvents="none">
          <path
            d="M-20 8 C-28 8 -30 -4 -20 -6 C-18 -18 -2 -22 7 -13 C15 -18 27 -10 24 -1 C31 1 29 10 20 10 Z"
            fill="#FFFDF8"
            stroke="#18181B"
            strokeWidth="2.3"
            strokeLinejoin="round"
          />
          <path d="M-12 2 L12 2" stroke="#E86F51" strokeWidth="2" strokeLinecap="round" opacity="0.7" />
          <path d="M-6 -4 L8 -4" stroke="#B8E0A8" strokeWidth="2.2" strokeLinecap="round" />
        </g>
      );

    case "device":
      return (
        <g transform="translate(0, -16)" pointerEvents="none">
          {/* Isometric Smartphone / Tablet */}
          <rect x="-13" y="-20" width="26" height="36" rx="5" fill="#232326" stroke="#18181B" strokeWidth="2.2" />
          <rect x="-9.5" y="-15" width="19" height="24" rx="2" fill="#FFFDF8" stroke="#18181B" strokeWidth="1.4" />
          <rect x="-6.5" y="-11" width="13" height="5" rx="1.5" fill="#E86F51" />
          <rect x="-6.5" y="-3" width="9" height="3.5" rx="1" fill="#B8E0A8" />
          <rect x="-6.5" y="3" width="12" height="3.5" rx="1" fill="#F4D37B" />
          <circle cx="0" cy="12.5" r="1.6" fill="#FAF6EE" />
        </g>
      );

    case "user":
      return (
        <g transform="translate(0, -16)" pointerEvents="none">
          <path d="M-16 14 C-16 1 16 1 16 14 Z" fill={accentFill} stroke="#18181B" strokeWidth="2.2" strokeLinejoin="round" />
          <circle cx="0" cy="-8" r="9.5" fill="#FFFDF8" stroke="#18181B" strokeWidth="2.2" />
          <circle cx="-3" cy="-9" r="1.3" fill="#18181B" />
          <circle cx="3" cy="-9" r="1.3" fill="#18181B" />
        </g>
      );

    case "shield":
      return (
        <g transform="translate(0, -14)" pointerEvents="none">
          <path
            d="M0 -20 L18 -13 L16 2 C15 11 7 17 0 20 C-7 17 -15 11 -16 2 L-18 -13 Z"
            fill="#B8E0A8"
            stroke="#18181B"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path d="M-6 0 L-1 5 L8 -6" fill="none" stroke="#18181B" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      );

    case "brain":
      return (
        <g transform="translate(0, -14)" pointerEvents="none">
          <circle cx="-7" cy="-5" r="11" fill="#DDD6FE" stroke="#18181B" strokeWidth="2.1" />
          <circle cx="7" cy="-5" r="11" fill="#DDD6FE" stroke="#18181B" strokeWidth="2.1" />
          <circle cx="0" cy="-12" r="9" fill="#DDD6FE" stroke="#18181B" strokeWidth="2.1" />
          <line x1="-7" y1="-5" x2="7" y2="-5" stroke="#18181B" strokeWidth="1.6" />
          <line x1="0" y1="-12" x2="-7" y2="-5" stroke="#18181B" strokeWidth="1.6" />
          <line x1="0" y1="-12" x2="7" y2="-5" stroke="#18181B" strokeWidth="1.6" />
          <circle cx="-7" cy="-5" r="3" fill="#E86F51" stroke="#18181B" strokeWidth="1.3" />
          <circle cx="7" cy="-5" r="3" fill="#F4D37B" stroke="#18181B" strokeWidth="1.3" />
          <circle cx="0" cy="-12" r="3" fill="#B8E0A8" stroke="#18181B" strokeWidth="1.3" />
        </g>
      );

    case "queue":
      return (
        <g transform="translate(0, -10)" pointerEvents="none">
          <polygon points="-24,2 4,-12 24,-2 -4,12" fill="#FFFDF8" stroke="#18181B" strokeWidth="2.1" strokeLinejoin="round" />
          <rect x="-15" y="-6" width="9" height="9" rx="2" fill="#E86F51" stroke="#18181B" strokeWidth="1.6" />
          <rect x="-3" y="-11" width="9" height="9" rx="2" fill="#F4D37B" stroke="#18181B" strokeWidth="1.6" />
          <rect x="8" y="-15" width="9" height="9" rx="2" fill="#B8E0A8" stroke="#18181B" strokeWidth="1.6" />
        </g>
      );

    case "battery":
      return (
        <g transform="translate(0, -12)" pointerEvents="none">
          <rect x="-20" y="-11" width="36" height="22" rx="4" fill="#FFFDF8" stroke="#18181B" strokeWidth="2.2" />
          <rect x="16" y="-5" width="5" height="10" rx="1.5" fill="#18181B" />
          <rect x="-15" y="-6" width="7" height="12" rx="1.5" fill="#B8E0A8" stroke="#18181B" strokeWidth="1.3" />
          <rect x="-5" y="-6" width="7" height="12" rx="1.5" fill="#B8E0A8" stroke="#18181B" strokeWidth="1.3" />
          <rect x="5" y="-6" width="7" height="12" rx="1.5" fill="#F4D37B" stroke="#18181B" strokeWidth="1.3" />
        </g>
      );

    case "globe":
      return (
        <g transform="translate(0, -14)" pointerEvents="none">
          <circle cx="0" cy="-4" r="16" fill="#EAF6E4" stroke="#18181B" strokeWidth="2.2" />
          <ellipse cx="0" cy="-4" rx="7.5" ry="16" fill="none" stroke="#18181B" strokeWidth="1.6" />
          <line x1="-16" y1="-4" x2="16" y2="-4" stroke="#18181B" strokeWidth="1.6" />
          <path d="M-13 -12 Q0 -8 13 -12" fill="none" stroke="#18181B" strokeWidth="1.4" />
          <path d="M-13 4 Q0 0 13 4" fill="none" stroke="#18181B" strokeWidth="1.4" />
        </g>
      );

    case "home":
      return (
        <g transform="translate(0, -14)" pointerEvents="none">
          {/* Cute 2.5D Smart House */}
          <polygon points="-16,0 0,10 0,24 -16,14" fill="#FFFDF8" stroke="#18181B" strokeWidth="2.1" strokeLinejoin="round" />
          <polygon points="16,0 0,10 0,24 16,14" fill="#ECE4D6" stroke="#18181B" strokeWidth="2.1" strokeLinejoin="round" />
          <polygon points="0,-18 20,-2 0,10 -20,-2" fill="#E86F51" stroke="#18181B" strokeWidth="2.2" strokeLinejoin="round" />
          <rect x="-10" y="7" width="6" height="9" rx="1" fill="#F4D37B" stroke="#18181B" strokeWidth="1.5" />
        </g>
      );

    case "document":
      return (
        <g transform="translate(0, -14)" pointerEvents="none">
          <path d="M-14 -16 L6 -16 L14 -8 L14 14 L-14 14 Z" fill="#FFFDF8" stroke="#18181B" strokeWidth="2.2" strokeLinejoin="round" />
          <path d="M6 -16 L6 -8 L14 -8" fill="#F4D37B" stroke="#18181B" strokeWidth="1.8" strokeLinejoin="round" />
          <line x1="-8" y1="-4" x2="8" y2="-4" stroke="#E86F51" strokeWidth="2.2" strokeLinecap="round" />
          <line x1="-8" y1="2" x2="8" y2="2" stroke="#18181B" strokeWidth="1.8" strokeLinecap="round" />
          <line x1="-8" y1="8" x2="3" y2="8" stroke="#18181B" strokeWidth="1.8" strokeLinecap="round" />
        </g>
      );

    case "gear":
    default:
      return (
        <g transform="translate(0, -14)" pointerEvents="none">
          <circle cx="0" cy="-2" r="14" fill="#F4D37B" stroke="#18181B" strokeWidth="2.2" strokeDasharray="6 3" />
          <circle cx="0" cy="-2" r="6" fill="#FFFDF8" stroke="#18181B" strokeWidth="2" />
        </g>
      );
  }
});
