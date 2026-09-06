import React from 'react';

/**
 * FormField — wraps label + input/select/textarea with error and hint.
 */
export function FormField({ label, required, hint, error, children, id }) {
  return (
    <div className="form-field">
      {label && (
        <label className="form-label" htmlFor={id}>
          {label}
          {required && <span className="form-label__required" aria-hidden="true"> *</span>}
        </label>
      )}
      {children}
      {hint && !error && <p className="form-hint">{hint}</p>}
      {error && <p className="form-error" role="alert">{error}</p>}
    </div>
  );
}

/**
 * TextInput
 */
export function TextInput({ id, error, ...props }) {
  return (
    <input
      id={id}
      className={`form-input ${error ? 'error' : ''}`}
      aria-invalid={!!error}
      aria-describedby={error ? `${id}-error` : undefined}
      {...props}
    />
  );
}

/**
 * SelectInput
 */
export function SelectInput({ id, error, children, ...props }) {
  return (
    <select
      id={id}
      className={`form-select ${error ? 'error' : ''}`}
      aria-invalid={!!error}
      {...props}
    >
      {children}
    </select>
  );
}

/**
 * Textarea
 */
export function Textarea({ id, error, ...props }) {
  return (
    <textarea
      id={id}
      className={`form-textarea ${error ? 'error' : ''}`}
      aria-invalid={!!error}
      {...props}
    />
  );
}
