import React from 'react';

interface RetailSolutionsLogoProps {
  variant?: 'light' | 'dark' | 'symbol' | 'symbol-dark' | 'compact' | 'badge';
  colorScheme?: 'light' | 'dark';
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'custom';
  height?: number;
  width?: number;
  className?: string;
  showSubbrand?: boolean;
  subbrandText?: string;
}

/**
 * Official Retail Solutions Brand Logo & Symbol
 * Uses the exact official open-square mark + RETAIL Solutions lockup.
 */
export const RetailSolutionsLogo: React.FC<RetailSolutionsLogoProps> = ({
  variant = 'dark',
  colorScheme,
  size = 'md',
  height,
  width,
  className = '',
  showSubbrand = false,
  subbrandText = 'ارزیابی تجربه مشتری',
}) => {
  const isDark = colorScheme
    ? colorScheme === 'dark'
    : variant === 'dark' || variant === 'symbol-dark';

  const defaultHeight =
    size === 'xs'
      ? 26
      : size === 'sm'
      ? 32
      : size === 'md'
      ? 42
      : size === 'lg'
      ? 54
      : height || 42;

  const bracketColor = isDark ? '#FFFFFF' : '#000000';
  const subtextColor = isDark ? '#94A3B8' : '#64748B';
  const logoSrc = isDark ? '/retail-solutions-logo-dark.png' : '/retail-solutions-logo.png';

  // 1. Compact / Symbol Mark (Mobile Top Bar & Collapsed Sidebar)
  if (variant === 'compact' || variant === 'badge' || variant === 'symbol' || variant === 'symbol-dark') {
    return (
      <div
        className={`rs-brand-badge-mark ${className}`}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 8,
          direction: 'ltr',
          userSelect: 'none',
        }}
      >
        <img
          src={logoSrc}
          alt="Retail Solutions"
          style={{
            height: defaultHeight,
            width: width || 'auto',
            display: 'block',
            objectFit: 'contain',
            flexShrink: 0,
          }}
        />

        {showSubbrand && (
          <div style={{ display: 'flex', flexDirection: 'column', textAlign: 'right', direction: 'rtl' }}>
            <span
              style={{
                fontSize: 13,
                fontWeight: 800,
                color: isDark ? '#F8FAFC' : bracketColor,
                letterSpacing: '-0.01em',
                lineHeight: 1.2,
              }}
            >
              Retail Solutions
            </span>
            <span style={{ fontSize: 11, color: '#00A7F2', fontWeight: 700, marginTop: 1 }}>
              {subbrandText}
            </span>
          </div>
        )}
      </div>
    );
  }

  // 2. Full Official Brand Logo
  return (
    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 12 }} className={className}>
      <img
        src={logoSrc}
        alt="Retail Solutions"
        style={{
          height: defaultHeight,
          width: width || 'auto',
          display: 'block',
          objectFit: 'contain',
          direction: 'ltr',
        }}
      />

      {showSubbrand && (
        <div
          style={{
            borderRight: `1.5px solid ${isDark ? 'rgba(255,255,255,0.15)' : 'var(--theme-card-border)'}`,
            paddingRight: 10,
            marginRight: 4,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            textAlign: 'right',
            direction: 'rtl',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
            <span style={{ fontSize: 12, fontWeight: 700, color: isDark ? '#fff' : '#16213E' }}>
              ارزیابی میدانی
            </span>
          </div>
          <span style={{ fontSize: 11, color: subtextColor, marginTop: 2 }}>
            {subbrandText}
          </span>
        </div>
      )}
    </div>
  );
};
