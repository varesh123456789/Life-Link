import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { Button } from './Button';
import { ThemeToggle } from './ThemeToggle';
import { Badge } from './Badge';
import { HeartPulseIcon } from '../ui/heart-pulse';

const ROLE_LABELS = {
  donor: { text: 'Donor', variant: 'success' },
  requester: { text: 'Requester', variant: 'info' },
  admin: { text: 'Admin', variant: 'danger' },
  organizer: { text: 'Organizer', variant: 'warning' },
};

export const Navbar = () => {
  const { user, userProfile, signOut } = useAuth();
  const navigate = useNavigate();

  const handleSignOut = async () => {
    const result = await signOut();
    if (result.success) {
      navigate('/login');
    }
  };

  const roleMeta = userProfile?.role ? ROLE_LABELS[userProfile.role] : null;

  return (
    <nav className="sticky top-0 z-40 bg-[var(--bg-navbar)] backdrop-blur-md border-b border-[var(--border-subtle)] transition-colors duration-200">
      <div className="max-w-content-fluid mx-auto">
        <div className="flex justify-between items-center gap-2 h-16">
          
          {/* Logo & Brand */}
          <Link to="/" className="inline-flex items-center gap-2 min-h-[44px] pr-1 shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] rounded-lg">
            <div className="w-8 h-8 rounded-lg bg-[var(--color-primary)] flex items-center justify-center shrink-0">
              <HeartPulseIcon size={18} className="text-white" />
            </div>
            <span className="text-base sm:text-lg font-semibold tracking-tight text-[var(--text-primary)]">
              LifeLink
            </span>
          </Link>

          {/* Right actions: Role, Name, Theme Toggle, Login/Logout */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <ThemeToggle />

            {user && userProfile ? (
              <>
                <div className="hidden sm:flex items-center space-x-2.5 pl-2 border-l border-[var(--border-subtle)]">
                  {roleMeta && (
                    <Badge variant={roleMeta.variant} size="xs">
                      {roleMeta.text}
                    </Badge>
                  )}
                  <span className="text-sm font-medium text-[var(--text-primary)]">
                    {userProfile.name}
                  </span>
                </div>

                <Button
                  variant="secondary"
                  size="sm"
                  onClick={handleSignOut}
                  className="text-xs min-h-[40px] px-3 sm:px-3.5"
                >
                  Logout
                </Button>
              </>
            ) : (
              <div className="flex items-center gap-1.5 sm:gap-2">
                <Link
                  to="/login"
                  className="inline-flex items-center justify-center text-xs font-medium min-h-[40px] px-2.5 sm:px-3.5 rounded-lg text-[var(--text-primary)] hover:bg-[var(--bg-surface-secondary)] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]"
                >
                  Login
                </Link>
                <Link
                  to="/register"
                  className="inline-flex items-center justify-center text-xs font-medium min-h-[40px] px-3 sm:px-3.5 rounded-lg bg-[var(--color-primary)] text-[var(--text-inverse)] hover:bg-[var(--color-primary-hover)] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]"
                >
                  Register
                </Link>
              </div>
            )}
          </div>

        </div>
      </div>
    </nav>
  );
};
