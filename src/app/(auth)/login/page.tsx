"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState, type FormEvent } from "react";
import { AlertCircle, ArrowRight, Sparkles } from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { AlmyInlineLoader } from "@/components/mascot/AlmyPixelLoader";
import { AuthShell } from "@/components/auth/AuthShell";
import { GoogleOAuthButton } from "@/components/auth/GoogleOAuthButton";
import { loginSchema } from "@/lib/auth/validation";

const OAUTH_QUERY_MESSAGES: Record<string, string> = {
  oauth_not_configured:
    "Google sign-in is not configured right now. Use email login or Try Demo Mode.",
  oauth_cancelled:
    "Google sign-in was cancelled or denied. If your Google app is in Testing mode, add your email under Test users in Google Cloud Console.",
  oauth_failed: "Google sign-in could not be completed. Please try again.",
};

function LoginFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { status, login, enterDemoMode } = useAuth();
  const navigatingRef = useRef(false);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [generalError, setGeneralError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const oauthErrorParam = searchParams.get("error");
  const oauthBannerMessage = oauthErrorParam
    ? OAUTH_QUERY_MESSAGES[oauthErrorParam] ?? null
    : null;

  // Client fallback redirect if already authenticated (mirrors middleware.ts)
  useEffect(() => {
    if (status === "authenticated" && !navigatingRef.current) {
      navigatingRef.current = true;
      router.replace("/library");
      router.refresh();
    }
  }, [status, router]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setGeneralError(null);
    setFieldErrors({});

    const parsed = loginSchema.safeParse({ email, password });
    if (!parsed.success) {
      const flattened = parsed.error.flatten().fieldErrors;
      setFieldErrors(flattened);
      setGeneralError("Please fix the highlighted fields.");
      return;
    }

    setSubmitting(true);
    const result = await login({
      email: parsed.data.email,
      password: parsed.data.password,
    });
    setSubmitting(false);

    if (!result.ok) {
      setGeneralError(result.error.message);
      if (result.error.fieldErrors) {
        setFieldErrors(result.error.fieldErrors);
      }
      return;
    }

    navigatingRef.current = true;
    router.replace("/library");
    router.refresh();
  }

  function handleTryDemo() {
    enterDemoMode();
    router.push("/library");
  }

  const emailError = fieldErrors.email?.[0];
  const passwordError = fieldErrors.password?.[0];

  return (
    <AuthShell
      heading="Welcome back"
      subheading="Sign in to pick up your lectures, visual notes, and exam readiness."
      almyNote="Missed you! Log in and let's knock out two topics before your coffee gets cold."
    >
      {oauthBannerMessage ? (
        <div
          role="alert"
          data-testid="oauth-error-banner"
          className="mb-4 flex items-start gap-2.5 rounded-lg border-2 border-[#18181B] bg-[#F4D37B]/65 p-3 text-sm font-medium text-[#18181B] shadow-[2px_2px_0px_#18181B]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#18181B]" />
          <span>{oauthBannerMessage}</span>
        </div>
      ) : null}

      {generalError ? (
        <div
          role="alert"
          data-testid="login-error-alert"
          className="mb-4 flex items-start gap-2.5 rounded-lg border-2 border-[#18181B] bg-[#F09AA0]/55 p-3 text-sm font-medium text-[#18181B] shadow-[2px_2px_0px_#18181B]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#18181B]" />
          <span>{generalError}</span>
        </div>
      ) : null}

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <div>
          <label
            htmlFor="login-email"
            className="mb-1.5 block text-sm font-semibold text-[#18181B]"
          >
            Email address
          </label>
          <input
            id="login-email"
            name="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (fieldErrors.email) {
                setFieldErrors((prev) => ({ ...prev, email: [] }));
              }
            }}
            aria-invalid={Boolean(emailError)}
            aria-describedby={emailError ? "login-email-error" : undefined}
            data-testid="login-email-input"
            placeholder="sara@uni.edu"
            className="input-tactile"
          />
          {emailError ? (
            <p
              id="login-email-error"
              data-testid="login-email-error"
              className="mt-1 font-mono text-xs font-medium text-[#B91C1C]"
            >
              {emailError}
            </p>
          ) : null}
        </div>

        <div>
          <label
            htmlFor="login-password"
            className="mb-1.5 block text-sm font-semibold text-[#18181B]"
          >
            Password
          </label>
          <input
            id="login-password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              if (fieldErrors.password) {
                setFieldErrors((prev) => ({ ...prev, password: [] }));
              }
            }}
            aria-invalid={Boolean(passwordError)}
            aria-describedby={passwordError ? "login-password-error" : undefined}
            data-testid="login-password-input"
            placeholder="Enter your password"
            className="input-tactile"
          />
          {passwordError ? (
            <p
              id="login-password-error"
              data-testid="login-password-error"
              className="mt-1 font-mono text-xs font-medium text-[#B91C1C]"
            >
              {passwordError}
            </p>
          ) : null}
        </div>

        <button
          type="submit"
          disabled={submitting}
          data-testid="login-submit-button"
          className="btn-tactile w-full rounded-lg bg-[#E86F51] px-4 py-2.5 text-sm font-bold text-[#FFFDF8]"
        >
          {submitting ? (
            <AlmyInlineLoader sentence="Signing you in..." size="xs" />
          ) : (
            <>
              <span>Log In</span>
              <ArrowRight className="h-4 w-4" />
            </>
          )}
        </button>
      </form>

      <div className="my-5 flex items-center gap-3">
        <div className="h-[1.5px] flex-1 bg-[#E8E0D0]" />
        <span className="font-mono text-[11px] font-bold text-[#57534E]">OR</span>
        <div className="h-[1.5px] flex-1 bg-[#E8E0D0]" />
      </div>

      <div className="space-y-3">
        <GoogleOAuthButton disabled={submitting} />

        <button
          type="button"
          onClick={handleTryDemo}
          disabled={submitting}
          data-testid="login-try-demo-button"
          className="btn-tactile w-full rounded-lg bg-[#F4D37B] px-4 py-2.5 text-sm font-bold text-[#18181B]"
        >
          <Sparkles className="h-4 w-4" />
          <span>Try Demo Mode</span>
        </button>
      </div>

      <p className="mt-6 text-center text-sm text-[#57534E]">
        New to 3almny?{" "}
        <Link
          href="/signup"
          data-testid="login-to-signup-link"
          className="font-semibold text-[#18181B] underline decoration-[#E86F51] decoration-2 underline-offset-4 hover:text-[#E86F51]"
        >
          Create a free account
        </Link>
      </p>
    </AuthShell>
  );
}

function LoginPageFallback() {
  return (
    <AuthShell
      heading="Welcome back"
      subheading="Sign in to pick up your lectures, visual notes, and exam readiness."
      almyNote="Loading your study desk..."
    >
      <div className="space-y-4">
        <div className="h-11 animate-pulse rounded-lg border-2 border-[#D8CFC0] bg-[#FAF6EE]" />
        <div className="h-11 animate-pulse rounded-lg border-2 border-[#D8CFC0] bg-[#FAF6EE]" />
        <div className="h-11 animate-pulse rounded-lg border-2 border-[#D8CFC0] bg-[#FAF6EE]" />
      </div>
    </AuthShell>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<LoginPageFallback />}>
      <LoginFormContent />
    </Suspense>
  );
}
