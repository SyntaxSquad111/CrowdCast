import React from 'react';
import Badge from './Badge';
import { formatSlotTime, formatDate, slotStatusLabel } from '../../utils/formatters';

/**
 * SlotCard — displays a single slot's time, capacity, and status.
 * Can be selectable (for booking forms) or read-only (for slot browser).
 */
export default function SlotCard({ slot, selected, onSelect, readOnly = false }) {
  const { start_time, end_time, capacity, booked_count, status, date } = slot;
  const remaining = capacity - booked_count;
  const pctUsed = booked_count / capacity;

  const isBookable = status === 'available' || status === 'almost_full';

  // Determine capacity bar color
  const barColor = pctUsed < 0.6 ? 'low' : pctUsed < 0.85 ? 'mid' : 'high';

  // Determine remaining count color
  const remainingClass =
    remaining === 0 ? 'none' : remaining <= capacity * 0.2 ? 'low' : 'remaining';

  const handleClick = () => {
    if (!readOnly && isBookable && onSelect) onSelect(slot);
  };

  const handleKeyDown = (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && !readOnly && isBookable) {
      e.preventDefault();
      onSelect?.(slot);
    }
  };

  return (
    <div
      className={[
        'slot-card',
        selected ? 'selected' : '',
        !isBookable && !readOnly ? 'disabled' : '',
      ].filter(Boolean).join(' ')}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
      role={!readOnly && isBookable ? 'radio' : undefined}
      aria-checked={selected}
      tabIndex={!readOnly && isBookable ? 0 : undefined}
      aria-label={`Slot ${formatSlotTime(start_time, end_time)} — ${slotStatusLabel(status)}`}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 'var(--space-2)' }}>
        <p className="slot-card__time">{formatSlotTime(start_time, end_time)}</p>
        <Badge status={status} />
      </div>

      {readOnly && date && (
        <p style={{ fontSize: 'var(--text-xs)', color: 'var(--color-text-muted)', marginBottom: 'var(--space-2)' }}>
          {formatDate(date)}
        </p>
      )}

      <div className="slot-card__capacity">
        <div className="slot-card__cap-item">
          <span className="slot-card__cap-label">Capacity</span>
          <span className="slot-card__cap-value">{capacity}</span>
        </div>
        <div className="slot-card__cap-item">
          <span className="slot-card__cap-label">Booked</span>
          <span className="slot-card__cap-value">{booked_count}</span>
        </div>
        <div className="slot-card__cap-item">
          <span className="slot-card__cap-label">Remaining</span>
          <span className={`slot-card__cap-value ${remainingClass}`}>{remaining}</span>
        </div>
      </div>

      <div className="capacity-bar" aria-hidden="true">
        <div
          className={`capacity-bar__fill ${barColor}`}
          style={{ width: `${Math.min(pctUsed * 100, 100)}%` }}
        />
      </div>
    </div>
  );
}
