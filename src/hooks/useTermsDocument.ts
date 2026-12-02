import { useCallback, useEffect, useRef, useState } from "react";
import termsApi from "../api/termsApi";
import type { TermsDocument, TermsType } from "../types/terms.types";
import { errorMessage } from "../pages/organizer/shared/organizerUi";

/** The current text of one of the terms (public, no sign-in). `reload` fetches it again. */
export const useTermsDocument = (type: TermsType, enabled = true) => {
  const [terms, setTerms] = useState<TermsDocument | null>(null);
  const [loading, setLoading] = useState(enabled);
  const [error, setError] = useState("");
  const seq = useRef(0);

  const reload = useCallback(async (): Promise<TermsDocument | null> => {
    const id = ++seq.current;
    setLoading(true);
    setError("");
    try {
      const res = await termsApi.getTerms(type);
      if (id !== seq.current) return null;
      if (res?.success && res.data) {
        setTerms(res.data);
        return res.data;
      }
      setError(res?.message || "Không tải được quy định.");
    } catch (err) {
      if (id === seq.current) setError(errorMessage(err, "Không tải được quy định."));
    } finally {
      if (id === seq.current) setLoading(false);
    }
    return null;
  }, [type]);

  useEffect(() => {
    if (enabled) void reload();
  }, [enabled, reload]);

  return { terms, loading, error, reload };
};
