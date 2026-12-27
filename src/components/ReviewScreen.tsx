import React from 'react';
import { Indicator, QuestionResponse } from '../types';
import { calculateVisitSummary } from '../engine/scoringEngine';
import { faDigits } from '../utils/format';

/** How many open problems to list before collapsing behind "show all". */
const PROBLEM_PREVIEW = 12;
import { AlertCircle, CheckCircle2, AlertTriangle, ArrowRight, Send, Camera, FileText } from 'lucide-react';
import { DESCRIPTIONS_REQUIRED, PHOTOS_REQUIRED } from '../config/policy';

interface ReviewScreenProps {
  indicators: Indicator[];
  responses: Record<string, QuestionResponse>;
  onJumpToQuestion: (index: number) => void;
  onBackToAudit: () => void;
  onSubmitVisit: () => void;
  /** For people who may approve (supervisor, project lead): submit and approve in one step. */
  onSubmitAndApprove?: () => void;
  assessmentType: 'STORE' | 'MALL';
}

export const ReviewScreen: React.FC<ReviewScreenProps> = ({
  indicators,
  responses,
  onJumpToQuestion,
  onBackToAudit,
  onSubmitVisit,
  onSubmitAndApprove,
  assessmentType,
}) => {
  const [showConfirmModal, setShowConfirmModal] = React.useState(false);
  const [confirmMode, setConfirmMode] = React.useState<'send' | 'approve'>('send');
  const [showAllProblems, setShowAllProblems] = React.useState(false);
  const summary = calculateVisitSummary(indicators, responses, assessmentType);

  // Calculate detailed counts
  const totalQuestions = indicators.length;
  const answeredCount = Object.values(responses).filter((r) => r.answerState !== 'UNANSWERED').length;
  const missingCount = totalQuestions - answeredCount;
  const naCount = Object.values(responses).filter((r) => r.answerState === 'NOT_APPLICABLE').length;
  const frictionCount = Object.values(responses).filter((r) => r.answerState === 'FRICTION').length;
  const totalPhotos = Object.values(responses).reduce((sum, r) => sum + (r.photos?.length || 0), 0);
  const flagCount = Object.values(responses).filter((r) => r.isFlagged).length;
  const completionPercent = totalQuestions > 0 ? Math.round((answeredCount / totalQuestions) * 100) : 0;

  // Validation Problems detection (نیازمند تکمیل)
  const validationProblems: { indicator: Indicator; index: number; code: string; problemText: string }[] = [];

  indicators.forEach((ind, idx) => {
    const resp = responses[ind.id];
    if (!resp || resp.answerState === 'UNANSWERED') {
      validationProblems.push({
        indicator: ind,
        index: idx,
        code: ind.code,
        problemText: 'بدون پاسخ',
      });
    } else if (resp.answerState === 'FRICTION') {
      if (PHOTOS_REQUIRED && ind.requiresPhoto && (!resp.photos || resp.photos.length === 0)) {
        validationProblems.push({
          indicator: ind,
          index: idx,
          code: ind.code,
          problemText: 'عکس ندارد',
        });
      }
      if (DESCRIPTIONS_REQUIRED && ind.requiresComment && (!resp.comment || resp.comment.trim() === '')) {
        validationProblems.push({
          indicator: ind,
          index: idx,
          code: ind.code,
          problemText: 'توضیح الزامی',
        });
      }
    }
  });

  const canSubmit = validationProblems.length === 0;

  const handleConfirmSubmit = () => {
    setShowConfirmModal(false);
    if (confirmMode === 'approve' && onSubmitAndApprove) onSubmitAndApprove();
    else onSubmitVisit();
  };

  const ringRadius = 30;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference - (completionPercent / 100) * ringCircumference;

  return (
    <div className="review-page">
      {/* Dark Navy Hero Progress Banner (Exact Mockup Match) */}
      <div className="review-hero">
        <div className="review-hero__right">
          <svg width="78" height="78" viewBox="0 0 78 78" aria-hidden="true" style={{ flexShrink: 0 }}>
            <circle cx="39" cy="39" r={ringRadius} fill="none" stroke="rgba(255,255,255,0.14)" strokeWidth="7" />
            <circle
              cx="39"
              cy="39"
              r={ringRadius}
              fill="none"
              stroke={canSubmit ? "#34D399" : "#6AB8DE"}
              strokeWidth="7"
              strokeDasharray={ringCircumference}
              strokeDashoffset={ringOffset}
              strokeLinecap="round"
              transform="rotate(-90 39 39)"
            />
            <text x="39" y="38" textAnchor="middle" fill="#FFFFFF" fontSize="15" fontWeight="800" fontFamily="Vazirmatn">
              ٪{faDigits(completionPercent)}
            </text>
            <text x="39" y="51" textAnchor="middle" fill="rgba(226,235,245,0.72)" fontSize="8.5" fontFamily="Vazirmatn">
              تکمیل کل
            </text>
          </svg>
          <div>
            <h2 className="review-hero__title">پیشرفت کلی ارزیابی</h2>
            <p className="review-hero__sub">
              {faDigits(answeredCount)} از {faDigits(totalQuestions)} شاخص پاسخ‌داده‌شده
            </p>
            <p className="review-hero__sub" style={{ fontSize: 11.5, marginTop: 4, opacity: 0.8 }}>
              {canSubmit
                ? "تمامی الزامات تکمیل شده‌اند و فرم آمادهٔ ارسال نهایی است."
                : "پس از تکمیل موارد باقی‌مانده، فرم برای کنترل نهایی آماده خواهد شد."}
            </p>
          </div>
        </div>

        <div className="review-hero__left">
          <span style={{ fontSize: 12, fontWeight: 700, color: canSubmit ? "#6EE7B7" : "rgba(226,235,245,0.8)" }}>
            {canSubmit ? "آمادهٔ ارسال نهایی" : `آماده ارسال نیست · ${faDigits(validationProblems.length)} مورد باقی‌مانده`}
          </span>
          <button type="button" className="btn-primary" onClick={onBackToAudit}>
            <span>ادامه ارزیابی</span>
            <ArrowRight size={16} />
          </button>
        </div>
      </div>

      {/* 6 Compact Status Cards */}
      <div className="review-stats-6">
        <div className="review-stat">
          <span className="review-stat__label">پاسخ‌داده‌شده</span>
          <span className="review-stat__value">{faDigits(answeredCount)}</span>
        </div>
        <div className={`review-stat ${missingCount > 0 ? "is-alarm" : ""}`}>
          <span className="review-stat__label">بی‌پاسخ</span>
          <span className="review-stat__value">{faDigits(missingCount)}</span>
        </div>
        <div className="review-stat">
          <span className="review-stat__label">اصطکاک‌ها</span>
          <span className="review-stat__value">{faDigits(frictionCount)}</span>
        </div>
        <div className="review-stat">
          <span className="review-stat__label">غیرقابل بررسی</span>
          <span className="review-stat__value">{faDigits(naCount)}</span>
        </div>
        <div className="review-stat">
          <span className="review-stat__label">مدارک تصویری</span>
          <span className="review-stat__value">{faDigits(totalPhotos)}</span>
        </div>
        <div className="review-stat">
          <span className="review-stat__label">نشان‌دارها</span>
          <span className="review-stat__value">{faDigits(flagCount)}</span>
        </div>
      </div>

      <div className="glass-panel" style={{ padding: 24 }}>

        {/* Validation Problems Section (Section 24: نیازمند تکمیل) */}
        {validationProblems.length > 0 ? (
          <div
            style={{
              background: 'rgba(217, 74, 86, 0.08)',
              border: '1px solid rgba(217, 74, 86, 0.3)',
              borderRadius: 'var(--rs-radius-card)',
              padding: 18,
              margin: '24px 0',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
              <AlertCircle color="var(--rs-color-error)" size={20} />
              <h4 style={{ fontSize: 15, fontWeight: 700, color: 'var(--friction-high)' }}>
                نیازمند تکمیل ({validationProblems.length} مورد قبل از ارسال نهایی):
              </h4>
            </div>
            <p style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 12 }}>
              جهت ورود مستقیم به هر سوال، روی ردیف مربوطه کلیک کنید:
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {validationProblems.slice(0, showAllProblems ? undefined : PROBLEM_PREVIEW).map((prob) => (
                <div
                  key={`${prob.indicator.id}-${prob.problemText}`}
                  onClick={() => onJumpToQuestion(prob.index)}
                  style={{
                    background: 'var(--surface-chip)',
                    padding: '10px 14px',
                    borderRadius: 'var(--rs-radius-control)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    cursor: 'pointer',
                    fontSize: 13,
                    border: '1px solid var(--border-subtle)',
                    transition: 'all var(--rs-duration-micro) var(--rs-ease-standard)',
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.background = 'var(--surface-chip-hover)';
                    e.currentTarget.style.borderColor = 'var(--rs-color-error)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.background = 'var(--surface-chip)';
                    e.currentTarget.style.borderColor = 'var(--border-subtle)';
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                    <span className="indicator-code-badge" style={{ flexShrink: 0 }}>
                      {prob.code}
                    </span>
                    <span style={{ color: 'var(--text-main)', fontWeight: 600, minWidth: 0 }}>{prob.indicator.subject}</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                    <span style={{ fontSize: 12, color: 'var(--friction-high)', fontWeight: 700, whiteSpace: 'nowrap' }}>{prob.problemText}</span>
                    <span style={{ color: 'var(--text-muted)', fontSize: 14 }}>←</span>
                  </div>
                </div>
              ))}
            </div>
            {validationProblems.length > PROBLEM_PREVIEW && (
              <button
                type="button"
                className="btn-secondary"
                style={{ marginTop: 10, width: '100%', justifyContent: 'center' }}
                onClick={() => setShowAllProblems((v) => !v)}
              >
                {showAllProblems
                  ? 'نمایش کمتر'
                  : `نمایش همه (${faDigits(validationProblems.length)} مورد)`}
              </button>
            )}
          </div>
        ) : (
          <div
            style={{
              background: 'rgba(45, 157, 120, 0.08)',
              border: '1px solid rgba(45, 157, 120, 0.3)',
              borderRadius: 'var(--rs-radius-card)',
              padding: 16,
              margin: '24px 0',
              display: 'flex',
              alignItems: 'center',
              gap: 12,
            }}
          >
            <CheckCircle2 color="var(--rs-color-success)" size={26} />
            <div>
              <h4 style={{ fontSize: 14, fontWeight: 700, color: 'var(--rs-color-success)' }}>
                تمامی الزامات ارزیابی تکمیل شده است
              </h4>
              <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                هیچ سوال بی‌پاسخ یا اصطکاک بدون عکس و توضیح الزامی باقی نمانده است. آماده ارسال به کارتابل سرپرست ممیزی.
              </p>
            </div>
          </div>
        )}

        {/* Submit Actions */}
        <div style={{ display: 'flex', gap: 12, marginTop: 24, flexWrap: 'wrap' }}>
          <button type="button" className="btn-secondary" style={{ flex: 1, justifyContent: 'center' }} onClick={onBackToAudit}>
            ویرایش پاسخ‌ها
          </button>

          <button
            type="button"
            className="btn-primary"
            style={{
              flex: 1.5,
              justifyContent: 'center',
              background: canSubmit ? 'var(--rs-color-action-primary)' : 'var(--surface-disabled)',
              color: canSubmit ? '#fff' : 'var(--text-on-disabled)',
              cursor: canSubmit ? 'pointer' : 'not-allowed',
              boxShadow: canSubmit ? '0 4px 16px rgba(0, 125, 170, 0.35)' : 'none',
            }}
            disabled={!canSubmit}
            onClick={() => { setConfirmMode('send'); setShowConfirmModal(true); }}
          >
            <Send size={18} />
            <span>ارسال رسمی برای سرپرست</span>
          </button>

          {onSubmitAndApprove && (
            <button
              type="button"
              className="btn-primary"
              style={{ flex: '1 1 100%', justifyContent: 'center', background: canSubmit ? 'var(--status-clean)' : 'var(--surface-disabled)', cursor: canSubmit ? 'pointer' : 'not-allowed' }}
              disabled={!canSubmit}
              onClick={() => { setConfirmMode('approve'); setShowConfirmModal(true); }}
            >
              <span>ثبت و تأیید نهایی (بدون ارسال به سرپرست دیگر)</span>
            </button>
          )}
        </div>
      </div>

      {/* Confirmation Modal (Section 25) */}
      {showConfirmModal && (
        <div className="friction-sheet-backdrop" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
          <div className="glass-panel" style={{ maxWidth: 440, width: '100%', padding: 24, textAlign: 'center' }}>
            <div style={{ width: 56, height: 56, borderRadius: '50%', background: 'rgba(0, 167, 242, 0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' }}>
              <Send size={28} color="var(--rs-color-brand-cyan)" />
            </div>
            <h3 style={{ fontSize: 17, fontWeight: 700, marginBottom: 8, color: 'var(--theme-text-primary)' }}>
              {confirmMode === 'approve' ? 'ثبت و تأیید نهایی پرسشنامه' : 'تأیید نهایی و ارسال به سرپرست'}
            </h3>
            <p style={{ fontSize: 13, color: 'var(--text-muted)', lineHeight: 1.6, marginBottom: 20 }}>
              {confirmMode === 'approve'
                ? 'پرسشنامه ثبت می‌شود، همهٔ یافته‌ها تأیید می‌شوند و گزارش رسمی همین حالا صادر می‌شود.'
                : 'آیا از ارسال رسمی چک‌لیست اطمینان دارید؟'}
              <br />
              <strong style={{ color: 'var(--rs-color-warning)' }}>
                پس از ارسال، فرم در وضعیت فقط‌خواندنی (Read-Only) قرار می‌گیرد
              </strong>{' '}
              و ویرایش مجدد آن تنها در صورت بازگرداندن توسط سرپرست امکان‌پذیر خواهد بود.
            </p>

            <div style={{ display: 'flex', gap: 12 }}>
              <button
                type="button"
                className="btn-secondary"
                style={{ flex: 1, justifyContent: 'center' }}
                onClick={() => setShowConfirmModal(false)}
              >
                انصراف و بازگشت
              </button>
              <button
                type="button"
                className="btn-primary"
                style={{ flex: 1.2, justifyContent: 'center', background: 'var(--rs-color-action-primary)', boxShadow: '0 4px 16px rgba(0, 125, 170, 0.35)' }}
                onClick={handleConfirmSubmit}
              >
                {confirmMode === 'approve' ? 'ثبت و تأیید نهایی' : 'تأیید و ارسال به سرپرست'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
