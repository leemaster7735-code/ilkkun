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
import type { GuinTabId } from '../guinTabNav';
import type { GuinMatchConfirmResult } from '../../services/guin/guinMatchConfirm';

export type GuinPageContextValue = {
  guinTab: GuinTabId;
  setGuinTab: (tab: GuinTabId) => void;
  detailOpen: boolean;
  setDetailOpen: (open: boolean) => void;
  matchDetailOpen: boolean;
  setMatchDetailOpen: (open: boolean) => void;
  matchDetailPageTitle: string;
  setMatchDetailPageTitle: (title: string) => void;
  registerMatchDetailCloser: (fn: (() => void) | null) => void;
  closeMatchDetail: () => void;
  matchTabRefresh: number;
  pendingMatchConfirm: GuinMatchConfirmResult | null;
  consumePendingMatchConfirm: () => void;
  onRecruitMatchConfirmed: (result?: GuinMatchConfirmResult) => void;
  viewer: {
    userName?: string;
    authUserId?: string;
    userRole?: UserRole | null;
  };
};

const GuinPageContext = createContext<GuinPageContextValue | null>(null);

export function useGuinPageContext(): GuinPageContextValue {
  const ctx = useContext(GuinPageContext);
  if (!ctx) {
    throw new Error('useGuinPageContext must be used within GuinPageProvider');
  }
  return ctx;
}

export type GuinPageProviderProps = {
  children: ReactNode;
  userName?: string;
  authUserId?: string;
  userRole?: UserRole | null;
  initialTab?: GuinTabId;
};

export function GuinPageProvider({
  children,
  userName,
  authUserId,
  userRole,
  initialTab = 'list',
}: GuinPageProviderProps) {
  const [guinTab, setGuinTab] = useState<GuinTabId>(initialTab);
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
    useState<GuinMatchConfirmResult | null>(null);
  const consumePendingMatchConfirm = useCallback(() => {
    setPendingMatchConfirm(null);
  }, []);
  const onRecruitMatchConfirmed = useCallback((result?: GuinMatchConfirmResult) => {
    if (result) setPendingMatchConfirm(result);
    setMatchTabRefresh((k) => k + 1);
  }, []);
  const viewer = useMemo(
    () => ({ userName, authUserId, userRole }),
    [userName, authUserId, userRole],
  );
  const value = useMemo(
    () => ({
      guinTab,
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
      onRecruitMatchConfirmed,
      viewer,
    }),
    [
      guinTab,
      detailOpen,
      matchDetailOpen,
      matchDetailPageTitle,
      registerMatchDetailCloser,
      closeMatchDetail,
      matchTabRefresh,
      pendingMatchConfirm,
      consumePendingMatchConfirm,
      onRecruitMatchConfirmed,
      viewer,
    ],
  );
  return <GuinPageContext.Provider value={value}>{children}</GuinPageContext.Provider>;
}
