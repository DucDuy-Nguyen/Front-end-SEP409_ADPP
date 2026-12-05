import React, { useCallback, useEffect, useRef, useState } from "react";
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from "lucide-react";

export type GlobalToastTone = "error" | "warning" | "success" | "info";

interface ToastItem {
  id: number;
  message: string;
  tone: GlobalToastTone;
}

const MAX_TOASTS = 3;
const AUTO_DISMISS_MS = 6500;
const DEDUPE_WINDOW_MS = 2500;
const CUSTOM_EVENT_NAME = "adpp:global-toast";

export function emitGlobalToast(message: string, tone: GlobalToastTone = "info") {
  if (typeof window === "undefined") return;
  const clean = message.trim();
  if (!clean) return;
  window.dispatchEvent(new CustomEvent(CUSTOM_EVENT_NAME, { detail: { message: clean, tone } }));
}

function detectTone(el: Element): GlobalToastTone {
  const explicit = el.getAttribute("data-toast");
  if (explicit === "success" || explicit === "warning" || explicit === "info" || explicit === "error") {
    return explicit;
  }
  const cls = typeof el.className === "string" ? el.className : "";
  if (/(bg-emerald|text-emerald|bg-ap-success|bg-green)/.test(cls)) return "success";
  if (/(bg-amber|bg-ap-warning|bg-yellow)/.test(cls)) return "warning";
  if (/(bg-blue-50|bg-accent-soft|text-accent)/.test(cls) && !/(danger|rose|red)/.test(cls)) return "info";
  return "error";
}

function extractReadableText(el: Element): string {
  // Ignore buttons/controls inside the alert when reading the main message
  const clone = el.cloneNode(true) as Element;
  clone.querySelectorAll("button, a, select, input, svg").forEach((n) => n.remove());
  const text = (clone.textContent ?? "").replace(/\s+/g, " ").trim();
  if (text.length >= 4) return text;
  return (el.textContent ?? "").replace(/\s+/g, " ").trim();
}

function shouldIgnoreElement(el: Element): boolean {
  if (el.closest("[data-global-toaster]") || el.closest("[data-no-toast]")) return true;
  // Skip NotificationToaster or AppToast (already floating on screen)
  if (el.closest("[aria-label='Thông báo mới']") || el.closest("[data-testid='app-toast']")) return true;
  if (el.classList.contains("sr-only")) return true;
  const cls = typeof el.className === "string" ? el.className : "";
  // Already fixed-position toast rendered by a component itself
  if (/\bfixed\b/.test(cls)) return true;
  return false;
}

const TONE_STYLES: Record<
  GlobalToastTone,
  { container: string; iconColor: string; Icon: React.FC<{ size?: number; className?: string }> }
> = {
  error: {
    container: "border-rose-300/90 bg-white/98 text-slate-900 shadow-lg dark:border-rose-700/70 dark:bg-slate-900/98 dark:text-slate-100",
    iconColor: "text-rose-600 dark:text-rose-400",
    Icon: AlertCircle,
  },
  warning: {
    container: "border-amber-300/90 bg-white/98 text-slate-900 shadow-lg dark:border-amber-700/70 dark:bg-slate-900/98 dark:text-slate-100",
    iconColor: "text-amber-600 dark:text-amber-400",
    Icon: AlertTriangle,
  },
  success: {
    container: "border-emerald-300/90 bg-white/98 text-slate-900 shadow-lg dark:border-emerald-700/70 dark:bg-slate-900/98 dark:text-slate-100",
    iconColor: "text-emerald-600 dark:text-emerald-400",
    Icon: CheckCircle2,
  },
  info: {
    container: "border-blue-300/90 bg-white/98 text-slate-900 shadow-lg dark:border-blue-700/70 dark:bg-slate-900/98 dark:text-slate-100",
    iconColor: "text-blue-600 dark:text-blue-400",
    Icon: Info,
  },
};

/**
 * Floating on-screen toast stack mounted once at App root.
 * Automatically surfaces every inline [role="alert"] and [data-toast] banner
 * from anywhere in the app so users never have to scroll up to notice errors or confirmations.
 */
const GlobalAlertToaster: React.FC = () => {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const nextIdRef = useRef(1);
  const recentRef = useRef<Map<string, number>>(new Map());
  const timersRef = useRef<Map<number, number>>(new Map());

  const dismiss = useCallback((id: number) => {
    const timer = timersRef.current.get(id);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (rawMessage: string, tone: GlobalToastTone) => {
      const message = rawMessage.replace(/\s+/g, " ").trim();
      if (message.length < 4 || /^đang tải/i.test(message)) return;

      const now = Date.now();
      const key = `${tone}:${message}`;
      const last = recentRef.current.get(key);
      if (last !== undefined && now - last < DEDUPE_WINDOW_MS) return;
      recentRef.current.set(key, now);

      // Prune old dedupe entries
      if (recentRef.current.size > 40) {
        for (const [k, ts] of recentRef.current.entries()) {
          if (now - ts > DEDUPE_WINDOW_MS * 2) recentRef.current.delete(k);
        }
      }

      const id = nextIdRef.current++;
      setToasts((prev) => [...prev.slice(-(MAX_TOASTS - 1)), { id, message, tone }]);
      const timer = window.setTimeout(() => dismiss(id), AUTO_DISMISS_MS);
      timersRef.current.set(id, timer);
    },
    [dismiss]
  );

  useEffect(() => {
    const onCustomToast = (ev: Event) => {
      const detail = (ev as CustomEvent<{ message?: string; tone?: GlobalToastTone }>).detail;
      if (detail?.message) {
        pushToast(detail.message, detail.tone ?? "info");
      }
    };
    window.addEventListener(CUSTOM_EVENT_NAME, onCustomToast);

    const inspectElement = (el: Element) => {
      if (shouldIgnoreElement(el)) return;
      const msg = extractReadableText(el);
      if (!msg) return;
      pushToast(msg, detectTone(el));
    };

    const observer = new MutationObserver((mutations) => {
      const candidates = new Set<Element>();
      for (const m of mutations) {
        if (m.type === "childList") {
          for (const node of Array.from(m.addedNodes)) {
            if (node.nodeType !== Node.ELEMENT_NODE) continue;
            const el = node as Element;
            if (el.matches('[role="alert"], [data-toast]')) {
              candidates.add(el);
            }
            el.querySelectorAll?.('[role="alert"], [data-toast]').forEach((child) => candidates.add(child));
          }
        } else if (m.type === "characterData" && m.target.parentElement) {
          const alertHost = m.target.parentElement.closest('[role="alert"], [data-toast]');
          if (alertHost) candidates.add(alertHost);
        }
      }
      candidates.forEach(inspectElement);
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
    });

    const timersMap = timersRef.current;
    return () => {
      window.removeEventListener(CUSTOM_EVENT_NAME, onCustomToast);
      observer.disconnect();
      timersMap.forEach((t) => window.clearTimeout(t));
      timersMap.clear();
    };
  }, [pushToast]);

  if (toasts.length === 0) return null;

  return (
    <div
      data-global-toaster="true"
      aria-live="polite"
      className="pointer-events-none fixed top-20 right-4 z-[9999] flex w-[calc(100vw-2rem)] max-w-md flex-col gap-2.5"
    >
      {toasts.map((t) => {
        const style = TONE_STYLES[t.tone];
        const Icon = style.Icon;
        return (
          <div
            key={t.id}
            className={`pointer-events-auto flex items-start gap-3 rounded-2xl border px-4 py-3.5 text-sm backdrop-blur-md transition-all animate-fade-in motion-reduce:animate-none ${style.container}`}
          >
            <Icon size={18} className={`mt-0.5 shrink-0 ${style.iconColor}`} />
            <p className="min-w-0 flex-1 leading-snug font-medium">{t.message}</p>
            <button
              type="button"
              onClick={() => dismiss(t.id)}
              aria-label="Đóng thông báo"
              className="flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            >
              <X size={14} />
            </button>
          </div>
        );
      })}
    </div>
  );
};

export default GlobalAlertToaster;

