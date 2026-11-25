import Link from "next/link";
import { ArrowLeft, BookOpen } from "lucide-react";
import { BrandHeader } from "@/components/auth/BrandHeader";
import { AlmyPixelSprite } from "@/components/mascot/AlmyMascot";

export default function NotFoundPage() {
  return (
    <div className="bg-iso-grid flex min-h-screen flex-col">
      <BrandHeader compact />
      <main className="mx-auto flex w-full max-w-md flex-1 items-center justify-center px-4 py-12">
        <div className="card-brutal w-full rounded-xl p-6 text-center sm:p-8">
          <div className="pill-tactile mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-xl bg-[#F4D37B]">
            <AlmyPixelSprite size={44} portraitOnly />
          </div>

          <span className="pill-tactile inline-block rounded-md bg-[#DDD6FE] px-2.5 py-1 font-mono text-[11px] font-bold text-[#18181B]">
            404 · PAGE NOT FOUND
          </span>

          <h1 className="font-display mt-4 text-2xl font-bold tracking-tight text-[#18181B]">
            That slide isn&apos;t in the deck
          </h1>

          <p className="mt-2 text-sm leading-relaxed text-[#57534E]">
            We couldn&apos;t find the page you asked for. Head back to the
            studio or jump straight into your library.
          </p>

          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <Link
              href="/library"
              className="btn-tactile flex-1 rounded-lg bg-[#E86F51] px-4 py-2.5 text-sm font-bold text-[#FFFDF8]"
            >
              <BookOpen className="h-4 w-4" />
              <span>Open Library</span>
            </Link>

            <Link
              href="/"
              className="btn-tactile flex-1 rounded-lg bg-[#FFFDF8] px-4 py-2.5 text-sm font-semibold text-[#18181B]"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Home</span>
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
