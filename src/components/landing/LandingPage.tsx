import React, { useMemo, useState } from 'react';
import {
  PlusCircle,
  PlayCircle,
  Building2,
  Activity,
  FileCheck2,
  ShieldCheck,
  Target,
  Store,
  Headphones,
  Users,
  Package,
  CreditCard,
  BarChart3,
  Archive,
  Database,
  Briefcase,
  Edit3,
  Clock,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  ChevronLeft,
} from 'lucide-react';
import { VisitSession, VisitStatus, UserRole } from '../../types';
import { ROLE_LABEL, Role } from '../../auth/roles';
import { faDate, faDigits, groupLabel } from '../../utils/format';
import {
  computeBrandFrictionRates,
  computeFrictionRate,
  isFinishedVisit,
  latestVisitPerBranch,
  nameKey,
  topFrictionTopicsByCount,
} from '../../engine/frModel';
import { visitFrictionCount, visitProgress } from '../../services/visitService';
import { faRate } from '../FrictionRateReport';

/* Hallmark · pre-emit critique: P5 H5 E5 S5 R5 V5 */

interface LandingPageProps {
  canStartAudit?: boolean;
  currentUserName: string;
  currentUserRole: UserRole;
  activeSession: VisitSession | null;
  savedStoresCount: number;
  actionsCount: number;
  openActionsCount?: number;
  visits?: VisitSession[];
  onStartNewAudit: () => void;
  onResumeAudit: () => void;
  onOpenReport: () => void;
  onOpenActions: () => void;
  onOpenVisit?: (visit: VisitSession) => void;
  onEditVisit?: (visit: VisitSession) => void;
  onOpenArchive?: (status?: VisitStatus | 'ALL') => void;
  onOpenBusiness?: () => void;
  onOpenReview?: () => void;
  canOpenReports?: boolean;
  canOpenActions?: boolean;
  canReview?: boolean;
  onOpenCatalog?: () => void;
  onOpenBrands?: () => void;
}

const STATUS: Record<
  string,
  { label: string; tone: string; iconTone: string; Icon: React.ComponentType<{ size?: number }> }
> = {
  IN_PROGRESS: { label: 'در حال تکمیل', tone: 'is-progress', iconTone: 'sky', Icon: Clock },
  SUBMITTED: { label: 'در انتظار تأیید', tone: 'is-submitted', iconTone: 'amber', Icon: ShieldCheck },
  APPROVED: { label: 'تأییدشده', tone: 'is-approved', iconTone: 'emerald', Icon: CheckCircle2 },
  REVISION_REQUESTED: { label: 'نیازمند اصلاح', tone: 'is-revision', iconTone: 'rose', Icon: RotateCcw },
};

const ZONE_META: Record<
  string,
  { tone: string; en: string; Icon: React.ComponentType<{ size?: number }> }
> = {
  FLOOR: { tone: 'blue', en: 'Floor', Icon: Store },
  SERVICES: { tone: 'indigo', en: 'Services', Icon: Headphones },
  TEAM: { tone: 'teal', en: 'Team', Icon: Users },
  PRODUCT: { tone: 'amber', en: 'Product', Icon: Package },
  CASH: { tone: 'violet', en: 'Cash', Icon: CreditCard },
};

const ZONE_KEYS = ['FLOOR', 'SERVICES', 'TEAM', 'PRODUCT', 'CASH'] as const;

export const LandingPage: React.FC<LandingPageProps> = ({
  canStartAudit = true,
  currentUserName,
  currentUserRole,
  activeSession,
  savedStoresCount,
  openActionsCount = 0,
  visits = [],
  onStartNewAudit,
  onResumeAudit,
  onOpenReport,
  onOpenActions,
  onOpenVisit,
  onEditVisit,
  onOpenArchive,
  onOpenBusiness,
  onOpenReview,
  onOpenCatalog,
  onOpenBrands,
  canOpenReports = true,
  canOpenActions = true,
  canReview = false,
}) => {
  const answered = activeSession
    ? Object.values(activeSession.responses).filter((r) => r.answerState && r.answerState !== 'UNANSWERED').length
    : 0;
  const total = activeSession?.indicators.length || 0;
  const resumePct = total ? Math.round((answered / total) * 100) : 0;
  const showResume =
    !!activeSession &&
    canStartAudit &&
    (activeSession.status === 'IN_PROGRESS' || activeSession.status === 'REVISION_REQUESTED');

  const [recentTab, setRecentTab] = useState<'ALL' | 'SUBMITTED' | 'IN_PROGRESS' | 'APPROVED'>('ALL');

  const stats = useMemo(() => {
    const finished = visits.filter(isFinishedVisit);
    const brandMap = new Map<string, string>();
    for (const v of finished) {
      const k = nameKey(v.brandName);
      if (k && !brandMap.has(k)) brandMap.set(k, v.brandName.trim());
    }
    const brands = [...brandMap.values()];

    // Latest finished visit per branch across all active brands
    const latestAll = brands.flatMap((b) => latestVisitPerBranch(b, finished));
    const overall = computeFrictionRate(latestAll);
    const zoneByGroup = new Map(overall.zones.map((z) => [z.group, z]));
    const topTopics = topFrictionTopicsByCount(overall, 5);

    const branches = brands
      .flatMap((b) =>
        computeBrandFrictionRates(b, visits).map((r) => {
          const matchVisit = latestAll.find(
            (v) => nameKey(v.brandName) === nameKey(b) && nameKey(v.branchName) === r.key,
          );
          return { ...r, brandName: b, visit: matchVisit };
        }),
      )
      .sort((a, b) => b.rate - a.rate)
      .slice(0, 7);

    const allSorted = [...visits].sort((a, b) =>
      (b.completedAt || b.startedAt || '').localeCompare(a.completedAt || a.startedAt || ''),
    );

    const miniBars = branches.length
      ? branches.slice(0, 3).map((b) => Math.max(22, Math.min(100, Math.round(b.rate * 320))))
      : [42, 74, 56];

    const brandInitials = brands.slice(0, 3).map((b) => b.trim().slice(0, 1).toUpperCase());

    const zoneRates = ZONE_KEYS.map((zk) => zoneByGroup.get(zk)?.rate || 0);
    const maxZr = Math.max(...zoneRates, 0.08);
    const radarPoints = zoneRates
      .map((r, i) => {
        const angle = -Math.PI / 2 + (i * 2 * Math.PI) / 5;
        const rad = 5 + (r / maxZr) * 12;
        return `${(20 + rad * Math.cos(angle)).toFixed(1)},${(20 + rad * Math.sin(angle)).toFixed(1)}`;
      })
      .join(' ');

    return {
      finished: finished.length,
      approved: visits.filter((v) => v.status === 'APPROVED').length,
      pending: visits.filter((v) => v.status === 'SUBMITTED').length,
      revision: visits.filter((v) => v.status === 'REVISION_REQUESTED').length,
      inProgress: visits.filter((v) => v.status === 'IN_PROGRESS').length,
      brandsCount: brands.length,
      overall,
      zoneByGroup,
      topTopics,
      branches,
      allSorted,
      recent: allSorted.slice(0, 6),
      miniBars,
      brandInitials,
      radarPoints,
    };
  }, [visits]);

  const filteredRecent = useMemo(() => {
    const base =
      recentTab === 'ALL'
        ? stats.allSorted
        : stats.allSorted.filter((v) => v.status === recentTab);
    return base.slice(0, 6);
  }, [stats.allSorted, recentTab]);

  const firstName = currentUserName?.trim() || '';
  const roleTitle = ROLE_LABEL[currentUserRole as Role] || currentUserRole;

  const isMaleName = (name: string): boolean => {
    const n = name.trim().toLowerCase();
    if (!n) return false;
    const first = n.split(/[\s_-]+/)[0];
    const maleTokens = [
      'mohamad', 'mohammad', 'muhammad', 'mohamed', 'reza', 'ali', 'amir', 'hossein', 'hussain',
      'mehdi', 'mahdi', 'miad', 'nima', 'saeed', 'said', 'farhad', 'arash', 'babak', 'kaveh',
      'pooya', 'pouya', 'milad', 'hamid', 'majid', 'vahid', 'ramin', 'sina', 'saman', 'ahmad',
      'morteza', 'mostafa', 'mojtaba', 'yaser', 'iman', 'erfan', 'parsa', 'kian', 'kamran',
      'bahram', 'dariush', 'masoud', 'mansour', 'farid', 'farzad', 'shahram', 'shahin', 'sasan',
      'sohrab', 'peyman', 'hadi', 'javad', 'kazem', 'karim', 'nasser', 'naser', 'yousef', 'esmaeil',
      'ebrahim', 'sadegh', 'akbar', 'asghar', 'behzad', 'bijan', 'pedram', 'hamed', 'davoud',
      'rasoul', 'rahim', 'salar', 'shervin', 'saleh', 'aref', 'adel', 'mehran', 'matin', 'nader',
      'navid', 'hooman', 'yasin', 'omid', 'ashkan', 'arman', 'armin', 'behnam', 'behrad', 'soroush',
      'siavash', 'keyvan', 'koosha', 'danial', 'daniel', 'iliya', 'parsa', 'taha', 'arian',
      'محمد', 'رضا', 'علی', 'امیر', 'حسین', 'مهدی', 'میعاد', 'نیما', 'سعید', 'فرهاد', 'آرش',
      'بابک', 'کاوه', 'پویا', 'میلاد', 'حمید', 'مجید', 'وحید', 'رامین', 'سینا', 'سامان', 'احمد',
      'مرتضی', 'مصطفی', 'مجتبی', 'یاسر', 'ایمان', 'عرفان', 'پارسا', 'کیان', 'کامران', 'بهرام',
      'داریوش', 'مسعود', 'منصور', 'فرید', 'فرزاد', 'شهرام', 'شاهین', 'ساسان', 'سهراب', 'پیمان',
      'هادی', 'جواد', 'کاظم', 'کریم', 'ناصر', 'قاسم', 'یوسف', 'اسماعیل', 'ابراهیم', 'داوود',
      'صادق', 'اکبر', 'اصغر', 'بهزاد', 'بیژن', 'پدرام', 'حامد', 'رسول', 'رحیم', 'سالار', 'شروین',
      'صالح', 'عارف', 'عادل', 'مهران', 'متین', 'نادر', 'نوید', 'هومن', 'یاسین', 'امید', 'اشکان',
      'آرمان', 'آرمین', 'بهنام', 'بهراد', 'سروش', 'سیاوش', 'کیوان', 'کوشا', 'دانیال', 'آرین', 'طاها',
    ];
    return maleTokens.some((t) => first.startsWith(t) || n.startsWith(t));
  };
  const [heroSrc, setHeroSrc] = useState<string>(() =>
    isMaleName(firstName) ? '/images/retail-hero-male.jpg' : '/images/retail-hero.jpg'
  );
  React.useEffect(() => {
    setHeroSrc(isMaleName(firstName) ? '/images/retail-hero-male.jpg' : '/images/retail-hero.jpg');
  }, [firstName]);

  return (
    <div className="home">
      <img
        src="/retail-solutions-logo.png"
        alt=""
        aria-hidden="true"
        className="home-watermark"
      />

      {/* 1. Dark Navy Hero Banner with Retail Consultant Photo (Matching Mockup) */}
      <header className="home-hero">
        <img
          src={heroSrc}
          alt=""
          aria-hidden="true"
          className="home-hero__img"
          onError={() => {
            if (heroSrc !== '/images/retail-hero.jpg') setHeroSrc('/images/retail-hero.jpg');
          }}
        />
        <div className="home-hero__scrim" aria-hidden="true" />
        <div className="home-hero__content">
          <div className="home-hero__meta">
            {roleTitle}
            {canOpenReports && stats.brandsCount > 0 && (
              <> · {faDigits(stats.brandsCount)} برند فعال · {faDigits(savedStoresCount)} شعبه ثبت‌شده</>
            )}
          </div>
          <h1 className="home-hero__title">
            {firstName ? (
              <>
                سلام، <bdi>{firstName}</bdi>
              </>
            ) : (
              'داشبورد ارزیابی تجربه مشتری'
            )}
          </h1>
          <p className="home-hero__sub">
            {canOpenReports
              ? 'پایش نرخ اصطکاک شعب و مدیریت ارزیابی تجربه مشتری'
              : 'ثبت مشاهدات میدانی، تکمیل پرسشنامه‌های باز و ارسال برای بازبینی سرپرست'}
          </p>
          <div className="home-hero__actions">
            {canStartAudit && (
              <button type="button" className="btn-primary" onClick={onStartNewAudit}>
                <PlusCircle size={17} />
                <span>شروع بازدید جدید</span>
              </button>
            )}
            {canOpenReports && onOpenBusiness && (
              <button type="button" className="home-hero__btn-ghost" onClick={onOpenBusiness}>
                <BarChart3 size={17} />
                <span>گزارش کل کسب‌وکار</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* 2. Active Field Session Strip */}
      {showResume && activeSession && (
        <section className="home-resume" aria-label="پرسشنامهٔ در حال تکمیل">
          <div className="ic-badge is-lg" data-tone={activeSession.status === 'REVISION_REQUESTED' ? 'rose' : 'blue'}>
            <PlayCircle size={22} />
          </div>
          <div className="home-resume__text">
            <div className="home-resume__top">
              <strong>
                {activeSession.brandName} — {activeSession.branchName}
              </strong>
              <span className="home-resume__pct ltr-num">٪{faDigits(resumePct)}</span>
            </div>
            <span>
              {activeSession.status === 'REVISION_REQUESTED' ? 'برگشت‌خورده از سرپرست برای اصلاح · ' : 'پرسشنامهٔ باز روی این دستگاه · '}
              {faDigits(answered)} از {faDigits(total)} شاخص پاسخ داده شده
            </span>
            <div className="home-progress" aria-hidden="true">
              <span style={{ width: `${resumePct}%` }} />
            </div>
          </div>
          <button type="button" className="btn-primary home-resume__btn" onClick={onResumeAudit}>
            <PlayCircle size={16} />
            <span>ادامهٔ تکمیل</span>
          </button>
        </section>
      )}

      {/* 3. Operational Pulse Ribbon (4 Semantic KPI Cells) */}
      {canOpenReports ? (
        <div className="home-kpis" role="region" aria-label="شاخص‌های کلیدی عملیات">
          <div className="home-kpi home-kpi--featured">
            <div className="home-kpi__top">
              <span className="home-kpi__label">نرخ اصطکاک کل</span>
              <span className="ic-badge" data-tone="blue">
                <Activity size={17} />
              </span>
            </div>
            <div className="home-kpi__ring-row">
              <span className="home-kpi__value">
                {stats.overall.total.indicators > 0 ? faRate(stats.overall.total.rate) : '—'}
              </span>
              {stats.overall.total.indicators > 0 && (() => {
                const pct = Math.min(100, Math.round(stats.overall.total.rate * 100));
                const r = 17;
                const c = 2 * Math.PI * r;
                return (
                  <svg width="42" height="42" viewBox="0 0 42 42" aria-hidden="true">
                    <circle cx="21" cy="21" r={r} fill="none" stroke="#E2E8F0" strokeWidth="5" />
                    <circle
                      cx="21"
                      cy="21"
                      r={r}
                      fill="none"
                      stroke="#6AB8DE"
                      strokeWidth="5"
                      strokeDasharray={c}
                      strokeDashoffset={c - (pct / 100) * c}
                      strokeLinecap="round"
                      transform="rotate(-90 21 21)"
                    />
                  </svg>
                );
              })()}
            </div>
            <span className="home-kpi__hint">
              {stats.overall.total.indicators > 0
                ? `${faDigits(stats.overall.total.frictions)} اصطکاک ثبت‌شده در شعب نهایی`
                : 'پس از تکمیل اولین پرسشنامه'}
            </span>
          </div>

          <button
            type="button"
            className="home-kpi is-interactive"
            onClick={() => onOpenArchive?.('APPROVED')}
            disabled={!onOpenArchive}
          >
            <div className="home-kpi__top">
              <span className="home-kpi__label">پرسشنامه‌های نهایی</span>
              <span className="ic-badge" data-tone="emerald">
                <FileCheck2 size={17} />
              </span>
            </div>
            <span className="home-kpi__value">{faDigits(stats.finished)}</span>
            <span className="home-kpi__hint">
              {faDigits(stats.approved)} تأییدشده · {faDigits(stats.inProgress)} پیش‌نویس باز
            </span>
          </button>

          {canReview && onOpenReview ? (
            <button type="button" className="home-kpi is-interactive" onClick={onOpenReview}>
              <div className="home-kpi__top">
                <span className="home-kpi__label">منتظر بررسی سرپرست</span>
                <span className="ic-badge" data-tone="amber">
                  <ShieldCheck size={17} />
                </span>
              </div>
              <span className="home-kpi__value">{faDigits(stats.pending)}</span>
              <span className="home-kpi__hint">ورود به کارتابل تأیید و بازبینی</span>
            </button>
          ) : (
            <div className="home-kpi">
              <div className="home-kpi__top">
                <span className="home-kpi__label">منتظر بررسی سرپرست</span>
                <span className="ic-badge" data-tone="amber">
                  <ShieldCheck size={17} />
                </span>
              </div>
              <span className="home-kpi__value">{faDigits(stats.pending)}</span>
              <span className="home-kpi__hint">در صف کنترل کیفیت</span>
            </div>
          )}

          {canOpenActions ? (
            <button type="button" className="home-kpi is-interactive" onClick={onOpenActions}>
              <div className="home-kpi__top">
                <span className="home-kpi__label">اقدامات اصلاحی باز</span>
                <span className="ic-badge" data-tone="rose">
                  <Target size={17} />
                </span>
              </div>
              <span className="home-kpi__value">{faDigits(openActionsCount)}</span>
              <span className="home-kpi__hint">پیگیری رفع نقص و راستی‌آزمایی</span>
            </button>
          ) : (
            <div className="home-kpi">
              <div className="home-kpi__top">
                <span className="home-kpi__label">نیازمند اصلاح</span>
                <span className="ic-badge" data-tone="rose">
                  <AlertTriangle size={17} />
                </span>
              </div>
              <span className="home-kpi__value">{faDigits(stats.revision)}</span>
              <span className="home-kpi__hint">برگشت‌خورده به ارزیاب</span>
            </div>
          )}
        </div>
      ) : (
        <div className="home-kpis">
          <div className="home-kpi">
            <div className="home-kpi__top">
              <span className="home-kpi__label">در حال تکمیل</span>
              <span className="ic-badge" data-tone="sky">
                <Clock size={17} />
              </span>
            </div>
            <span className="home-kpi__value">{faDigits(stats.inProgress)}</span>
            <span className="home-kpi__hint">پرسشنامه‌های نیمه‌تمام شما</span>
          </div>
          <div className="home-kpi">
            <div className="home-kpi__top">
              <span className="home-kpi__label">ارسال‌شده</span>
              <span className="ic-badge" data-tone="amber">
                <ShieldCheck size={17} />
              </span>
            </div>
            <span className="home-kpi__value">{faDigits(stats.pending)}</span>
            <span className="home-kpi__hint">در انتظار بازبینی سرپرست</span>
          </div>
          <div className="home-kpi">
            <div className="home-kpi__top">
              <span className="home-kpi__label">تأییدشده</span>
              <span className="ic-badge" data-tone="emerald">
                <CheckCircle2 size={17} />
              </span>
            </div>
            <span className="home-kpi__value">{faDigits(stats.approved)}</span>
            <span className="home-kpi__hint">نهایی‌شده در پروندهٔ شعب</span>
          </div>
          <div className="home-kpi">
            <div className="home-kpi__top">
              <span className="home-kpi__label">نیازمند اصلاح</span>
              <span className="ic-badge" data-tone="rose">
                <RotateCcw size={17} />
              </span>
            </div>
            <span className={`home-kpi__value${stats.revision ? ' is-friction' : ''}`}>
              {faDigits(stats.revision)}
            </span>
            <span className="home-kpi__hint">برگشت‌خورده برای بازبینی مجدد</span>
          </div>
        </div>
      )}

      {/* 4. 2×2 Quick Access Cards (Exact Mockup Match) */}
      {canOpenReports && (
        <section aria-label="دسترسی سریع">
          <h2 className="home-section-label">دسترسی سریع</h2>
          <div className="home-quick-2x2">
            {onOpenBusiness && (
              <button type="button" className="quick-hcard" onClick={onOpenBusiness}>
                <div className="quick-hcard__main">
                  <span className="ic-badge is-lg" data-tone="blue">
                    <BarChart3 size={20} />
                  </span>
                  <div>
                    <span className="quick-hcard__title">گزارش کسب‌وکار</span>
                    <span className="quick-hcard__sub">{faDigits(stats.brandsCount)} برند فعال · خروجی پاورپوینت</span>
                  </div>
                </div>
                <ChevronLeft size={18} className="quick-hcard__chevron" />
              </button>
            )}
            <button type="button" className="quick-hcard" onClick={onOpenReport}>
              <div className="quick-hcard__main">
                <img src="/images/loc-mall.jpg" alt="" className="quick-hcard__thumb" />
                <div>
                  <span className="quick-hcard__title">گزارش فروشگاه ۳۶۰</span>
                  <span className="quick-hcard__sub">نمودار عنکبوتی و خروجی اکسل</span>
                </div>
              </div>
              <ChevronLeft size={18} className="quick-hcard__chevron" />
            </button>
            {onOpenArchive && (
              <button type="button" className="quick-hcard" onClick={() => onOpenArchive('ALL')}>
                <div className="quick-hcard__main">
                  <span className="ic-badge is-lg" data-tone="violet">
                    <Archive size={20} />
                  </span>
                  <div>
                    <span className="quick-hcard__title">بایگانی و ویرایش</span>
                    <span className="quick-hcard__sub">
                      {faDigits(visits.length)} پرسشنامه · {faDigits(stats.approved)} تأییدشده
                    </span>
                  </div>
                </div>
                <ChevronLeft size={18} className="quick-hcard__chevron" />
              </button>
            )}
            {onOpenBrands ? (
              <button type="button" className="quick-hcard" onClick={onOpenBrands}>
                <div className="quick-hcard__main">
                  <span className="ic-badge is-lg" data-tone="sky">
                    <Briefcase size={20} />
                  </span>
                  <div>
                    <span className="quick-hcard__title">مدیریت برندها</span>
                    <span className="quick-hcard__sub">{faDigits(savedStoresCount)} شعبه ثبت‌شده</span>
                  </div>
                </div>
                <ChevronLeft size={18} className="quick-hcard__chevron" />
              </button>
            ) : onOpenCatalog ? (
              <button type="button" className="quick-hcard" onClick={onOpenCatalog}>
                <div className="quick-hcard__main">
                  <span className="ic-badge is-lg" data-tone="amber">
                    <Database size={20} />
                  </span>
                  <div>
                    <span className="quick-hcard__title">بانک شاخص‌ها</span>
                    <span className="quick-hcard__sub">مدیریت سوالات چک‌لیست</span>
                  </div>
                </div>
                <ChevronLeft size={18} className="quick-hcard__chevron" />
              </button>
            ) : null}
          </div>
        </section>
      )}

      {/* 5. Primary Workspace: Recent Questionnaires + Branch Ranking first */}
      <section className="home-panel" aria-labelledby="home-recent" style={{ marginBottom: 18 }}>
        <div className="home-panel__head">
          <div className="home-panel__title-wrap">
            <span className="ic-badge" data-tone="violet">
              <Archive size={16} />
            </span>
            <div>
              <h2 id="home-recent" className="home-panel__title">
                {canOpenReports ? 'آخرین پرسشنامه‌ها' : 'پرسشنامه‌های من'}
              </h2>
              <p className="home-panel__sub">کلیک برای مشاهده یا ادامهٔ تکمیل</p>
            </div>
          </div>
          {onOpenArchive && visits.length > 0 && (
            <button type="button" className="home-link" onClick={() => onOpenArchive('ALL')}>
              <span>همه ({faDigits(visits.length)})</span>
              <ChevronLeft size={14} />
            </button>
          )}
        </div>

        <div className="home-recent-tabs" role="tablist" aria-label="فیلتر سریع وضعیت پرسشنامه‌ها">
          {(
            [
              { id: 'ALL', label: 'همه', count: visits.length },
              { id: 'SUBMITTED', label: 'در انتظار تأیید', count: stats.pending },
              { id: 'IN_PROGRESS', label: 'در حال تکمیل', count: stats.inProgress },
              { id: 'APPROVED', label: 'تأییدشده', count: stats.approved },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={recentTab === tab.id}
              className={`home-recent-tab ${recentTab === tab.id ? 'active' : ''}`}
              onClick={() => setRecentTab(tab.id)}
            >
              <span>{tab.label}</span>
              <span className="home-recent-tab__count">{faDigits(tab.count)}</span>
            </button>
          ))}
        </div>

        {filteredRecent.length ? (
          <ul className="recent">
            {filteredRecent.map((v) => {
              const s = STATUS[v.status] || {
                label: v.status,
                tone: '',
                iconTone: 'blue',
                Icon: Clock,
              };
              const SIcon = s.Icon;
              const locked = !canOpenReports && (v.status === 'SUBMITTED' || v.status === 'APPROVED');
              const frCount = visitFrictionCount(v);
              const prog = visitProgress(v);
              const canQuickEdit =
                !!onEditVisit && (v.status === 'SUBMITTED' || v.status === 'APPROVED');

              return (
                <li key={v.id} className="recent__item">
                  <button
                    type="button"
                    className="recent__row"
                    onClick={() => onOpenVisit?.(v)}
                    disabled={!onOpenVisit || locked}
                    style={locked ? { cursor: 'default' } : undefined}
                  >
                    <span className="ic-badge is-sm" data-tone={s.iconTone}>
                      <SIcon size={15} />
                    </span>
                    <span className="recent__main">
                      <span className="recent__name">
                        {v.brandName} — {v.branchName}
                      </span>
                      <span className="recent__meta">
                        {faDate(v.completedAt || v.startedAt)}
                        {v.auditorName ? ` · ${v.auditorName}` : ''}
                        {v.status === 'IN_PROGRESS'
                          ? ` · ٪${faDigits(prog.percent)}`
                          : ` · ${faDigits(frCount)} اصطکاک`}
                      </span>
                    </span>
                    <span className={`status-chip ${s.tone}`}>{s.label}</span>
                  </button>

                  {canQuickEdit && (
                    <button
                      type="button"
                      className="recent__edit-btn"
                      onClick={() => onEditVisit(v)}
                      title="ویرایش پاسخ‌های پرسشنامه"
                      aria-label={`ویرایش پرسشنامه ${v.brandName} ${v.branchName}`}
                    >
                      <Edit3 size={14} />
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="home-empty">
            {canStartAudit
              ? 'هنوز پرسشنامه‌ای ثبت نشده است. با «شروع بازدید جدید» اولین ارزیابی را ثبت کنید.'
              : 'هنوز پرسشنامه‌ای ثبت نشده است.'}
          </p>
        )}
      </section>

      {/* 6. Secondary Analytics (moved below Quick Access & Recent Visits) */}
      {canOpenReports && (
        <div className="home-analytics-stack">
          {/* 6A. High-Density Branch Ranking Ledger */}
          <section className="home-panel" aria-labelledby="home-ledger">
            <div className="home-panel__head">
              <div className="home-panel__title-wrap">
                <span className="ic-badge" data-tone="rose">
                  <AlertTriangle size={16} />
                </span>
                <div>
                  <h2 id="home-ledger" className="home-panel__title">
                    شعب دارای بیشترین نرخ اصطکاک
                  </h2>
                  <p className="home-panel__sub">رتبه‌بندی شعب بر حسب نسبت اصطکاک به شاخص‌های قابل ارزیابی</p>
                </div>
              </div>
              {onOpenBusiness && stats.branches.length > 0 && (
                <button type="button" className="home-link" onClick={onOpenBusiness}>
                  <span>همهٔ شعب</span>
                  <ChevronLeft size={14} />
                </button>
              )}
            </div>

            {stats.branches.length ? (
              <div className="ledger-table-wrap">
                <table className="ledger-table">
                  <thead>
                    <tr>
                      <th scope="col">#</th>
                      <th scope="col">شعبه و برند</th>
                      <th scope="col">اصطکاک</th>
                      <th scope="col">نسبت</th>
                      <th scope="col">نرخ اصطکاک</th>
                    </tr>
                  </thead>
                  <tbody>
                    {stats.branches.map((b, idx) => (
                      <tr
                        key={`${b.brandName}-${b.key}`}
                        className={b.visit && onOpenVisit ? 'is-clickable' : ''}
                        onClick={() => b.visit && onOpenVisit?.(b.visit)}
                      >
                        <td className="ledger-rank">{faDigits(idx + 1)}</td>
                        <td>
                          <div className="ledger-branch">
                            <strong>{b.branchName}</strong>
                            <small>{b.brandName}</small>
                          </div>
                        </td>
                        <td className="ledger-count">
                          {faDigits(b.frictions)} <small>/ {faDigits(b.indicators - b.notApplicable)}</small>
                        </td>
                        <td className="ledger-bar-cell" aria-hidden="true">
                          <span className="ledger__bar">
                            <span style={{ width: `${Math.min(100, b.rate * 100)}%` }} />
                          </span>
                        </td>
                        <td className="ledger__rate ltr-num">{faRate(b.rate)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="home-empty">
                هنوز پرسشنامهٔ ارسال‌شده‌ای نیست. بعد از ثبت اولین بازدید، رتبه‌بندی شعب اینجا نمایش داده می‌شود.
              </p>
            )}
          </section>

          {/* 6B. 5-Zone Friction Distribution (lower priority, placed at bottom) */}
          <section className="home-panel" aria-labelledby="home-zones-heading">
            <div className="home-panel__head">
              <div className="home-panel__title-wrap">
                <span className="ic-badge" data-tone="blue">
                  <Store size={16} />
                </span>
                <div>
                  <h2 id="home-zones-heading" className="home-panel__title">
                    توزیع اصطکاک در ۵ ناحیهٔ فروشگاه
                  </h2>
                  <p className="home-panel__sub">بر اساس آخرین بازدید نهایی هر شعبه</p>
                </div>
              </div>
              {onOpenBusiness && stats.overall.total.indicators > 0 && (
                <button type="button" className="home-link" onClick={onOpenBusiness}>
                  <span>تحلیل کامل برندها</span>
                  <ChevronLeft size={14} />
                </button>
              )}
            </div>

            {stats.overall.total.indicators > 0 ? (
              <div className="zone-breakdown">
                {ZONE_KEYS.map((zk) => {
                  const meta = ZONE_META[zk];
                  const row = stats.zoneByGroup.get(zk);
                  const rate = row?.rate || 0;
                  const fr = row?.frictions || 0;
                  const assessable = row ? row.indicators - row.notApplicable : 0;
                  const ZIcon = meta.Icon;
                  return (
                    <div key={zk} className="zone-row">
                      <div className="zone-row__lead">
                        <span className="ic-badge is-sm" data-tone={meta.tone}>
                          <ZIcon size={15} />
                        </span>
                        <div className="zone-row__names">
                          <span className="zone-row__fa">{groupLabel(zk)}</span>
                          <span className="zone-row__en">{meta.en}</span>
                        </div>
                      </div>

                      <div className="zone-row__meter">
                        <div className="zone-row__bar" aria-hidden="true">
                          <span data-tone={meta.tone} style={{ width: `${Math.min(100, Math.round(rate * 100))}%` }} />
                        </div>
                        <span className="zone-row__counts">
                          {faDigits(fr)} اصطکاک از {faDigits(assessable)} شاخص
                        </span>
                      </div>

                      <span className="zone-row__rate ltr-num">{faRate(rate)}</span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="home-empty">
                هنوز پرسشنامهٔ نهایی ثبت نشده است. پس از ارسال اولین بازدید، تحلیل ۵ ناحیهٔ فروشگاه فعال می‌شود.
              </p>
            )}

            {stats.topTopics.length > 0 && (
              <div className="home-top-topics">
                <span className="home-top-topics__label">پرتکرارترین موضوعات اصطکاک:</span>
                <div className="home-top-topics__chips">
                  {stats.topTopics.map((t) => (
                    <span key={`${t.group}-${t.subject}`} className="topic-pill">
                      <span>{t.subject}</span>
                      <strong>{faDigits(t.frictions)}</strong>
                    </span>
                  ))}
                </div>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
};
