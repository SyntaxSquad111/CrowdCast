import React from 'react';
import { slotStatusLabel } from '../../utils/formatters';

/**
 * Badge — displays slot status or booking status with color coding.
 * Adds a dot indicator so status is not communicated by color alone.
 */
export default function Badge({ status, label }) {
  const displayLabel = label || slotStatusLabel(status);
  return (
    <span
      className={`badge badge--${status}`}
      aria-label={`Status: ${displayLabel}`}
    >
      {displayLabel}
    </span>
  );
}
