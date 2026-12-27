import React, { useEffect, useMemo, useState } from 'react';
import { VisitSession, VisitStatus } from '../types';
import { visitProgress, visitFrictionCount } from '../services/visitService';
import { computeStoreFrictionRate } from '../engine/frModel';
import { faDigits } from '../utils/format';
import {
  Search,
  RefreshCw,
  FileText,
  AlertTriangle,
  CheckCircle2,
  Clock,
  CloudOff,
  Edit3,
  LayoutGrid,
  List,
  Filter,
  Archive,
  PlayCircle,
} from 'lucide-react';

interface VisitArchiveProps {
  visits: VisitSession[];
  isLoading: boolean;
  loadError: string | null;
  onRefresh: () => void;
  onOpenVisit: (visit: VisitSession) => void;
  onEditVisit?: (visit: VisitSession) => void;
  /** Without report access a finished questionnaire is listed but not opened, and no score is shown. */
  canViewReports?: boolean;
  /** Optional initial status filter (e.g. 'APPROVED' when opened from the dashboard KPI). */
  initialStatusFilter?: VisitStatus | 'ALL';
}

const STATUS_LABELS: Record<VisitStatus, string> = {
  IN_PROGRESS: 'در حال تکمیل',
  SUBMITTED: 'در انتظار بررسی',
  APPROVED: 'تأییدشده',
  REVISION_REQUESTED: 'نیازمند اصلاح',
};

const STATUS_STYLES: Record<VisitStatus, { bg: string; fg: string; accent: string }> = {
  IN_PROGRESS: { bg: '#FEF3C7', fg: '#92400E', accent: '#E09F3E' },
  SUBMITTED: { bg: '#E5F1F7', fg: '#207DA7', accent: '#2789B5' },
  APPROVED: { bg: '#E3F2EB', fg: '#27997F', accent: '#27997F' },
  REVISION_REQUESTED: { bg: '#F8EBE7', fg: '#C86552', accent: '#C86552' },
};

const SECTOR_PHOTO: Record<string, string> = {
  Fashion: '/images/sector-fashion.jpg',
  Shoe_Bag: '/images/sector-shoe-bag.jpg',
  Watch_Jewelry: '/images/sector-watch-jewelry.jpg',
  FMCG: '/images/sector-fmcg.jpg',
  F_B: '/images/sector-fb.jpg',
  Hardware: '/images/sector-hardware.jpg',
  Homeware: '/images/sector-homeware.jpg',
  Beauty_Cosmetics: '/images/sector-beauty.jpg',
  Electronics: '/images/sector-electronics.jpg',
  Entertainment: '/images/sector-entertainment.jpg',
  Sports: '/images/sector-sports.jpg',
  Specialty: '/images/sector-specialty.jpg',
  Services: '/images/sector-services.jpg',
};

function visitPhoto(v: VisitSession): string {
  if (v.assessmentType === 'MALL') return '/images/loc-mall.jpg';
  const bt = v.businessType || (v as any).profile?.businessType;
  return (bt && SECTOR_PHOTO[bt]) || '/images/sector-fashion.jpg';
}

function formatDateShort(value?: string): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('fa-IR', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
}

function faRatePct(rate: number): string {
  const pct = Math.round(rate * 1000) / 10;
  const text = Number.isInteger(pct) ? String(pct) : pct.toFixed(1);
  return `٪${faDigits(text).replace('.', '٫')}`;
}

export const VisitArchive: React.FC<VisitArchiveProps> = ({
  visits,
  isLoading,
  loadError,
  onRefresh,
  onOpenVisit,
  onEditVisit,
  canViewReports = true,
  initialStatusFilter = 'ALL',
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<VisitStatus | 'ALL'>(initialStatusFilter);
  useEffect(() => {
    setStatusFilter(initialStatusFilter);
  }, [initialStatusFilter]);
  const [brandFilter, setBrandFilter] = useState<string>('ALL');
  // Default to clean high-density BI table view; cards available via segmented toggle.
  const [viewMode, setViewMode] = useState<'table' | 'grid'>('table');

  const brandOptions = useMemo(() => {
    const names = new Set<string>();
    visits.forEach((v) => {
      if (v.brandName?.trim()) names.add(v.brandName.trim());
    });
    return [...names].sort((a, b) => a.localeCompare(b, 'fa'));
  }, [visits]);

  const statusCounts = useMemo(() => {
    const counts = {
      ALL: visits.length,
      APPROVED: 0,
      SUBMITTED: 0,
      IN_PROGRESS: 0,
      REVISION_REQUESTED: 0,
    };
    visits.forEach((v) => {
      if (v.status in counts) counts[v.status] += 1;
    });
    return counts;
  }, [visits]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return visits.filter((v) => {
      if (statusFilter !== 'ALL' && v.status !== statusFilter) return false;
      if (brandFilter !== 'ALL' && (v.brandName?.trim() || '') !== brandFilter) return false;
      if (!q) return true;
      return (
        v.brandName?.toLowerCase().includes(q) ||
        v.branchName?.toLowerCase().includes(q) ||
        v.visitCode?.toLowerCase().includes(q) ||
        v.auditorName?.toLowerCase().includes(q)
      );
    });
  }, [visits, search, statusFilter, brandFilter]);

  return (
    <div className="page bi-page" style={{ maxWidth: 1320, margin: '0 auto', paddingBottom: 60 }}>
      {/* Clean BI Header */}
      <header className="bi-reporthead" style={{ padding: '4px 2px 4px' }}>
        <div>
          <h1>بایگانی پرسشنامه‌ها</h1>
          <p>
            {visits.length > 0
              ? `${faDigits(visits.length)} پرسشنامه ذخیره‌شده روی سرور`
              : 'هنوز پرسشنامه‌ای روی سرور ذخیره نشده است'}
          </p>
        </div>
        <button
          type="button"
          className="btn-secondary"
          onClick={onRefresh}
          disabled={isLoading}
          style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 36, padding: '0 14px', fontSize: 12 }}
        >
          <RefreshCw size={14} className={isLoading ? 'spinning' : ''} />
          <span>{isLoading ? 'در حال بارگذاری…' : 'بارگذاری مجدد'}</span>
        </button>
      </header>

      {loadError && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            padding: '11px 16px',
            borderRadius: 10,
            background: '#F8EBE7',
            border: '1px solid #EAC7BC',
            color: '#8E3E2E',
            fontSize: 12.5,
          }}
        >
          <CloudOff size={16} />
          <div>
            <strong>ارتباط با سرور برقرار نشد.</strong>{' '}
            <span>پرسشنامهٔ در حال تکمیل روی همین دستگاه محفوظ است و به‌محض برقراری ارتباط ارسال می‌شود.</span>
          </div>
        </div>
      )}

      {/* 5-card BI KPI Strip (matches Business & Store Report exactly) */}
      <div className="bi-metrics">
        <article className="bi-metric is-hero">
          <div className="bi-metric__head">
            <span>کل پرسشنامه‌ها</span>
            <span className="bi-metric__icon">
              <Archive size={15} />
            </span>
          </div>
          <strong className="ltr-num">{faDigits(statusCounts.ALL)}</strong>
          <small>{faDigits(brandOptions.length)} برند دارای ارزیابی ثبت‌شده</small>
        </article>

        <article className="bi-metric">
          <div className="bi-metric__head">
            <span>تأییدشده</span>
            <span className="bi-metric__icon">
              <CheckCircle2 size={15} />
            </span>
          </div>
          <strong className="ltr-num">{faDigits(statusCounts.APPROVED)}</strong>
          <small>نهایی‌شده و آماده گزارش</small>
        </article>

        <article className="bi-metric">
          <div className="bi-metric__head">
            <span>در انتظار بررسی</span>
            <span className="bi-metric__icon">
              <Clock size={15} />
            </span>
          </div>
          <strong className="ltr-num">{faDigits(statusCounts.SUBMITTED)}</strong>
          <small>ارسال‌شده به کارتابل سرپرست</small>
        </article>

        <article className="bi-metric">
          <div className="bi-metric__head">
            <span>در حال تکمیل</span>
            <span className="bi-metric__icon">
              <PlayCircle size={15} />
            </span>
          </div>
          <strong className="ltr-num">{faDigits(statusCounts.IN_PROGRESS)}</strong>
          <small>پیش‌نویس‌های باز ارزیاب</small>
        </article>

        <article className="bi-metric is-coral">
          <div className="bi-metric__head">
            <span>نیازمند اصلاح</span>
            <span className="bi-metric__icon">
              <AlertTriangle size={15} />
            </span>
          </div>
          <strong className="ltr-num">{faDigits(statusCounts.REVISION_REQUESTED)}</strong>
          <small>برگشت‌خورده از سرپرست</small>
        </article>
      </div>

      {/* Unified BI Filter Bar */}
      <div className="bi-filters">
        <span className="bi-filter-label">
          <Filter size={14} />
          محدوده نمایش
        </span>

        {brandOptions.length > 1 && (
          <div className="bi-scope-control">
            <label className="bi-filter-label" htmlFor="archive-brand-select">برند</label>
            <select
              id="archive-brand-select"
              className="bi-brand-select"
              value={brandFilter}
              onChange={(e) => setBrandFilter(e.target.value)}
            >
              <option value="ALL">همه برندها ({faDigits(brandOptions.length)})</option>
              {brandOptions.map((b) => (
                <option key={b} value={b}>{b}</option>
              ))}
            </select>
          </div>
        )}

        <div
          className="bi-scope-control"
          style={{ flex: 1, minWidth: 220, borderRight: '1px solid #DDE8EF', paddingRight: 10 }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 7,
              width: '100%',
              background: '#FFFFFF',
              border: '1px solid #CADDE7',
              borderRadius: 7,
              padding: '0 10px',
              minHeight: 34,
            }}
          >
            <Search size={14} color="#607586" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="جستجوی برند، شعبه، کد بازدید یا ارزیاب…"
              style={{
                border: 'none',
                outline: 'none',
                background: 'transparent',
                width: '100%',
                fontSize: 12,
                color: '#172F46',
              }}
            />
          </div>
        </div>

        <div className="bi-seg" role="group" aria-label="حالت نمایش">
          <button
            type="button"
            className={viewMode === 'table' ? 'is-on' : ''}
            onClick={() => setViewMode('table')}
            title="نمایش جدولی"
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <List size={14} />
              جدولی
            </span>
          </button>
          <button
            type="button"
            className={viewMode === 'grid' ? 'is-on' : ''}
            onClick={() => setViewMode('grid')}
            title="نمایش کارتی"
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <LayoutGrid size={14} />
              کارتی
            </span>
          </button>
        </div>
      </div>

      {/* Status Tabs (matching Business Report tabs) */}
      <nav className="bi-tabs" role="tablist" aria-label="فیلتر وضعیت">
        {(['ALL', 'APPROVED', 'SUBMITTED', 'IN_PROGRESS', 'REVISION_REQUESTED'] as const).map((status) => {
          const active = statusFilter === status;
          const count = statusCounts[status] || 0;
          return (
            <button
              key={status}
              type="button"
              role="tab"
              aria-selected={active}
              className={active ? 'is-on' : ''}
              onClick={() => setStatusFilter(status)}
            >
              <span>{status === 'ALL' ? 'همه' : STATUS_LABELS[status]}</span>
              <span
                className="ltr-num"
                style={{
                  fontSize: 11,
                  padding: '1px 7px',
                  borderRadius: 999,
                  background: active ? '#E5F1F7' : '#E5EDF2',
                  color: active ? '#207DA7' : '#536E80',
                }}
              >
                {faDigits(count)}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Content */}
      {filtered.length === 0 ? (
        <div className="bi-panel" style={{ padding: '44px 20px', textAlign: 'center', color: '#607586' }}>
          <FileText size={36} style={{ opacity: 0.45, marginBottom: 8 }} />
          <p style={{ margin: 0, fontSize: 13 }}>
            {visits.length === 0
              ? 'پس از ذخیرهٔ اولین بازدید، اینجا فهرست می‌شود.'
              : 'هیچ پرسشنامه‌ای با این فیلترها پیدا نشد.'}
          </p>
        </div>
      ) : viewMode === 'table' ? (
        <section className="bi-panel">
          <div className="biz-table-wrap" style={{ marginTop: 0 }}>
            <table className="biz-detail-table">
              <thead>
                <tr>
                  <th scope="col" className="is-start">برند / شعبه</th>
                  <th scope="col" className="is-center">وضعیت</th>
                  <th scope="col" className="is-center">پیشرفت</th>
                  <th scope="col" className="is-center">اصطکاک</th>
                  {canViewReports && <th scope="col" className="is-center">نرخ اصطکاک</th>}
                  <th scope="col" className="is-center">ارزیاب</th>
                  <th scope="col" className="is-center">تاریخ</th>
                  <th scope="col" className="is-center">عملیات</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((visit) => {
                  const progress = visitProgress(visit);
                  const frictions = visitFrictionCount(visit);
                  const style = STATUS_STYLES[visit.status] || STATUS_STYLES.IN_PROGRESS;
                  const locked = !canViewReports && (visit.status === 'SUBMITTED' || visit.status === 'APPROVED');
                  const frRate =
                    visit.status !== 'IN_PROGRESS' && canViewReports
                      ? computeStoreFrictionRate(visit.indicators, visit.responses).total.rate
                      : null;

                  return (
                    <tr key={visit.id}>
                      <td className="biz-detail-branch">
                        <div>{visit.brandName || 'بدون برند'}</div>
                        <small style={{ display: 'block', fontSize: 11.5, color: '#607586', fontWeight: 400 }}>
                          {visit.branchName || 'بدون شعبه'}
                        </small>
                      </td>
                      <td className="is-center">
                        <span
                          style={{
                            display: 'inline-block',
                            padding: '3px 9px',
                            borderRadius: 999,
                            fontSize: 11,
                            fontWeight: 700,
                            background: style.bg,
                            color: style.fg,
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {STATUS_LABELS[visit.status] || visit.status}
                        </span>
                      </td>
                      <td className="is-center">
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 7, minWidth: 92 }}>
                          <span style={{ flex: 1, height: 6, borderRadius: 999, background: '#E5EDF2', overflow: 'hidden' }}>
                            <span
                              style={{
                                display: 'block',
                                height: '100%',
                                width: `${progress.percent}%`,
                                background: progress.percent === 100 ? '#27997F' : '#2789B5',
                                borderRadius: 999,
                              }}
                            />
                          </span>
                          <span className="ltr-num" style={{ fontSize: 11.5, color: '#334E68', fontWeight: 600 }}>
                            {faDigits(progress.percent)}٪
                          </span>
                        </div>
                      </td>
                      <td className={`is-center ltr-num${frictions > 0 ? ' is-high' : ' is-muted'}`}>
                        {faDigits(frictions)}
                      </td>
                      {canViewReports && (
                        <td className={`is-center ltr-num${frRate !== null && frRate >= 0.15 ? ' is-high' : frRate === null ? ' is-muted' : ''}`}>
                          {frRate !== null ? faRatePct(frRate) : '—'}
                        </td>
                      )}
                      <td className="is-center is-muted">{visit.auditorName || '—'}</td>
                      <td className="is-center is-muted" dir="rtl" style={{ whiteSpace: 'nowrap' }}>
                        {formatDateShort(visit.startedAt)}
                      </td>
                      <td className="is-center">
                        {locked ? (
                          <span style={{ fontSize: 11.5, color: '#607586' }}>در انتظار</span>
                        ) : (
                          <div className="biz-detail-actions">
                            <button
                              type="button"
                              className="btn-secondary"
                              style={{ minHeight: 28, padding: '0 10px', fontSize: 11.5 }}
                              onClick={() => onOpenVisit(visit)}
                            >
                              {visit.status === 'IN_PROGRESS' ? 'ادامه' : 'مشاهده'}
                            </button>
                            {onEditVisit && (visit.status === 'SUBMITTED' || visit.status === 'APPROVED') && (
                              <button
                                type="button"
                                className="btn-secondary"
                                style={{ minHeight: 28, padding: '0 8px' }}
                                onClick={() => onEditVisit(visit)}
                                title="ویرایش پاسخ‌ها"
                              >
                                <Edit3 size={13} />
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      ) : (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 300px), 1fr))',
            gap: 14,
            width: '100%',
            boxSizing: 'border-box',
          }}
        >
          {filtered.map((visit) => {
            const progress = visitProgress(visit);
            const frictions = visitFrictionCount(visit);
            const style = STATUS_STYLES[visit.status] || STATUS_STYLES.IN_PROGRESS;
            const locked = !canViewReports && (visit.status === 'SUBMITTED' || visit.status === 'APPROVED');
            const frRate =
              visit.status !== 'IN_PROGRESS' && canViewReports
                ? computeStoreFrictionRate(visit.indicators, visit.responses).total.rate
                : null;

            return (
              <article
                key={visit.id}
                className="bi-panel"
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  overflow: 'hidden',
                  borderTop: `3px solid ${style.accent}`,
                  minWidth: 0,
                  boxSizing: 'border-box',
                }}
              >
                <div style={{ padding: '14px 16px 12px', display: 'flex', flexDirection: 'column', gap: 12, flex: 1 }}>
                  {/* Header: sector thumbnail + brand/branch + status pill */}
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, minWidth: 0 }}>
                    <img
                      src={visitPhoto(visit)}
                      alt=""
                      style={{
                        width: 42,
                        height: 42,
                        borderRadius: 10,
                        objectFit: 'cover',
                        flexShrink: 0,
                        border: '1px solid #D9E5EC',
                      }}
                    />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <h3
                        style={{
                          margin: 0,
                          fontSize: 14.5,
                          fontWeight: 800,
                          color: '#172F46',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          unicodeBidi: 'plaintext',
                          textAlign: 'right',
                        }}
                      >
                        {visit.brandName || 'بدون برند'}
                      </h3>
                      <p
                        style={{
                          margin: '2px 0 0',
                          fontSize: 12,
                          color: '#607586',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          unicodeBidi: 'plaintext',
                          textAlign: 'right',
                        }}
                      >
                        {visit.branchName || 'بدون شعبه'}
                      </p>
                    </div>
                    <span
                      style={{
                        padding: '3px 8px',
                        borderRadius: 999,
                        fontSize: 10.5,
                        fontWeight: 700,
                        background: style.bg,
                        color: style.fg,
                        whiteSpace: 'nowrap',
                        flexShrink: 0,
                      }}
                    >
                      {STATUS_LABELS[visit.status] || visit.status}
                    </span>
                  </div>

                  {/* Clean meta row */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11.5, color: '#607586', gap: 8 }}>
                    <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', unicodeBidi: 'plaintext' }}>
                      {visit.auditorName || '—'}
                    </span>
                    <span dir="rtl" style={{ whiteSpace: 'nowrap', flexShrink: 0 }}>
                      {formatDateShort(visit.startedAt)}
                    </span>
                  </div>

                  {/* Structured stats bar */}
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: frRate !== null ? '1fr 1fr 1fr' : '1fr 1fr',
                      gap: 6,
                      background: '#F3F8FB',
                      border: '1px solid #E1EBF2',
                      borderRadius: 9,
                      padding: '8px 10px',
                      textAlign: 'center',
                    }}
                  >
                    <div>
                      <div style={{ fontSize: 10, color: '#607586' }}>پیشرفت</div>
                      <div className="ltr-num" style={{ fontSize: 13, fontWeight: 800, color: '#172F46' }}>
                        {faDigits(progress.percent)}٪
                      </div>
                    </div>
                    <div>
                      <div style={{ fontSize: 10, color: '#607586' }}>اصطکاک</div>
                      <div className="ltr-num" style={{ fontSize: 13, fontWeight: 800, color: frictions > 0 ? '#C86552' : '#172F46' }}>
                        {faDigits(frictions)}
                      </div>
                    </div>
                    {frRate !== null && (
                      <div>
                        <div style={{ fontSize: 10, color: '#607586' }}>نرخ</div>
                        <div className="ltr-num" style={{ fontSize: 13, fontWeight: 800, color: frRate >= 0.15 ? '#C86552' : '#27997F' }}>
                          {faRatePct(frRate)}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Progress line */}
                  <div>
                    <div style={{ height: 5, borderRadius: 999, background: '#E5EDF2', overflow: 'hidden' }}>
                      <div
                        style={{
                          height: '100%',
                          width: `${progress.percent}%`,
                          background: progress.percent === 100 ? '#27997F' : '#2789B5',
                          borderRadius: 999,
                        }}
                      />
                    </div>
                    <div style={{ fontSize: 10.5, color: '#607586', marginTop: 4, textAlign: 'right' }}>
                      {faDigits(progress.answered)} از {faDigits(progress.total)} سؤال
                    </div>
                  </div>

                  {/* Actions */}
                  {locked ? (
                    <span style={{ fontSize: 11.5, color: '#607586', textAlign: 'center', padding: '6px 0', marginTop: 'auto' }}>
                      {visit.status === 'SUBMITTED' ? 'در انتظار بررسی سرپرست' : 'تأیید شد'}
                    </span>
                  ) : (
                    <div style={{ display: 'flex', gap: 8, marginTop: 'auto' }}>
                      <button
                        type="button"
                        className={visit.status === 'IN_PROGRESS' ? 'btn-primary bi-btn-primary' : 'btn-secondary'}
                        style={{ flex: 1, minHeight: 33, fontSize: 12, justifyContent: 'center' }}
                        onClick={() => onOpenVisit(visit)}
                      >
                        {visit.status === 'IN_PROGRESS' ? 'ادامهٔ تکمیل' : 'مشاهده'}
                      </button>
                      {onEditVisit && (visit.status === 'SUBMITTED' || visit.status === 'APPROVED') && (
                        <button
                          type="button"
                          className="btn-secondary"
                          style={{ minHeight: 33, padding: '0 10px' }}
                          onClick={() => onEditVisit(visit)}
                          title="ویرایش پاسخ‌ها"
                        >
                          <Edit3 size={14} />
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
