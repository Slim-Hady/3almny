"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { BookOpen, ShieldCheck } from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { BrandHeader } from "@/components/auth/BrandHeader";
import { AdminDashboard } from "@/components/admin/AdminDashboard";
import { AlmyPixelDeskLoader } from "@/components/mascot/AlmyPixelLoader";
import { AlmyPixelSprite } from "@/components/mascot/AlmyMascot";

export default function AdminPage() {
  const router = useRouter();
  const { user, status } = useAuth();

  useEffect(() => {
    if (status === "unauthenticated") {
      router.replace("/login");
    }
  }, [status, router]);

  if (status === "loading" || status === "unauthenticated") {
    return (
      <div className="bg-iso-grid flex min-h-screen flex-col">
        <BrandHeader />
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6">
          <div className="card-brutal rounded-xl p-4 sm:p-6">
            <AlmyPixelDeskLoader
              title="Checking your admin badge..."
              messages={[
                "Opening the AI Control Room...",
                "Verifying your study studio pass...",
                "Almost ready!",
              ]}
            />
          </div>
        </main>
      </div>
    );
  }

  if (!user || user.isDemo) {
    return (
      <div className="bg-iso-grid flex min-h-screen flex-col">
        <BrandHeader />
        <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10 sm:px-6">
          <section className="card-brutal rounded-xl p-6 sm:p-8">
            <div className="flex flex-col items-start gap-5 sm:flex-row">
              <span className="pill-tactile flex h-14 w-14 shrink-0 items-center justify-center rounded-lg bg-[#F4D37B]">
                <AlmyPixelSprite size={36} portraitOnly />
              </span>
              <div>
                <span className="inline-flex items-center gap-1 rounded-[4px] border-[1.5px] border-[#18181B] bg-[#FFFDF8] px-2 py-0.5 font-mono text-[10px] font-bold tracking-wider">
                  <ShieldCheck className="h-3 w-3 text-[#E86F51]" />
                  ADMIN ONLY
                </span>
                <h1 className="font-display mt-2 text-2xl font-bold text-[#18181B]">
                  Demo guests can&apos;t peek at the bill
                </h1>
                <p className="mt-1.5 text-sm leading-relaxed text-[#57534E]">
                  The AI Control Room is reserved for workspace admins. Sign in
                  with an account listed in{" "}
                  <code className="rounded bg-[#FAF6EE] px-1 py-0.5 font-mono text-[11px]">
                    ADMIN_EMAILS
                  </code>{" "}
                  to see per-feature generations, tokens, and spend.
                </p>
                <div className="mt-4 flex flex-wrap gap-2.5">
                  <Link
                    href="/login"
                    className="btn-tactile rounded-lg bg-[#F4D37B] px-4 py-2 text-sm font-bold"
                  >
                    Sign in
                  </Link>
                  <Link
                    href="/library"
                    className="btn-tactile rounded-lg bg-[#FFFDF8] px-4 py-2 text-sm font-bold"
                  >
                    <BookOpen className="h-4 w-4" />
                    Back to library
                  </Link>
                </div>
              </div>
            </div>
          </section>
        </main>
      </div>
    );
  }

  if (!user.isAdmin) {
    return (
      <div className="bg-iso-grid flex min-h-screen flex-col">
        <BrandHeader />
        <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10 sm:px-6">
          <section className="card-brutal rounded-xl p-6 sm:p-8">
            <div className="flex flex-col items-start gap-5 sm:flex-row">
              <span className="pill-tactile flex h-14 w-14 shrink-0 items-center justify-center rounded-lg bg-[#F09AA0]">
                <ShieldCheck className="h-6 w-6 text-[#18181B]" />
              </span>
              <div>
                <span className="inline-flex items-center gap-1 rounded-[4px] border-[1.5px] border-[#18181B] bg-[#FFFDF8] px-2 py-0.5 font-mono text-[10px] font-bold tracking-wider">
                  <ShieldCheck className="h-3 w-3 text-[#E86F51]" />
                  ADMIN ONLY
                </span>
                <h1 className="font-display mt-2 text-2xl font-bold text-[#18181B]">
                  This room is admins only
                </h1>
                <p className="mt-1.5 text-sm leading-relaxed text-[#57534E]">
                  Your account{" "}
                  <span className="font-mono text-xs font-bold text-[#18181B]">
                    {user.email}
                  </span>{" "}
                  isn&apos;t on the admin list. Ask the workspace owner to add it
                  to{" "}
                  <code className="rounded bg-[#FAF6EE] px-1 py-0.5 font-mono text-[11px]">
                    ADMIN_EMAILS
                  </code>{" "}
                  and restart the app, then sign in again.
                </p>
                <div className="mt-4 flex flex-wrap gap-2.5">
                  <Link
                    href="/library"
                    className="btn-tactile rounded-lg bg-[#B8E0A8] px-4 py-2 text-sm font-bold"
                  >
                    <BookOpen className="h-4 w-4" />
                    Back to library
                  </Link>
                </div>
              </div>
            </div>
          </section>
        </main>
      </div>
    );
  }

  return (
    <div className="bg-iso-grid flex min-h-screen flex-col">
      <BrandHeader />
      <AdminDashboard />
    </div>
  );
}
