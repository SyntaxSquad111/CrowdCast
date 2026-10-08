import React from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import Header from './components/layout/Header';
import Footer from './components/layout/Footer';
import Home from './pages/Home';
import SlotBrowser from './pages/SlotBrowser';
import VisitorRegistration from './pages/VisitorRegistration';
import SchoolRegistration from './pages/SchoolRegistration';
import BookingLookup from './pages/BookingLookup';
import TicketView from './pages/TicketView';
import SlotManage from './pages/SlotManage';
import EntryExitScanner from './pages/EntryExitScanner';
import PredictionDashboard from './pages/PredictionDashboard';
import Login from './pages/Login';
import StaffDashboard from './pages/StaffDashboard';
import AnalyticsDashboard from './pages/AnalyticsDashboard';
import NotificationDashboard from './pages/NotificationDashboard';
import ProtectedRoute from './components/auth/ProtectedRoute';
import AdminRoute from './components/auth/AdminRoute';

function NotFound() {
  return <main className="page-main"><div className="container" style={{ textAlign: 'center', paddingTop: 'var(--space-16)' }}><h1 className="page-title">404 — Page Not Found</h1><p style={{ color: 'var(--color-text-muted)', marginTop: 'var(--space-4)' }}>The page you are looking for does not exist.</p><a href="/" className="btn btn--primary" style={{ display: 'inline-flex', marginTop: 'var(--space-6)' }}>Return Home</a></div></main>;
}

export default function App() {
  return <BrowserRouter><div className="page-shell"><Header /><Routes>
    <Route path="/" element={<Home />} />
    <Route path="/slots" element={<SlotBrowser />} />
    <Route path="/slots/manage" element={<AdminRoute><SlotManage /></AdminRoute>} />
    <Route path="/register" element={<VisitorRegistration />} />
    <Route path="/school-register" element={<SchoolRegistration />} />
    <Route path="/my-booking" element={<BookingLookup />} />
    <Route path="/ticket/:confirmationCode" element={<TicketView />} />
    <Route path="/login" element={<Login />} />
    <Route path="/staff/dashboard" element={<ProtectedRoute><StaffDashboard /></ProtectedRoute>} />
    <Route path="/staff/scanner" element={<ProtectedRoute><EntryExitScanner /></ProtectedRoute>} />
    <Route path="/staff/predictions" element={<ProtectedRoute><PredictionDashboard /></ProtectedRoute>} />
    <Route path="/admin/analytics" element={<AdminRoute><AnalyticsDashboard /></AdminRoute>} />
    <Route path="/admin/notifications" element={<AdminRoute><NotificationDashboard /></AdminRoute>} />
    <Route path="*" element={<NotFound />} />
  </Routes><Footer /></div></BrowserRouter>;
}
