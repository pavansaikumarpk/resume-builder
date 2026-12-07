import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { LandingPage } from './landing/LandingPage.jsx';
const LoginPage = lazy(() => import('./auth/LoginPage').then(m => ({ default: m.LoginPage })));
const SignupPage = lazy(() => import('./auth/SignupPage').then(m => ({ default: m.SignupPage })));
const DashboardPage = lazy(() => import('./dashboard/DashboardPage'));
const WorkspacePage = lazy(() => import('./editor/WorkspacePage'));
const PublicPortfolioPage = lazy(() => import('./portfolio/PublicPortfolioPage'));
const TemplatesPage = lazy(() => import('./templates/TemplatesPage'));
const AIUsageBadge=lazy(()=>import('./components/AIUsageBadge'));
const GuestCheck=lazy(()=>import('./landing/GuestCheck'));
const FeedbackPage=lazy(()=>import('./landing/FeedbackPage'));
import {getToken} from './utils/sessionStorage.js';
import {ExperienceTelemetry} from './components/ExperienceTelemetry';

function ProtectedRoute({ children }) {
  const token = getToken();
  const hasValidToken = Boolean(token && token !== 'undefined' && token !== 'null');
  return hasValidToken ? children : <Navigate to="/login" replace />;
}

export default function App() {
  return (
    <BrowserRouter>
      <ExperienceTelemetry/>
      <Suspense fallback={<main role="status" className="min-h-screen grid place-items-center bg-slate-50 text-slate-600">Loading workspace…</main>}>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/check" element={<GuestCheck/>} />
        <Route path="/feedback" element={<FeedbackPage/>} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/signup" element={<SignupPage />} />

        <Route path="/dashboard" element={<ProtectedRoute><DashboardPage /><Suspense fallback={null}><AIUsageBadge/></Suspense></ProtectedRoute>} />
        <Route path="/templates" element={<ProtectedRoute><TemplatesPage /></ProtectedRoute>} />
        <Route path="/workspace/:id" element={<ProtectedRoute><WorkspacePage /></ProtectedRoute>} />
        <Route path="/p/:slug" element={<PublicPortfolioPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
