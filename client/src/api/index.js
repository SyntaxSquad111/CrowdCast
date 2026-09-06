import axios from 'axios';

const BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

const api = axios.create({
  baseURL: `${BASE_URL}/api`,
  headers: { 'Content-Type': 'application/json' },
  timeout: 15000,
});

// Response interceptor — unwrap data or throw a clean error
api.interceptors.response.use(
  (response) => response.data,
  (error) => {
    const message =
      error.response?.data?.message ||
      error.response?.data?.errors?.[0]?.msg ||
      'Unable to connect to the server. Please try again.';
    const err = new Error(message);
    err.status = error.response?.status;
    err.errors = error.response?.data?.errors;
    return Promise.reject(err);
  }
);

// ── Slots ─────────────────────────────────────────────────────
export const slotsApi = {
  list: (date) => api.get('/slots', { params: date ? { date } : {} }),
  get: (id) => api.get(`/slots/${id}`),
  create: (data) => api.post('/slots', data),
  updateStatus: (id, status) => api.patch(`/slots/${id}/status`, { status }),
};

// ── Visitors ──────────────────────────────────────────────────
export const visitorsApi = {
  register: (data) => api.post('/visitors', data),
};

// ── School groups ─────────────────────────────────────────────
export const schoolGroupsApi = {
  register: (data) => api.post('/school-groups', data),
};

// ── Bookings ──────────────────────────────────────────────────
export const bookingsApi = {
  get: (ref) => api.get(`/bookings/${ref}`),
  cancel: (ref) => api.patch(`/bookings/${ref}/cancel`),
  reschedule: (ref, new_slot_id) => api.patch(`/bookings/${ref}/reschedule`, { new_slot_id }),
};

// ── Tickets ───────────────────────────────────────────────────
export const ticketsApi = {
  get: (confirmationCode) => api.get(`/tickets/${confirmationCode}`),
};

export default api;
