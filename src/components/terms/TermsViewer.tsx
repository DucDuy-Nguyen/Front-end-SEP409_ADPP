import React, { useCallback, useEffect, useMemo, useRef } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import type { TermsDocument } from "../../types/terms.types";
import { formatLocalDateTime } from "../../utils/competitionTime";

/** "Điều 1. Phạm vi" -> "dieu-1-pham-vi" (ids for the table of contents) */
export const slugify = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

/** The "## " headings of the Markdown, for the table of contents. */
export const extractHeadings = (content: string): { text: string; id: string }[] => {
  const out: { text: string; id: string }[] = [];
  let inFence = false;
  for (const line of content.split(/\r?\n/)) {
    if (/^\s*```/.test(line)) inFence = !inFence;
    const m = !inFence && /^##\s+(.+?)\s*#*\s*$/.exec(line);
    if (m) {
      const text = m[1].replace(/[*_`]/g, "");
      out.push({ text, id: `terms-${slugify(text)}` });
    }
  }
  return out;
};

const textOf = (node: React.ReactNode): string =>
  React.Children.toArray(node)
    .map((c) => (typeof c === "string" || typeof c === "number" ? String(c) : React.isValidElement<{ children?: React.ReactNode }>(c) ? textOf(c.props.children) : ""))
    .join("");

// Raw HTML in the Markdown is never rendered (react-markdown escapes it); links keep to http(s) and mailto.
const components: Components = {
  h1: ({ children }) => <h3 className="mt-(--s-5) text-(length:--text-headline) font-bold">{children}</h3>,
  h2: ({ children }) => (
    <h3 id={`terms-${slugify(textOf(children))}`} className="mt-(--s-6) scroll-mt-(--s-4) text-(length:--text-headline) font-semibold">
      {children}
    </h3>
  ),
  h3: ({ children }) => <h4 className="mt-(--s-4) text-(length:--text-body) font-semibold">{children}</h4>,
  h4: ({ children }) => <h5 className="mt-(--s-3) font-semibold">{children}</h5>,
  p: ({ children }) => <p className="mt-(--s-3) leading-(--leading-body)">{children}</p>,
  ul: ({ children }) => <ul className="mt-(--s-3) list-disc space-y-(--s-1) pl-(--s-5)">{children}</ul>,
  ol: ({ children }) => <ol className="mt-(--s-3) list-decimal space-y-(--s-1) pl-(--s-5)">{children}</ol>,
  a: ({ href, children }) => (
    <a href={href} target="_blank" rel="noopener noreferrer" className="text-accent hover:underline">
      {children}
    </a>
  ),
  table: ({ children }) => (
    <div className="mt-(--s-3) overflow-x-auto rounded-ap-md ring-1 ring-separator">
      <table className="w-full text-left text-(length:--text-callout)">{children}</table>
    </div>
  ),
  thead: ({ children }) => <thead className="bg-canvas-secondary text-label-secondary">{children}</thead>,
  th: ({ children }) => <th className="px-(--s-3) py-(--s-2) font-medium">{children}</th>,
  td: ({ children }) => <td className="border-t border-separator px-(--s-3) py-(--s-2) align-top">{children}</td>,
  blockquote: ({ children }) => <blockquote className="mt-(--s-3) border-l-4 border-separator pl-(--s-4) text-label-secondary">{children}</blockquote>,
  hr: () => <hr className="my-(--s-5) border-separator" />,
};

interface Props {
  terms: TermsDocument;
  /** Called when the reader has scrolled to the bottom (or there is nothing to scroll) */
  onReachedEnd?: () => void;
  /** Tailwind height of the scrolling frame */
  heightClass?: string;
}

const END_TOLERANCE = 8;

/** Title, version, table of contents and the Markdown text in its own scrolling frame. */
const TermsViewer: React.FC<Props> = ({ terms, onReachedEnd, heightClass = "h-[60vh]" }) => {
  const frame = useRef<HTMLDivElement>(null);
  const reached = useRef(false);
  const callback = useRef(onReachedEnd);
  callback.current = onReachedEnd;
  const headings = useMemo(() => extractHeadings(terms.content), [terms.content]);

  const check = useCallback(() => {
    const el = frame.current;
    if (!el || reached.current) return;
    if (el.scrollHeight - el.scrollTop - el.clientHeight <= END_TOLERANCE) {
      reached.current = true;
      callback.current?.();
    }
  }, []);

  // A new text: the reader has not reached its end yet (a short text has nothing to scroll, so it counts as read)
  useEffect(() => {
    reached.current = false;
    frame.current?.scrollTo?.({ top: 0 });
    check();
  }, [terms.version, terms.content, check]);

  const goTo = (id: string) => document.getElementById(id)?.scrollIntoView?.({ block: "start" });

  return (
    <article aria-labelledby="terms-title" className="space-y-(--s-3)">
      <header className="space-y-1">
        <h2 id="terms-title" className="text-(length:--text-title) font-bold leading-(--leading-tight) tracking-(--tracking-display)">
          {terms.title}
        </h2>
        <p data-testid="terms-version" className="text-(length:--text-callout) text-label-secondary">
          Phiên bản {terms.version} · hiệu lực {(formatLocalDateTime(terms.effectiveDate).split(" ")[0] || terms.effectiveDate)}
        </p>
      </header>

      {headings.length > 1 && (
        <nav aria-label="Mục lục" className="rounded-ap-md bg-canvas-secondary p-(--s-3)">
          <ul className="flex flex-wrap gap-x-(--s-4) gap-y-1 text-(length:--text-callout)">
            {headings.map((h) => (
              <li key={h.id}>
                <button type="button" onClick={() => goTo(h.id)} className="cursor-pointer text-accent hover:underline focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30">
                  {h.text}
                </button>
              </li>
            ))}
          </ul>
        </nav>
      )}

      <div
        ref={frame}
        onScroll={check}
        tabIndex={0}
        role="region"
        aria-label="Nội dung quy định"
        data-testid="terms-frame"
        className={`${heightClass} overflow-y-auto rounded-ap-lg bg-elevated p-(--s-5) text-(length:--text-callout) shadow-ap-sm focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30`}
      >
        <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
          {terms.content}
        </ReactMarkdown>
      </div>
    </article>
  );
};

export default TermsViewer;
