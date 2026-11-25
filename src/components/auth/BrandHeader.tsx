"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpen, LogIn, Sparkles, UserCheck } from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { AlmyPixelSprite } from "@/components/mascot/AlmyMascot";

interface BrandHeaderProps {
  compact?: boolean;
}

export function BrandHeader({ compact = false }: BrandHeaderProps) {
  const { user, status } = useAuth();
  const pathname = usePathname();
  const isOnLibrary = pathname === "/library";

  return (
    <header className="w-full border-b-2 border-[#18181B] bg-[#FAF6EE]/95 backdrop-blur-xs">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
        <Link
          href="/"
          className="group inline-flex items-center gap-3 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#E86F51]"
        >
          <span className="pill-tactile flex h-10 w-10 items-center justify-center rounded-md bg-[#F4D37B] transition-transform duration-150 group-hover:-rotate-2">
            <AlmyPixelSprite size={28} portraitOnly />
          </span>
          <span className="flex items-center gap-2">
            <span className="font-display text-2xl font-bold tracking-tight text-[#18181B]">
              3almny
            </span>
            <span className="hidden rounded-[4px] border-[1.5px] border-[#18181B] bg-[#FFFDF8] px-1.5 py-0.5 font-mono text-[10px] font-bold tracking-wider text-[#18181B] shadow-[2px_2px_0px_#18181B] sm:inline-block">
              STUDY STUDIO
            </span>
          </span>
        </Link>

        {compact ? (
          <Link
            href="/"
            className="font-mono text-xs font-bold text-[#57534E] underline decoration-[#E86F51] decoration-2 underline-offset-4 hover:text-[#18181B]"
          >
            Back to home
          </Link>
        ) : (
          <nav aria-label="Primary navigation" className="flex items-center gap-2.5 sm:gap-3">
            {status === "loading" ? (
              <div
                aria-hidden="true"
                className="h-9 w-28 animate-pulse rounded-lg border-2 border-[#D8CFC0] bg-[#FFFDF8]"
              />
            ) : null}

            {status === "authenticated" && user ? (
              <>
                <span
                  data-testid="header-user-badge"
                  className="hidden items-center gap-1.5 rounded-full border-2 border-[#18181B] bg-[#FFFDF8] px-3 py-1 font-mono text-xs font-bold text-[#18181B] sm:inline-flex"
                >
                  <UserCheck className="h-3.5 w-3.5 text-[#E86F51]" />
                  <span className="max-w-[140px] truncate">{user.username}</span>
                </span>
                {!isOnLibrary ? (
                  <Link
                    href="/library"
                    data-testid="header-open-library"
                    className="btn-tactile rounded-lg bg-[#B8E0A8] px-3.5 py-2 text-sm font-bold text-[#18181B]"
                  >
                    <BookOpen className="h-4 w-4" />
                    <span>Open Library</span>
                  </Link>
                ) : null}
              </>
            ) : null}

            {status === "demo" ? (
              <>
                <span
                  data-testid="header-demo-badge"
                  className="hidden items-center gap-1.5 rounded-full border-2 border-[#18181B] bg-[#F4D37B] px-3 py-1 font-mono text-xs font-bold text-[#18181B] sm:inline-flex"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Demo Guest</span>
                </span>
                {!isOnLibrary ? (
                  <Link
                    href="/library"
                    data-testid="header-continue-demo"
                    className="btn-tactile rounded-lg bg-[#B8E0A8] px-3.5 py-2 text-sm font-bold text-[#18181B]"
                  >
                    Continue Demo
                  </Link>
                ) : null}
                <Link
                  href="/login"
                  data-testid="header-signin-link"
                  className="btn-tactile rounded-lg bg-[#FFFDF8] px-3.5 py-2 text-sm font-bold text-[#18181B]"
                >
                  Sign In
                </Link>
              </>
            ) : null}

            {status === "unauthenticated" ? (
              <>
                <Link
                  href="/login"
                  data-testid="header-login-link"
                  className="btn-tactile rounded-lg bg-[#FFFDF8] px-3.5 py-2 text-sm font-bold text-[#18181B]"
                >
                  <LogIn className="h-4 w-4" />
                  <span>Log In</span>
                </Link>
                <Link
                  href="/signup"
                  data-testid="header-signup-link"
                  className="btn-tactile rounded-lg bg-[#E86F51] px-3.5 py-2 text-sm font-bold text-[#FFFDF8]"
                >
                  Get Started
                </Link>
              </>
            ) : null}
          </nav>
        )}
      </div>
    </header>
  );
}
