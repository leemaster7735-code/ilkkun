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
import type { GujikTabId } from '../gujikTabNav';
import type { GujikMatchConfirmResult } from '../../services/gujik/gujikMatchConfirm';

export type GujikPageContextValue = {
  gujikTab: GujikTabId;
  setGuinTab: (tab: GujikTabId) => void;
  detailOpen: boolean;
  setDetailOpen: (open: boolean) => void;
  matchDetailOpen: boolean;
  setMatchDetailOpen: (open: boolean) => void;
  matchDetailPageTitle: string;
  setMatchDetailPageTitle: (title: string) => void;
  registerMatchDetailCloser: (fn: (() => void) | null) => void;
  closeMatchDetail: () => void;
  matchTabRefresh: number;
  pendingMatchConfirm: GujikMatchConfirmResult | null;
  consumePendingMatchConfirm: () => void;
  onGujikMatchConfirmed: (result?: GujikMatchConfirmResult) => void;
  viewer: {
    userName?: string;
    authUserId?: string;
    userRole?: UserRole | null;
  };
};

const GujikPageContext = createContext<GujikPageContextValue | null>(null);

export function useGujikPageContext(): GujikPageContextValue {
  const ctx = useContext(GujikPageContext);
  if (!ctx) {
    throw new Error('useGujikPageContext must be used within GujikPageProvider');
  }
  return ctx;
}

export type GujikPageProviderProps = {
  children: ReactNode;
  userName?: string;
  authUserId?: string;
  userRole?: UserRole | null;
  initialTab?: GujikTabId;
};

export function GujikPageProvider({
  children,
  userName,
  authUserId,
  userRole,
  initialTab = 'list',
}: GujikPageProviderProps) {
  const [gujikTab, setGuinTab] = useState<GujikTabId>(initialTab);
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
    useState<GujikMatchConfirmResult | null>(null);
  const consumePendingMatchConfirm = useCallback(() => {
    setPendingMatchConfirm(null);
  }, []);
  const onGujikMatchConfirmed = useCallback((result?: GujikMatchConfirmResult) => {
    if (result) setPendingMatchConfirm(result);
    setMatchTabRefresh((k) => k + 1);
  }, []);
  const viewer = useMemo(
    () => ({ userName, authUserId, userRole }),
    [userName, authUserId, userRole],
  );
  const value = useMemo(
    () => ({
      gujikTab,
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
      onGujikMatchConfirmed,
      viewer,
    }),
    [
      gujikTab,
      detailOpen,
      matchDetailOpen,
      matchDetailPageTitle,
      registerMatchDetailCloser,
      closeMatchDetail,
      matchTabRefresh,
      pendingMatchConfirm,
      consumePendingMatchConfirm,
      onGujikMatchConfirmed,
      viewer,
    ],
  );
  return <GujikPageContext.Provider value={value}>{children}</GujikPageContext.Provider>;
}
