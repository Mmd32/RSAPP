import React from 'react';
import {
  LayoutDashboard,
  PlusCircle,
  ClipboardCheck,
  CheckCheck,
  ShieldCheck,
  BarChart3,
  GitCompare,
  Archive,
  Building2,
  Target,
  Briefcase,
  Database,
  Sun,
  Moon,
  ChevronRight,
  ChevronLeft,
  UserCheck,
  Users,
  KeyRound,
  LogOut,
  Sparkles,
  Layers,
  X,
} from 'lucide-react';
import { RetailSolutionsLogo } from '../brand/RetailSolutionsLogo';
import { VisitSession, UserRole } from '../../types';
import { ROLE_LABEL, Role, Capabilities } from '../../auth/roles';
import { faDigits } from '../../utils/format';

export type ViewMode =
  | 'LANDING'
  | 'WIZARD'
  | 'AUDIT'
  | 'REVIEW'
  | 'SUPERVISOR'
  | 'REPORT'
  | 'BUSINESS'
  | 'CATALOG'
  | 'SCENARIOS'
  | 'ACTIONS'
  | 'REVISIT'
  | 'ARCHIVE'
  | 'USERS'
  | 'BRANDS'
  | 'SENT'
  | 'PASSWORD';

interface AppSidebarProps {
  viewMode: ViewMode;
  onSelectViewMode: (mode: ViewMode) => void;
  activeSession: VisitSession | null;
  actionsCount: number;
  themeMode: 'light' | 'dark';
  onToggleTheme: () => void;
  currentUserRole: UserRole;
  currentUserName: string;
  /** True when the report menu can only show the built-in sample. */
  /** What the signed-in person may use; menus follow it. */
  can: Capabilities;
  onLogout: () => void;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  isMobileOpen: boolean;
  onCloseMobile: () => void;
}

export const AppSidebar: React.FC<AppSidebarProps> = ({
  viewMode,
  onSelectViewMode,
  activeSession,
  actionsCount,
  themeMode,
  onToggleTheme,
  currentUserRole,
  currentUserName,
  can,
  onLogout,
  isCollapsed,
  onToggleCollapse,
  isMobileOpen,
  onCloseMobile,
}) => {
  const answeredCount = activeSession
    ? Object.values(activeSession.responses).filter(
        (r) => r.answerState !== 'UNANSWERED'
      ).length
    : 0;
  const totalCount = activeSession?.indicators.length || 0;

  const handleNavClick = (mode: ViewMode) => {
    onSelectViewMode(mode);
    if (isMobileOpen) onCloseMobile();
  };

  return (
    <>
      {/* Mobile Backdrop */}
      {isMobileOpen && (
        <div
          className="sidebar-mobile-backdrop"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      <aside
        className={`app-sidebar ${isCollapsed ? 'collapsed' : ''} ${
          isMobileOpen ? 'mobile-open' : ''
        }`}
        aria-label="ناوبری اصلی سیستم"
      >
        {/* Sidebar Header: Brand Mark & Collapse Button */}
        <div className="sidebar-header">
          {!isCollapsed ? (
            <div className="sidebar-brand-full">
              <RetailSolutionsLogo
                variant={themeMode === 'dark' ? 'dark' : 'light'}
                colorScheme={themeMode}
                size="md"
                showSubbrand={true}
              />
            </div>
          ) : (
            <div
              className="sidebar-brand-mini"
              title="Retail Solutions — ارزیابی تجربه مشتری"
            >
              <RetailSolutionsLogo
                variant="compact"
                colorScheme={themeMode}
                size="xs"
              />
            </div>
          )}

          {/* Desktop Collapse Toggle */}
          <button
            type="button"
            className="sidebar-toggle-btn desktop-only"
            onClick={onToggleCollapse}
            title={isCollapsed ? 'باز کردن سایدبار' : 'جمع کردن سایدبار'}
            aria-label={isCollapsed ? 'باز کردن منو' : 'جمع کردن منو'}
          >
            {isCollapsed ? <ChevronLeft size={16} /> : <ChevronRight size={16} />}
          </button>

          {/* Mobile Close Button */}
          <button
            type="button"
            className="sidebar-toggle-btn mobile-only"
            onClick={onCloseMobile}
            aria-label="بستن منو"
          >
            <X size={18} />
          </button>
        </div>

        {/* Active Session Mini Card (When Active) */}
        {activeSession && !isCollapsed && (
          <div className="sidebar-active-session-pill">
            <div className="session-pill-indicator" />
            <div className="session-pill-content">
              <span className="session-brand-title">
                {activeSession.brandName} • {activeSession.branchName}
              </span>
              <span className="session-progress-text">
                {faDigits(answeredCount)} از {faDigits(totalCount)} شاخص پاسخ‌داده
              </span>
            </div>
          </div>
        )}

        {/* Navigation Sections */}
        <nav className="sidebar-nav-scroll">
          {/* GROUP 1: SUPERVISOR DASHBOARD */}
          <div className="sidebar-nav-group">
            {!isCollapsed && (
              <span className="sidebar-group-heading">داشبورد سرپرست</span>
            )}

            <button
              type="button"
              className={`sidebar-nav-item ${viewMode === 'LANDING' ? 'active' : ''}`}
              onClick={() => handleNavClick('LANDING')}
              title="نمای کلی"
            >
              <div className="nav-icon-wrap" data-tone="blue">
                <LayoutDashboard size={17} />
              </div>
              {!isCollapsed && <span className="nav-item-label">نمای کلی</span>}
            </button>

            {can.fieldWork && (
            <button
              type="button"
              className={`sidebar-nav-item ${viewMode === 'WIZARD' ? 'active' : ''}`}
              onClick={() => handleNavClick('WIZARD')}
              title="بازدید جدید"
            >
              <div className="nav-icon-wrap" data-tone="emerald">
                <PlusCircle size={17} />
              </div>
              {!isCollapsed && <span className="nav-item-label">بازدید جدید</span>}
            </button>
            )}

            {activeSession && (
              <button
                type="button"
                className={`sidebar-nav-item ${viewMode === 'AUDIT' ? 'active' : ''}`}
                onClick={() => handleNavClick('AUDIT')}
                title="فرم ارزیابی"
              >
                <div className="nav-icon-wrap" data-tone="sky">
                  <ClipboardCheck size={17} />
                </div>
                {!isCollapsed && (
                  <>
                    <span className="nav-item-label">فرم ارزیابی</span>
                    <span className="nav-item-badge">
                      {faDigits(answeredCount)}/{faDigits(totalCount)}
                    </span>
                  </>
                )}
              </button>
            )}

            {activeSession && (
              <button
                type="button"
                className={`sidebar-nav-item ${viewMode === 'REVIEW' ? 'active' : ''}`}
                onClick={() => handleNavClick('REVIEW')}
                title="کنترل کیفیت"
              >
                <div className="nav-icon-wrap" data-tone="teal">
                  <CheckCheck size={17} />
                </div>
                {!isCollapsed && <span className="nav-item-label">کنترل کیفیت</span>}
              </button>
            )}

            {can.review && (
              <button
                type="button"
                className={`sidebar-nav-item ${viewMode === 'SUPERVISOR' ? 'active' : ''}`}
                onClick={() => handleNavClick('SUPERVISOR')}
                title="کارتابل سرپرست"
              >
                <div className="nav-icon-wrap" data-tone="amber">
                  <ShieldCheck size={17} />
                </div>
                {!isCollapsed && <span className="nav-item-label">کارتابل سرپرست</span>}
              </button>
            )}
          </div>

          <div className="sidebar-divider" />

          {(can.reports || can.fieldWork) && (
          <>
          {/* GROUP 2: INTELLIGENCE & REPORTING */}
          <div className="sidebar-nav-group">
            {!isCollapsed && (
              <span className="sidebar-group-heading">گزارش‌ها</span>
            )}

            {can.reports && (
            <button
              type="button"
              className={`sidebar-nav-item ${viewMode === 'REPORT' ? 'active' : ''}`}
              onClick={() => handleNavClick('REPORT')}
              title="گزارش فروشگاه ۳۶۰"
            >
              <div className="nav-icon-wrap" data-tone="indigo">
                <BarChart3 size={17} />
              </div>
              {!isCollapsed && (
                <>
                  <span className="nav-item-label">گزارش فروشگاه</span>
                </>
              )}
            </button>
            )}

            {can.reports && (
            <button
              type="button"
              className={`sidebar-nav-item ${viewMode === 'BUSINESS' ? 'active' : ''}`}
              onClick={() => handleNavClick('BUSINESS')}
              title="گزارش کل کسب‌وکار"
            >
              <div className="nav-icon-wrap" data-tone="blue">
                <Building2 size={17} />
              </div>
              {!isCollapsed && <span className="nav-item-label">گزارش کل کسب‌وکار</span>}
            </button>
            )}

            <button
              type="button"
              className={`sidebar-nav-item ${viewMode === 'ARCHIVE' ? 'active' : ''}`}
              onClick={() => handleNavClick('ARCHIVE')}
              title="بایگانی پرسشنامه‌ها"
            >
              <div className="nav-icon-wrap" data-tone="violet">
                <Archive size={17} />
              </div>
              {!isCollapsed && <span className="nav-item-label">بایگانی بازدیدها</span>}
            </button>

            {can.reports && (
            <button
              type="button"
              className={`sidebar-nav-item ${viewMode === 'REVISIT' ? 'active' : ''}`}
              onClick={() => handleNavClick('REVISIT')}
              title="مقایسه و بهبود"
            >
              <div className="nav-icon-wrap" data-tone="teal">
                <GitCompare size={17} />
              </div>
              {!isCollapsed && <span className="nav-item-label">مقایسه و روند</span>}
            </button>
            )}
          </div>

          <div className="sidebar-divider" />
          </>
          )}

          {can.actions && (
          <>
          {/* GROUP 3: ACTION MANAGEMENT */}
          <div className="sidebar-nav-group">
            {!isCollapsed && (
              <span className="sidebar-group-heading">پیگیری</span>
            )}

            <button
              type="button"
              className={`sidebar-nav-item ${viewMode === 'ACTIONS' ? 'active' : ''}`}
              onClick={() => handleNavClick('ACTIONS')}
              title="اقدامات اصلاحی"
            >
              <div className="nav-icon-wrap" data-tone="rose">
                <Target size={17} />
              </div>
              {!isCollapsed && (
                <>
                  <span className="nav-item-label">اقدامات اصلاحی</span>
                  {actionsCount > 0 && (
                    <span className="nav-item-alert-badge ltr-num">
                      {actionsCount}
                    </span>
                  )}
                </>
              )}
            </button>
          </div>

          <div className="sidebar-divider" />
          </>
          )}

          {can.adminTools && (
          <>
          {/* GROUP 4: ADVANCED TOOLS */}
          <div className="sidebar-nav-group">
            {!isCollapsed && (
              <span className="sidebar-group-heading">مدیریت</span>
            )}

            <button
              type="button"
              className={`sidebar-nav-item ${viewMode === 'CATALOG' ? 'active' : ''}`}
              onClick={() => handleNavClick('CATALOG')}
              title="بانک شاخص‌ها"
            >
              <div className="nav-icon-wrap" data-tone="amber">
                <Database size={17} />
              </div>
              {!isCollapsed && <span className="nav-item-label">بانک شاخص‌ها</span>}
            </button>

            <button
              type="button"
              className={`sidebar-nav-item ${viewMode === 'BRANDS' ? 'active' : ''}`}
              onClick={() => handleNavClick('BRANDS')}
              title="مدیریت برندها و شعب"
            >
              <div className="nav-icon-wrap" data-tone="sky">
                <Briefcase size={17} />
              </div>
              {!isCollapsed && <span className="nav-item-label">مدیریت برندها</span>}
            </button>

                      {can.manageUsers && (
              <button
                type="button"
                className={`sidebar-nav-item ${viewMode === 'USERS' ? 'active' : ''}`}
                onClick={() => handleNavClick('USERS')}
                title="کاربران و دسترسی‌ها"
              >
                <div className="nav-icon-wrap" data-tone="emerald">
                  <Users size={17} />
                </div>
                {!isCollapsed && <span className="nav-item-label">کاربران و دسترسی‌ها</span>}
              </button>
            )}
          </div>
          </>
          )}
        </nav>

        {/* Sidebar Footer: User Role & Theme Toggle */}
        <div className="sidebar-footer">
          {!isCollapsed ? (
            <>
              {/* User Role Card */}
              <div className="sidebar-user-card">
                <div className="user-avatar">
                  <UserCheck size={16} />
                </div>
                <div className="user-info">
                  <span className="user-name">{currentUserName}</span>
                  <span className="user-role-label">{ROLE_LABEL[currentUserRole as Role] || currentUserRole}</span>
                </div>
              </div>
              <div className="sidebar-account-actions">
                <button type="button" className="sidebar-account-btn" onClick={() => handleNavClick('PASSWORD')}>
                  <KeyRound size={14} />
                  <span>تغییر رمز</span>
                </button>
                <button type="button" className="sidebar-account-btn is-danger" onClick={onLogout}>
                  <LogOut size={14} />
                  <span>خروج</span>
                </button>
              </div>

              {/* Theme Toggle Button */}
              <button
                type="button"
                className="sidebar-theme-btn"
                onClick={onToggleTheme}
                aria-label="تغییر تم روز و شب"
              >
                {themeMode === 'light' ? (
                  <>
                    <Moon size={15} />
                    <span>حالت شب</span>
                  </>
                ) : (
                  <>
                    <Sun size={15} color="#FBBF24" />
                    <span>حالت روز</span>
                  </>
                )}
              </button>
            </>
          ) : (
            <div className="sidebar-footer-collapsed">
              <button
                type="button"
                className="sidebar-mini-icon-btn"
                onClick={onToggleTheme}
                title={themeMode === 'light' ? 'حالت شب' : 'حالت روز'}
                aria-label="تغییر تم"
              >
                {themeMode === 'light' ? <Moon size={16} /> : <Sun size={16} color="#FBBF24" />}
              </button>
              <button type="button" className="sidebar-mini-icon-btn" onClick={onLogout} title="خروج" aria-label="خروج">
                <LogOut size={16} />
              </button>
            </div>
          )}
        </div>
      </aside>
    </>
  );
};
