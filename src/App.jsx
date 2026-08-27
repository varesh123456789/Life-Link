import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { ProtectedRoute } from './components/auth/ProtectedRoute';

// Pages
import { HomePage } from './pages/HomePage';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { DonorDashboardPage } from './pages/dashboard/DonorDashboardPage';
import { RequesterDashboardPage } from './pages/dashboard/RequesterDashboardPage';
import { HospitalAdminDashboardPage } from './pages/dashboard/HospitalAdminDashboardPage';
import { SuperAdminDashboardPage } from './pages/dashboard/SuperAdminDashboardPage';

function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
          {/* Public Routes */}
          <Route path="/" element={<HomePage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />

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

          {/* Protected Routes - Hospital Admin */}
          <Route
            path="/dashboard/hospital-admin"
            element={
              <ProtectedRoute role="hospital_admin">
                <HospitalAdminDashboardPage />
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

          {/* Catch-all - Redirect to Home */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  </ThemeProvider>
  );
}

export default App;
