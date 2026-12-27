/**
 * Sector scopes — shared by the server (which enforces them) and the app
 * (which shows sector assignment controls and filters).
 *
 * Empty/null `allowedSectors` means unrestricted access to all sectors.
 * Admins always have unrestricted access regardless of `allowedSectors`.
 * No imports here: the server loads this file directly.
 */

export const SECTOR_CODES = [
  'MALL',
  'Fashion',
  'Shoe_Bag',
  'Watch_Jewelry',
  'FMCG',
  'F_B',
  'Hardware',
  'Homeware',
  'Beauty_Cosmetics',
  'Electronics',
  'Entertainment',
  'Sports',
  'Specialty',
  'Services',
] as const;

export type SectorCode = (typeof SECTOR_CODES)[number];

export const SECTOR_LABELS: Record<SectorCode, string> = {
  MALL: 'مراکز خرید (Mall)',
  Fashion: 'پوشاک',
  Shoe_Bag: 'کیف و کفش',
  Watch_Jewelry: 'ساعت، طلا و جواهرات',
  FMCG: 'سوپرمارکت و کالاهای تندگردش',
  F_B: 'رستوران و کافه',
  Hardware: 'سخت‌افزار و ابزارآلات',
  Homeware: 'لوازم خانگی',
  Beauty_Cosmetics: 'آرایشی و زیبایی',
  Electronics: 'الکترونیک و دیجیتال',
  Entertainment: 'سرگرمی و اسباب‌بازی',
  Sports: 'کالای ورزشی',
  Specialty: 'فروشگاه‌های تخصصی',
  Services: 'فروشگاه خدماتی',
};

export function isSectorCode(value: unknown): value is SectorCode {
  return typeof value === 'string' && (SECTOR_CODES as readonly string[]).includes(value);
}

/** Extracts the effective sector key (`'MALL'` or a `BusinessTypeCode`) from a visit object. */
export function visitSectorOf(
  visit:
    | {
        assessmentType?: string;
        businessType?: string;
        profile?: { assessmentType?: string; businessType?: string };
      }
    | null
    | undefined
): string | null {
  if (!visit) return null;
  const assessmentType = visit.assessmentType || visit.profile?.assessmentType;
  if (assessmentType === 'MALL') return 'MALL';
  return visit.businessType || visit.profile?.businessType || null;
}

/**
 * Whether a user may access a visit based on their assigned `allowedSectors`.
 * - Admins always pass.
 * - Users with no restriction (`null`, `undefined`, or `[]`) always pass.
 * - Restricted users pass only when the visit's sector is in `allowedSectors`.
 */
export function canAccessSector(
  user: { role?: string; allowedSectors?: string[] | null } | null | undefined,
  visit:
    | {
        assessmentType?: string;
        businessType?: string;
        profile?: { assessmentType?: string; businessType?: string };
      }
    | null
    | undefined
): boolean {
  if (!user) return false;
  if (user.role === 'Admin') return true;
  if (!Array.isArray(user.allowedSectors) || user.allowedSectors.length === 0) return true;
  const sector = visitSectorOf(visit);
  return !!sector && user.allowedSectors.includes(sector);
}
