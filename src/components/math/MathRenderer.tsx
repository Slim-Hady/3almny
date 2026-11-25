"use client";

import katex from "katex";
import { Fragment, useMemo } from "react";

/**
 * Strips accidental outer math delimiters ($...$, $$...$$, \[...\], \(...\))
 * and normalizes minor LaTeX quirks before passing to KaTeX.
 */
export function normalizeLatex(raw: string): string {
  let cleaned = raw.trim();

  if (cleaned.startsWith("$$") && cleaned.endsWith("$$") && cleaned.length > 4) {
    cleaned = cleaned.slice(2, -2).trim();
  } else if (
    cleaned.startsWith("\\[") &&
    cleaned.endsWith("\\]") &&
    cleaned.length > 4
  ) {
    cleaned = cleaned.slice(2, -2).trim();
  } else if (
    cleaned.startsWith("\\(") &&
    cleaned.endsWith("\\)") &&
    cleaned.length > 4
  ) {
    cleaned = cleaned.slice(2, -2).trim();
  } else if (
    cleaned.startsWith("$") &&
    cleaned.endsWith("$") &&
    cleaned.length > 2
  ) {
    cleaned = cleaned.slice(1, -1).trim();
  }

  return cleaned;
}

function renderKatexHtml(latex: string, displayMode: boolean): string {
  const normalized = normalizeLatex(latex);
  if (!normalized) return "";
  try {
    return katex.renderToString(normalized, {
      displayMode,
      throwOnError: false,
      strict: false,
      trust: false,
    });
  } catch {
    return "";
  }
}

/**
 * Renders a standalone mathematical equation with KaTeX in display mode.
 */
export function MathBlock({
  latex,
  className = "",
}: {
  latex: string;
  className?: string;
}) {
  const html = useMemo(() => renderKatexHtml(latex, true), [latex]);

  if (!html) {
    return (
      <div
        className={`overflow-x-auto rounded-lg border border-[#E8E0D0] bg-[#FAF6EE] px-3 py-2 font-mono text-xs text-[#18181B] ${className}`}
      >
        {latex}
      </div>
    );
  }

  return (
    <div
      className={`katex-card overflow-x-auto rounded-lg border border-[#E8E0D0] bg-[#FAF6EE] px-3.5 py-2.5 text-[#18181B] ${className}`}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

/**
 * Renders inline LaTeX inside a sentence.
 */
export function MathInline({ latex }: { latex: string }) {
  const html = useMemo(() => renderKatexHtml(latex, false), [latex]);
  if (!html) {
    return <span className="font-mono text-[0.92em]">{latex}</span>;
  }
  return (
    <span
      className="katex-inline align-baseline"
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

type TextSegment =
  | { type: "text"; value: string }
  | { type: "inline-math"; value: string }
  | { type: "display-math"; value: string };

const MATH_TOKEN_PATTERN =
  /(\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\)|\$(?!\s)(?:\\.|[^$\\])+?(?<!\s)\$)/g;

function splitMathSegments(input: string): TextSegment[] {
  const segments: TextSegment[] = [];
  let lastIndex = 0;

  for (const match of input.matchAll(MATH_TOKEN_PATTERN)) {
    const index = match.index ?? 0;
    const token = match[0];

    if (index > lastIndex) {
      segments.push({ type: "text", value: input.slice(lastIndex, index) });
    }

    if (token.startsWith("$$") || token.startsWith("\\[")) {
      segments.push({ type: "display-math", value: token });
    } else {
      segments.push({ type: "inline-math", value: token });
    }

    lastIndex = index + token.length;
  }

  if (lastIndex < input.length) {
    segments.push({ type: "text", value: input.slice(lastIndex) });
  }

  return segments;
}

function renderTextWithBold(value: string, keyPrefix: string) {
  const parts = value.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={`${keyPrefix}-b-${idx}`} className="font-semibold text-[#18181B]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code
          key={`${keyPrefix}-c-${idx}`}
          className="rounded border border-[#18181B]/15 bg-[#FAF6EE] px-1 py-0.5 font-mono text-[0.9em] font-medium text-[#18181B]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <Fragment key={`${keyPrefix}-t-${idx}`}>{part}</Fragment>;
  });
}

function renderSegments(line: string, keyPrefix: string) {
  const segments = splitMathSegments(line);
  return segments.map((seg, segIdx) => {
    if (seg.type === "display-math") {
      return (
        <MathBlock
          key={`${keyPrefix}-${segIdx}`}
          latex={seg.value}
          className="my-2"
        />
      );
    }
    if (seg.type === "inline-math") {
      return <MathInline key={`${keyPrefix}-${segIdx}`} latex={seg.value} />;
    }
    return (
      <Fragment key={`${keyPrefix}-${segIdx}`}>
        {renderTextWithBold(seg.value, `${keyPrefix}-${segIdx}`)}
      </Fragment>
    );
  });
}

/**
 * Renders prose containing inline `$...$` / `\(...\)` or display `$$...$$`
 * math expressions with KaTeX, plus clean bold (**text**), bullet lines,
 * and highlighted `Key takeaway:` callouts.
 */
export function RichMathText({
  text,
  className = "",
}: {
  text: string;
  className?: string;
}) {
  const lines = useMemo(
    () =>
      text
        .split(/\n+/)
        .map((line) => line.trim())
        .filter(Boolean),
    [text]
  );

  return (
    <div className={`space-y-1.5 ${className}`}>
      {lines.map((line, lineIdx) => {
        const isTakeaway = /^key\s+takeaway\s*:/i.test(line);
        const bulletMatch = line.match(/^(?:[-•*])\s+(.*)$/);

        if (isTakeaway) {
          const rest = line.replace(/^key\s+takeaway\s*:\s*/i, "");
          return (
            <p
              key={lineIdx}
              className="mt-2 rounded-md border border-[#18181B]/25 bg-[#F4D37B]/35 px-2.5 py-1.5 text-xs leading-relaxed text-[#18181B]"
            >
              <strong className="font-mono text-[11px] font-bold uppercase tracking-wide text-[#18181B]">
                Key takeaway:{" "}
              </strong>
              {renderSegments(rest, `l${lineIdx}`)}
            </p>
          );
        }

        if (bulletMatch) {
          return (
            <div
              key={lineIdx}
              className="flex items-start gap-2 pl-1 text-xs leading-relaxed text-[#18181B]"
            >
              <span
                aria-hidden="true"
                className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#E86F51]"
              />
              <div className="min-w-0 flex-1">
                {renderSegments(bulletMatch[1], `l${lineIdx}`)}
              </div>
            </div>
          );
        }

        return (
          <p
            key={lineIdx}
            className="text-xs leading-relaxed text-[#18181B]"
          >
            {renderSegments(line, `l${lineIdx}`)}
          </p>
        );
      })}
    </div>
  );
}

/**
 * Parses a GitHub-Flavored Markdown table string into a crisp tactile HTML table
 * with inline KaTeX math support inside every cell.
 */
export function MarkdownTableBlock({ markdown }: { markdown: string }) {
  const parsed = useMemo(() => {
    const rawLines = markdown
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line.includes("|"));

    if (rawLines.length < 2) return null;

    const splitCells = (row: string) =>
      row
        .replace(/^\|/, "")
        .replace(/\|$/, "")
        .split("|")
        .map((cell) => cell.trim());

    const headers = splitCells(rawLines[0]);
    const isSeparator = (line: string) =>
      /^\|?[\s:-]+(\|[\s:-]+)+\|?$/.test(line);

    const bodyStart = isSeparator(rawLines[1]) ? 2 : 1;
    const rows = rawLines.slice(bodyStart).map(splitCells);

    if (headers.length === 0) return null;
    return { headers, rows };
  }, [markdown]);

  if (!parsed) {
    return (
      <pre className="overflow-x-auto rounded-lg border border-[#E8E0D0] bg-[#FAF6EE] p-3 font-mono text-xs whitespace-pre-wrap text-[#18181B]">
        {markdown}
      </pre>
    );
  }

  return (
    <div className="overflow-x-auto rounded-lg border-[1.5px] border-[#18181B] bg-[#FFFDF8]">
      <table className="w-full border-collapse text-left text-xs">
        <thead>
          <tr className="border-b-[1.5px] border-[#18181B] bg-[#F4D37B]/45">
            {parsed.headers.map((header, idx) => (
              <th
                key={idx}
                className="px-3 py-2 font-mono text-[11px] font-bold text-[#18181B]"
              >
                <RichMathText text={header} />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {parsed.rows.map((row, rowIdx) => (
            <tr
              key={rowIdx}
              className="border-b border-[#E8E0D0] last:border-b-0 odd:bg-[#FFFDF8] even:bg-[#FAF6EE]/70"
            >
              {parsed.headers.map((_, colIdx) => (
                <td key={colIdx} className="px-3 py-2 text-[#18181B]">
                  <RichMathText text={row[colIdx] ?? ""} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
