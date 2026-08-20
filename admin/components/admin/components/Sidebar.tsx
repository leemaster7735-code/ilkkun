
import React, { useEffect, useMemo, useState } from 'react';
import {
    LayoutDashboard,
    Activity,
    Users,
    ChevronDown,
    ChevronRight,
    Server,
    Terminal,
    LogOut,
    Rocket,
    Settings,
    FileText,
    Megaphone,
    Menu,
    MapPin,
    Bell,
    Wrench,
    ShieldCheck,
    CheckCircle,
    Building2,
    MessagesSquare,
    MessageSquare,
    LayoutGrid,
    Archive,
    HandHelping,
    DollarSign,
    UserMinus,
    Wallet,
    History,
    Star,
} from 'lucide-react';
import { AdminGrade } from '../../../types';
import BrandLogo from '../../common/BrandLogo';
import { AdminSidebarRocketLogo } from '../../common/AdminLoginRocketHero';
import { getAdminSidebarModel, subscribeAdminSidebar, hasMinGrade } from '../../../services/config/menuConfigService';
import { ensureMenuDefaults, isLegacyLeaseSidebarItem } from '../../../services/config/menuDefaults';
import type { AdminSidebarGroupData, AdminSidebarItemData, AdminSidebarSubItemData } from '../../../services/config/configTypes';
import SidebarMemberStats from './SidebarMemberStats';
import AdminApiLinkIndicator from './AdminApiLinkIndicator';

interface SidebarProps {
    activeTab: string;
    setActiveTab: (tab: string) => void;
    isUserMenuOpen: boolean;
    setIsUserMenuOpen: (open: boolean) => void;
    isAdminMenuOpen: boolean; 
    setIsAdminMenuOpen: (open: boolean) => void; 
    onLogout: () => void;
    showTerminal: boolean;
    setShowTerminal: (show: boolean) => void;
    adminGrade: AdminGrade;
    memberStats?: { totalUsers: number; newUsersToday: number; unmatched: number; withdrawn: number } | null;
}

const Sidebar: React.FC<SidebarProps> = ({ 
    activeTab, setActiveTab, isUserMenuOpen, setIsUserMenuOpen, isAdminMenuOpen, setIsAdminMenuOpen, onLogout, showTerminal, setShowTerminal, adminGrade,
    memberStats,
}) => {
    const [model, setModel] = useState(() => getAdminSidebarModel());
    const [extraGroupOpen, setExtraGroupOpen] = useState<Record<string, boolean>>({});
    const [overviewSubOpen, setOverviewSubOpen] = useState<Record<string, boolean>>({});

    useEffect(() => {
        ensureMenuDefaults('admin', { silent: true });
        setModel(getAdminSidebarModel());
        const unsub = subscribeAdminSidebar(() => setModel(getAdminSidebarModel()));
        return () => unsub();
    }, []);

    const iconMap = useMemo(() => {
        return {
            LayoutDashboard,
            Activity,
            Users,
            Settings,
            Server,
            Terminal,
            FileText,
            Megaphone,
            Menu,
            MapPin,
            Bell,
            Wrench,
            ShieldCheck,
            Rocket,
            CheckCircle,
            Building2,
            MessagesSquare,
            MessageSquare,
    LayoutGrid,
    Archive,
    HandHelping,
            DollarSign,
            UserMinus,
            Wallet,
            History,
            Star,
        } as const;
    }, []);

    const isGroupOpen = (groupId: string) => {
        if (groupId === 'members' || groupId === 'member_group') return isUserMenuOpen;
        if (groupId === 'admin' || groupId === 'admin_group') return isAdminMenuOpen;
        return !!extraGroupOpen[groupId];
    };

    const closeAllExpandedMenus = () => {
        setOverviewSubOpen({});
        setIsUserMenuOpen(false);
        setIsAdminMenuOpen(false);
        setExtraGroupOpen({});
    };

    const openOverviewSubExclusive = (itemId: string) => {
        closeAllExpandedMenus();
        setOverviewSubOpen({ [itemId]: true });
    };

    const toggleOverviewSubExclusive = (itemId: string) => {
        if (overviewSubOpen[itemId]) {
            setOverviewSubOpen({});
            return;
        }
        openOverviewSubExclusive(itemId);
    };

    const openManagementGroupExclusive = (groupId: string) => {
        setOverviewSubOpen({});
        setExtraGroupOpen({});
        if (groupId === 'members' || groupId === 'member_group') {
            setIsUserMenuOpen(true);
            setIsAdminMenuOpen(false);
            return;
        }
        if (groupId === 'admin' || groupId === 'admin_group') {
            setIsAdminMenuOpen(true);
            setIsUserMenuOpen(false);
            return;
        }
        setIsUserMenuOpen(false);
        setIsAdminMenuOpen(false);
        setExtraGroupOpen({ [groupId]: true });
    };

    const toggleManagementGroupExclusive = (groupId: string) => {
        if (isGroupOpen(groupId)) {
            if (groupId === 'members' || groupId === 'member_group') setIsUserMenuOpen(false);
            else if (groupId === 'admin' || groupId === 'admin_group') setIsAdminMenuOpen(false);
            else setExtraGroupOpen((prev) => ({ ...prev, [groupId]: false }));
            return;
        }
        openManagementGroupExclusive(groupId);
    };

    type SidebarExpandParent = { kind: 'overview'; id: string } | { kind: 'mgmt'; id: string };

    const selectTab = (tabKey: string, keepParent?: SidebarExpandParent) => {
        if (keepParent?.kind === 'overview') openOverviewSubExclusive(keepParent.id);
        else if (keepParent?.kind === 'mgmt') openManagementGroupExclusive(keepParent.id);
        else closeAllExpandedMenus();
        setActiveTab(tabKey);
    };

    const isOverviewSubOpen = (itemId: string) => !!overviewSubOpen[itemId];

    const canSeeItem = (item: AdminSidebarItemData) => hasMinGrade(adminGrade, item.minGrade);

    /** 대제목 강조 — 펼침 여부와 무관하게 하위 탭이 선택됐을 때 (황금 테두리는 leaf 메뉴만) */
    const isGroupHighlighted = (group: AdminSidebarGroupData) => group.itemIds.includes(activeTab);

    const overviewSection = model.sections.find(s => s.id === 'overview' && s.type === 'items') as { title: string; items: AdminSidebarItemData[] } | undefined;
    const managementSection = model.sections.find(s => s.id === 'management' && s.type === 'groups') as { title: string; groups: (AdminSidebarGroupData & { items: AdminSidebarItemData[] })[] } | undefined;

    const groupCardShell =
        'rounded-xl border border-white/[0.12] bg-gradient-to-b from-white/[0.1] to-white/[0.04] p-1 shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_8px_28px_rgba(0,0,0,0.2)] ring-1 ring-white/[0.06] backdrop-blur-md';

    const itemBaseInactive =
        'text-slate-100/92 border border-white/[0.14] bg-white/[0.07] shadow-[inset_0_1px_0_rgba(255,255,255,0.07)] backdrop-blur-sm hover:bg-white/[0.12] hover:border-cyan-400/30 hover:text-white';
    /** 실제 페이지( leaf )만 — 황금 테두리 반짝임 */
    const leafActive =
        'text-white border-2 border-amber-400/55 bg-white/[0.07] shadow-[inset_0_1px_0_rgba(255,255,255,0.07)] admin-sidebar-menu-active';

    const groupHeaderCls = itemBaseInactive;

    const navIconShell =
        'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-cyan-400/22 bg-gradient-to-br from-cyan-500/18 to-violet-600/22 text-cyan-50 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]';

    const subItemInactive =
        'border border-white/[0.1] bg-white/[0.05] text-slate-100/90 hover:bg-white/[0.1] hover:border-cyan-400/22';
    const subItemActive = leafActive;

    const renderSubMenuButton = (sub: AdminSidebarSubItemData, keepParent: SidebarExpandParent) => {
        const subActive = activeTab === sub.tabKey;
        return (
            <li key={sub.id}>
                <button
                    type="button"
                    onClick={() => selectTab(sub.tabKey, keepParent)}
                    className={`flex w-full items-center justify-between gap-1.5 rounded-lg border py-2 pl-9 pr-2 text-left text-[13px] font-bold tracking-[-0.01em] transition-all duration-200 ${
                        subActive ? subItemActive : subItemInactive
                    }`}
                >
                    <span className="flex min-w-0 flex-1 items-center gap-2">
                        <span className="truncate">{sub.label}</span>
                        <AdminApiLinkIndicator tabKey={sub.tabKey} />
                    </span>
                    {subActive && (
                        <ChevronRight size={13} className="shrink-0 text-amber-200/90" aria-hidden />
                    )}
                </button>
            </li>
        );
    };

    const renderLeafMenuButton = (
        item: AdminSidebarItemData,
        Icon: React.ComponentType<{ size?: number; strokeWidth?: number; className?: string }>,
    ) => {
        const isActive = activeTab === item.tabKey;
        return (
            <button
                type="button"
                onClick={() => selectTab(item.tabKey)}
                className={`flex w-full items-center justify-between gap-1.5 rounded-lg border px-2.5 py-2 text-[14px] font-black tracking-[-0.02em] transition-all duration-200 ease-out ${
                    isActive ? leafActive : itemBaseInactive
                } ${!isActive ? 'active:scale-[0.99]' : ''}`}
            >
                <span className="flex min-w-0 flex-1 items-center gap-2">
                    <span className={`shrink-0 ${navIconShell}`}>
                        <Icon size={17} strokeWidth={2.25} />
                    </span>
                    <span className="flex min-w-0 flex-1 items-center gap-2">
                        <span className="truncate">{item.label}</span>
                        <AdminApiLinkIndicator tabKey={item.tabKey} />
                    </span>
                </span>
                {isActive && <ChevronRight size={13} className="shrink-0 text-amber-200/90" aria-hidden />}
            </button>
        );
    };

    const renderExpandableGroupHeader = (
        label: string,
        Icon: React.ComponentType<{ size?: number; strokeWidth?: number; className?: string }>,
        open: boolean,
        onToggle: () => void,
        childActive: boolean,
    ) => (
        <button
            type="button"
            onClick={onToggle}
            className={`relative flex w-full items-center justify-between rounded-lg border px-2.5 py-2 text-[14px] font-black tracking-[-0.02em] transition-all duration-300 ease-[cubic-bezier(0.33,1,0.68,1)] ${groupHeaderCls} ${
                childActive ? 'text-white' : ''
            }`}
            aria-expanded={open}
        >
            <div className="flex min-w-0 flex-1 items-center gap-2">
                <span className={`shrink-0 ${navIconShell}`}>
                    <Icon size={17} strokeWidth={2.25} />
                </span>
                <span className="truncate">{label}</span>
            </div>
            <ChevronDown
                size={15}
                strokeWidth={2.6}
                className={`shrink-0 transition-transform duration-500 ease-[cubic-bezier(0.34,1.56,0.64,1)] ${open ? 'rotate-180 text-cyan-200' : 'text-slate-400'}`}
            />
        </button>
    );

    return (
        <aside
            className="relative flex w-[15.5rem] shrink-0 flex-col border-r border-white/[0.12] shadow-[inset_1px_0_0_rgba(255,255,255,0.06),-12px_0_40px_rgba(0,0,0,0.4)] backdrop-blur-3xl"
            style={{
                background:
                    'linear-gradient(165deg, rgba(22,28,45,0.97) 0%, rgba(18,22,38,0.98) 38%, rgba(12,14,28,0.99) 100%), linear-gradient(118deg, rgba(56,189,248,0.11) 0%, transparent 42%, rgba(167,139,250,0.12) 58%, transparent 85%)',
            }}
        >
            <div
                aria-hidden
                className="pointer-events-none absolute inset-0 opacity-[0.42]"
                style={{
                    backgroundImage: `radial-gradient(ellipse 100% 70% at 10% -15%, rgba(94,234,212,0.18), transparent 52%),
            radial-gradient(ellipse 80% 55% at 100% 105%, rgba(167,139,250,0.22), transparent 48%),
            linear-gradient(180deg, rgba(255,255,255,0.03) 0%, transparent 28%)`,
                }}
            />
            <div className="relative z-[1] flex min-h-[3.25rem] items-center border-b border-white/[0.1] bg-gradient-to-r from-white/[0.06] via-transparent to-violet-500/[0.04] px-3 py-2 shadow-[inset_0_-1px_0_rgba(255,255,255,0.06)]">
                <div className="ilkkun-rocket-logo__sidebar-row">
                    <AdminSidebarRocketLogo />
                    <div className="flex min-w-0 flex-1 flex-col justify-center gap-0.5 leading-none">
                        <BrandLogo variant="sidebar" className="!mb-0 !justify-start" />
                        <p className="text-[10px] font-bold uppercase leading-tight tracking-[0.28em] text-cyan-200/55">
                            command deck
                        </p>
                    </div>
                </div>
            </div>

            <nav className="relative z-[1] flex-1 space-y-5 overflow-y-auto px-2 py-4 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
                {/* Overview (config-driven) */}
                <div>
                    <h3 className="mb-2.5 flex items-center gap-2 px-1.5 text-[11px] font-black uppercase tracking-[0.22em] text-cyan-100 sm:text-[12px]">
                        <span aria-hidden className="h-px flex-1 bg-gradient-to-r from-cyan-200/55 via-fuchsia-300/25 to-transparent" />
                        <span className="drop-shadow-[0_0_12px_rgba(34,211,238,0.55)]">
                            {overviewSection?.title || 'Overview'}
                        </span>
                        <span aria-hidden className="h-px flex-1 bg-gradient-to-l from-cyan-200/55 via-fuchsia-300/25 to-transparent" />
                    </h3>
                    <ul className="space-y-1.5">
                        {(overviewSection?.items || [])
                          .filter((item) => canSeeItem(item) && !isLegacyLeaseSidebarItem(item))
                          .map((item) => {
                            const Icon = (iconMap as any)[item.iconName] || LayoutDashboard;
                            const visibleSubItems = (item.subItems || []).filter((sub) =>
                                hasMinGrade(adminGrade, sub.minGrade),
                            );
                            const hasSubItems = visibleSubItems.length > 0;

                            if (hasSubItems) {
                                const subActiveItem = visibleSubItems.find((sub) => sub.tabKey === activeTab);
                                const open = isOverviewSubOpen(item.id);
                                return (
                                    <li key={item.id} className={groupCardShell}>
                                        {renderExpandableGroupHeader(
                                            item.label,
                                            Icon,
                                            open,
                                            () => toggleOverviewSubExclusive(item.id),
                                            Boolean(subActiveItem),
                                        )}
                                        <div
                                            className={`grid transition-[grid-template-rows] duration-300 ease-[cubic-bezier(0.33,1,0.68,1)] motion-reduce:transition-none ${open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}
                                        >
                                            <div className="min-h-0 overflow-hidden">
                                                <ul
                                                    className={`space-y-1 px-1 pb-1.5 pt-1 transition-opacity duration-200 ease-out ${open ? 'opacity-100' : 'opacity-0'}`}
                                                >
                                                    {visibleSubItems.map((sub) =>
                                                        renderSubMenuButton(sub, { kind: 'overview', id: item.id }),
                                                    )}
                                                </ul>
                                            </div>
                                        </div>
                                    </li>
                                );
                            }

                            return (
                                <li key={item.id} className={groupCardShell}>
                                    {renderLeafMenuButton(item, Icon)}
                                </li>
                            );
                        })}
                    </ul>
                </div>

                {/* Management (config-driven) */}
                <div>
                    <h3 className="mb-2.5 flex items-center gap-2 px-1.5 text-[11px] font-black uppercase tracking-[0.22em] text-sky-100 sm:text-[12px]">
                        <span aria-hidden className="h-px flex-1 bg-gradient-to-r from-sky-200/55 via-violet-300/25 to-transparent" />
                        <span className="drop-shadow-[0_0_12px_rgba(56,189,248,0.5)]">
                            {managementSection?.title || 'Management'}
                        </span>
                        <span aria-hidden className="h-px flex-1 bg-gradient-to-l from-sky-200/55 via-violet-300/25 to-transparent" />
                    </h3>
                    <ul className="space-y-1.5">
                        {(managementSection?.groups || []).map((group) => {
                            const GroupIcon = (iconMap as any)[group.iconName] || Users;
                            const open = isGroupOpen(group.id);
                            const groupHighlighted = isGroupHighlighted(group);
                            const visibleItems = group.items.filter(canSeeItem);

                            if (visibleItems.length === 0) return null;

                            return (
                                <li key={group.id} className={groupCardShell}>
                                    {renderExpandableGroupHeader(
                                        group.label,
                                        GroupIcon,
                                        open,
                                        () => toggleManagementGroupExclusive(group.id),
                                        groupHighlighted,
                                    )}
                                    <div
                                        className={`grid transition-[grid-template-rows] duration-300 ease-[cubic-bezier(0.33,1,0.68,1)] motion-reduce:transition-none ${open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}
                                    >
                                        <div className="min-h-0 overflow-hidden">
                                            <ul
                                                className={`space-y-1 px-1 pb-1.5 pt-1 transition-opacity duration-200 ease-out ${open ? 'opacity-100' : 'opacity-0'}`}
                                            >
                                                {visibleItems.map((item) => {
                                                    const subActive = activeTab === item.tabKey;
                                                    return (
                                                        <li key={item.id}>
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    selectTab(item.tabKey, { kind: 'mgmt', id: group.id })
                                                                }
                                                                className={`flex w-full items-center justify-between gap-1.5 rounded-lg border py-2 pl-9 pr-2 text-left text-[13px] font-bold tracking-[-0.01em] transition-all duration-200 ${
                                                                    subActive ? subItemActive : subItemInactive
                                                                }`}
                                                            >
                                                                <span className="flex min-w-0 flex-1 items-center gap-2">
                                                                    <span className="truncate">{item.label}</span>
                                                                    <AdminApiLinkIndicator tabKey={item.tabKey} />
                                                                </span>
                                                                {subActive && (
                                                                    <ChevronRight
                                                                        size={13}
                                                                        className="shrink-0 text-amber-200/90"
                                                                        aria-hidden
                                                                    />
                                                                )}
                                                            </button>
                                                        </li>
                                                    );
                                                })}
                                            </ul>
                                        </div>
                                    </div>
                                </li>
                            );
                        })}
                    </ul>
                </div>

                {memberStats && (
                    <div className="mt-2 border-t border-white/[0.07] px-1 pt-3">
                        <h3 className="mb-2.5 px-1.5 text-[11px] font-black uppercase tracking-[0.2em] text-cyan-100/95 sm:text-[12px]">
                            회원 현황
                        </h3>
                        <SidebarMemberStats
                            totalUsers={memberStats.totalUsers}
                            newUsersToday={memberStats.newUsersToday}
                            unmatched={memberStats.unmatched}
                            withdrawn={memberStats.withdrawn}
                        />
                        {adminGrade === AdminGrade.A && (
                            <button
                                type="button"
                                onClick={() => setShowTerminal(!showTerminal)}
                                className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl border border-white/[0.1] bg-white/[0.04] py-2.5 text-[11px] font-bold text-slate-300 transition-all hover:border-cyan-400/25 hover:bg-cyan-500/10 hover:text-cyan-100"
                            >
                                <Terminal size={13} /> {showTerminal ? '콘솔 숨기기' : '콘솔 열기'}
                            </button>
                        )}
                    </div>
                )}
            </nav>

            <div className="relative z-[1] space-y-1.5 border-t border-white/[0.08] bg-black/20 p-2.5 backdrop-blur-sm">
                <button
                    type="button"
                    onClick={onLogout}
                    className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-red-500/25 bg-red-950/35 py-2 text-[12px] font-bold text-red-100/95 transition-all hover:border-red-400/40 hover:bg-red-900/45"
                >
                    <LogOut size={15} /> 로그아웃
                </button>
                <button
                    type="button"
                    onClick={() => {
                        window.location.hash = '#/login';
                    }}
                    className="w-full rounded-lg border border-white/[0.1] py-2 text-[11px] font-bold text-slate-300 transition-all hover:border-cyan-400/30 hover:bg-white/[0.06] hover:text-cyan-100"
                >
                    로그인 화면으로
                </button>
                <p className="px-1 text-center text-[10px] leading-snug text-slate-500">
                    직접 주소로 열 때:{' '}
                    <span className="font-['Gugi'] text-slate-400/90">…/#/login</span>
                </p>
            </div>
        </aside>
    );
};

export default Sidebar;
