import React, { useEffect, useMemo, useState } from 'react';
import { VisitSession, VisitStatus } from '../types';
import { visitProgress, visitFrictionCount } from '../services/visitService';
import { computeStoreFrictionRate } from '../engine/frModel';
import { faDigits } from '../utils/format';
import {
  Archive,
  Search,
  RefreshCw,
  FileText,
  PlayCircle,
  AlertTriangle,
  CheckCircle2,
  Clock,
  CloudOff,
  Edit3,
  LayoutGrid,
  List,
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
  SUBMITTED: 'ارسال‌شده برای بررسی',
  APPROVED: 'تأییدشده',
  REVISION_REQUESTED: 'نیازمند اصلاح',
};

const STATUS_STYLES: Record<VisitStatus, { bg: string; fg: string }> = {
  IN_PROGRESS: { bg: 'var(--friction-low-bg)', fg: 'var(--friction-low)' },
  SUBMITTED: { bg: 'var(--theme-callout-obs-bg)', fg: 'var(--rs-color-brand-cyan)' },
  APPROVED: { bg: 'var(--friction-clean-bg)', fg: 'var(--friction-clean)' },
  REVISION_REQUESTED: { bg: 'var(--friction-high-bg)', fg: 'var(--friction-high)' },
};

function formatDate(value?: string): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('fa-IR', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * Lists every questionnaire saved on the server, so a completed visit can be
 * found and reopened later. Without this the sessions were written to the
 * backend but had no way back into the app.
 */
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
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');

  const brandOptions = useMemo(() => {
    const names = new Set<string>();
    visits.forEach((v) => {
      if (v.brandName?.trim()) names.add(v.brandName.trim());
    });
    return [...names].sort((a, b) => a.localeCompare(b, 'fa'));
  }, [visits]);

  const statusCounts = useMemo(() => {
    const counts: Record<string, number> = {
      ALL: visits.length,
      IN_PROGRESS: 0,
      SUBMITTED: 0,
      APPROVED: 0,
      REVISION_REQUESTED: 0,
    };
    visits.forEach((v) => {
      counts[v.status] = (counts[v.status] || 0) + 1;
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
    <div className="visit-archive bi-archive">
      <header className="bi-reporthead" style={{ padding: '4px 2px 4px', marginBottom: 14 }}>
        <div>
          <h1 style={{ fontSize: 22, fontWeight: 800, color: '#172F46', margin: 0 }}>بایگانی پرسشنامه‌ها</h1>
          <p style={{ marginTop: 3, fontSize: 12, color: '#607586' }}>
            {visits.length > 0
              ? `${faDigits(visits.length)} پرسشنامه ذخیره‌شده روی سرور`
              : 'هنوز پرسشنامه‌ای روی سرور ذخیره نشده است'}
          </p>
        </div>
        <button type="button" className="btn-secondary" onClick={onRefresh} disabled={isLoading} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 36, fontSize: 12 }}>
          <RefreshCw size={15} className={isLoading ? 'spinning' : ''} />
          <span>{isLoading ? 'در حال بارگذاری…' : 'بارگذاری مجدد'}</span>
        </button>
      </header>

      {loadError && (
        <div className="archive-banner archive-banner-error">
          <CloudOff size={18} />
          <div>
            <strong>ارتباط با سرور برقرار نشد.</strong>
            <span>
              {' '}
              پرسشنامهٔ در حال تکمیل روی همین دستگاه محفوظ است و به‌محض برقراری ارتباط ارسال می‌شود.
            </span>
          </div>
        </div>
      )}

      <div className="archive-toolbar">
        <div className="archive-search">
          <Search size={16} />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="جستجو بر اساس برند، شعبه، کد بازدید یا ارزیاب…"
          />
        </div>
        {brandOptions.length > 1 && (
          <select
            className="archive-brand-select"
            value={brandFilter}
            onChange={(e) => setBrandFilter(e.target.value)}
            aria-label="فیلتر بر اساس برند"
          >
            <option value="ALL">همه برندها ({faDigits(brandOptions.length)})</option>
            {brandOptions.map((b) => (
              <option key={b} value={b}>{b}</option>
            ))}
          </select>
        )}
        <div className="archive-filters">
          {(['ALL', 'IN_PROGRESS', 'SUBMITTED', 'APPROVED', 'REVISION_REQUESTED'] as const).map(
            (status) => (
              <button
                key={status}
                type="button"
                className={`archive-chip ${statusFilter === status ? 'active' : ''}`}
                onClick={() => setStatusFilter(status)}
              >
                {status === 'ALL' ? 'همه' : STATUS_LABELS[status]}
                <span className="archive-chip-count">{faDigits(statusCounts[status] || 0)}</span>
              </button>
            )
          )}
        </div>
        <div className="archive-view-toggle" role="group" aria-label="حالت نمایش">
          <button
            type="button"
            className={`archive-view-btn ${viewMode === 'grid' ? 'active' : ''}`}
            onClick={() => setViewMode('grid')}
            title="نمایش کارتی"
            aria-label="نمایش کارتی"
          >
            <LayoutGrid size={16} />
          </button>
          <button
            type="button"
            className={`archive-view-btn ${viewMode === 'table' ? 'active' : ''}`}
            onClick={() => setViewMode('table')}
            title="نمایش جدولی"
            aria-label="نمایش جدولی"
          >
            <List size={16} />
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="archive-empty">
          <FileText size={40} />
          <p>
            {visits.length === 0
              ? 'پس از ذخیرهٔ اولین بازدید، اینجا فهرست می‌شود.'
              : 'هیچ پرسشنامه‌ای با این فیلترها پیدا نشد.'}
          </p>
        </div>
      ) : viewMode === 'table' ? (
        <div className="archive-table-wrap">
          <table className="archive-table">
            <thead>
              <tr>
                <th>برند</th>
                <th>شعبه</th>
                <th>وضعیت</th>
                <th>پیشرفت</th>
                <th>اصطکاک</th>
                <th>تاریخ</th>
                <th>عملیات</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((visit) => {
                const progress = visitProgress(visit);
                const frictions = visitFrictionCount(visit);
                const style = STATUS_STYLES[visit.status] || STATUS_STYLES.IN_PROGRESS;
                const locked = !canViewReports && (visit.status === 'SUBMITTED' || visit.status === 'APPROVED');
                return (
                  <tr key={visit.id}>
                    <td><strong>{visit.brandName || 'بدون برند'}</strong></td>
                    <td>{visit.branchName || 'بدون شعبه'}</td>
                    <td>
                      <span className="archive-status" style={{ background: style.bg, color: style.fg }}>
                        {STATUS_LABELS[visit.status] || visit.status}
                      </span>
                    </td>
                    <td>{faDigits(progress.percent)}٪</td>
                    <td>{faDigits(frictions)}</td>
                    <td style={{ whiteSpace: 'nowrap', fontSize: 12, color: 'var(--rd-muted)' }}>
                      {formatDate(visit.startedAt)}
                    </td>
                    <td>
                      {locked ? (
                        <span style={{ fontSize: 12, color: 'var(--rd-muted)' }}>در انتظار</span>
                      ) : (
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button type="button" className="archive-open" style={{ padding: '4px 10px', minHeight: 30 }} onClick={() => onOpenVisit(visit)}>
                            {visit.status === 'IN_PROGRESS' ? 'ادامه' : 'مشاهده'}
                          </button>
                          {onEditVisit && (visit.status === 'SUBMITTED' || visit.status === 'APPROVED') && (
                            <button type="button" className="archive-open" style={{ padding: '4px 8px', minHeight: 30 }} onClick={() => onEditVisit(visit)} title="ویرایش پاسخ‌ها">
                              <Edit3 size={14} />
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
      ) : (
        <div className="archive-grid">
          {filtered.map((visit) => {
            const progress = visitProgress(visit);
            const frictions = visitFrictionCount(visit);
            const style = STATUS_STYLES[visit.status] || STATUS_STYLES.IN_PROGRESS;

            return (
              <article key={visit.id} className="archive-card">
                <div className="archive-card-head">
                  <div>
                    <h3>{visit.brandName || 'بدون برند'}</h3>
                    <p>{visit.branchName || 'بدون شعبه'}</p>
                  </div>
                  <span
                    className="archive-status"
                    style={{ background: style.bg, color: style.fg }}
                  >
                    {STATUS_LABELS[visit.status] || visit.status}
                  </span>
                </div>

                <div className="archive-meta">
                  <span>
                    <span className="ic-inline" data-tone="sky"><Clock size={14} /></span>
                    {formatDate(visit.startedAt)}
                  </span>
                  {visit.auditorName && <span>ارزیاب: {visit.auditorName}</span>}
                  {visit.visitCode && (
                    <span>
                      کد: <code className="ltr-code">{visit.visitCode}</code>
                    </span>
                  )}
                </div>

                <div className="archive-progress">
                  <div className="archive-progress-bar">
                    <div style={{ width: `${progress.percent}%` }} />
                  </div>
                  <span>
                    {progress.answered} از {progress.total} سؤال ({progress.percent}%)
                  </span>
                </div>

                <div className="archive-stats">
                  <span className="archive-stat">
                    <span className="ic-inline" data-tone={frictions > 0 ? 'rose' : 'emerald'}>
                      <AlertTriangle size={14} />
                    </span>
                    {faDigits(frictions)} اصطکاک
                  </span>
                  {visit.status !== 'IN_PROGRESS' && canViewReports && (
                    <span className="archive-stat">
                      <span className="ic-inline" data-tone="blue">
                        <CheckCircle2 size={14} />
                      </span>
                      نرخ اصطکاک ٪{faDigits(Math.round(computeStoreFrictionRate(visit.indicators, visit.responses).total.rate * 100))}
                    </span>
                  )}
                </div>

                {!canViewReports && (visit.status === 'SUBMITTED' || visit.status === 'APPROVED') ? (
                  <span className="archive-locked">
                    {visit.status === 'SUBMITTED' ? 'ارسال شد؛ در انتظار بررسی سرپرست' : 'تأیید شد'}
                  </span>
                ) : (
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button type="button" className="archive-open" onClick={() => onOpenVisit(visit)} style={{ flex: 1 }}>
                      <span className="ic-inline" data-tone={visit.status === 'IN_PROGRESS' ? 'emerald' : 'blue'}>
                        <PlayCircle size={16} />
                      </span>
                      {visit.status === 'IN_PROGRESS'
                        ? 'ادامهٔ تکمیل'
                        : visit.status === 'REVISION_REQUESTED' && !canViewReports
                          ? 'اصلاح پرسشنامه'
                          : 'مشاهدهٔ پرسشنامه'}
                    </button>
                    {onEditVisit && (visit.status === 'SUBMITTED' || visit.status === 'APPROVED') && (
                      <button
                        type="button"
                        className="archive-open"
                        onClick={() => onEditVisit(visit)}
                        title="بازگشایی برای ویرایش پاسخ‌ها و حذف یا تغییر اصطکاک‌ها"
                        style={{ flex: '0 0 auto', paddingInline: 12 }}
                      >
                        <span className="ic-inline" data-tone="amber">
                          <Edit3 size={15} />
                        </span>
                        ویرایش پاسخ‌ها
                      </button>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
