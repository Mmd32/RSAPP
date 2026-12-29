import React, { useMemo, useState } from 'react';
import { Briefcase, ChevronDown, ChevronLeft, GitMerge, ImagePlus, Pencil, Plus, Power, Trash2, X } from 'lucide-react';
import type { SavedStoreDirectoryItem, VisitSession } from '../types';
import { BrandService, type Brand } from '../services/brandService';
import { StoreService } from '../services/storeService';
import { nameKey } from '../engine/frModel';
import { faDigits, profileLabel } from '../utils/format';

const SECTORS = [
  'Fashion', 'Shoe_Bag', 'Watch_Jewelry', 'FMCG', 'F_B', 'Hardware', 'Homeware',
  'Beauty_Cosmetics', 'Electronics', 'Entertainment', 'Sports', 'Specialty', 'Services',
];

interface Props {
  brands: Brand[];
  stores: SavedStoreDirectoryItem[];
  /** Visits already mapped to today's brand and branch names. */
  visits: VisitSession[];
  canManage: boolean;
  /** Reload brands and the branch directory after any change. */
  onChanged: () => Promise<void>;
  /** Starts a new visit for a branch. */
  onNewVisit?: (brandName: string, branchName: string) => void;
}

type Dialog =
  | { kind: 'brand'; brand?: Brand }
  | { kind: 'branch'; brand: Brand; store?: SavedStoreDirectoryItem }
  | { kind: 'merge'; brand: Brand }
  | null;

/**
 * Brands and their branches: define, rename, switch off, merge, delete.
 * Reports group visits by these names, so a renamed or merged brand stays one business.
 */
export const BrandManager: React.FC<Props> = ({ brands, stores, visits, canManage, onChanged, onNewVisit }) => {
  const [dialog, setDialog] = useState<Dialog>(null);
  const [open, setOpen] = useState<Set<string>>(() => new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');

  const rows = useMemo(() => {
    const q = nameKey(query);
    return brands
      .map((brand) => {
        const keys = new Set([brand.name, ...brand.aliases].map(nameKey));
        const branches = stores.filter((s) => keys.has(nameKey(s.brandName)));
        const brandVisits = visits.filter((v) => keys.has(nameKey(v.brandName)));
        return { brand, branches, visitCount: brandVisits.length, visits: brandVisits };
      })
      .filter((r) => !q || nameKey(r.brand.name).includes(q) || r.branches.some((b) => nameKey(b.branchName).includes(q)))
      .sort((a, b) => b.visitCount - a.visitCount || a.brand.name.localeCompare(b.brand.name, 'fa'));
  }, [brands, stores, visits, query]);

  const run = async (job: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await job();
      await onChanged();
      setDialog(null);
    } catch (e: any) {
      setError(e?.message || 'انجام نشد.');
    } finally {
      setBusy(false);
    }
  };
  const close = () => {
    setDialog(null);
    setError(null);
  };
  const toggle = (id: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const totalActiveBrands = useMemo(() => brands.filter((b) => b.isActive).length, [brands]);

  return (
    <div className="page bi-page" style={{ maxWidth: 1320, margin: '0 auto', paddingBottom: 60 }}>
      <header className="bi-reporthead" style={{ padding: '4px 2px 4px' }}>
        <div>
          <h1>مدیریت برندها و شعب</h1>
          <p>تعریف، ویرایش، ادغام برندها و مدیریت فهرست شعب زیرمجموعه</p>
        </div>
        {canManage && (
          <button
            type="button"
            className="btn-primary bi-btn-primary"
            onClick={() => setDialog({ kind: 'brand' })}
            style={{ minHeight: 36 }}
          >
            <Plus size={15} />
            <span>برند جدید</span>
          </button>
        )}
      </header>

      {/* BI KPI Strip */}
      <div className="bi-metrics" style={{ gridTemplateColumns: '1.28fr repeat(3, minmax(0, 1fr))' }}>
        <article className="bi-metric is-hero">
          <div className="bi-metric__head">
            <span>کل برندها</span>
            <span className="bi-metric__icon"><Briefcase size={15} /></span>
          </div>
          <strong className="ltr-num">{faDigits(brands.length)}</strong>
          <small>{faDigits(totalActiveBrands)} برند فعال</small>
        </article>
        <article className="bi-metric">
          <div className="bi-metric__head">
            <span>کل شعب</span>
            <span className="bi-metric__icon"><Plus size={15} /></span>
          </div>
          <strong className="ltr-num">{faDigits(stores.length)}</strong>
          <small>ثبت‌شده در دایرکتوری</small>
        </article>
        <article className="bi-metric">
          <div className="bi-metric__head">
            <span>برندهای فعال</span>
            <span className="bi-metric__icon"><Power size={15} /></span>
          </div>
          <strong className="ltr-num">{faDigits(totalActiveBrands)}</strong>
          <small>در دسترس ارزیابان</small>
        </article>
        <article className="bi-metric">
          <div className="bi-metric__head">
            <span>بازدیدهای ثبت‌شده</span>
            <span className="bi-metric__icon"><GitMerge size={15} /></span>
          </div>
          <strong className="ltr-num">{faDigits(visits.length)}</strong>
          <small>متصل به برندهای فعال</small>
        </article>
      </div>

      {/* Unified BI Filter Bar */}
      <div className="bi-filters">
        <span className="bi-filter-label">جستجو</span>
        <div className="bi-scope-control" style={{ flex: 1, minWidth: 220 }}>
          <input
            className="ie-input"
            style={{ width: '100%', minHeight: 34, background: '#FFFFFF', border: '1px solid #CADDE7', borderRadius: 7, padding: '0 12px', fontSize: 12.5 }}
            placeholder="جستجوی نام برند یا شعبه…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="جستجو"
          />
        </div>
        <span className="bi-chip">{faDigits(rows.length)} برند</span>
      </div>

      {!rows.length ? (
        <div className="fr-card"><p className="fr-card__empty">هنوز برندی تعریف نشده است. برند را اینجا یا هنگام «بازدید جدید» تعریف کنید.</p></div>
      ) : (
        rows.map(({ brand, branches, visitCount }) => {
          const isOpen = open.has(brand.id);
          return (
            <section key={brand.id} className="fr-card brand-card" data-brand={brand.name}>
              <header className="brand-card__head">
                <button type="button" className="brand-card__toggle" onClick={() => toggle(brand.id)} aria-expanded={isOpen}>
                  {isOpen ? <ChevronDown size={18} /> : <ChevronLeft size={18} />}
                  <span className="brand-monogram" aria-hidden="true" style={brand.logoDataUrl ? { padding: 0, overflow: 'hidden', background: '#FFFFFF', border: '1px solid #D0DFE9' } : undefined}>
                    {brand.logoDataUrl ? (
                      <img src={brand.logoDataUrl} alt="" style={{ width: '100%', height: '100%', objectFit: 'contain', display: 'block' }} />
                    ) : (
                      brand.name.trim().slice(0, 1)
                    )}
                  </span>
                  <span className="brand-card__name">{brand.name}</span>
                </button>
                {!brand.isActive && <span className="ie-chip ie-chip--off">غیرفعال</span>}
                {brand.businessType && <span className="ie-chip">{profileLabel(brand.businessType)}</span>}
                <span className="brand-card__meta">{faDigits(branches.length)} شعبه · {faDigits(visitCount)} بازدید</span>
                {canManage && (
                  <div className="brand-card__actions">
                    <button type="button" className="btn-secondary" onClick={() => setDialog({ kind: 'brand', brand })} title="ویرایش برند" aria-label="ویرایش برند"><Pencil size={14} /></button>
                    <button type="button" className="btn-secondary" onClick={() => run(async () => { await BrandService.update(brand.id, { isActive: !brand.isActive }); })} title={brand.isActive ? 'غیرفعال کردن' : 'فعال کردن'} aria-label="فعال یا غیرفعال"><Power size={14} /></button>
                    <button type="button" className="btn-secondary" onClick={() => setDialog({ kind: 'merge', brand })} disabled={brands.length < 2} title="ادغام در برند دیگر" aria-label="ادغام"><GitMerge size={14} /></button>
                    <button
                      type="button"
                      className="btn-secondary"
                      title="حذف برند"
                      aria-label="حذف برند"
                      onClick={() => {
                        if (window.confirm(`برند «${brand.name}» و ${faDigits(branches.length)} شعبهٔ آن از فهرست حذف شود؟ بازدیدها و گزارش‌های ثبت‌شده دست‌نخورده می‌مانند.`)) {
                          run(async () => { await BrandService.remove(brand.id); });
                        }
                      }}
                    ><Trash2 size={14} /></button>
                  </div>
                )}
              </header>
              {brand.aliases.length > 0 && <p className="ie-hint">نام‌های دیگر (بازدیدهای این نام‌ها هم در همین برند حساب می‌شوند): {brand.aliases.join('، ')}</p>}
              {brand.notes && <p className="ie-hint">{brand.notes}</p>}

              {isOpen && (
                <div className="biz-table-wrap" style={{ marginTop: 8 }}>
                  <table className="biz-detail-table">
                    <thead>
                      <tr>
                        <th scope="col" className="is-start">شعبه</th>
                        <th scope="col" className="is-center">شهر</th>
                        <th scope="col" className="is-start">نشانی</th>
                        <th scope="col" className="is-center">مدیر شعبه</th>
                        <th scope="col" className="is-center">بازدید</th>
                        <th scope="col" className="is-center">آخرین بازدید</th>
                        <th scope="col" className="is-center">وضعیت</th>
                        {(canManage || onNewVisit) && <th scope="col" className="is-center">عملیات</th>}
                      </tr>
                    </thead>
                    <tbody>
                      {branches.map((s) => {
                        const count = visits.filter((v) => nameKey(v.brandName) === nameKey(brand.name) && nameKey(v.branchName) === nameKey(s.branchName)).length;
                        return (
                          <tr key={s.id} className={s.isActive === false ? 'xl-off' : ''}>
                            <td className="biz-detail-branch">{s.branchName}</td>
                            <td className="is-center is-muted">{s.city || '—'}</td>
                            <td className="is-muted">{s.address || '—'}</td>
                            <td className="is-center is-muted">{s.supervisorName || '—'}</td>
                            <td className="is-center ltr-num">{faDigits(count)}</td>
                            <td className="is-center is-muted" dir="rtl">{s.lastVisitedAt ? new Date(s.lastVisitedAt).toLocaleDateString('fa-IR') : '—'}</td>
                            <td className="is-center">
                              <span
                                style={{
                                  display: 'inline-block',
                                  padding: '2px 8px',
                                  borderRadius: 999,
                                  fontSize: 11,
                                  fontWeight: 700,
                                  background: s.isActive === false ? '#F1F5F9' : '#E3F2EB',
                                  color: s.isActive === false ? '#64748B' : '#27997F',
                                }}
                              >
                                {s.isActive === false ? 'غیرفعال' : 'فعال'}
                              </span>
                            </td>
                            {(canManage || onNewVisit) && (
                              <td className="is-center">
                                <div className="biz-detail-actions">
                                  {onNewVisit && s.isActive !== false && (
                                    <button type="button" className="btn-primary bi-btn-primary" style={{ minHeight: 28, padding: '0 10px', fontSize: 11.5 }} onClick={() => onNewVisit(brand.name, s.branchName)}>بازدید جدید</button>
                                  )}
                                  {canManage && (<>
                                    <button type="button" className="btn-secondary" style={{ minHeight: 28, padding: '0 8px' }} onClick={() => setDialog({ kind: 'branch', brand, store: s })} aria-label="ویرایش شعبه" title="ویرایش شعبه"><Pencil size={13} /></button>
                                    <button
                                      type="button"
                                      className="btn-secondary"
                                      style={{ minHeight: 28, padding: '0 8px' }}
                                      aria-label="حذف شعبه"
                                      title="حذف شعبه"
                                      onClick={() => {
                                        if (window.confirm(`شعبهٔ «${s.branchName}» از فهرست حذف شود؟ بازدیدهای ثبت‌شده دست‌نخورده می‌مانند.`)) run(async () => { await StoreService.deleteStore(s.id); });
                                      }}
                                    ><Trash2 size={13} /></button>
                                  </>)}
                                </div>
                              </td>
                            )}
                          </tr>
                        );
                      })}
                      {!branches.length && <tr><td colSpan={8} className="ie-hint" style={{ textAlign: 'center', padding: 16 }}>هنوز شعبه‌ای ندارد.</td></tr>}
                    </tbody>
                  </table>
                  {canManage && (
                    <div style={{ padding: '12px 10px 4px' }}>
                      <button type="button" className="btn-secondary" style={{ minHeight: 32, fontSize: 12 }} onClick={() => setDialog({ kind: 'branch', brand })}><Plus size={14} /><span>شعبهٔ جدید</span></button>
                    </div>
                  )}
                </div>
              )}
            </section>
          );
        })
      )}

      {dialog?.kind === 'brand' && <BrandDialog brand={dialog.brand} busy={busy} error={error} onClose={close} onSave={(input) => run(async () => { if (dialog.brand) await BrandService.update(dialog.brand.id, input); else await BrandService.create(input); })} />}
      {dialog?.kind === 'merge' && (
        <MergeDialog
          brand={dialog.brand}
          others={brands.filter((b) => b.id !== dialog.brand.id)}
          busy={busy}
          error={error}
          onClose={close}
          onMerge={(intoId) => run(async () => { await BrandService.merge(dialog.brand.id, intoId); })}
        />
      )}
      {dialog?.kind === 'branch' && (
        <BranchDialog
          brand={dialog.brand}
          store={dialog.store}
          brands={brands}
          busy={busy}
          error={error}
          onClose={close}
          onSave={(v) =>
            run(async () => {
              if (dialog.store) {
                await StoreService.updateStore(dialog.store.id, v);
              } else {
                await StoreService.saveStore({
                  brandName: dialog.brand.name,
                  branchName: String(v.branchName),
                  city: v.city as string | undefined,
                  address: v.address as string | undefined,
                  supervisorName: v.supervisorName as string | undefined,
                  businessType: (dialog.brand.businessType as any) || 'Fashion',
                  assessmentType: 'STORE',
                  locationContext: 'STREET_STORE',
                  attributes: undefined as any,
                });
              }
            })
          }
        />
      )}
    </div>
  );
};

const Shell: React.FC<{ title: string; onClose: () => void; children: React.ReactNode; footer: React.ReactNode }> = ({ title, onClose, children, footer }) => (
  <div className="ie-backdrop" role="dialog" aria-modal="true" aria-label={title} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
    <div className="ie-dialog">
      <header className="ie-head">
        <h3 className="ie-title">{title}</h3>
        <button type="button" className="ie-close" onClick={onClose} aria-label="بستن"><X size={18} /></button>
      </header>
      {children}
      <footer className="ie-foot"><span />{footer}</footer>
    </div>
  </div>
);

async function resizeLogoFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('خواندن فایل ناموفق بود.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('فایل انتخاب‌شده تصویر معتبر نیست.'));
      img.onload = () => {
        const maxDim = 200;
        const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) return reject(new Error('پردازش تصویر ممکن نشد.'));
        ctx.drawImage(img, 0, 0, w, h);
        const out = canvas.toDataURL('image/webp', 0.88);
        resolve(out.startsWith('data:image/webp') ? out : canvas.toDataURL('image/png'));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

const BrandDialog: React.FC<{ brand?: Brand; busy: boolean; error: string | null; onClose: () => void; onSave: (v: { name: string; businessType: string; notes: string; logoDataUrl: string | null }) => void }> = ({ brand, busy, error, onClose, onSave }) => {
  const [name, setName] = useState(brand?.name || '');
  const [sector, setSector] = useState(brand?.businessType || '');
  const [notes, setNotes] = useState(brand?.notes || '');
  const [logoDataUrl, setLogoDataUrl] = useState<string | null>(brand?.logoDataUrl || null);
  const [logoError, setLogoError] = useState<string | null>(null);
  const fileRef = React.useRef<HTMLInputElement | null>(null);

  const handlePickLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setLogoError(null);
    if (!file.type.startsWith('image/')) {
      setLogoError('لطفاً یک فایل تصویر (PNG / JPG / WebP) انتخاب کنید.');
      return;
    }
    try {
      const resized = await resizeLogoFile(file);
      if (resized.length > 240_000) {
        setLogoError('حجم تصویر پس از فشرده‌سازی همچنان زیاد است؛ تصویر ساده‌تری انتخاب کنید.');
        return;
      }
      setLogoDataUrl(resized);
    } catch (err: any) {
      setLogoError(err?.message || 'آپلود لوگو انجام نشد.');
    }
  };

  return (
    <Shell
      title={brand ? 'ویرایش برند' : 'برند جدید'}
      onClose={onClose}
      footer={
        <div className="ie-actions">
          <button type="button" className="btn-secondary" onClick={onClose}>انصراف</button>
          <button type="button" className="btn-primary" disabled={busy || name.trim().length < 2} onClick={() => onSave({ name, businessType: sector, notes, logoDataUrl: logoDataUrl ?? '' })}>{brand ? 'ذخیره' : 'تعریف برند'}</button>
        </div>
      }
    >
      {/* Brand / Mall Logo Upload */}
      <div className="ie-field">
        <span className="ie-label">لوگو (برند / مرکز خرید — اختیاری)</span>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <div
            style={{
              width: 58,
              height: 58,
              borderRadius: 12,
              border: '1px solid #D0DFE9',
              background: '#F8FBFD',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              overflow: 'hidden',
              flexShrink: 0,
            }}
          >
            {logoDataUrl ? (
              <img src={logoDataUrl} alt="لوگو" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
            ) : (
              <ImagePlus size={22} color="#7893A5" />
            )}
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={handlePickLogo}
            style={{ display: 'none' }}
          />
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="btn-secondary" style={{ minHeight: 34, padding: '0 12px', fontSize: 12 }} onClick={() => fileRef.current?.click()}>
              <ImagePlus size={14} />
              {logoDataUrl ? 'تغییر لوگو' : 'آپلود لوگو'}
            </button>
            {logoDataUrl && (
              <button
                type="button"
                className="btn-secondary"
                style={{ minHeight: 34, padding: '0 10px', fontSize: 12, color: '#B44332', borderColor: '#EAC7BC' }}
                onClick={() => setLogoDataUrl(null)}
              >
                <Trash2 size={13} />
                حذف
              </button>
            )}
          </div>
        </div>
        {logoError && <div className="auth-error" role="alert" style={{ marginTop: 6 }}>{logoError}</div>}
      </div>

      <label className="ie-field"><span className="ie-label">نام برند</span><input className="ie-input" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} autoFocus /></label>
      {brand && <p className="ie-hint">با تغییر نام، نام قبلی بین «نام‌های دیگر» می‌ماند و بازدیدهای قبلی در همین برند حساب می‌شوند.</p>}
      <label className="ie-field">
        <span className="ie-label">سکتور (اختیاری)</span>
        <select className="ie-input" value={sector} onChange={(e) => setSector(e.target.value)}>
          <option value="">مشخص نشده</option>
          {SECTORS.map((s) => <option key={s} value={s}>{profileLabel(s)}</option>)}
        </select>
      </label>
      <label className="ie-field"><span className="ie-label">یادداشت (اختیاری)</span><textarea className="ie-input" rows={2} maxLength={500} value={notes} onChange={(e) => setNotes(e.target.value)} /></label>
      {error && <div className="auth-error" role="alert">{error}</div>}
    </Shell>
  );
};

const MergeDialog: React.FC<{ brand: Brand; others: Brand[]; busy: boolean; error: string | null; onClose: () => void; onMerge: (intoId: string) => void }> = ({ brand, others, busy, error, onClose, onMerge }) => {
  const [target, setTarget] = useState(others[0]?.id || '');
  const into = others.find((b) => b.id === target);
  return (
    <Shell
      title={`ادغام «${brand.name}» در برند دیگر`}
      onClose={onClose}
      footer={
        <div className="ie-actions">
          <button type="button" className="btn-secondary" onClick={onClose}>انصراف</button>
          <button type="button" className="btn-primary" disabled={busy || !into} onClick={() => onMerge(target)}>ادغام</button>
        </div>
      }
    >
      <p className="ie-info">شعبه‌ها و بازدیدهای «{brand.name}» به برند انتخاب‌شده می‌پیوندند و «{brand.name}» به‌عنوان نام دیگر آن می‌ماند. این کار برگشت‌پذیر نیست.</p>
      <label className="ie-field">
        <span className="ie-label">ادغام در</span>
        <select className="ie-input" value={target} onChange={(e) => setTarget(e.target.value)}>
          {others.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </select>
      </label>
      {error && <div className="auth-error" role="alert">{error}</div>}
    </Shell>
  );
};

const BranchDialog: React.FC<{
  brand: Brand;
  store?: SavedStoreDirectoryItem;
  brands: Brand[];
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onSave: (v: Record<string, unknown>) => void;
}> = ({ brand, store, brands, busy, error, onClose, onSave }) => {
  const [name, setName] = useState(store?.branchName || '');
  const [city, setCity] = useState(store?.city || '');
  const [address, setAddress] = useState(store?.address || '');
  const [manager, setManager] = useState(store?.supervisorName || '');
  const [active, setActive] = useState(store?.isActive !== false);
  const [brandId, setBrandId] = useState(brand.id);
  return (
    <Shell
      title={store ? `ویرایش شعبه — ${brand.name}` : `شعبهٔ جدید — ${brand.name}`}
      onClose={onClose}
      footer={
        <div className="ie-actions">
          <button type="button" className="btn-secondary" onClick={onClose}>انصراف</button>
          <button
            type="button"
            className="btn-primary"
            disabled={busy || !name.trim()}
            onClick={() => onSave({ branchName: name, city, address, supervisorName: manager, ...(store ? { isActive: active, ...(brandId !== brand.id ? { brandId } : {}) } : {}) })}
          >{store ? 'ذخیره' : 'افزودن شعبه'}</button>
        </div>
      }
    >
      <label className="ie-field"><span className="ie-label">نام شعبه</span><input className="ie-input" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} autoFocus /></label>
      <div className="ie-grid">
        <label className="ie-field"><span className="ie-label">شهر</span><input className="ie-input" value={city} maxLength={60} onChange={(e) => setCity(e.target.value)} /></label>
        <label className="ie-field"><span className="ie-label">نام مدیر شعبه</span><input className="ie-input" value={manager} maxLength={80} onChange={(e) => setManager(e.target.value)} /></label>
      </div>
      <label className="ie-field"><span className="ie-label">نشانی</span><input className="ie-input" value={address} maxLength={200} onChange={(e) => setAddress(e.target.value)} /></label>
      {store && (
        <>
          <label className="ie-field">
            <span className="ie-label">متعلق به برند</span>
            <select className="ie-input" value={brandId} onChange={(e) => setBrandId(e.target.value)}>
              {brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </label>
          <label className="ie-check"><input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} /><span>فعال (برای بازدید جدید پیشنهاد شود)</span></label>
        </>
      )}
      {error && <div className="auth-error" role="alert">{error}</div>}
    </Shell>
  );
};
