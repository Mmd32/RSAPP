import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Award,
  BarChart3,
  Building2,
  CheckCircle,
  ChevronDown,
  ChevronLeft,
  Download,
  Filter,
  Grid3X3,
  Layers,
  ListChecks,
  Plus,
  Store,
  TrendingUp,
} from 'lucide-react';
import type { VisitSession } from '../types';
import type { Brand } from '../services/brandService';
import {
  computeBrandFrictionRates,
  computeFrictionRate,
  computeStoreFrictionRate,
  isFinishedVisit,
  latestVisitPerBranch,
  nameKey,
} from '../engine/frModel';
import { BusinessDetail } from './BusinessDetail';
import {
  TopTopicsByCountSection,
  TopTopicsSection,
  ZoneRadar,
  ZONE_ORDER,
  faRate,
} from './FrictionRateReport';
import { faDigits, groupLabel } from '../utils/format';
import { showToast } from './ui/Toast';

type BiTab = 'overview' | 'branches' | 'topics' | 'records';

interface BusinessReportViewProps {
  /** Visits with brand and branch names as they are today (renames and merges applied). */
  visits: VisitSession[];
  brands?: Brand[];
  isLoading?: boolean;
  onOpenVisit?: (visit: VisitSession) => void;
  onNewVisit?: (brandName: string, branchName: string) => void;
}

/** Smooth heatmap tint from calm mint-gray (0%) through warm peach to coral (maxRate). */
function heatStyle(rate: number, maxRate: number): React.CSSProperties {
  const denom = Math.max(0.2, maxRate);
  const t = Math.max(0, Math.min(1, rate / denom));
  if (t <= 0.01) return { background: '#EFF6F4', color: '#2E6254' };
  if (t < 0.5) {
    const p = t * 2;
    const r = Math.round(239 + (240 - 239) * p);
    const g = Math.round(246 + (216 - 246) * p);
    const b = Math.round(244 + (200 - 244) * p);
    return { background: `rgb(${r},${g},${b})`, color: '#4B4036' };
  }
  const p = (t - 0.5) * 2;
  const r = Math.round(240 + (210 - 240) * p);
  const g = Math.round(216 + (124 - 216) * p);
  const b = Math.round(200 + (102 - 200) * p);
  return { background: `rgb(${r},${g},${b})`, color: p > 0.55 ? '#FFFFFF' : '#5E2E24' };
}

export const BusinessReportView: React.FC<BusinessReportViewProps> = ({
  visits,
  brands: registry = [],
  isLoading,
  onOpenVisit,
  onNewVisit,
}) => {
  const [tab, setTab] = useState<BiTab>('overview');
  // Default to radar/spider chart on the overview tab as requested.
  const [zoneChartMode, setZoneChartMode] = useState<'radar' | 'bars'>('radar');
  const [branchMenuOpen, setBranchMenuOpen] = useState(false);
  const [showMergePanel, setShowMergePanel] = useState(false);
  const branchMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (branchMenuRef.current && !branchMenuRef.current.contains(e.target as Node)) {
        setBranchMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  // One entry per brand, however it was spelled.
  const brands = useMemo(() => {
    const groups = new Map<string, { spellings: Map<string, number>; branches: Set<string> }>();
    for (const v of visits.filter(isFinishedVisit)) {
      const key = nameKey(v.brandName);
      if (!groups.has(key)) groups.set(key, { spellings: new Map(), branches: new Set() });
      const g = groups.get(key)!;
      g.spellings.set(v.brandName, (g.spellings.get(v.brandName) || 0) + 1);
      g.branches.add(nameKey(v.branchName));
    }
    return [...groups.entries()]
      .map(([key, g]) => ({
        key,
        name: [...g.spellings.entries()].sort((a, b) => b[1] - a[1])[0][0].trim(),
        branches: g.branches.size,
      }))
      .sort((a, b) => b.branches - a.branches || a.name.localeCompare(b.name, 'fa'));
  }, [visits]);

  const [brandKey, setBrandKey] = useState('');
  const [merged, setMerged] = useState<string[]>([]);
  const [exporting, setExporting] = useState(false);
  const [deckLink, setDeckLink] = useState<{ url: string; name: string } | null>(null);

  useEffect(() => {
    if (!brands.some((b) => b.key === brandKey)) setBrandKey(brands[0]?.key || '');
  }, [brands, brandKey]);
  useEffect(
    () => setMerged((m) => m.filter((k) => k !== brandKey && brands.some((b) => b.key === k))),
    [brands, brandKey]
  );

  const main = brands.find((b) => b.key === brandKey);
  const brand = main?.name || '';
  const included = useMemo(
    () => brands.filter((b) => b.key === brandKey || merged.includes(b.key)),
    [brands, brandKey, merged]
  );
  const names = useMemo(() => included.map((b) => b.name), [included]);

  const allLatest = useMemo(() => (names.length ? latestVisitPerBranch(names, visits) : []), [names, visits]);
  const [skipped, setSkipped] = useState<string[]>([]);
  useEffect(() => setSkipped([]), [brandKey, merged.join('|')]);

  const picked = useMemo(
    () => new Set(allLatest.map((v) => nameKey(v.branchName)).filter((k) => !skipped.includes(k))),
    [allLatest, skipped]
  );
  const latest = useMemo(() => allLatest.filter((v) => picked.has(nameKey(v.branchName))), [allLatest, picked]);
  const pickedVisits = useMemo(() => visits.filter((v) => picked.has(nameKey(v.branchName))), [visits, picked]);
  const business = useMemo(() => computeFrictionRate(latest), [latest]);
  const branches = useMemo(
    () => (names.length ? computeBrandFrictionRates(names, pickedVisits) : []),
    [names, pickedVisits]
  );
  const detail = useMemo(
    () =>
      latest
        .map((v) => ({ visit: v, rate: computeStoreFrictionRate(v.indicators, v.responses) }))
        .sort((a, b) => b.rate.total.rate - a.rate.total.rate),
    [latest]
  );
  const withoutVisits = registry.filter((b) => b.isActive && !brands.some((x) => x.key === nameKey(b.name)));
  const others = brands.filter((b) => b.key !== brandKey);

  const assessableTotal = Math.max(0, business.total.indicators - business.total.notApplicable);
  const sortedZones = useMemo(
    () => [...business.zones].sort((a, b) => ZONE_ORDER.indexOf(a.group) - ZONE_ORDER.indexOf(b.group)),
    [business.zones]
  );
  const heatMax = useMemo(() => {
    let m = 0.2;
    for (const d of detail) {
      for (const z of d.rate.zones) if (z.rate > m) m = z.rate;
    }
    return Math.min(1, Math.ceil(m * 10 - 1e-9) / 10);
  }, [detail]);

  const branchBarMax = useMemo(() => {
    const m = Math.max(0.1, business.total.rate, ...branches.map((b) => b.rate));
    return Math.min(1, Math.ceil(m * 10 - 1e-9) / 10);
  }, [branches, business.total.rate]);

  const zoneBarMax = useMemo(() => {
    const m = Math.max(0.1, ...sortedZones.map((z) => z.rate));
    return Math.min(1, Math.ceil(m * 10 - 1e-9) / 10);
  }, [sortedZones]);

  const bestBranch = detail.length ? detail[detail.length - 1] : null;
  const worstBranch = detail.length ? detail[0] : null;
  const worstZone = useMemo(
    () => (sortedZones.length ? [...sortedZones].sort((a, b) => b.rate - a.rate)[0] : null),
    [sortedZones]
  );

  const renderHeatmap = () => (
    <div className="bi-heatwrap">
      <table className="bi-heat">
        <thead>
          <tr>
            <th>شعبه</th>
            {ZONE_ORDER.map((z) => (
              <th key={z}>{groupLabel(z)}</th>
            ))}
            <th>کل</th>
          </tr>
        </thead>
        <tbody>
          {detail.map(({ visit, rate }) => {
            const byZone = new Map(rate.zones.map((z) => [z.group, z]));
            return (
              <tr key={visit.id}>
                <td>
                  <strong>{visit.branchName}</strong>
                  <small>{new Date(visit.completedAt || visit.startedAt).toLocaleDateString('fa-IR')}</small>
                </td>
                {ZONE_ORDER.map((z) => {
                  const zr = byZone.get(z);
                  return (
                    <td key={z} className="ltr-num" style={zr ? heatStyle(zr.rate, heatMax) : undefined}>
                      {zr ? faRate(zr.rate) : '—'}
                    </td>
                  );
                })}
                <td className="ltr-num bi-heat-total">{faRate(rate.total.rate)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <div className="bi-heat-legend">
        <span className="bi-heat-info">شدت رنگ بر اساس نرخ مشاهده‌شده است.</span>
        <span className="ltr-num">{faRate(0)}</span>
        <span className="bi-heat-gradient" aria-hidden="true" />
        <span className="ltr-num">{faRate(heatMax)}</span>
      </div>
    </div>
  );

  return (
    <div className="page bi-page">
      {/* Header */}
      <header className="bi-reporthead">
        <div className="bi-headingline">
          <span className="bi-brandtile">
            <Building2 size={20} />
          </span>
          <div>
            <h1>{brand ? `${brand} — گزارش کل کسب‌وکار` : 'گزارش کل کسب‌وکار'}</h1>
            <p>بر اساس آخرین پرسشنامه ارسال‌شده یا تأییدشده هر شعبه</p>
          </div>
        </div>
        {brands.length > 0 && (
          <button
            type="button"
            className="btn-primary bi-btn-primary"
            disabled={exporting || !latest.length}
            onClick={async () => {
              setExporting(true);
              try {
                const { buildBusinessDeck, saveDeck } = await import('../services/pptxReport');
                const deck = await buildBusinessDeck(names, pickedVisits);
                if (!deck) {
                  showToast('برای این کسب‌وکار پرسشنامه‌ی ارسال‌شده یا تأییدشده‌ای نیست.', 'info');
                } else {
                  setDeckLink((old) => {
                    if (old) URL.revokeObjectURL(old.url);
                    return { url: saveDeck(deck), name: deck.fileName };
                  });
                  showToast('گزارش پاورپوینت با موفقیت ساخته و دانلود شد.', 'success');
                }
              } catch (err) {
                console.error('PowerPoint export failed:', err);
                showToast('ساخت پاورپوینت انجام نشد. دوباره تلاش کنید.', 'error');
              } finally {
                setExporting(false);
              }
            }}
          >
            <Download size={15} />
            <span>{exporting ? 'در حال ساخت…' : 'دانلود پاورپوینت'}</span>
          </button>
        )}
      </header>

      {deckLink && (
        <div className="bi-deck-banner">
          <span>فایل پاورپوینت آماده است. اگر دانلود به‌صورت خودکار شروع نشد از دکمهٔ روبه‌رو استفاده کنید.</span>
          <a className="btn-secondary" href={deckLink.url} download={deckLink.name} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Download size={14} />
            <span>دریافت فایل</span>
          </a>
        </div>
      )}

      {/* Filter / Scope Bar */}
      {brands.length > 0 && (
        <div className="bi-filters">
          <span className="bi-filter-label">
            <Filter size={14} />
            محدوده گزارش
          </span>

          <div className="bi-scope-control">
            <label className="bi-filter-label" htmlFor="bi-brand-select">
              برند
            </label>
            <select
              id="bi-brand-select"
              className="bi-brand-select"
              value={brandKey}
              onChange={(e) => setBrandKey(e.target.value)}
            >
              {brands.map((b) => (
                <option key={b.key} value={b.key}>
                  {b.name} ({faDigits(b.branches)})
                </option>
              ))}
            </select>
          </div>

          {allLatest.length > 1 && (
            <div className="bi-scope-control" ref={branchMenuRef}>
              <button
                type="button"
                className="bi-filter-btn"
                onClick={() => setBranchMenuOpen((o) => !o)}
              >
                <span>
                  {faDigits(latest.length)} از {faDigits(allLatest.length)} شعبه
                </span>
                <ChevronDown size={14} />
              </button>
              {branchMenuOpen && (
                <div className="bi-scope-menu">
                  <div className="bi-scope-menu__head">
                    <b>انتخاب شعبه</b>
                    <button
                      type="button"
                      className="bi-link-btn"
                      onClick={() => setSkipped([])}
                      disabled={!skipped.length}
                    >
                      انتخاب همه
                    </button>
                  </div>
                  {allLatest.map((v) => {
                    const key = nameKey(v.branchName);
                    const on = picked.has(key);
                    return (
                      <label key={v.id} className="bi-scope-option">
                        <input
                          type="checkbox"
                          checked={on}
                          onChange={(e) =>
                            setSkipped((s) => (e.target.checked ? s.filter((k) => k !== key) : [...s, key]))
                          }
                        />
                        <span>{v.branchName}</span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          <div className="bi-chips">
            {latest.slice(0, 6).map((v) => (
              <span key={v.id} className="bi-chip">
                <Store size={12} />
                {v.branchName}
              </span>
            ))}
            {latest.length > 6 && (
              <span className="bi-chip">+{faDigits(latest.length - 6)} شعبه دیگر</span>
            )}
          </div>

          {others.length > 0 && (
            <button
              type="button"
              className="bi-add-brand"
              onClick={() => setShowMergePanel((v) => !v)}
            >
              <Plus size={14} />
              <span>
                افزودن برند{merged.length ? ` (${faDigits(merged.length)})` : ''}
              </span>
            </button>
          )}
        </div>
      )}

      {showMergePanel && others.length > 0 && (
        <div className="bi-panel bi-merge-panel">
          <div className="bi-panel-head">
            <div>
              <h2>ادغام برندهای دیگر در این گزارش</h2>
              <small>اگر شعب یک مجموعه با نام‌های متفاوت ثبت شده‌اند، آن‌ها را انتخاب کنید تا در یک گزارش تجمیعی بیایند.</small>
            </div>
          </div>
          <div className="bi-pill-list">
            {others.map((b) => {
              const on = merged.includes(b.key);
              return (
                <label key={b.key} className={`biz-pill${on ? ' is-on' : ''}`}>
                  <input
                    type="checkbox"
                    checked={on}
                    onChange={(e) =>
                      setMerged((m) => (e.target.checked ? [...m, b.key] : m.filter((k) => k !== b.key)))
                    }
                  />
                  <span>{b.name}</span>
                  <span className="biz-pill__date">{faDigits(b.branches)} شعبه</span>
                </label>
              );
            })}
          </div>
        </div>
      )}

      {!brands.length ? (
        <div className="bi-panel">
          <p className="fr-card__empty">
            {isLoading
              ? 'در حال بارگذاری…'
              : 'هنوز هیچ پرسشنامه‌ی ارسال‌شده‌ای نیست. گزارش کل کسب‌وکار پس از ثبت بازدید شعب ساخته می‌شود.'}
          </p>
        </div>
      ) : business.total.indicators ? (
        <>
          {/* Tab Switcher */}
          <nav className="bi-tabs" role="tablist" aria-label="بخش‌های گزارش">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'overview'}
              className={tab === 'overview' ? 'is-on' : ''}
              onClick={() => setTab('overview')}
            >
              <Grid3X3 size={15} />
              <span>نمای مدیریتی</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'branches'}
              className={tab === 'branches' ? 'is-on' : ''}
              onClick={() => setTab('branches')}
            >
              <Store size={15} />
              <span>مقایسه و جزئیات شعب</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'topics'}
              className={tab === 'topics' ? 'is-on' : ''}
              onClick={() => setTab('topics')}
            >
              <BarChart3 size={15} />
              <span>تحلیل ناحیه‌ها و موضوع‌ها</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'records'}
              className={tab === 'records' ? 'is-on' : ''}
              onClick={() => setTab('records')}
            >
              <ListChecks size={15} />
              <span>شاخص‌های مشترک</span>
            </button>
          </nav>

          {/* OVERVIEW TAB */}
          {tab === 'overview' && (
            <section className="bi-section">
              {/* 5 KPI cards */}
              <div className="bi-metrics">
                <article className="bi-metric is-hero">
                  <div className="bi-metric__head">
                    <span>نرخ اصطکاک کل</span>
                    <span className="bi-metric__icon">
                      <TrendingUp size={15} />
                    </span>
                  </div>
                  <strong className="ltr-num">{faRate(business.total.rate)}</strong>
                  <small>
                    {faDigits(business.total.frictions)} اصطکاک از {faDigits(assessableTotal)} شاخص قابل ارزیابی
                  </small>
                </article>

                <article className="bi-metric">
                  <div className="bi-metric__head">
                    <span>شعب در گزارش</span>
                    <span className="bi-metric__icon">
                      <Store size={15} />
                    </span>
                  </div>
                  <strong className="ltr-num">{faDigits(latest.length)}</strong>
                  <small>از {faDigits(allLatest.length)} شعبهٔ دارای ارزیابی نهایی</small>
                </article>

                <article className="bi-metric">
                  <div className="bi-metric__head">
                    <span>شاخص‌های ارزیابی‌شده</span>
                    <span className="bi-metric__icon">
                      <CheckCircle size={15} />
                    </span>
                  </div>
                  <strong className="ltr-num">{faDigits(business.total.indicators)}</strong>
                  <small>مجموع آخرین ارزیابی‌های منتخب</small>
                </article>

                <article className="bi-metric">
                  <div className="bi-metric__head">
                    <span>شاخص‌های قابل ارزیابی</span>
                    <span className="bi-metric__icon">
                      <Layers size={15} />
                    </span>
                  </div>
                  <strong className="ltr-num">{faDigits(assessableTotal)}</strong>
                  <small>{faDigits(business.total.notApplicable)} مورد N/A خارج از مخرج</small>
                </article>

                <article className="bi-metric is-coral">
                  <div className="bi-metric__head">
                    <span>اصطکاک‌های ثبت‌شده</span>
                    <span className="bi-metric__icon">
                      <AlertTriangle size={15} />
                    </span>
                  </div>
                  <strong className="ltr-num">{faDigits(business.total.frictions)}</strong>
                  <small>مجموع FR در شعب منتخب</small>
                </article>
              </div>

              {/* 2-column charts: Branch bars + 5-zone Radar/Bars */}
              <div className="bi-two">
                <section className="bi-panel">
                  <div className="bi-panel-head">
                    <div>
                      <h2>مقایسه نرخ اصطکاک شعب</h2>
                      <small>مرتب‌شده بر اساس نرخ؛ کمتر بهتر است</small>
                    </div>
                    <button type="button" className="bi-link-btn" onClick={() => setTab('branches')}>
                      <span>جزئیات شعب</span>
                      <ChevronLeft size={14} />
                    </button>
                  </div>
                  <div className="bi-chartbody">
                    <div className="bi-axis">
                      <span>{faRate(0)}</span>
                      <span>{faRate(branchBarMax / 2)}</span>
                      <span>{faRate(branchBarMax)}</span>
                    </div>
                    {branches.map((b) => {
                      const pct = Math.min(100, (b.rate / branchBarMax) * 100);
                      const benchPct = Math.min(100, (business.total.rate / branchBarMax) * 100);
                      return (
                        <div key={b.key} className="bi-bargrid">
                          <div className="bi-barlabel">
                            {b.branchName}
                            <span className="bi-barsub">
                              {faDigits(b.frictions)} از {faDigits(Math.max(0, b.indicators - b.notApplicable))}
                            </span>
                          </div>
                          <div className="bi-bartrack">
                            <div
                              className="bi-barfill"
                              style={{
                                width: `${b.rate > 0 ? Math.max(pct, 2) : 0}%`,
                                background: b.rate >= business.total.rate ? '#C86552' : '#4297BA',
                              }}
                            />
                            <span
                              className="bi-benchline"
                              style={{ right: `${benchPct}%` }}
                              title={`میانگین کل کسب‌وکار: ${faRate(business.total.rate)}`}
                            />
                          </div>
                          <div className="bi-barvalue ltr-num">{faRate(b.rate)}</div>
                        </div>
                      );
                    })}
                    <div className="bi-legendline">
                      <span className="bi-dashline" />
                      <span>میانگین کل کسب‌وکار: {faRate(business.total.rate)}</span>
                    </div>
                  </div>
                </section>

                <section className="bi-panel">
                  <div className="bi-panel-head">
                    <div>
                      <h2>نرخ اصطکاک پنج ناحیه</h2>
                      <small>نرخ = FR ÷ شاخص‌های قابل ارزیابی</small>
                    </div>
                    <div className="bi-seg" role="tablist" aria-label="نوع نمودار">
                      <button
                        type="button"
                        role="tab"
                        aria-selected={zoneChartMode === 'radar'}
                        className={zoneChartMode === 'radar' ? 'is-on' : ''}
                        onClick={() => setZoneChartMode('radar')}
                      >
                        رادار
                      </button>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={zoneChartMode === 'bars'}
                        className={zoneChartMode === 'bars' ? 'is-on' : ''}
                        onClick={() => setZoneChartMode('bars')}
                      >
                        میله‌ای
                      </button>
                    </div>
                  </div>
                  <div className="bi-chartbody">
                    {zoneChartMode === 'radar' && sortedZones.length >= 3 ? (
                      <div className="bi-radar-wrap">
                        <ZoneRadar zones={sortedZones} />
                      </div>
                    ) : (
                      <>
                        <div className="bi-axis">
                          <span>{faRate(0)}</span>
                          <span>{faRate(zoneBarMax / 2)}</span>
                          <span>{faRate(zoneBarMax)}</span>
                        </div>
                        {sortedZones.map((z) => {
                          const pct = Math.min(100, (z.rate / zoneBarMax) * 100);
                          return (
                            <div key={z.key} className="bi-bargrid">
                              <div className="bi-barlabel">
                                {groupLabel(z.group)}
                                <span className="bi-barsub">{z.group}</span>
                              </div>
                              <div className="bi-bartrack">
                                <div
                                  className="bi-barfill"
                                  style={{
                                    width: `${z.rate > 0 ? Math.max(pct, 2) : 0}%`,
                                    background: z.rate >= 0.15 ? '#C86552' : '#4297BA',
                                  }}
                                />
                              </div>
                              <div className="bi-barvalue ltr-num">{faRate(z.rate)}</div>
                            </div>
                          );
                        })}
                      </>
                    )}
                  </div>
                </section>
              </div>

              {/* Heatmap */}
              <section className="bi-panel">
                <div className="bi-panel-head">
                  <div>
                    <h2>نقشه حرارتی عملکرد شعب</h2>
                    <small>
                      {faDigits(latest.length)} شعبه در پنج ناحیه ارزیابی
                    </small>
                  </div>
                  <button type="button" className="bi-link-btn" onClick={() => setTab('branches')}>
                    <span>مقایسه کامل</span>
                    <ChevronLeft size={14} />
                  </button>
                </div>
                {renderHeatmap()}
              </section>

              {/* 3 Executive Signals */}
              <div className="bi-signals">
                {bestBranch && (
                  <div className="bi-signal is-good">
                    <span className="bi-signal__icon">
                      <Award size={18} />
                    </span>
                    <div>
                      <div className="bi-signal__big">{bestBranch.visit.branchName}</div>
                      <small>بهترین عملکرد · {faRate(bestBranch.rate.total.rate)} نرخ اصطکاک</small>
                    </div>
                  </div>
                )}
                {worstBranch && (
                  <div className="bi-signal">
                    <span className="bi-signal__icon">
                      <AlertTriangle size={18} />
                    </span>
                    <div>
                      <div className="bi-signal__big">{worstBranch.visit.branchName}</div>
                      <small>بیشترین اصطکاک شعبه · {faRate(worstBranch.rate.total.rate)} نرخ اصطکاک</small>
                    </div>
                  </div>
                )}
                {worstZone && (
                  <div className="bi-signal">
                    <span className="bi-signal__icon">
                      <TrendingUp size={18} />
                    </span>
                    <div>
                      <div className="bi-signal__big">{groupLabel(worstZone.group)}</div>
                      <small>پرچالش‌ترین ناحیه · {faRate(worstZone.rate)} در کل برند</small>
                    </div>
                  </div>
                )}
              </div>
            </section>
          )}

          {/* BRANCHES TAB */}
          {tab === 'branches' && (
            <section className="bi-section">
              <section className="bi-panel">
                <div className="bi-panel-head">
                  <div>
                    <h2>مقایسه شعب به تفکیک ناحیه</h2>
                    <small>آخرین ارزیابی نهایی‌شده هر شعبه</small>
                  </div>
                </div>
                {renderHeatmap()}
              </section>

              <section className="bi-panel">
                <div className="bi-panel-head">
                  <div>
                    <h2>جزئیات شعب</h2>
                    <small>تاریخ، ارزیاب، تعداد شاخص‌ها، نرخ اصطکاک و دسترسی سریع به گزارش کامل</small>
                  </div>
                </div>
                <div className="biz-table-wrap" style={{ padding: '0 14px 14px' }}>
                  <table className="biz-detail-table">
                    <thead>
                      <tr>
                        <th scope="col" className="is-start">شعبه / تاریخ</th>
                        <th scope="col" className="is-center">ارزیاب</th>
                        <th scope="col" className="is-center">شاخص‌ها</th>
                        <th scope="col" className="is-center">N/A</th>
                        <th scope="col" className="is-center">FR</th>
                        <th scope="col" className="is-center">قابل ارزیابی</th>
                        <th scope="col" className="is-center">نرخ کل</th>
                        {(onOpenVisit || onNewVisit) && <th scope="col" className="is-center">عملیات</th>}
                      </tr>
                    </thead>
                    <tbody>
                      {detail.map(({ visit, rate }) => {
                        const app = Math.max(0, rate.total.indicators - rate.total.notApplicable);
                        const highTotal = rate.total.rate >= 0.15;
                        return (
                          <tr key={visit.id}>
                            <td className="biz-detail-branch">
                              {visit.branchName}
                              <small style={{ display: 'block', fontSize: 11, color: '#64748B', fontWeight: 400 }}>
                                {new Date(visit.completedAt || visit.startedAt).toLocaleDateString('fa-IR')}
                              </small>
                            </td>
                            <td className="is-center is-muted">{visit.auditorName || '—'}</td>
                            <td className="is-center ltr-num">{faDigits(rate.total.indicators)}</td>
                            <td className="is-center ltr-num is-muted">{faDigits(rate.total.notApplicable)}</td>
                            <td className={`is-center ltr-num${rate.total.frictions > 0 ? ' is-high' : ' is-muted'}`}>
                              {faDigits(rate.total.frictions)}
                            </td>
                            <td className="is-center ltr-num">{faDigits(app)}</td>
                            <td className={`is-center ltr-num biz-detail-total${highTotal ? ' is-high' : ''}`}>
                              {faRate(rate.total.rate)}
                            </td>
                            {(onOpenVisit || onNewVisit) && (
                              <td className="is-center">
                                <div className="biz-detail-actions">
                                  {onOpenVisit && (
                                    <button
                                      type="button"
                                      className="btn-secondary"
                                      style={{ minHeight: 28, padding: '0 10px', fontSize: 11.5 }}
                                      onClick={() => onOpenVisit(visit)}
                                    >
                                      گزارش کامل
                                    </button>
                                  )}
                                  {onNewVisit && (
                                    <button
                                      type="button"
                                      className="btn-secondary"
                                      style={{ minHeight: 28, padding: '0 10px', fontSize: 11.5 }}
                                      onClick={() => onNewVisit(visit.brandName, visit.branchName)}
                                    >
                                      بازدید جدید
                                    </button>
                                  )}
                                </div>
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot>
                      <tr style={{ background: '#EEF4F7', fontWeight: 700 }}>
                        <td className="biz-detail-branch">کل کسب‌وکار ({faDigits(latest.length)} شعبه)</td>
                        <td className="is-center is-muted">—</td>
                        <td className="is-center ltr-num">{faDigits(business.total.indicators)}</td>
                        <td className="is-center ltr-num">{faDigits(business.total.notApplicable)}</td>
                        <td className="is-center ltr-num is-high">{faDigits(business.total.frictions)}</td>
                        <td className="is-center ltr-num">{faDigits(assessableTotal)}</td>
                        <td className="is-center ltr-num biz-detail-total">{faRate(business.total.rate)}</td>
                        {(onOpenVisit || onNewVisit) && <td />}
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </section>
            </section>
          )}

          {/* TOPICS TAB */}
          {tab === 'topics' && (
            <section className="bi-section">
              <TopTopicsByCountSection
                rate={business}
                id="biz-topics-count-title"
                title={`۱۰ موضوع با بیشترین تعداد اصطکاک — کل ${brand}`}
              />
              <TopTopicsSection
                rate={business}
                id="biz-topics-title"
                title={`موضوع‌های با اصطکاک ۱۰۰٪ — کل ${brand}`}
              />
            </section>
          )}

          {/* SHARED INDICATORS TAB */}
          {tab === 'records' && (
            <section className="bi-section">
              <BusinessDetail brand={brand} visits={latest} />
            </section>
          )}
        </>
      ) : null}

      {withoutVisits.length > 0 && (
        <p className="ie-hint">
          برندهای تعریف‌شده‌ای که هنوز ارزیابی نهایی‌شده ندارند: {withoutVisits.map((b) => b.name).join('، ')}
        </p>
      )}
    </div>
  );
};
