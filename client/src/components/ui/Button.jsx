import React from 'react';

/**
 * Reusable button component.
 * Variants: primary (default), secondary, danger
 * Sizes: sm, md (default), lg
 */
export default function Button({
  children,
  variant = 'primary',
  size = 'md',
  type = 'button',
  disabled = false,
  loading = false,
  fullWidth = false,
  onClick,
  className = '',
  ...rest
}) {
  const classes = [
    'btn',
    `btn--${variant}`,
    size === 'sm' ? 'btn--sm' : size === 'lg' ? 'btn--lg' : '',
    fullWidth ? 'btn--full' : '',
    className,
  ].filter(Boolean).join(' ');

  return (
    <button
      type={type}
      className={classes}
      disabled={disabled || loading}
      onClick={onClick}
      {...rest}
    >
      {loading && (
        <span
          style={{
            width: '14px', height: '14px',
            border: '2px solid rgba(255,255,255,0.4)',
            borderTopColor: 'currentColor',
            borderRadius: '50%',
            display: 'inline-block',
            animation: 'spin 0.7s linear infinite',
            flexShrink: 0,
          }}
          aria-hidden="true"
        />
      )}
      {children}
    </button>
  );
}
