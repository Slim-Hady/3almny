import { compileExcalidrawPlan } from "@/lib/excalidraw/layout";
import {
  BOARD_GRID,
  createEmptyExcalidrawSessionsMap,
  EXCALIDRAW_FONT_FAMILY,
  EXCALIDRAW_LIMITS,
  EXCALIDRAW_PALETTE,
  EXCALIDRAW_PLAN_PROMPT_VERSION,
  EXCALIDRAW_SCHEMA_VERSION,
  mapPlanStepMoodToStageMood,
  type BoardBounds,
  type CompiledExcalidrawBundle,
  type CompiledExcalidrawElement,
  type CompiledStepSlice,
  type CompiledTopicLayout,
  type ExcalidrawCustomData,
  type ExcalidrawGradeRequest,
  type ExcalidrawGradeResponse,
  type ExcalidrawNodeColor,
  type ExcalidrawNodeSpec,
  type ExcalidrawQaEntry,
  type ExcalidrawQaRequest,
  type ExcalidrawQaResponse,
  type ExcalidrawTeachingPlan,
  type ExcalidrawTopicSpec,
  type GetExcalidrawReadyResponse,
} from "@/lib/excalidraw/types";

// ---------------------------------------------------------------------------
// Standalone Deterministic 3-Column Demo Board Compiler (zero backend imports)
// ---------------------------------------------------------------------------

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h) || 42;
}

function getColorStyle(color: ExcalidrawNodeColor): {
  bg: string;
  stroke: string;
  text: string;
  fillStyle: "solid" | "hachure";
} {
  switch (color) {
    case "coral":
      return {
        bg: EXCALIDRAW_PALETTE.coralSoft,
        stroke: EXCALIDRAW_PALETTE.coral,
        text: EXCALIDRAW_PALETTE.charcoal,
        fillStyle: "solid",
      };
    case "mint":
      return {
        bg: EXCALIDRAW_PALETTE.mintSoft,
        stroke: EXCALIDRAW_PALETTE.charcoal,
        text: EXCALIDRAW_PALETTE.charcoal,
        fillStyle: "solid",
      };
    case "butter":
      return {
        bg: EXCALIDRAW_PALETTE.butterSoft,
        stroke: EXCALIDRAW_PALETTE.charcoal,
        text: EXCALIDRAW_PALETTE.charcoal,
        fillStyle: "solid",
      };
    case "lavender":
      return {
        bg: EXCALIDRAW_PALETTE.lavenderSoft,
        stroke: EXCALIDRAW_PALETTE.lavenderStroke,
        text: EXCALIDRAW_PALETTE.charcoal,
        fillStyle: "solid",
      };
    case "rose":
      return {
        bg: "#FDECEC",
        stroke: EXCALIDRAW_PALETTE.coral,
        text: EXCALIDRAW_PALETTE.charcoal,
        fillStyle: "solid",
      };
    case "ochre":
      return {
        bg: "#FDF3E3",
        stroke: EXCALIDRAW_PALETTE.ochre,
        text: EXCALIDRAW_PALETTE.charcoal,
        fillStyle: "solid",
      };
    case "dark":
      return {
        bg: EXCALIDRAW_PALETTE.chalkboard,
        stroke: EXCALIDRAW_PALETTE.charcoal,
        text: EXCALIDRAW_PALETTE.chalkText,
        fillStyle: "solid",
      };
    case "cream":
    default:
      return {
        bg: EXCALIDRAW_PALETTE.cream,
        stroke: EXCALIDRAW_PALETTE.charcoal,
        text: EXCALIDRAW_PALETTE.charcoal,
        fillStyle: "solid",
      };
  }
}

function makeBaseElement(
  id: string,
  type: CompiledExcalidrawElement["type"],
  x: number,
  y: number,
  width: number,
  height: number,
  customData: ExcalidrawCustomData,
  overrides: Partial<CompiledExcalidrawElement> = {}
): CompiledExcalidrawElement {
  const seed = hashSeed(id);
  return {
    id,
    type,
    x: Math.round(x),
    y: Math.round(y),
    width: Math.round(width),
    height: Math.round(height),
    angle: 0,
    strokeColor: EXCALIDRAW_PALETTE.charcoal,
    backgroundColor: "transparent",
    fillStyle: "solid",
    strokeWidth: 2,
    strokeStyle: "solid",
    roughness: 1,
    opacity: 100,
    groupIds: [],
    frameId: null,
    roundness: type === "rectangle" ? { type: 3 } : null,
    seed,
    version: 1,
    versionNonce: seed + 17,
    isDeleted: false,
    boundElements: null,
    updated: 1732566000000,
    link: null,
    locked: false,
    customData,
    ...overrides,
  };
}

function makeTextElement(
  id: string,
  text: string,
  x: number,
  y: number,
  width: number,
  height: number,
  customData: ExcalidrawCustomData,
  opts: {
    fontSize?: number;
    fontFamily?: number;
    color?: string;
    textAlign?: "left" | "center" | "right";
    verticalAlign?: "top" | "middle" | "bottom";
    containerId?: string | null;
  } = {}
): CompiledExcalidrawElement {
  return makeBaseElement(id, "text", x, y, width, height, customData, {
    strokeColor: opts.color ?? EXCALIDRAW_PALETTE.charcoal,
    backgroundColor: "transparent",
    roughness: 0,
    roundness: null,
    text,
    originalText: text,
    fontSize: opts.fontSize ?? 18,
    fontFamily: opts.fontFamily ?? EXCALIDRAW_FONT_FAMILY.VIRGIL,
    textAlign: opts.textAlign ?? "center",
    verticalAlign: opts.verticalAlign ?? "middle",
    containerId: opts.containerId ?? null,
    lineHeight: 1.25,
    autoResize: true,
  });
}

function makeLabeledBox(
  id: string,
  text: string,
  x: number,
  y: number,
  width: number,
  height: number,
  customData: ExcalidrawCustomData,
  opts: {
    type?: "rectangle" | "ellipse" | "diamond";
    bg: string;
    stroke?: string;
    textColor?: string;
    fontSize?: number;
    fontFamily?: number;
    strokeWidth?: number;
    strokeStyle?: "solid" | "dashed";
    roughness?: number;
  }
): [CompiledExcalidrawElement, CompiledExcalidrawElement] {
  const textId = `${id}_txt`;
  const shapeType = opts.type ?? "rectangle";
  const shape = makeBaseElement(id, shapeType, x, y, width, height, customData, {
    backgroundColor: opts.bg,
    strokeColor: opts.stroke ?? EXCALIDRAW_PALETTE.charcoal,
    strokeWidth: opts.strokeWidth ?? 2,
    strokeStyle: opts.strokeStyle ?? "solid",
    roughness: opts.roughness ?? 1,
    roundness: shapeType === "rectangle" ? { type: 3 } : { type: 2 },
    boundElements: [{ id: textId, type: "text" }],
  });

  const label = makeTextElement(
    textId,
    text,
    x + 12,
    y + 10,
    width - 24,
    height - 20,
    customData,
    {
      fontSize: opts.fontSize ?? 18,
      fontFamily: opts.fontFamily ?? EXCALIDRAW_FONT_FAMILY.EXCALIFONT,
      color: opts.textColor ?? EXCALIDRAW_PALETTE.charcoal,
      textAlign: "center",
      verticalAlign: "middle",
      containerId: id,
    }
  );

  return [shape, label];
}

function makeArrowBetween(
  id: string,
  from: BoardBounds,
  to: BoardBounds,
  customData: ExcalidrawCustomData,
  opts: {
    label?: string;
    strokeColor?: string;
    strokeStyle?: "solid" | "dashed";
  } = {}
): CompiledExcalidrawElement[] {
  const fromCx = from.x + from.width / 2;
  const fromCy = from.y + from.height / 2;
  const toCx = to.x + to.width / 2;
  const toCy = to.y + to.height / 2;

  const dx = toCx - fromCx;
  const dy = toCy - fromCy;

  let startX = fromCx;
  let startY = fromCy;
  let endX = toCx;
  let endY = toCy;

  if (Math.abs(dx) >= Math.abs(dy)) {
    // Horizontal connection
    if (dx >= 0) {
      startX = from.x + from.width + 6;
      endX = to.x - 6;
    } else {
      startX = from.x - 6;
      endX = to.x + to.width + 6;
    }
    startY = fromCy;
    endY = toCy;
  } else {
    // Vertical connection
    if (dy >= 0) {
      startY = from.y + from.height + 6;
      endY = to.y - 6;
    } else {
      startY = from.y - 6;
      endY = to.y + to.height + 6;
    }
    startX = fromCx;
    endX = toCx;
  }

  const relX = endX - startX;
  const relY = endY - startY;
  const labelId = opts.label ? `${id}_lbl` : null;

  const arrow = makeBaseElement(
    id,
    "arrow",
    startX,
    startY,
    Math.abs(relX) || 2,
    Math.abs(relY) || 2,
    customData,
    {
      strokeColor: opts.strokeColor ?? EXCALIDRAW_PALETTE.charcoal,
      strokeWidth: 2.5,
      strokeStyle: opts.strokeStyle ?? "solid",
      roughness: 1,
      roundness: { type: 2 },
      points: [
        [0, 0],
        [relX, relY],
      ],
      lastCommittedPoint: [relX, relY],
      startArrowhead: null,
      endArrowhead: "arrow",
      boundElements: null,
    }
  );

  if (!opts.label || !labelId) {
    return [arrow];
  }

  const isHorizontal = Math.abs(relX) >= Math.abs(relY);
  const labelW = Math.max(88, Math.min(180, opts.label.length * 7.8 + 14));
  const labelH = 22;
  const midX = isHorizontal
    ? startX + relX / 2 - labelW / 2
    : startX + relX / 2 + 12;
  const midY = isHorizontal
    ? startY + relY / 2 - labelH - 8
    : startY + relY / 2 - labelH / 2;
  const textEl = makeTextElement(
    labelId,
    opts.label,
    midX,
    midY,
    labelW,
    labelH,
    customData,
    {
      fontSize: 13,
      fontFamily: EXCALIDRAW_FONT_FAMILY.VIRGIL,
      color: opts.strokeColor ?? EXCALIDRAW_PALETTE.mutedInk,
      textAlign: isHorizontal ? "center" : "left",
      verticalAlign: "middle",
      containerId: null,
    }
  );

  return [arrow, textEl];
}

function wrapLines(text: string, maxChars: number): string {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    if (!line) {
      line = word;
    } else if (line.length + 1 + word.length <= maxChars) {
      line += ` ${word}`;
    } else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  return lines.join("\n");
}

function computeUnionBounds(list: BoardBounds[]): BoardBounds {
  if (list.length === 0) {
    return { x: BOARD_GRID.col2.x, y: BOARD_GRID.startY, width: 600, height: 320 };
  }
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const b of list) {
    minX = Math.min(minX, b.x);
    minY = Math.min(minY, b.y);
    maxX = Math.max(maxX, b.x + b.width);
    maxY = Math.max(maxY, b.y + b.height);
  }
  return {
    x: minX - 36,
    y: minY - 36,
    width: Math.max(260, maxX - minX + 72),
    height: Math.max(180, maxY - minY + 72),
  };
}

function layoutDemoTopicNodes(
  topic: ExcalidrawTopicSpec,
  contentX: number,
  contentY: number,
  contentWidth: number
): Map<string, BoardBounds> {
  const allNodes = topic.steps.flatMap((s) => s.nodes);
  const positions = new Map<string, BoardBounds>();
  const count = allNodes.length;

  const getSize = (node: ExcalidrawNodeSpec): { w: number; h: number } => {
    const lines = [node.label, ...(node.sublabel ? node.sublabel.split("\n") : [])];
    const maxChars = Math.max(...lines.map((l) => l.length), 12);
    if (node.kind === "formula_dark") {
      return {
        w: Math.max(320, Math.min(400, Math.round(maxChars * 9.6 + 44))),
        h: 108,
      };
    }
    if (node.kind === "free_label") return { w: 230, h: 68 };
    if (node.kind === "decision") return { w: 220, h: 112 };
    if (node.kind === "hero") return { w: 235, h: 96 };
    if (node.kind === "callout") return { w: 255, h: 86 };
    return { w: 225, h: 92 };
  };

  const placeBalancedRow = (rowNodes: ExcalidrawNodeSpec[], rowY: number) => {
    if (rowNodes.length === 0) return;
    const sizes = rowNodes.map((n) => getSize(n));
    const totalW = sizes.reduce((acc, s) => acc + s.w, 0);
    if (rowNodes.length === 1) {
      const s = sizes[0]!;
      positions.set(rowNodes[0]!.id, {
        x: contentX + Math.round((contentWidth - s.w) / 2),
        y: rowY,
        width: s.w,
        height: s.h,
      });
      return;
    }
    const sidePad = rowNodes.length === 2 ? 72 : 12;
    const availW = Math.max(totalW + 72 * (rowNodes.length - 1), contentWidth - sidePad * 2);
    const gap = Math.max(76, Math.floor((availW - totalW) / (rowNodes.length - 1)));
    const usedW = totalW + gap * (rowNodes.length - 1);
    let cursorX = contentX + Math.max(0, Math.round((contentWidth - usedW) / 2));
    rowNodes.forEach((node, idx) => {
      const s = sizes[idx]!;
      positions.set(node.id, {
        x: cursorX,
        y: rowY,
        width: s.w,
        height: s.h,
      });
      cursorX += s.w + gap;
    });
  };

  if (topic.visualPattern === "compare") {
    const leftNodes = allNodes.filter((n) => n.group !== "right");
    const rightNodes = allNodes.filter((n) => n.group === "right");
    const colGap = 130;
    const leftX = contentX + 40;
    const rightX = contentX + Math.round(contentWidth / 2) + Math.round(colGap / 2) - 40;

    leftNodes.forEach((node, idx) => {
      const { w, h } = getSize(node);
      positions.set(node.id, { x: leftX, y: contentY + 24 + idx * 165, width: w, height: h });
    });
    rightNodes.forEach((node, idx) => {
      const { w, h } = getSize(node);
      positions.set(node.id, { x: rightX, y: contentY + 24 + idx * 165, width: w, height: h });
    });
    return positions;
  }

  if (topic.visualPattern === "formula_breakdown") {
    const formulaNode = allNodes.find((n) => n.kind === "formula_dark") ?? allNodes[0];
    const others = allNodes.filter((n) => n.id !== formulaNode?.id);
    if (formulaNode) {
      const { w, h } = getSize(formulaNode);
      positions.set(formulaNode.id, {
        x: contentX + Math.round((contentWidth - w) / 2),
        y: contentY + 14,
        width: w,
        height: h,
      });
    }
    placeBalancedRow(others.slice(0, 3), contentY + 188);
    if (others.length > 3) {
      placeBalancedRow(others.slice(3), contentY + 343);
    }
    return positions;
  }

  if (topic.visualPattern === "fan_out") {
    const root = allNodes[0];
    const branches = allNodes.slice(1);
    if (root) {
      const { w, h } = getSize(root);
      positions.set(root.id, {
        x: contentX + 20,
        y: contentY + Math.max(90, Math.round(((branches.length - 1) * 140) / 2)),
        width: w,
        height: h,
      });
    }
    branches.forEach((node, idx) => {
      const { w, h } = getSize(node);
      const isSecondTier = idx >= 3;
      positions.set(node.id, {
        x: contentX + (isSecondTier ? 720 : 410),
        y: contentY + 18 + (idx % 3) * 148,
        width: w,
        height: h,
      });
    });
    return positions;
  }

  // Clean 2-row flow / timeline / cycle layout with balanced inter-node gaps
  placeBalancedRow(allNodes.slice(0, 3), contentY + 24);
  if (count > 3) {
    placeBalancedRow(allNodes.slice(3), contentY + 204);
  }

  return positions;
}

function compileDemoTeachingPlan(
  plan: ExcalidrawTeachingPlan
): CompiledExcalidrawBundle {
  const elements: CompiledExcalidrawElement[] = [];
  const topics: CompiledTopicLayout[] = [];

  let cursorY: number = BOARD_GRID.startY;
  let prevSpineCenterY: number | null = null;

  for (const topic of plan.topics) {
    const tNum = topic.topicNumber;
    const tCode = String(tNum).padStart(2, "0");
    const col2X = BOARD_GRID.col2.x;
    const col2W = BOARD_GRID.col2.width;
    const pad = BOARD_GRID.col2.innerPadding;

    const contentX = col2X + pad;
    const contentY = cursorY + BOARD_GRID.col2.headerHeight + 36;
    const contentW = col2W - pad * 2;

    const nodeBoundsMap = layoutDemoTopicNodes(topic, contentX, contentY, contentW);

    let maxNodeBottom = contentY + 280;
    for (const b of nodeBoundsMap.values()) {
      maxNodeBottom = Math.max(maxNodeBottom, b.y + b.height);
    }

    const takeawayY = maxNodeBottom + 44;
    const frameHeight =
      takeawayY + BOARD_GRID.col2.takeawayHeight + 36 - cursorY;
    const frameBounds: BoardBounds = {
      x: col2X,
      y: cursorY,
      width: col2W,
      height: frameHeight,
    };

    // 1. Col 1: Left Chapter Index Spine
    const spineData: ExcalidrawCustomData = {
      source: "ai_spine",
      topicNumber: tNum,
    };
    const spineIds: string[] = [];

    if (prevSpineCenterY !== null) {
      const railId = `t${tNum}_spine_rail`;
      const railY = prevSpineCenterY + 34;
      const railH = Math.max(40, cursorY + 12 - railY);
      const rail = makeBaseElement(
        railId,
        "line",
        BOARD_GRID.col1.railX,
        railY,
        2,
        railH,
        spineData,
        {
          strokeColor: EXCALIDRAW_PALETTE.ochre,
          strokeWidth: 2,
          strokeStyle: "dashed",
          roughness: 0,
          points: [
            [0, 0],
            [0, railH],
          ],
        }
      );
      elements.push(rail);
      spineIds.push(railId);
    }

    const [pillShape, pillText] = makeLabeledBox(
      `t${tNum}_spine_pill`,
      tCode,
      BOARD_GRID.col1.x + 24,
      cursorY + 12,
      88,
      54,
      spineData,
      {
        bg: EXCALIDRAW_PALETTE.butter,
        stroke: EXCALIDRAW_PALETTE.charcoal,
        fontSize: 22,
        fontFamily: EXCALIDRAW_FONT_FAMILY.NUNITO,
        strokeWidth: 2,
      }
    );
    const slideRangeLabel =
      topic.slideNumbers.length > 0
        ? `Slides ${topic.slideNumbers[0]}–${topic.slideNumbers[topic.slideNumbers.length - 1]}`
        : `Topic ${tCode}`;
    const spineSub = makeTextElement(
      `t${tNum}_spine_sub`,
      slideRangeLabel,
      BOARD_GRID.col1.x + 6,
      cursorY + 74,
      126,
      24,
      spineData,
      {
        fontSize: 13,
        fontFamily: EXCALIDRAW_FONT_FAMILY.VIRGIL,
        color: EXCALIDRAW_PALETTE.mutedInk,
      }
    );
    elements.push(pillShape, pillText, spineSub);
    spineIds.push(pillShape.id, pillText.id, spineSub.id);
    prevSpineCenterY = cursorY + 39;

    // 2. Col 2: Topic Section Container + Title Bar
    const frameData: ExcalidrawCustomData = {
      source: "ai_frame",
      topicNumber: tNum,
    };
    const frameRect = makeBaseElement(
      `t${tNum}_frame`,
      "rectangle",
      frameBounds.x,
      frameBounds.y,
      frameBounds.width,
      frameBounds.height,
      frameData,
      {
        backgroundColor: EXCALIDRAW_PALETTE.cream,
        strokeColor: EXCALIDRAW_PALETTE.softSand,
        strokeWidth: 2,
        roughness: 0,
        roundness: { type: 3 },
      }
    );
    const headerBar = makeBaseElement(
      `t${tNum}_header_bar`,
      "rectangle",
      frameBounds.x,
      frameBounds.y,
      frameBounds.width,
      BOARD_GRID.col2.headerHeight,
      frameData,
      {
        backgroundColor: "#F5EFE3",
        strokeColor: EXCALIDRAW_PALETTE.softSand,
        strokeWidth: 1,
        roughness: 0,
        roundness: { type: 3 },
      }
    );
    const headerTitle = makeTextElement(
      `t${tNum}_header_title`,
      `${tCode} · ${topic.title}`,
      frameBounds.x + 32,
      frameBounds.y + 18,
      frameBounds.width - 220,
      32,
      frameData,
      {
        fontSize: 23,
        fontFamily: EXCALIDRAW_FONT_FAMILY.NUNITO,
        color: EXCALIDRAW_PALETTE.charcoal,
        textAlign: "left",
        verticalAlign: "middle",
      }
    );
    const headerSlideBadge = makeTextElement(
      `t${tNum}_header_slides`,
      slideRangeLabel,
      frameBounds.x + frameBounds.width - 178,
      frameBounds.y + 22,
      148,
      24,
      frameData,
      {
        fontSize: 14,
        fontFamily: EXCALIDRAW_FONT_FAMILY.CASCADIA,
        color: EXCALIDRAW_PALETTE.mutedInk,
        textAlign: "right",
        verticalAlign: "middle",
      }
    );
    elements.push(frameRect, headerBar, headerTitle, headerSlideBadge);
    const frameIds = [
      frameRect.id,
      headerBar.id,
      headerTitle.id,
      headerSlideBadge.id,
    ];

    // 3. Progressive Steps
    const compiledSteps: CompiledStepSlice[] = [];
    for (const step of topic.steps) {
      const stepData: ExcalidrawCustomData = {
        source: "ai_plan",
        topicNumber: tNum,
        stepId: step.stepId,
      };
      const stepElementIds: string[] = [];
      const stepBoundsList: BoardBounds[] = [];

      for (const node of step.nodes) {
        const bounds = nodeBoundsMap.get(node.id);
        if (!bounds) continue;
        stepBoundsList.push(bounds);

        const nodeData: ExcalidrawCustomData = {
          ...stepData,
          nodeId: node.id,
        };
        const style = getColorStyle(node.color);

        if (node.kind === "free_label") {
          const textBody = node.sublabel
            ? `${node.label}\n${node.sublabel}`
            : node.label;
          const freeText = makeTextElement(
            `el_${node.id}`,
            textBody,
            bounds.x,
            bounds.y,
            bounds.width,
            bounds.height,
            nodeData,
            {
              fontSize: 18,
              fontFamily: EXCALIDRAW_FONT_FAMILY.VIRGIL,
              color:
                node.color === "coral"
                  ? EXCALIDRAW_PALETTE.coral
                  : EXCALIDRAW_PALETTE.charcoal,
              textAlign: "center",
              verticalAlign: "middle",
            }
          );
          elements.push(freeText);
          stepElementIds.push(freeText.id);
        } else if (node.kind === "formula_dark") {
          const formulaText = node.sublabel
            ? `${node.label}\n${node.sublabel}`
            : node.label;
          const [box, txt] = makeLabeledBox(
            `el_${node.id}`,
            formulaText,
            bounds.x,
            bounds.y,
            bounds.width,
            bounds.height,
            nodeData,
            {
              bg: EXCALIDRAW_PALETTE.chalkboard,
              stroke: EXCALIDRAW_PALETTE.ochre,
              textColor: EXCALIDRAW_PALETTE.chalkAccent,
              fontSize: 15,
              fontFamily: EXCALIDRAW_FONT_FAMILY.CASCADIA,
              strokeWidth: 2,
              roughness: 0,
            }
          );
          elements.push(box, txt);
          stepElementIds.push(box.id, txt.id);
        } else {
          const boxText = node.sublabel
            ? `${node.label}\n${node.sublabel}`
            : node.label;
          const [box, txt] = makeLabeledBox(
            `el_${node.id}`,
            boxText,
            bounds.x,
            bounds.y,
            bounds.width,
            bounds.height,
            nodeData,
            {
              type: node.kind === "decision" ? "diamond" : "rectangle",
              bg: style.bg,
              stroke: style.stroke,
              textColor: style.text,
              fontSize: node.kind === "hero" ? 19 : 16,
              fontFamily:
                node.kind === "hero"
                  ? EXCALIDRAW_FONT_FAMILY.NUNITO
                  : EXCALIDRAW_FONT_FAMILY.EXCALIFONT,
              strokeWidth: node.kind === "hero" ? 2.5 : 2,
            }
          );
          elements.push(box, txt);
          stepElementIds.push(box.id, txt.id);
        }
      }

      for (const edge of step.edges) {
        const fromBounds = nodeBoundsMap.get(edge.from);
        const toBounds = nodeBoundsMap.get(edge.to);
        if (!fromBounds || !toBounds) continue;
        const arrowEls = makeArrowBetween(
          `edge_${edge.id}`,
          fromBounds,
          toBounds,
          stepData,
          {
            label: edge.label,
            strokeColor:
              edge.style === "dashed"
                ? EXCALIDRAW_PALETTE.coral
                : EXCALIDRAW_PALETTE.charcoal,
            strokeStyle: edge.style,
          }
        );
        elements.push(...arrowEls);
        stepElementIds.push(...arrowEls.map((e) => e.id));
      }

      compiledSteps.push({
        stepId: step.stepId,
        spokenLine: step.spokenLine,
        almyMood: mapPlanStepMoodToStageMood(step.almyMood),
        elementIds: stepElementIds,
        focusBounds: computeUnionBounds(stepBoundsList),
      });
    }

    // 4. Bottom Key Takeaway Strip
    const takeawayData: ExcalidrawCustomData = {
      source: "ai_takeaway",
      topicNumber: tNum,
    };
    const [takeawayBox, takeawayTxt] = makeLabeledBox(
      `t${tNum}_takeaway`,
      `★ Key Takeaway: ${topic.keyTakeaway}`,
      frameBounds.x + 36,
      takeawayY,
      frameBounds.width - 72,
      BOARD_GRID.col2.takeawayHeight,
      takeawayData,
      {
        bg: EXCALIDRAW_PALETTE.butterSoft,
        stroke: EXCALIDRAW_PALETTE.ochre,
        textColor: EXCALIDRAW_PALETTE.charcoal,
        fontSize: 16,
        fontFamily: EXCALIDRAW_FONT_FAMILY.NUNITO,
        strokeWidth: 2,
        roughness: 0,
      }
    );
    elements.push(takeawayBox, takeawayTxt);

    topics.push({
      topicNumber: tNum,
      title: topic.title,
      slideNumbers: topic.slideNumbers,
      visualPattern: topic.visualPattern,
      keyTakeaway: topic.keyTakeaway,
      quickPopCheck: topic.quickPopCheck ?? null,
      writtenCheck: topic.writtenCheck ?? null,
      guidedCheckPrompt: topic.guidedCheckPrompt,
      teachBackPrompt: topic.teachBackPrompt,
      keyCriteria: topic.keyCriteria,
      frameBounds,
      spineElementIds: spineIds,
      frameElementIds: frameIds,
      takeawayElementIds: [takeawayBox.id, takeawayTxt.id],
      steps: compiledSteps,
    });

    cursorY = frameBounds.y + frameBounds.height + BOARD_GRID.col2.topicGapY;
  }

  return {
    elements,
    topics,
    totalBounds: {
      x: BOARD_GRID.col1.x,
      y: BOARD_GRID.startY,
      width: BOARD_GRID.col2.endX,
      height: Math.max(680, cursorY - BOARD_GRID.col2.topicGapY),
    },
  };
}

// ---------------------------------------------------------------------------
// Pre-Authored Rich Teaching Plans for the 3 Demo Lectures
// ---------------------------------------------------------------------------

const DEMO_PLANS: Record<string, ExcalidrawTeachingPlan> = {
  "demo-cs201-pointers": {
    schemaVersion: EXCALIDRAW_SCHEMA_VERSION,
    lectureId: "demo-cs201-pointers",
    title: "CS201 · Memory & Pointers",
    hasStudyContent: true,
    skippedSlideNumbers: [1, 2, 3, 45, 46],
    topics: [
      {
        topicNumber: 1,
        title: "Stack Memory & Street Addresses",
        slideNumbers: [6, 7, 8, 9],
        visualPattern: "flow",
        keyTakeaway:
          "Every variable lives inside a numbered RAM box; &x reads its street address, never its value.",
        guidedCheckPrompt:
          "Explain the difference between writing x and writing &x when int x = 42 lives at address 102.",
        teachBackPrompt:
          "Explain from scratch why RAM needs numeric addresses and the difference between x and &x.",
        keyCriteria: [
          "Shows a memory box holding value 42 with an address label (like 102)",
          "Explains &x returns the address rather than 42",
          "Connects variable name to its stack location",
        ],
        quickPopCheck: {
          question:
            "If int x = 42 lives in memory slot 102, what does &x give you?",
          options: ["The address 102", "The value 42"],
          correctIndex: 0,
          reactionRight:
            "Spot on! Think of & as 'where does x live?' — it always hands back the street address 102.",
          reactionWrong:
            "Close! x gives you 42, while &x asks for x's street address — which is 102.",
        },
        writtenCheck: {
          question:
            "In your own words, suppose int x = 42 is stored at memory slot 102. What is the difference between using x vs. &x in your program, and why does RAM need street addresses?",
          idealPoints: [
            "x reads the stored value inside the box (42)",
            "&x reads the fixed memory address of the box (102)",
            "Addresses let the CPU locate and share variables cleanly in RAM",
          ],
          hint: "Picture an apartment mailbox: what's inside the box vs. the number printed on the front door?",
        },
        steps: [
          {
            stepId: "cs201_t1_s1",
            spokenLine:
              "Let's start with the simplest picture of computer memory. Imagine RAM as a long, tidy row of numbered apartment mailboxes sitting side by side. When you write int x equals 42, the computer picks an open mailbox — say slot 102 — and drops the number 42 inside it. The name x is just a friendly nickname so you do not have to memorize 102.",
            almyMood: "explaining",
            nodes: [
              {
                id: "cs201_n1",
                label: "Slot 102",
                sublabel: "int x = 42",
                kind: "hero",
                color: "coral",
              },
              {
                id: "cs201_n2",
                label: "Street Address: 102",
                sublabel: "Fixed location in RAM",
                kind: "free_label",
                color: "cream",
              },
            ],
            edges: [
              {
                id: "cs201_e1",
                from: "cs201_n1",
                to: "cs201_n2",
                label: "&x reads",
                style: "solid",
              },
            ],
          },
          {
            stepId: "cs201_t1_s2",
            spokenLine:
              "Here is the exam-gold distinction that unlocks every pointer question you will ever see. Writing plain x opens the mailbox and hands you what is sitting inside, which is 42. Putting the ampersand in front — &x — asks a completely different question: where does x live? It never opens the box; it just reads the street address 0x102 printed on the door.",
            almyMood: "formula_gold",
            nodes: [
              {
                id: "cs201_n3",
                label: "x  →  42   |   &x  →  0x102",
                sublabel: "value inside  vs.  address outside",
                kind: "formula_dark",
                color: "dark",
              },
            ],
            edges: [
              {
                id: "cs201_e2",
                from: "cs201_n2",
                to: "cs201_n3",
                label: "remember!",
                style: "dashed",
              },
            ],
          },
        ],
      },
      {
        topicNumber: 2,
        title: "Pointers & Dereferencing (*p)",
        slideNumbers: [12, 13, 14, 15],
        visualPattern: "flow",
        keyTakeaway:
          "A pointer p stores another box's address; writing *p walks down that arrow to read or edit the target.",
        guidedCheckPrompt:
          "Explain how int* p = &x links two memory boxes and what changes when you execute *p = 99.",
        teachBackPrompt:
          "Teach 3almny how int* p = &x works in memory and what dereferencing *p actually does.",
        keyCriteria: [
          "Shows pointer p as its own box storing x's address",
          "Draws an arrow from p pointing to x's memory box",
          "Explains *p follows the arrow to read or modify x's value",
        ],
        quickPopCheck: {
          question: "If p points to x (42) and we run *p = 99, what happens to x?",
          options: ["x becomes 99 too!", "x stays 42, only p changes"],
          correctIndex: 0,
          reactionRight:
            "Boom! *p walks right through the arrow into x's mailbox and overwrites 42 with 99.",
          reactionWrong:
            "Not quite — *p follows the address stored in p straight to x's box, so x itself changes to 99!",
        },
        writtenCheck: {
          question:
            "Suppose int* p = &x; and then you write *p = 99;. Why does x change to 99 even though we never typed the letter x on that second line?",
          idealPoints: [
            "p stores the memory address of x (not a separate copy of 42)",
            "Dereferencing *p follows that address arrow directly to x's mailbox",
            "Assigning *p = 99 overwrites the value stored inside x's memory slot",
          ],
          hint: "Think about what is stored inside p's box vs. what the star operator * tells the CPU to do!",
        },
        steps: [
          {
            stepId: "cs201_t2_s1",
            spokenLine:
              "Now let's bring a real pointer onto the board. A pointer is nothing mysterious — it is just another mailbox in RAM, say at slot 105, whose job is to hold someone else's street address instead of a regular number. When we write int* p = &x, slot 105 stores 0x102, creating a direct arrow pointing straight to x's box.",
            almyMood: "explaining",
            nodes: [
              {
                id: "cs201_n4",
                label: "Pointer p (slot 105)",
                sublabel: "stores: 0x102",
                kind: "hero",
                color: "mint",
              },
              {
                id: "cs201_n5",
                label: "Target x (slot 102)",
                sublabel: "value: 42 → 99",
                kind: "step",
                color: "coral",
              },
            ],
            edges: [
              {
                id: "cs201_e3",
                from: "cs201_n4",
                to: "cs201_n5",
                label: "*p follows arrow",
                style: "solid",
              },
            ],
          },
          {
            stepId: "cs201_t2_s2",
            spokenLine:
              "Watch out for the star symbol because it plays two totally different roles in C. On line one, int* p simply declares that p is a pointer type capable of holding an integer's address. Later, on line two, writing *p = 99 dereferences p — it walks down the arrow to slot 102 and replaces 42 with 99 directly inside x.",
            almyMood: "formula_gold",
            nodes: [
              {
                id: "cs201_n6",
                label: "int* p = &x;   // store addr\n*p = 99;       // edit target",
                kind: "formula_dark",
                color: "dark",
              },
              {
                id: "cs201_n7",
                label: "Two jobs of '*'",
                sublabel: "Type tag vs. follow-arrow",
                kind: "free_label",
                color: "coral",
              },
            ],
            edges: [
              {
                id: "cs201_e4",
                from: "cs201_n5",
                to: "cs201_n6",
                label: "code",
                style: "dashed",
              },
            ],
          },
        ],
      },
      {
        topicNumber: 3,
        title: "Dangling Pointers & Heap Safety",
        slideNumbers: [22, 23, 24],
        visualPattern: "compare",
        keyTakeaway:
          "After free(p), always set p = NULL so your code can never follow an address to recycled heap memory.",
        guidedCheckPrompt:
          "Explain why calling free(p) without setting p = NULL creates a dangerous dangling pointer.",
        teachBackPrompt:
          "Explain what a dangling pointer is, why it causes mysterious bugs, and the one-line habit that prevents it.",
        keyCriteria: [
          "Explains free(p) releases heap memory while p still holds the old address",
          "Identifies using freed memory as a dangling pointer / crash risk",
          "Recommends setting p = NULL immediately after free",
        ],
        quickPopCheck: {
          question: "Right after calling free(p), what is the safest next line?",
          options: ["p = NULL;", "free(p) again just in case"],
          correctIndex: 0,
          reactionRight:
            "Yes! Setting p = NULL kills the stale address and stops double-free crashes.",
          reactionWrong:
            "Careful! Calling free(p) twice is a classic double-free crash — set p = NULL right away instead.",
        },
        writtenCheck: {
          question:
            "What is a dangling pointer, why doesn't free(p) erase it automatically, and how does writing p = NULL protect your program?",
          idealPoints: [
            "free(p) gives the heap block back to the OS, but p still holds the old address",
            "Dereferencing a dangling pointer reads garbage or crashes because memory may be reused",
            "Setting p = NULL makes it safe to check with if (p != NULL) before using it",
          ],
          hint: "Think of the 'key to a sold house' analogy — what happens if you forget to throw away the old key?",
        },
        steps: [
          {
            stepId: "cs201_t3_s1",
            spokenLine:
              "Here is one of the most famous bugs in systems programming: the dangling pointer. When you call free(p), you hand that heap memory back to the operating system so another part of your program can reuse it. The sneaky trap is that p itself still remembers the old street address, just like keeping a house key after selling the house — if you follow it later, you crash or corrupt someone else's data.",
            almyMood: "explaining",
            nodes: [
              {
                id: "cs201_n8",
                label: "Dangling Trap",
                sublabel: "free(p) leaves stale addr",
                kind: "step",
                color: "rose",
                group: "left",
              },
              {
                id: "cs201_n9",
                label: "Crash / Garbage Read",
                sublabel: "Old box reused by OS",
                kind: "free_label",
                color: "coral",
                group: "left",
              },
            ],
            edges: [
              {
                id: "cs201_e5",
                from: "cs201_n8",
                to: "cs201_n9",
                label: "*p boom!",
                style: "dashed",
              },
            ],
          },
          {
            stepId: "cs201_t3_s2",
            spokenLine:
              "Thankfully, the professional fix takes just one tiny habit every single time you release memory. Immediately after calling free(p), write p = NULL to wipe out that stale address. Now your code can always run a clean safety check — if p is not NULL, use it — preventing both use-after-free bugs and accidental double-free crashes.",
            almyMood: "formula_gold",
            nodes: [
              {
                id: "cs201_n10",
                label: "Safe Null-Guard",
                sublabel: "free(p); p = NULL;",
                kind: "hero",
                color: "mint",
                group: "right",
              },
              {
                id: "cs201_n11",
                label: "if (p != NULL) use(*p);",
                kind: "formula_dark",
                color: "dark",
                group: "right",
              },
            ],
            edges: [
              {
                id: "cs201_e6",
                from: "cs201_n10",
                to: "cs201_n11",
                label: "safe check",
                style: "solid",
              },
            ],
          },
        ],
      },
    ],
  },

  "demo-cs304-tcp": {
    schemaVersion: EXCALIDRAW_SCHEMA_VERSION,
    lectureId: "demo-cs304-tcp",
    title: "CS304 · TCP Handshake & Load Balancers",
    hasStudyContent: true,
    skippedSlideNumbers: [1, 2, 60, 61, 62],
    topics: [
      {
        topicNumber: 1,
        title: "TCP Three-Way Handshake",
        slideNumbers: [8, 9, 10, 11],
        visualPattern: "flow",
        keyTakeaway:
          "SYN, SYN-ACK, and ACK synchronize both sides' starting sequence numbers before any real payload leaves.",
        guidedCheckPrompt:
          "Explain what SYN, SYN-ACK, and ACK each accomplish and why TCP cannot stop at just two messages.",
        teachBackPrompt:
          "Explain why TCP needs 3 packets instead of 2 to open a reliable connection.",
        keyCriteria: [
          "Lists SYN, SYN-ACK, and ACK in exact order",
          "Mentions sequence number (ISN) synchronization",
          "Explains why the third ACK confirms the server's sequence number too",
        ],
        quickPopCheck: {
          question:
            "Why isn't a 2-way handshake (SYN → SYN-ACK) enough for TCP?",
          options: [
            "Server wouldn't know Client received its sequence number",
            "Client doesn't have an IP address yet",
          ],
          correctIndex: 0,
          reactionRight:
            "Nailed it! That 3rd ACK proves to the server that the client heard its SYN-ACK and both directions work.",
          reactionWrong:
            "Remember both sides need confirmation — without the 3rd ACK, the server never knows if its SYN-ACK arrived.",
        },
        writtenCheck: {
          question:
            "Walk through the 3 packets of the TCP handshake and explain why the 3rd packet (ACK) is essential for reliability.",
          idealPoints: [
            "Client sends SYN with its initial sequence number",
            "Server replies SYN-ACK confirming client's sequence + sending its own sequence number",
            "Client sends final ACK so the server knows its own sequence number arrived safely",
          ],
          hint: "Ask yourself: after the server sends SYN-ACK, how does the server know the client actually heard it?",
        },
        steps: [
          {
            stepId: "cs304_t1_s1",
            spokenLine:
              "Before a single byte of a webpage or API call travels over TCP, both computers need to agree on how they will number every byte so nothing gets lost or scrambled. First, the client knocks on the server's door with a SYN packet carrying its random starting sequence number — let's say 100. Think of it like calling a friend and saying, 'Hey, can you hear me? I'm starting my count at 100.'",
            almyMood: "explaining",
            nodes: [
              {
                id: "cs304_n1",
                label: "Client",
                sublabel: "Starts at seq = 100",
                kind: "hero",
                color: "coral",
              },
              {
                id: "cs304_n2",
                label: "Server",
                sublabel: "Replies seq = 500, ack = 101",
                kind: "hero",
                color: "mint",
              },
            ],
            edges: [
              {
                id: "cs304_e1",
                from: "cs304_n1",
                to: "cs304_n2",
                label: "1. SYN (100)",
                style: "solid",
              },
            ],
          },
          {
            stepId: "cs304_t1_s2",
            spokenLine:
              "Next, the server sends back a combined SYN-ACK: it acknowledges the client's 100 by asking for byte 101 next, and shares its own starting number, 500. Finally, the client replies with ACK 501 so the server knows its message arrived too. Only after all three steps finish do both sides know the channel works reliably in both directions.",
            almyMood: "formula_gold",
            nodes: [
              {
                id: "cs304_n3",
                label: "SYN(x) → SYN-ACK(y, x+1) → ACK(y+1)",
                sublabel: "ESTABLISHED in 1.5 RTT",
                kind: "formula_dark",
                color: "dark",
              },
              {
                id: "cs304_n4",
                label: "Both directions verified!",
                kind: "free_label",
                color: "coral",
              },
            ],
            edges: [
              {
                id: "cs304_e2",
                from: "cs304_n2",
                to: "cs304_n3",
                label: "2. SYN-ACK + 3. ACK",
                style: "dashed",
              },
            ],
          },
        ],
      },
      {
        topicNumber: 2,
        title: "L4 vs. L7 Load Balancing",
        slideNumbers: [24, 25, 26],
        visualPattern: "compare",
        keyTakeaway:
          "L4 routes fast using IP/Port headers only; L7 inspects HTTP paths & cookies for smarter routing.",
        guidedCheckPrompt:
          "Contrast what a Layer 4 vs. Layer 7 load balancer inspects and give one real scenario where you must pick Layer 7.",
        teachBackPrompt:
          "Compare L4 and L7 load balancers: what layer info each reads, and when you'd pick one over the other.",
        keyCriteria: [
          "Identifies L4 uses IP and TCP/UDP port only (fast, lower overhead)",
          "Identifies L7 inspects HTTP URL path, headers, or cookies",
          "Mentions health checks or backend server distribution",
        ],
        quickPopCheck: {
          question:
            "You want `/api/video` to hit GPU servers and `/api/auth` to hit Auth servers. Which layer do you need?",
          options: ["Layer 7 (HTTP-aware)", "Layer 4 (IP + Port only)"],
          correctIndex: 0,
          reactionRight:
            "Spot on! Reading URL paths like `/api/video` requires Layer 7 inspection.",
          reactionWrong:
            "Layer 4 never peeks inside the HTTP URL path — you need Layer 7 to route by `/api/video` vs `/api/auth`.",
        },
        writtenCheck: {
          question:
            "Explain the trade-off between a Layer 4 load balancer and a Layer 7 load balancer. When is Layer 4 better, and when do you need Layer 7?",
          idealPoints: [
            "L4 only inspects IP and port — super fast with low CPU overhead and no TLS decryption required",
            "L7 reads HTTP URLs, cookies, and headers for smart content-based routing",
            "Use L4 for raw throughput/TCP traffic, and L7 for microservice path routing or sticky sessions",
          ],
          hint: "Compare reading only the address on the outside of an envelope vs. opening the letter inside!",
        },
        steps: [
          {
            stepId: "cs304_t2_s1",
            spokenLine:
              "When millions of users hit your site at once, a load balancer stands at the front door spreading requests across healthy backend servers. A Layer 4 load balancer works like a blazing-fast postal sorter: it glances only at the outside of the envelope — the IP address and TCP port — and forwards the packets straight through without ever decrypting or reading the HTTP content inside.",
            almyMood: "explaining",
            nodes: [
              {
                id: "cs304_n5",
                label: "L4 Load Balancer",
                sublabel: "IP + Port only",
                kind: "hero",
                color: "butter",
                group: "left",
              },
              {
                id: "cs304_n6",
                label: "Ultra-low latency",
                sublabel: "No TLS decrypt needed",
                kind: "free_label",
                color: "cream",
                group: "left",
              },
            ],
            edges: [
              {
                id: "cs304_e3",
                from: "cs304_n5",
                to: "cs304_n6",
                label: "speed",
                style: "solid",
              },
            ],
          },
          {
            stepId: "cs304_t2_s2",
            spokenLine:
              "A Layer 7 load balancer, on the other hand, actually opens the letter and reads the HTTP request. Because it can see the URL path, headers, and cookies, it can send requests for /video to your GPU cluster while sending /login to your authentication servers. You pay a small bit of extra CPU work, and in return you get smart, application-aware routing.",
            almyMood: "explaining",
            nodes: [
              {
                id: "cs304_n7",
                label: "L7 Load Balancer",
                sublabel: "URL path, cookies, headers",
                kind: "hero",
                color: "lavender",
                group: "right",
              },
              {
                id: "cs304_n8",
                label: "Smart App Routing",
                sublabel: "/video → GPU pool",
                kind: "step",
                color: "mint",
                group: "right",
              },
            ],
            edges: [
              {
                id: "cs304_e4",
                from: "cs304_n7",
                to: "cs304_n8",
                label: "content-aware",
                style: "solid",
              },
            ],
          },
        ],
      },
    ],
  },

  "demo-math210-gradient": {
    schemaVersion: EXCALIDRAW_SCHEMA_VERSION,
    lectureId: "demo-math210-gradient",
    title: "MATH210 · Gradient Descent & Loss Landscapes",
    hasStudyContent: true,
    skippedSlideNumbers: [1, 2, 38],
    topics: [
      {
        topicNumber: 1,
        title: "Loss Surfaces & The Gradient Update",
        slideNumbers: [5, 6, 7, 8],
        visualPattern: "formula_breakdown",
        keyTakeaway:
          "The gradient ∇L points steepest uphill, so we subtract η·∇L to roll smoothly downhill toward minimum loss.",
        guidedCheckPrompt:
          "Explain each piece of θₜ₊₁ = θₜ − η·∇L(θₜ) and why the minus sign is critical.",
        teachBackPrompt:
          "Explain intuitively what the gradient vector tells you and why we multiply it by a negative learning rate.",
        keyCriteria: [
          "States gradient ∇L points uphill (direction of steepest increase)",
          "Uses minus sign to move downhill and reduce loss",
          "Explains learning rate η scales the step size",
        ],
        quickPopCheck: {
          question:
            "Why is there a MINUS sign in θ_new = θ − η·∇L(θ)?",
          options: [
            "Because ∇L points uphill and we want to go downhill",
            "Because weights must always be negative numbers",
          ],
          correctIndex: 0,
          reactionRight:
            "Exactly! Flipping the uphill gradient arrow points us straight down into the loss valley.",
          reactionWrong:
            "Weights can be positive or negative — the minus sign simply flips the uphill gradient so we walk downhill!",
        },
        writtenCheck: {
          question:
            "Imagine you are blindfolded on a foggy mountain trying to reach the lowest valley. How does each part of θₜ₊₁ = θₜ − η·∇L(θₜ) guide your next footstep?",
          idealPoints: [
            "∇L(θₜ) measures the steepest uphill slope under your feet",
            "The minus sign flips that direction so you step downhill toward lower loss",
            "η (learning rate) controls how big a stride you take each step",
          ],
          hint: "Break it into three pieces: direction of slope, minus sign, and stride length!",
        },
        steps: [
          {
            stepId: "m210_t1_s1",
            spokenLine:
              "Here is the single most famous equation in all of machine learning: the gradient descent update rule. Picture standing blindfolded on a foggy mountainside where altitude equals your model's error, and your goal is to walk down to the very bottom of the valley. Every training iteration updates your parameters theta by stepping in the exact opposite direction of the slope.",
            almyMood: "formula_gold",
            nodes: [
              {
                id: "m210_n1",
                label: "θₜ₊₁ = θₜ − η · ∇L(θₜ)",
                sublabel: "Move opposite the uphill slope",
                kind: "formula_dark",
                color: "dark",
              },
            ],
            edges: [],
          },
          {
            stepId: "m210_t1_s2",
            spokenLine:
              "Let's unpack each piece so it feels completely intuitive. First, the gradient ∇L(θₜ) is a compass that always points straight uphill — the direction where error grows fastest. Next, the minus sign flips that compass 180 degrees so we head downhill instead. Finally, the learning rate η scales our stride length so we neither freeze in place nor leap past the valley floor.",
            almyMood: "explaining",
            nodes: [
              {
                id: "m210_n2",
                label: "∇L(θₜ)",
                sublabel: "Steepest uphill slope",
                kind: "step",
                color: "coral",
              },
              {
                id: "m210_n3",
                label: "Minus Sign (−)",
                sublabel: "Flips uphill → downhill",
                kind: "free_label",
                color: "cream",
              },
              {
                id: "m210_n4",
                label: "η (Learning Rate)",
                sublabel: "Step size multiplier",
                kind: "step",
                color: "mint",
              },
            ],
            edges: [
              {
                id: "m210_e1",
                from: "m210_n1",
                to: "m210_n2",
                label: "direction",
                style: "solid",
              },
              {
                id: "m210_e2",
                from: "m210_n1",
                to: "m210_n4",
                label: "stride",
                style: "solid",
              },
            ],
          },
        ],
      },
      {
        topicNumber: 2,
        title: "Learning Rate Trade-Offs (Too Small vs. Too Big)",
        slideNumbers: [14, 15, 16],
        visualPattern: "compare",
        keyTakeaway:
          "Tiny η crawls forever; huge η bounces across the valley walls and diverges — tune η to land smoothly.",
        guidedCheckPrompt:
          "Explain what happens to training loss if η is way too small compared to when η is way too large.",
        teachBackPrompt:
          "Describe what happens to training loss when the learning rate is way too small versus way too large.",
        keyCriteria: [
          "Explains tiny learning rate converges very slowly / gets stuck",
          "Explains huge learning rate overshoots and oscillates or diverges",
          "Shows a well-chosen learning rate steadily decreases loss to the minimum",
        ],
        quickPopCheck: {
          question:
            "Your training loss starts exploding upward every epoch. What's the #1 thing to try first?",
          options: ["Lower the learning rate η", "Make η 10× larger"],
          correctIndex: 0,
          reactionRight:
            "Bingo! Exploding loss almost always means your stride overshot the valley — shrink η!",
          reactionWrong:
            "Making η larger will bounce even harder out of the bowl — lowering η brings those steps back under control.",
        },
        writtenCheck: {
          question:
            "Your neural network's loss curve is either barely moving after 50 epochs OR suddenly skyrocketing to NaN. Diagnose what η is doing in both cases!",
          idealPoints: [
            "Barely moving loss usually means η is too small, taking microscopic steps",
            "Skyrocketing or NaN loss means η is too large, overshooting the valley walls and diverging",
            "Tuning η (or using a scheduler) balances speed with stability",
          ],
          hint: "Picture walking down a U-shaped bowl with tiny baby steps versus giant kangaroo leaps!",
        },
        steps: [
          {
            stepId: "m210_t2_s1",
            spokenLine:
              "Choosing the learning rate η is a classic Goldilocks problem. On the left, if you pick a tiny η like 0.00001, every update nudges your weights by a microscopic fraction of a millimeter. Your loss will technically go down safely, yet training will crawl so slowly that you could burn hours of GPU time and still stop nowhere near the minimum.",
            almyMood: "explaining",
            nodes: [
              {
                id: "m210_n5",
                label: "η Too Small",
                sublabel: "Baby steps → painfully slow",
                kind: "step",
                color: "butter",
                group: "left",
              },
              {
                id: "m210_n6",
                label: "Loss barely drops",
                kind: "free_label",
                color: "cream",
                group: "left",
              },
            ],
            edges: [
              {
                id: "m210_e3",
                from: "m210_n5",
                to: "m210_n6",
                label: "crawls",
                style: "solid",
              },
            ],
          },
          {
            stepId: "m210_t2_s2",
            spokenLine:
              "On the right, cranking η way too high causes the exact opposite disaster. Your stride is so huge that you jump right past the bottom of the valley and land even higher up on the opposite wall. Every step bounces wider and higher in a wild zigzag until the numbers overflow into NaN and training completely diverges!",
            almyMood: "explaining",
            nodes: [
              {
                id: "m210_n7",
                label: "η Too Large",
                sublabel: "Overshoots valley walls!",
                kind: "step",
                color: "rose",
                group: "right",
              },
              {
                id: "m210_n8",
                label: "Zigzag Divergence (NaN)",
                kind: "free_label",
                color: "coral",
                group: "right",
              },
            ],
            edges: [
              {
                id: "m210_e4",
                from: "m210_n7",
                to: "m210_n8",
                label: "explodes!",
                style: "dashed",
              },
            ],
          },
        ],
      },
    ],
  },
};

const COMPILED_DEMO_CACHE = new Map<string, CompiledExcalidrawBundle>();

function getCompiledDemoBundle(lectureId: string): CompiledExcalidrawBundle | null {
  const plan = DEMO_PLANS[lectureId];
  if (!plan) return null;
  const cached = COMPILED_DEMO_CACHE.get(lectureId);
  if (cached) return cached;
  const compiled = compileExcalidrawPlan(plan);
  COMPILED_DEMO_CACHE.set(lectureId, compiled);
  return compiled;
}

export function isDemoExcalidrawLecture(lectureId: string): boolean {
  return Boolean(DEMO_PLANS[lectureId]);
}

export function getDemoExcalidrawResponse(
  lectureId: string
): GetExcalidrawReadyResponse | null {
  const plan = DEMO_PLANS[lectureId];
  const compiled = getCompiledDemoBundle(lectureId);
  if (!plan || !compiled) return null;

  return {
    status: "ready",
    cached: true,
    plan,
    compiled,
    sessions: createEmptyExcalidrawSessionsMap(),
    meta: {
      cached: true,
      schemaVersion: EXCALIDRAW_SCHEMA_VERSION,
      promptVersion: EXCALIDRAW_PLAN_PROMPT_VERSION,
      modelUsed: "3almny-demo-board",
      providerUsed: "demo",
      sourceSlideCount: plan.topics.reduce(
        (sum, t) => sum + t.slideNumbers.length,
        0
      ),
      skippedSlideNumbers: plan.skippedSlideNumbers,
      topicCount: plan.topics.length,
      updatedAt: "2026-11-25T20:00:00.000Z",
    },
  };
}

/**
 * Local $0 Pause & Ask handler for Demo Mode.
 * Places a tidy lavender Q&A card strictly inside Column 3 (x = 1480..1920)
 * with a dashed lavender connector arrow back to Col 2.
 */
export function answerDemoExcalidrawQa(
  lectureId: string,
  req: ExcalidrawQaRequest
): ExcalidrawQaResponse {
  const plan = DEMO_PLANS[lectureId];
  const compiled = getCompiledDemoBundle(lectureId);
  const topicLayout =
    compiled?.topics.find((t) => t.topicNumber === req.topicNumber) ??
    compiled?.topics[0];
  const topicSpec =
    plan?.topics.find((t) => t.topicNumber === req.topicNumber) ??
    plan?.topics[0];

  const qaId = `qa_${req.topicNumber}_${Date.now()}`;
  const cleanQuestion = req.question.trim();

  const spokenAnswer = topicSpec
    ? `Great question about ${topicSpec.title}! Here's the simple intuition: ${topicSpec.keyTakeaway} Keep that link in mind whenever you trace this step on an exam.`
    : "Great question! Break the idea into inputs, the core rule in the middle, and the result — that makes exam tracing effortless.";

  const ccLine = topicSpec
    ? `Q&A: ${topicSpec.keyTakeaway}`
    : "Break the step into input → rule → output to verify it cleanly.";

  const startY = Math.max(
    topicLayout?.frameBounds.y ?? BOARD_GRID.startY,
    req.existingQaBottomY && req.existingQaBottomY > 0
      ? req.existingQaBottomY + BOARD_GRID.col3.qaGapY
      : topicLayout?.frameBounds.y ?? BOARD_GRID.startY
  );

  const cardWidth = BOARD_GRID.col3.width;
  const wrappedQ = wrapLines(`Q: ${cleanQuestion}`, 44);
  const wrappedA = wrapLines(spokenAnswer, 46);
  const lineCount =
    wrappedQ.split("\n").length + wrappedA.split("\n").length + 2;
  const cardHeight = Math.max(190, Math.min(340, 88 + lineCount * 22));

  const marginBounds: BoardBounds = {
    x: BOARD_GRID.col3.x,
    y: startY,
    width: cardWidth,
    height: cardHeight,
  };

  const qaData: ExcalidrawCustomData = {
    source: "ai_qa",
    topicNumber: req.topicNumber,
    qaId,
  };

  const tCode = String(req.topicNumber).padStart(2, "0");
  const cardRect = makeBaseElement(
    `${qaId}_card`,
    "rectangle",
    marginBounds.x,
    marginBounds.y,
    marginBounds.width,
    marginBounds.height,
    qaData,
    {
      backgroundColor: EXCALIDRAW_PALETTE.lavenderSoft,
      strokeColor: EXCALIDRAW_PALETTE.lavenderStroke,
      strokeWidth: 2,
      roughness: 1,
      roundness: { type: 3 },
    }
  );

  const badge = makeTextElement(
    `${qaId}_badge`,
    `Q&A · Topic ${tCode}`,
    marginBounds.x + 18,
    marginBounds.y + 14,
    marginBounds.width - 36,
    24,
    qaData,
    {
      fontSize: 14,
      fontFamily: EXCALIDRAW_FONT_FAMILY.CASCADIA,
      color: EXCALIDRAW_PALETTE.lavenderStroke,
      textAlign: "left",
      verticalAlign: "top",
    }
  );

  const body = makeTextElement(
    `${qaId}_body`,
    `${wrappedQ}\n\n${wrappedA}`,
    marginBounds.x + 18,
    marginBounds.y + 44,
    marginBounds.width - 36,
    marginBounds.height - 58,
    qaData,
    {
      fontSize: 15,
      fontFamily: EXCALIDRAW_FONT_FAMILY.VIRGIL,
      color: EXCALIDRAW_PALETTE.charcoal,
      textAlign: "left",
      verticalAlign: "top",
    }
  );

  // Dashed lavender connector arrow from Col 2 right edge to Col 3 left edge
  const anchorY = Math.min(
    (topicLayout?.frameBounds.y ?? startY) + 120,
    marginBounds.y + 56
  );
  const arrowStartX = BOARD_GRID.col2.endX + 6;
  const arrowEndX = BOARD_GRID.col3.x - 6;
  const arrow = makeBaseElement(
    `${qaId}_arrow`,
    "arrow",
    arrowStartX,
    anchorY,
    arrowEndX - arrowStartX,
    Math.abs(marginBounds.y + 48 - anchorY) || 2,
    qaData,
    {
      strokeColor: EXCALIDRAW_PALETTE.lavenderStroke,
      strokeWidth: 2,
      strokeStyle: "dashed",
      roughness: 1,
      points: [
        [0, 0],
        [arrowEndX - arrowStartX, marginBounds.y + 48 - anchorY],
      ],
      endArrowhead: "arrow",
    }
  );

  const qaElements = [cardRect, badge, body, arrow];

  const qaEntry: ExcalidrawQaEntry = {
    qaId,
    topicNumber: req.topicNumber,
    question: cleanQuestion,
    spokenAnswer,
    ccLine,
    elements: qaElements,
    marginBounds,
    createdAt: new Date().toISOString(),
  };

  return {
    qaEntry,
    spokenAnswer,
    ccLine,
    elements: qaElements,
    marginBounds,
    meta: {
      modelUsed: "3almny-demo-qa",
      providerUsed: "demo",
      latencyMs: 320,
    },
  };
}

/**
 * Local deterministic Vision + Transcript grader for Demo Mode (0 network / $0).
 */
export function gradeDemoExcalidrawSubmission(
  lectureId: string,
  req: ExcalidrawGradeRequest
): ExcalidrawGradeResponse {
  const plan = DEMO_PLANS[lectureId];
  const resolvedScope =
    req.scope ??
    (req.topicNumbers && req.topicNumbers.length > 1
      ? "selected_topics"
      : "single_topic");

  let targetTopics = plan?.topics ?? [];
  if (resolvedScope === "whole_lecture") {
    targetTopics = plan?.topics ?? [];
  } else if (req.topicNumbers && req.topicNumbers.length > 0) {
    const wanted = new Set(req.topicNumbers);
    targetTopics = (plan?.topics ?? []).filter((t) => wanted.has(t.topicNumber));
  } else {
    const single = plan?.topics.find((t) => t.topicNumber === req.topicNumber);
    targetTopics = single ? [single] : plan?.topics.slice(0, 1) ?? [];
  }

  const primaryTopic = targetTopics[0];
  const combinedText = [
    req.transcript ?? "",
    ...(req.elementSummary ?? []).map((e) => e.text ?? ""),
  ]
    .join(" ")
    .toLowerCase();

  const elementCount = req.elementSummary?.length ?? 0;
  const wordCount = combinedText.trim().split(/\s+/).filter(Boolean).length;

  const criteria =
    req.mode === "GUIDED_CHECK" && primaryTopic?.writtenCheck?.idealPoints?.length
      ? primaryTopic.writtenCheck.idealPoints
      : targetTopics.flatMap((t) =>
          targetTopics.length > 1
            ? t.keyCriteria.slice(0, 2).map((c) => `${t.title}: ${c}`)
            : t.keyCriteria
        );

  const effectiveCriteria =
    criteria.length > 0
      ? criteria
      : ["Shows the core concept clearly", "Connects cause and effect"];

  // Score based on keyword overlap with criteria + explanation depth + sketch bonus
  const matchedStrengths: string[] = [];
  const missingLinks: string[] = [];

  for (const criterion of effectiveCriteria) {
    const tokens = criterion
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((t) => t.length >= 4);
    const hits = tokens.filter((t) => combinedText.includes(t)).length;
    if (hits >= 1 || (elementCount >= 3 && wordCount >= 14)) {
      matchedStrengths.push(criterion);
    } else {
      missingLinks.push(criterion);
    }
  }

  const ratio =
    effectiveCriteria.length > 0
      ? matchedStrengths.length / effectiveCriteria.length
      : 0.75;
  const sketchBonus = Math.min(18, elementCount * 5);
  const lengthBonus = Math.min(24, Math.floor(wordCount * 1.15));
  const rawScore = Math.round(34 + ratio * 44 + sketchBonus + lengthBonus);
  const score = Math.max(42, Math.min(97, rawScore));

  const passed = score >= EXCALIDRAW_LIMITS.GUIDED_CHECK_PASS_SCORE;
  const examReady =
    req.mode === "TEACH_BACK"
      ? score >= EXCALIDRAW_LIMITS.TEACH_BACK_EXAM_READY_SCORE
      : passed;

  const scopeLabel =
    resolvedScope === "whole_lecture"
      ? "the whole lecture"
      : targetTopics.length > 1
        ? `your ${targetTopics.length} selected parts`
        : primaryTopic?.title ?? "this topic";

  const strengths =
    matchedStrengths.length > 0
      ? matchedStrengths.slice(0, 4)
      : ["Great start putting your understanding into your own words!"];

  const gentleHint =
    missingLinks.length > 0
      ? `Try weaving in one clear sentence about: ${missingLinks[0]}.`
      : "Super clean intuition! You connected the core pieces like a pro.";

  const spokenFeedback = passed
    ? `Awesome work on ${scopeLabel}! You scored ${score} out of 100 — your explanation hit the core intuition cleanly.`
    : `Nice effort on ${scopeLabel}! You're at ${score} out of 100. Add one more clear detail about ${missingLinks[0] ?? "the key connection"} and give it another shot!`;

  const grade = {
    mode: req.mode,
    topicNumber: primaryTopic?.topicNumber ?? req.topicNumber,
    topicNumbers: targetTopics.map((t) => t.topicNumber),
    scope: resolvedScope,
    score,
    passed,
    examReady,
    strengths,
    missingLinks: missingLinks.slice(0, 4),
    gentleHint,
    spokenFeedback,
    almyMood: (passed ? "cheering" : "hint") as "cheering" | "hint",
    gradedAt: new Date().toISOString(),
  };

  const sessions = createEmptyExcalidrawSessionsMap();
  const session = {
    ...sessions[req.mode],
    examReadinessScore: score,
    lastGrade: grade,
    updatedAt: grade.gradedAt,
  };

  return {
    grade,
    session,
    meta: {
      modelUsed: "3almny-demo-grader",
      providerUsed: "demo",
      latencyMs: 420,
    },
  };
}
