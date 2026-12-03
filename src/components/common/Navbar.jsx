import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { Button } from './Button';
import { ThemeToggle } from './ThemeToggle';
import { Badge } from './Badge';
import { HeartPulseIcon } from '../ui/heart-pulse';

const ROLE_LABELS = {
  donor: { text: 'Donor', variant: 'success' },
  requester: { text: 'Requester', variant: 'info' },
  super_admin: { text: 'Admin', variant: 'danger' },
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
        <div className="flex justify-between items-center h-16">
          
          {/* Logo & Brand */}
          <Link to="/" className="flex items-center gap-2.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] rounded-lg">
            <div className="w-8 h-8 rounded-lg bg-[var(--color-primary)] flex items-center justify-center">
              <HeartPulseIcon size={18} className="text-white" />
            </div>
            <span className="text-lg font-semibold tracking-tight text-[var(--text-primary)]">
              LifeLink
            </span>
          </Link>

          {/* Right actions: Role, Name, Theme Toggle, Login/Logout */}
          <div className="flex items-center space-x-3 sm:space-x-4">
            <ThemeToggle />

            {user && userProfile ? (
              <>
                <div className="hidden sm:flex items-center space-x-2.5 pl-2 border-l border-[var(--border-subtle)]">
                  {roleMeta && (
                    <Badge variant={roleMeta.variant} size="xs">
                      {roleMeta.text}
                    </Badge>
                  )}
                  <span className="text-sm font-semibold text-[var(--text-primary)]">
                    {userProfile.name}
                  </span>
                </div>

                <Button
                  variant="secondary"
                  size="sm"
                  onClick={handleSignOut}
                  className="text-xs py-1.5 px-3.5"
                >
                  Logout
                </Button>
              </>
            ) : (
              <div className="flex items-center space-x-2">
                <Link to="/login" className="focus:outline-none">
                  <Button variant="ghost" size="sm" className="text-xs min-h-[36px] px-3.5">
                    Login
                  </Button>
                </Link>
                <Link to="/register" className="focus:outline-none">
                  <Button variant="primary" size="sm" className="text-xs min-h-[36px] px-3.5 shadow-none">
                    Register
                  </Button>
                </Link>
              </div>
            )}
          </div>

        </div>
      </div>
    </nav>
  );
};
