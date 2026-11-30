import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { LanguageProvider } from './context/LanguageContext';
import Navbar from './components/Navbar';
import AnimatedChakraBackground from './components/AnimatedChakraBackground';
import AiAssistantWidget from './components/AiAssistantWidget';
import HomePage from './pages/HomePage';
import ReportPage from './pages/ReportPage';
import TrackComplaintsPage from './pages/TrackComplaintsPage';
import LeaderboardPage from './pages/LeaderboardPage';
import AuthPage from './pages/AuthPage';
import AdminDashboardPage from './pages/AdminDashboardPage';

function RequireUser({ children }) {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (!user || user.role !== 'user') return <Navigate to="/auth" replace />;
  return children;
}

function RequireAdmin({ children }) {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (!user || user.role !== 'admin') return <Navigate to="/auth?portal=admin" replace />;
  return children;
}

function CitizenReportRoute({ children }) {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (user?.role === 'admin') return <Navigate to="/admin" replace />;
  return children;
}

function RootRoute() {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (!user) return <Navigate to="/auth" replace />;
  if (user.role === 'admin') return <Navigate to="/admin" replace />;
  return (
    <>
      <HomePage />
      <AiAssistantWidget />
    </>
  );
}

function AppRoutes() {
  return (
    <div className="relative isolate min-h-screen text-slate-900">
      <AnimatedChakraBackground />

      <div className="relative z-10 min-h-screen">
        <Navbar />
        <main className="mx-auto max-w-7xl px-4 pt-6">
          <Routes>
            <Route path="/" element={<RootRoute />} />
            <Route
              path="/report"
              element={
                <CitizenReportRoute>
                  <ReportPage />
                </CitizenReportRoute>
              }
            />
            <Route
              path="/my-reports"
              element={
                <RequireUser>
                  <TrackComplaintsPage />
                </RequireUser>
              }
            />
            <Route
              path="/leaderboard"
              element={
                <>
                  <LeaderboardPage />
                  <AiAssistantWidget />
                </>
              }
            />
            <Route path="/auth" element={<AuthPage />} />
            <Route
              path="/admin"
              element={
                <RequireAdmin>
                  <AdminDashboardPage />
                </RequireAdmin>
              }
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <LanguageProvider>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </LanguageProvider>
    </BrowserRouter>
  );
}
