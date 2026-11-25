"use client";

import { useEffect } from "react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[app/global-error] Uncaught root layout error:", error);
  }, [error]);

  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "24px",
          backgroundColor: "#FAF6EE",
          color: "#18181B",
          fontFamily: "system-ui, -apple-system, sans-serif",
        }}
      >
        <div
          style={{
            width: "100%",
            maxWidth: "420px",
            backgroundColor: "#FFFDF8",
            border: "2px solid #18181B",
            borderRadius: "12px",
            padding: "32px 24px",
            boxShadow: "4px 4px 0px #18181B",
            textAlign: "center",
          }}
        >
          <div
            style={{
              display: "inline-block",
              padding: "4px 10px",
              borderRadius: "6px",
              border: "2px solid #18181B",
              backgroundColor: "#F4D37B",
              fontFamily: "monospace",
              fontSize: "11px",
              fontWeight: 700,
              marginBottom: "16px",
            }}
          >
            3ALMNY · SYSTEM RECOVERY
          </div>

          <h1 style={{ margin: "0 0 8px", fontSize: "22px", fontWeight: 700 }}>
            Something went wrong
          </h1>

          <p
            style={{
              margin: "0 0 20px",
              fontSize: "14px",
              lineHeight: 1.5,
              color: "#57534E",
            }}
          >
            3almny ran into an unexpected error. Click below to reload the
            studio cleanly.
          </p>

          {error.digest ? (
            <p
              style={{
                margin: "0 0 20px",
                padding: "6px 10px",
                borderRadius: "6px",
                backgroundColor: "#FAF6EE",
                border: "1px solid #E8E0D0",
                fontFamily: "monospace",
                fontSize: "11px",
                color: "#57534E",
              }}
            >
              Ref: {error.digest}
            </p>
          ) : null}

          <button
            type="button"
            onClick={reset}
            style={{
              width: "100%",
              padding: "10px 16px",
              borderRadius: "8px",
              border: "2px solid #18181B",
              backgroundColor: "#E86F51",
              color: "#FFFDF8",
              fontWeight: 700,
              fontSize: "14px",
              boxShadow: "2px 2px 0px #18181B",
              cursor: "pointer",
            }}
          >
            Reload 3almny
          </button>
        </div>
      </body>
    </html>
  );
}
