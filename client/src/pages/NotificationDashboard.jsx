import '../styles/notifications.css';
import { useEffect, useMemo, useState } from 'react';
import { notificationsApi } from '../api';

const STATUS_OPTIONS = [
  { value: '', label: 'All notifications' },
  { value: 'queued', label: 'Queued' },
  { value: 'sent', label: 'Sent' },
  { value: 'failed', label: 'Failed' },
];

function formatDateTime(value) {
  if (!value) return '—';
  return new Date(value).toLocaleString('en-IN', {
    day: '2-digit', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });
}

function eventLabel(value) {
  return {
    booking_confirmed: 'Booking confirmed',
    booking_cancelled: 'Booking cancelled',
    booking_rescheduled: 'Booking rescheduled',
  }[value] || value || '—';
}

function statusClass(status) {
  return {
    queued: 'notification-status notification-status--queued',
    sent: 'notification-status notification-status--sent',
    failed: 'notification-status notification-status--failed',
  }[status] || 'notification-status';
}

function MetricCard({ label, value, helper }) {
  return (
    <section className="analytics-metric">
      <div className="analytics-metric__label">{label}</div>
      <div className="analytics-metric__value">{value}</div>
      <div className="analytics-metric__helper">{helper}</div>
    </section>
  );
}

export default function NotificationDashboard() {
  const [status, setStatus] = useState('');
  const [stats, setStats] = useState(null);
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [requeueingId, setRequeueingId] = useState(null);
  const [error, setError] = useState('');

  async function loadNotifications({ showSpinner = true } = {}) {
    if (showSpinner) setLoading(true);
    else setRefreshing(true);
    setError('');

    try {
      const [statsResponse, listResponse] = await Promise.all([
        notificationsApi.getStats(),
        notificationsApi.list({ status: status || undefined, limit: 100 }),
      ]);

      setStats(statsResponse.data);
      setNotifications(listResponse.data || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  async function handleRequeue(notificationId) {
    setRequeueingId(notificationId);
    setError('');

    try {
      await notificationsApi.requeue(notificationId);
      await loadNotifications({ showSpinner: false });
    } catch (err) {
      setError(err.message);
    } finally {
      setRequeueingId(null);
    }
  }

  useEffect(() => {
    loadNotifications();
  }, [status]);

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      loadNotifications({ showSpinner: false });
    }, 15000);

    return () => window.clearInterval(intervalId);
  }, [status]);

  const failedNotifications = useMemo(
    () => notifications.filter((item) => item.status === 'failed'),
    [notifications]
  );

  return (
    <main className="page-main">
      <div className="container">
        <div className="dashboard-header">
          <div>
            <div className="dashboard-eyebrow">Administration</div>
            <h1 className="page-title">Notification Center</h1>
            <p className="dashboard-subtitle">
              Monitor booking communication delivery, retries, provider responses, and operator requeues.
            </p>
          </div>

          <button
            className="btn btn--secondary"
            type="button"
            onClick={() => loadNotifications({ showSpinner: false })}
            disabled={refreshing || requeueingId !== null}
          >
            {refreshing ? 'Refreshing…' : 'Refresh'}
          </button>
        </div>

        <section className="notification-filter">
          <div>
            <label className="form-label" htmlFor="notification-status">Delivery status</label>
            <select
              id="notification-status"
              className="form-input"
              value={status}
              onChange={(event) => setStatus(event.target.value)}
              disabled={requeueingId !== null}
            >
              {STATUS_OPTIONS.map((option) => (
                <option value={option.value} key={option.value || 'all'}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
          <div className="notification-filter__summary">
            Auto-refreshes every 15 seconds.
          </div>
        </section>

        {error ? <div className="alert alert--error">{error}</div> : null}

        {loading && !stats ? (
          <div className="loading-state">
            <div className="loading-state__spinner" />
            <div className="loading-state__text">Loading notification status…</div>
          </div>
        ) : (
          <>
            <section className="analytics-metrics-grid">
              <MetricCard label="Total" value={stats?.total ?? 0} helper="All notification records" />
              <MetricCard label="Queued" value={stats?.queued ?? 0} helper="Waiting for delivery" />
              <MetricCard label="Sent" value={stats?.sent ?? 0} helper="Provider accepted" />
              <MetricCard label="Failed" value={stats?.failed ?? 0} helper="Reached retry limit" />
            </section>

            {failedNotifications.length ? (
              <section className="notification-warning">
                <strong>{failedNotifications.length} failed notification(s) in the current view.</strong>
                <span>Use Requeue to place a failed notification back in the delivery queue.</span>
              </section>
            ) : null}

            <section className="dashboard-section">
              <div className="dashboard-section__header">
                <div>
                  <h2 className="dashboard-section__title">Delivery log</h2>
                  <p className="dashboard-section__subtitle">
                    Showing up to 100 notifications, newest first.
                  </p>
                </div>
              </div>

              {notifications.length ? (
                <div className="table-wrapper">
                  <table className="data-table notification-table" aria-label="Notification delivery log">
                    <thead>
                      <tr>
                        <th>Created</th>
                        <th>Booking</th>
                        <th>Event</th>
                        <th>Recipient</th>
                        <th>Status</th>
                        <th>Attempts</th>
                        <th>Provider ID</th>
                        <th>Last error</th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {notifications.map((notification) => (
                        <tr key={notification.id}>
                          <td>{formatDateTime(notification.created_at)}</td>
                          <td className="notification-table__booking">
                            {notification.booking_ref || `#${notification.booking_id || '—'}`}
                          </td>
                          <td>{eventLabel(notification.event_type)}</td>
                          <td className="notification-table__email">{notification.recipient_email || '—'}</td>
                          <td><span className={statusClass(notification.status)}>{notification.status}</span></td>
                          <td>{notification.attempts}</td>
                          <td className="notification-table__provider">{notification.provider_message_id || '—'}</td>
                          <td className="notification-table__error">{notification.last_error || '—'}</td>
                          <td className="notification-table__action">
                            {notification.status === 'failed' ? (
                              <button
                                className="btn btn--secondary"
                                type="button"
                                onClick={() => handleRequeue(notification.id)}
                                disabled={requeueingId !== null}
                              >
                                {requeueingId === notification.id ? 'Requeueing…' : 'Requeue'}
                              </button>
                            ) : (
                              '—'
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="empty-state">
                  <div className="empty-state__text">No notifications match the selected status.</div>
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </main>
  );
}