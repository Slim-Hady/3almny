"use client";

import { useState } from "react";
import {
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Cpu,
  Folder,
  FolderOpen,
  Layers,
  ListTree,
  Sigma,
  SplitSquareHorizontal,
  Workflow,
  X,
} from "lucide-react";
import {
  makeVisualStepKey,
  type VisualEngineType,
  type VisualLessonBlueprint,
  type VisualLessonProgressState,
  type VisualModule,
} from "@/lib/visual-lesson/types";

function EngineIcon({
  visualType,
  className = "h-3.5 w-3.5",
}: {
  visualType: VisualEngineType;
  className?: string;
}) {
  switch (visualType) {
    case "isometric_flow":
      return <Workflow className={className} />;
    case "isometric_memory":
      return <Cpu className={className} />;
    case "isometric_stack":
      return <Layers className={className} />;
    case "isometric_compare":
      return <SplitSquareHorizontal className={className} />;
    case "math_intuition":
      return <Sigma className={className} />;
    case "flashcard_deck":
      return <BookOpen className={className} />;
  }
}

export function getEngineShortLabel(visualType: VisualEngineType): string {
  switch (visualType) {
    case "isometric_flow":
      return "Flow 2.5D";
    case "isometric_memory":
      return "Memory 2.5D";
    case "isometric_stack":
      return "Stack 2.5D";
    case "isometric_compare":
      return "Compare 2.5D";
    case "math_intuition":
      return "Math Plot";
    case "flashcard_deck":
      return "Flashcards";
  }
}

export function isModuleCompleted(
  mod: VisualModule,
  progress: VisualLessonProgressState
): boolean {
  if (mod.visualType === "flashcard_deck") {
    if (mod.flashcards.length === 0) return false;
    return mod.flashcards.every(
      (c) => progress.flashcardStates[c.cardId] === "got_it"
    );
  }
  if (mod.steps.length === 0) return false;
  const completed = new Set(progress.completedStepKeys);
  return mod.steps.every((s) =>
    completed.has(makeVisualStepKey(mod.moduleId, s.stepIndex))
  );
}

interface TopicFolderSidebarProps {
  blueprint: VisualLessonBlueprint;
  activeModuleId: string;
  progress: VisualLessonProgressState;
  collapsed: boolean;
  onToggleCollapse: () => void;
  onSelectModule: (moduleId: string) => void;
}

export function TopicFolderSidebar({
  blueprint,
  activeModuleId,
  progress,
  collapsed,
  onToggleCollapse,
  onSelectModule,
}: TopicFolderSidebarProps) {
  const [openFolders, setOpenFolders] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    for (const folder of blueprint.folders) {
      initial[folder.folderId] = true;
    }
    return initial;
  });
  const [mobileOpen, setMobileOpen] = useState(false);

  const allModules = blueprint.folders.flatMap((f) => f.modules);
  const completedModulesCount = allModules.filter((m) =>
    isModuleCompleted(m, progress)
  ).length;
  const activeModule =
    allModules.find((m) => m.moduleId === activeModuleId) ?? allModules[0];

  function toggleFolder(folderId: string) {
    setOpenFolders((prev) => ({
      ...prev,
      [folderId]: !(prev[folderId] ?? true),
    }));
  }

  function handleSelect(moduleId: string) {
    onSelectModule(moduleId);
    setMobileOpen(false);
  }

  const sidebarBody = blueprint.isFlatSingleModule ? (
    <div className="space-y-2">
      {activeModule ? (
        <button
          type="button"
          onClick={() => handleSelect(activeModule.moduleId)}
          className="flex w-full cursor-pointer items-start gap-2.5 rounded-xl border-2 border-[#18181B] bg-[#F4D37B] p-3 text-left shadow-[3px_3px_0px_#18181B]"
        >
          <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-[#18181B] bg-[#FFFDF8] text-[#18181B]">
            <EngineIcon visualType={activeModule.visualType} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="font-mono text-[10px] font-bold tracking-wider text-[#18181B]/75 uppercase">
              Single-Topic Lesson
            </div>
            <div className="mt-0.5 text-xs font-bold text-[#18181B]">
              {activeModule.title}
            </div>
            <div className="mt-1 font-mono text-[10px] text-[#57534E]">
              {activeModule.visualType === "flashcard_deck"
                ? `${activeModule.flashcards.length} flashcards`
                : `${activeModule.steps.length} interactive steps`}
            </div>
          </div>
        </button>
      ) : null}
    </div>
  ) : (
    <div className="space-y-2.5">
      {blueprint.folders.map((folder, folderIdx) => {
        const isOpen = openFolders[folder.folderId] ?? true;
        const folderDoneCount = folder.modules.filter((m) =>
          isModuleCompleted(m, progress)
        ).length;

        return (
          <div
            key={folder.folderId}
            className="rounded-xl border-[1.5px] border-[#D8CFC0] bg-[#FAF6EE]"
          >
            <button
              type="button"
              onClick={() => toggleFolder(folder.folderId)}
              aria-expanded={isOpen}
              className="flex w-full cursor-pointer items-center justify-between gap-2 px-3 py-2.5 text-left transition-colors hover:bg-[#F4D37B]/20"
            >
              <div className="flex min-w-0 items-center gap-2">
                {isOpen ? (
                  <FolderOpen className="h-4 w-4 shrink-0 text-[#E86F51]" />
                ) : (
                  <Folder className="h-4 w-4 shrink-0 text-[#57534E]" />
                )}
                <span className="truncate font-mono text-[11px] font-bold text-[#18181B]">
                  {folder.folderTitle}
                </span>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <span className="rounded bg-[#FFFDF8] px-1.5 py-0.5 font-mono text-[9px] font-bold text-[#57534E]">
                  {folderDoneCount}/{folder.modules.length}
                </span>
                {isOpen ? (
                  <ChevronDown className="h-3.5 w-3.5 text-[#57534E]" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5 text-[#57534E]" />
                )}
              </div>
            </button>

            {isOpen ? (
              <ul className="space-y-1 border-t border-[#E8E0D0] p-1.5">
                {folder.modules.map((mod, modIdx) => {
                  const isActive = mod.moduleId === activeModuleId;
                  const done = isModuleCompleted(mod, progress);
                  const code = `${folderIdx + 1}.${modIdx + 1}`;

                  return (
                    <li key={mod.moduleId}>
                      <button
                        type="button"
                        data-testid={`sidebar-module-${mod.moduleId}`}
                        onClick={() => handleSelect(mod.moduleId)}
                        className={`flex w-full cursor-pointer items-start gap-2 rounded-lg border-[1.5px] px-2.5 py-2 text-left transition-all ${
                          isActive
                            ? "border-[#18181B] bg-[#F4D37B] text-[#18181B] shadow-[2px_2px_0px_#18181B]"
                            : "border-transparent bg-transparent text-[#18181B] hover:border-[#D8CFC0] hover:bg-[#FFFDF8]"
                        }`}
                      >
                        <span
                          className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border ${
                            done
                              ? "border-[#18181B] bg-[#B8E0A8] text-[#18181B]"
                              : isActive
                                ? "border-[#18181B] bg-[#FFFDF8] text-[#E86F51]"
                                : "border-[#D8CFC0] bg-[#FFFDF8] text-[#57534E]"
                          }`}
                        >
                          {done ? (
                            <CheckCircle2 className="h-3 w-3" />
                          ) : (
                            <EngineIcon
                              visualType={mod.visualType}
                              className="h-3 w-3"
                            />
                          )}
                        </span>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-[10px] font-bold text-[#57534E]">
                              {code}
                            </span>
                            <span className="truncate text-xs font-bold text-[#18181B]">
                              {mod.title}
                            </span>
                          </div>
                          <div className="mt-0.5 flex items-center gap-1.5 font-mono text-[9.5px] text-[#57534E]">
                            <span>{getEngineShortLabel(mod.visualType)}</span>
                            <span>·</span>
                            <span>
                              {mod.visualType === "flashcard_deck"
                                ? `${mod.flashcards.length} cards`
                                : `${mod.steps.length} steps`}
                            </span>
                          </div>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : null}
          </div>
        );
      })}
    </div>
  );

  return (
    <>
      {/* Mobile (< 1024px) Collapsible Topic Drawer Bar */}
      <div className="lg:hidden">
        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border-2 border-[#18181B] bg-[#FFFDF8] px-3.5 py-2.5 text-left shadow-[3px_3px_0px_#18181B]"
        >
          <span className="flex min-w-0 items-center gap-2">
            <ListTree className="h-4 w-4 shrink-0 text-[#E86F51]" />
            <span className="truncate font-mono text-xs font-bold text-[#18181B]">
              Topics · {activeModule?.title ?? blueprint.title}
            </span>
          </span>
          <span className="shrink-0 rounded-full border border-[#18181B] bg-[#B8E0A8] px-2 py-0.5 font-mono text-[10px] font-bold text-[#18181B]">
            {completedModulesCount}/{allModules.length}
          </span>
        </button>

        {mobileOpen ? (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Lesson Topics"
            className="fixed inset-0 z-50 flex bg-[#18181B]/40 backdrop-blur-[1px]"
          >
            <div className="flex h-full w-80 max-w-[85vw] flex-col border-r-2 border-[#18181B] bg-[#FFFDF8] p-4 shadow-[4px_0px_0px_#18181B]">
              <div className="mb-3 flex items-center justify-between border-b border-[#E8E0D0] pb-2.5">
                <div className="flex items-center gap-2 font-mono text-xs font-bold text-[#18181B]">
                  <ListTree className="h-4 w-4 text-[#E86F51]" />
                  <span>TOPIC MAP</span>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  aria-label="Close topic menu"
                  className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border border-[#18181B] bg-[#FAF6EE]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto pr-1">{sidebarBody}</div>
            </div>
            <button
              type="button"
              aria-label="Dismiss topic menu"
              className="flex-1"
              onClick={() => setMobileOpen(false)}
            />
          </div>
        ) : null}
      </div>

      {/* Desktop Left Collapsible Sidebar */}
      <aside
        aria-label="Topic folders"
        className={`hidden shrink-0 flex-col lg:flex ${
          collapsed ? "w-12" : "w-[252px]"
        } transition-all duration-200`}
      >
        {collapsed ? (
          <div className="panel-calm flex flex-col items-center gap-3 p-2">
            <button
              type="button"
              onClick={onToggleCollapse}
              title="Expand topic folders"
              aria-label="Expand topic folders"
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border-[1.5px] border-[#18181B] bg-[#F4D37B] text-[#18181B] shadow-[2px_2px_0px_#18181B]"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <div className="font-mono text-[10px] font-bold text-[#57534E]">
              {completedModulesCount}/{allModules.length}
            </div>
          </div>
        ) : (
          <div className="panel-calm flex h-full flex-col p-3">
            <div className="mb-3 flex items-center justify-between gap-2 border-b border-[#E8E0D0] pb-2.5">
              <div className="flex items-center gap-1.5">
                <ListTree className="h-3.5 w-3.5 text-[#E86F51]" />
                <span className="font-mono text-[11px] font-bold tracking-wider text-[#18181B] uppercase">
                  Lesson Map
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="rounded-full border border-[#18181B] bg-[#B8E0A8] px-2 py-0.5 font-mono text-[10px] font-bold text-[#18181B]">
                  {completedModulesCount}/{allModules.length}
                </span>
                <button
                  type="button"
                  onClick={onToggleCollapse}
                  title="Collapse topic sidebar"
                  aria-label="Collapse topic sidebar"
                  className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-md border border-[#D8CFC0] bg-[#FAF6EE] text-[#57534E] hover:border-[#18181B] hover:text-[#18181B]"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div className="max-h-[600px] flex-1 overflow-y-auto pr-0.5">
              {sidebarBody}
            </div>

            {blueprint.skippedLogisticsCount > 0 ? (
              <div className="mt-3 rounded-lg border border-[#D8CFC0] bg-[#FAF6EE] px-2.5 py-2 font-mono text-[10px] text-[#57534E]">
                Skipped {blueprint.skippedLogisticsCount} intro/admin slides so
                you focus only on exam material.
              </div>
            ) : null}
          </div>
        )}
      </aside>
    </>
  );
}
