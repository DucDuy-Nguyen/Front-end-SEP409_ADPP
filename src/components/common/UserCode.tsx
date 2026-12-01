import React, { useEffect, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";
import { formatUserCode } from "../../utils/userCode";

interface UserCodeTagProps {
  code?: string | null;
  className?: string;
  /** "ID: " by default; "ID " where a line already reads "Chủ phòng: … · ID 47TH5". */
  prefix?: string;
  /** A small copy button, shown on hover or keyboard focus (always on touch screens). */
  copyable?: boolean;
}

/**
 * "ID: 47TH5": a person's public ID (never the numeric userId), in monospace. Nothing when the Backend sent no code.
 */
export const UserCodeTag: React.FC<UserCodeTagProps> = ({ code, className = "", prefix = "ID: ", copyable = false }) => {
  const [copied, setCopied] = useState(false);
  const resetRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (resetRef.current) clearTimeout(resetRef.current);
  }, []);

  const shown = formatUserCode(code);
  if (!shown) return null;

  const copy = async (e: React.MouseEvent) => {
    // A tag inside a clickable row or link: copying must not open it
    e.preventDefault();
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(shown);
      setCopied(true);
      if (resetRef.current) clearTimeout(resetRef.current);
      resetRef.current = setTimeout(() => setCopied(false), 1500);
    } catch {
      // Not allowed (no clipboard): nothing to undo, the ID stays selectable
    }
  };

  return (
    <span data-testid="user-code" className={`group/usercode inline-flex items-center gap-0.5 whitespace-nowrap ${className}`}>
      <span>
        {prefix}
        <span className="font-mono tracking-wide">{shown}</span>
      </span>
      {copyable && (
        <>
          <button
            type="button"
            onClick={(e) => void copy(e)}
            aria-label={`Sao chép ID ${shown}`}
            title="Sao chép ID"
            data-testid="user-code-copy"
            className="inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-full text-label-tertiary opacity-0 transition-[opacity,background-color,color] duration-(--t-fast) hover:bg-canvas-secondary hover:text-label focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 group-hover/usercode:opacity-100 [@media(hover:none)]:opacity-100"
          >
            {copied ? <Check size={12} className="text-ap-success" aria-hidden="true" /> : <Copy size={12} aria-hidden="true" />}
          </button>
          <span role="status" className="sr-only">
            {copied ? "Đã sao chép ID" : ""}
          </span>
        </>
      )}
    </span>
  );
};

/**
 * Copies the user's ID (as shown, upper case) and says so through `onCopied` ("Đã sao chép ID").
 */
export const CopyUserCodeButton: React.FC<{
  code?: string | null;
  onCopied: (message: string) => void;
  className?: string;
}> = ({ code, onCopied, className = "" }) => {
  const [copied, setCopied] = useState(false);
  const shown = formatUserCode(code);
  if (!shown) return null;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(shown);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
      onCopied("Đã sao chép ID");
    } catch {
      onCopied("Không sao chép được ID. Hãy chọn và sao chép thủ công.");
    }
  };

  return (
    <button
      type="button"
      onClick={() => void copy()}
      aria-label={`Sao chép ID ${shown}`}
      title="Sao chép ID"
      data-testid="copy-user-code"
      className={`inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-label-secondary transition-colors duration-(--t-fast) hover:bg-canvas-secondary hover:text-label focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30 ${className}`}
    >
      {copied ? <Check size={15} className="text-ap-success" aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
    </button>
  );
};
