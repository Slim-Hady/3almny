"use client";

import Link from "next/link";
import { useEffect } from "react";
import { Home, RotateCcw } from "lucide-react";
import { AlmyPixelSprite } from "@/components/mascot/AlmyMascot";

export default function AppErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[app/error] Uncaught route error:", error);
  }, [error]);

  return (
    <div className="bg-iso-grid flex min-h-screen items-center justify-center px-4 py-12">
      <div className="card-brutal w-full max-w-md rounded-xl p-6 text-center sm:p-8">
        <div className="pill-tactile mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-xl bg-[#F09AA0]">
          <AlmyPixelSprite size={44} mood="booped" />
        </div>

        <span className="pill-tactile inline-block rounded-md bg-[#F4D37B] px-2.5 py-1 font-mono text-[11px] font-bold text-[#18181B]">
          3ALMNY_RECOVER.ERR
        </span>

        <h1 className="font-display mt-4 text-2xl font-bold tracking-tight text-[#18181B]">
          Something slipped off the desk
        </h1>

        <p className="mt-2 text-sm leading-relaxed text-[#57534E]">
          An unexpected error happened while rendering this page. Your study
          data is safe — try reloading this view.
        </p>

        {error.digest ? (
          <p className="mt-3 rounded-md border border-[#E8E0D0] bg-[#FAF6EE] px-2.5 py-1.5 font-mono text-[11px] text-[#57534E]">
            Ref: {error.digest}
          </p>
        ) : null}

        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          <button
            type="button"
            onClick={reset}
            className="btn-tactile flex-1 rounded-lg bg-[#E86F51] px-4 py-2.5 text-sm font-bold text-[#FFFDF8]"
          >
            <RotateCcw className="h-4 w-4" />
            <span>Try Again</span>
          </button>

          <Link
            href="/"
            className="btn-tactile flex-1 rounded-lg bg-[#FFFDF8] px-4 py-2.5 text-sm font-semibold text-[#18181B]"
          >
            <Home className="h-4 w-4" />
            <span>Back Home</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
