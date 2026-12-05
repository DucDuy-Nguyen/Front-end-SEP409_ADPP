import React, { createContext, useState, useEffect, useCallback, useRef, ReactNode } from "react";
import paymentApi from "../api/paymentApi";
import { useAuth } from "../hooks/useAuth";
import {
  creditHub,
  CreditBalanceUpdatedEvent,
  CreditTransactionCreatedEvent,
  EntitlementUpdatedEvent,
} from "../services/creditHub";
import {
  DebatePassesSummaryResponse,
  OrganizerEntitlementsSummaryResponse,
} from "../types";

export interface CreditContextType {
  balance: number | null;
  walletId: number | null;
  debatePasses: DebatePassesSummaryResponse | null;
  organizerEntitlements: OrganizerEntitlementsSummaryResponse | null;
  loading: boolean;
  walletLoading?: boolean;
  walletError?: string | null;
  passesLoading?: boolean;
  passesError?: string | null;
  organizerLoading?: boolean;
  organizerError?: string | null;
  latestTransaction: CreditTransactionCreatedEvent | null;
  refreshBalance: () => Promise<number | null>;
  refreshEntitlements: () => Promise<void>;
  setBalance: (newBalance: number) => void;
}

export const CreditContext = createContext<CreditContextType | null>(null);

function normalizeDebatePasses(raw: unknown): DebatePassesSummaryResponse | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const remaining = r.totalRemainingPasses ?? r.TotalRemainingPasses;
  if (typeof remaining !== "number") return null;

  const granted = r.totalGrantedPasses ?? r.TotalGrantedPasses;
  const used = r.totalUsedPasses ?? r.TotalUsedPasses;
  const purchased = r.totalPurchasedPasses ?? r.TotalPurchasedPasses;
  const adminGranted = r.totalAdminGrantedPasses ?? r.TotalAdminGrantedPasses;
  const expiringSoon = r.expiringSoonPasses ?? r.ExpiringSoonPasses;
  const activeCount = r.activeEntitlementsCount ?? r.ActiveEntitlementsCount;
  const entitlements = (r.entitlements ?? r.Entitlements) as
    | DebatePassesSummaryResponse["entitlements"]
    | undefined;

  return {
    totalRemainingPasses: remaining,
    totalGrantedPasses: typeof granted === "number" ? granted : remaining,
    totalUsedPasses:
      typeof used === "number"
        ? used
        : typeof granted === "number"
          ? Math.max(0, granted - remaining)
          : undefined,
    totalPurchasedPasses: typeof purchased === "number" ? purchased : undefined,
    totalAdminGrantedPasses: typeof adminGranted === "number" ? adminGranted : undefined,
    expiringSoonPasses: typeof expiringSoon === "number" ? expiringSoon : undefined,
    activeEntitlementsCount: typeof activeCount === "number" ? activeCount : 0,
    entitlements: Array.isArray(entitlements) ? entitlements : [],
  };
}

function normalizeOrganizerEntitlements(
  raw: unknown
): OrganizerEntitlementsSummaryResponse | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const remaining = r.totalRemainingRights ?? r.TotalRemainingRights;
  if (typeof remaining !== "number") return null;

  const granted = r.totalGrantedRights ?? r.TotalGrantedRights;
  const used = r.totalUsedRights ?? r.TotalUsedRights;
  const remainingByScale = (r.remainingByScale ?? r.RemainingByScale) as
    | Record<string, number>
    | undefined;
  const grantedByScale = (r.grantedByScale ?? r.GrantedByScale) as
    | Record<string, number>
    | undefined;
  const usedByScale = (r.usedByScale ?? r.UsedByScale) as
    | Record<string, number>
    | undefined;
  const entitlements = (r.entitlements ?? r.Entitlements) as
    | OrganizerEntitlementsSummaryResponse["entitlements"]
    | undefined;

  return {
    totalRemainingRights: remaining,
    totalGrantedRights: typeof granted === "number" ? granted : undefined,
    totalUsedRights: typeof used === "number" ? used : undefined,
    remainingByScale: remainingByScale && typeof remainingByScale === "object" ? remainingByScale : {},
    grantedByScale: grantedByScale && typeof grantedByScale === "object" ? grantedByScale : undefined,
    usedByScale: usedByScale && typeof usedByScale === "object" ? usedByScale : undefined,
    entitlements: Array.isArray(entitlements) ? entitlements : [],
  };
}

export const CreditProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const { user, isAuthenticated } = useAuth();
  const [balance, setBalanceState] = useState<number | null>(null);
  const [walletId, setWalletId] = useState<number | null>(null);
  const [debatePasses, setDebatePasses] = useState<DebatePassesSummaryResponse | null>(null);
  const [organizerEntitlements, setOrganizerEntitlements] =
    useState<OrganizerEntitlementsSummaryResponse | null>(null);

  const [walletLoading, setWalletLoading] = useState<boolean>(false);
  const [walletError, setWalletError] = useState<string | null>(null);
  const [passesLoading, setPassesLoading] = useState<boolean>(false);
  const [passesError, setPassesError] = useState<string | null>(null);
  const [organizerLoading, setOrganizerLoading] = useState<boolean>(false);
  const [organizerError, setOrganizerError] = useState<string | null>(null);

  const [latestTransaction, setLatestTransaction] = useState<CreditTransactionCreatedEvent | null>(
    null
  );
  const balanceInFlightRef = useRef<Promise<number | null> | null>(null);
  const entitlementsInFlightRef = useRef<Promise<void> | null>(null);

  const refreshBalance = useCallback(async (): Promise<number | null> => {
    if (!isAuthenticated) {
      setBalanceState(null);
      setWalletId(null);
      setWalletError(null);
      setWalletLoading(false);
      return null;
    }

    if (balanceInFlightRef.current) {
      return balanceInFlightRef.current;
    }

    const req = (async () => {
      setWalletLoading(true);
      setWalletError(null);
      try {
        const res = await paymentApi.getMyWallet();
        if (res && res.success && res.data && typeof res.data.balance === "number") {
          setBalanceState(res.data.balance);
          setWalletId(res.data.walletId);
          return res.data.balance;
        }
        setWalletError(res?.message || "Không tải được số dư điểm thưởng.");
        return null;
      } catch {
        setWalletError("Không tải được số dư điểm thưởng.");
        return null;
      } finally {
        setWalletLoading(false);
        balanceInFlightRef.current = null;
      }
    })();

    balanceInFlightRef.current = req;
    return req;
  }, [isAuthenticated]);

  const refreshEntitlements = useCallback(async (): Promise<void> => {
    if (!isAuthenticated) {
      setDebatePasses(null);
      setOrganizerEntitlements(null);
      setPassesError(null);
      setOrganizerError(null);
      setPassesLoading(false);
      setOrganizerLoading(false);
      return;
    }

    if (entitlementsInFlightRef.current) {
      return entitlementsInFlightRef.current;
    }

    const req = (async () => {
      setPassesLoading(true);
      setOrganizerLoading(true);
      setPassesError(null);
      setOrganizerError(null);

      try {
        const [passesResult, orgResult] = await Promise.allSettled([
          paymentApi.getMyDebatePasses(),
          paymentApi.getMyOrganizerEntitlements(),
        ]);

        if (passesResult.status === "fulfilled" && passesResult.value?.success) {
          const normalized = normalizeDebatePasses(passesResult.value.data);
          if (normalized) {
            setDebatePasses(normalized);
          } else {
            setPassesError("Thiếu dữ liệu lượt AI Debate từ máy chủ.");
          }
        } else {
          setPassesError("Không tải được lượt AI Debate.");
        }

        if (orgResult.status === "fulfilled" && orgResult.value?.success) {
          const normalized = normalizeOrganizerEntitlements(orgResult.value.data);
          if (normalized) {
            setOrganizerEntitlements(normalized);
          } else {
            setOrganizerError("Thiếu dữ liệu quyền tổ chức từ máy chủ.");
          }
        } else {
          setOrganizerError("Không tải được quyền tổ chức.");
        }
      } finally {
        setPassesLoading(false);
        setOrganizerLoading(false);
        entitlementsInFlightRef.current = null;
      }
    })();

    entitlementsInFlightRef.current = req;
    return req;
  }, [isAuthenticated]);

  const setBalance = useCallback((newBalance: number) => {
    setBalanceState(newBalance);
  }, []);

  useEffect(() => {
    if (isAuthenticated) {
      void refreshBalance();
      void refreshEntitlements();
    } else {
      setBalanceState(null);
      setWalletId(null);
      setDebatePasses(null);
      setOrganizerEntitlements(null);
      setWalletError(null);
      setPassesError(null);
      setOrganizerError(null);
      setLatestTransaction(null);
    }
  }, [isAuthenticated, refreshBalance, refreshEntitlements]);

  useEffect(() => {
    if (!isAuthenticated || !user) {
      creditHub.disconnect();
      return;
    }

    creditHub.connect();

    const unsubBalance = creditHub.onBalanceUpdated((event: CreditBalanceUpdatedEvent) => {
      if (typeof event.balance === "number") {
        setBalanceState(event.balance);
      }
    });

    const unsubTx = creditHub.onTransactionCreated((tx: CreditTransactionCreatedEvent) => {
      setLatestTransaction(tx);
      if (typeof tx.balanceAfter === "number") {
        setBalanceState(tx.balanceAfter);
      }
    });

    let entitlementSyncTimer: number | null = null;
    const scheduleEntitlementRefresh = () => {
      if (entitlementSyncTimer !== null) {
        window.clearTimeout(entitlementSyncTimer);
      }
      entitlementSyncTimer = window.setTimeout(() => {
        entitlementSyncTimer = null;
        void refreshEntitlements();
      }, 150);
    };

    const unsubEntitlement = creditHub.onEntitlementUpdated((ev: EntitlementUpdatedEvent) => {
      // Optimistically apply pass count if provided by SignalR, then sync authoritative state from BE
      if (typeof ev?.totalRemainingPasses === "number") {
        setDebatePasses((prev) =>
          prev
            ? {
                ...prev,
                totalRemainingPasses: ev.totalRemainingPasses!,
                canStartAiDebate: ev.totalRemainingPasses! > 0,
              }
            : prev
        );
      }
      scheduleEntitlementRefresh();
    });

    const unsubReconnect = creditHub.onReconnect(() => {
      void refreshBalance();
      void refreshEntitlements();
    });

    const handleLegacyWalletUpdate = () => {
      void refreshBalance();
      scheduleEntitlementRefresh();
    };
    const handleEntitlementEvent = (e: Event) => {
      const detail = (e as CustomEvent<EntitlementUpdatedEvent | undefined>)?.detail;
      if (typeof detail?.totalRemainingPasses === "number") {
        setDebatePasses((prev) =>
          prev
            ? {
                ...prev,
                totalRemainingPasses: detail.totalRemainingPasses!,
                canStartAiDebate: detail.totalRemainingPasses! > 0,
              }
            : prev
        );
      }
      scheduleEntitlementRefresh();
    };
    window.addEventListener("wallet_updated", handleLegacyWalletUpdate);
    window.addEventListener("entitlements_updated", handleEntitlementEvent);

    return () => {
      if (entitlementSyncTimer !== null) {
        window.clearTimeout(entitlementSyncTimer);
      }
      unsubBalance();
      unsubTx();
      unsubEntitlement();
      unsubReconnect();
      window.removeEventListener("wallet_updated", handleLegacyWalletUpdate);
      window.removeEventListener("entitlements_updated", handleEntitlementEvent);
    };
  }, [isAuthenticated, user, refreshBalance, refreshEntitlements]);

  return (
    <CreditContext.Provider
      value={{
        balance,
        walletId,
        debatePasses,
        organizerEntitlements,
        loading: walletLoading || passesLoading || organizerLoading,
        walletLoading,
        walletError,
        passesLoading,
        passesError,
        organizerLoading,
        organizerError,
        latestTransaction,
        refreshBalance,
        refreshEntitlements,
        setBalance,
      }}
    >
      {children}
    </CreditContext.Provider>
  );
};
