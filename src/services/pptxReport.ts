import type { EvidencePhoto, Indicator, VisitSession } from '../types';
import {
  computeFrictionRate,
  computeStoreFrictionRate,
  latestVisitPerBranch,
  topFrictionTopicsByCount,
  type FrictionRateRow,
  type StoreFrictionRate,
} from '../engine/frModel';
import { faDigits } from '../utils/format';
import { RS_LOGO_DATA_URI } from '../assets/rsLogoData';

/*
 * PowerPoint export of the FR reports, matching the official Retail Solutions
 * "Report - FR Analysis" presentation structure, titles, and coordinates:
 *
 *   1. Cover:               «Friction & Reward | Analysis»
 *   2. Introduction:        «مقدمه»
 *   3. Executive Summary:   «Executive Summary» (2×2 framed sections with floating tabs)
 *   4. Evaluated Groups:    «گروه‌های مورد ارزیابی» (5 zone columns + total KPIs box)
 *   5. Stores Overview 1:   «ارزیابی فروشگاه‌ها در یک نگاه» (column chart + summary table + zone pie)
 *   6. Stores Overview 2:   «ارزیابی فروشگاه‌ها در یک نگاه» (all stores' radars on one slide, 3×2 grid)
 *   7. Per-Store (×2 each): «فروشگاه {شعبه}» + «ده Friction اصلی در فروشگاه {شعبه}» (with 2×2 photos when available)
 *   8. Zone Ranking:        «رتبه‌بندی فروشگاه‌ها بر حسب گروه Friction» (5 columns + downward red→green arrow)
 *   9. Common Top 10:       «ده اصطکاک اول مشترک در فروشگاه‌ها» (5 zone boxes + brand top-10 chart)
 *  10. Closing:             «با تشکر از شما»
 *
 * Theme: Retail Solutions Blue (#00A7F2), White (#FFFFFF), Gray (#64748B / #E2E8F0 / #F1F5F9), Navy/Black (#16213E).
 * Font: Vazirmatn.
 */

const BRAND_BLUE = '00A7F2';
const GREY = '64748B';
const INK = '1D2E42';
const BLUE = '007DAA';
const FONT = 'Vazirmatn';

const ZONES = ['FLOOR', 'SERVICES', 'TEAM', 'PRODUCT', 'CASH'] as const;
const ZONE_FA: Record<string, string> = {
  FLOOR: 'محوطه فروشگاه',
  SERVICES: 'کیفیت سرویس',
  TEAM: 'تیم فروشگاه',
  PRODUCT: 'محصول',
  CASH: 'صندوق',
};
const ZONE_HEAD: Record<string, string> = {
  FLOOR: 'محوطه فروش',
  SERVICES: 'کیفیت سرویس',
  TEAM: 'پرسنل',
  PRODUCT: 'محصول',
  CASH: 'صندوق (پرداخت)',
};
const ZONE_EN: Record<string, string> = {
  FLOOR: 'Floor',
  SERVICES: 'Services',
  TEAM: 'Team',
  PRODUCT: 'Product',
  CASH: 'Cash',
};
const ZONE_COLOR: Record<string, string> = {
  FLOOR: '00A7F2',
  SERVICES: '0077B6',
  TEAM: '16213E',
  PRODUCT: '475569',
  CASH: '94A3B8',
};

type Slide = any;

const pctNum = (rate: number) => Math.round(rate * 1000) / 10;
const pctEn = (rate: number) => `${Math.round(rate * 100)}%`;
const pctFa = (rate: number) => `٪${faDigits(Math.round(rate * 100))}`;
const clip = (t: string, n = 40) => (t.length > n ? `${t.slice(0, n - 1)}…` : t);

/** 1404/09/24 style date (Persian calendar, zero padded, Persian digits). */
function jalali(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const parts = new Intl.DateTimeFormat('en-u-ca-persian', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(d);
  const g = (t: string) => parts.find((p) => p.type === t)?.value || '';
  return faDigits(`${g('year')}/${g('month')}/${g('day')}`);
}

/**
 * Standard content slide frame matching the sample template:
 * - Rotated rounded diamond corner (top-right on intro slides, top-left on data slides)
 * - Right-aligned Persian slide title at (x=0.75, y=0.40, w=11.35, h=0.90)
 * - Official Retail Solutions logo at bottom-left (x=0.09, y=6.84, w=0.72, h=0.58)
 * - No client brand name in the footer
 */
function frame(pptx: any, title: string, corner: 'left' | 'right' = 'left'): Slide {
  const slide = pptx.addSlide();
  slide.background = { color: 'FFFFFF' };
  if (corner === 'right') {
    slide.addShape('roundRect', {
      x: 12.77,
      y: 0.21,
      w: 1.48,
      h: 1.48,
      rectRadius: 0.14,
      rotate: 45,
      fill: { color: BRAND_BLUE },
      line: { color: BRAND_BLUE },
    });
  } else {
    slide.addShape('roundRect', {
      x: -1.03,
      y: 0.27,
      w: 1.48,
      h: 1.48,
      rectRadius: 0.14,
      rotate: 45,
      fill: { color: BRAND_BLUE },
      line: { color: BRAND_BLUE },
    });
  }
  slide.addText(title, {
    x: 0.75,
    y: 0.4,
    w: 11.35,
    h: 0.9,
    fontFace: FONT,
    fontSize: 32,
    bold: true,
    color: INK,
    align: 'right',
    valign: 'middle',
    rtlMode: true,
    fit: 'shrink',
  });
  slide.addImage({ data: RS_LOGO_DATA_URI, x: 0.09, y: 6.84, w: 0.72, h: 0.58 });
  return slide;
}

/** Brand-blue framed rounded container for charts, tables, and text blocks. */
function box(slide: Slide, x: number, y: number, w: number, h: number, fill = 'FFFFFF') {
  slide.addShape('roundRect', {
    x,
    y,
    w,
    h,
    rectRadius: 0.12,
    fill: { color: fill },
    line: { color: BRAND_BLUE, width: 1.75 },
  });
}

/** Filled brand-blue pill tab (for store names or zone headers). */
function pill(slide: Slide, text: string, x: number, y: number, w: number, h = 0.26, fontSize = 11) {
  slide.addText(text, {
    x,
    y,
    w,
    h,
    fontFace: FONT,
    fontSize,
    bold: true,
    color: 'FFFFFF',
    align: 'center',
    valign: 'middle',
    rtlMode: true,
    shape: 'roundRect',
    rectRadius: 0.08,
    fill: { color: BRAND_BLUE },
  });
}

/** White pill label sitting on top of a framed box border (used in Executive Summary). */
function floatingHeader(slide: Slide, text: string, boxX: number, boxY: number, boxW: number, pillW = 2.4) {
  const x = boxX + (boxW - pillW) / 2;
  slide.addText(text, {
    x,
    y: boxY - 0.21,
    w: pillW,
    h: 0.42,
    fontFace: FONT,
    fontSize: 15,
    bold: true,
    color: INK,
    align: 'center',
    valign: 'middle',
    rtlMode: true,
    shape: 'roundRect',
    rectRadius: 0.08,
    fill: { color: 'FFFFFF' },
    line: { color: BRAND_BLUE, width: 1.25 },
  });
}

/** Downward red-to-green arrow: highest friction (red) at the top, pointing down to lowest friction (green) at the bottom. */
function arrow(slide: Slide, x: number, y: number, w: number, h: number) {
  const head = Math.min(w * 0.6, h * 0.2);
  const steps = 14;
  const from = [255, 26, 0];
  const to = [16, 176, 80];
  const bodyW = w * 0.5;
  const shaftH = Math.max(0.1, h - head);
  for (let i = 0; i < steps; i++) {
    const t = i / (steps - 1);
    const c = from
      .map((f, k) => Math.round(f + (to[k] - f) * t).toString(16).padStart(2, '0'))
      .join('');
    slide.addShape('rect', {
      x: x + (w - bodyW) / 2,
      y: y + (shaftH / steps) * i,
      w: bodyW,
      h: shaftH / steps + 0.01,
      fill: { color: c },
      line: { color: c },
    });
  }
  slide.addShape('triangle', {
    x,
    y: y + shaftH,
    w,
    h: head,
    rotate: 180,
    fill: { color: '10B050' },
    line: { color: '10B050' },
  });
}

function zoneRateMap(rate: StoreFrictionRate): Record<string, FrictionRateRow | undefined> {
  return Object.fromEntries(rate.zones.map((z) => [z.group, z]));
}

function radar(
  pptx: any,
  slide: Slide,
  rate: StoreFrictionRate,
  x: number,
  y: number,
  w: number,
  h: number,
  axisMax: number,
  fontSize = 11,
  compactLabels = false,
) {
  const map = zoneRateMap(rate);
  const labels = ZONES.map((z) => {
    const p = faDigits(Math.round((map[z]?.rate || 0) * 100));
    return `${ZONE_FA[z]}\n٪${p}`;
  });
  slide.addChart(
    pptx.charts.RADAR,
    [{ name: 'نرخ اصطکاک (٪)', labels, values: ZONES.map((z) => pctNum(map[z]?.rate || 0)) }],
    {
      x,
      y,
      w,
      h,
      radarStyle: 'marker',
      chartColors: [BRAND_BLUE],
      lineSize: compactLabels ? 2.25 : 2.75,
      catAxisLabelFontFace: FONT,
      catAxisLabelFontSize: fontSize,
      catAxisLabelColor: INK,
      valAxisHidden: false,
      valAxisMinVal: 0,
      valAxisMaxVal: axisMax,
      valAxisMajorUnit: Math.max(5, Math.round(axisMax / 4)),
      valGridLine: { color: 'CBD5E1', size: 0.75 },
      showValue: false,
      showLegend: false,
    },
  );
}

const axisMaxFor = (values: number[]) => Math.max(10, Math.ceil(Math.max(...values, 0) / 10) * 10);

const cell = (text: string, o: Record<string, unknown> = {}) => ({
  text,
  options: {
    fontFace: FONT,
    fontSize: 13,
    color: INK,
    align: 'center',
    valign: 'middle',
    border: { type: 'solid', pt: 1, color: 'CBD5E1' },
    ...o,
  },
});

/* --- Slide 1: Cover («Friction & Reward | Analysis») ----------------------- */

function coverSlide(pptx: any, subtitle: string, dateIso?: string) {
  const slide = pptx.addSlide();
  slide.background = { color: 'FFFFFF' };

  // Left architectural dark-navy panel (x=0..6.67, y=0..6.31) with subtle RS geometric open-square motif
  slide.addShape('rect', { x: 0, y: 0, w: 6.67, h: 6.31, fill: { color: INK }, line: { color: INK } });
  // Geometric open-square lines echoing the official Retail Solutions mark
  slide.addShape('rect', { x: 1.45, y: 1.15, w: 3.1, h: 0.14, fill: { color: BRAND_BLUE }, line: { color: BRAND_BLUE } });
  slide.addShape('rect', { x: 1.45, y: 1.15, w: 0.14, h: 4.0, fill: { color: BRAND_BLUE }, line: { color: BRAND_BLUE } });
  slide.addShape('rect', { x: 1.45, y: 5.01, w: 3.1, h: 0.14, fill: { color: BRAND_BLUE }, line: { color: BRAND_BLUE } });
  slide.addShape('rect', { x: 4.41, y: 1.15, w: 0.14, h: 0.85, fill: { color: BRAND_BLUE }, line: { color: BRAND_BLUE } });
  slide.addShape('rect', { x: 4.41, y: 4.3, w: 0.14, h: 0.85, fill: { color: BRAND_BLUE }, line: { color: BRAND_BLUE } });
  slide.addText('CUSTOMER EXPERIENCE\nAUDIT REPORT', {
    x: 2.0,
    y: 2.55,
    w: 3.8,
    h: 1.2,
    fontFace: FONT,
    fontSize: 16,
    bold: true,
    color: 'FFFFFF',
    align: 'left',
    valign: 'middle',
  });

  // Right panel frame & titles (matching slide1.xml coordinates)
  slide.addShape('rect', {
    x: 6.67,
    y: 0.8,
    w: 5.88,
    h: 5.51,
    fill: { color: 'F8FAFC' },
    line: { color: 'E2E8F0', width: 1 },
  });
  slide.addShape('rect', {
    x: 6.67,
    y: 3.35,
    w: 5.88,
    h: 2.96,
    fill: { color: 'F1F5F9' },
    line: { color: 'E2E8F0', width: 1 },
  });

  slide.addText(
    [
      { text: 'Friction & Reward', options: { fontSize: 30, bold: true, color: INK, breakLine: true } },
      { text: 'Analysis', options: { fontSize: 28, bold: true, color: BRAND_BLUE } },
    ],
    {
      x: 7.2,
      y: 1.15,
      w: 4.85,
      h: 1.5,
      fontFace: FONT,
      align: 'center',
      valign: 'middle',
    },
  );

  slide.addText(subtitle, {
    x: 7.1,
    y: 3.65,
    w: 5.05,
    h: 1.35,
    fontFace: FONT,
    fontSize: 20,
    bold: true,
    color: INK,
    align: 'center',
    valign: 'middle',
    rtlMode: true,
  });

  if (dateIso) {
    slide.addText(`تاریخ گزارش: ${jalali(dateIso)}`, {
      x: 7.1,
      y: 5.15,
      w: 5.05,
      h: 0.45,
      fontFace: FONT,
      fontSize: 13,
      color: GREY,
      align: 'center',
      valign: 'middle',
      rtlMode: true,
    });
  }

  // Bottom bar: official Retail Solutions logo centered (no client brand name)
  slide.addImage({ data: RS_LOGO_DATA_URI, x: 6.08, y: 6.44, w: 1.18, h: 0.96 });
}

/* --- Slide 2: Introduction («مقدمه») --------------------------------------- */

function introSlide(pptx: any, brand: string) {
  const slide = frame(pptx, 'مقدمه', 'right');
  const targetText = brand ? `فروشگاه‌های برند ${brand}` : 'فروشگاه‌های منتخب';
  slide.addText(
    [
      {
        text: 'یکی از جدیدترین ابزارهای بررسی عملکرد عملیات فروشگاه‌ها، روش ',
        options: { color: INK },
      },
      {
        text: 'Friction & Reward Analysis',
        options: { bold: true, color: BRAND_BLUE },
      },
      {
        text: ' است که طی دهه اخیر محبوبیت بسیار زیادی در صنعت ریتیل جهان پیدا نموده و برای اولین بار توسط شرکت ریتیل سلوشنز در ایران پیاده‌سازی و اجرا شده است.\n\n',
        options: { color: INK },
      },
      {
        text: 'در این سیستم، فروشگاه توسط یک ',
        options: { color: INK },
      },
      {
        text: 'چک‌لیست استاندارد',
        options: { bold: true, color: INK },
      },
      {
        text: ' برای آن شاخه از صنعت ریتیل (با قابلیت شخصی‌سازی برای برند و نوع فعالیت آن) مورد بررسی قرار گرفته و ',
        options: { color: INK },
      },
      {
        text: 'عوامل آسیب‌زننده به تجربه خرید',
        options: { bold: true, color: INK },
      },
      {
        text: ' در نواحی مختلف فروشگاه سنجیده و ارزیابی می‌شوند.\n\n',
        options: { color: INK },
      },
      {
        text: `در این گزارش، عوامل آسیب‌زننده به تجربه خرید در ${targetText} مورد بررسی قرار گرفته است.`,
        options: { bold: true, color: INK },
      },
    ],
    {
      x: 0.75,
      y: 2.0,
      w: 11.35,
      h: 4.35,
      fontFace: FONT,
      fontSize: 19,
      align: 'right',
      valign: 'middle',
      rtlMode: true,
      lineSpacingMultiple: 1.35,
    },
  );
}

/* --- Slide 3: Executive Summary («Executive Summary») ---------------------- */

function executiveSummarySlide(pptx: any, visits: VisitSession[], brand: string) {
  const slide = frame(pptx, 'Executive Summary', 'right');
  const brandRate = computeFrictionRate(visits);
  const sortedZones = [...brandRate.zones].sort((a, b) => b.rate - a.rate);
  const topZones = sortedZones.filter((z) => z.frictions > 0).slice(0, 2);
  const topTopics = topFrictionTopicsByCount(brandRate, 3);

  // 2×2 boxes matching slide3.xml coordinates
  box(slide, 6.54, 1.84, 5.56, 2.31);
  floatingHeader(slide, 'تعریف اصطکاک', 6.54, 1.84, 5.56, 2.2);
  slide.addText(
    'در این گزارش، اصطکاک (Friction) به هر عامل محیطی، فرآیندی یا انسانی گفته می‌شود که:\n• سرعت حرکت و تصمیم‌گیری مشتری را کاهش داده،\n• موجب سردرگمی، تردید یا بی‌اعتمادی شده،\n• تجربه حضور و خرید در فروشگاه را دشوار یا فرسایشی نماید.\nاین اصطکاک‌ها به‌صورت گروه‌بندی‌شده در نقاط مختلف فروشگاه بررسی شده‌اند.',
    {
      x: 6.72,
      y: 2.08,
      w: 5.2,
      h: 1.95,
      fontFace: FONT,
      fontSize: 12.5,
      color: INK,
      align: 'right',
      valign: 'top',
      rtlMode: true,
      lineSpacingMultiple: 1.25,
    },
  );

  box(slide, 0.75, 1.84, 5.56, 2.31);
  floatingHeader(slide, 'هدف و روش ارزیابی', 0.75, 1.84, 5.56, 2.45);
  slide.addText(
    `این گزارش در پی ارزیابی کیفیت تجربه مشتری در فروشگاه‌های ${brand || 'منتخب'} است که با استفاده از چک‌لیست ساختاریافته، عوامل ایجادکننده اصطکاک را به‌صورت میدانی شناسایی کرده است.\nتمرکز این ارزیابی بر موارد ذیل می‌باشد:\n• شناسایی الگوهای اصطکاک در فروشگاه‌ها (منفرد / تکرارشونده)\n• شناسایی موارد غیرقابل انطباق (N/A) و محاسبه شاخص وزنی اصطکاک`,
    {
      x: 0.93,
      y: 2.08,
      w: 5.2,
      h: 1.95,
      fontFace: FONT,
      fontSize: 12.5,
      color: INK,
      align: 'right',
      valign: 'top',
      rtlMode: true,
      lineSpacingMultiple: 1.25,
    },
  );

  box(slide, 6.54, 4.5, 5.56, 2.13);
  floatingHeader(slide, 'نتیجه‌گیری', 6.54, 4.5, 5.56, 2.0);
  const zoneText = topZones.length
    ? `بیشترین نرخ اصطکاک در بخش‌های «${topZones.map((z) => ZONE_FA[z.group] || z.group).join('» و «')}» مشاهده شده است.`
    : 'در ارزیابی انجام‌شده اصطکاک قابل‌توجهی ثبت نشده است.';
  slide.addText(
    `یافته‌های این ارزیابی در ${faDigits(visits.length)} شعبه نشان می‌دهد:\n• مجموعاً ${faDigits(brandRate.total.frictions)} مورد اصطکاک (نرخ کل ${pctFa(brandRate.total.rate)}) شناسایی شده است.\n• ${zoneText}\n• رفع اصطکاک‌های پرتکرار مستقیماً موجب ارتقای تجربه خرید و تصویر برند می‌شود.`,
    {
      x: 6.72,
      y: 4.74,
      w: 5.2,
      h: 1.78,
      fontFace: FONT,
      fontSize: 12.5,
      color: INK,
      align: 'right',
      valign: 'top',
      rtlMode: true,
      lineSpacingMultiple: 1.25,
    },
  );

  box(slide, 0.75, 4.5, 5.56, 2.13);
  floatingHeader(slide, 'راهکارهای پیشنهادی', 0.75, 4.5, 5.56, 2.55);
  const actionBullets = topTopics.length
    ? topTopics.map((t, idx) => `${faDigits(idx + 1)}. اولویت‌دهی به اصلاح «${t.subject}» (${faDigits(t.frictions)} مورد ثبت‌شده)`).join('\n')
    : '۱. حفظ استانداردهای فعلی و پایش دوره‌ای تجربه مشتری در شعب';
  slide.addText(
    `اقدامات کلیدی پیشنهادی بر پایهٔ پرتکرارترین یافته‌ها:\n${actionBullets}\n• همسان‌سازی استانداردهای اجرایی بین شعب و بازبینی دوره‌ای چک‌لیست.`,
    {
      x: 0.93,
      y: 4.74,
      w: 5.2,
      h: 1.78,
      fontFace: FONT,
      fontSize: 12.5,
      color: INK,
      align: 'right',
      valign: 'top',
      rtlMode: true,
      lineSpacingMultiple: 1.25,
    },
  );
}

/* --- Slide 4: Evaluated Groups («گروه‌های مورد ارزیابی») ------------------- */

function evaluatedGroupsSlide(pptx: any, indicators: Indicator[], brand: string) {
  if (!indicators.length) return;
  const slide = frame(pptx, 'گروه‌های مورد ارزیابی', 'right');

  // Symmetrical 5 RTL columns above a full-width total KPI bar (no overlap)
  const colXs = [10.01, 7.71, 5.42, 3.13, 0.83];
  const colW = 2.09;
  const boxY = 2.56;
  const boxH = 2.58;

  ZONES.forEach((z, idx) => {
    const x = colXs[idx];
    const zoneInds = indicators.filter((i) => i.group === z);
    const subjects = Array.from(new Set(zoneInds.map((i) => i.subject?.trim()).filter(Boolean)));

    pill(slide, `${ZONE_FA[z]}\n(${faDigits(zoneInds.length)})`, x, 1.88, colW, 0.58, 13);
    box(slide, x, boxY, colW, boxH);

    const maxItems = 6;
    const shownSubjects = subjects.slice(0, maxItems).map((s) => clip(s, 22));
    const listText = shownSubjects.length
      ? shownSubjects.join('\n') + (subjects.length > maxItems ? `\n+ ${faDigits(subjects.length - maxItems)} موضوع دیگر` : '')
      : '—';

    slide.addText(listText, {
      x: x + 0.08,
      y: boxY + 0.08,
      w: colW - 0.16,
      h: boxH - 0.16,
      fontFace: FONT,
      fontSize: 10,
      color: INK,
      align: 'center',
      valign: 'middle',
      rtlMode: true,
      fit: 'shrink',
      lineSpacingMultiple: 1.15,
    });
  });

  // Full-width bottom total KPIs box cleanly below all 5 columns
  box(slide, 0.83, 5.3, 11.27, 1.08, 'F8FAFC');
  slide.addText(
    `کل شاخص‌های مورد بررسی در ارزیابی تجربه مشتری فروشگاه‌های ${brand || 'منتخب'} = ${faDigits(indicators.length)}`,
    {
      x: 1.0,
      y: 5.4,
      w: 10.93,
      h: 0.88,
      fontFace: FONT,
      fontSize: 20,
      bold: true,
      color: INK,
      align: 'center',
      valign: 'middle',
      rtlMode: true,
      fit: 'shrink',
    },
  );
}

/* --- Slide 5: Stores At a Glance 1 («ارزیابی فروشگاه‌ها در یک نگاه») ------- */

function atAGlance(pptx: any, visits: VisitSession[]) {
  const slide = frame(pptx, 'ارزیابی فروشگاه‌ها در یک نگاه', 'left');
  const rows = visits
    .map((v) => ({ name: v.branchName, rate: computeStoreFrictionRate(v.indicators, v.responses) }))
    .sort((a, b) => b.rate.total.rate - a.rate.total.rate);

  // 1. Left Box: Insight bullet + Bar Chart (x=0.75, y=1.99, w=5.43, h=4.59)
  box(slide, 0.75, 1.99, 5.43, 4.59);

  if (rows.length >= 2) {
    const maxR = rows[0].rate.total.rate;
    const minR = rows[rows.length - 1].rate.total.rate;
    const bullet =
      minR > 0.005
        ? `* اختلاف اصطکاک بین اولین و آخرین فروشگاه ${faDigits((Math.round((maxR / minR) * 10) / 10).toString().replace('.', '٫'))} برابر می‌باشد.`
        : `* بالاترین نرخ اصطکاک مربوط به شعبه «${rows[0].name}» (${pctFa(maxR)}) است.`;
    slide.addText(bullet, {
      x: 1.0,
      y: 2.12,
      w: 4.95,
      h: 0.45,
      fontFace: FONT,
      fontSize: 12,
      bold: true,
      color: INK,
      align: 'right',
      valign: 'middle',
      rtlMode: true,
    });
  }

  slide.addChart(
    pptx.charts.BAR,
    [{ name: 'اصطکاک کلی فروشگاه', labels: rows.map((r) => clip(r.name, 16)), values: rows.map((r) => pctNum(r.rate.total.rate)) }],
    {
      x: 0.95,
      y: rows.length >= 2 ? 2.65 : 2.15,
      w: 5.08,
      h: rows.length >= 2 ? 3.8 : 4.3,
      barDir: 'col',
      chartColors: [BRAND_BLUE],
      barGapWidthPct: 80,
      catAxisLabelFontFace: FONT,
      catAxisLabelFontSize: 10.5,
      catAxisLabelColor: INK,
      valAxisLabelFontFace: FONT,
      valAxisLabelFontSize: 10,
      valAxisLabelColor: GREY,
      valAxisMinVal: 0,
      valAxisLabelFormatCode: '0"%"',
      valGridLine: { color: 'E2E8F0', size: 0.5 },
      showValue: true,
      dataLabelFormatCode: '0"%"',
      dataLabelFontSize: 11,
      dataLabelFontFace: FONT,
      dataLabelColor: INK,
      dataLabelPosition: 'outEnd',
      showValAxisTitle: true,
      valAxisTitle: 'اصطکاک کلی فروشگاه',
      valAxisTitleFontFace: FONT,
      valAxisTitleFontSize: 11,
      valAxisTitleColor: GREY,
      showLegend: false,
    },
  );

  // 2. Top-Right Box: Summary Table + Footnote + Arrow (x=6.67, y=1.99, w=5.43, h=2.25)
  box(slide, 6.67, 1.99, 5.43, 2.25);
  const hdr = ['فروشگاه', 'تعداد اصطکاک', 'N/A', 'اصطکاک کلی'].map((t) =>
    cell(t, {
      bold: true,
      color: 'FFFFFF',
      fill: { color: BRAND_BLUE },
      fontFace: FONT,
      fontSize: 12,
      border: { type: 'solid', pt: 1, color: 'FFFFFF' },
    }),
  );
  const body = rows.map((r, i) =>
    [
      r.name,
      faDigits(r.rate.total.frictions),
      faDigits(r.rate.total.notApplicable),
      pctFa(r.rate.total.rate),
    ].map((t) =>
      cell(t, {
        fontFace: FONT,
        fontSize: rows.length > 7 ? 10 : 11.5,
        bold: true,
        fill: { color: i % 2 === 0 ? 'E6F6FE' : 'F8FAFC' },
        border: { type: 'solid', pt: 1, color: 'FFFFFF' },
        rtlMode: true,
      }),
    ),
  );
  const rowH = Math.min(0.32, 1.62 / Math.max(rows.length + 1, 1));
  slide.addTable([hdr, ...body], { x: 6.75, y: 2.05, w: 5.27, colW: [1.52, 1.45, 1.0, 1.3], rowH });

  const totalIndicators = Math.max(...rows.map((r) => r.rate.total.indicators), 0);
  slide.addText(`* کل شاخص‌های مورد بررسی در ارزیابی تجربه مشتری = ${faDigits(totalIndicators)}`, {
    x: 6.75,
    y: 3.88,
    w: 5.27,
    h: 0.3,
    fontFace: FONT,
    fontSize: 10,
    color: INK,
    align: 'right',
    rtlMode: true,
  });
  if (rows.length >= 2) {
    arrow(slide, 12.16, 2.45, 0.38, 1.5);
  }

  // 3. Bottom-Right Box: Zone Share Pie Chart + Insight Callout (x=6.67, y=4.46, w=5.43, h=2.12)
  box(slide, 6.67, 4.46, 5.43, 2.12);
  const zoneFr = ZONES.map((z) => rows.reduce((n, r) => n + (zoneRateMap(r.rate)[z]?.frictions || 0), 0));
  const totalFr = zoneFr.reduce((a, b) => a + b, 0);
  if (totalFr > 0) {
    // Two concise analytical bullets on the left side of the pie box, matching slide6.xml
    const rankedZones = ZONES.map((z, idx) => ({ z, count: zoneFr[idx] })).sort((a, b) => b.count - a.count);
    const top1Share = Math.round((rankedZones[0].count / totalFr) * 100);
    const top2Share = rankedZones[1] ? Math.round(((rankedZones[0].count + rankedZones[1].count) / totalFr) * 100) : top1Share;
    slide.addText(
      [
        {
          text: `* ${faDigits(top1Share)}٪ از کل اصطکاک‌های شناسایی‌شده مربوط به بخش «${ZONE_FA[rankedZones[0].z]}» است.\n\n`,
          options: { color: INK },
        },
        {
          text: rankedZones[1]?.count
            ? `* در مجموع ${faDigits(top2Share)}٪ از کل اصطکاک‌ها در دو بخش «${ZONE_FA[rankedZones[0].z]}» و «${ZONE_FA[rankedZones[1].z]}» متمرکز شده‌اند.`
            : `* تمرکز اصلی بهبود تجربه مشتری در بخش «${ZONE_FA[rankedZones[0].z]}» قرار دارد.`,
          options: { color: GREY },
        },
      ],
      {
        x: 6.76,
        y: 4.56,
        w: 1.88,
        h: 1.9,
        fontFace: FONT,
        fontSize: 10,
        align: 'right',
        valign: 'middle',
        rtlMode: true,
        lineSpacingMultiple: 1.25,
      },
    );

    slide.addChart(
      pptx.charts.PIE,
      [{ name: 'سهم اصطکاک هر منطقه', labels: ZONES.map((z) => ZONE_FA[z]), values: zoneFr }],
      {
        x: 8.58,
        y: 4.5,
        w: 3.45,
        h: 2.02,
        chartColors: ZONES.map((z) => ZONE_COLOR[z]),
        showPercent: true,
        showValue: false,
        dataLabelFormatCode: '0%',
        dataLabelFontSize: 10,
        dataLabelFontFace: FONT,
        dataLabelColor: 'FFFFFF',
        showLegend: true,
        legendPos: 'r',
        legendFontFace: FONT,
        legendFontSize: 10,
      },
    );
  }
}

/* --- Slide 6: Stores At a Glance 2 — All Radars on One Slide («ارزیابی فروشگاه‌ها در یک نگاه») */

function allRadarsAtAGlance(pptx: any, visits: VisitSession[]) {
  const rates = visits
    .map((v) => ({ v, rate: computeStoreFrictionRate(v.indicators, v.responses) }))
    .sort((a, b) => b.rate.total.rate - a.rate.total.rate);
  if (!rates.length) return;

  const slide = frame(pptx, 'ارزیابی فروشگاه‌ها در یک نگاه', 'left');
  const n = rates.length;

  // Match slide7.xml 3×2 grid geometry (x=8.30, 4.52, 0.75; row1 y=1.84 h=2.22 with top pill; row2 y=4.14 h=2.29 with bottom pill)
  const cols =
    n <= 3 ? n :
    n === 4 ? 2 :
    n <= 6 ? 3 :
    n <= 8 ? 4 :
    Math.ceil(Math.sqrt(n * 1.6));
  const rows = Math.ceil(n / cols);

  const areaLeft = 0.75;
  const areaRight = 12.02;
  const gapX = 0.06;
  const gapY = rows === 2 ? 0.08 : 0.28;
  const areaTop = 1.84;
  const areaBottom = 6.43;

  const cellW = (areaRight - areaLeft - (cols - 1) * gapX) / cols;
  const cellH = (areaBottom - areaTop - (rows - 1) * gapY) / rows;
  const pillW = Math.min(1.65, cellW * 0.55);
  const pillH = 0.24;
  const fontSize = rows === 1 && cols <= 2 ? 11 : cols <= 3 && rows <= 2 ? 9 : 8;
  const compactLabels = n >= 4;
  const axisMax = axisMaxFor(rates.flatMap((r) => ZONES.map((z) => pctNum(zoneRateMap(r.rate)[z]?.rate || 0))));

  rates.forEach((r, i) => {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = areaRight - cellW - col * (cellW + gapX);
    const y = areaTop + row * (cellH + gapY);
    box(slide, x, y, cellW, cellH);

    // Exactly like slide7.xml: top row pill sits ABOVE top border (y - 0.24), bottom row pill sits BELOW bottom border (y + cellH + 0.01)
    const pillX = x + (cellW - pillW) / 2;
    const pillY = rows === 2 && row === 1 ? y + cellH + 0.01 : y - pillH - 0.01;
    pill(slide, clip(r.v.branchName, 20), pillX, pillY, pillW, pillH, 10.5);

    if (cols <= 2) {
      // Wide card (1-4 branches): radar on the left, clean executive KPI column on the right
      const infoW = Math.min(1.95, cellW * 0.36);
      const dividerX = x + cellW - infoW - 0.14;
      slide.addShape('line', {
        x: dividerX,
        y: y + 0.24,
        w: 0,
        h: cellH - 0.48,
        line: { color: 'E2E8F0', width: 1 },
      });

      const topZone = [...r.rate.zones].sort((a, b) => b.rate - a.rate)[0];
      const topZoneText =
        topZone && topZone.frictions > 0
          ? `کانون اصلی:\n${ZONE_FA[topZone.group] || topZone.group} (${pctFa(topZone.rate)})`
          : 'بدون اصطکاک ثبت‌شده';

      slide.addText(
        [
          { text: `${pctFa(r.rate.total.rate)}\n`, options: { fontSize: 24, bold: true, color: BRAND_BLUE } },
          { text: 'نرخ کل اصطکاک\n\n', options: { fontSize: 9.5, color: GREY } },
          {
            text: `${faDigits(r.rate.total.frictions)} مورد از ${faDigits(r.rate.total.indicators)} شاخص\n`,
            options: { fontSize: 10, bold: true, color: INK },
          },
          { text: topZoneText, options: { fontSize: 9.5, color: GREY } },
        ],
        {
          x: dividerX + 0.1,
          y: y + 0.16,
          w: infoW,
          h: cellH - 0.32,
          fontFace: FONT,
          align: 'right',
          valign: 'middle',
          rtlMode: true,
          fit: 'shrink',
          lineSpacingMultiple: 1.18,
        },
      );

      radar(
        pptx,
        slide,
        r.rate,
        x + 0.08,
        y + 0.02,
        dividerX - x - 0.14,
        cellH - 0.04,
        axisMax,
        fontSize,
        compactLabels,
      );
    } else {
      radar(pptx, slide, r.rate, x + 0.04, y + 0.04, cellW - 0.08, cellH - 0.08, axisMax, fontSize, compactLabels);
    }
  });
}

/* --- Store Slide A: «فروشگاه {شعبه}» (matching slide8, 10, 12, 14, 16) ----- */

function storePage(pptx: any, visit: VisitSession) {
  const rate = computeStoreFrictionRate(visit.indicators, visit.responses);
  if (!rate.total.indicators) return;
  const slide = frame(pptx, `فروشگاه ${visit.branchName}`, 'left');
  const map = zoneRateMap(rate);

  const head = ['گروه', 'شاخص‌ها', 'اصطکاک', 'N/A', 'نرخ'].map((t) =>
    cell(t, {
      bold: true,
      fill: { color: BRAND_BLUE },
      color: 'FFFFFF',
      border: { type: 'solid', pt: 1, color: 'CBD5E1' },
      rtlMode: true,
    }),
  );
  const rows = ZONES.map((z, idx) => {
    const r = map[z];
    const rowFill = idx % 2 === 0 ? 'F8FAFC' : 'FFFFFF';
    return [
      cell(ZONE_FA[z], { bold: true, align: 'right', fill: { color: rowFill }, rtlMode: true }),
      cell(faDigits(r?.indicators ?? 0), { fill: { color: rowFill } }),
      cell(faDigits(r?.frictions ?? 0), { fill: { color: rowFill } }),
      cell(faDigits(r?.notApplicable ?? 0), { fill: { color: rowFill } }),
      cell(pctFa(r?.rate ?? 0), { bold: true, fill: { color: rowFill } }),
    ];
  });
  const t = rate.total;
  const total = [
    cell('مجموع', { bold: true, color: BLUE, align: 'right', fill: { color: 'E6F6FE' }, rtlMode: true }),
    ...[faDigits(t.indicators), faDigits(t.frictions), faDigits(t.notApplicable), pctFa(t.rate)].map((v) =>
      cell(v, { bold: true, color: BLUE, fill: { color: 'E6F6FE' } }),
    ),
  ];
  slide.addTable([head, ...rows, total], {
    x: 0.75,
    y: 1.99,
    w: 5.44,
    colW: [1.15, 1.25, 1.25, 0.8, 0.99],
    rowH: 0.34,
  });

  // Visit metadata below table (matching slide8.xml x=0.86, y=4.40, w=5.32, h=2.22)
  const lines: [string, string][] = [['تاریخ بازدید', jalali(visit.completedAt || visit.startedAt)]];
  if (visit.supervisorName) lines.push(['نام مدیر', visit.supervisorName]);
  lines.push(['نام ارزیاب', visit.auditorName || '—']);
  if (visit.evaluatorCode) lines.push(['کد ارزیاب', faDigits(visit.evaluatorCode)]);
  lines.forEach(([label, value], i) => {
    slide.addText(
      [
        { text: `${label}: `, options: { color: GREY } },
        { text: value, options: { bold: true, color: INK } },
      ],
      {
        x: 0.75,
        y: 4.55 + i * 0.48,
        w: 5.44,
        h: 0.46,
        fontFace: FONT,
        fontSize: 18,
        align: 'right',
        valign: 'middle',
        rtlMode: true,
      },
    );
  });

  // Right framed radar chart (matching slide8.xml x=6.67, y=1.99, w=5.51, h=4.59)
  box(slide, 6.67, 1.99, 5.51, 4.59);
  radar(
    pptx,
    slide,
    rate,
    6.75,
    2.06,
    5.35,
    4.45,
    axisMaxFor(ZONES.map((z) => pctNum(map[z]?.rate || 0))),
    11,
    false,
  );
}

/* --- Store Slide B: «ده Friction اصلی در فروشگاه {شعبه}» (matching slide9..17) */

function collectStorePhotos(visit: VisitSession): { photo: EvidencePhoto; caption: string }[] {
  const out: { photo: EvidencePhoto; caption: string }[] = [];
  for (const ind of visit.indicators) {
    const resp = visit.responses?.[ind.id];
    if (resp?.answerState !== 'FRICTION' || !resp.photos?.length) continue;
    for (const p of resp.photos) {
      if (p.url && p.url.startsWith('data:image/')) {
        out.push({
          photo: p,
          caption: clip(resp.comment?.trim() || p.caption?.trim() || ind.subject, 26),
        });
      }
      if (out.length >= 4) return out;
    }
  }
  return out;
}

function storeTopTenSlide(pptx: any, visit: VisitSession) {
  const rate = computeStoreFrictionRate(visit.indicators, visit.responses);
  if (!rate.total.indicators) return;
  const slide = frame(pptx, `ده Friction اصلی در فروشگاه ${visit.branchName}`, 'left');

  const photos = collectStorePhotos(visit);
  const hasPhotos = photos.length > 0;
  const chartBoxW = hasPhotos ? 6.7 : 11.35;

  box(slide, 0.75, 1.99, chartBoxW, 4.59);

  // Top 10 topics sorted by weighted zone share (matching chart4.xml) or count
  const zoneMap = zoneRateMap(rate);
  const scoredTopics = rate.topics
    .filter((t) => t.frictions > 0)
    .map((t) => {
      const z = zoneMap[t.group];
      const zAssessable = z ? z.indicators - z.notApplicable : 0;
      const weightedRate = zAssessable > 0 ? t.frictions / zAssessable : t.rate;
      return { ...t, weightedRate };
    })
    .sort((a, b) => b.weightedRate - a.weightedRate || b.frictions - a.frictions)
    .slice(0, 10);

  if (!scoredTopics.length) {
    slide.addText('اصطکاکی در این فروشگاه ثبت نشده است.', {
      x: 0.9,
      y: 3.9,
      w: chartBoxW - 0.3,
      h: 0.6,
      fontFace: FONT,
      fontSize: 18,
      color: GREY,
      align: 'center',
      rtlMode: true,
    });
  } else {
    slide.addChart(
      pptx.charts.BAR,
      [
        {
          name: 'اصطکاک کلی فروشگاه',
          labels: scoredTopics.map((t) => clip(t.subject, 28)),
          values: scoredTopics.map((t) => pctNum(t.weightedRate)),
        },
      ],
      {
        x: 0.88,
        y: 2.15,
        w: chartBoxW - 0.26,
        h: 4.3,
        barDir: 'col',
        chartColors: [BRAND_BLUE],
        barGapWidthPct: 65,
        catAxisLabelFontFace: FONT,
        catAxisLabelFontSize: 10.5,
        catAxisLabelColor: INK,
        valAxisHidden: true,
        valGridLine: { style: 'none' },
        valAxisMinVal: 0,
        showValue: true,
        dataLabelFormatCode: '0.0"%"',
        dataLabelFontSize: 11,
        dataLabelFontFace: FONT,
        dataLabelColor: INK,
        dataLabelPosition: 'outEnd',
        showValAxisTitle: false,
        showLegend: false,
      },
    );
  }

  // When evidence photos exist (data URIs), render the exact 2×2 rounded photo grid from slide9.xml
  if (hasPhotos) {
    const slots = [
      { x: 7.9, y: 1.99 },
      { x: 10.54, y: 1.99 },
      { x: 7.9, y: 4.38 },
      { x: 10.54, y: 4.38 },
    ];
    photos.forEach((item, idx) => {
      const slot = slots[idx];
      if (!slot) return;
      const base64Data = item.photo.url.replace(/^data:/, '');
      slide.addImage({
        data: base64Data,
        x: slot.x,
        y: slot.y,
        w: 2.2,
        h: 1.82,
        rounding: true,
      });
      pill(slide, item.caption, slot.x, slot.y + 1.82, 2.2, 0.38, 10.5);
    });
  }
}

/* --- Slide 18: «رتبه‌بندی فروشگاه‌ها بر حسب گروه Friction» ----------------- */

function rankByZone(pptx: any, visits: VisitSession[]) {
  const slide = frame(pptx, 'رتبه‌بندی فروشگاه‌ها بر حسب گروه Friction', 'left');
  const rated = visits.map((v) => ({
    name: v.branchName,
    map: zoneRateMap(computeStoreFrictionRate(v.indicators, v.responses)),
  }));
  const n = Math.min(Math.max(rated.length, 1), 10);

  // Exact column geometry from slide18.xml: x = 10.40, 8.83, 7.25, 5.67, 4.10; w = 1.50
  const colXs = [10.4, 8.83, 7.25, 5.67, 4.1];
  const colW = 1.5;
  const headY = 2.21;
  const headH = 0.57;
  const rowsStartY = 2.83;
  const availH = 3.75;
  const stepY = Math.min(0.61, availH / n);
  const rowH = Math.max(0.3, stepY - 0.05);

  ZONES.forEach((z, c) => {
    const x = colXs[c];
    pill(slide, ZONE_HEAD[z], x, headY, colW, headH, 13.5);

    // Only stores with friction > 0 are ranked in that zone (matching slide18.xml Cash column);
    // tied stores share "A/B" and occupy their tied rank slots so subsequent ranks align accurately.
    const withFriction = rated
      .filter((r) => (r.map[z]?.rate || 0) > 0)
      .sort((a, b) => (b.map[z]?.rate || 0) - (a.map[z]?.rate || 0));

    const cells: string[] = new Array(n).fill('');
    let idx = 0;
    while (idx < withFriction.length && idx < n) {
      const rVal = withFriction[idx].map[z]?.rate || 0;
      const tiedGroup = [withFriction[idx].name];
      let j = idx + 1;
      while (j < withFriction.length && Math.abs((withFriction[j].map[z]?.rate || 0) - rVal) < 1e-6) {
        tiedGroup.push(withFriction[j].name);
        j++;
      }
      const label = tiedGroup.join('/');
      for (let k = idx; k < j && k < n; k++) {
        cells[k] = label;
      }
      idx = j;
    }

    for (let i = 0; i < n; i++) {
      slide.addText(cells[i], {
        x,
        y: rowsStartY + i * stepY,
        w: colW,
        h: rowH,
        fontFace: FONT,
        fontSize: cells[i].length > 14 ? 11 : 13.5,
        bold: true,
        color: INK,
        align: 'center',
        valign: 'middle',
        rtlMode: true,
        shape: 'roundRect',
        rectRadius: 0.1,
        fill: { color: i % 2 === 0 ? 'F1F5F9' : 'E2E8F0' },
      });
    }
  });

  // Downward arrow at exact slide18.xml position (x=2.85) matching table rows height
  const totalRowsH = Math.max(1.2, (n - 1) * stepY + rowH);
  arrow(slide, 2.85, rowsStartY, 0.68, totalRowsH);
}

/* --- Common Top-10 Frictions («ده اصطکاک اول مشترک در فروشگاه‌ها», slide24) - */

function commonTopTenSlide(pptx: any, visits: VisitSession[]) {
  const rate = computeFrictionRate(visits);
  if (!rate.total.indicators) return;
  const slide = frame(pptx, 'ده اصطکاک اول مشترک در فروشگاه‌ها', 'left');

  const top = topFrictionTopicsByCount(rate, 10);
  const colXs = [10.01, 7.71, 5.42, 3.13, 0.83];
  const colW = 2.09;

  // Top 5 zone boxes showing which of the top-10 frictions fall in each zone (matching slide24.xml)
  ZONES.forEach((z, idx) => {
    const x = colXs[idx];
    pill(slide, `${ZONE_FA[z]} | ${ZONE_EN[z]}`, x, 1.57, colW, 0.52, 11);
    box(slide, x, 2.18, colW, 1.35);

    const inZone = top.filter((t) => t.group === z);
    const shownZone = inZone.slice(0, 4);
    const txt = shownZone.length
      ? shownZone.map((t) => `${clip(t.subject, 18)} (${faDigits(t.frictions)})`).join('\n') +
        (inZone.length > 4 ? `\n+ ${faDigits(inZone.length - 4)} مورد دیگر` : '')
      : 'بدون اصطکاک پرتکرار';
    slide.addText(txt, {
      x: x + 0.08,
      y: 2.23,
      w: colW - 0.16,
      h: 1.25,
      fontFace: FONT,
      fontSize: 9.5,
      bold: inZone.length > 0,
      color: inZone.length > 0 ? INK : GREY,
      align: 'center',
      valign: 'middle',
      rtlMode: true,
      fit: 'shrink',
      lineSpacingMultiple: 1.08,
    });
  });

  // Bottom wide chart box (x=0.75, y=3.78, w=11.35, h=2.82)
  box(slide, 0.75, 3.78, 11.35, 2.82);
  if (!top.length) {
    slide.addText('اصطکاکی ثبت نشده است.', {
      x: 1,
      y: 4.9,
      w: 11.1,
      h: 0.5,
      fontFace: FONT,
      fontSize: 18,
      color: GREY,
      align: 'center',
      rtlMode: true,
    });
    return;
  }

  const labels = top.map((t) => clip(t.subject, 22));
  const seriesColors = ['00A7F2', '0077B6', '16213E', '475569', '94A3B8', '38BDF8', '0284C7', '334155'];

  // Multi-branch grouped column chart matching Slide 24 (image36.png) when 2+ branches exist
  const chartSeries =
    visits.length >= 2
      ? visits.slice(0, 6).map((v) => {
          const vRate = computeStoreFrictionRate(v.indicators, v.responses);
          const vZoneMap = zoneRateMap(vRate);
          const tMap = new Map(vRate.topics.map((tp) => [`${tp.group}::${tp.subject}`, tp]));
          return {
            name: clip(v.branchName, 16),
            labels,
            values: top.map((t) => {
              const found = tMap.get(`${t.group}::${t.subject}`);
              if (!found) return 0;
              const z = vZoneMap[t.group];
              const zAssessable = z ? z.indicators - z.notApplicable : 0;
              return zAssessable > 0 ? pctNum(found.frictions / zAssessable) : pctNum(found.rate);
            }),
          };
        })
      : [
          {
            name: 'تعداد اصطکاک',
            labels,
            values: top.map((t) => t.frictions),
          },
        ];

  const isMultiBranch = visits.length >= 2;
  slide.addChart(pptx.charts.BAR, chartSeries, {
    x: 0.9,
    y: 3.88,
    w: 11.05,
    h: 2.64,
    barDir: 'col',
    barGrouping: 'clustered',
    chartColors: isMultiBranch ? seriesColors.slice(0, chartSeries.length) : [BRAND_BLUE],
    barGapWidthPct: isMultiBranch ? 75 : 65,
    catAxisLabelFontFace: FONT,
    catAxisLabelFontSize: 9.5,
    catAxisLabelColor: INK,
    valAxisHidden: !isMultiBranch,
    valAxisLabelFontFace: FONT,
    valAxisLabelFontSize: 9,
    valAxisLabelColor: GREY,
    valAxisMinVal: 0,
    valAxisLabelFormatCode: isMultiBranch ? '0"%"' : '0',
    valGridLine: isMultiBranch ? { color: 'E2E8F0', size: 0.5 } : { style: 'none' },
    showValue: true,
    dataLabelFormatCode: isMultiBranch ? '0"%"' : '0',
    dataLabelFontSize: isMultiBranch ? 8.5 : 11.5,
    dataLabelFontFace: FONT,
    dataLabelColor: INK,
    dataLabelPosition: 'outEnd',
    showValAxisTitle: false,
    showLegend: isMultiBranch,
    legendPos: 'r',
    legendFontFace: FONT,
    legendFontSize: 9.5,
  });
}

/* --- Summary («جمع‌بندی», matching slide19 & slide20) --------------------- */

const isSubstantiveNote = (s?: string) => {
  const t = (s || '').trim();
  if (t.length < 10) return false;
  return !/^(?:عکس\s*دارد|عکس\s*موجود\s*است|ندارد|دارد|خوب|مناسب)\.?$/i.test(t);
};

function summarySlides(pptx: any, visits: VisitSession[]) {
  const brandRate = computeFrictionRate(visits);
  // Collect top topics per zone with real recorded statements/comments
  const items: { zone: string; topic: string; details: string }[] = [];

  for (const z of ZONES) {
    const zoneTopics = brandRate.topics
      .filter((t) => t.group === z && t.frictions > 0)
      .sort((a, b) => b.frictions - a.frictions)
      .slice(0, 3);

    for (const tp of zoneTopics) {
      const statements = new Set<string>();
      for (const v of visits) {
        for (const ind of v.indicators) {
          if (ind.group !== z || ind.subject !== tp.subject) continue;
          const resp = v.responses?.[ind.id];
          if (resp?.answerState === 'FRICTION') {
            const rawComment = isSubstantiveNote(resp.comment) ? resp.comment!.trim() : '';
            const text = rawComment || ind.statement?.trim();
            if (text) statements.add(clip(text, 88));
          }
          if (statements.size >= 2) break;
        }
        if (statements.size >= 2) break;
      }
      items.push({
        zone: ZONE_FA[z],
        topic: `${tp.subject} (${faDigits(tp.frictions)})`,
        details: [...statements].join('\n') || `${faDigits(tp.frictions)} مورد اصطکاک ثبت‌شده در شعب`,
      });
    }
  }

  if (!items.length) return;

  // Paginate up to 6 rows per slide (matching slide19.xml row height 0.74)
  const perSlide = 6;
  for (let start = 0; start < items.length; start += perSlide) {
    const chunk = items.slice(start, start + perSlide);
    const slide = frame(pptx, 'جمع‌بندی', 'left');
    const rowH = Math.min(0.76, 5.2 / Math.max(chunk.length, 1) - 0.06);

    chunk.forEach((row, idx) => {
      const y = 1.45 + idx * (rowH + 0.08);
      // Rightmost zone badge (x=11.04, w=1.05)
      pill(slide, row.zone, 11.04, y, 1.05, rowH, 11);
      // Middle topic box (x=8.85, w=2.06)
      box(slide, 8.85, y, 2.06, rowH, 'F8FAFC');
      slide.addText(row.topic, {
        x: 8.92,
        y: y + 0.04,
        w: 1.92,
        h: rowH - 0.08,
        fontFace: FONT,
        fontSize: 11,
        bold: true,
        color: INK,
        align: 'center',
        valign: 'middle',
        rtlMode: true,
        fit: 'shrink',
      });
      // Left findings box (x=0.75, w=7.96)
      box(slide, 0.75, y, 7.96, rowH, 'FFFFFF');
      slide.addText(row.details, {
        x: 0.9,
        y: y + 0.05,
        w: 7.66,
        h: rowH - 0.1,
        fontFace: FONT,
        fontSize: 11,
        color: INK,
        align: 'right',
        valign: 'middle',
        rtlMode: true,
        fit: 'shrink',
        lineSpacingMultiple: 1.2,
      });
    });
  }
}

/* --- Recommendations («راهکارها», matching slide21) ----------------------- */

const ZONE_ACTION_PILLAR: Record<string, string> = {
  FLOOR: 'طراحی برندمحور و تجربه‌محور فضا',
  SERVICES: 'ارتقای استاندارد خدمات و شفاف‌سازی',
  TEAM: 'ارتقای تصویر حرفه‌ای و مهارت تیم',
  PRODUCT: 'معرفی و دسترس‌پذیری درست محصول',
  CASH: 'بهینه‌سازی سرعت و تجربهٔ صندوق',
};

function recommendationsSlide(pptx: any, visits: VisitSession[]) {
  const brandRate = computeFrictionRate(visits);
  const activeZones = ZONES.filter((z) => (zoneRateMap(brandRate)[z]?.frictions || 0) > 0);
  if (!activeZones.length) return;

  const slide = frame(pptx, 'راهکارها', 'left');
  const rowH = Math.min(1.24, 5.25 / activeZones.length - 0.08);

  activeZones.forEach((z, idx) => {
    const y = 1.45 + idx * (rowH + 0.08);

    // Collect evaluator recommendations first; fall back to actionable bullets from top topics
    const recs = new Set<string>();
    for (const v of visits) {
      for (const ind of v.indicators) {
        if (ind.group !== z) continue;
        const resp = v.responses?.[ind.id];
        if (resp?.answerState === 'FRICTION' && isSubstantiveNote(resp.recommendation)) {
          recs.add(clip(resp.recommendation!.trim(), 90));
        }
        if (recs.size >= 3) break;
      }
      if (recs.size >= 3) break;
    }

    if (recs.size === 0) {
      const topZoneTopics = brandRate.topics
        .filter((t) => t.group === z && t.frictions > 0)
        .sort((a, b) => b.frictions - a.frictions)
        .slice(0, 3);
      for (const tp of topZoneTopics) {
        recs.add(`اصلاح و استانداردسازی وضعیت «${tp.subject}» (${faDigits(tp.frictions)} مورد اصطکاک)`);
      }
    }

    pill(slide, ZONE_FA[z], 11.04, y, 1.05, rowH, 11);
    box(slide, 8.85, y, 2.06, rowH, 'F8FAFC');
    slide.addText(ZONE_ACTION_PILLAR[z] || ZONE_FA[z], {
      x: 8.92,
      y: y + 0.05,
      w: 1.92,
      h: rowH - 0.1,
      fontFace: FONT,
      fontSize: 11.5,
      bold: true,
      color: INK,
      align: 'center',
      valign: 'middle',
      rtlMode: true,
      fit: 'shrink',
    });

    box(slide, 0.75, y, 7.96, rowH, 'FFFFFF');
    slide.addText([...recs].map((r) => `• ${r}`).join('\n'), {
      x: 0.9,
      y: y + 0.06,
      w: 7.66,
      h: rowH - 0.12,
      fontFace: FONT,
      fontSize: 11,
      color: INK,
      align: 'right',
      valign: 'middle',
      rtlMode: true,
      fit: 'shrink',
      lineSpacingMultiple: 1.25,
    });
  });
}

/* --- Closing Slide («با تشکر از شما», matching slide22.xml) ---------------- */

function closingSlide(pptx: any) {
  const slide = pptx.addSlide();
  slide.background = { color: 'FFFFFF' };

  slide.addText('با تشکر از شما', {
    x: 2.58,
    y: 2.22,
    w: 8.17,
    h: 1.72,
    fontFace: FONT,
    fontSize: 54,
    bold: true,
    color: BRAND_BLUE,
    align: 'center',
    valign: 'middle',
    rtlMode: true,
  });

  slide.addImage({ data: RS_LOGO_DATA_URI, x: 6.08, y: 5.85, w: 1.18, h: 0.96 });
}

/* --- Decks ----------------------------------------------------------------- */

async function newDeck(): Promise<any> {
  const PptxGenJS = (await import('pptxgenjs')).default;
  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_WIDE';
  pptx.rtlMode = true;
  pptx.theme = { headFontFace: FONT, bodyFontFace: FONT };
  return pptx;
}

const deckFileName = (kind: 'Store' | 'Business') =>
  `RS_${kind}_Report_${new Date().toISOString().slice(0, 10)}.pptx`;

export interface BuiltDeck {
  blob: Blob;
  fileName: string;
}

/**
 * Post-processes the generated PPTX OpenXML archive so:
 * 1. Legacy Chinese Big5/GB2312 charset flags (`charset="-120"`, `charset="-122"`) injected by
 *    PptxGenJS on `<a:cs>` / `<a:ea>` are stripped and `lang="fa-IR"` + `<a:cs typeface="Vazirmatn"/>`
 *    are enforced across slides, charts, and theme1.xml (preventing Chinese CJK font substitution).
 * 2. Radar ("spider-web") charts render crisp concentric pentagon rings + 5 radial spokes, with clean
 *    white-filled blue vertex markers, bold axis labels, and no cluttering vertical axis numbers.
 */
async function polishPptxXml(rawBuffer: ArrayBuffer): Promise<Blob> {
  const JSZip = (await import('jszip')).default;
  const zip = await JSZip.loadAsync(rawBuffer);

  const fontTriple = `<a:latin typeface="${FONT}"/><a:ea typeface="${FONT}"/><a:cs typeface="${FONT}"/>`;

  for (const fileName of Object.keys(zip.files)) {
    if (fileName === 'ppt/theme/theme1.xml') {
      let xml = await zip.file(fileName)!.async('string');
      xml = xml
        .replace(/<a:ea typeface="[^"]*"\/>/g, `<a:ea typeface="${FONT}"/>`)
        .replace(/<a:cs typeface="[^"]*"\/>/g, `<a:cs typeface="${FONT}"/>`)
        .replace(/<a:font script="Arab" typeface="[^"]*"\/>/g, `<a:font script="Arab" typeface="${FONT}"/>`)
        .replace(/<a:font script="(?:Jpan|Hang|Hans|Hant)" typeface="[^"]*"\/>/g, '');
      zip.file(fileName, xml);
    } else if (/^ppt\/slides\/slide\d+\.xml$/.test(fileName)) {
      let xml = await zip.file(fileName)!.async('string');
      // Remove legacy GDI Chinese charset="-120" (Big5) and charset="-122" (GB2312) attributes
      xml = xml
        .replace(/\s+pitchFamily="[^"]*"/g, '')
        .replace(/\s+charset="[^"]*"/g, '')
        .replace(/lang="en-US"/g, 'lang="fa-IR"');
      zip.file(fileName, xml);
    } else if (/^ppt\/charts\/chart\d+\.xml$/.test(fileName)) {
      let xml = await zip.file(fileName)!.async('string');
      // Ensure every chart run (axes, data labels, legends) sets Latin + EA + Complex Script (Persian) to Vazirmatn.
      // Strip any pre-existing <a:ea>/<a:cs> first so we never emit duplicate <a:cs> elements (ECMA-376 maxOccurs="1").
      xml = xml
        .replace(/<a:(?:ea|cs)\b[^>]*\/>/g, '')
        .replace(/<a:latin typeface="[^"]*"[^>]*\/>/g, fontTriple)
        .replace(/lang="en-US"/g, 'lang="fa-IR"');

      // Clean Persian BiDi ordering on bar labels when chart has many categories
      if (xml.includes('<c:radarChart>')) {
        // 1. Use filled radar style with a subtle 22% translucent brand-blue polygon fill + crisp outline.
        xml = xml.replace('<c:radarStyle val="marker"/>', '<c:radarStyle val="filled"/>');
        xml = xml.replace(
          /(<c:ser>[\s\S]*?<c:spPr>)<a:solidFill><a:srgbClr val="[0-9A-Fa-f]+"\/><\/a:solidFill>/,
          `$1<a:solidFill><a:srgbClr val="${BRAND_BLUE}"><a:alpha val="22000"/></a:srgbClr></a:solidFill>`,
        );
        xml = xml.replace(
          /<c:marker>[\s\S]*?<\/c:marker>/,
          `<c:marker><c:symbol val="circle"/><c:size val="7"/><c:spPr><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill><a:ln w="22225" cap="flat"><a:solidFill><a:srgbClr val="${BRAND_BLUE}"/></a:solidFill><a:prstDash val="solid"/></a:ln></c:spPr></c:marker>`,
        );

        // 2. Category axis: insert 5 radial spider-web spokes (<c:majorGridlines>) BEFORE <c:numFmt>
        //    per ECMA-376 CT_CatAx sequence (axPos -> majorGridlines -> numFmt -> majorTickMark).
        xml = xml.replace(
          /(<c:catAx>[\s\S]*?)(<c:numFmt\b)/,
          '$1<c:majorGridlines><c:spPr><a:ln w="9525" cap="flat"><a:solidFill><a:srgbClr val="CBD5E1"/></a:solidFill><a:prstDash val="solid"/></a:ln></c:spPr></c:majorGridlines>$2',
        );
        xml = xml.replace(
          /(<c:catAx>[\s\S]*?)<c:majorTickMark val="[^"]*"\/>/,
          '$1<c:majorTickMark val="none"/>',
        );
        xml = xml.replace(
          /(<c:catAx>[\s\S]*?<a:srgbClr val=")888888(")/,
          '$1CBD5E1$2',
        );
        xml = xml.replace(
          /(<c:catAx>[\s\S]*?<a:defRPr[^>]*?)\sb="0"/,
          '$1 b="1"',
        );

        // 3. Value axis: keep concentric pentagon web rings visible (delete="0"), hide numeric tick labels (tickLblPos="none")
        //    and hide the heavy center vertical axis spine.
        xml = xml
          .replace(/(<c:valAx>[\s\S]*?)<c:delete val="1"\/>/, '$1<c:delete val="0"/>')
          .replace(/(<c:valAx>[\s\S]*?)<c:majorTickMark val="[^"]*"\/>/, '$1<c:majorTickMark val="none"/>')
          .replace(/(<c:valAx>[\s\S]*?)<c:tickLblPos val="[^"]*"\/>/, '$1<c:tickLblPos val="none"/>')
          .replace(
            /(<c:valAx>[\s\S]*?<c:tickLblPos val="none"\/>\s*)<c:spPr>[\s\S]*?<\/c:spPr>/,
            '$1<c:spPr><a:ln><a:noFill/></a:ln></c:spPr>',
          );
      }

      zip.file(fileName, xml);
    }
  }

  return zip.generateAsync({
    type: 'blob',
    mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    compression: 'DEFLATE',
  });
}

const toBlob = async (pptx: any): Promise<Blob> => {
  const raw = (await pptx.write({ outputType: 'arraybuffer', compression: true })) as ArrayBuffer;
  return polishPptxXml(raw);
};

/** Starts the browser download of a built deck. */
export function saveDeck(deck: BuiltDeck) {
  const url = URL.createObjectURL(deck.blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = deck.fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  return url;
}

/** Single-store deck following the official Retail Solutions template. */
export async function buildStoreDeck(visit: VisitSession): Promise<BuiltDeck> {
  const pptx = await newDeck();
  pptx.title = `گزارش ${visit.brandName} - ${visit.branchName}`;
  coverSlide(
    pptx,
    `ارزیابی پارامترهای مؤثر بر تجربه مشتری در فروشگاه ${visit.brandName} — ${visit.branchName}`,
    visit.completedAt || visit.startedAt,
  );
  introSlide(pptx, `${visit.brandName} (${visit.branchName})`);
  evaluatedGroupsSlide(pptx, visit.indicators, visit.brandName);
  storePage(pptx, visit);
  storeTopTenSlide(pptx, visit);
  closingSlide(pptx);
  return { blob: await toBlob(pptx), fileName: deckFileName('Store') };
}

export async function downloadStoreDeck(visit: VisitSession) {
  saveDeck(await buildStoreDeck(visit));
}

/**
 * Complete Business deck following the exact slide sequence & titles of
 * "Report - FR Analysis":
 *   Cover → مقدمه → Executive Summary → گروه‌های مورد ارزیابی →
 *   ارزیابی فروشگاه‌ها در یک نگاه (table/bar/pie) →
 *   ارزیابی فروشگاه‌ها در یک نگاه (all radars on one slide) →
 *   [فروشگاه {شعبه} + ده Friction اصلی در فروشگاه {شعبه}] for every branch →
 *   رتبه‌بندی فروشگاه‌ها بر حسب گروه Friction →
 *   ده اصطکاک اول مشترک در فروشگاه‌ها →
 *   با تشکر از شما
 */
export async function buildBusinessDeck(
  brandNames: string | string[],
  visits: VisitSession[],
): Promise<BuiltDeck | null> {
  const brandName = (Array.isArray(brandNames) ? brandNames[0] : brandNames) || '';
  const latest = latestVisitPerBranch(brandNames, visits);
  if (!latest.length) return null;

  // Order branches from highest friction rate to lowest, matching the reference deck
  const orderedBranches = [...latest].sort(
    (a, b) =>
      computeStoreFrictionRate(b.indicators, b.responses).total.rate -
      computeStoreFrictionRate(a.indicators, a.responses).total.rate,
  );
  const newestDate = orderedBranches
    .map((v) => v.completedAt || v.startedAt)
    .filter(Boolean)
    .sort()
    .pop();

  // Representative checklist with the largest indicator set across branches
  const repIndicators = [...orderedBranches].sort((a, b) => b.indicators.length - a.indicators.length)[0].indicators;

  const pptx = await newDeck();
  pptx.title = `گزارش کل کسب‌وکار ${brandName}`;

  coverSlide(
    pptx,
    `ارزیابی پارامترهای مؤثر بر تجربه مشتری در فروشگاه‌های ${brandName}`,
    newestDate,
  );
  introSlide(pptx, brandName);
  executiveSummarySlide(pptx, orderedBranches, brandName);
  evaluatedGroupsSlide(pptx, repIndicators, brandName);
  atAGlance(pptx, orderedBranches);
  allRadarsAtAGlance(pptx, orderedBranches);

  for (const visit of orderedBranches) {
    storePage(pptx, visit);
    storeTopTenSlide(pptx, visit);
  }

  rankByZone(pptx, orderedBranches);
  commonTopTenSlide(pptx, orderedBranches);
  summarySlides(pptx, orderedBranches);
  recommendationsSlide(pptx, orderedBranches);
  closingSlide(pptx);

  return { blob: await toBlob(pptx), fileName: deckFileName('Business') };
}

export async function downloadBusinessDeck(brandNames: string | string[], visits: VisitSession[]) {
  const deck = await buildBusinessDeck(brandNames, visits);
  if (deck) saveDeck(deck);
}
