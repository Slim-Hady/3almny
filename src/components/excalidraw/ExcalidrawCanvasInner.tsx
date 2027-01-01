"use client";

import "@excalidraw/excalidraw/index.css";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Excalidraw,
  exportToBlob,
  getCommonBounds,
  sceneCoordsToViewportCoords,
  zoomToFitBounds,
} from "@excalidraw/excalidraw";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import {
  EXCALIDRAW_FONT_FAMILY,
  EXCALIDRAW_PALETTE,
  isStudentExcalidrawElement,
  type BoardBounds,
  type CompiledExcalidrawElement,
  type ExcalidrawGradeElementSummary,
  type SerializedExcalidrawAppState,
} from "@/lib/excalidraw/types";

export interface ExcalidrawSceneSnapshot {
  elements: CompiledExcalidrawElement[];
  appState: SerializedExcalidrawAppState;
}

export interface StageAnchorPoint {
  x: number;
  y: number;
  side: "left" | "right";
}

export interface ScrollCameraOptions {
  minZoom?: number;
  maxZoom?: number;
  viewportZoomFactor?: number;
  padding?: number;
  duration?: number;
}

export interface ExcalidrawCanvasHandle {
  updateSceneNonDestructive: (aiElements: CompiledExcalidrawElement[]) => void;
  replaceSceneElements: (
    elements: CompiledExcalidrawElement[],
    appState?: SerializedExcalidrawAppState
  ) => void;
  scrollToElements: (
    ids: string[],
    animate?: boolean,
    options?: ScrollCameraOptions
  ) => void;
  scrollToBounds: (
    bounds: BoardBounds,
    animate?: boolean,
    options?: ScrollCameraOptions
  ) => void;
  scrollToOverview: (animate?: boolean) => void;
  sceneToViewport: (
    sceneX: number,
    sceneY: number
  ) => { x: number; y: number } | null;
  getElementsStageAnchor: (ids: string[]) => StageAnchorPoint | null;
  dropVoiceStickyNote: (
    text: string,
    topicBounds?: BoardBounds,
    topicNumber?: number
  ) => void;
  exportPngBase64: () => Promise<string | undefined>;
  exportExcalidrawFile: (fileName: string) => void;
  getStudentElementSummary: () => ExcalidrawGradeElementSummary[];
  getSceneSnapshot: () => ExcalidrawSceneSnapshot;
}

export interface ExcalidrawCanvasInnerProps {
  handleRef: React.MutableRefObject<ExcalidrawCanvasHandle | null>;
  initialElements?: CompiledExcalidrawElement[];
  initialAppState?: SerializedExcalidrawAppState;
  onApiReady?: () => void;
  onSceneChange?: (snapshot: ExcalidrawSceneSnapshot) => void;
  onViewportChange?: () => void;
}

function wrapStickyText(text: string, maxChars = 28): string {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    if (!current) {
      current = word;
    } else if (current.length + 1 + word.length <= maxChars) {
      current += ` ${word}`;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, 8).join("\n");
}

function serializeAppState(
  rawState: Record<string, unknown> | undefined
): SerializedExcalidrawAppState {
  const zoomObj = rawState?.zoom as { value?: number } | undefined;
  return {
    viewBackgroundColor:
      typeof rawState?.viewBackgroundColor === "string"
        ? rawState.viewBackgroundColor
        : EXCALIDRAW_PALETTE.warmPaper,
    scrollX: typeof rawState?.scrollX === "number" ? rawState.scrollX : 0,
    scrollY: typeof rawState?.scrollY === "number" ? rawState.scrollY : 0,
    zoom:
      typeof zoomObj?.value === "number" ? { value: zoomObj.value } : { value: 1 },
    gridSize:
      typeof rawState?.gridSize === "number" ? rawState.gridSize : 20,
    theme: "light",
  };
}

function computeElementsFingerprint(
  elements: readonly CompiledExcalidrawElement[]
): string {
  let count = 0;
  let sum = 0;
  for (let i = 0; i < elements.length; i += 1) {
    const el = elements[i];
    if (!el || el.isDeleted) continue;
    count += 1;
    sum = (sum + (el.version ?? 1) * 31 + (el.versionNonce ?? 0)) | 0;
  }
  return `${count}:${sum}`;
}

export default function ExcalidrawCanvasInner({
  handleRef,
  initialElements = [],
  initialAppState,
  onApiReady,
  onSceneChange,
  onViewportChange,
}: ExcalidrawCanvasInnerProps) {
  const [excalidrawAPI, setExcalidrawAPI] =
    useState<ExcalidrawImperativeAPI | null>(null);
  const hostRef = useRef<HTMLDivElement | null>(null);
  const apiRef = useRef<ExcalidrawImperativeAPI | null>(null);
  const isProgrammaticRef = useRef(false);
  const programmaticTimerRef = useRef<number | null>(null);
  const lastFingerprintRef = useRef<string>("");
  const lastViewportKeyRef = useRef<string>("");
  const viewportRafRef = useRef<number | null>(null);
  const cameraRafRef = useRef<number | null>(null);
  const stickyCountRef = useRef(0);
  const onSceneChangeRef = useRef(onSceneChange);
  const onApiReadyRef = useRef(onApiReady);
  const onViewportChangeRef = useRef(onViewportChange);

  useEffect(() => {
    onSceneChangeRef.current = onSceneChange;
  }, [onSceneChange]);

  useEffect(() => {
    onApiReadyRef.current = onApiReady;
  }, [onApiReady]);

  useEffect(() => {
    onViewportChangeRef.current = onViewportChange;
  }, [onViewportChange]);

  const cancelCameraAnimation = useCallback(() => {
    if (cameraRafRef.current !== null) {
      window.cancelAnimationFrame(cameraRafRef.current);
      cameraRafRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      if (viewportRafRef.current !== null) {
        window.cancelAnimationFrame(viewportRafRef.current);
      }
      if (programmaticTimerRef.current !== null) {
        window.clearTimeout(programmaticTimerRef.current);
      }
      cancelCameraAnimation();
    };
  }, [cancelCameraAnimation]);

  // Cancel any smooth camera glide immediately if the student manually grabs/zooms the canvas
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const stopCam = () => cancelCameraAnimation();
    host.addEventListener("pointerdown", stopCam, { passive: true });
    host.addEventListener("wheel", stopCam, { passive: true });
    return () => {
      host.removeEventListener("pointerdown", stopCam);
      host.removeEventListener("wheel", stopCam);
    };
  }, [cancelCameraAnimation]);

  const handleApiMount = useCallback((api: ExcalidrawImperativeAPI) => {
    apiRef.current = api;
    setExcalidrawAPI(api);
  }, []);

  useEffect(() => {
    if (!excalidrawAPI) {
      handleRef.current = null;
      return;
    }

    const animateCameraTo = (
      targetScrollX: number,
      targetScrollY: number,
      targetZoom: number,
      animate: boolean,
      durationMs: number
    ) => {
      const api = apiRef.current;
      if (!api) return;
      cancelCameraAnimation();

      const appState = api.getAppState();
      const startScrollX =
        typeof appState.scrollX === "number" ? appState.scrollX : 0;
      const startScrollY =
        typeof appState.scrollY === "number" ? appState.scrollY : 0;
      const startZoom =
        typeof appState.zoom?.value === "number" ? appState.zoom.value : 1;

      const reduced =
        typeof window !== "undefined" &&
        window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

      if (
        !animate ||
        reduced ||
        durationMs <= 0 ||
        (Math.abs(targetScrollX - startScrollX) < 1 &&
          Math.abs(targetScrollY - startScrollY) < 1 &&
          Math.abs(targetZoom - startZoom) < 0.005)
      ) {
        api.updateScene({
          appState: {
            scrollX: targetScrollX,
            scrollY: targetScrollY,
            zoom: { value: targetZoom },
          } as unknown as Parameters<
            ExcalidrawImperativeAPI["updateScene"]
          >[0]["appState"],
        });
        onViewportChangeRef.current?.();
        return;
      }

      const startTime = performance.now();
      const step = (now: number) => {
        const liveApi = apiRef.current;
        if (!liveApi) {
          cameraRafRef.current = null;
          return;
        }
        const rawT = Math.min(1, (now - startTime) / durationMs);
        // Smooth easeOutCubic movie-camera glide
        const ease = 1 - Math.pow(1 - rawT, 3);
        const curScrollX = startScrollX + (targetScrollX - startScrollX) * ease;
        const curScrollY = startScrollY + (targetScrollY - startScrollY) * ease;
        const curZoom = startZoom + (targetZoom - startZoom) * ease;

        liveApi.updateScene({
          appState: {
            scrollX: curScrollX,
            scrollY: curScrollY,
            zoom: { value: curZoom },
          } as unknown as Parameters<
            ExcalidrawImperativeAPI["updateScene"]
          >[0]["appState"],
        });
        onViewportChangeRef.current?.();

        if (rawT < 1) {
          cameraRafRef.current = window.requestAnimationFrame(step);
        } else {
          cameraRafRef.current = null;
        }
      };

      cameraRafRef.current = window.requestAnimationFrame(step);
    };

    const handle: ExcalidrawCanvasHandle = {
      updateSceneNonDestructive: (aiElements) => {
        const api = apiRef.current;
        if (!api) return;
        const current = api.getSceneElements() as unknown as CompiledExcalidrawElement[];
        const preservedStudent = current.filter(
          (el) => !el.isDeleted && isStudentExcalidrawElement(el)
        );
        const merged = [...aiElements, ...preservedStudent];
        isProgrammaticRef.current = true;
        if (programmaticTimerRef.current !== null) {
          window.clearTimeout(programmaticTimerRef.current);
        }
        lastFingerprintRef.current = computeElementsFingerprint(merged);
        api.updateScene({
          elements: merged as unknown as Parameters<
            ExcalidrawImperativeAPI["updateScene"]
          >[0]["elements"],
        });
        programmaticTimerRef.current = window.setTimeout(() => {
          isProgrammaticRef.current = false;
          programmaticTimerRef.current = null;
        }, 140);
      },

      replaceSceneElements: (elements, appState) => {
        const api = apiRef.current;
        if (!api) return;
        cancelCameraAnimation();
        isProgrammaticRef.current = true;
        if (programmaticTimerRef.current !== null) {
          window.clearTimeout(programmaticTimerRef.current);
        }
        lastFingerprintRef.current = computeElementsFingerprint(elements);
        api.updateScene({
          elements: elements as unknown as Parameters<
            ExcalidrawImperativeAPI["updateScene"]
          >[0]["elements"],
          appState: {
            viewBackgroundColor:
              appState?.viewBackgroundColor ?? EXCALIDRAW_PALETTE.warmPaper,
            theme: "light",
            ...(typeof appState?.scrollX === "number"
              ? { scrollX: appState.scrollX }
              : {}),
            ...(typeof appState?.scrollY === "number"
              ? { scrollY: appState.scrollY }
              : {}),
          } as unknown as Parameters<
            ExcalidrawImperativeAPI["updateScene"]
          >[0]["appState"],
        });
        programmaticTimerRef.current = window.setTimeout(() => {
          isProgrammaticRef.current = false;
          programmaticTimerRef.current = null;
        }, 160);
      },

      scrollToBounds: (bounds, animate = true, options) => {
        const api = apiRef.current;
        if (!api) return;
        try {
          const rawAppState = api.getAppState();
          const hostRect = hostRef.current?.getBoundingClientRect();
          const effectiveWidth =
            rawAppState.width && rawAppState.width > 100
              ? rawAppState.width
              : Math.max(640, Math.round(hostRect?.width ?? 1120));
          const effectiveHeight =
            rawAppState.height && rawAppState.height > 100
              ? rawAppState.height
              : Math.max(480, Math.round(hostRect?.height ?? 640));
          const appState = {
            ...rawAppState,
            width: effectiveWidth,
            height: effectiveHeight,
          };
          const pad = options?.padding ?? 88;
          const fitted = zoomToFitBounds({
            bounds: [
              bounds.x - pad,
              bounds.y - pad,
              bounds.x + bounds.width + pad,
              bounds.y + bounds.height + pad,
            ],
            appState,
            fitToViewport: true,
            viewportZoomFactor: options?.viewportZoomFactor ?? 0.86,
            minZoom: options?.minZoom ?? 0.72,
            maxZoom: options?.maxZoom ?? 1.12,
            canvasOffsets: { top: 78, bottom: 28, left: 24, right: 24 },
          });
          const nextState = fitted.appState as {
            scrollX: number;
            scrollY: number;
            zoom: { value: number };
          };
          if (
            !Number.isFinite(nextState.scrollX) ||
            !Number.isFinite(nextState.scrollY) ||
            !Number.isFinite(nextState.zoom?.value)
          ) {
            return;
          }
          animateCameraTo(
            nextState.scrollX,
            nextState.scrollY,
            nextState.zoom.value,
            animate,
            options?.duration ?? 520
          );
        } catch {
          // Non-fatal camera fallback
        }
      },

      sceneToViewport: (sceneX, sceneY) => {
        const api = apiRef.current;
        const host = hostRef.current;
        if (!api || !host) return null;
        const appState = api.getAppState();
        const pt = sceneCoordsToViewportCoords({ sceneX, sceneY }, appState);
        const x = pt.x - appState.offsetLeft;
        const y = pt.y - appState.offsetTop;
        const rect = host.getBoundingClientRect();
        if (x < -40 || x > rect.width + 40 || y < -40 || y > rect.height + 40) {
          return null;
        }
        return { x, y };
      },

      scrollToElements: (ids, animate = true, options) => {
        const api = apiRef.current;
        if (!api || ids.length === 0) return;
        const idSet = new Set(ids);
        const scene = api.getSceneElements();
        const targets = scene.filter(
          (el) => !el.isDeleted && idSet.has(el.id)
        );
        if (targets.length === 0) return;

        try {
          const appState = api.getAppState();
          const [minX, minY, maxX, maxY] = getCommonBounds(targets);
          const pad = options?.padding ?? 88;
          const fitted = zoomToFitBounds({
            bounds: [minX - pad, minY - pad, maxX + pad, maxY + pad],
            appState,
            fitToViewport: true,
            viewportZoomFactor: options?.viewportZoomFactor ?? 0.84,
            minZoom: options?.minZoom ?? 0.78,
            maxZoom: options?.maxZoom ?? 1.15,
            canvasOffsets: { top: 78, bottom: 24, left: 24, right: 24 },
          });
          const nextState = fitted.appState as {
            scrollX: number;
            scrollY: number;
            zoom: { value: number };
          };
          animateCameraTo(
            nextState.scrollX,
            nextState.scrollY,
            nextState.zoom.value,
            animate,
            options?.duration ?? 480
          );
        } catch {
          api.scrollToContent(targets, { fitToViewport: false, animate });
        }
      },

      scrollToOverview: (animate = true) => {
        const api = apiRef.current;
        if (!api) return;
        cancelCameraAnimation();
        const scene = api.getSceneElements().filter((el) => !el.isDeleted);
        if (scene.length === 0) return;
        try {
          const appState = api.getAppState();
          const [minX, minY, maxX, maxY] = getCommonBounds(scene);
          const fitted = zoomToFitBounds({
            bounds: [minX - 60, minY - 60, maxX + 60, maxY + 60],
            appState,
            fitToViewport: true,
            viewportZoomFactor: 0.88,
            minZoom: 0.25,
            maxZoom: 1.0,
            canvasOffsets: { top: 56, bottom: 24, left: 24, right: 24 },
          });
          const nextState = fitted.appState as {
            scrollX: number;
            scrollY: number;
            zoom: { value: number };
          };
          animateCameraTo(
            nextState.scrollX,
            nextState.scrollY,
            nextState.zoom.value,
            animate,
            520
          );
        } catch {
          api.scrollToContent(scene, { fitToViewport: true, animate });
        }
      },

      getElementsStageAnchor: (ids) => {
        const api = apiRef.current;
        const host = hostRef.current;
        if (!api || !host || ids.length === 0) return null;

        const rect = host.getBoundingClientRect();
        if (rect.width < 520 || rect.height < 260) return null;

        const idSet = new Set(ids);
        const scene = api
          .getSceneElements()
          .filter((el) => !el.isDeleted && idSet.has(el.id));
        if (scene.length === 0) return null;

        // Prefer primary diagram nodes/boxes over connector arrows so pure 3almny Pixel stands beside the concept!
        const nonArrowTargets = scene.filter(
          (el) => el.type !== "arrow" && el.type !== "line"
        );
        const targets = nonArrowTargets.length > 0 ? nonArrowTargets : scene;
        const [minX, minY, maxX, maxY] = getCommonBounds(targets);

        const appState = api.getAppState();
        const leftPt = sceneCoordsToViewportCoords(
          { sceneX: minX, sceneY: (minY + maxY) / 2 },
          appState
        );
        const rightPt = sceneCoordsToViewportCoords(
          { sceneX: maxX, sceneY: (minY + maxY) / 2 },
          appState
        );

        const screenMinX = leftPt.x - appState.offsetLeft;
        const screenMaxX = rightPt.x - appState.offsetLeft;
        const screenMidY = leftPt.y - appState.offsetTop;

        // Compact pure 3almny Pixel sprite (44x44, parked clear of ink!)
        const spriteW = 44;
        const spriteH = 44;
        const padX = 24;
        const topSafe = 76;
        const bottomSafe = rect.height - spriteH - 24;

        // Park the sprite well clear of the active diagram (28px gutter) so it never covers drawing.
        // If neither side fits, dock it top-right away from the mentor band.

        let x: number;
        let side: "left" | "right";
        if (screenMaxX + 28 + spriteW <= rect.width - padX) {
          x = Math.max(padX, screenMaxX + 28);
          side = "right";
        } else if (screenMinX - 28 - spriteW >= padX) {
          x = Math.min(rect.width - spriteW - padX, screenMinX - spriteW - 28);
          side = "left";
        } else {
          x = rect.width - spriteW - padX;
          side = "right";
        }

        const y = Math.max(
          topSafe,
          Math.min(bottomSafe, screenMidY - spriteH / 2)
        );

        return {
          x: Math.round(x),
          y: Math.round(y),
          side,
        };
      },

      dropVoiceStickyNote: (text, topicBounds, topicNumber = 1) => {
        const api = apiRef.current;
        if (!api || !text.trim()) return;

        const current = api.getSceneElements() as unknown as CompiledExcalidrawElement[];
        const idx = stickyCountRef.current;
        stickyCountRef.current += 1;

        const wrapped = wrapStickyText(text.trim(), 28);
        const lineCount = wrapped.split("\n").length;
        const noteW = 270;
        const noteH = Math.max(76, 32 + lineCount * 22);

        const baseX = topicBounds
          ? topicBounds.x + 60 + (idx % 3) * 290
          : 120 + (idx % 3) * 290;
        const baseY = topicBounds
          ? topicBounds.y + topicBounds.height - noteH - 96 - Math.floor(idx / 3) * 110
          : 140 + Math.floor(idx / 3) * 120;

        const noteId = `voice_note_${Date.now()}_${idx}`;
        const textId = `${noteId}_txt`;
        const seed = Math.floor(Math.random() * 1_000_000) + 1;
        const now = Date.now();

        const stickyRect: CompiledExcalidrawElement = {
          id: noteId,
          type: "rectangle",
          x: Math.round(baseX),
          y: Math.round(baseY),
          width: noteW,
          height: noteH,
          angle: 0,
          strokeColor: EXCALIDRAW_PALETTE.charcoal,
          backgroundColor: EXCALIDRAW_PALETTE.butterSoft,
          fillStyle: "solid",
          strokeWidth: 2,
          strokeStyle: "solid",
          roughness: 1,
          opacity: 100,
          groupIds: [],
          frameId: null,
          roundness: { type: 3 },
          seed,
          version: 1,
          versionNonce: seed + 3,
          isDeleted: false,
          boundElements: [{ id: textId, type: "text" }],
          updated: now,
          link: null,
          locked: false,
          customData: {
            source: "student_voice",
            topicNumber,
          },
        };

        const stickyText: CompiledExcalidrawElement = {
          id: textId,
          type: "text",
          x: Math.round(baseX + 12),
          y: Math.round(baseY + 10),
          width: noteW - 24,
          height: noteH - 20,
          angle: 0,
          strokeColor: EXCALIDRAW_PALETTE.charcoal,
          backgroundColor: "transparent",
          fillStyle: "solid",
          strokeWidth: 1,
          strokeStyle: "solid",
          roughness: 0,
          opacity: 100,
          groupIds: [],
          frameId: null,
          roundness: null,
          seed: seed + 11,
          version: 1,
          versionNonce: seed + 13,
          isDeleted: false,
          boundElements: null,
          updated: now,
          link: null,
          locked: false,
          text: wrapped,
          originalText: wrapped,
          fontSize: 16,
          fontFamily: EXCALIDRAW_FONT_FAMILY.VIRGIL,
          textAlign: "left",
          verticalAlign: "middle",
          containerId: noteId,
          lineHeight: 1.25,
          autoResize: true,
          customData: {
            source: "student_voice",
            topicNumber,
          },
        };

        const nextElements = [...current, stickyRect, stickyText];
        api.updateScene({
          elements: nextElements as unknown as Parameters<
            ExcalidrawImperativeAPI["updateScene"]
          >[0]["elements"],
        });

        try {
          api.scrollToContent(
            [stickyRect] as unknown as Parameters<
              ExcalidrawImperativeAPI["scrollToContent"]
            >[0],
            { fitToViewport: false, animate: true, duration: 320 }
          );
        } catch {
          // Non-fatal scroll fallback
        }
      },

      exportPngBase64: async () => {
        const api = apiRef.current;
        if (!api) return undefined;
        const activeElements = api
          .getSceneElements()
          .filter((el) => !el.isDeleted);
        if (activeElements.length === 0) return undefined;

        try {
          const blob = await Promise.race<Blob | null>([
            exportToBlob({
              elements: activeElements,
              appState: {
                ...api.getAppState(),
                viewBackgroundColor: EXCALIDRAW_PALETTE.warmPaper,
                exportWithDarkMode: false,
                exportBackground: true,
              },
              files: api.getFiles(),
              mimeType: "image/png",
              maxWidthOrHeight: 1280,
            }),
            new Promise<null>((resolve) => {
              window.setTimeout(() => resolve(null), 3500);
            }),
          ]);
          if (!blob) return undefined;

          // Downscale cleanly on an offscreen canvas to cap payload width <= 1280px
          const imageUrl = URL.createObjectURL(blob);
          try {
            const img = await new Promise<HTMLImageElement>((resolve, reject) => {
              const el = new Image();
              el.onload = () => resolve(el);
              el.onerror = () => reject(new Error("PNG decode failed"));
              el.src = imageUrl;
            });

            const maxW = 1280;
            const scale = img.width > maxW ? maxW / img.width : 1;
            const targetW = Math.max(1, Math.round(img.width * scale));
            const targetH = Math.max(1, Math.round(img.height * scale));

            const canvas = document.createElement("canvas");
            canvas.width = targetW;
            canvas.height = targetH;
            const ctx = canvas.getContext("2d");
            if (!ctx) return undefined;
            ctx.fillStyle = EXCALIDRAW_PALETTE.warmPaper;
            ctx.fillRect(0, 0, targetW, targetH);
            ctx.drawImage(img, 0, 0, targetW, targetH);

            const dataUrl = canvas.toDataURL("image/png");
            return dataUrl.replace(/^data:image\/png;base64,/, "");
          } finally {
            URL.revokeObjectURL(imageUrl);
          }
        } catch {
          return undefined;
        }
      },

      exportExcalidrawFile: (fileName) => {
        const api = apiRef.current;
        if (!api) return;
        const elements = api.getSceneElements().filter((el) => !el.isDeleted);
        const appState = serializeAppState(
          api.getAppState() as unknown as Record<string, unknown>
        );
        const payload = {
          type: "excalidraw",
          version: 2,
          source: "https://3almny.app",
          elements,
          appState: {
            viewBackgroundColor: appState.viewBackgroundColor,
            gridSize: appState.gridSize ?? 20,
          },
          files: api.getFiles() ?? {},
        };

        const blob = new Blob([JSON.stringify(payload, null, 2)], {
          type: "application/json",
        });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        const safeName = fileName
          .replace(/[^a-z0-9-_]+/gi, "-")
          .replace(/^-+|-+$/g, "")
          .toLowerCase();
        link.href = url;
        link.download = `${safeName || "3almny-board"}.excalidraw`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        URL.revokeObjectURL(url);
      },

      getStudentElementSummary: () => {
        const api = apiRef.current;
        if (!api) return [];
        const all = api
          .getSceneElements()
          .filter((el) => !el.isDeleted) as unknown as CompiledExcalidrawElement[];
        const studentEls = all.filter((el) => isStudentExcalidrawElement(el));

        const textByContainer = new Map<string, string>();
        for (const el of studentEls) {
          if (el.type === "text" && el.containerId && el.text) {
            textByContainer.set(el.containerId, el.text.trim());
          }
        }

        const summary: ExcalidrawGradeElementSummary[] = [];
        for (const el of studentEls) {
          if (el.type === "text" && el.containerId) continue;
          const boundText = textByContainer.get(el.id);
          const ownText = el.type === "text" ? el.text?.trim() : undefined;
          const text = boundText || ownText;
          summary.push(text ? { type: el.type, text } : { type: el.type });
        }
        return summary.slice(0, 60);
      },

      getSceneSnapshot: () => {
        const api = apiRef.current;
        if (!api) {
          return {
            elements: [],
            appState: {
              viewBackgroundColor: EXCALIDRAW_PALETTE.warmPaper,
              gridSize: 20,
              theme: "light",
            },
          };
        }
        const elements = (
          api.getSceneElements() as unknown as CompiledExcalidrawElement[]
        ).filter((el) => !el.isDeleted);
        const appState = serializeAppState(
          api.getAppState() as unknown as Record<string, unknown>
        );
        return { elements, appState };
      },
    };

    handleRef.current = handle;

    // Wait for Excalidraw's async initialData hydration & viewport measurement to finish
    // before notifying parent, so Step 1 elements and camera framing are NEVER wiped on mount!
    let cancelled = false;
    let readyRaf: number | null = null;
    let readyTimer: number | null = null;
    let attempts = 0;
    const waitUntilHydrated = () => {
      if (cancelled) return;
      const st = excalidrawAPI.getAppState();
      const measured = (st.width ?? 0) > 100 && (st.height ?? 0) > 100;
      if (measured || attempts >= 18) {
        readyTimer = window.setTimeout(() => {
          if (!cancelled) onApiReadyRef.current?.();
        }, 60);
        return;
      }
      attempts += 1;
      readyRaf = window.requestAnimationFrame(waitUntilHydrated);
    };
    readyRaf = window.requestAnimationFrame(waitUntilHydrated);

    return () => {
      cancelled = true;
      if (readyRaf !== null) window.cancelAnimationFrame(readyRaf);
      if (readyTimer !== null) window.clearTimeout(readyTimer);
      cancelCameraAnimation();
      handleRef.current = null;
    };
  }, [cancelCameraAnimation, excalidrawAPI, handleRef]);

  // Freeze initialData once on mount so parent re-renders never re-trigger Excalidraw hydration
  const frozenInitialData = useMemo(
    () => ({
      elements: initialElements as unknown as NonNullable<
        Parameters<typeof Excalidraw>[0]["initialData"]
      > extends { elements?: infer E }
        ? E
        : never,
      appState: {
        viewBackgroundColor:
          initialAppState?.viewBackgroundColor ?? EXCALIDRAW_PALETTE.warmPaper,
        gridSize: initialAppState?.gridSize ?? 20,
        theme: "light" as const,
      },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  return (
    <div
      ref={hostRef}
      data-testid="excalidraw-canvas-host"
      className="h-full w-full [&_.excalidraw]:!font-sans [&_.excalidraw_.App-menu_top]:!z-10 [&_.excalidraw_.HintViewer]:!hidden [&_.excalidraw_.library-menu-control-button]:!hidden"
    >
      <Excalidraw
        excalidrawAPI={handleApiMount}
        theme="light"
        initialData={frozenInitialData}
        UIOptions={{
          canvasActions: {
            loadScene: false,
            export: false,
            saveAsImage: false,
            toggleTheme: false,
            changeViewBackgroundColor: false,
          },
        }}
        onChange={(elements, appState) => {
          const stateRec = appState as unknown as {
            scrollX?: number;
            scrollY?: number;
            zoom?: { value?: number };
          };
          const vpKey = `${Math.round(stateRec.scrollX ?? 0)}:${Math.round(stateRec.scrollY ?? 0)}:${Math.round((stateRec.zoom?.value ?? 1) * 100)}`;
          if (vpKey !== lastViewportKeyRef.current) {
            lastViewportKeyRef.current = vpKey;
            if (viewportRafRef.current === null) {
              viewportRafRef.current = window.requestAnimationFrame(() => {
                viewportRafRef.current = null;
                onViewportChangeRef.current?.();
              });
            }
          }

          if (isProgrammaticRef.current) return;
          const typedElements =
            elements as unknown as CompiledExcalidrawElement[];
          const fp = computeElementsFingerprint(typedElements);
          if (fp === lastFingerprintRef.current) return;
          lastFingerprintRef.current = fp;
          onSceneChangeRef.current?.({
            elements: typedElements.filter((el) => !el.isDeleted),
            appState: serializeAppState(
              appState as unknown as Record<string, unknown>
            ),
          });
        }}
      />
    </div>
  );
}
