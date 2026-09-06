import React from 'react';

/**
 * Alert — success, error, warning, info
 */
export default function Alert({ type = 'info', title, children }) {
  const icons = {
    success: '✓',
    error: '✕',
    warning: '⚠',
    info: 'ℹ',
  };

  return (
    <div className={`alert alert--${type}`} role={type === 'error' ? 'alert' : 'status'}>
      <span className="alert__icon" aria-hidden="true">{icons[type]}</span>
      <div>
        {title && <p className="alert__title">{title}</p>}
        <div>{children}</div>
      </div>
    </div>
  );
}
