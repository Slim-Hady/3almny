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
      guidedChecks: topic.guidedChecks ?? null,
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
          "Explain the difference between writing x and writing &x when int x = 42 lives at address 0x100.",
        teachBackPrompt:
          "Explain from scratch why RAM needs numeric addresses and the difference between x and &x.",
        keyCriteria: [
          "Shows a memory box holding value 42 with an address label (like 0x100)",
          "Explains &x returns the address rather than 42",
          "Connects variable name to its stack location",
        ],
        quickPopCheck: {
          question:
            "If int x = 42 lives in memory slot 0x100, what does &x give you?",
          options: ["The address 0x100", "The value 42"],
          correctIndex: 0,
          reactionRight:
            "Spot on! Think of & as 'where does x live?' — it always hands back the street address 0x100.",
          reactionWrong:
            "Close! x gives you 42, while &x asks for x's street address — which is 0x100.",
        },
        writtenCheck: {
          question:
            "In your own words, suppose int x = 42 is stored at memory slot 0x100. What is the difference between using x vs. &x in your program, and why does RAM need street addresses?",
          idealPoints: [
            "x reads the stored value inside the box (42)",
            "&x reads the fixed memory address of the box (0x100)",
            "Addresses let the CPU locate and share variables cleanly in RAM",
          ],
          hint: "Picture an apartment mailbox: what's inside the box vs. the number printed on the front door?",
        },
        steps: [
          {
            stepId: "cs201_t1_s1",
            sceneType: "memory_trace",
            spokenLine:
              "Let's visualize computer RAM as a neat strip of numbered apartment mailboxes sitting side by side. When your C program runs int x equals 42, the compiler picks slot 0x100, drops 42 inside, and places your neighbor y equals 7 at 0x104. Now watch slot 0x108: pointer p does not copy 42 — it stores the exact street address 0x100 with an arrow aiming straight back to x. Keep that mental picture: every variable has a door number outside and stored data inside, and the CPU always finds variables by their street address.",
            almyMood: "explaining",
            nodes: [],
            edges: [],
            beats: [
              {
                beatId: "cs201_t1_s1_b1",
                say: "Let's visualize computer RAM as a neat strip of numbered apartment mailboxes sitting side by side. When your C program runs int x equals 42, the compiler picks slot 0x100, drops 42 inside, and places your neighbor y equals 7 at 0x104.",
                mood: "explaining",
                draw: {
                  kind: "memory_strip",
                  id: "ram_strip",
                  title: "Stack RAM Mailboxes (4-byte int slots)",
                  memoryCells: [
                    { address: "0x100", value: "42", tag: "int x", highlight: true },
                    { address: "0x104", value: "7", tag: "int y" },
                    { address: "0x108", value: "0x100", tag: "int* p", highlight: true },
                    { address: "0x10C", value: "0", tag: "free" },
                  ],
                },
              },
              {
                beatId: "cs201_t1_s1_b2",
                say: "Now watch slot 0x108: pointer p does not copy 42 — it stores the exact street address 0x100 with an arrow aiming straight back to x.",
                mood: "formula_gold",
                draw: {
                  kind: "memory_pointer",
                  id: "ram_ptr",
                  fromIndex: 2,
                  toIndex: 0,
                  label: "p holds &x (0x100) -> points to x",
                },
              },
              {
                beatId: "cs201_t1_s1_b3",
                say: "Keep that mental picture: every variable has a door number outside and stored data inside, and the CPU always finds variables by their street address.",
                mood: "explaining",
                draw: {
                  kind: "mentor_callout",
                  id: "ram_intuition",
                  badge: "INTUITION",
                  text: "x = letter INSIDE mailbox 0x100 (42)  |  &x = number painted ON the door (0x100).",
                  color: "butter",
                },
              },
            ],
          },
          {
            stepId: "cs201_t1_s2",
            sceneType: "equation_anatomy",
            spokenLine:
              "Here is the single syntax blueprint that unlocks every C pointer exam question: x, &x, and *p side by side. Writing plain x opens slot 0x100 and hands back the stored integer 42. Putting the ampersand in front — &x — never opens the box; it reads the street address 0x100 off the door. Finally, writing *p takes the address stored inside p and walks down the arrow to read or edit x directly. Star this rule in your mind because mixing up & and * is the number one bug on systems midterms.",
            almyMood: "formula_gold",
            nodes: [],
            edges: [],
            beats: [
              {
                beatId: "cs201_t1_s2_b1",
                say: "Here is the single syntax blueprint that unlocks every C pointer exam question: x, &x, and *p side by side.",
                mood: "formula_gold",
                draw: {
                  kind: "formula_block",
                  id: "ptr_eq",
                  title: "Pointer Syntax Blueprint",
                  formula: "x -> 42    |    &x -> 0x100    |    *p -> 42",
                },
              },
              {
                beatId: "cs201_t1_s2_b2",
                say: "Writing plain x opens slot 0x100 and hands back the stored integer 42.",
                mood: "explaining",
                draw: {
                  kind: "formula_callout",
                  id: "ptr_c1",
                  symbol: "x  (Value)",
                  meaning: "Reads the actual integer stored inside slot 0x100.",
                  example: "printf(\"%d\", x) -> 42",
                  color: "coral",
                },
              },
              {
                beatId: "cs201_t1_s2_b3",
                say: "Putting the ampersand in front — &x — never opens the box; it reads the street address 0x100 off the door.",
                mood: "explaining",
                draw: {
                  kind: "formula_callout",
                  id: "ptr_c2",
                  symbol: "&x  (Address-Of)",
                  meaning: "Asks 'where does x live?' without touching 42.",
                  example: "int* p = &x  stores 0x100",
                  color: "butter",
                },
              },
              {
                beatId: "cs201_t1_s2_b4",
                say: "Finally, writing *p takes the address stored inside p and walks down the arrow to read or edit x directly.",
                mood: "formula_gold",
                draw: {
                  kind: "formula_callout",
                  id: "ptr_c3",
                  symbol: "*p  (Dereference)",
                  meaning: "Follows 0x100 straight into x's box to read/write.",
                  example: "*p = 99  overwrites x!",
                  color: "mint",
                },
              },
              {
                beatId: "cs201_t1_s2_b5",
                say: "Star this rule in your mind because mixing up & and * is the number one bug on systems midterms.",
                mood: "formula_gold",
                draw: {
                  kind: "emphasis_mark",
                  targetId: "ptr_eq",
                  markKind: "star",
                  markColor: "coral",
                },
              },
            ],
          },
          {
            stepId: "cs201_t1_s3",
            sceneType: "worked_example",
            spokenLine:
              "Let's trace a real 3-line exam snippet step by step so nothing feels abstract. We start with int x equals 42 at address 0x100, then run int* p equals &x, and finally *p equals 99. Step one allocates slot 0x100 and stores 42 inside, so &x evaluates to 0x100. Step two allocates pointer p at 0x108 and writes 0x100 into it — notice 42 is never duplicated. Step three dereferences *p equals 99: the CPU follows 0x100 straight back to x's box and overwrites 42 with 99 in place. Therefore, at the end of the trace, x equals 99, *p equals 99, and p still holds 0x100.",
            almyMood: "formula_gold",
            nodes: [],
            edges: [],
            beats: [
              {
                beatId: "cs201_t1_s3_b1",
                say: "Let's trace a real 3-line exam snippet step by step so nothing feels abstract. We start with int x equals 42 at address 0x100, then run int* p equals &x, and finally *p equals 99.",
                mood: "explaining",
                draw: {
                  kind: "worked_given",
                  id: "ptr_we_given",
                  title: "Trace x, &x, p, and *p in Memory",
                  given: "int x = 42 (at 0x100);  int* p = &x (at 0x108);  *p = 99;",
                },
              },
              {
                beatId: "cs201_t1_s3_b2",
                say: "Step one allocates slot 0x100 and stores 42 inside, so &x evaluates to 0x100.",
                mood: "explaining",
                draw: {
                  kind: "worked_step",
                  id: "ptr_we_s1",
                  stepNumber: 1,
                  stepLabel: "Store x = 42 in stack slot 0x100",
                  work: "RAM[0x100] = 42   |   &x = 0x100",
                  why: "The variable name x binds directly to address 0x100.",
                },
              },
              {
                beatId: "cs201_t1_s3_b3",
                say: "Step two allocates pointer p at 0x108 and writes 0x100 into it — notice 42 is never duplicated.",
                mood: "explaining",
                draw: {
                  kind: "worked_step",
                  id: "ptr_we_s2",
                  stepNumber: 2,
                  stepLabel: "Assign pointer p = &x",
                  work: "RAM[0x108] = 0x100   (holds address, NOT a copy of 42)",
                  why: "& reads the door address 0x100 and saves it inside p.",
                },
              },
              {
                beatId: "cs201_t1_s3_b4",
                say: "Step three dereferences *p equals 99: the CPU follows 0x100 straight back to x's box and overwrites 42 with 99 in place.",
                mood: "formula_gold",
                draw: {
                  kind: "worked_step",
                  id: "ptr_we_s3",
                  stepNumber: 3,
                  stepLabel: "Dereference and mutate *p = 99",
                  work: "Follow 0x100 -> RAM[0x100] overwritten: 42 -> 99",
                  why: "* walks down the stored address to edit x directly.",
                },
              },
              {
                beatId: "cs201_t1_s3_b5",
                say: "Therefore, at the end of the trace, x equals 99, *p equals 99, and p still holds 0x100.",
                mood: "formula_gold",
                draw: {
                  kind: "worked_answer",
                  id: "ptr_we_ans",
                  finalAnswer: "x = 99,  *p = 99,  and p still points to 0x100.",
                },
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
            sceneType: "architecture_flow",
            spokenLine:
              "Now let's connect the pointer box to its target in full detail. On the left sits Pointer p at slot 0x108, storing the target address 0x100 with type int*. On the right sits Target Variable x at slot 0x100, starting at 42 before mutation. When your code executes *p equals 99, the CPU follows that dereference link across RAM and updates x's cell to 99 directly. Remember the exam trap: the star symbol plays two totally different roles — in int* p it declares a pointer type, while in *p = 99 it dereferences at runtime.",
            almyMood: "explaining",
            nodes: [],
            edges: [],
            beats: [
              {
                beatId: "cs201_t2_s1_b1",
                say: "Now let's connect the pointer box to its target in full detail. On the left sits Pointer p at slot 0x108, storing the target address 0x100 with type int*.",
                mood: "explaining",
                draw: {
                  kind: "component_card",
                  id: "box_p",
                  title: "Pointer Box  p",
                  detail: "Lives at its own stack slot; holds an address.",
                  chips: ["Addr: 0x108", "Stores: 0x100", "Type: int*"],
                  color: "mint",
                  zone: "left",
                  doodle: "chip",
                },
              },
              {
                beatId: "cs201_t2_s1_b2",
                say: "On the right sits Target Variable x at slot 0x100, starting at 42 before mutation.",
                mood: "explaining",
                draw: {
                  kind: "component_card",
                  id: "box_x",
                  title: "Target Box  x",
                  detail: "Holds the real integer mutated through p.",
                  chips: ["Addr: 0x100", "Before: 42", "After *p=99: 99"],
                  color: "coral",
                  zone: "right",
                  doodle: "database",
                },
              },
              {
                beatId: "cs201_t2_s1_b3",
                say: "When your code executes *p equals 99, the CPU follows that dereference link across RAM and updates x's cell to 99 directly.",
                mood: "formula_gold",
                draw: {
                  kind: "connect_arrow",
                  id: "arrow_deref",
                  fromId: "box_p",
                  toId: "box_x",
                  payload: "*p follows 0x100 -> edits x",
                  lineStyle: "solid",
                },
              },
              {
                beatId: "cs201_t2_s1_b4",
                say: "Remember the exam trap: the star symbol plays two totally different roles — in int* p it declares a pointer type, while in *p = 99 it dereferences at runtime.",
                mood: "formula_gold",
                draw: {
                  kind: "mentor_callout",
                  id: "star_trap",
                  badge: "EXAM TRAP",
                  text: "int* p = &x; (declares pointer type)  vs.  *p = 99; (follows arrow to mutate x).",
                  color: "butter",
                },
              },
            ],
          },
          {
            stepId: "cs201_t2_s2",
            sceneType: "comparison_matrix",
            spokenLine:
              "Let's lock these three pointer expressions into a side-by-side cheat table so you never mix them up under pressure. Plain x reads the integer directly from slot 0x100 with zero indirection. Address-of &x returns 0x100 itself and is used to initialize pointers or pass by reference. Dereference *p jumps through the address stored in p so you can read or overwrite x remotely.",
            almyMood: "explaining",
            nodes: [],
            edges: [],
            beats: [
              {
                beatId: "cs201_t2_s2_b1",
                say: "Let's lock these three pointer expressions into a side-by-side cheat table so you never mix them up under pressure.",
                mood: "explaining",
                draw: {
                  kind: "table_setup",
                  id: "op_tbl",
                  title: "C Memory Operators Cheat Matrix",
                  headers: ["Expression", "Result Value", "CPU Action", "Can Mutate x?"],
                  highlightCol: 2,
                },
              },
              {
                beatId: "cs201_t2_s2_b2",
                say: "Plain x reads the integer directly from slot 0x100 with zero indirection.",
                mood: "explaining",
                draw: {
                  kind: "table_row",
                  cells: ["x", "42 (int)", "Direct read at 0x100", "Yes (x = 99)"],
                },
              },
              {
                beatId: "cs201_t2_s2_b3",
                say: "Address-of &x returns 0x100 itself and is used to initialize pointers or pass by reference.",
                mood: "explaining",
                draw: {
                  kind: "table_row",
                  cells: ["&x", "0x100 (int*)", "Returns door address", "No (read-only addr)"],
                },
              },
              {
                beatId: "cs201_t2_s2_b4",
                say: "Dereference *p follows address 0x100 stored inside p so you can read or edit x directly.",
                mood: "formula_gold",
                draw: {
                  kind: "table_row",
                  cells: ["*p", "42 -> 99", "Follows 0x100 -> edits x", "Yes (*p = 99)"],
                },
              },
            ],
          },
          {
            stepId: "cs201_t2_s3",
            sceneType: "worked_example",
            spokenLine:
              "Let's trace the classic pointer swap function on two integers: a equals 10 at 0x200 and b equals 25 at 0x204. Step one passes their addresses &a and &b into swap(int* pa, int* pb), so pa holds 0x200 and pb holds 0x204. Step two saves *pa into temp equals 10, then writes *pa equals *pb so a becomes 25. Step three writes *pb equals temp so b becomes 10 inside caller memory. That proves why pointers let a helper function mutate variables in the caller's stack frame: now a equals 25 and b equals 10.",
            almyMood: "formula_gold",
            nodes: [],
            edges: [],
            beats: [
              {
                beatId: "cs201_t2_s3_b1",
                say: "Let's trace the classic pointer swap function on two integers: a equals 10 at 0x200 and b equals 25 at 0x204.",
                mood: "explaining",
                draw: {
                  kind: "worked_given",
                  id: "swap_given",
                  title: "Trace swap(&a, &b) via Dereferencing",
                  given: "int a = 10 (at 0x200),  int b = 25 (at 0x204);  call swap(&a, &b).",
                },
              },
              {
                beatId: "cs201_t2_s3_b2",
                say: "Step one passes their addresses &a and &b into swap(int* pa, int* pb), so pa holds 0x200 and pb holds 0x204.",
                mood: "explaining",
                draw: {
                  kind: "worked_step",
                  id: "swap_s1",
                  stepNumber: 1,
                  stepLabel: "Bind pointers pa = &a, pb = &b",
                  work: "pa = 0x200,   pb = 0x204",
                  why: "Passing addresses avoids copying 10 and 25 by value.",
                },
              },
              {
                beatId: "cs201_t2_s3_b3",
                say: "Step two saves *pa into temp equals 10, then writes *pa equals *pb so a becomes 25.",
                mood: "explaining",
                draw: {
                  kind: "worked_step",
                  id: "swap_s2",
                  stepNumber: 2,
                  stepLabel: "Save temp = *pa and overwrite *pa = *pb",
                  work: "temp = 10;   RAM[0x200] = 25  (a is now 25)",
                  why: "Dereferencing *pa edits caller's variable a directly.",
                },
              },
              {
                beatId: "cs201_t2_s3_b4",
                say: "Step three writes *pb equals temp so b becomes 10 inside caller memory.",
                mood: "formula_gold",
                draw: {
                  kind: "worked_step",
                  id: "swap_s3",
                  stepNumber: 3,
                  stepLabel: "Finish swap with *pb = temp",
                  work: "RAM[0x204] = 10  (b is now 10)",
                  why: "Dereferencing *pb writes saved 10 into b's stack slot.",
                },
              },
              {
                beatId: "cs201_t2_s3_b5",
                say: "That proves why pointers let a helper function mutate variables in the caller's stack frame: now a equals 25 and b equals 10.",
                mood: "formula_gold",
                draw: {
                  kind: "worked_answer",
                  id: "swap_ans",
                  finalAnswer: "Caller stack updated in place: a = 25,  b = 10.",
                },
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
            sceneType: "architecture_flow",
            spokenLine:
              "Here is one of the most notorious bugs in C and C++: the dangling pointer. When you allocate heap memory with malloc and later call free(p), the operating system reclaims that heap block at 0x7F0 for other data. The trap is that pointer p still remembers 0x7F0 like a key to a house you already sold — dereferencing it reads garbage or crashes with a segfault. Now look at the professional 1-line fix: right after free(p), immediately set p = NULL so if (p != NULL) safely guards every future read. Circle that null-guard habit because it prevents both use-after-free bugs and double-free crashes.",
            almyMood: "explaining",
            nodes: [],
            edges: [],
            beats: [
              {
                beatId: "cs201_t3_s1_b1",
                say: "Here is one of the most notorious bugs in C and C++: the dangling pointer. When you allocate heap memory with malloc and later call free(p), the operating system reclaims that heap block at 0x7F0 for other data.",
                mood: "explaining",
                draw: {
                  kind: "component_card",
                  id: "heap_blk",
                  title: "Freed Heap Block 0x7F0",
                  detail: "Returned to OS; may hold another object now.",
                  chips: ["malloc(16)", "free(p) called", "Recycled by OS"],
                  color: "rose",
                  zone: "left",
                  doodle: "database",
                },
              },
              {
                beatId: "cs201_t3_s1_b2",
                say: "The trap is that pointer p still remembers 0x7F0 like a key to a house you already sold — dereferencing it reads garbage or crashes with a segfault.",
                mood: "explaining",
                draw: {
                  kind: "component_card",
                  id: "dangling_p",
                  title: "Dangling Pointer p",
                  detail: "Stale address causes use-after-free bugs.",
                  chips: ["Still holds 0x7F0!", "*p -> Garbage", "Double-free crash"],
                  color: "coral",
                  zone: "center",
                  doodle: "shield",
                },
              },
              {
                beatId: "cs201_t3_s1_b3",
                say: "Now look at the professional 1-line fix: right after free(p), immediately set p = NULL so if (p != NULL) safely guards every future read.",
                mood: "formula_gold",
                draw: {
                  kind: "component_card",
                  id: "safe_p",
                  title: "Safe Null-Guarded p",
                  detail: "Zeroes the stale key immediately after free.",
                  chips: ["free(p); p = NULL;", "if (p != NULL)", "Zero UB / Crash"],
                  color: "mint",
                  zone: "right",
                  doodle: "shield",
                },
              },
              {
                beatId: "cs201_t3_s1_b4",
                say: "Connect the broken state to the clean habit: wipe p to NULL on the very next line.",
                mood: "formula_gold",
                draw: {
                  kind: "connect_arrow",
                  id: "fix_arrow",
                  fromId: "dangling_p",
                  toId: "safe_p",
                  payload: "Fix: p = NULL;",
                  lineStyle: "solid",
                },
              },
              {
                beatId: "cs201_t3_s1_b5",
                say: "Circle that null-guard habit because it prevents both use-after-free bugs and double-free crashes.",
                mood: "formula_gold",
                draw: {
                  kind: "emphasis_mark",
                  targetId: "safe_p",
                  markKind: "circle",
                  markColor: "mint",
                },
              },
            ],
          },
          {
            stepId: "cs201_t3_s2",
            sceneType: "worked_example",
            spokenLine:
              "Let's trace a real heap allocation lifecycle so you see exactly how p = NULL catches bugs before they crash. We allocate 16 bytes on the heap with p = malloc(16) returning 0x7F0 and store 77 inside. Step one calls free(p): the OS reclaims block 0x7F0, yet p still holds 0x7F0 as a dangling pointer. Step two immediately executes p = NULL, wiping p to 0x0 so it no longer points at recycled memory. Step three runs our safety guard if (p != NULL): it evaluates to false and safely skips the stale read instead of crashing. Result: zero undefined behavior and zero double-free crashes!",
            almyMood: "formula_gold",
            nodes: [],
            edges: [],
            beats: [
              {
                beatId: "cs201_t3_s2_b1",
                say: "Let's trace a real heap allocation lifecycle so you see exactly how p = NULL catches bugs before they crash. We allocate 16 bytes on the heap with p = malloc(16) returning 0x7F0 and store 77 inside.",
                mood: "explaining",
                draw: {
                  kind: "worked_given",
                  id: "heap_we_g",
                  title: "Trace Heap Lifecycle: malloc -> free -> NULL Guard",
                  given: "int* p = malloc(16);  // returns 0x7F0;  *p = 77;",
                },
              },
              {
                beatId: "cs201_t3_s2_b2",
                say: "Step one calls free(p): the OS reclaims block 0x7F0, yet p still holds 0x7F0 as a dangling pointer.",
                mood: "explaining",
                draw: {
                  kind: "worked_step",
                  id: "heap_we_s1",
                  stepNumber: 1,
                  stepLabel: "Release heap block with free(p)",
                  work: "OS reclaims 0x7F0  |  p STILL holds 0x7F0 (dangling!)",
                  why: "free() releases heap memory but never zeroes your pointer variable.",
                },
              },
              {
                beatId: "cs201_t3_s2_b3",
                say: "Step two immediately executes p = NULL, wiping p to 0x0 so it no longer points at recycled memory.",
                mood: "formula_gold",
                draw: {
                  kind: "worked_step",
                  id: "heap_we_s2",
                  stepNumber: 2,
                  stepLabel: "Zero the stale pointer: p = NULL",
                  work: "p = 0x0 (NULL)  — stale address 0x7F0 erased",
                  why: "Removes the stale key so future code can check p safely.",
                },
              },
              {
                beatId: "cs201_t3_s2_b4",
                say: "Step three runs our safety guard if (p != NULL): it evaluates to false and safely skips the stale read instead of crashing.",
                mood: "explaining",
                draw: {
                  kind: "worked_step",
                  id: "heap_we_s3",
                  stepNumber: 3,
                  stepLabel: "Guard dereference with if (p != NULL)",
                  work: "if (p != NULL) -> false -> safely skipped (no crash!)",
                  why: "Even calling free(NULL) is a guaranteed safe no-op in C.",
                },
              },
              {
                beatId: "cs201_t3_s2_b5",
                say: "Result: zero undefined behavior and zero double-free crashes!",
                mood: "formula_gold",
                draw: {
                  kind: "worked_answer",
                  id: "heap_we_ans",
                  finalAnswer: "Safe pattern: free(p); p = NULL; prevents use-after-free & double-free.",
                },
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
            sceneType: "sequence_timeline",
            spokenLine:
              "Before a single byte of a webpage travels over TCP, Client and Server must synchronize starting sequence numbers across two lifelines. Packet 1: the Client sends SYN with initial sequence number 100 — knocking on the door to ask if the server can hear it. Packet 2: the Server replies SYN-ACK, confirming byte 101 next and announcing its own starting sequence number 500. Packet 3: the Client replies with ACK 501 so the server knows its own sequence number arrived safely. That is why two messages are never enough: without the third ACK, the server would never know whether the client actually received its SYN-ACK.",
            almyMood: "explaining",
            nodes: [],
            edges: [],
            beats: [
              {
                beatId: "cs304_t1_s1_b1",
                say: "Before a single byte of a webpage travels over TCP, Client and Server must synchronize starting sequence numbers across two lifelines.",
                mood: "explaining",
                draw: {
                  kind: "timeline_setup",
                  id: "tcp_tl",
                  title: "TCP 3-Way Handshake (1.5 RTT to ESTABLISHED)",
                  actors: ["Client (ISN = 100)", "Server (ISN = 500)"],
                },
              },
              {
                beatId: "cs304_t1_s1_b2",
                say: "Packet 1: the Client sends SYN with initial sequence number 100 — knocking on the door to ask if the server can hear it.",
                mood: "explaining",
                draw: {
                  kind: "timeline_step",
                  id: "tcp_s1",
                  fromIndex: 0,
                  toIndex: 1,
                  label: "1. SYN (seq = 100)",
                  note: "Client enters SYN_SENT",
                },
              },
              {
                beatId: "cs304_t1_s1_b3",
                say: "Packet 2: the Server replies SYN-ACK, confirming byte 101 next and announcing its own starting sequence number 500.",
                mood: "formula_gold",
                draw: {
                  kind: "timeline_step",
                  id: "tcp_s2",
                  fromIndex: 1,
                  toIndex: 0,
                  label: "2. SYN-ACK (seq = 500, ack = 101)",
                  note: "Server enters SYN_RCVD",
                },
              },
              {
                beatId: "cs304_t1_s1_b4",
                say: "Packet 3: the Client replies with ACK 501 so the server knows its own sequence number arrived safely.",
                mood: "formula_gold",
                draw: {
                  kind: "timeline_step",
                  id: "tcp_s3",
                  fromIndex: 0,
                  toIndex: 1,
                  label: "3. ACK (seq = 101, ack = 501)",
                  note: "Both sides ESTABLISHED!",
                },
              },
              {
                beatId: "cs304_t1_s1_b5",
                say: "That is why two messages are never enough: without the third ACK, the server would never know whether the client actually received its SYN-ACK.",
                mood: "explaining",
                draw: {
                  kind: "mentor_callout",
                  id: "tcp_why3",
                  badge: "WHY",
                  text: "Both directions must be verified! SYN consumes 1 virtual seq number (+1 on ACK).",
                  color: "butter",
                },
              },
            ],
          },
          {
            stepId: "cs304_t1_s2",
            sceneType: "worked_example",
            spokenLine:
              "Let's work a classic networking exam problem with real header numbers: Client picks ISN 1000 and Server picks ISN 4500. In packet one, the client sends SYN equals 1, seq equals 1000, and ack equals 0 because it hasn't heard from the server yet. In packet two, the server sends SYN-ACK with its own seq 4500 and sets ack to 1000 plus 1 equals 1001. In packet three, the client sets ACK equals 1, seq 1001, and acknowledges the server's SYN with ack 4500 plus 1 equals 4501. So the very first real HTTP payload byte leaves the client at seq 1001 and the server at seq 4501.",
            almyMood: "formula_gold",
            nodes: [],
            edges: [],
            beats: [
              {
                beatId: "cs304_t1_s2_b1",
                say: "Let's work a classic networking exam problem with real header numbers: Client picks ISN 1000 and Server picks ISN 4500.",
                mood: "explaining",
                draw: {
                  kind: "worked_given",
                  id: "tcp_we_g",
                  title: "Compute Exact TCP Sequence & ACK Headers",
                  given: "Client ISN = 1000,  Server ISN = 4500. Find SYN, ACK, seq, ack for all 3 packets.",
                },
              },
              {
                beatId: "cs304_t1_s2_b2",
                say: "In packet one, the client sends SYN equals 1, seq equals 1000, and ack equals 0 because it hasn't heard from the server yet.",
                mood: "explaining",
                draw: {
                  kind: "worked_step",
                  id: "tcp_we_s1",
                  stepNumber: 1,
                  stepLabel: "Packet 1 — Client sends SYN",
                  work: "SYN = 1,  ACK = 0,  seq = 1000,  ack = 0",
                  why: "Client announces ISN = 1000; SYN consumes 1 virtual sequence number.",
                },
              },
              {
                beatId: "cs304_t1_s2_b3",
                say: "In packet two, the server sends SYN-ACK with its own seq 4500 and sets ack to 1000 plus 1 equals 1001.",
                mood: "explaining",
                draw: {
                  kind: "worked_step",
                  id: "tcp_we_s2",
                  stepNumber: 2,
                  stepLabel: "Packet 2 — Server replies SYN-ACK",
                  work: "SYN = 1,  ACK = 1,  seq = 4500,  ack = 1000 + 1 = 1001",
                  why: "Server confirms client's SYN by asking for byte 1001 next.",
                },
              },
              {
                beatId: "cs304_t1_s2_b4",
                say: "In packet three, the client sets ACK equals 1, seq 1001, and acknowledges the server's SYN with ack 4500 plus 1 equals 4501.",
                mood: "formula_gold",
                draw: {
                  kind: "worked_step",
                  id: "tcp_we_s3",
                  stepNumber: 3,
                  stepLabel: "Packet 3 — Client completes with ACK",
                  work: "SYN = 0,  ACK = 1,  seq = 1001,  ack = 4500 + 1 = 4501",
                  why: "Server now knows its own ISN arrived; connection is ESTABLISHED.",
                },
              },
              {
                beatId: "cs304_t1_s2_b5",
                say: "So the very first real HTTP payload byte leaves the client at seq 1001 and the server at seq 4501.",
                mood: "formula_gold",
                draw: {
                  kind: "worked_answer",
                  id: "tcp_we_ans",
                  finalAnswer: "First real data byte: Client seq = 1001, Server seq = 4501.",
                },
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
            sceneType: "architecture_flow",
            spokenLine:
              "When millions of users hit your service at once, an incoming HTTPS request carries both outer TCP headers and inner HTTP routes like /api/video. A Layer 4 load balancer acts like a blazing-fast postal sorter: it checks only IP and TCP port without decrypting TLS, forwarding raw packets in microseconds. A Layer 7 load balancer terminates TLS and opens the HTTP letter — reading URL paths, cookies, and auth headers to route /video straight to your GPU cluster. First, raw TCP packets stream from the client straight into the L4 load balancer at wire speed. In production architectures, L4 edge routers often feed L7 HTTP gateways right behind them for HTTP inspection!",
            almyMood: "explaining",
            nodes: [],
            edges: [],
            beats: [
              {
                beatId: "cs304_t2_s1_b1",
                say: "When millions of users hit your service at once, an incoming HTTPS request carries both outer TCP headers and inner HTTP routes like /api/video.",
                mood: "explaining",
                draw: {
                  kind: "component_card",
                  id: "lb_client",
                  title: "Incoming HTTPS Request",
                  detail: "Carries outer L4 headers + inner L7 HTTP body.",
                  chips: ["TCP Port 443", "GET /api/video", "Cookie: sid=9a"],
                  color: "coral",
                  zone: "left",
                  doodle: "phone",
                },
              },
              {
                beatId: "cs304_t2_s1_b2",
                say: "A Layer 4 load balancer acts like a blazing-fast postal sorter: it checks only IP and TCP port without decrypting TLS, forwarding raw packets in microseconds.",
                mood: "explaining",
                draw: {
                  kind: "component_card",
                  id: "lb_l4",
                  title: "L4 Load Balancer",
                  detail: "Reads outside of envelope; ultra-low CPU.",
                  chips: ["IP + Port only", "No TLS Decrypt", "Sub-ms Forward"],
                  color: "butter",
                  zone: "center",
                  doodle: "router",
                },
              },
              {
                beatId: "cs304_t2_s1_b3",
                say: "A Layer 7 load balancer terminates TLS and opens the HTTP letter — reading URL paths, cookies, and auth headers to route /video straight to your GPU cluster.",
                mood: "formula_gold",
                draw: {
                  kind: "component_card",
                  id: "lb_l7",
                  title: "L7 Load Balancer",
                  detail: "Inspects HTTP paths & cookies for smart routing.",
                  chips: ["TLS Terminate", "/video -> GPU", "/auth -> Auth Pool"],
                  color: "lavender",
                  zone: "right",
                  doodle: "server",
                },
              },
              {
                beatId: "cs304_t2_s1_b4",
                say: "First, raw TCP packets stream from the client straight into the L4 load balancer at wire speed.",
                mood: "explaining",
                draw: {
                  kind: "connect_arrow",
                  id: "lb_c_to_l4",
                  fromId: "lb_client",
                  toId: "lb_l4",
                  payload: "TCP packets",
                  lineStyle: "solid",
                },
              },
              {
                beatId: "cs304_t2_s1_b5",
                say: "In production architectures, L4 edge routers often feed L7 HTTP gateways right behind them for HTTP inspection!",
                mood: "formula_gold",
                draw: {
                  kind: "connect_arrow",
                  id: "lb_l4_to_l7",
                  fromId: "lb_l4",
                  toId: "lb_l7",
                  payload: "HTTP inspection",
                  lineStyle: "dashed",
                },
              },
            ],
          },
          {
            stepId: "cs304_t2_s2",
            sceneType: "comparison_matrix",
            spokenLine:
              "Let's compare L4 and L7 across the four exam dimensions professors always test. First, what each inspects: L4 only sees IP and TCP/UDP ports, while L7 parses URL paths, HTTP methods, and cookies. Second, TLS handling: L4 passes encrypted packets straight through, whereas L7 decrypts TLS to read the request. Third, latency and CPU: L4 runs at kernel wire speed with minimal memory, while L7 trades slightly higher CPU for smart caching and rate limiting. Finally, choose L4 for raw TCP streams or gaming servers, and choose L7 whenever URL path routing or sticky sessions matter.",
            almyMood: "explaining",
            nodes: [],
            edges: [],
            beats: [
              {
                beatId: "cs304_t2_s2_b1",
                say: "Let's compare L4 and L7 across the four exam dimensions professors always test.",
                mood: "explaining",
                draw: {
                  kind: "table_setup",
                  id: "lb_tbl",
                  title: "Layer 4 vs. Layer 7 Load Balancing",
                  headers: ["Dimension", "L4 (Transport)", "L7 (Application)"],
                  highlightCol: 2,
                },
              },
              {
                beatId: "cs304_t2_s2_b2",
                say: "First, what each inspects: L4 only sees IP and TCP/UDP ports, while L7 parses URL paths, HTTP methods, and cookies.",
                mood: "explaining",
                draw: {
                  kind: "table_row",
                  cells: ["Inspects", "IP + TCP/UDP Port", "URL Path, Headers, Cookies"],
                },
              },
              {
                beatId: "cs304_t2_s2_b3",
                say: "Second, TLS handling: L4 passes encrypted packets straight through, whereas L7 decrypts TLS to read the request.",
                mood: "explaining",
                draw: {
                  kind: "table_row",
                  cells: ["TLS / HTTPS", "Pass-through (No decrypt)", "Terminates TLS at LB"],
                },
              },
              {
                beatId: "cs304_t2_s2_b4",
                say: "Third, latency and CPU: L4 runs at kernel wire speed with minimal memory, while L7 trades slightly higher CPU for smart caching and rate limiting.",
                mood: "explaining",
                draw: {
                  kind: "table_row",
                  cells: ["Speed & Cost", "Ultra-fast, lowest CPU", "Slightly higher CPU"],
                },
              },
              {
                beatId: "cs304_t2_s2_b5",
                say: "Finally, choose L4 for raw TCP streams or gaming servers, and choose L7 whenever URL path routing or sticky sessions matter.",
                mood: "formula_gold",
                draw: {
                  kind: "table_row",
                  cells: ["Best Use Case", "Raw TCP, DBs, Gaming", "Microservices (/video vs /auth)"],
                },
              },
            ],
          },
          {
            stepId: "cs304_t2_s3",
            sceneType: "worked_example",
            spokenLine:
              "Let's trace an architecture routing problem with two live user requests hitting port 443. Request A is GET /api/video/42 needing GPU transcoders, and Request B is POST /api/auth/login needing Auth pods. Step one tests an L4 load balancer: both requests arrive on TCP port 443, so L4 cannot tell /video from /auth and blindly splits them 50/50. Step two upgrades to an L7 load balancer: it decrypts TLS, reads the HTTP URL path, and routes /api/video to the GPU pool and /api/auth to Auth pods. Final verdict: whenever routing depends on URL path, cookie, or header, you MUST use Layer 7.",
            almyMood: "formula_gold",
            nodes: [],
            edges: [],
            beats: [
              {
                beatId: "cs304_t2_s3_b1",
                say: "Let's trace an architecture routing problem with two live user requests hitting port 443. Request A is GET /api/video/42 needing GPU transcoders, and Request B is POST /api/auth/login needing Auth pods.",
                mood: "explaining",
                draw: {
                  kind: "worked_given",
                  id: "lb_we_g",
                  title: "Route /api/video vs /api/auth on Port 443",
                  given: "Req A: GET /api/video/42 (Port 443)  |  Req B: POST /api/auth/login (Port 443).",
                },
              },
              {
                beatId: "cs304_t2_s3_b2",
                say: "Step one tests an L4 load balancer: both requests arrive on TCP port 443, so L4 cannot tell /video from /auth and blindly splits them 50/50.",
                mood: "explaining",
                draw: {
                  kind: "worked_step",
                  id: "lb_we_s1",
                  stepNumber: 1,
                  stepLabel: "Try L4 Load Balancer (IP + Port 443)",
                  work: "Sees only 443 on both -> sends /video to Auth pod (ERROR!)",
                  why: "L4 never decrypts TLS or inspects HTTP URL paths.",
                },
              },
              {
                beatId: "cs304_t2_s3_b3",
                say: "Step two upgrades to an L7 load balancer: it decrypts TLS, reads the HTTP URL path, and routes /api/video to the GPU pool and /api/auth to Auth pods.",
                mood: "formula_gold",
                draw: {
                  kind: "worked_step",
                  id: "lb_we_s2",
                  stepNumber: 2,
                  stepLabel: "Switch to L7 HTTP Load Balancer",
                  work: "/api/video/* -> GPU Pool  |  /api/auth/* -> Auth Pool",
                  why: "L7 parses HTTP path + headers for exact microservice routing.",
                },
              },
              {
                beatId: "cs304_t2_s3_b4",
                say: "Final verdict: whenever routing depends on URL path, cookie, or header, you MUST use Layer 7.",
                mood: "formula_gold",
                draw: {
                  kind: "worked_answer",
                  id: "lb_we_ans",
                  finalAnswer: "Choose Layer 7 for path/cookie routing; reserve Layer 4 for raw TCP throughput.",
                },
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
            sceneType: "equation_anatomy",
            spokenLine:
              "Here is the single most important equation in all of machine learning: the gradient descent update rule, theta t plus 1 equals theta t minus eta times grad L of theta t. First, the gradient ∇L(θₜ) acts like a compass under your feet that always points straight uphill — where model error grows fastest. Second, the minus sign flips that uphill compass 180 degrees so we step downhill toward lower loss. Third, the learning rate η scales your stride length so each update is controlled rather than chaotic. Highlight this update rule because every neural network optimizer from SGD to Adam is built directly on top of it.",
            almyMood: "formula_gold",
            nodes: [],
            edges: [],
            beats: [
              {
                beatId: "m210_t1_s1_b1",
                say: "Here is the single most important equation in all of machine learning: the gradient descent update rule, theta t plus 1 equals theta t minus eta times grad L of theta t.",
                mood: "formula_gold",
                draw: {
                  kind: "formula_block",
                  id: "gd_eq",
                  title: "Gradient Descent Update Rule",
                  formula: "θₜ₊₁  =  θₜ  −  η · ∇L(θₜ)",
                },
              },
              {
                beatId: "m210_t1_s1_b2",
                say: "First, the gradient ∇L(θₜ) acts like a compass under your feet that always points straight uphill — where model error grows fastest.",
                mood: "explaining",
                draw: {
                  kind: "formula_callout",
                  id: "gd_c1",
                  symbol: "∇L(θₜ)  Gradient",
                  meaning: "Vector of steepest UPHILL slope at current weight.",
                  example: "For L=θ², ∇L = 2θ = +8",
                  color: "coral",
                },
              },
              {
                beatId: "m210_t1_s1_b3",
                say: "Second, the minus sign flips that uphill compass 180 degrees so we step downhill toward lower loss.",
                mood: "explaining",
                draw: {
                  kind: "formula_callout",
                  id: "gd_c2",
                  symbol: "−  Minus Sign",
                  meaning: "Reverses uphill direction -> heads straight downhill.",
                  example: "Flip +8 slope -> move LEFT",
                  color: "butter",
                },
              },
              {
                beatId: "m210_t1_s1_b4",
                say: "Third, the learning rate η scales your stride length so each update is controlled rather than chaotic.",
                mood: "formula_gold",
                draw: {
                  kind: "formula_callout",
                  id: "gd_c3",
                  symbol: "η  Learning Rate",
                  meaning: "Hyperparameter controlling step size each iteration.",
                  example: "η = 0.1 -> step −0.8 units",
                  color: "mint",
                },
              },
              {
                beatId: "m210_t1_s1_b5",
                say: "Highlight this update rule because every neural network optimizer from SGD to Adam is built directly on top of it.",
                mood: "formula_gold",
                draw: {
                  kind: "emphasis_mark",
                  targetId: "gd_eq",
                  markKind: "highlight",
                  markColor: "butter",
                },
              },
            ],
          },
          {
            stepId: "m210_t1_s2",
            sceneType: "graph_plot",
            spokenLine:
              "Now watch how that equation moves geometrically on a real loss landscape plotting Loss L(θ) against Weight θ. For a convex quadratic loss L(θ) = θ², the landscape forms a smooth U-shaped valley. We drop our starting weight high on the right wall at θ₀ = 4.0, where the slope is steep and positive. Subtracting η·∇L rolls us downhill to θ₁ = 3.2, cutting loss by 36 percent in a single step. Repeating that update settles right into the global minimum θ* = 0 where the slope flattens to zero.",
            almyMood: "explaining",
            nodes: [],
            edges: [],
            beats: [
              {
                beatId: "m210_t1_s2_b1",
                say: "Now watch how that equation moves geometrically on a real loss landscape plotting Loss L(θ) against Weight θ.",
                mood: "explaining",
                draw: {
                  kind: "graph_setup",
                  id: "gd_graph",
                  title: "Rolling Down the Loss Curve L(θ) = θ²",
                  xLabel: "Weight θ",
                  yLabel: "Loss L(θ)",
                },
              },
              {
                beatId: "m210_t1_s2_b2",
                say: "For a convex quadratic loss L(θ) = θ², the landscape forms a smooth U-shaped valley.",
                mood: "explaining",
                draw: {
                  kind: "graph_curve",
                  id: "gd_curve",
                  curve: "u_curve",
                  label: "L(θ) = θ²",
                  color: "coral",
                },
              },
              {
                beatId: "m210_t1_s2_b3",
                say: "We drop our starting weight high on the right wall at θ₀ = 4.0, where the slope is steep and positive.",
                mood: "explaining",
                draw: {
                  kind: "graph_marker",
                  id: "gd_m1",
                  pos: 0.86,
                  label: "Start θ₀ = 4.0 (L=16)",
                },
              },
              {
                beatId: "m210_t1_s2_b4",
                say: "Subtracting η·∇L rolls us downhill to θ₁ = 3.2, cutting loss by 36 percent in a single step.",
                mood: "formula_gold",
                draw: {
                  kind: "graph_marker",
                  id: "gd_m2",
                  pos: 0.72,
                  label: "Step θ₁ = 3.2 (L=10.24)",
                },
              },
              {
                beatId: "m210_t1_s2_b5",
                say: "Repeating that update settles right into the global minimum θ* = 0 where the slope flattens to zero.",
                mood: "formula_gold",
                draw: {
                  kind: "graph_marker",
                  id: "gd_m3",
                  pos: 0.5,
                  label: "Global Min θ* = 0 (∇L=0)",
                },
              },
            ],
          },
          {
            stepId: "m210_t1_s3",
            sceneType: "worked_example",
            spokenLine:
              "Let's compute that exact gradient descent step by hand so you can ace it on any quiz. Given L(θ) = θ², starting weight θ₀ = 4.0, and learning rate η = 0.1. Step one differentiates L(θ) to get ∇L(θ) = 2θ, so at θ₀ = 4.0 the slope is +8.0 — pointing steeply uphill to the right. Step two plugs into the update rule: 4.0 minus 0.1 times 8.0 equals 3.2, moving 0.8 units left down the valley. Step three verifies progress: loss drops from 4 squared equals 16.0 down to 3.2 squared equals 10.24 — a 36 percent drop in one iteration. So our updated weight is θ₁ = 3.2 with new loss 10.24.",
            almyMood: "formula_gold",
            nodes: [],
            edges: [],
            beats: [
              {
                beatId: "m210_t1_s3_b1",
                say: "Let's compute that exact gradient descent step by hand so you can ace it on any quiz. Given L(θ) = θ², starting weight θ₀ = 4.0, and learning rate η = 0.1.",
                mood: "explaining",
                draw: {
                  kind: "worked_given",
                  id: "gd_we_g",
                  title: "One Gradient Descent Step on L(θ) = θ²",
                  given: "L(θ) = θ²,  starting weight θ₀ = 4.0,  learning rate η = 0.1.",
                },
              },
              {
                beatId: "m210_t1_s3_b2",
                say: "Step one differentiates L(θ) to get ∇L(θ) = 2θ, so at θ₀ = 4.0 the slope is +8.0 — pointing steeply uphill to the right.",
                mood: "explaining",
                draw: {
                  kind: "worked_step",
                  id: "gd_we_s1",
                  stepNumber: 1,
                  stepLabel: "Compute the gradient (slope) at θ₀ = 4.0",
                  work: "∇L(θ) = 2θ   =>   ∇L(4.0) = 2 × 4.0 = +8.0",
                  why: "Positive slope means increasing θ climbs uphill toward worse loss.",
                },
              },
              {
                beatId: "m210_t1_s3_b3",
                say: "Step two plugs into the update rule: 4.0 minus 0.1 times 8.0 equals 3.2, moving 0.8 units left down the valley.",
                mood: "formula_gold",
                draw: {
                  kind: "worked_step",
                  id: "gd_we_s2",
                  stepNumber: 2,
                  stepLabel: "Apply update rule θ₁ = θ₀ − η · ∇L(θ₀)",
                  work: "θ₁ = 4.0 − (0.1 × 8.0) = 4.0 − 0.8 = 3.2",
                  why: "Minus sign flips uphill into downhill; η scales the stride to 0.8.",
                },
              },
              {
                beatId: "m210_t1_s3_b4",
                say: "Step three verifies progress: loss drops from 4 squared equals 16.0 down to 3.2 squared equals 10.24 — a 36 percent drop in one iteration.",
                mood: "explaining",
                draw: {
                  kind: "worked_step",
                  id: "gd_we_s3",
                  stepNumber: 3,
                  stepLabel: "Verify that loss actually decreased",
                  work: "L(4.0) = 16.0   ->   L(3.2) = 10.24   (−36% loss!)",
                  why: "Confirms our step size moved cleanly closer to θ* = 0.",
                },
              },
              {
                beatId: "m210_t1_s3_b5",
                say: "So our updated weight is θ₁ = 3.2 with new loss 10.24.",
                mood: "formula_gold",
                draw: {
                  kind: "worked_answer",
                  id: "gd_we_ans",
                  finalAnswer: "θ₁ = 3.2  (Loss dropped from 16.0 to 10.24)",
                },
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
            "Skyrocketing or NaN loss means η is too large, overshoots the valley walls and diverges",
            "Tuning η (or using a scheduler) balances speed with stability",
          ],
          hint: "Picture walking down a U-shaped bowl with tiny baby steps versus giant kangaroo leaps!",
        },
        steps: [
          {
            stepId: "m210_t2_s1",
            sceneType: "comparison_matrix",
            spokenLine:
              "Choosing the learning rate η is the classic Goldilocks diagnostic in deep learning — let's map all three regimes in one matrix. First, if η is too small like 0.00001, every update takes a microscopic baby step so training crawls and stalls far from the minimum. Second, a well-tuned η like 0.01 to 0.1 drops loss smoothly and converges fast without bouncing. Third, if η is too large like 1.5 on L(θ) = θ², your stride jumps clear across the valley floor onto a steeper wall until loss explodes into NaN. Memorize this rule of thumb: if training loss explodes or oscillates wildly, cut η by 10x first.",
            almyMood: "explaining",
            nodes: [],
            edges: [],
            beats: [
              {
                beatId: "m210_t2_s1_b1",
                say: "Choosing the learning rate η is the classic Goldilocks diagnostic in deep learning — let's map all three regimes in one matrix.",
                mood: "explaining",
                draw: {
                  kind: "table_setup",
                  id: "lr_tbl",
                  title: "Learning Rate (η) Diagnostic Matrix",
                  headers: ["Regime", "Example η", "Loss Curve Behavior", "Fix / Action"],
                  highlightCol: 2,
                },
              },
              {
                beatId: "m210_t2_s1_b2",
                say: "First, if η is too small like 0.00001, every update takes a microscopic baby step so training crawls and stalls far from the minimum.",
                mood: "explaining",
                draw: {
                  kind: "table_row",
                  cells: ["Too Small", "η = 1e-5", "Flat crawl; barely drops", "Increase η 3x–10x"],
                },
              },
              {
                beatId: "m210_t2_s1_b3",
                say: "Second, a well-tuned η like 0.01 to 0.1 drops loss smoothly and converges fast without bouncing.",
                mood: "formula_gold",
                draw: {
                  kind: "table_row",
                  cells: ["Just Right", "η = 0.05", "Smooth exponential drop", "Keep + cosine decay"],
                },
              },
              {
                beatId: "m210_t2_s1_b4",
                say: "Third, if η is too large like 1.5 on L(θ) = θ², your stride jumps clear across the valley floor onto a steeper wall until loss explodes into NaN.",
                mood: "explaining",
                draw: {
                  kind: "table_row",
                  cells: ["Too Large", "η = 1.5", "Overshoots -> Zigzag / NaN", "Shrink η by 10x!"],
                },
              },
              {
                beatId: "m210_t2_s1_b5",
                say: "Memorize this rule of thumb: if training loss explodes or oscillates wildly, cut η by 10x first.",
                mood: "formula_gold",
                draw: {
                  kind: "mentor_callout",
                  id: "lr_rule",
                  badge: "KEY RULE",
                  text: "Exploding / NaN loss -> shrink η!  Stalled / flat loss -> raise η or check gradients.",
                  color: "butter",
                },
              },
            ],
          },
          {
            stepId: "m210_t2_s2",
            sceneType: "worked_example",
            spokenLine:
              "Let's prove with exact numbers why η equals 1.5 explodes on L(θ) equals θ² starting at θ₀ equals 4.0 where gradient is +8.0. Step one tests a safe η equals 0.1: θ₁ equals 4.0 minus 0.8 equals 3.2, dropping loss from 16.0 to 10.24. Step two tests an oversized η equals 1.5: θ₁ equals 4.0 minus 1.5 times 8.0 equals minus 8.0 — jumping across the valley twice as far out! Step three checks the new loss: L(−8.0) equals 64.0, a 4x explosion in just one step. Conclusion: for L(θ) = θ², any η above 1.0 causes exponential divergence!",
            almyMood: "formula_gold",
            nodes: [],
            edges: [],
            beats: [
              {
                beatId: "m210_t2_s2_b1",
                say: "Let's prove with exact numbers why η equals 1.5 explodes on L(θ) equals θ² starting at θ₀ equals 4.0 where gradient is +8.0.",
                mood: "explaining",
                draw: {
                  kind: "worked_given",
                  id: "lr_we_g",
                  title: "Compare η = 0.1 vs. η = 1.5 on L(θ) = θ²",
                  given: "L(θ) = θ²,  θ₀ = 4.0,  L(θ₀) = 16.0,  ∇L(4.0) = 2(4.0) = +8.0.",
                },
              },
              {
                beatId: "m210_t2_s2_b2",
                say: "Step one tests a safe η equals 0.1: θ₁ equals 4.0 minus 0.8 equals 3.2, dropping loss from 16.0 to 10.24.",
                mood: "explaining",
                draw: {
                  kind: "worked_step",
                  id: "lr_we_s1",
                  stepNumber: 1,
                  stepLabel: "Safe stride: η = 0.1",
                  work: "θ₁ = 4.0 − 0.1(8.0) = 3.2   =>   L(3.2) = 10.24",
                  why: "Smoothly approaches θ* = 0; loss drops 36%.",
                },
              },
              {
                beatId: "m210_t2_s2_b3",
                say: "Step two tests an oversized η equals 1.5: θ₁ equals 4.0 minus 1.5 times 8.0 equals minus 8.0 — jumping across the valley twice as far out!",
                mood: "formula_gold",
                draw: {
                  kind: "worked_step",
                  id: "lr_we_s2",
                  stepNumber: 2,
                  stepLabel: "Oversized stride: η = 1.5",
                  work: "θ₁ = 4.0 − 1.5(8.0) = 4.0 − 12.0 = −8.0",
                  why: "Leaps completely past θ* = 0 onto the opposite wall.",
                },
              },
              {
                beatId: "m210_t2_s2_b4",
                say: "Step three checks the new loss: L(−8.0) equals 64.0, a 4x explosion in just one step.",
                mood: "explaining",
                draw: {
                  kind: "worked_step",
                  id: "lr_we_s3",
                  stepNumber: 3,
                  stepLabel: "Compare new loss after 1 step",
                  work: "L(−8.0) = 64.0  (4× WORSE than 16.0 -> explodes to NaN!)",
                  why: "Each bounce doubles distance from 0 until float overflow.",
                },
              },
              {
                beatId: "m210_t2_s2_b5",
                say: "Conclusion: for L(θ) = θ², any η above 1.0 causes exponential divergence!",
                mood: "formula_gold",
                draw: {
                  kind: "worked_answer",
                  id: "lr_we_ans",
                  finalAnswer: "Keep 0 < η < 1.0 (sweet spot ~0.05–0.2) to guarantee smooth convergence.",
                },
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
