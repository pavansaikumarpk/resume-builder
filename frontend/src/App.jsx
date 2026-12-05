import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { LandingPage } from './landing/LandingPage.jsx';
const LoginPage = lazy(() => import('./auth/LoginPage').then(m => ({ default: m.LoginPage })));
const SignupPage = lazy(() => import('./auth/SignupPage').then(m => ({ default: m.SignupPage })));
const DashboardPage = lazy(() => import('./dashboard/DashboardPage'));
const WorkspacePage = lazy(() => import('./editor/WorkspacePage'));
const PublicPortfolioPage = lazy(() => import('./portfolio/PublicPortfolioPage'));
const TemplatesPage = lazy(() => import('./templates/TemplatesPage'));
import AIUsageBadge from './components/AIUsageBadge';

function ProtectedRoute({ children }) {
  const token = localStorage.getItem('token');
  const hasValidToken = Boolean(token && token !== 'undefined' && token !== 'null');
  return hasValidToken ? children : <Navigate to="/login" replace />;
}

export default function App() {
  return (
    <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <Suspense fallback={<main role="status" className="min-h-screen grid place-items-center bg-slate-50 text-slate-600">Loading workspace…</main>}>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/signup" element={<SignupPage />} />

        <Route path="/dashboard" element={<ProtectedRoute><DashboardPage /></ProtectedRoute>} />
        <Route path="/templates" element={<ProtectedRoute><TemplatesPage /></ProtectedRoute>} />
        <Route path="/workspace/:id" element={<ProtectedRoute><WorkspacePage /></ProtectedRoute>} />
        <Route path="/p/:slug" element={<PublicPortfolioPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      </Suspense>
      <AIUsageBadge />
    </BrowserRouter>
  );
}
