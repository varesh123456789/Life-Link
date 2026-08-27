import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { Button } from './Button';
import { ThemeToggle } from './ThemeToggle';
import { Badge } from './Badge';

const ROLE_LABELS = {
  donor: { text: 'Donor', variant: 'success' },
  requester: { text: 'Requester', variant: 'info' },
  hospital_admin: { text: 'Hospital Admin', variant: 'warning' },
  super_admin: { text: 'Super Admin', variant: 'danger' },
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
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between items-center h-16">
          
          {/* Logo & Brand */}
          <Link to="/" className="flex items-center space-x-3 group focus:outline-none">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#C8102E] to-[#E21A3A] p-0.5 shadow-md shadow-[#C8102E]/25 flex items-center justify-center group-hover:scale-105 transition-transform">
              <svg viewBox="0 0 24 24" fill="none" className="w-4 h-4 text-white" stroke="currentColor" strokeWidth="2.2">
                <path d="M12 2C6.5 7.5 4 11.5 4 15a8 8 0 0 0 16 0c0-3.5-2.5-7.5-8-13z" fill="currentColor" fillOpacity="0.25" />
                <path d="M12 2C6.5 7.5 4 11.5 4 15a8 8 0 0 0 16 0c0-3.5-2.5-7.5-8-13z" />
                <path d="M12 9v6m-3-3h6" stroke="white" strokeWidth="2" strokeLinecap="round" />
              </svg>
            </div>
            <span className="text-xl font-extrabold tracking-tight text-[var(--text-primary)]">
              Life<span className="text-[#C8102E] dark:text-[#E21A3A]">Link</span>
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
                <Link to="/login">
                  <Button variant="ghost" size="sm" className="text-xs">
                    Login
                  </Button>
                </Link>
                <Link to="/register">
                  <Button variant="primary" size="sm" className="text-xs shadow-none">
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
