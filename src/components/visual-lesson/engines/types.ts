import type { MascotMood } from "@/components/mascot/AlmyMascot";
import type {
  FlashcardRecallState,
  VisualCheckpoint,
  VisualModule,
  VisualStep,
} from "@/lib/visual-lesson/types";

export type PlaybackSpeed = 0.75 | 1 | 1.5;

export interface VisualEngineProps {
  module: VisualModule;
  step: VisualStep | null;
  stepIndex: number;
  isPlaying: boolean;
  playbackSpeed: PlaybackSpeed;
  replayNonce: number;
  activeCheckpoint: VisualCheckpoint | null;
  isCheckpointUnlocked: boolean;
  onNodeClick?: (nodeId: string) => void;
  highlightedNodeId?: string | null;
  wrongNodeId?: string | null;
  passedNodeId?: string | null;
  flashcardStates?: Record<string, FlashcardRecallState>;
  onFlashcardRate?: (cardId: string, state: FlashcardRecallState) => void;
  onCompanionReact?: (mood: MascotMood, message: string) => void;
}
