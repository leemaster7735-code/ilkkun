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
import type { AlbaTabId } from '../albaTabNav';
import type { AlbaMatchConfirmResult } from '../../services/alba/albaMatchConfirm';

export type AlbaPageContextValue = {
  albaTab: AlbaTabId;
  setGuinTab: (tab: AlbaTabId) => void;
  detailOpen: boolean;
  setDetailOpen: (open: boolean) => void;
  matchDetailOpen: boolean;
  setMatchDetailOpen: (open: boolean) => void;
  matchDetailPageTitle: string;
  setMatchDetailPageTitle: (title: string) => void;
  registerMatchDetailCloser: (fn: (() => void) | null) => void;
  closeMatchDetail: () => void;
  matchTabRefresh: number;
  pendingMatchConfirm: AlbaMatchConfirmResult | null;
  consumePendingMatchConfirm: () => void;
  onAlbaMatchConfirmed: (result?: AlbaMatchConfirmResult) => void;
  viewer: {
    userName?: string;
    authUserId?: string;
    userRole?: UserRole | null;
  };
};

const AlbaPageContext = createContext<AlbaPageContextValue | null>(null);

export function useAlbaPageContext(): AlbaPageContextValue {
  const ctx = useContext(AlbaPageContext);
  if (!ctx) {
    throw new Error('useAlbaPageContext must be used within AlbaPageProvider');
  }
  return ctx;
}

export type AlbaPageProviderProps = {
  children: ReactNode;
  userName?: string;
  authUserId?: string;
  userRole?: UserRole | null;
  initialTab?: AlbaTabId;
};

export function AlbaPageProvider({
  children,
  userName,
  authUserId,
  userRole,
  initialTab = 'list',
}: AlbaPageProviderProps) {
  const [albaTab, setGuinTab] = useState<AlbaTabId>(initialTab);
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
    useState<AlbaMatchConfirmResult | null>(null);
  const consumePendingMatchConfirm = useCallback(() => {
    setPendingMatchConfirm(null);
  }, []);
  const onAlbaMatchConfirmed = useCallback((result?: AlbaMatchConfirmResult) => {
    if (result) setPendingMatchConfirm(result);
    setMatchTabRefresh((k) => k + 1);
  }, []);
  const viewer = useMemo(
    () => ({ userName, authUserId, userRole }),
    [userName, authUserId, userRole],
  );
  const value = useMemo(
    () => ({
      albaTab,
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
      onAlbaMatchConfirmed,
      viewer,
    }),
    [
      albaTab,
      detailOpen,
      matchDetailOpen,
      matchDetailPageTitle,
      registerMatchDetailCloser,
      closeMatchDetail,
      matchTabRefresh,
      pendingMatchConfirm,
      consumePendingMatchConfirm,
      onAlbaMatchConfirmed,
      viewer,
    ],
  );
  return <AlbaPageContext.Provider value={value}>{children}</AlbaPageContext.Provider>;
}
