"use client";

import katex from "katex";
import { Fragment, useMemo, type ReactNode } from "react";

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

function renderInlineMarkdown(value: string, keyPrefix: string) {
  // Tokenize inline code, bold+italic, bold, italic, strikethrough, and markdown links cleanly
  const pattern =
    /(`[^`\n]+`|\*\*\*[^*\n]+?\*\*\*|\*\*[^*\n]+?\*\*|__[^_\n]+?__|~~[^~\n]+?~~|(?<!\*)\*(?!\s)[^*\n]+?(?<!\s)\*(?!\*)|(?<!\w)_(?!\s)[^_\n]+?(?<!\s)_(?!\w)|\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\))/g;

  const nodes: ReactNode[] = [];
  let lastIndex = 0;
  let tokenIdx = 0;

  for (const match of value.matchAll(pattern)) {
    const index = match.index ?? 0;
    const token = match[0];

    if (index > lastIndex) {
      nodes.push(
        <Fragment key={`${keyPrefix}-t-${tokenIdx++}`}>
          {value.slice(lastIndex, index)}
        </Fragment>
      );
    }

    if (token.startsWith("`") && token.endsWith("`") && token.length > 2) {
      nodes.push(
        <code
          key={`${keyPrefix}-c-${tokenIdx++}`}
          className="rounded border border-[#18181B]/15 bg-[#FAF6EE] px-1.5 py-0.5 font-mono text-[0.88em] font-semibold text-[#18181B]"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (
      token.startsWith("***") &&
      token.endsWith("***") &&
      token.length > 6
    ) {
      nodes.push(
        <strong
          key={`${keyPrefix}-bi-${tokenIdx++}`}
          className="font-bold italic text-[#18181B]"
        >
          {token.slice(3, -3)}
        </strong>
      );
    } else if (
      ((token.startsWith("**") && token.endsWith("**")) ||
        (token.startsWith("__") && token.endsWith("__"))) &&
      token.length > 4
    ) {
      nodes.push(
        <strong
          key={`${keyPrefix}-b-${tokenIdx++}`}
          className="font-semibold text-[#18181B]"
        >
          {token.slice(2, -2)}
        </strong>
      );
    } else if (
      token.startsWith("~~") &&
      token.endsWith("~~") &&
      token.length > 4
    ) {
      nodes.push(
        <del
          key={`${keyPrefix}-d-${tokenIdx++}`}
          className="text-[#57534E] line-through"
        >
          {token.slice(2, -2)}
        </del>
      );
    } else if (
      ((token.startsWith("*") && token.endsWith("*")) ||
        (token.startsWith("_") && token.endsWith("_"))) &&
      token.length > 2
    ) {
      nodes.push(
        <em key={`${keyPrefix}-i-${tokenIdx++}`} className="italic text-[#18181B]">
          {token.slice(1, -1)}
        </em>
      );
    } else if (match[2] && match[3]) {
      nodes.push(
        <a
          key={`${keyPrefix}-a-${tokenIdx++}`}
          href={match[3]}
          target="_blank"
          rel="noopener noreferrer"
          className="font-semibold text-[#C84B2E] underline decoration-[#E86F51]/60 underline-offset-2 hover:text-[#18181B]"
        >
          {match[2]}
        </a>
      );
    } else {
      nodes.push(
        <Fragment key={`${keyPrefix}-r-${tokenIdx++}`}>{token}</Fragment>
      );
    }

    lastIndex = index + token.length;
  }

  if (lastIndex < value.length) {
    nodes.push(
      <Fragment key={`${keyPrefix}-end`}>{value.slice(lastIndex)}</Fragment>
    );
  }

  return nodes;
}

function renderSegments(line: string, keyPrefix: string, inlineOnly = false) {
  const segments = splitMathSegments(line);
  return segments.map((seg, segIdx) => {
    if (seg.type === "display-math") {
      if (inlineOnly) {
        return <MathInline key={`${keyPrefix}-${segIdx}`} latex={seg.value} />;
      }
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
        {renderInlineMarkdown(seg.value, `${keyPrefix}-${segIdx}`)}
      </Fragment>
    );
  });
}

function containsDisplayMath(text: string): boolean {
  return /\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]/.test(text);
}

type MarkdownBlock =
  | { type: "code"; lang: string; content: string }
  | { type: "math"; latex: string }
  | { type: "table"; markdown: string }
  | { type: "heading"; level: number; text: string }
  | { type: "hr" }
  | { type: "blockquote"; lines: string[] }
  | { type: "takeaway"; label: string; text: string }
  | { type: "ul"; items: Array<{ text: string; indent: number }> }
  | { type: "ol"; items: Array<{ num: string; text: string }> }
  | { type: "paragraph"; text: string };

function isTableDividerLine(line: string): boolean {
  return /^\|?[\s:-]+(\|[\s:-]+)+\|?$/.test(line.trim());
}

function parseMarkdownBlocks(rawText: string): MarkdownBlock[] {
  const normalized = rawText.replace(/\r\n/g, "\n");
  const lines = normalized.split("\n");
  const blocks: MarkdownBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // 1. Fenced code block (```lang ... ```)
    const fenceMatch = trimmed.match(/^```([a-zA-Z0-9_+-]*)\s*$/);
    if (fenceMatch) {
      const lang = fenceMatch[1] ?? "";
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith("```")) {
        codeLines.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++; // consume closing ```
      blocks.push({ type: "code", lang, content: codeLines.join("\n") });
      continue;
    }

    // 2. Single-line or multi-line display math ($$ ... $$ or \[ ... \])
    if (
      trimmed.startsWith("$$") &&
      trimmed.endsWith("$$") &&
      trimmed.length > 4 &&
      !trimmed.slice(2, -2).includes("$$")
    ) {
      blocks.push({ type: "math", latex: trimmed.slice(2, -2).trim() });
      i++;
      continue;
    }
    if (
      trimmed.startsWith("\\[") &&
      trimmed.endsWith("\\]") &&
      trimmed.length > 4 &&
      !trimmed.slice(2, -2).includes("\\]")
    ) {
      blocks.push({ type: "math", latex: trimmed.slice(2, -2).trim() });
      i++;
      continue;
    }
    if (trimmed === "$$" || (trimmed.startsWith("$$") && !trimmed.slice(2).includes("$$"))) {
      const mathLines: string[] = [];
      const firstRest = trimmed.slice(2).trim();
      if (firstRest) mathLines.push(firstRest);
      i++;
      while (i < lines.length) {
        const cur = lines[i].trim();
        if (cur.endsWith("$$")) {
          const beforeEnd = cur.slice(0, -2).trim();
          if (beforeEnd) mathLines.push(beforeEnd);
          i++;
          break;
        }
        mathLines.push(lines[i]);
        i++;
      }
      blocks.push({ type: "math", latex: mathLines.join("\n").trim() });
      continue;
    }
    if (trimmed === "\\[" || (trimmed.startsWith("\\[") && !trimmed.includes("\\]"))) {
      const mathLines: string[] = [];
      const firstRest = trimmed.slice(2).trim();
      if (firstRest) mathLines.push(firstRest);
      i++;
      while (i < lines.length) {
        const cur = lines[i].trim();
        if (cur.endsWith("\\]")) {
          const beforeEnd = cur.slice(0, -2).trim();
          if (beforeEnd) mathLines.push(beforeEnd);
          i++;
          break;
        }
        mathLines.push(lines[i]);
        i++;
      }
      blocks.push({ type: "math", latex: mathLines.join("\n").trim() });
      continue;
    }

    // 3. Markdown Table (header row with `|` followed by separator row)
    if (
      trimmed.includes("|") &&
      i + 1 < lines.length &&
      isTableDividerLine(lines[i + 1])
    ) {
      const tableLines: string[] = [lines[i], lines[i + 1]];
      i += 2;
      while (i < lines.length && lines[i].trim().includes("|")) {
        tableLines.push(lines[i]);
        i++;
      }
      blocks.push({ type: "table", markdown: tableLines.join("\n") });
      continue;
    }

    // 4. Horizontal Rule (---, ***, ___)
    if (/^(?:[-*_]\s*){3,}$/.test(trimmed)) {
      blocks.push({ type: "hr" });
      i++;
      continue;
    }

    // 5. Markdown Heading (# .. ####)
    const headingMatch = trimmed.match(/^(#{1,4})\s+(.*)$/);
    if (headingMatch) {
      blocks.push({
        type: "heading",
        level: headingMatch[1].length,
        text: headingMatch[2].trim(),
      });
      i++;
      continue;
    }

    // 6. Key Takeaway / Exam Tip callout (matches plain or **bolded** prefix)
    const takeawayMatch = trimmed.match(
      /^(?:\*\*|__)?\s*(key\s+takeaway|exam\s+tip|quick\s+summary)\s*:?\s*(?:\*\*|__)?\s*:?\s+(.*)$/i
    );
    if (takeawayMatch) {
      blocks.push({
        type: "takeaway",
        label: takeawayMatch[1].trim(),
        text: takeawayMatch[2].trim(),
      });
      i++;
      continue;
    }

    // 7. Blockquote (> ...)
    if (trimmed.startsWith(">")) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith(">")) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ""));
        i++;
      }
      blocks.push({ type: "blockquote", lines: quoteLines });
      continue;
    }

    // 8. Unordered bullet list (-, *, •)
    if (/^\s*(?:[-•*])\s+/.test(rawLine)) {
      const items: Array<{ text: string; indent: number }> = [];
      while (i < lines.length) {
        const m = lines[i].match(/^(\s*)(?:[-•*])\s+(.*)$/);
        if (!m) break;
        items.push({
          indent: m[1].length >= 2 ? 1 : 0,
          text: m[2].trim(),
        });
        i++;
      }
      blocks.push({ type: "ul", items });
      continue;
    }

    // 9. Ordered numbered list (1. , 2) ...)
    if (/^\s*\d+[.)]\s+/.test(rawLine)) {
      const items: Array<{ num: string; text: string }> = [];
      while (i < lines.length) {
        const m = lines[i].match(/^\s*(\d+)[.)]\s+(.*)$/);
        if (!m) break;
        items.push({ num: m[1], text: m[2].trim() });
        i++;
      }
      blocks.push({ type: "ol", items });
      continue;
    }

    // 10. Regular paragraph (merge consecutive plain text lines until blank or next block syntax)
    const paraLines: string[] = [trimmed];
    i++;
    while (i < lines.length) {
      const nextRaw = lines[i];
      const nextTrim = nextRaw.trim();
      if (
        !nextTrim ||
        nextTrim.startsWith("```") ||
        nextTrim.startsWith("$$") ||
        nextTrim.startsWith("\\[") ||
        nextTrim.startsWith(">") ||
        /^#{1,4}\s+/.test(nextTrim) ||
        /^(?:[-*_]\s*){3,}$/.test(nextTrim) ||
        /^\s*(?:[-•*])\s+/.test(nextRaw) ||
        /^\s*\d+[.)]\s+/.test(nextRaw) ||
        /^(?:\*\*|__)?\s*(key\s+takeaway|exam\s+tip|quick\s+summary)\s*:?/i.test(
          nextTrim
        ) ||
        (nextTrim.includes("|") &&
          i + 1 < lines.length &&
          isTableDividerLine(lines[i + 1]))
      ) {
        break;
      }
      paraLines.push(nextTrim);
      i++;
    }
    blocks.push({ type: "paragraph", text: paraLines.join(" ") });
  }

  return blocks;
}

/**
 * Full Rich Markdown + KaTeX renderer for 3almny explanations, Slide Chatbot replies,
 * summaries, and cheat sheets: supports headings, bold/italic/strikethrough/links,
 * fenced code blocks, Markdown tables, ordered & nested bullet lists, blockquotes,
 * callouts, and inline/multi-line KaTeX math.
 */
export function RichMathText({
  text,
  className = "",
}: {
  text: string;
  className?: string;
}) {
  const blocks = useMemo(() => parseMarkdownBlocks(text), [text]);

  return (
    <div className={`space-y-2 ${className}`}>
      {blocks.map((block, bIdx) => {
        switch (block.type) {
          case "code":
            return (
              <div
                key={bIdx}
                className="overflow-hidden rounded-lg border-[1.5px] border-[#18181B] bg-[#232326] text-[#FAF6EE]"
              >
                {block.lang ? (
                  <div className="border-b border-[#FAF6EE]/15 bg-[#18181B] px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[#F4D37B]">
                    {block.lang}
                  </div>
                ) : null}
                <pre className="overflow-x-auto p-3 font-mono text-[12px] leading-relaxed text-[#FAF6EE]">
                  <code>{block.content}</code>
                </pre>
              </div>
            );

          case "math":
            return <MathBlock key={bIdx} latex={block.latex} className="my-1.5" />;

          case "table":
            return <MarkdownTableBlock key={bIdx} markdown={block.markdown} />;

          case "hr":
            return <hr key={bIdx} className="my-2 border-t border-[#E8E0D0]" />;

          case "heading": {
            const sizeCls =
              block.level === 1
                ? "text-[15px] border-b border-[#E8E0D0] pb-1"
                : block.level === 2
                  ? "text-[14px]"
                  : "text-[13px]";
            return (
              <h4
                key={bIdx}
                className={`font-display pt-1 font-bold leading-snug text-[#18181B] ${sizeCls}`}
              >
                {renderSegments(block.text, `h${bIdx}`, true)}
              </h4>
            );
          }

          case "takeaway":
            return (
              <div
                key={bIdx}
                className="rounded-lg border-[1.5px] border-[#18181B]/30 bg-[#F4D37B]/35 px-3 py-2 text-[13px] leading-relaxed text-[#18181B]"
              >
                <strong className="font-mono text-[10.5px] font-bold uppercase tracking-wide text-[#18181B]">
                  {block.label}:{" "}
                </strong>
                {renderSegments(block.text, `tk${bIdx}`)}
              </div>
            );

          case "blockquote":
            return (
              <blockquote
                key={bIdx}
                className="space-y-1 rounded-r-lg border-l-[3px] border-[#E86F51] bg-[#FAF6EE] px-3 py-2 text-[12.5px] leading-relaxed text-[#3F3F46]"
              >
                {block.lines.map((qLine, qIdx) => (
                  <div key={qIdx}>{renderSegments(qLine, `q${bIdx}_${qIdx}`)}</div>
                ))}
              </blockquote>
            );

          case "ul":
            return (
              <ul key={bIdx} className="space-y-1.5 pl-0.5">
                {block.items.map((item, itemIdx) => (
                  <li
                    key={itemIdx}
                    className={`flex items-start gap-2 text-[13px] leading-relaxed text-[#18181B] ${
                      item.indent > 0 ? "pl-4" : ""
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`mt-2 shrink-0 rounded-full ${
                        item.indent > 0
                          ? "h-1.5 w-1.5 border border-[#E86F51] bg-transparent"
                          : "h-1.5 w-1.5 bg-[#E86F51]"
                      }`}
                    />
                    <div className="min-w-0 flex-1">
                      {renderSegments(item.text, `ul${bIdx}_${itemIdx}`)}
                    </div>
                  </li>
                ))}
              </ul>
            );

          case "ol":
            return (
              <ol key={bIdx} className="space-y-1.5 pl-0.5">
                {block.items.map((item, itemIdx) => (
                  <li
                    key={itemIdx}
                    className="flex items-start gap-2 text-[13px] leading-relaxed text-[#18181B]"
                  >
                    <span className="mt-0.5 inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-md border border-[#18181B]/25 bg-[#FAF6EE] px-1 font-mono text-[10.5px] font-bold text-[#E86F51]">
                      {item.num}
                    </span>
                    <div className="min-w-0 flex-1">
                      {renderSegments(item.text, `ol${bIdx}_${itemIdx}`)}
                    </div>
                  </li>
                ))}
              </ol>
            );

          case "paragraph":
          default:
            if (containsDisplayMath(block.text)) {
              return (
                <div
                  key={bIdx}
                  className="text-[13px] leading-relaxed text-[#18181B]"
                >
                  {renderSegments(block.text, `p${bIdx}`)}
                </div>
              );
            }
            return (
              <p
                key={bIdx}
                className="text-[13px] leading-relaxed text-[#18181B]"
              >
                {renderSegments(block.text, `p${bIdx}`)}
              </p>
            );
        }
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
