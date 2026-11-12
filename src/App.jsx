import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { BloodCampsPage } from './pages/BloodCampsPage';
import { AuthProvider } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './context/ToastContext';
import { ProtectedRoute } from './components/auth/ProtectedRoute';

// Common Components
import { SkipToContent } from './components/common/SkipToContent';
import { ToastContainer } from './components/common/ToastContainer';
import { BackToTop } from './components/common/BackToTop';
import { PrivacyNotice } from './components/common/PrivacyNotice';
import { KarishmaFloatingButton } from './components/karishma/KarishmaFloatingButton';

// Pages
import { BloodBankDirectoryPage } from './pages/BloodBankDirectoryPage';
import { HomePage } from './pages/HomePage';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { PledgePage } from './pages/PledgePage';
import { PrivacyPage } from './pages/PrivacyPage';
import { TermsPage } from './pages/TermsPage';
import { DonorDashboardPage } from './pages/dashboard/DonorDashboardPage';
import { RequesterDashboardPage } from './pages/dashboard/RequesterDashboardPage';
import { SuperAdminDashboardPage } from './pages/dashboard/SuperAdminDashboardPage';
import { OrganizerDashboardPage } from './pages/dashboard/OrganizerDashboardPage';
import { StyleGuide } from './pages/StyleGuide';
import { CertificatePage } from './components/pledge/CertificatePage';

function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <ToastProvider>
          <BrowserRouter>
            <SkipToContent />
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

              {/* Protected Routes - Super Admin */}
              <Route
                path="/dashboard/super-admin"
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
            <ToastContainer />
            <BackToTop />
            <PrivacyNotice />
            <KarishmaFloatingButton />
          </BrowserRouter>
        </ToastProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}

export default App;
