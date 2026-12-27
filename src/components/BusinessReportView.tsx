import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Building2, CheckCircle, Download, Layers, Sliders, Store, TrendingUp } from 'lucide-react';
import type { VisitSession } from '../types';
import type { Brand } from '../services/brandService';
import { computeBrandFrictionRates, computeFrictionRate, computeStoreFrictionRate, isFinishedVisit, latestVisitPerBranch, nameKey } from '../engine/frModel';
import { BusinessDetail } from './BusinessDetail';
import { BranchSection, TopTopicsByCountSection, TopTopicsSection, ZoneSection, ZONE_ORDER, faRate } from './FrictionRateReport';
import { faDigits, groupLabel } from '../utils/format';
import { showToast } from './ui/Toast';

/*
 * Total Business: one brand, all its branches. Each branch contributes its
 * most recent finished visit. Zone and topic rates sum the counts of every
 * branch before dividing, so a denominator is always "all indicators of that
 * slice across the business, minus N/A".
 */

interface BusinessReportViewProps {
  /** Visits with brand and branch names as they are today (renames and merges applied). */
  visits: VisitSession[];
  brands?: Brand[];
  isLoading?: boolean;
  onOpenVisit?: (visit: VisitSession) => void;
  onNewVisit?: (brandName: string, branchName: string) => void;
}

export const BusinessReportView: React.FC<BusinessReportViewProps> = ({ visits, brands: registry = [], isLoading, onOpenVisit, onNewVisit }) => {
  // One entry per brand, however it was spelled: "هوکانی" and "هوکانی " are the same brand.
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
  // Brands typed differently (or each branch typed as its own brand) can be added to the same business.
  const [merged, setMerged] = useState<string[]>([]);
  const [exporting, setExporting] = useState(false);
  // The built deck stays downloadable from the page: a browser may refuse a download that starts after the build.
  const [deckLink, setDeckLink] = useState<{ url: string; name: string } | null>(null);
  useEffect(() => {
    if (!brands.some((b) => b.key === brandKey)) setBrandKey(brands[0]?.key || '');
  }, [brands, brandKey]);
  useEffect(() => setMerged((m) => m.filter((k) => k !== brandKey && brands.some((b) => b.key === k))), [brands, brandKey]);

  const main = brands.find((b) => b.key === brandKey);
  const brand = main?.name || '';
  const included = useMemo(() => brands.filter((b) => b.key === brandKey || merged.includes(b.key)), [brands, brandKey, merged]);
  const names = useMemo(() => included.map((b) => b.name), [included]);

  const allLatest = useMemo(() => (names.length ? latestVisitPerBranch(names, visits) : []), [names, visits]);
  // Which branches are in the report: all of them unless some are unticked.
  const [skipped, setSkipped] = useState<string[]>([]);
  useEffect(() => setSkipped([]), [brandKey, merged.join('|')]);
  const picked = useMemo(() => new Set(allLatest.map((v) => nameKey(v.branchName)).filter((k) => !skipped.includes(k))), [allLatest, skipped]);
  const latest = useMemo(() => allLatest.filter((v) => picked.has(nameKey(v.branchName))), [allLatest, picked]);
  const pickedVisits = useMemo(() => visits.filter((v) => picked.has(nameKey(v.branchName))), [visits, picked]);
  const business = useMemo(() => computeFrictionRate(latest), [latest]);
  const branches = useMemo(() => (names.length ? computeBrandFrictionRates(names, pickedVisits) : []), [names, pickedVisits]);
  const detail = useMemo(
    () =>
      latest
        .map((v) => ({ visit: v, rate: computeStoreFrictionRate(v.indicators, v.responses) }))
        .sort((a, b) => b.rate.total.rate - a.rate.total.rate),
    [latest],
  );
  const withoutVisits = registry.filter((b) => b.isActive && !brands.some((x) => x.key === nameKey(b.name)));
  const others = brands.filter((b) => b.key !== brandKey);

  return (
    <div className="page business-page">
      {/* Executive Header */}
      <header className="biz-hero">
        <div className="biz-hero__info">
          <div className="biz-hero__eyebrow">
            <Building2 size={14} />
            <span>گزارش تجمیعی برند</span>
            {brand && <span className="biz-hero__dot">•</span>}
            {brand && <span>{faDigits(latest.length)} شعبه فعال</span>}
          </div>
          <h2 className="biz-hero__title">
            {brand ? `گزارش کل کسب‌وکار — ${brand}` : 'گزارش کل کسب‌وکار'}
          </h2>
          <p className="biz-hero__sub">
            مقایسه و تجمیع آخرین ارزیابی نهایی‌شدهٔ تمام شعب در پنج ناحیه، موضوعات بحرانی و عملکرد شعب.
          </p>
        </div>

        <div className="biz-hero__actions">
          {brands.length > 0 && (
            <label className="biz-brand-select">
              <span>برند</span>
              <select className="select-rs" value={brandKey} onChange={(e) => setBrandKey(e.target.value)}>
                {brands.map((b) => (
                  <option key={b.key} value={b.key}>
                    {b.name} — {faDigits(b.branches)} شعبه
                  </option>
                ))}
              </select>
            </label>
          )}
          {brands.length > 0 && (
            <button
              type="button"
              className="btn-primary biz-download-btn"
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
              <span>{exporting ? 'در حال ساخت پاورپوینت…' : 'دانلود پاورپوینت'}</span>
            </button>
          )}
        </div>
      </header>

      {deckLink && (
        <div className="biz-deck-banner">
          <span>فایل پاورپوینت آماده است. اگر دانلود به‌صورت خودکار شروع نشد از لینک روبه‌رو استفاده کنید.</span>
          <a className="btn-secondary" href={deckLink.url} download={deckLink.name} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Download size={14} />
            <span>دریافت فایل</span>
          </a>
        </div>
      )}

      {/* Executive 5-card KPI strip */}
      {business.total.indicators > 0 && (() => {
        const assessableTotal = Math.max(0, business.total.indicators - business.total.notApplicable);
        const pctText = faRate(business.total.rate);
        return (
          <div className="biz-kpi-grid">
            <div className="biz-kpi biz-kpi--hero">
              <div className="biz-kpi__top">
                <span>نرخ اصطکاک کل کسب‌وکار</span>
                <span className="biz-kpi__icon is-hero"><TrendingUp size={15} /></span>
              </div>
              <div className="biz-kpi__val ltr-num">{pctText}</div>
              <span className="biz-kpi__sub">
                {faDigits(business.total.frictions)} اصطکاک از {faDigits(assessableTotal)} شاخص قابل ارزیابی
              </span>
            </div>

            <div className="biz-kpi">
              <div className="biz-kpi__top">
                <span>شعب در گزارش</span>
                <span className="biz-kpi__icon is-sky"><Store size={15} /></span>
              </div>
              <div className="biz-kpi__val ltr-num">{faDigits(latest.length)}</div>
              <span className="biz-kpi__sub">
                از {faDigits(allLatest.length)} شعبهٔ دارای ارزیابی نهایی
              </span>
            </div>

            <div className="biz-kpi">
              <div className="biz-kpi__top">
                <span>شاخص‌های بررسی‌شده</span>
                <span className="biz-kpi__icon is-blue"><CheckCircle size={15} /></span>
              </div>
              <div className="biz-kpi__val ltr-num">{faDigits(business.total.indicators)}</div>
              <span className="biz-kpi__sub">
                {faDigits(assessableTotal)} شاخص قابل ارزیابی
              </span>
            </div>

            <div className="biz-kpi">
              <div className="biz-kpi__top">
                <span>کل اصطکاک‌ها</span>
                <span className="biz-kpi__icon is-coral"><AlertTriangle size={15} /></span>
              </div>
              <div className="biz-kpi__val ltr-num is-coral">{faDigits(business.total.frictions)}</div>
              <span className="biz-kpi__sub">
                مجموع اصطکاک‌های شعب انتخاب‌شده
              </span>
            </div>

            <div className="biz-kpi">
              <div className="biz-kpi__top">
                <span>غیرقابل ارزیابی</span>
                <span className="biz-kpi__icon is-muted"><Sliders size={15} /></span>
              </div>
              <div className="biz-kpi__val ltr-num">{faDigits(business.total.notApplicable)}</div>
              <span className="biz-kpi__sub">
                خارج از محاسبه نرخ اصطکاک
              </span>
            </div>
          </div>
        );
      })()}

      {/* Branch filter pills */}
      {allLatest.length > 1 && (
        <section className="fr-card biz-filter-card" aria-labelledby="biz-branches-pick">
          <header className="fr-card__header" style={{ marginBottom: 12 }}>
            <div>
              <h3 id="biz-branches-pick" className="fr-card__title">شعب این گزارش</h3>
              <p className="fr-card__subtitle">برای گزارش چند شعبهٔ مشخص، روی نام هر شعبه کلیک کنید تا اضافه یا حذف شود.</p>
            </div>
            <div className="ie-actions">
              <button type="button" className="btn-secondary" onClick={() => setSkipped([])} disabled={!skipped.length} style={{ minHeight: 32, padding: '0 12px', fontSize: 12 }}>
                انتخاب همه ({faDigits(allLatest.length)})
              </button>
            </div>
          </header>
          <div className="biz-pill-list">
            {allLatest.map((v) => {
              const key = nameKey(v.branchName);
              const on = picked.has(key);
              return (
                <label key={v.id} className={`biz-pill${on ? ' is-on' : ''}`}>
                  <input
                    type="checkbox"
                    checked={on}
                    onChange={(e) => setSkipped((s) => (e.target.checked ? s.filter((k) => k !== key) : [...s, key]))}
                  />
                  <span className="biz-pill__name">{v.branchName}</span>
                  <span className="biz-pill__date">{new Date(v.completedAt || v.startedAt).toLocaleDateString('fa-IR')}</span>
                </label>
              );
            })}
          </div>
        </section>
      )}

      {/* Optional brand merge accordion */}
      {others.length > 0 && (
        <details className="fr-card business-merge biz-merge-card">
          <summary className="biz-merge-summary">
            <Layers size={15} />
            <span>ادغام برندهای دیگر در این گزارش{merged.length ? ` (${faDigits(merged.length)} مورد انتخاب‌شده)` : ''}</span>
          </summary>
          <p className="fr-card__subtitle" style={{ marginTop: 8 }}>
            اگر شعب یک مجموعه با نام‌های متفاوت ثبت شده‌اند (مثلاً «هوکانی» و «هوکانی ولیعصر»)، آن‌ها را تیک بزنید تا در یک گزارش تجمیعی بیایند.
          </p>
          <div className="biz-pill-list" style={{ marginTop: 12 }}>
            {others.map((b) => {
              const on = merged.includes(b.key);
              return (
                <label key={b.key} className={`biz-pill${on ? ' is-on' : ''}`}>
                  <input
                    type="checkbox"
                    checked={on}
                    onChange={(e) => setMerged((m) => (e.target.checked ? [...m, b.key] : m.filter((k) => k !== b.key)))}
                  />
                  <span className="biz-pill__name">{b.name}</span>
                  <span className="biz-pill__date">{faDigits(b.branches)} شعبه</span>
                </label>
              );
            })}
          </div>
        </details>
      )}

      {!brands.length ? (
        <div className="fr-card">
          <p className="fr-card__empty">
            {isLoading ? 'در حال بارگذاری…' : 'هنوز هیچ پرسشنامه‌ی ارسال‌شده‌ای نیست. گزارش کل کسب‌وکار پس از ثبت بازدید شعب ساخته می‌شود.'}
          </p>
        </div>
      ) : business.total.indicators ? (
        <>
          <ZoneSection
            rate={business}
            id="biz-zones-title"
            totalLabel="کل کسب‌وکار"
            title={`نرخ اصطکاک مناطق — کل ${brand}`}
            headline={`نرخ اصطکاک کل کسب‌وکار (${faDigits(latest.length)} شعبه)`}
          />
          <BranchSection brandName={brand} branches={branches} id="biz-branches-title" />
          <TopTopicsSection rate={business} id="biz-topics-title" title={`موضوع‌های با اصطکاک ۱۰۰٪ — کل ${brand}`} />
          <TopTopicsByCountSection rate={business} id="biz-topics-count-title" title={`۱۰ موضوع با بیشترین تعداد اصطکاک — کل ${brand}`} />

          <BusinessDetail brand={brand} visits={latest} />

          <section className="fr-card" aria-labelledby="biz-detail-title">
            <header className="fr-card__header">
              <div>
                <h3 id="biz-detail-title" className="fr-card__title">جزئیات هر شعبه</h3>
                <p className="fr-card__subtitle">نرخ اصطکاک هر منطقه برای هر شعبه، از آخرین ارزیابی نهایی‌شدهٔ آن؛ مرتب از بیشترین اصطکاک. با «گزارش کامل» به گزارش همان ارزیابی می‌روید.</p>
              </div>
            </header>
            <div className="biz-table-wrap">
              <table className="biz-detail-table">
                <thead>
                  <tr>
                    <th scope="col" className="is-start">شعبه</th>
                    <th scope="col" className="is-center">تاریخ</th>
                    <th scope="col" className="is-center">ارزیاب</th>
                    {ZONE_ORDER.map((z) => <th key={z} scope="col" className="is-center">{groupLabel(z)}</th>)}
                    <th scope="col" className="is-center">کل</th>
                    <th scope="col" className="is-center">اصطکاک / شاخص</th>
                    {(onOpenVisit || onNewVisit) && <th scope="col" className="is-center">عملیات</th>}
                  </tr>
                </thead>
                <tbody>
                  {detail.map(({ visit, rate }) => {
                    const byZone = new Map(rate.zones.map((z) => [z.group, z]));
                    const highTotal = rate.total.rate >= 0.15;
                    return (
                      <tr key={visit.id}>
                        <td className="biz-detail-branch">{visit.branchName}</td>
                        <td className="is-center is-muted">{new Date(visit.completedAt || visit.startedAt).toLocaleDateString('fa-IR')}</td>
                        <td className="is-center is-muted">{visit.auditorName || '—'}</td>
                        {ZONE_ORDER.map((z) => {
                          const zr = byZone.get(z);
                          const isHigh = zr && zr.rate >= 0.15;
                          return (
                            <td key={z} className={`is-center ltr-num${isHigh ? ' is-high' : zr ? '' : ' is-muted'}`}>
                              {zr ? faRate(zr.rate) : '—'}
                            </td>
                          );
                        })}
                        <td className={`is-center ltr-num biz-detail-total${highTotal ? ' is-high' : ''}`}>
                          {faRate(rate.total.rate)}
                        </td>
                        <td className="is-center ltr-num is-muted">
                          {faDigits(rate.total.frictions)} / {faDigits(rate.total.indicators - rate.total.notApplicable)}
                        </td>
                        {(onOpenVisit || onNewVisit) && (
                          <td className="is-center">
                            <div className="biz-detail-actions">
                              {onOpenVisit && (
                                <button type="button" className="btn-secondary" style={{ minHeight: 28, padding: '0 10px', fontSize: 11.5 }} onClick={() => onOpenVisit(visit)}>
                                  گزارش کامل
                                </button>
                              )}
                              {onNewVisit && (
                                <button type="button" className="btn-secondary" style={{ minHeight: 28, padding: '0 10px', fontSize: 11.5 }} onClick={() => onNewVisit(visit.brandName, visit.branchName)}>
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
              </table>
            </div>
          </section>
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
