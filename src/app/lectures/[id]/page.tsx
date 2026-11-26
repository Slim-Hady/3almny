"use client";

import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  FileText,
  Layers,
  RefreshCw,
  RotateCcw,
} from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { BrandHeader } from "@/components/auth/BrandHeader";
import { AlmyPixelSprite } from "@/components/mascot/AlmyMascot";
import {
  AlmyConfirmModal,
  AlmyInlineLoader,
  AlmyPixelDeskLoader,
  AlmySlideImage,
} from "@/components/mascot/AlmyPixelLoader";
import {
  AlmyLectureCompanion,
  AlmySlideNoteBadge,
} from "@/components/mascot/InteractiveAlmyCompanion";
import {
  MarkdownTableBlock,
  MathBlock,
  RichMathText,
} from "@/components/math/MathRenderer";
import {
  CheatSheetStudio,
  type CheatSheetPhase,
} from "@/components/cheatsheet/CheatSheetStudio";
import {
  ExcalidrawStudio,
  type ExcalidrawReadyPayload,
  type ExcalidrawSessionPhase,
} from "@/components/excalidraw/ExcalidrawStudio";
import { SlideChatbotStudio } from "@/components/slide-chat/SlideChatbotStudio";
import {
  SummaryStudio,
  type SummaryModePhase,
} from "@/components/summary/SummaryStudio";
import {
  VisualLessonStudio,
  type VisualLessonSessionPhase,
} from "@/components/visual-lesson/VisualLessonStudio";
import {
  CheatSheetApiError,
  downloadCheatSheetPdf,
  fetchCheatSheet,
  generateCheatSheet,
} from "@/lib/cheatsheet/client";
import type {
  CheatSheetContent,
  CheatSheetMeta,
} from "@/lib/cheatsheet/types";
import { getDemoExcalidrawResponse } from "@/lib/demo/demo-excalidraw";
import {
  buildDemoSlideChatReply,
  getDemoCheatSheetResponse,
  getDemoSlideChatInitial,
  getDemoSummaryState,
} from "@/lib/demo/demo-learn-tools";
import {
  getDemoLectureDetail,
  getDemoVisualLessonResponse,
  isDemoLectureId,
} from "@/lib/demo/demo-visual-lessons";
import {
  ExcalidrawApiError,
  fetchExcalidrawTutor,
  generateExcalidrawPlan,
} from "@/lib/excalidraw/client";
import {
  fetchLectureDetail,
  LectureApiError,
  retryLectureProcessing,
} from "@/lib/lectures/client";
import type { LectureDetailResponse, SlideDetail } from "@/lib/lectures/types";
import { formatFileSize } from "@/lib/lectures/validation";
import {
  clearSlideChat,
  fetchSlideChat,
  sendSlideChat,
  SlideChatApiError,
} from "@/lib/slide-chat/client";
import type {
  SendSlideChatRequest,
  SlideChatMessageDto,
} from "@/lib/slide-chat/types";
import {
  downloadSummaryPdf,
  fetchSummaryState,
  generateSummary,
  SummaryApiError,
} from "@/lib/summary/client";
import type {
  DetailedSummaryBundle,
  FastSummaryBundle,
  SummaryModeKey,
} from "@/lib/summary/types";
import {
  fetchVisualLesson,
  generateVisualLesson,
  VisualLessonApiError,
} from "@/lib/visual-lesson/client";
import type { VisualLessonReadyResponse } from "@/lib/visual-lesson/types";

const STUDIO_TABS = [
  { id: "slides", label: "Slides", ready: true },
  { id: "visual", label: "1. Visual Lesson", ready: true },
  { id: "excalidraw", label: "2. Excalidraw Tutor", ready: true },
  { id: "summary", label: "3. Summary", ready: true },
  { id: "cheatsheet", label: "4. Cheat Sheet", ready: true },
  { id: "chat", label: "5. Slide Chatbot", ready: true },
] as const;

type SlideFilter = "all" | "study_content" | "logistics";
type ConfirmAction =
  | null
  | "generate_visual"
  | "rebuild_visual"
  | "generate_excalidraw"
  | "rebuild_excalidraw"
  | "rebuild_summary_detailed"
  | "rebuild_summary_fast"
  | "generate_cheatsheet"
  | "rebuild_cheatsheet"
  | "rescan_slides";

export default function LectureWorkspacePage() {
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const { user, status } = useAuth();

  const lectureId = params?.id ?? "";
  const isDemoLecture = isDemoLectureId(lectureId);
  const tabParam = searchParams.get("tab");
  const initialTab =
    tabParam === "visual" ||
    tabParam === "excalidraw" ||
    tabParam === "summary" ||
    tabParam === "cheatsheet" ||
    tabParam === "chat" ||
    tabParam === "slides"
      ? tabParam
      : isDemoLecture
        ? "visual"
        : "slides";

  const queueIds = useMemo(() => {
    const raw = searchParams.get("queue");
    if (!raw) return [];
    return raw
      .split(",")
      .map((id) => id.trim())
      .filter(Boolean);
  }, [searchParams]);

  const [detail, setDetail] = useState<LectureDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retrying, setRetrying] = useState(false);
  const [filter, setFilter] = useState<SlideFilter>("all");
  const [activeTab, setActiveTab] = useState<string>(initialTab);

  // Page-level non-blocking Visual Lesson session (survives tab switches!)
  const [visualPhase, setVisualPhase] =
    useState<VisualLessonSessionPhase>("idle");
  const [visualData, setVisualData] =
    useState<VisualLessonReadyResponse | null>(null);
  const [visualError, setVisualError] = useState<string | null>(null);
  const [visualRegenerating, setVisualRegenerating] = useState(false);
  const [showReadyToast, setShowReadyToast] = useState(false);

  // Page-level non-blocking Excalidraw Tutor session (survives tab switches!)
  const [excalidrawPhase, setExcalidrawPhase] =
    useState<ExcalidrawSessionPhase>("idle");
  const [excalidrawData, setExcalidrawData] =
    useState<ExcalidrawReadyPayload | null>(null);
  const [excalidrawError, setExcalidrawError] = useState<string | null>(null);
  const [excalidrawRegenerating, setExcalidrawRegenerating] = useState(false);
  const [showExcalidrawReadyToast, setShowExcalidrawReadyToast] =
    useState(false);

  // Page-level non-blocking Summary session (Detailed & Fast cached independently)
  const [detailedSummary, setDetailedSummary] =
    useState<DetailedSummaryBundle | null>(null);
  const [fastSummary, setFastSummary] = useState<FastSummaryBundle | null>(
    null
  );
  const [detailedSummaryPhase, setDetailedSummaryPhase] =
    useState<SummaryModePhase>("idle");
  const [fastSummaryPhase, setFastSummaryPhase] =
    useState<SummaryModePhase>("idle");
  const [detailedSummaryError, setDetailedSummaryError] = useState<
    string | null
  >(null);
  const [fastSummaryError, setFastSummaryError] = useState<string | null>(null);
  const [showSummaryReadyToast, setShowSummaryReadyToast] = useState(false);

  // Page-level non-blocking Cheat Sheet session
  const [cheatSheetPhase, setCheatSheetPhase] =
    useState<CheatSheetPhase>("idle");
  const [cheatSheetData, setCheatSheetData] =
    useState<CheatSheetContent | null>(null);
  const [cheatSheetMeta, setCheatSheetMeta] = useState<CheatSheetMeta | null>(
    null
  );
  const [cheatSheetError, setCheatSheetError] = useState<string | null>(null);
  const [cheatSheetRegenerating, setCheatSheetRegenerating] = useState(false);
  const [showCheatSheetReadyToast, setShowCheatSheetReadyToast] =
    useState(false);

  // Page-level Slide Chatbot session (persisted per lecture)
  const [chatMessages, setChatMessages] = useState<SlideChatMessageDto[]>([]);
  const [chatLoadingHistory, setChatLoadingHistory] = useState(false);
  const [chatSending, setChatSending] = useState(false);
  const [chatFollowUps, setChatFollowUps] = useState<string[]>([]);
  const [chatError, setChatError] = useState<string | null>(null);

  // Unified 3almny Pixel Confirmation Pop-Up state
  const [confirmAction, setConfirmAction] = useState<ConfirmAction>(null);

  useEffect(() => {
    if (isDemoLecture) return;
    if (status === "unauthenticated") {
      router.replace("/login");
    } else if (status === "demo") {
      router.replace("/library");
    }
  }, [status, router, isDemoLecture]);

  const loadDetail = useCallback(
    async (silent = false) => {
      if (!lectureId) return;
      if (isDemoLecture) {
        const demoDetail = getDemoLectureDetail(lectureId);
        if (demoDetail) {
          setDetail(demoDetail);
          setError(null);
        } else {
          setError("Demo lecture not found.");
        }
        setLoading(false);
        return;
      }

      if (!silent) setLoading(true);
      try {
        const data = await fetchLectureDetail(lectureId);
        setDetail(data);
        setError(null);
      } catch (err) {
        if (!silent) {
          setError(
            err instanceof LectureApiError
              ? err.message
              : "Could not load this lecture."
          );
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [lectureId, isDemoLecture]
  );

  useEffect(() => {
    if (isDemoLecture) {
      void loadDetail(false);
      return;
    }
    if (status === "authenticated" && user && !user.isDemo) {
      void loadDetail(false);
    }
  }, [status, user, loadDetail, isDemoLecture]);

  const isPreparing =
    !isDemoLecture &&
    (detail?.lecture.processingStatus === "extracting" ||
      detail?.lecture.processingStatus === "pending");

  const lectureReady =
    isDemoLecture || detail?.lecture.processingStatus === "ready";

  // Strict-Mode-safe $0 check for an existing cached Visual Lesson (never auto-generates)
  useEffect(() => {
    if (!lectureId) return;

    if (isDemoLecture) {
      const demo = getDemoVisualLessonResponse(lectureId);
      if (demo) {
        setVisualData(demo);
        setVisualPhase("ready");
        setVisualError(null);
      } else {
        setVisualData(null);
        setVisualPhase("error");
        setVisualError("Demo visual lesson not found.");
      }
      return;
    }

    if (!lectureReady) {
      return;
    }

    let active = true;
    setVisualPhase("checking");
    setVisualError(null);

    fetchVisualLesson(lectureId)
      .then((res) => {
        if (!active) return;
        if (res.status === "ready") {
          setVisualData(res);
          setVisualPhase("ready");
        } else {
          setVisualData(null);
          setVisualPhase("not_generated");
        }
      })
      .catch((err) => {
        if (!active) return;
        setVisualData(null);
        setVisualPhase("not_generated");
        setVisualError(
          err instanceof VisualLessonApiError ? err.message : null
        );
      });

    return () => {
      active = false;
    };
  }, [lectureId, isDemoLecture, lectureReady]);

  // Strict-Mode-safe $0 check for an existing cached Excalidraw Tutor plan (never auto-generates)
  useEffect(() => {
    if (!lectureId) return;

    if (isDemoLecture) {
      const demo = getDemoExcalidrawResponse(lectureId);
      if (demo) {
        setExcalidrawData(demo);
        setExcalidrawPhase("ready");
        setExcalidrawError(null);
      } else {
        setExcalidrawData(null);
        setExcalidrawPhase("error");
        setExcalidrawError("Demo whiteboard lesson not found.");
      }
      return;
    }

    if (!lectureReady) {
      return;
    }

    let active = true;
    setExcalidrawPhase("checking");
    setExcalidrawError(null);

    fetchExcalidrawTutor(lectureId)
      .then((res) => {
        if (!active) return;
        if (res.status === "ready") {
          setExcalidrawData(res);
          setExcalidrawPhase("ready");
        } else {
          setExcalidrawData(null);
          setExcalidrawPhase("not_generated");
        }
      })
      .catch((err) => {
        if (!active) return;
        setExcalidrawData(null);
        setExcalidrawPhase("not_generated");
        setExcalidrawError(
          err instanceof ExcalidrawApiError ? err.message : null
        );
      });

    return () => {
      active = false;
    };
  }, [lectureId, isDemoLecture, lectureReady]);

  // Strict-Mode-safe $0 check for cached Detailed & Fast Summaries (never auto-generates)
  useEffect(() => {
    if (!lectureId) return;

    if (isDemoLecture) {
      const demo = getDemoSummaryState(lectureId);
      if (demo) {
        setDetailedSummary(demo.detailed);
        setFastSummary(demo.fast);
        setDetailedSummaryPhase(demo.detailed ? "ready" : "idle");
        setFastSummaryPhase(demo.fast ? "ready" : "idle");
        setDetailedSummaryError(null);
        setFastSummaryError(null);
      }
      return;
    }

    if (!lectureReady) return;

    let active = true;
    setDetailedSummaryPhase("checking");
    setFastSummaryPhase("checking");
    setDetailedSummaryError(null);
    setFastSummaryError(null);

    fetchSummaryState(lectureId)
      .then((res) => {
        if (!active) return;
        setDetailedSummary(res.detailed);
        setFastSummary(res.fast);
        setDetailedSummaryPhase(res.detailed ? "ready" : "idle");
        setFastSummaryPhase(res.fast ? "ready" : "idle");
      })
      .catch(() => {
        if (!active) return;
        setDetailedSummary(null);
        setFastSummary(null);
        setDetailedSummaryPhase("idle");
        setFastSummaryPhase("idle");
      });

    return () => {
      active = false;
    };
  }, [lectureId, isDemoLecture, lectureReady]);

  // Strict-Mode-safe $0 check for cached Cheat Sheet (never auto-generates)
  useEffect(() => {
    if (!lectureId) return;

    if (isDemoLecture) {
      const demo = getDemoCheatSheetResponse(lectureId);
      if (demo && demo.status === "ready") {
        setCheatSheetData(demo.cheatSheet);
        setCheatSheetMeta(demo.meta);
        setCheatSheetPhase("ready");
        setCheatSheetError(null);
      } else {
        setCheatSheetData(null);
        setCheatSheetMeta(null);
        setCheatSheetPhase("not_generated");
      }
      return;
    }

    if (!lectureReady) return;

    let active = true;
    setCheatSheetPhase("checking");
    setCheatSheetError(null);

    fetchCheatSheet(lectureId)
      .then((res) => {
        if (!active) return;
        if (res.status === "ready") {
          setCheatSheetData(res.cheatSheet);
          setCheatSheetMeta(res.meta);
          setCheatSheetPhase("ready");
        } else {
          setCheatSheetData(null);
          setCheatSheetMeta(null);
          setCheatSheetPhase("not_generated");
        }
      })
      .catch(() => {
        if (!active) return;
        setCheatSheetData(null);
        setCheatSheetMeta(null);
        setCheatSheetPhase("not_generated");
      });

    return () => {
      active = false;
    };
  }, [lectureId, isDemoLecture, lectureReady]);

  // Load saved Slide Chatbot history for this lecture
  useEffect(() => {
    if (!lectureId) return;

    if (isDemoLecture) {
      const demo = getDemoSlideChatInitial(lectureId);
      setChatMessages(demo?.messages ?? []);
      setChatFollowUps([]);
      setChatError(null);
      setChatLoadingHistory(false);
      return;
    }

    if (!lectureReady) return;

    let active = true;
    setChatLoadingHistory(true);
    setChatError(null);

    fetchSlideChat(lectureId)
      .then((res) => {
        if (!active) return;
        setChatMessages(res.messages);
      })
      .catch(() => {
        if (!active) return;
        setChatMessages([]);
      })
      .finally(() => {
        if (active) setChatLoadingHistory(false);
      });

    return () => {
      active = false;
    };
  }, [lectureId, isDemoLecture, lectureReady]);

  useEffect(() => {
    if (!isPreparing) return;
    const timer = window.setInterval(() => {
      void loadDetail(true);
    }, 2000);
    return () => window.clearInterval(timer);
  }, [isPreparing, loadDetail]);

  const runVisualGeneration = useCallback(
    async (force: boolean) => {
      if (!lectureId || isDemoLecture) return;
      if (force) {
        setVisualRegenerating(true);
      } else {
        setVisualPhase("generating");
      }
      setVisualError(null);
      setShowReadyToast(false);

      try {
        const res = await generateVisualLesson(lectureId, { force });
        setVisualData(res);
        setVisualPhase("ready");
        setShowReadyToast(true);
      } catch (err) {
        const msg =
          err instanceof VisualLessonApiError
            ? err.message
            : "3almny couldn't build this visual lesson right now. Please try again.";
        setVisualError(msg);
        if (!force) {
          setVisualPhase("error");
        }
      } finally {
        setVisualRegenerating(false);
      }
    },
    [lectureId, isDemoLecture]
  );

  const runExcalidrawGeneration = useCallback(
    async (forceRegenerate: boolean) => {
      if (!lectureId || isDemoLecture) return;
      if (forceRegenerate) {
        setExcalidrawRegenerating(true);
      }
      setExcalidrawPhase("generating");
      setExcalidrawError(null);
      setShowExcalidrawReadyToast(false);

      try {
        const res = await generateExcalidrawPlan(lectureId, {
          forceRegenerate,
        });
        setExcalidrawData(res);
        setExcalidrawPhase("ready");
        setShowExcalidrawReadyToast(true);
      } catch (err) {
        const msg =
          err instanceof ExcalidrawApiError
            ? err.message
            : "3almny couldn't build your whiteboard lesson right now. Please try again.";
        setExcalidrawError(msg);
        setExcalidrawPhase(forceRegenerate ? "ready" : "error");
      } finally {
        setExcalidrawRegenerating(false);
      }
    },
    [lectureId, isDemoLecture]
  );

  const runSummaryGeneration = useCallback(
    async (mode: SummaryModeKey, forceRegenerate = false) => {
      if (!lectureId || isDemoLecture) return;
      if (mode === "DETAILED") {
        setDetailedSummaryPhase("generating");
        setDetailedSummaryError(null);
      } else {
        setFastSummaryPhase("generating");
        setFastSummaryError(null);
      }
      setShowSummaryReadyToast(false);

      try {
        const res = await generateSummary(lectureId, {
          mode,
          forceRegenerate,
        });
        if (res.mode === "DETAILED") {
          setDetailedSummary({ summary: res.summary, meta: res.meta });
          setDetailedSummaryPhase("ready");
        } else {
          setFastSummary({ summary: res.summary, meta: res.meta });
          setFastSummaryPhase("ready");
        }
        setShowSummaryReadyToast(true);
      } catch (err) {
        const msg =
          err instanceof SummaryApiError
            ? err.message
            : "3almny couldn't generate this summary right now. Please try again.";
        if (mode === "DETAILED") {
          setDetailedSummaryError(msg);
          setDetailedSummaryPhase(
            forceRegenerate && detailedSummary ? "ready" : "error"
          );
        } else {
          setFastSummaryError(msg);
          setFastSummaryPhase(
            forceRegenerate && fastSummary ? "ready" : "error"
          );
        }
      }
    },
    [lectureId, isDemoLecture, detailedSummary, fastSummary]
  );

  const handleDownloadSummaryPdf = useCallback(
    async (mode: SummaryModeKey) => {
      if (!lectureId) return;
      await downloadSummaryPdf(lectureId, mode);
    },
    [lectureId]
  );

  const runCheatSheetGeneration = useCallback(
    async (forceRegenerate = false) => {
      if (!lectureId || isDemoLecture) return;
      if (forceRegenerate) {
        setCheatSheetRegenerating(true);
      }
      setCheatSheetPhase("generating");
      setCheatSheetError(null);
      setShowCheatSheetReadyToast(false);

      try {
        const res = await generateCheatSheet(lectureId, { forceRegenerate });
        setCheatSheetData(res.cheatSheet);
        setCheatSheetMeta(res.meta);
        setCheatSheetPhase("ready");
        setShowCheatSheetReadyToast(true);
      } catch (err) {
        const msg =
          err instanceof CheatSheetApiError
            ? err.message
            : "3almny couldn't build your colorful cheat sheet right now. Please try again.";
        setCheatSheetError(msg);
        setCheatSheetPhase(
          forceRegenerate && cheatSheetData ? "ready" : "error"
        );
      } finally {
        setCheatSheetRegenerating(false);
      }
    },
    [lectureId, isDemoLecture, cheatSheetData]
  );

  const handleDownloadCheatSheetPdf = useCallback(async () => {
    if (!lectureId) return;
    await downloadCheatSheetPdf(lectureId);
  }, [lectureId]);

  const handleSendSlideChat = useCallback(
    async (req: SendSlideChatRequest) => {
      if (!lectureId) return;
      setChatSending(true);
      setChatError(null);

      if (isDemoLecture) {
        await new Promise((resolve) => window.setTimeout(resolve, 260));
        const res = buildDemoSlideChatReply(lectureId, req);
        setChatMessages((prev) => [
          ...prev,
          res.userMessage,
          res.assistantMessage,
        ]);
        setChatFollowUps(res.suggestedFollowUps);
        setChatSending(false);
        return;
      }

      try {
        const res = await sendSlideChat(lectureId, req);
        setChatMessages((prev) => [
          ...prev,
          res.userMessage,
          res.assistantMessage,
        ]);
        setChatFollowUps(res.suggestedFollowUps);
      } catch (err) {
        setChatError(
          err instanceof SlideChatApiError
            ? err.message
            : "3almny couldn't answer right now. Please try sending your question again."
        );
      } finally {
        setChatSending(false);
      }
    },
    [lectureId, isDemoLecture]
  );

  const handleClearSlideChat = useCallback(async () => {
    if (!lectureId) return;
    setChatError(null);
    if (isDemoLecture) {
      setChatMessages([]);
      setChatFollowUps([]);
      return;
    }
    try {
      await clearSlideChat(lectureId);
      setChatMessages([]);
      setChatFollowUps([]);
    } catch (err) {
      setChatError(
        err instanceof SlideChatApiError
          ? err.message
          : "Could not clear chat history right now."
      );
    }
  }, [lectureId, isDemoLecture]);

  async function handleTabSelect(tabId: string) {
    if (tabId === "excalidraw") {
      // Open Excalidraw Studio directly so the user chooses their mode FIRST & confirms inside!
      setShowExcalidrawReadyToast(false);
      setActiveTab("excalidraw");
      return;
    }

    if (tabId === "summary") {
      // Open Summary Studio directly so the user chooses Detailed vs Fast FIRST & confirms inside!
      setShowSummaryReadyToast(false);
      setActiveTab("summary");
      return;
    }

    if (tabId === "cheatsheet") {
      setShowCheatSheetReadyToast(false);
      setActiveTab("cheatsheet");
      return;
    }

    if (tabId === "chat") {
      setActiveTab("chat");
      return;
    }

    if (tabId !== "visual") {
      setActiveTab(tabId);
      return;
    }

    setShowReadyToast(false);

    if (
      isDemoLecture ||
      isPreparing ||
      !lectureReady ||
      visualPhase === "ready" ||
      visualPhase === "generating"
    ) {
      setActiveTab("visual");
      return;
    }

    if (visualPhase === "checking") {
      try {
        const res = await fetchVisualLesson(lectureId);
        if (res.status === "ready") {
          setVisualData(res);
          setVisualPhase("ready");
          setActiveTab("visual");
          return;
        }
        setVisualPhase("not_generated");
      } catch {
        setVisualPhase("not_generated");
      }
    }

    // Not generated yet — show 3almny Pixel confirmation pop-up before starting!
    setConfirmAction("generate_visual");
  }

  async function handleRetry() {
    if (!lectureId || isDemoLecture) return;
    setRetrying(true);
    try {
      await retryLectureProcessing(lectureId);
      await loadDetail(true);
    } catch (err) {
      setError(
        err instanceof LectureApiError
          ? err.message
          : "Unable to re-scan right now."
      );
    } finally {
      setRetrying(false);
    }
  }

  function handleConfirmModalAccept() {
    const action = confirmAction;
    setConfirmAction(null);
    if (action === "generate_visual") {
      setActiveTab("visual");
      void runVisualGeneration(false);
    } else if (action === "rebuild_visual") {
      setActiveTab("visual");
      void runVisualGeneration(true);
    } else if (action === "generate_excalidraw") {
      setActiveTab("excalidraw");
      void runExcalidrawGeneration(false);
    } else if (action === "rebuild_excalidraw") {
      setActiveTab("excalidraw");
      void runExcalidrawGeneration(true);
    } else if (action === "rebuild_summary_detailed") {
      setActiveTab("summary");
      void runSummaryGeneration("DETAILED", true);
    } else if (action === "rebuild_summary_fast") {
      setActiveTab("summary");
      void runSummaryGeneration("FAST", true);
    } else if (action === "generate_cheatsheet") {
      setActiveTab("cheatsheet");
      void runCheatSheetGeneration(false);
    } else if (action === "rebuild_cheatsheet") {
      setActiveTab("cheatsheet");
      void runCheatSheetGeneration(true);
    } else if (action === "rescan_slides") {
      setActiveTab("slides");
      void handleRetry();
    }
  }

  const filteredSlides = useMemo(() => {
    const slides = detail?.slides ?? [];
    if (filter === "all") return slides;
    return slides.filter((slide) => slide.slideCategory === filter);
  }, [detail, filter]);

  const lectureStats = useMemo(() => {
    const slides = detail?.slides ?? [];
    return {
      studySlides: slides.filter((s) => s.slideCategory === "study_content")
        .length,
      equations: slides.reduce((sum, s) => sum + s.equationsLatex.length, 0),
      visuals: slides.filter((s) => Boolean(s.diagramDescription.trim()))
        .length,
    };
  }, [detail]);

  const nextQueueLectureId = queueIds[0];
  const remainingQueue = queueIds.slice(1);

  return (
    <div className="bg-iso-grid flex min-h-screen flex-col">
      <BrandHeader />

      <main
        className={`mx-auto w-full flex-1 px-4 pt-6 pb-24 sm:px-6 ${
          activeTab === "visual" ||
          activeTab === "excalidraw" ||
          activeTab === "chat"
            ? "max-w-[1560px]"
            : activeTab === "summary" || activeTab === "cheatsheet"
              ? "max-w-7xl"
              : "max-w-6xl"
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/library"
            className="inline-flex items-center gap-1.5 rounded-lg border-[1.5px] border-[#18181B] bg-[#FFFDF8] px-3 py-1.5 font-mono text-xs font-bold text-[#18181B] shadow-[2px_2px_0px_#18181B] transition-transform hover:-translate-y-0.5"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Library</span>
          </Link>

          {nextQueueLectureId ? (
            <Link
              href={`/lectures/${encodeURIComponent(nextQueueLectureId)}${
                remainingQueue.length > 0
                  ? `?queue=${encodeURIComponent(remainingQueue.join(","))}`
                  : ""
              }`}
              className="btn-tactile rounded-lg bg-[#DDD6FE] px-3.5 py-1.5 text-xs font-bold text-[#18181B]"
            >
              <span>Next Lecture ({queueIds.length} remaining)</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          ) : null}
        </div>

        {loading ? (
          <div className="mt-6 space-y-4">
            <AlmyPixelDeskLoader title="Opening your lecture..." />
            <div className="grid gap-4 lg:grid-cols-2">
              {[0, 1].map((slot) => (
                <div
                  key={slot}
                  className="panel-calm flex items-center gap-4 p-4 opacity-70"
                >
                  <div className="h-24 w-32 shrink-0 animate-pulse rounded-lg border border-[#D8CFC0] bg-[#FAF6EE]" />
                  <div className="flex-1 space-y-2.5">
                    <div className="h-4 w-24 animate-pulse rounded bg-[#E8E0D0]" />
                    <div className="h-3 w-full animate-pulse rounded bg-[#FAF6EE]" />
                    <div className="h-3 w-4/5 animate-pulse rounded bg-[#FAF6EE]" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : error || !detail ? (
          <div className="panel-calm mt-6 p-8 text-center">
            <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-xl border-2 border-[#18181B] bg-[#F4D37B]">
              <AlmyPixelSprite size={40} mood="thinking" />
            </div>
            <p className="text-sm font-semibold text-[#B91C1C]">
              {error ?? "Lecture not found."}
            </p>
            <Link
              href="/library"
              className="btn-tactile mt-4 inline-flex rounded-lg bg-[#F4D37B] px-4 py-2 text-xs font-bold text-[#18181B]"
            >
              Return to Library
            </Link>
          </div>
        ) : (
          <>
            {/* Lecture Header Card */}
            <section className="card-brutal mt-5 rounded-xl p-5 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    {detail.lecture.processingStatus === "ready" ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-[#18181B] bg-[#B8E0A8] px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#18181B]">
                        <CheckCircle2 className="h-3 w-3" />
                        Ready
                      </span>
                    ) : isPreparing ? (
                      <span className="inline-flex items-center rounded-full border border-[#18181B] bg-[#F4D37B] px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#18181B]">
                        <AlmyInlineLoader
                          sentence={`Preparing ${detail.lecture.processedSlides}/${detail.lecture.totalSlides || "?"}`}
                          size="xs"
                          showDots={false}
                        />
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full border border-[#18181B] bg-[#E86F51] px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#FFFDF8]">
                        <AlertCircle className="h-3 w-3" />
                        Failed
                      </span>
                    )}

                    <span className="rounded-md border border-[#D8CFC0] bg-[#FAF6EE] px-2 py-0.5 font-mono text-[11px] text-[#57534E]">
                      {formatFileSize(detail.lecture.fileSizeBytes)}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-md border border-[#D8CFC0] bg-[#FAF6EE] px-2 py-0.5 font-mono text-[11px] text-[#18181B]">
                      <Layers className="h-3 w-3 text-[#E86F51]" />
                      {detail.lecture.totalSlides} slides
                    </span>
                  </div>

                  <h1 className="font-display mt-3 text-2xl font-bold tracking-tight text-[#18181B] sm:text-3xl">
                    {detail.lecture.title}
                  </h1>
                  <p className="mt-1 flex items-center gap-1.5 font-mono text-xs text-[#57534E]">
                    <FileText className="h-3.5 w-3.5 text-[#E86F51]" />
                    <span>{detail.lecture.originalFileName}</span>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {isDemoLecture ? (
                    <Link
                      href="/signup"
                      className="btn-tactile rounded-lg bg-[#E86F51] px-3.5 py-2 text-xs font-bold text-[#FFFDF8]"
                    >
                      <span>Create Free Account to Upload Your PDF</span>
                    </Link>
                  ) : null}

                  {detail.pdfUrl ? (
                    <a
                      href={detail.pdfUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-tactile rounded-lg bg-[#FFFDF8] px-3.5 py-2 text-xs font-bold text-[#18181B]"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      <span>Open PDF</span>
                    </a>
                  ) : null}

                  {!isDemoLecture &&
                  detail.lecture.processingStatus === "ready" &&
                  detail.lecture.uploadStatus === "uploaded" ? (
                    <button
                      type="button"
                      disabled={retrying}
                      onClick={() => setConfirmAction("rescan_slides")}
                      title="Re-scan slides for updated visual notes and formulas"
                      className="btn-tactile rounded-lg bg-[#FAF6EE] px-3.5 py-2 text-xs font-bold text-[#18181B]"
                    >
                      {retrying ? (
                        <AlmyInlineLoader
                          sentence="Scanning slides..."
                          size="xs"
                          showDots={false}
                        />
                      ) : (
                        <>
                          <RefreshCw className="h-3.5 w-3.5" />
                          <span>Re-scan Slides</span>
                        </>
                      )}
                    </button>
                  ) : null}

                  {!isDemoLecture &&
                  detail.lecture.processingStatus === "failed" ? (
                    <button
                      type="button"
                      disabled={retrying}
                      onClick={() => void handleRetry()}
                      className="btn-tactile rounded-lg bg-[#F4D37B] px-3.5 py-2 text-xs font-bold text-[#18181B]"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>{retrying ? "Retrying..." : "Try Again"}</span>
                    </button>
                  ) : null}
                </div>
              </div>

              {detail.lecture.errorMessage ? (
                <div className="mt-4 rounded-lg border border-[#18181B] bg-[#E86F51]/15 p-3 text-xs text-[#991B1B]">
                  {detail.lecture.errorMessage}
                </div>
              ) : null}

              {/* Interactive 3almny Study Companion */}
              <AlmyLectureCompanion
                status={
                  isPreparing
                    ? "preparing"
                    : detail.lecture.processingStatus === "failed"
                      ? "failed"
                      : "ready"
                }
                studySlideCount={lectureStats.studySlides}
                equationCount={lectureStats.equations}
                visualCount={lectureStats.visuals}
              />
            </section>

            {/* Non-blocking Ready Banner when Visual Lesson finishes while browsing another tab */}
            {showReadyToast &&
            activeTab !== "visual" &&
            visualPhase === "ready" ? (
              <div
                data-testid="visual-lesson-ready-banner"
                className="card-brutal animate-bubble-pop mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#B8E0A8]/45 px-4 py-3"
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border-[1.5px] border-[#18181B] bg-[#F4D37B]">
                    <AlmyPixelSprite size={28} mood="cheering" />
                  </span>
                  <div>
                    <p className="font-display text-sm font-bold text-[#18181B]">
                      Your 2.5D Visual Lesson is ready!
                    </p>
                    <p className="font-mono text-[11px] text-[#57534E]">
                      3almny finished building your interactive diagrams and
                      checkpoints.
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowReadyToast(false)}
                    className="cursor-pointer rounded-md px-2.5 py-1.5 font-mono text-[11px] font-bold text-[#57534E] hover:text-[#18181B]"
                  >
                    Later
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowReadyToast(false);
                      setActiveTab("visual");
                    }}
                    className="btn-tactile rounded-lg bg-[#E86F51] px-3.5 py-1.5 font-mono text-xs font-bold text-[#FFFDF8]"
                  >
                    Open Visual Lesson
                  </button>
                </div>
              </div>
            ) : null}

            {/* Non-blocking Ready Banner when Excalidraw Tutor finishes while browsing another tab */}
            {showExcalidrawReadyToast &&
            activeTab !== "excalidraw" &&
            excalidrawPhase === "ready" ? (
              <div
                data-testid="excalidraw-ready-banner"
                className="card-brutal animate-bubble-pop mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#DDD6FE]/50 px-4 py-3"
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border-[1.5px] border-[#18181B] bg-[#F4D37B]">
                    <AlmyPixelSprite size={28} mood="cheering" />
                  </span>
                  <div>
                    <p className="font-display text-sm font-bold text-[#18181B]">
                      Your Excalidraw Whiteboard Lesson is ready!
                    </p>
                    <p className="font-mono text-[11px] text-[#57534E]">
                      3almny finished organizing your 3-column board, formulas,
                      and practice checks.
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowExcalidrawReadyToast(false)}
                    className="cursor-pointer rounded-md px-2.5 py-1.5 font-mono text-[11px] font-bold text-[#57534E] hover:text-[#18181B]"
                  >
                    Later
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowExcalidrawReadyToast(false);
                      setActiveTab("excalidraw");
                    }}
                    className="btn-tactile rounded-lg bg-[#E86F51] px-3.5 py-1.5 font-mono text-xs font-bold text-[#FFFDF8]"
                  >
                    Open Whiteboard
                  </button>
                </div>
              </div>
            ) : null}

            {/* Non-blocking Ready Banner when Summary finishes while browsing another tab */}
            {showSummaryReadyToast &&
            activeTab !== "summary" &&
            (detailedSummaryPhase === "ready" || fastSummaryPhase === "ready") ? (
              <div
                data-testid="summary-ready-banner"
                className="card-brutal animate-bubble-pop mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#F4D37B]/45 px-4 py-3"
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border-[1.5px] border-[#18181B] bg-[#FFFDF8]">
                    <AlmyPixelSprite size={28} mood="cheering" />
                  </span>
                  <div>
                    <p className="font-display text-sm font-bold text-[#18181B]">
                      Your Lecture Summary is ready!
                    </p>
                    <p className="font-mono text-[11px] text-[#57534E]">
                      3almny finished writing your summary and prepared it for
                      PDF download.
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowSummaryReadyToast(false)}
                    className="cursor-pointer rounded-md px-2.5 py-1.5 font-mono text-[11px] font-bold text-[#57534E] hover:text-[#18181B]"
                  >
                    Later
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowSummaryReadyToast(false);
                      setActiveTab("summary");
                    }}
                    className="btn-tactile rounded-lg bg-[#E86F51] px-3.5 py-1.5 font-mono text-xs font-bold text-[#FFFDF8]"
                  >
                    Open Summary
                  </button>
                </div>
              </div>
            ) : null}

            {/* Non-blocking Ready Banner when Cheat Sheet finishes while browsing another tab */}
            {showCheatSheetReadyToast &&
            activeTab !== "cheatsheet" &&
            cheatSheetPhase === "ready" ? (
              <div
                data-testid="cheatsheet-ready-banner"
                className="card-brutal animate-bubble-pop mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#B8E0A8]/45 px-4 py-3"
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border-[1.5px] border-[#18181B] bg-[#F4D37B]">
                    <AlmyPixelSprite size={28} mood="cheering" />
                  </span>
                  <div>
                    <p className="font-display text-sm font-bold text-[#18181B]">
                      Your Colorful Cheat Sheet is ready!
                    </p>
                    <p className="font-mono text-[11px] text-[#57534E]">
                      Review your color-coded cards on screen or download the
                      print-ready PDF.
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowCheatSheetReadyToast(false)}
                    className="cursor-pointer rounded-md px-2.5 py-1.5 font-mono text-[11px] font-bold text-[#57534E] hover:text-[#18181B]"
                  >
                    Later
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowCheatSheetReadyToast(false);
                      setActiveTab("cheatsheet");
                    }}
                    className="btn-tactile rounded-lg bg-[#E86F51] px-3.5 py-1.5 font-mono text-xs font-bold text-[#FFFDF8]"
                  >
                    Open Cheat Sheet
                  </button>
                </div>
              </div>
            ) : null}

            {/* Studio Tabs Bar */}
            <nav
              aria-label="Lecture Study Tools"
              className="mt-6 flex flex-wrap gap-2"
            >
              {STUDIO_TABS.map((tab) => {
                const isActive = activeTab === tab.id;
                const isVisualTab = tab.id === "visual";
                const isExcalidrawTab = tab.id === "excalidraw";
                const isSummaryTab = tab.id === "summary";
                const isCheatSheetTab = tab.id === "cheatsheet";

                const isVisualBuilding =
                  isVisualTab &&
                  (visualPhase === "generating" || visualRegenerating);
                const isVisualReady =
                  isVisualTab &&
                  !isDemoLecture &&
                  !isVisualBuilding &&
                  visualPhase === "ready";
                const isExcalidrawBuilding =
                  isExcalidrawTab &&
                  (excalidrawPhase === "generating" || excalidrawRegenerating);
                const isExcalidrawReady =
                  isExcalidrawTab &&
                  !isDemoLecture &&
                  !isExcalidrawBuilding &&
                  excalidrawPhase === "ready";
                const isSummaryBuilding =
                  isSummaryTab &&
                  (detailedSummaryPhase === "generating" ||
                    fastSummaryPhase === "generating");
                const isSummaryReady =
                  isSummaryTab &&
                  !isDemoLecture &&
                  !isSummaryBuilding &&
                  (detailedSummaryPhase === "ready" ||
                    fastSummaryPhase === "ready");
                const isCheatSheetBuilding =
                  isCheatSheetTab &&
                  (cheatSheetPhase === "generating" || cheatSheetRegenerating);
                const isCheatSheetReady =
                  isCheatSheetTab &&
                  !isDemoLecture &&
                  !isCheatSheetBuilding &&
                  cheatSheetPhase === "ready";

                const isBuildingBadge =
                  isVisualBuilding ||
                  isExcalidrawBuilding ||
                  isSummaryBuilding ||
                  isCheatSheetBuilding;
                const isReadyBadge =
                  isVisualReady ||
                  isExcalidrawReady ||
                  isSummaryReady ||
                  isCheatSheetReady;

                return (
                  <button
                    key={tab.id}
                    type="button"
                    data-testid={`studio-tab-${tab.id}`}
                    onClick={() => void handleTabSelect(tab.id)}
                    className={`inline-flex cursor-pointer items-center gap-2 rounded-lg border-[1.5px] px-3.5 py-2 font-mono text-xs font-bold transition-all ${
                      isActive
                        ? "border-[#18181B] bg-[#F4D37B] text-[#18181B] shadow-[3px_3px_0px_#18181B]"
                        : "border-[#D8CFC0] bg-[#FFFDF8] text-[#57534E] hover:border-[#18181B] hover:text-[#18181B]"
                    }`}
                  >
                    <span>{tab.label}</span>
                    {isBuildingBadge ? (
                      <span
                        data-testid={`${tab.id}-tab-building-badge`}
                        className="inline-flex items-center gap-1 rounded-full border border-[#18181B] bg-[#FAF6EE] px-2 py-0.5 text-[10px] font-bold text-[#18181B]"
                      >
                        <span className="animate-almy-bob inline-flex">
                          <AlmyPixelSprite size={13} mood="studying" />
                        </span>
                        <span>Building...</span>
                      </span>
                    ) : isReadyBadge ? (
                      <span
                        data-testid={`${tab.id}-tab-ready-badge`}
                        className="rounded-full border border-[#18181B] bg-[#B8E0A8] px-1.5 py-0.5 text-[9.5px] font-bold text-[#18181B]"
                      >
                        Ready
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </nav>

            {/* Persistent Visual Lesson Session — stays mounted once ready or building so switching tabs is instant */}
            {activeTab === "visual" ||
            visualPhase === "ready" ||
            visualPhase === "generating" ? (
              <div className={activeTab === "visual" ? "block" : "hidden"}>
                <VisualLessonStudio
                  lectureId={lectureId}
                  lectureReady={lectureReady}
                  isPreparing={isPreparing}
                  slides={detail.slides}
                  isDemoMode={isDemoLecture}
                  isVisible={activeTab === "visual"}
                  sessionPhase={visualPhase}
                  sessionData={visualData}
                  sessionError={visualError}
                  regenerating={visualRegenerating}
                  onRequestBuild={() => setConfirmAction("generate_visual")}
                  onRequestRebuild={() => setConfirmAction("rebuild_visual")}
                  onSwitchToSlides={() => setActiveTab("slides")}
                />
              </div>
            ) : null}

            {/* Persistent Excalidraw Tutor Session — stays mounted once opened, ready, or building */}
            {activeTab === "excalidraw" ||
            excalidrawPhase === "ready" ||
            excalidrawPhase === "generating" ? (
              <div className={activeTab === "excalidraw" ? "block" : "hidden"}>
                <ExcalidrawStudio
                  lectureId={lectureId}
                  lectureTitle={detail.lecture.title}
                  lectureReady={lectureReady}
                  isPreparing={isPreparing}
                  isDemoMode={isDemoLecture}
                  isVisible={activeTab === "excalidraw"}
                  sessionPhase={excalidrawPhase}
                  sessionData={excalidrawData}
                  sessionError={excalidrawError}
                  regenerating={excalidrawRegenerating}
                  onRequestBuild={() => void runExcalidrawGeneration(false)}
                  onRequestRebuild={() =>
                    setConfirmAction("rebuild_excalidraw")
                  }
                  onSwitchToSlides={() => setActiveTab("slides")}
                />
              </div>
            ) : null}

            {/* Persistent Summary Session — Mode-First Chooser (Detailed vs Fast) + PDF Download */}
            {activeTab === "summary" ||
            detailedSummaryPhase === "generating" ||
            fastSummaryPhase === "generating" ? (
              <div className={activeTab === "summary" ? "block" : "hidden"}>
                <SummaryStudio
                  lectureId={lectureId}
                  lectureTitle={detail.lecture.title}
                  slides={detail.slides}
                  lectureReady={lectureReady}
                  isPreparing={isPreparing}
                  isDemoMode={isDemoLecture}
                  detailedBundle={detailedSummary}
                  fastBundle={fastSummary}
                  detailedPhase={detailedSummaryPhase}
                  fastPhase={fastSummaryPhase}
                  detailedError={detailedSummaryError}
                  fastError={fastSummaryError}
                  onGenerateMode={(mode, force) =>
                    void runSummaryGeneration(mode, force)
                  }
                  onRequestRebuild={(mode) =>
                    setConfirmAction(
                      mode === "DETAILED"
                        ? "rebuild_summary_detailed"
                        : "rebuild_summary_fast"
                    )
                  }
                  onDownloadPdf={handleDownloadSummaryPdf}
                  onSwitchToSlides={() => setActiveTab("slides")}
                />
              </div>
            ) : null}

            {/* Persistent Cheat Sheet Session — Colorful Website Sheet FIRST + Print-Ready PDF Download */}
            {activeTab === "cheatsheet" ||
            cheatSheetPhase === "generating" ? (
              <div className={activeTab === "cheatsheet" ? "block" : "hidden"}>
                <CheatSheetStudio
                  lectureId={lectureId}
                  lectureTitle={detail.lecture.title}
                  lectureReady={lectureReady}
                  isPreparing={isPreparing}
                  isDemoMode={isDemoLecture}
                  phase={cheatSheetPhase}
                  cheatSheet={cheatSheetData}
                  meta={cheatSheetMeta}
                  error={cheatSheetError}
                  regenerating={cheatSheetRegenerating}
                  onRequestBuild={() => setConfirmAction("generate_cheatsheet")}
                  onRequestRebuild={() =>
                    setConfirmAction("rebuild_cheatsheet")
                  }
                  onDownloadPdf={handleDownloadCheatSheetPdf}
                  onSwitchToSlides={() => setActiveTab("slides")}
                />
              </div>
            ) : null}

            {/* Split-Screen Slide Chatbot Study Desk */}
            {activeTab === "chat" ? (
              <SlideChatbotStudio
                lectureId={lectureId}
                lectureTitle={detail.lecture.title}
                slides={detail.slides}
                pdfUrl={detail.pdfUrl}
                lectureReady={lectureReady}
                isPreparing={isPreparing}
                isDemoMode={isDemoLecture}
                messages={chatMessages}
                loadingHistory={chatLoadingHistory}
                sending={chatSending}
                suggestedFollowUps={chatFollowUps}
                error={chatError}
                onSendMessage={handleSendSlideChat}
                onClearChat={handleClearSlideChat}
                onSwitchToSlides={() => setActiveTab("slides")}
              />
            ) : null}

            {activeTab === "slides" ? (
              <section className="mt-5">
                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      { id: "all", label: `All (${detail.slides.length})` },
                      {
                        id: "study_content",
                        label: `Study Slides (${
                          detail.slides.filter(
                            (s) => s.slideCategory === "study_content"
                          ).length
                        })`,
                      },
                      {
                        id: "logistics",
                        label: `Intro & Admin (${
                          detail.slides.filter(
                            (s) => s.slideCategory === "logistics"
                          ).length
                        })`,
                      },
                    ] as const
                  ).map((option) => (
                    <button
                      key={option.id}
                      type="button"
                      onClick={() => setFilter(option.id)}
                      className={`cursor-pointer rounded-full border-[1.5px] px-3 py-1 font-mono text-xs font-bold ${
                        filter === option.id
                          ? "border-[#18181B] bg-[#18181B] text-[#FAF6EE]"
                          : "border-[#D8CFC0] bg-[#FFFDF8] text-[#57534E] hover:border-[#18181B]"
                      }`}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>

                {filteredSlides.length === 0 ? (
                  <div className="panel-calm mt-4 p-8 text-center">
                    <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl border-[1.5px] border-[#18181B] bg-[#F4D37B]">
                      <AlmyPixelSprite
                        size={34}
                        mood={isPreparing ? "studying" : "idle"}
                      />
                    </div>
                    <p className="font-mono text-xs text-[#57534E]">
                      {isPreparing
                        ? "3almny is reading your slides, diagrams, and equations..."
                        : "No slides in this section."}
                    </p>
                  </div>
                ) : (
                  <div className="mt-4 space-y-4">
                    {filteredSlides.map((slide) => (
                      <SlideInspectorCard key={slide.id} slide={slide} />
                    ))}
                  </div>
                )}
              </section>
            ) : null}
          </>
        )}
      </main>

      {/* Unified 3almny Pixel Confirmation Modal */}
      <AlmyConfirmModal
        open={confirmAction === "generate_visual"}
        badge="2.5D VISUAL STUDIO"
        title="Build Your 2.5D Visual Lesson?"
        description="3almny will turn your study slides into animated 2.5D diagrams, equation breakdowns, flashcards, and quick checkpoints."
        highlights={[
          "Skips intro & schedule slides automatically",
          "Saved permanently so future opens are instant",
          "Takes about 1–2 minutes for a full lecture deck",
        ]}
        reassurance="You can switch back to Slides or any other tab while 3almny builds this in the background!"
        confirmLabel="Start Visualizing"
        cancelLabel="Stay on Slides"
        confirmTone="coral"
        mood="studying"
        onConfirm={handleConfirmModalAccept}
        onCancel={() => setConfirmAction(null)}
      />

      <AlmyConfirmModal
        open={confirmAction === "rebuild_visual"}
        badge="FRESH REBUILD"
        title="Rebuild This Visual Lesson?"
        description="3almny will generate a brand-new set of 2.5D visual scenes and checkpoints from your slides, replacing the saved version."
        reassurance="You can keep reading Slides while the fresh visual lesson builds."
        confirmLabel="Rebuild Lesson"
        cancelLabel="Keep Current"
        confirmTone="butter"
        mood="thinking"
        onConfirm={handleConfirmModalAccept}
        onCancel={() => setConfirmAction(null)}
      />

      <AlmyConfirmModal
        open={confirmAction === "generate_excalidraw"}
        badge="EXCALIDRAW WHITEBOARD"
        title="Build Your Excalidraw Tutor Board?"
        description="3almny will organize your lecture into a spacious 3-column whiteboard with step-by-step live narration, margin Q&A notes, and sketch grading."
        highlights={[
          "Live Tutor, Guided Check & Teach It Back modes included",
          "Saved permanently so reopening your board is instant",
          "Draw, annotate, or speak sticky notes directly on canvas",
        ]}
        reassurance="You can switch back to Slides or Visual Lesson while 3almny prepares your board in the background!"
        confirmLabel="Start Whiteboard"
        cancelLabel="Stay on Slides"
        confirmTone="coral"
        mood="studying"
        onConfirm={handleConfirmModalAccept}
        onCancel={() => setConfirmAction(null)}
      />

      <AlmyConfirmModal
        open={confirmAction === "rebuild_excalidraw"}
        badge="FRESH WHITEBOARD"
        title="Rebuild This Excalidraw Board?"
        description="3almny will sketch a fresh 3-column teaching plan and practice prompts from your slides, replacing the cached whiteboard roadmap."
        reassurance="Your slides stay safely saved, and you can browse other tabs while 3almny rebuilds."
        confirmLabel="Rebuild Whiteboard"
        cancelLabel="Keep Current"
        confirmTone="butter"
        mood="thinking"
        onConfirm={handleConfirmModalAccept}
        onCancel={() => setConfirmAction(null)}
      />

      <AlmyConfirmModal
        open={confirmAction === "rebuild_summary_detailed"}
        badge="DETAILED SUMMARY"
        title="Rebuild Detailed Summary?"
        description="3almny will re-write a fresh slide-by-slide Detailed Summary with diagram walkthroughs, formulas, and exam tips, replacing the saved version."
        reassurance="Your original lecture slides stay untouched and you can switch tabs while 3almny writes."
        confirmLabel="Rebuild Detailed Summary"
        cancelLabel="Keep Current"
        confirmTone="butter"
        mood="thinking"
        onConfirm={handleConfirmModalAccept}
        onCancel={() => setConfirmAction(null)}
      />

      <AlmyConfirmModal
        open={confirmAction === "rebuild_summary_fast"}
        badge="FAST SUMMARY"
        title="Rebuild Fast Summary?"
        description="3almny will generate a fresh 3-minute pre-exam rapid scan with updated headlines, takeaways, and key equations."
        reassurance="Your Detailed Summary and original slides remain saved."
        confirmLabel="Rebuild Fast Summary"
        cancelLabel="Keep Current"
        confirmTone="butter"
        mood="thinking"
        onConfirm={handleConfirmModalAccept}
        onCancel={() => setConfirmAction(null)}
      />

      <AlmyConfirmModal
        open={confirmAction === "generate_cheatsheet"}
        badge="COLORFUL CHEAT SHEET"
        title="Build Your Colorful Exam Cheat Sheet?"
        description="3almny will distill the highest-yield formulas, definitions, step-by-step procedures, comparisons, and exam traps onto a crisp 1–2 page sheet."
        highlights={[
          "Appears live on screen first with category filters & self-checklist",
          "Color-coded Warm Paper Neo-Brutalist cards ready for 1-click PDF download",
          "Skips intro & schedule slides automatically and saves permanently",
        ]}
        reassurance="You can browse Slides or Summary while 3almny distills your cheat sheet in the background!"
        confirmLabel="Build Cheat Sheet"
        cancelLabel="Cancel"
        confirmTone="coral"
        mood="studying"
        onConfirm={handleConfirmModalAccept}
        onCancel={() => setConfirmAction(null)}
      />

      <AlmyConfirmModal
        open={confirmAction === "rebuild_cheatsheet"}
        badge="FRESH CHEAT SHEET"
        title="Rebuild This Colorful Cheat Sheet?"
        description="3almny will distill a fresh set of high-yield formulas, definitions, and exam traps from your slides, replacing the saved sheet."
        reassurance="You can keep studying while the new cheat sheet builds."
        confirmLabel="Rebuild Cheat Sheet"
        cancelLabel="Keep Current"
        confirmTone="butter"
        mood="thinking"
        onConfirm={handleConfirmModalAccept}
        onCancel={() => setConfirmAction(null)}
      />

      <AlmyConfirmModal
        open={confirmAction === "rescan_slides"}
        badge="SLIDE RE-SCAN"
        title="Re-scan All Lecture Slides?"
        description="3almny will re-read your PDF from scratch to refresh slide images, extracted equations, and diagram study notes."
        reassurance="Only needed if you want to refresh extracted slide notes — your PDF stays safely saved."
        confirmLabel="Re-scan Slides"
        cancelLabel="Cancel"
        confirmTone="butter"
        mood="coffee"
        onConfirm={handleConfirmModalAccept}
        onCancel={() => setConfirmAction(null)}
      />
    </div>
  );
}

function SlideInspectorCard({ slide }: { slide: SlideDetail }) {
  return (
    <article
      data-testid={`slide-card-${slide.slideNumber}`}
      className="panel-calm overflow-hidden p-4 sm:p-5"
    >
      <div className="grid items-start gap-5 lg:grid-cols-[300px_1fr]">
        {slide.imageUrl ? (
          <AlmySlideImage
            src={slide.imageUrl}
            slideNumber={slide.slideNumber}
          />
        ) : (
          <div className="flex aspect-[16/10] w-full flex-col items-center justify-center gap-2 rounded-lg border-[1.5px] border-[#18181B] bg-[#FAF6EE] font-mono text-xs text-[#57534E]">
            <AlmyPixelSprite size={32} mood="studying" />
            <span>Slide {slide.slideNumber}</span>
          </div>
        )}

        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-md border-[1.5px] border-[#18181B] bg-[#F4D37B] px-2 py-0.5 font-mono text-xs font-bold text-[#18181B]">
              Slide {slide.slideNumber}
            </span>
            <span
              className={`rounded-full border border-[#18181B] px-2.5 py-0.5 font-mono text-[10px] font-bold ${
                slide.slideCategory === "logistics"
                  ? "bg-[#E8E0D0] text-[#57534E]"
                  : "bg-[#B8E0A8] text-[#18181B]"
              }`}
            >
              {slide.slideCategory === "logistics"
                ? "Intro / Admin"
                : "Study Slide"}
            </span>
          </div>

          {slide.rawText ? (
            <div className="mt-3 max-h-60 overflow-y-auto rounded-lg border border-[#E8E0D0] bg-[#FAF6EE] p-3">
              <RichMathText text={slide.rawText} />
            </div>
          ) : (
            <p className="mt-3 font-mono text-xs text-[#57534E]">
              {slide.isBlank ? "Blank slide." : "No text found on this slide."}
            </p>
          )}

          {slide.diagramDescription ? (
            <div className="mt-3 rounded-lg border-[1.5px] border-[#18181B] bg-[#DDD6FE]/35 p-3.5">
              <AlmySlideNoteBadge />
              <div className="mt-2">
                <RichMathText text={slide.diagramDescription} />
              </div>
            </div>
          ) : null}

          {slide.equationsLatex.length > 0 ? (
            <div className="mt-3 rounded-lg border-[1.5px] border-[#18181B]/20 bg-[#FFFDF8] p-3">
              <div className="font-mono text-[10px] font-bold tracking-wider text-[#57534E] uppercase">
                Equations
              </div>
              <div className="mt-2 space-y-2">
                {slide.equationsLatex.map((eq, idx) => (
                  <MathBlock key={idx} latex={eq} />
                ))}
              </div>
            </div>
          ) : null}

          {slide.tablesMarkdown.length > 0 ? (
            <div className="mt-3 space-y-2">
              <div className="font-mono text-[10px] font-bold tracking-wider text-[#57534E] uppercase">
                Tables
              </div>
              {slide.tablesMarkdown.map((table, idx) => (
                <MarkdownTableBlock key={idx} markdown={table} />
              ))}
            </div>
          ) : null}
        </div>
      </div>
    </article>
  );
}
