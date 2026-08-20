import React, {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { UserRole } from '../../types';
import type { DailyTabId } from '../dailyTabNav';
import type { DailyMatchConfirmResult } from '../../services/daily/dailyMatchConfirm';

export type DailyPageContextValue = {
  dailyTab: DailyTabId;
  setGuinTab: (tab: DailyTabId) => void;
  detailOpen: boolean;
  setDetailOpen: (open: boolean) => void;
  matchDetailOpen: boolean;
  setMatchDetailOpen: (open: boolean) => void;
  matchDetailPageTitle: string;
  setMatchDetailPageTitle: (title: string) => void;
  registerMatchDetailCloser: (fn: (() => void) | null) => void;
  closeMatchDetail: () => void;
  matchTabRefresh: number;
  pendingMatchConfirm: DailyMatchConfirmResult | null;
  consumePendingMatchConfirm: () => void;
  onDailyMatchConfirmed: (result?: DailyMatchConfirmResult) => void;
  viewer: {
    userName?: string;
    authUserId?: string;
    userRole?: UserRole | null;
  };
};

const DailyPageContext = createContext<DailyPageContextValue | null>(null);

export function useDailyPageContext(): DailyPageContextValue {
  const ctx = useContext(DailyPageContext);
  if (!ctx) {
    throw new Error('useDailyPageContext must be used within DailyPageProvider');
  }
  return ctx;
}

export type DailyPageProviderProps = {
  children: ReactNode;
  userName?: string;
  authUserId?: string;
  userRole?: UserRole | null;
  initialTab?: DailyTabId;
};

export function DailyPageProvider({
  children,
  userName,
  authUserId,
  userRole,
  initialTab = 'list',
}: DailyPageProviderProps) {
  const [dailyTab, setGuinTab] = useState<DailyTabId>(initialTab);
  const [detailOpen, setDetailOpen] = useState(false);
  const [matchDetailOpen, setMatchDetailOpen] = useState(false);
  const [matchDetailPageTitle, setMatchDetailPageTitle] = useState('');
  const matchDetailCloserRef = useRef<(() => void) | null>(null);
  const registerMatchDetailCloser = useCallback((fn: (() => void) | null) => {
    matchDetailCloserRef.current = fn;
  }, []);
  const closeMatchDetail = useCallback(() => {
    matchDetailCloserRef.current?.();
    setMatchDetailPageTitle('');
  }, []);
  const [matchTabRefresh, setMatchTabRefresh] = useState(0);
  const [pendingMatchConfirm, setPendingMatchConfirm] =
    useState<DailyMatchConfirmResult | null>(null);
  const consumePendingMatchConfirm = useCallback(() => {
    setPendingMatchConfirm(null);
  }, []);
  const onDailyMatchConfirmed = useCallback((result?: DailyMatchConfirmResult) => {
    if (result) setPendingMatchConfirm(result);
    setMatchTabRefresh((k) => k + 1);
  }, []);
  const viewer = useMemo(
    () => ({ userName, authUserId, userRole }),
    [userName, authUserId, userRole],
  );
  const value = useMemo(
    () => ({
      dailyTab,
      setGuinTab,
      detailOpen,
      setDetailOpen,
      matchDetailOpen,
      setMatchDetailOpen,
      matchDetailPageTitle,
      setMatchDetailPageTitle,
      registerMatchDetailCloser,
      closeMatchDetail,
      matchTabRefresh,
      pendingMatchConfirm,
      consumePendingMatchConfirm,
      onDailyMatchConfirmed,
      viewer,
    }),
    [
      dailyTab,
      detailOpen,
      matchDetailOpen,
      matchDetailPageTitle,
      registerMatchDetailCloser,
      closeMatchDetail,
      matchTabRefresh,
      pendingMatchConfirm,
      consumePendingMatchConfirm,
      onDailyMatchConfirmed,
      viewer,
    ],
  );
  return <DailyPageContext.Provider value={value}>{children}</DailyPageContext.Provider>;
}
