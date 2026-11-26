"use client";

import "@excalidraw/excalidraw/index.css";

import { useCallback, useEffect, useRef, useState } from "react";
import { Excalidraw, exportToBlob } from "@excalidraw/excalidraw";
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

export interface ExcalidrawCanvasHandle {
  updateSceneNonDestructive: (aiElements: CompiledExcalidrawElement[]) => void;
  replaceSceneElements: (
    elements: CompiledExcalidrawElement[],
    appState?: SerializedExcalidrawAppState
  ) => void;
  scrollToElements: (ids: string[], animate?: boolean) => void;
  scrollToOverview: (animate?: boolean) => void;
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
}: ExcalidrawCanvasInnerProps) {
  const [excalidrawAPI, setExcalidrawAPI] =
    useState<ExcalidrawImperativeAPI | null>(null);
  const apiRef = useRef<ExcalidrawImperativeAPI | null>(null);
  const isProgrammaticRef = useRef(false);
  const lastFingerprintRef = useRef<string>("");
  const stickyCountRef = useRef(0);
  const onSceneChangeRef = useRef(onSceneChange);
  const onApiReadyRef = useRef(onApiReady);

  useEffect(() => {
    onSceneChangeRef.current = onSceneChange;
  }, [onSceneChange]);

  useEffect(() => {
    onApiReadyRef.current = onApiReady;
  }, [onApiReady]);

  const handleApiMount = useCallback((api: ExcalidrawImperativeAPI) => {
    apiRef.current = api;
    setExcalidrawAPI(api);
  }, []);

  useEffect(() => {
    if (!excalidrawAPI) {
      handleRef.current = null;
      return;
    }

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
        lastFingerprintRef.current = computeElementsFingerprint(merged);
        api.updateScene({
          elements: merged as unknown as Parameters<
            ExcalidrawImperativeAPI["updateScene"]
          >[0]["elements"],
        });
        window.setTimeout(() => {
          isProgrammaticRef.current = false;
        }, 120);
      },

      replaceSceneElements: (elements, appState) => {
        const api = apiRef.current;
        if (!api) return;
        isProgrammaticRef.current = true;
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
        window.setTimeout(() => {
          isProgrammaticRef.current = false;
        }, 140);
      },

      scrollToElements: (ids, animate = true) => {
        const api = apiRef.current;
        if (!api || ids.length === 0) return;
        const idSet = new Set(ids);
        const scene = api.getSceneElements();
        const targets = scene.filter(
          (el) => !el.isDeleted && idSet.has(el.id)
        );
        if (targets.length === 0) return;
        try {
          api.scrollToContent(targets, {
            fitToViewport: true,
            viewportZoomFactor: 0.78,
            animate,
            duration: animate ? 420 : 0,
          });
        } catch {
          api.scrollToContent(targets, { fitToViewport: true, animate });
        }
      },

      scrollToOverview: (animate = true) => {
        const api = apiRef.current;
        if (!api) return;
        const scene = api.getSceneElements().filter((el) => !el.isDeleted);
        if (scene.length === 0) return;
        try {
          api.scrollToContent(scene, {
            fitToViewport: true,
            viewportZoomFactor: 0.86,
            animate,
            duration: animate ? 480 : 0,
          });
        } catch {
          api.scrollToContent(scene, { fitToViewport: true, animate });
        }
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
    onApiReadyRef.current?.();

    return () => {
      handleRef.current = null;
    };
  }, [excalidrawAPI, handleRef]);

  return (
    <div
      data-testid="excalidraw-canvas-host"
      className="h-full w-full [&_.excalidraw]:!font-sans [&_.excalidraw_.App-menu_top]:!z-10 [&_.excalidraw_.HintViewer]:!hidden [&_.excalidraw_.library-menu-control-button]:!hidden"
    >
      <Excalidraw
        excalidrawAPI={handleApiMount}
        theme="light"
        initialData={{
          elements: initialElements as unknown as NonNullable<
            Parameters<typeof Excalidraw>[0]["initialData"]
          > extends { elements?: infer E }
            ? E
            : never,
          appState: {
            viewBackgroundColor:
              initialAppState?.viewBackgroundColor ??
              EXCALIDRAW_PALETTE.warmPaper,
            gridSize: initialAppState?.gridSize ?? 20,
            theme: "light",
          },
        }}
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
