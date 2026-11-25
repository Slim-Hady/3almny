import assert from "node:assert/strict";
import {
  buildIsoArrowPath,
  computeIsoOrigin,
  DEFAULT_TILE_H,
  DEFAULT_TILE_W,
  DEFAULT_Z_STEP,
  getCubeFacePolygons,
  getNodeDepthKey,
  ISO_ARROW_COLORS,
  ISO_NODE_PALETTE,
  ISO_PACKET_COLORS,
  ISO_VIEWBOX_HEIGHT,
  ISO_VIEWBOX_WIDTH,
  projectIso,
  sortNodesBackToFront,
  truncateIsoText,
} from "@/lib/visual-lesson/iso-math";
import type {
  VisualArrowStyle,
  VisualNodeStyle,
  VisualPacketColor,
} from "@/lib/visual-lesson/types";

let passed = 0;
let failed = 0;

function test(name: string, fn: () => void): void {
  try {
    fn();
    passed++;
    console.log(`  PASS  ${name}`);
  } catch (err) {
    failed++;
    console.error(`  FAIL  ${name}`);
    console.error(`        ${err instanceof Error ? err.message : String(err)}`);
  }
}

console.log("\n=== Test 1: Isometric Math & Palettes (iso-math.ts) ===\n");

test("projectIso maps origin (0,0,0) to (originX, originY)", () => {
  const pt = projectIso(0, 0, 0, 380, 140);
  assert.equal(pt.sx, 380);
  assert.equal(pt.sy, 140);
});

test("projectIso preserves 2:1 isometric symmetry across X and Y axes", () => {
  const origin = projectIso(0, 0, 0, 400, 200, DEFAULT_TILE_W, DEFAULT_TILE_H, DEFAULT_Z_STEP);
  const posX = projectIso(1, 0, 0, 400, 200, DEFAULT_TILE_W, DEFAULT_TILE_H, DEFAULT_Z_STEP);
  const posY = projectIso(0, 1, 0, 400, 200, DEFAULT_TILE_W, DEFAULT_TILE_H, DEFAULT_Z_STEP);
  const diag = projectIso(1, 1, 0, 400, 200, DEFAULT_TILE_W, DEFAULT_TILE_H, DEFAULT_Z_STEP);

  assert.equal(posX.sx - origin.sx, DEFAULT_TILE_W / 2);
  assert.equal(posX.sy - origin.sy, DEFAULT_TILE_H / 2);
  assert.equal(posY.sx - origin.sx, -DEFAULT_TILE_W / 2);
  assert.equal(posY.sy - origin.sy, DEFAULT_TILE_H / 2);

  // Horizontal symmetry: +X and +Y mirror around originX with equal sy
  assert.equal(posX.sx - origin.sx, -(posY.sx - origin.sx));
  assert.equal(posX.sy, posY.sy);

  // Diagonal (1,1,0) lies directly below origin by tileH
  assert.equal(diag.sx, origin.sx);
  assert.equal(diag.sy, origin.sy + DEFAULT_TILE_H);

  // 2:1 ratio between tileW and tileH
  assert.equal((posX.sx - origin.sx) / (posX.sy - origin.sy), 2);
});

test("projectIso lifts sy upward by z * zStep without shifting sx", () => {
  const base = projectIso(2, 1, 0, 380, 140, 100, 50, 30);
  const lifted = projectIso(2, 1, 3, 380, 140, 100, 50, 30);
  assert.equal(lifted.sx, base.sx);
  assert.equal(lifted.sy, base.sy - 90);
});

test("getNodeDepthKey uses exact Painter's Algorithm formula (gridX + gridY) * 10 + gridZ", () => {
  assert.equal(getNodeDepthKey({ gridX: 0, gridY: 0 }), 0);
  assert.equal(getNodeDepthKey({ gridX: 0, gridY: 0, gridZ: 2 }), 2);
  assert.equal(getNodeDepthKey({ gridX: 2, gridY: 3, gridZ: 1 }), 51);
  assert.equal(getNodeDepthKey({ gridX: 4, gridY: 3, gridZ: 4 }), 74);
});

test("sortNodesBackToFront orders back-to-front without mutating input", () => {
  const input = [
    { id: "front_high", gridX: 3, gridY: 2, gridZ: 2 },
    { id: "back_low", gridX: 0, gridY: 0, gridZ: 0 },
    { id: "mid_high", gridX: 1, gridY: 1, gridZ: 3 },
    { id: "mid_low", gridX: 1, gridY: 1, gridZ: 0 },
    { id: "front_low", gridX: 3, gridY: 2, gridZ: 0 },
    { id: "back_high", gridX: 0, gridY: 0, gridZ: 1 },
  ];
  const snapshot = input.map((n) => n.id);
  const sorted = sortNodesBackToFront(input);

  // Input array is untouched
  assert.deepEqual(
    input.map((n) => n.id),
    snapshot
  );

  assert.deepEqual(
    sorted.map((n) => n.id),
    ["back_low", "back_high", "mid_low", "mid_high", "front_low", "front_high"]
  );
});

test("computeIsoOrigin returns sensible defaults for empty node list", () => {
  const cfg = computeIsoOrigin([]);
  assert.equal(cfg.originX, ISO_VIEWBOX_WIDTH / 2);
  assert.equal(cfg.scale, 1);
  assert.equal(cfg.tileW, DEFAULT_TILE_W);
  assert.equal(cfg.tileH, DEFAULT_TILE_H);
  assert.equal(cfg.zStep, DEFAULT_Z_STEP);
});

test("computeIsoOrigin centers bounding box and keeps full 5x4x5 grid inside viewBox", () => {
  const nodes = [
    { gridX: 0, gridY: 0, gridZ: 0 },
    { gridX: 4, gridY: 0, gridZ: 0 },
    { gridX: 0, gridY: 3, gridZ: 0 },
    { gridX: 4, gridY: 3, gridZ: 0 },
    { gridX: 2, gridY: 1, gridZ: 4 },
  ];
  const cfg = computeIsoOrigin(nodes);
  assert.ok(cfg.scale > 0 && cfg.scale <= 1, `Expected scale in (0, 1], got ${cfg.scale}`);

  const projected = nodes.map((n) =>
    projectIso(n.gridX, n.gridY, n.gridZ, cfg.originX, cfg.originY, cfg.tileW, cfg.tileH, cfg.zStep)
  );

  const minX = Math.min(...projected.map((p) => p.sx));
  const maxX = Math.max(...projected.map((p) => p.sx));
  const minY = Math.min(...projected.map((p) => p.sy));
  const maxY = Math.max(...projected.map((p) => p.sy));

  // Centered horizontally on ISO_VIEWBOX_WIDTH / 2
  const centerX = (minX + maxX) / 2;
  assert.ok(
    Math.abs(centerX - ISO_VIEWBOX_WIDTH / 2) < 1e-6,
    `Expected centerX=${ISO_VIEWBOX_WIDTH / 2}, got ${centerX}`
  );

  // Centered vertically on usableCenterY (padTop=92, padBottom=92 => viewHeight/2)
  const centerY = (minY + maxY) / 2;
  assert.ok(
    Math.abs(centerY - ISO_VIEWBOX_HEIGHT / 2) < 1e-6,
    `Expected centerY=${ISO_VIEWBOX_HEIGHT / 2}, got ${centerY}`
  );

  // Inside viewBox bounds with padding
  assert.ok(minX >= 95 && maxX <= ISO_VIEWBOX_WIDTH - 95);
  assert.ok(minY >= 91 && maxY <= ISO_VIEWBOX_HEIGHT - 91);
});

test("buildIsoArrowPath generates straight, curved, and self-loop SVG paths cleanly", () => {
  const from = { sx: 200, sy: 220 };
  const to = { sx: 460, sy: 220 };

  const straight = buildIsoArrowPath(from, to, { curved: false });
  assert.match(straight.d, /^M [\d.-]+ [\d.-]+ Q [\d.-]+ [\d.-]+ [\d.-]+ [\d.-]+$/);
  assert.ok(Number.isFinite(straight.labelPoint.x) && Number.isFinite(straight.labelPoint.y));

  const curved = buildIsoArrowPath(from, to, { curved: true });
  assert.match(curved.d, /^M [\d.-]+ [\d.-]+ Q [\d.-]+ [\d.-]+ [\d.-]+ [\d.-]+$/);
  // Curved arc lifts significantly higher (smaller SVG y) than straight connector
  assert.ok(
    curved.labelPoint.y < straight.labelPoint.y - 10,
    `Expected curved labelY (${curved.labelPoint.y}) < straight labelY (${straight.labelPoint.y})`
  );

  // Nearly vertical curved arrow receives horizontal bias
  const verticalCurved = buildIsoArrowPath(
    { sx: 300, sy: 120 },
    { sx: 300, sy: 300 },
    { curved: true }
  );
  assert.ok(verticalCurved.labelPoint.x > 300, "Expected horizontal bias on vertical curved arc");

  // Explicit self-loop
  const explicitLoop = buildIsoArrowPath(from, to, { isSelfLoop: true });
  assert.match(explicitLoop.d, /^M [\d.-]+ [\d.-]+ C /);
  assert.ok(explicitLoop.labelPoint.y < from.sy - 40);

  // Implicit self-loop when endpoints are < 8px apart
  const implicitLoop = buildIsoArrowPath({ sx: 300, sy: 200 }, { sx: 303, sy: 202 });
  assert.match(implicitLoop.d, /^M [\d.-]+ [\d.-]+ C /);
});

test("getCubeFacePolygons produces 4-vertex polygons for all 5 faces", () => {
  const faces = getCubeFacePolygons(380, 200, 44, 22, 24);
  for (const key of ["top", "left", "right", "shadow", "topRing"] as const) {
    const vertices = faces[key].trim().split(/\s+/);
    assert.equal(vertices.length, 4, `Face "${key}" should have 4 vertices`);
    for (const v of vertices) {
      const [xStr, yStr] = v.split(",");
      assert.ok(Number.isFinite(Number(xStr)) && Number.isFinite(Number(yStr)));
    }
  }
});

test("ISO_NODE_PALETTE, ISO_ARROW_COLORS, and ISO_PACKET_COLORS have complete valid 3-face palettes", () => {
  const hexRegex = /^#[0-9A-Fa-f]{6}$/;

  const nodeStyles: VisualNodeStyle[] = [
    "coral_hatch",
    "cream",
    "mint",
    "butter",
    "lavender",
    "ochre",
    "rose",
    "dark",
  ];
  for (const style of nodeStyles) {
    const palette = ISO_NODE_PALETTE[style];
    assert.ok(palette, `Missing palette for style "${style}"`);
    assert.match(palette.top, hexRegex);
    assert.match(palette.left, hexRegex);
    assert.match(palette.right, hexRegex);
    assert.match(palette.text, hexRegex);
    assert.match(palette.sublabel, hexRegex);
    assert.match(palette.pillBg, hexRegex);
    assert.match(palette.pillText, hexRegex);
    assert.match(palette.stroke, hexRegex);
    // Distinct 3-face isometric shading
    assert.notEqual(palette.top, palette.left);
    assert.notEqual(palette.left, palette.right);
    assert.notEqual(palette.top, palette.right);
    assert.equal(palette.useHatch, style === "coral_hatch");
  }

  const arrowStyles: VisualArrowStyle[] = ["coral", "ink", "mint", "lavender"];
  for (const style of arrowStyles) {
    assert.match(ISO_ARROW_COLORS[style], hexRegex);
  }

  const packetColors: VisualPacketColor[] = ["coral", "butter", "mint", "lavender"];
  for (const color of packetColors) {
    const p = ISO_PACKET_COLORS[color];
    assert.match(p.fill, hexRegex);
    assert.match(p.text, hexRegex);
    assert.match(p.ring, hexRegex);
  }
});

test("truncateIsoText trims and appends ellipsis when exceeding maxLen", () => {
  assert.equal(truncateIsoText("  Agent  ", 10), "Agent");
  const truncated = truncateIsoText("Reinforcement Learning Policy Network", 16);
  assert.ok(truncated.length <= 16);
  assert.ok(truncated.endsWith("…"));
});

console.log(`\nSummary: ${passed} passed, ${failed} failed\n`);
if (failed > 0) {
  process.exit(1);
}
