"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { AlertCircle, ArrowRight, Sparkles } from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { AlmyInlineLoader } from "@/components/mascot/AlmyPixelLoader";
import { AuthShell } from "@/components/auth/AuthShell";
import { GoogleOAuthButton } from "@/components/auth/GoogleOAuthButton";
import { registerSchema } from "@/lib/auth/validation";

export default function SignupPage() {
  const router = useRouter();
  const { status, register, enterDemoMode } = useAuth();
  const navigatingRef = useRef(false);

  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [generalError, setGeneralError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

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

    const parsed = registerSchema.safeParse({ username, email, password });
    if (!parsed.success) {
      const flattened = parsed.error.flatten().fieldErrors;
      setFieldErrors(flattened);
      setGeneralError("Please fix the highlighted fields.");
      return;
    }

    setSubmitting(true);
    const result = await register({
      username: parsed.data.username,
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

  const usernameError = fieldErrors.username?.[0];
  const emailError = fieldErrors.email?.[0];
  const passwordError = fieldErrors.password?.[0];

  return (
    <AuthShell
      heading="Create your study desk"
      subheading="Save your uploaded lectures, interactive diagrams, and exam readiness in one calm place."
      almyNote="No 80-slide reading marathons here. Make an account in 15 seconds and keep your lectures synced."
    >
      {generalError ? (
        <div
          role="alert"
          data-testid="signup-error-alert"
          className="mb-4 flex items-start gap-2.5 rounded-lg border-2 border-[#18181B] bg-[#F09AA0]/55 p-3 text-sm font-medium text-[#18181B] shadow-[2px_2px_0px_#18181B]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#18181B]" />
          <span>{generalError}</span>
        </div>
      ) : null}

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <div>
          <label
            htmlFor="signup-username"
            className="mb-1.5 block text-sm font-semibold text-[#18181B]"
          >
            Display name
          </label>
          <input
            id="signup-username"
            name="username"
            type="text"
            autoComplete="name"
            required
            value={username}
            onChange={(e) => {
              setUsername(e.target.value);
              if (fieldErrors.username) {
                setFieldErrors((prev) => ({ ...prev, username: [] }));
              }
            }}
            aria-invalid={Boolean(usernameError)}
            aria-describedby={usernameError ? "signup-username-error" : undefined}
            data-testid="signup-username-input"
            placeholder="Sara Ahmed"
            className="input-tactile"
          />
          {usernameError ? (
            <p
              id="signup-username-error"
              data-testid="signup-username-error"
              className="mt-1 font-mono text-xs font-medium text-[#B91C1C]"
            >
              {usernameError}
            </p>
          ) : null}
        </div>

        <div>
          <label
            htmlFor="signup-email"
            className="mb-1.5 block text-sm font-semibold text-[#18181B]"
          >
            Email address
          </label>
          <input
            id="signup-email"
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
            aria-describedby={emailError ? "signup-email-error" : undefined}
            data-testid="signup-email-input"
            placeholder="sara@uni.edu"
            className="input-tactile"
          />
          {emailError ? (
            <p
              id="signup-email-error"
              data-testid="signup-email-error"
              className="mt-1 font-mono text-xs font-medium text-[#B91C1C]"
            >
              {emailError}
            </p>
          ) : null}
        </div>

        <div>
          <label
            htmlFor="signup-password"
            className="mb-1.5 block text-sm font-semibold text-[#18181B]"
          >
            Password
          </label>
          <input
            id="signup-password"
            name="password"
            type="password"
            autoComplete="new-password"
            required
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              if (fieldErrors.password) {
                setFieldErrors((prev) => ({ ...prev, password: [] }));
              }
            }}
            aria-invalid={Boolean(passwordError)}
            aria-describedby={
              passwordError ? "signup-password-error" : "signup-password-hint"
            }
            data-testid="signup-password-input"
            placeholder="At least 8 characters"
            className="input-tactile"
          />
          {passwordError ? (
            <p
              id="signup-password-error"
              data-testid="signup-password-error"
              className="mt-1 font-mono text-xs font-medium text-[#B91C1C]"
            >
              {passwordError}
            </p>
          ) : (
            <p
              id="signup-password-hint"
              className="mt-1 font-mono text-[11px] text-[#57534E]"
            >
              Use 8+ characters. Spaces are kept exactly as typed.
            </p>
          )}
        </div>

        <button
          type="submit"
          disabled={submitting}
          data-testid="signup-submit-button"
          className="btn-tactile w-full rounded-lg bg-[#E86F51] px-4 py-2.5 text-sm font-bold text-[#FFFDF8]"
        >
          {submitting ? (
            <AlmyInlineLoader sentence="Creating your account..." size="xs" />
          ) : (
            <>
              <span>Create Account</span>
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
          data-testid="signup-try-demo-button"
          className="btn-tactile w-full rounded-lg bg-[#F4D37B] px-4 py-2.5 text-sm font-bold text-[#18181B]"
        >
          <Sparkles className="h-4 w-4" />
          <span>Try Demo Mode</span>
        </button>
      </div>

      <p className="mt-6 text-center text-sm text-[#57534E]">
        Already have an account?{" "}
        <Link
          href="/login"
          data-testid="signup-to-login-link"
          className="font-semibold text-[#18181B] underline decoration-[#E86F51] decoration-2 underline-offset-4 hover:text-[#E86F51]"
        >
          Log in
        </Link>
      </p>
    </AuthShell>
  );
}
