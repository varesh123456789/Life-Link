import { useState, lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './context/ToastContext';
import { LocationProvider } from './context/LocationContext';
import { ProtectedRoute } from './components/auth/ProtectedRoute';
import { LifeLinkLoadingScreen } from './components/ui/LifeLinkLoadingScreen';
import { Spinner } from './components/common/Spinner';

// Common Components
import { SkipToContent } from './components/common/SkipToContent';
import { ScrollToTop } from './components/common/ScrollToTop';
import { ToastContainer } from './components/common/ToastContainer';
import { BackToTop } from './components/common/BackToTop';
import { PrivacyNotice } from './components/common/PrivacyNotice';
import { KarishmaFloatingButton } from './components/karishma/KarishmaFloatingButton';

// Eager landing page; secondary routes & heavy dashboards lazy-loaded for fast initial paint
import { HomePage } from './pages/HomePage';

const BloodBankDirectoryPage = lazy(() => import('./pages/BloodBankDirectoryPage').then(m => ({ default: m.BloodBankDirectoryPage })));
const BloodCampsPage = lazy(() => import('./pages/BloodCampsPage').then(m => ({ default: m.BloodCampsPage })));
const LoginPage = lazy(() => import('./pages/LoginPage').then(m => ({ default: m.LoginPage })));
const RegisterPage = lazy(() => import('./pages/RegisterPage').then(m => ({ default: m.RegisterPage })));
const PledgePage = lazy(() => import('./pages/PledgePage').then(m => ({ default: m.PledgePage })));
const PrivacyPage = lazy(() => import('./pages/PrivacyPage').then(m => ({ default: m.PrivacyPage })));
const TermsPage = lazy(() => import('./pages/TermsPage').then(m => ({ default: m.TermsPage })));
const DonorDashboardPage = lazy(() => import('./pages/dashboard/DonorDashboardPage').then(m => ({ default: m.DonorDashboardPage })));
const RequesterDashboardPage = lazy(() => import('./pages/dashboard/RequesterDashboardPage').then(m => ({ default: m.RequesterDashboardPage })));
const SuperAdminDashboardPage = lazy(() => import('./pages/dashboard/SuperAdminDashboardPage').then(m => ({ default: m.SuperAdminDashboardPage })));
const OrganizerDashboardPage = lazy(() => import('./pages/dashboard/OrganizerDashboardPage').then(m => ({ default: m.OrganizerDashboardPage })));
const StyleGuide = lazy(() => import('./pages/StyleGuide').then(m => ({ default: m.StyleGuide })));
const CertificatePage = lazy(() => import('./components/pledge/CertificatePage').then(m => ({ default: m.CertificatePage })));

const RouteFallback = () => (
  <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex items-center justify-center">
    <Spinner size="md" />
  </div>
);

const KarishmaGlobalGate = () => {
  const { pathname } = useLocation();
  const normalizedPath = pathname.replace(/\/+$/, '') || '/';
  if (normalizedPath === '/login' || normalizedPath === '/register') {
    return null;
  }
  return <KarishmaFloatingButton />;
};

function App() {
  const [showLoadingScreen, setShowLoadingScreen] = useState(() => {
    if (typeof window === 'undefined') return false;
    // Show splash on every initial tab/page visit per session
    return !sessionStorage.getItem('lifelink_has_loaded');
  });

  const handleLoadingComplete = () => {
    sessionStorage.setItem('lifelink_has_loaded', 'true');
    setShowLoadingScreen(false);
  };

  return (
    <ThemeProvider>
      <AuthProvider>
        <ToastProvider>
          <LocationProvider>
            {showLoadingScreen && (
              <LifeLinkLoadingScreen onFinished={handleLoadingComplete} />
            )}
            <BrowserRouter>
              <ScrollToTop />
              <SkipToContent />
              <Suspense fallback={<RouteFallback />}>
              <Routes>
              {/* Public Routes */}
              <Route path="/" element={<HomePage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/pledge" element={<PledgePage />} />
              <Route path="/pledge/certificate/:certificateNumber" element={<CertificatePage />} />
              <Route path="/privacy" element={<PrivacyPage />} />
              <Route path="/terms" element={<TermsPage />} />

              {/* Protected Routes - Donor */}
              <Route
                path="/dashboard/donor"
                element={
                  <ProtectedRoute role="donor">
                    <DonorDashboardPage />
                  </ProtectedRoute>
                }
              />

              {/* Protected Routes - Requester */}
              <Route
                path="/dashboard/requester"
                element={
                  <ProtectedRoute role="requester">
                    <RequesterDashboardPage />
                  </ProtectedRoute>
                }
              />

              {/* Protected Routes - Admin */}
              <Route
                path="/dashboard/super-admin"
                element={
                  <ProtectedRoute role="super_admin">
                    <SuperAdminDashboardPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/dashboard/admin"
                element={
                  <ProtectedRoute role="super_admin">
                    <SuperAdminDashboardPage />
                  </ProtectedRoute>
                }
              />

              {/* Developer route - design system reference (auth-gated) */}
              <Route path="/directory" element={<BloodBankDirectoryPage />} />
              <Route path="/blood-camps" element={<BloodCampsPage />} />
              <Route path="/style-guide" element={<StyleGuide />} />

              {/* Organizer Dashboard - any authenticated user with camps */}
              <Route
                path="/dashboard/organizer"
                element={
                  <ProtectedRoute>
                    <OrganizerDashboardPage />
                  </ProtectedRoute>
                }
              />

              {/* Catch-all - Redirect to Home */}
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
              </Suspense>
            <div className="print:hidden">
              <ToastContainer />
              <BackToTop />
              <PrivacyNotice />
              <KarishmaGlobalGate />
            </div>
          </BrowserRouter>
        </LocationProvider>
      </ToastProvider>
    </AuthProvider>
  </ThemeProvider>
  );
}

export default App;
