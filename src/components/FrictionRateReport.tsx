import React, { useMemo, useState } from 'react';
import { BarChart3, Box, CreditCard, Headphones, Radar, Store, Users } from 'lucide-react';
import type { VisitSession } from '../types';
import {
  computeBrandFrictionRates,
  computeStoreFrictionRate,
  fullFrictionTopics,
  topFrictionTopicsByCount,
  type BranchFrictionRate,
  type FrictionRateRow,
  type StoreFrictionRate,
} from '../engine/frModel';
import { faDate, faDigits, groupLabel } from '../utils/format';

/*
 * Friction Rate (FR) report: F% = FR / (Indicators − N/A), per zone, per
 * topic and per branch. Higher is worse everywhere. Each of the five store
 * zones keeps one colour wherever it appears (--zone-*, a validated
 * categorical palette); whole-store and branch measures use the single
 * friction colour. Every chart is paired with a table or direct labels so no
 * value is read off the geometry or the colour alone.
 */

/** The five store zones, in the palette's fixed order. */
export const ZONE_ORDER = ['FLOOR', 'SERVICES', 'TEAM', 'PRODUCT', 'CASH'];

/** A zone's identity colour; zones outside the five (mall groups) stay neutral. */
export function zoneColor(group: string): string {
  return ZONE_ORDER.includes(group) ? `var(--zone-${group})` : 'var(--chart-context)';
}

const Swatch: React.FC<{ group: string }> = ({ group }) => (
  <span className="fr-swatch" style={{ background: zoneColor(group) }} aria-hidden="true" />
);

/** Friction rate as a Persian percentage with at most one decimal (0.4930 → ٪۴۹٫۳). */
export function faRate(rate: number): string {
  const pct = Math.round(rate * 1000) / 10;
  const text = Number.isInteger(pct) ? String(pct) : pct.toFixed(1);
  return `٪${faDigits(text).replace('.', '٫')}`;
}

const assessable = (r: FrictionRateRow) => r.indicators - r.notApplicable;

/* --- Zone table ------------------------------------------------------------ */

const ZoneTable: React.FC<{ zones: FrictionRateRow[]; total: FrictionRateRow; totalLabel?: string }> = ({
  zones,
  total,
  totalLabel = 'کل فروشگاه',
}) => (
  <div className="fr-table-wrap">
    <table className="fr-table">
      <thead>
        <tr>
          <th scope="col">منطقه</th>
          <th scope="col">شاخص‌ها</th>
          <th scope="col" title="تعداد اصطکاک">FR</th>
          <th scope="col" title="غیرقابل ارزیابی">N/A</th>
          <th scope="col" title="نرخ اصطکاک = FR ÷ (شاخص‌ها − N/A)"><bdi dir="ltr">F%</bdi></th>
        </tr>
      </thead>
      <tbody>
        {zones.map((z) => (
          <tr key={z.key}>
            <th scope="row">
              <Swatch group={z.group} />
              {groupLabel(z.group)}
            </th>
            <td className="ltr-num">{faDigits(z.indicators)}</td>
            <td className="ltr-num">{faDigits(z.frictions)}</td>
            <td className="ltr-num">{faDigits(z.notApplicable)}</td>
            <td className="ltr-num fr-table__rate">{faRate(z.rate)}</td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr>
          <th scope="row">{totalLabel}</th>
          <td className="ltr-num">{faDigits(total.indicators)}</td>
          <td className="ltr-num">{faDigits(total.frictions)}</td>
          <td className="ltr-num">{faDigits(total.notApplicable)}</td>
          <td className="ltr-num fr-table__rate">{faRate(total.rate)}</td>
        </tr>
      </tfoot>
    </table>
  </div>
);

/* --- Zone radar ------------------------------------------------------------ */

/**
 * The highest-friction zone sits at 12 o'clock and the rest follow clockwise
 * from highest to lowest, so the shape always "leans" from the top.
 */
const ZoneRadar: React.FC<{ zones: FrictionRateRow[] }> = ({ zones: unordered }) => {
  // Fixed spoke order, starting at the top and running clockwise: Floor, Services, Team, Product, Cash.
  const zones = [...unordered].sort((a, b) => ZONE_ORDER.indexOf(a.group) - ZONE_ORDER.indexOf(b.group));
  const [active, setActive] = useState<string | null>(null);
  const width = 540;
  const height = 400;
  const cx = width / 2;
  const cy = height / 2 + 4;
  const radius = 104;
  const n = zones.length;
  const maxRate = Math.max(0, ...zones.map((z) => z.rate));
  // Scale to the next 10% above the worst zone so differences stay readable.
  const scaleMax = Math.min(1, Math.max(0.1, Math.ceil(maxRate * 10 - 1e-9) / 10));
  const rings = [0.25, 0.5, 0.75, 1];

  const angle = (i: number) => -Math.PI / 2 + (2 * Math.PI * i) / n;
  const point = (i: number, value: number) => {
    const r = (Math.min(value, scaleMax) / scaleMax) * radius;
    return [cx + r * Math.cos(angle(i)), cy + r * Math.sin(angle(i))] as const;
  };
  const polygon = zones.map((z, i) => point(i, z.rate).join(',')).join(' ');

  return (
    <svg
      className="fr-radar"
      style={{ direction: 'ltr' }}
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={`نمودار راداری نرخ اصطکاک مناطق؛ ${zones.map((z) => `${groupLabel(z.group)} ${faRate(z.rate)}`).join('، ')}`}
    >
      {rings.map((t) => (
        <polygon
          key={t}
          className={t === 1 ? 'fr-radar__ring fr-radar__ring--outer' : 'fr-radar__ring'}
          points={zones
            .map((_, i) => [cx + radius * t * Math.cos(angle(i)), cy + radius * t * Math.sin(angle(i))].join(','))
            .join(' ')}
        />
      ))}
      {zones.map((z, i) => {
        const [x, y] = [cx + radius * Math.cos(angle(i)), cy + radius * Math.sin(angle(i))];
        return <line key={z.key} className="fr-radar__spoke" x1={cx} y1={cy} x2={x} y2={y} />;
      })}
      <polygon className="fr-radar__shape" points={polygon} />
      {zones.map((z, i) => {
        const [x, y] = point(i, z.rate);
        const a = angle(i);
        const cos = Math.cos(a);
        const sin = Math.sin(a);
        const lx = cx + (radius + 26) * cos;
        const ly = cy + (radius + 26) * sin + (sin < -0.5 ? -4 : sin > 0.5 ? 10 : 0);
        const anchor = Math.abs(cos) < 0.2 ? 'middle' : cos > 0 ? 'start' : 'end';
        const isActive = active === z.key;
        return (
          <g
            key={z.key}
            className={isActive ? 'fr-radar__point is-active' : 'fr-radar__point'}
            onMouseEnter={() => setActive(z.key)}
            onMouseLeave={() => setActive(null)}
          >
            <title>{`${groupLabel(z.group)}: ${faRate(z.rate)} (${faDigits(z.frictions)} از ${faDigits(assessable(z))})`}</title>
            <circle className="fr-radar__hit" cx={x} cy={y} r={14} />
            <circle className="fr-radar__dot" cx={x} cy={y} r={isActive ? 7 : 5.5} style={{ fill: zoneColor(z.group) }} />
            <text className="fr-radar__label" x={lx} y={ly - 14} textAnchor={anchor} direction="rtl">
              <tspan className="fr-radar__label-name">{groupLabel(z.group)}</tspan>
            </text>
            <text className="fr-radar__label fr-radar__label-en" x={lx} y={ly} textAnchor={anchor} direction="ltr">
              {z.group}
            </text>
            <text className="fr-radar__label fr-radar__label-value" x={lx} y={ly + 15} textAnchor={anchor} direction="rtl">
              {faRate(z.rate)}
            </text>
          </g>
        );
      })}
    </svg>
  );
};

/* --- Horizontal bar chart -------------------------------------------------- */

interface BarItem {
  key: string;
  label: string;
  sublabel?: string;
  rate: number;
  frictions: number;
  assessable: number;
  highlight?: boolean;
  /** Identity colour (a zone's); defaults to the friction colour. */
  color?: string;
}

const RateBars: React.FC<{ items: BarItem[]; ariaLabel: string }> = ({ items, ariaLabel }) => (
  <div className="fr-bars" role="list" aria-label={ariaLabel}>
    <div className="fr-bars__axis" aria-hidden="true">
      {[0, 25, 50, 75, 100].map((t) => (
        <span key={t} style={{ insetInlineStart: `${t}%` }}>
          {faRate(t / 100)}
        </span>
      ))}
    </div>
    {items.map((item, i) => (
      <div
        key={item.key}
        role="listitem"
        className={item.highlight ? 'fr-bars__row is-highlight' : 'fr-bars__row'}
        title={`${item.label}: ${faRate(item.rate)} — ${faDigits(item.frictions)} اصطکاک از ${faDigits(item.assessable)} شاخص قابل ارزیابی`}
      >
        <div className="fr-bars__label">
          <span className="fr-bars__rank ltr-num">{faDigits(i + 1)}</span>
          <span className="fr-bars__name">
            {item.label}
            {item.sublabel && <small>{item.sublabel}</small>}
          </span>
        </div>
        <div className="fr-bars__track">
          <span className="fr-bars__grid" aria-hidden="true" />
          <span
            className="fr-bars__bar"
            style={{ width: `${Math.max(item.rate * 100, item.rate > 0 ? 1 : 0)}%`, ...(item.color ? { background: item.color } : {}) }}
          />
        </div>
        <div className="fr-bars__value">
          <b className="ltr-num">{faRate(item.rate)}</b>
          <small>
            {faDigits(item.frictions)} از {faDigits(item.assessable)}
          </small>
        </div>
      </div>
    ))}
  </div>
);


/* --- Sections -------------------------------------------------------------- */

const ZONE_ICON: Record<string, React.ComponentType<{ size?: number }>> = {
  FLOOR: Store,
  PRODUCT: Box,
  SERVICES: Headphones,
  TEAM: Users,
  CASH: CreditCard,
};

const ResultsDonut: React.FC<{ total: FrictionRateRow }> = ({ total }) => {
  const noFriction = Math.max(0, total.indicators - total.notApplicable - total.frictions);
  const frictions = total.frictions;
  const na = total.notApplicable;
  const denom = Math.max(1, total.indicators);

  const r = 64;
  const c = 2 * Math.PI * r;
  const lenOk = (noFriction / denom) * c;
  const lenFr = (frictions / denom) * c;
  const lenNa = (na / denom) * c;

  const pctOf = (n: number) => `${faDigits(((n / denom) * 100).toFixed(1)).replace('.', '٫')}٪`;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18, height: '100%' }}>
      <div style={{ display: 'flex', justifyContent: 'center', paddingTop: 4 }}>
        <div style={{ position: 'relative', width: 170, height: 170 }}>
          <svg viewBox="0 0 170 170" width="170" height="170" style={{ transform: 'rotate(-90deg)' }}>
            <circle cx="85" cy="85" r={r} fill="none" stroke="#E2E8F0" strokeWidth="18" />
            <circle
              cx="85"
              cy="85"
              r={r}
              fill="none"
              stroke="#46967B"
              strokeWidth="18"
              strokeDasharray={`${lenOk} ${c}`}
              strokeDashoffset={0}
            />
            <circle
              cx="85"
              cy="85"
              r={r}
              fill="none"
              stroke="#C25949"
              strokeWidth="18"
              strokeDasharray={`${lenFr} ${c}`}
              strokeDashoffset={-lenOk}
            />
            <circle
              cx="85"
              cy="85"
              r={r}
              fill="none"
              stroke="#94A3B8"
              strokeWidth="18"
              strokeDasharray={`${lenNa} ${c}`}
              strokeDashoffset={-(lenOk + lenFr)}
            />
          </svg>
          <div
            style={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              textAlign: 'center',
            }}
          >
            <strong className="ltr-num" style={{ fontSize: 30, fontWeight: 800, color: '#0F172A', lineHeight: 1.05 }}>
              {faDigits(total.indicators)}
            </strong>
            <span style={{ fontSize: 12, color: '#64748B', marginTop: 4 }}>کل شاخص‌ها</span>
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {[
          { label: 'بدون اصطکاک', count: noFriction, pct: pctOf(noFriction), color: '#46967B' },
          { label: 'اصطکاک', count: frictions, pct: pctOf(frictions), color: '#C25949' },
          { label: 'غیرقابل ارزیابی', count: na, pct: pctOf(na), color: '#94A3B8' },
        ].map((row) => (
          <div
            key={row.label}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              fontSize: 13,
            }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, color: '#334155', fontWeight: 500 }}>
              <span style={{ width: 9, height: 9, borderRadius: '50%', background: row.color, flexShrink: 0 }} />
              {row.label}
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 12 }}>
              <strong className="ltr-num" style={{ color: '#0F172A', fontWeight: 700 }}>
                {faDigits(row.count)}
              </strong>
              <span className="ltr-num" style={{ color: '#64748B', minWidth: 42, textAlign: 'left' }}>
                {row.pct}
              </span>
            </span>
          </div>
        ))}
      </div>

      <div
        style={{
          marginTop: 'auto',
          padding: '10px 12px',
          borderRadius: 12,
          background: '#F8FAFC',
          border: '1px solid #E2E8F0',
          fontSize: 11.5,
          color: '#64748B',
          lineHeight: 1.7,
        }}
      >
        {faDigits(Math.max(0, total.indicators - total.notApplicable))} شاخص قابل ارزیابی. درصدهای نمودار از کل{' '}
        {faDigits(total.indicators)} شاخص‌اند؛ نرخ اصطکاک کل بدون N/A محاسبه می‌شود.
      </div>
    </div>
  );
};

/** Report 1: 2-column zone breakdown (bar table / radar toggle on right, composition donut on left). */
export const ZoneSection: React.FC<{
  rate: StoreFrictionRate;
  title: string;
  headline: string;
  id: string;
  totalLabel?: string;
}> = ({ rate, title, id, totalLabel = 'کل فروشگاه' }) => {
  const [view, setView] = useState<'bars' | 'radar'>('bars');
  const sortedZones = useMemo(
    () =>
      [...rate.zones].sort((a, b) => {
        const ai = ZONE_ORDER.indexOf(a.group);
        const bi = ZONE_ORDER.indexOf(b.group);
        if (ai === -1 && bi === -1) return b.rate - a.rate;
        if (ai === -1) return 1;
        if (bi === -1) return -1;
        return ai - bi;
      }),
    [rate.zones]
  );
  const scaleMax = Math.max(0.2, ...sortedZones.map((z) => z.rate), rate.total.rate);

  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'minmax(0, 1.55fr) minmax(260px, 0.95fr)',
        gap: 16,
        marginBottom: 20,
        alignItems: 'stretch',
      }}
      className="fr-zone-split"
    >
      {/* Right (wider): Bar table / Radar toggle */}
      <section className="fr-card" aria-labelledby={id} style={{ margin: 0, display: 'flex', flexDirection: 'column' }}>
        <header
          className="fr-card__header"
          style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}
        >
          <div>
            <h3 id={id} className="fr-card__title">
              {title}
            </h3>
            <p style={{ margin: '4px 0 0', fontSize: 12, color: '#64748B' }}>
              نرخ = اصطکاک ÷ شاخص‌های قابل ارزیابی هر ناحیه
            </p>
          </div>

          {rate.zones.length >= 3 && (
            <div
              role="tablist"
              aria-label="حالت نمایش"
              style={{
                display: 'inline-flex',
                gap: 4,
                padding: 4,
                borderRadius: 12,
                background: '#F1F5F9',
                border: '1px solid #E2E8F0',
              }}
            >
              <button
                type="button"
                role="tab"
                aria-selected={view === 'bars'}
                onClick={() => setView('bars')}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '6px 12px',
                  borderRadius: 9,
                  border: 'none',
                  fontSize: 12.5,
                  fontWeight: 600,
                  cursor: 'pointer',
                  background: view === 'bars' ? '#FFFFFF' : 'transparent',
                  color: view === 'bars' ? '#0F172A' : '#64748B',
                  boxShadow: view === 'bars' ? '0 1px 3px rgba(15,23,42,0.08)' : 'none',
                }}
              >
                <BarChart3 size={14} />
                <span>میله‌ای</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={view === 'radar'}
                onClick={() => setView('radar')}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '6px 12px',
                  borderRadius: 9,
                  border: 'none',
                  fontSize: 12.5,
                  fontWeight: 600,
                  cursor: 'pointer',
                  background: view === 'radar' ? '#FFFFFF' : 'transparent',
                  color: view === 'radar' ? '#0F172A' : '#64748B',
                  boxShadow: view === 'radar' ? '0 1px 3px rgba(15,23,42,0.08)' : 'none',
                }}
              >
                <Radar size={14} />
                <span>رادار</span>
              </button>
            </div>
          )}
        </header>

        {view === 'radar' && rate.zones.length >= 3 ? (
          <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', flex: 1, padding: '8px 0' }}>
            <ZoneRadar zones={rate.zones} />
          </div>
        ) : (
          <div className="fr-table-wrap" style={{ marginTop: 6 }}>
            <table className="fr-table" style={{ width: '100%' }}>
              <thead>
                <tr>
                  <th scope="col">ناحیه</th>
                  <th scope="col">شاخص‌ها</th>
                  <th scope="col" title="تعداد اصطکاک">
                    FR
                  </th>
                  <th scope="col" title="غیرقابل ارزیابی">
                    N/A
                  </th>
                  <th scope="col" style={{ minWidth: 160 }}>
                    نرخ اصطکاک
                  </th>
                </tr>
              </thead>
              <tbody>
                {sortedZones.map((z) => {
                  const Icon = ZONE_ICON[z.group] || Store;
                  const barPct = Math.min(100, (z.rate / scaleMax) * 100);
                  const isHigh = z.rate >= 0.12;
                  return (
                    <tr key={z.key}>
                      <th scope="row">
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
                          <span
                            style={{
                              width: 30,
                              height: 30,
                              borderRadius: 9,
                              background: '#F1F5F9',
                              color: '#334155',
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              flexShrink: 0,
                            }}
                          >
                            <Icon size={15} />
                          </span>
                          <span style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                            <span style={{ fontWeight: 600, color: '#0F172A' }}>{groupLabel(z.group)}</span>
                            <small style={{ fontSize: 10.5, color: '#94A3B8', fontWeight: 400 }}>{z.group}</small>
                          </span>
                        </span>
                      </th>
                      <td className="ltr-num">{faDigits(z.indicators)}</td>
                      <td className="ltr-num" style={{ color: z.frictions > 0 ? '#C25949' : '#64748B', fontWeight: 600 }}>
                        {faDigits(z.frictions)}
                      </td>
                      <td className="ltr-num" style={{ color: '#64748B' }}>
                        {faDigits(z.notApplicable)}
                      </td>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          <span
                            className="ltr-num"
                            style={{
                              minWidth: 44,
                              fontWeight: 700,
                              fontSize: 12.5,
                              color: isHigh ? '#C25949' : '#0F172A',
                            }}
                          >
                            {faRate(z.rate)}
                          </span>
                          <span
                            style={{
                              flex: 1,
                              height: 9,
                              borderRadius: 999,
                              background: '#F1F5F9',
                              overflow: 'hidden',
                            }}
                          >
                            <span
                              style={{
                                display: 'block',
                                height: '100%',
                                width: `${z.rate > 0 ? Math.max(barPct, 4) : 0}%`,
                                borderRadius: 999,
                                background: isHigh ? '#C25949' : '#4E94B8',
                              }}
                            />
                          </span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row" style={{ fontWeight: 700, color: '#0F172A' }}>
                    {totalLabel}
                  </th>
                  <td className="ltr-num" style={{ fontWeight: 700 }}>
                    {faDigits(rate.total.indicators)}
                  </td>
                  <td className="ltr-num" style={{ fontWeight: 700, color: '#C25949' }}>
                    {faDigits(rate.total.frictions)}
                  </td>
                  <td className="ltr-num" style={{ fontWeight: 700 }}>
                    {faDigits(rate.total.notApplicable)}
                  </td>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <span className="ltr-num" style={{ minWidth: 44, fontWeight: 800, fontSize: 13, color: '#1D2E42' }}>
                        {faRate(rate.total.rate)}
                      </span>
                      <span
                        style={{
                          flex: 1,
                          height: 9,
                          borderRadius: 999,
                          background: '#E2E8F0',
                          overflow: 'hidden',
                        }}
                      >
                        <span
                          style={{
                            display: 'block',
                            height: '100%',
                            width: `${rate.total.rate > 0 ? Math.max(Math.min(100, (rate.total.rate / scaleMax) * 100), 4) : 0}%`,
                            borderRadius: 999,
                            background: '#1D2E42',
                          }}
                        />
                      </span>
                    </div>
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}

        {rate.total.unanswered > 0 && (
          <p className="fr-card__note">
            {faDigits(rate.total.unanswered)} شاخص بی‌پاسخ مانده و طبق فرمول در مخرج باقی است.
          </p>
        )}
      </section>

      {/* Left (narrower): Results composition donut */}
      <section className="fr-card" style={{ margin: 0, display: 'flex', flexDirection: 'column' }}>
        <header className="fr-card__header" style={{ marginBottom: 8 }}>
          <div>
            <h3 className="fr-card__title">ترکیب نتایج ارزیابی</h3>
            <p style={{ margin: '4px 0 0', fontSize: 12, color: '#64748B' }}>
              توزیع وضعیت {faDigits(rate.total.indicators)} شاخص
            </p>
          </div>
        </header>
        <ResultsDonut total={rate.total} />
      </section>
    </div>
  );
};

/**
 * Reports 2 and 3: the ten highest-friction topics, overall or within one
 * zone. A topic's rate divides by that topic's own indicators only.
 */
export const TopTopicsSection: React.FC<{ rate: StoreFrictionRate; title: string; id: string }> = ({ rate, title, id }) => {
  const zonesWithFriction = rate.zones.filter((z) => fullFrictionTopics(rate, z.group).length > 0).map((z) => z.group);
  const [zone, setZone] = useState<string>('ALL');
  const active = zone !== 'ALL' && !zonesWithFriction.includes(zone) ? 'ALL' : zone;
  const top = fullFrictionTopics(rate, active === 'ALL' ? undefined : active);

  return (
    <section className="fr-card" aria-labelledby={id}>
      <header className="fr-card__header">
        <div>
          <h3 id={id} className="fr-card__title">{title}</h3>
        </div>
      </header>
      {zonesWithFriction.length > 0 && (
        <div className="fr-tabs" role="tablist" aria-label="منطقه">
          <button type="button" role="tab" aria-selected={active === 'ALL'} className="fr-tab" onClick={() => setZone('ALL')}>
            همه‌ی مناطق
          </button>
          {rate.zones
            .filter((z) => zonesWithFriction.includes(z.group))
            .map((z) => (
              <button
                key={z.group}
                type="button"
                role="tab"
                aria-selected={active === z.group}
                className="fr-tab"
                onClick={() => setZone(z.group)}
              >
                <Swatch group={z.group} />
                {groupLabel(z.group)}
              </button>
            ))}
        </div>
      )}
      {top.length ? (
        <RateBars
          ariaLabel="موضوعات با بیشترین نرخ اصطکاک"
          items={top.map((t) => ({
            key: t.key,
            label: t.subject,
            sublabel: groupLabel(t.group),
            rate: t.rate,
            frictions: t.frictions,
            assessable: assessable(t),
            color: zoneColor(t.group),
          }))}
        />
      ) : (
        <p className="fr-card__empty">موضوعی با اصطکاک ۱۰۰٪ وجود ندارد.</p>
      )}
    </section>
  );
};

/**
 * Chart: the ten topics with the highest NUMBER of frictions (not the rate). Bars are drawn against the
 * largest count, so a topic with ten frictions is longer than one with three of three.
 */
export const TopTopicsByCountSection: React.FC<{ rate: StoreFrictionRate; title: string; id: string }> = ({ rate, title, id }) => {
  const top = topFrictionTopicsByCount(rate, 10);
  const max = top[0]?.frictions || 1;
  return (
    <section className="fr-card" aria-labelledby={id}>
      <header className="fr-card__header">
        <div>
          <h3 id={id} className="fr-card__title">{title}</h3>
        </div>
      </header>
      {top.length ? (
        <div className="fr-bars" role="list" aria-label="موضوعات با بیشترین تعداد اصطکاک">
          {top.map((t, i) => (
            <div
              key={t.key}
              role="listitem"
              className="fr-bars__row"
              title={`${t.subject}: ${faDigits(t.frictions)} اصطکاک از ${faDigits(assessable(t))} شاخص قابل ارزیابی (${faRate(t.rate)})`}
            >
              <div className="fr-bars__label">
                <span className="fr-bars__rank ltr-num">{faDigits(i + 1)}</span>
                <span className="fr-bars__name">
                  {t.subject}
                  <small>{groupLabel(t.group)}</small>
                </span>
              </div>
              <div className="fr-bars__track">
                <span className="fr-bars__grid" aria-hidden="true" />
                <span className="fr-bars__bar" style={{ width: `${(t.frictions / max) * 100}%`, background: zoneColor(t.group) }} />
              </div>
              <div className="fr-bars__value">
                <b className="ltr-num">{faDigits(t.frictions)}</b>
                <small>
                  از {faDigits(assessable(t))} · {faRate(t.rate)}
                </small>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <p className="fr-card__empty">هیچ اصطکاکی ثبت نشده است.</p>
      )}
    </section>
  );
};

/** Branches of one brand: table + ranked bars, highest first. */
export const BranchSection: React.FC<{
  brandName: string;
  branches: BranchFrictionRate[];
  currentVisitId?: string;
  id: string;
}> = ({ brandName, branches, currentVisitId, id }) => (
  <section className="fr-card" aria-labelledby={id}>
    <header className="fr-card__header">
      <div>
        <h3 id={id} className="fr-card__title">مقایسه شعب برند {brandName}</h3>
      </div>
    </header>
    {branches.length >= 2 ? (
      <div className="fr-card__stack">
        <div className="fr-table-wrap">
          <table className="fr-table">
            <thead>
              <tr>
                <th scope="col">شعبه</th>
                <th scope="col">شاخص‌ها</th>
                <th scope="col" title="تعداد اصطکاک">FR</th>
                <th scope="col" title="غیرقابل ارزیابی">N/A</th>
                <th scope="col" title="نرخ اصطکاک = FR ÷ (شاخص‌ها − N/A)"><bdi dir="ltr">F%</bdi></th>
              </tr>
            </thead>
            <tbody>
              {branches.map((b) => (
                <tr key={b.key} className={b.visitId === currentVisitId ? 'is-current' : undefined}>
                  <th scope="row">
                    {b.branchName}
                    <small>{b.visitId === currentVisitId ? 'همین بازدید' : faDate(b.visitDate)}</small>
                  </th>
                  <td className="ltr-num">{faDigits(b.indicators)}</td>
                  <td className="ltr-num">{faDigits(b.frictions)}</td>
                  <td className="ltr-num">{faDigits(b.notApplicable)}</td>
                  <td className="ltr-num fr-table__rate">{faRate(b.rate)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <RateBars
          ariaLabel="نرخ اصطکاک شعب"
          items={branches.map((b) => ({
            key: b.key,
            label: b.branchName,
            sublabel: b.visitId === currentVisitId ? 'همین بازدید' : undefined,
            rate: b.rate,
            frictions: b.frictions,
            assessable: assessable(b),
            highlight: b.visitId === currentVisitId,
          }))}
        />
      </div>
    ) : (
      <p className="fr-card__empty">برای مقایسه، دست‌کم دو شعبه از برند {brandName} باید بازدید ثبت‌شده داشته باشند.</p>
    )}
  </section>
);

/* --- Store report ---------------------------------------------------------- */

interface FrictionRateReportProps {
  visit: VisitSession;
  /** Other visits, for the brand-wide branch comparison. */
  historyVisits?: VisitSession[];
}

export const FrictionRateReport: React.FC<FrictionRateReportProps> = ({ visit, historyVisits = [] }) => {
  const store = useMemo(() => computeStoreFrictionRate(visit.indicators, visit.responses), [visit.indicators, visit.responses]);
  const branches = useMemo(
    () => computeBrandFrictionRates(visit.brandName, historyVisits, visit),
    [visit, historyVisits],
  );

  if (!store.total.indicators) return null;

  return (
    <>
      <ZoneSection rate={store} id="fr-zones-title" title="نرخ اصطکاک به تفکیک منطقه" headline="نرخ اصطکاک کل فروشگاه" />
      <TopTopicsSection rate={store} id="fr-topics-title" title="موضوع‌های با اصطکاک ۱۰۰٪" />
      <TopTopicsByCountSection rate={store} id="fr-topics-count-title" title="۱۰ موضوع با بیشترین تعداد اصطکاک" />
      <BranchSection brandName={visit.brandName} branches={branches} currentVisitId={visit.id} id="fr-branches-title" />
    </>
  );
};
