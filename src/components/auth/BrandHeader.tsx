"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  BookOpen,
  Calendar,
  ChevronDown,
  Lock,
  LogIn,
  LogOut,
  Mail,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { AlmyPixelSprite } from "@/components/mascot/AlmyMascot";
import type { AuthUser } from "@/lib/auth/types";

interface BrandHeaderProps {
  compact?: boolean;
  wide?: boolean;
}

function formatMemberSince(isoDate: string): string {
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return "Recently joined";
  return parsed.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function UserAvatar({
  user,
  size,
}: {
  user: AuthUser;
  size: "sm" | "md";
}) {
  const [imageBroken, setImageBroken] = useState(false);
  const sizeClass =
    size === "sm"
      ? "h-7 w-7 text-xs rounded-[5px]"
      : "h-11 w-11 text-base rounded-lg";

  if (user.avatarUrl && !imageBroken) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={user.avatarUrl}
        alt=""
        referrerPolicy="no-referrer"
        onError={() => setImageBroken(true)}
        className={`${sizeClass} shrink-0 border-[1.5px] border-[#18181B] object-cover`}
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      className={`${sizeClass} font-display inline-flex shrink-0 items-center justify-center border-[1.5px] border-[#18181B] bg-[#B8E0A8] font-bold text-[#18181B]`}
    >
      {user.username.slice(0, 1).toUpperCase()}
    </span>
  );
}

function NavbarProfileMenu({ user }: { user: AuthUser }) {
  const router = useRouter();
  const { logout } = useAuth();
  const [open, setOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const providerLabel =
    user.provider === "google" ? "Google Account" : "Email Account";

  useEffect(() => {
    if (!open) return;

    function handleOutsideClick(event: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
      }
    }

    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await logout();
      setOpen(false);
      router.replace("/login");
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label="Open account profile"
        data-testid="header-user-badge"
        className="btn-tactile rounded-lg bg-[#FFFDF8] px-2.5 py-1.5 text-sm font-bold text-[#18181B] hover:bg-[#FAF6EE]"
      >
        <UserAvatar user={user} size="sm" />
        <span className="hidden max-w-[130px] truncate font-mono text-xs sm:inline">
          {user.username}
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 text-[#57534E] transition-transform duration-150 ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {open ? (
        <div
          role="dialog"
          aria-label="Account profile details"
          data-testid="header-user-profile-popover"
          className="card-brutal absolute right-0 z-50 mt-2.5 w-80 max-w-[calc(100vw-2rem)] rounded-xl p-4"
        >
          {/* User Identity Row (Read-Only) */}
          <div className="flex items-start gap-3">
            <UserAvatar user={user} size="md" />
            <div className="min-w-0 flex-1">
              <p
                data-testid="profile-username"
                className="font-display truncate text-base font-bold text-[#18181B]"
              >
                {user.username}
              </p>
              <p
                data-testid="profile-email"
                className="mt-0.5 flex items-center gap-1.5 font-mono text-[11px] text-[#57534E]"
              >
                <Mail className="h-3 w-3 shrink-0 text-[#E86F51]" />
                <span className="truncate">{user.email}</span>
              </p>
            </div>
          </div>

          {/* Account Metadata Badges */}
          <div className="mt-3.5 space-y-2 border-t border-[#E8E0D0] pt-3">
            <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
              <span className="text-[#57534E]">Sign-in method</span>
              <span
                data-testid="profile-provider-badge"
                className="inline-flex items-center gap-1 rounded-full border-[1.5px] border-[#18181B] bg-[#DDD6FE] px-2 py-0.5 text-[10px] font-bold text-[#18181B]"
              >
                <ShieldCheck className="h-3 w-3" />
                <span>{providerLabel}</span>
              </span>
            </div>

            <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
              <span className="text-[#57534E]">Joined</span>
              <span className="inline-flex items-center gap-1 font-medium text-[#18181B]">
                <Calendar className="h-3 w-3 text-[#E86F51]" />
                <span>{formatMemberSince(user.createdAt)}</span>
              </span>
            </div>
          </div>

          {user.isAdmin ? (
            <Link
              href="/admin"
              onClick={() => setOpen(false)}
              className="btn-tactile mt-3 w-full rounded-lg bg-[#F4D37B] px-3.5 py-2 text-xs font-bold text-[#18181B]"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>Admin · AI Control Room</span>
            </Link>
          ) : null}

          {/* Read-Only Notice */}
          <div className="mt-3 flex items-center gap-1.5 rounded-lg border border-[#D8CFC0] bg-[#FAF6EE] px-2.5 py-2 font-mono text-[10px] text-[#57534E]">
            <Lock className="h-3 w-3 shrink-0 text-[#E86F51]" />
            <span>View-only profile · Editing name &amp; photo coming soon</span>
          </div>

          {/* Sign Out Action */}
          <button
            type="button"
            onClick={handleLogout}
            disabled={loggingOut}
            data-testid="logout-button"
            className="btn-tactile mt-3.5 w-full rounded-lg bg-[#FFFDF8] px-3.5 py-2 text-xs font-bold text-[#18181B] hover:bg-[#F09AA0]/45"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>{loggingOut ? "Logging out..." : "Log Out"}</span>
          </button>
        </div>
      ) : null}
    </div>
  );
}

export function BrandHeader({ compact = false, wide = false }: BrandHeaderProps) {
  const { user, status } = useAuth();
  const pathname = usePathname();
  const isOnLibrary = pathname === "/library";

  return (
    <header className="sticky top-0 z-30 w-full border-b-2 border-[#18181B] bg-[#FAF6EE]/95 backdrop-blur-xs">
      <div
        className={`mx-auto flex items-center justify-between gap-4 px-4 py-3.5 sm:px-6 ${
          wide ? "max-w-[1480px] lg:px-10 xl:px-12" : "max-w-6xl"
        }`}
      >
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
          <nav
            aria-label="Primary navigation"
            className="flex items-center gap-2.5 sm:gap-3"
          >
            {status === "loading" ? (
              <div
                aria-hidden="true"
                className="h-9 w-28 animate-pulse rounded-lg border-2 border-[#D8CFC0] bg-[#FFFDF8]"
              />
            ) : null}

            {status === "authenticated" && user && !user.isDemo ? (
              <>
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
                {user.isAdmin ? (
                  <Link
                    href="/admin"
                    data-testid="header-admin-link"
                    aria-label="Open Admin AI Control Room"
                    className="btn-tactile rounded-lg bg-[#DDD6FE] px-3 py-2 text-sm font-bold text-[#18181B]"
                  >
                    <ShieldCheck className="h-4 w-4" />
                    <span className="hidden sm:inline">Admin</span>
                  </Link>
                ) : null}
                <NavbarProfileMenu user={user} />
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
