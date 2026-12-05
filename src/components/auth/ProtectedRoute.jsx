import { Navigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { Spinner } from '../common/Spinner';

// Explicit mapping from database role values to dashboard routes
const DASHBOARD_ROUTES = {
  donor:       '/dashboard/donor',
  requester:   '/dashboard/requester',
  super_admin: '/dashboard/admin',
  organizer:   '/dashboard/organizer',
};

export const ProtectedRoute = ({ children, role }) => {
  const { user, userProfile, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex items-center justify-center">
        <div className="text-center space-y-3">
          <Spinner size="md" />
          <p className="text-xs uppercase tracking-widest text-[var(--text-muted)] font-mono">Authenticating session…</p>
        </div>
      </div>
    );
  }

  if (!user || !userProfile) {
    return <Navigate to="/login" replace />;
  }

  if (role) {
    const allowedRoles = Array.isArray(role) ? role : [role];
    if (!allowedRoles.includes(userProfile.role)) {
      // User has wrong role for this route — redirect to their correct dashboard
      const correctRoute = DASHBOARD_ROUTES[userProfile.role];

      if (!correctRoute) {
        // Invalid role in database — send to login with console error
        console.error('Invalid role in user profile:', userProfile.role);
        return <Navigate to="/login" replace />;
      }

      return <Navigate to={correctRoute} replace />;
    }
  }

  return children;
};

// Convenience wrapper for routes that just need any authenticated user
export const AuthRoute = ({ children }) => (
  <ProtectedRoute>{children}</ProtectedRoute>
);
