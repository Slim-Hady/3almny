"use client";

import dynamic from "next/dynamic";
import { AlmyPixelDeskLoader } from "@/components/mascot/AlmyPixelLoader";
import type {
  ExcalidrawCanvasHandle,
  ExcalidrawCanvasInnerProps,
  ExcalidrawSceneSnapshot,
  ScrollCameraOptions,
  StageAnchorPoint,
} from "@/components/excalidraw/ExcalidrawCanvasInner";

export type {
  ExcalidrawCanvasHandle,
  ExcalidrawSceneSnapshot,
  ScrollCameraOptions,
  StageAnchorPoint,
};

const ExcalidrawCanvasInner = dynamic(
  () => import("@/components/excalidraw/ExcalidrawCanvasInner"),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full min-h-[520px] w-full items-center justify-center bg-[#FAF6EE] p-6">
        <div className="w-full max-w-md">
          <AlmyPixelDeskLoader
            title="Setting up your whiteboard..."
            sentence="Unrolling Warm Paper canvas & chalk tools..."
            compact
            showTip={false}
          />
        </div>
      </div>
    ),
  }
);

export function ExcalidrawCanvas(props: ExcalidrawCanvasInnerProps) {
  return <ExcalidrawCanvasInner {...props} />;
}
