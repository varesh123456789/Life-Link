import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

const DASHBOARD_ROUTES = {
  donor: '/dashboard/donor',
  requester: '/dashboard/requester',
  super_admin: '/dashboard/super-admin',
  organizer: '/dashboard/organizer',
};

export const useHomeNav = () => {
  const { user, userProfile, signOut } = useAuth();
  const navigate = useNavigate();

  const getDashboardPath = () => {
    if (!userProfile?.role) return '/login';
    return DASHBOARD_ROUTES[userProfile.role] || '/login';
  };

  const handleDashboard = () => {
    navigate(getDashboardPath());
  };

  const handleSignOut = async () => {
    try {
      await signOut();
      navigate('/');
    } catch (err) {
      console.error('Sign out error:', err);
    }
  };

  /**
   * §3.2 Find Blood CTA Logic:
   * - If no user -> /register
   * - If logged in -> user's own dashboard route
   */
  const handleFindBlood = () => {
    if (!user) {
      navigate('/register');
      return;
    }
    navigate(getDashboardPath());
  };

  /**
   * §3.2 Become a Donor CTA Logic:
   * - If no user -> /register
   * - If logged in -> user's own dashboard route
   */
  const handleBecomeDonor = () => {
    if (!user) {
      navigate('/register');
      return;
    }
    navigate(getDashboardPath());
  };

  /**
   * General Join / Register CTA:
   * - If logged in -> user's dashboard
   * - If logged out -> /register
   */
  const handleJoin = () => {
    if (!user) {
      navigate('/register');
    } else {
      navigate(getDashboardPath());
    }
  };

  const handleDirectoryClick = () => navigate('/directory');
  const handlePledgeClick = () => navigate('/pledge');

  const handleBloodCamps = () => {
    if (user && (userProfile?.role === 'organizer' || userProfile?.role === 'super_admin')) {
      navigate('/dashboard/organizer');
    } else {
      navigate('/blood-camps');
    }
  };

  const handleCreateCamp = () => {
    if (!user) {
      navigate('/login');
    } else if (userProfile?.role === 'organizer' || userProfile?.role === 'super_admin') {
      navigate('/dashboard/organizer');
    } else {
      navigate('/blood-camps');
    }
  };

  /**
   * Pledge CTA Logic:
   * - If no user -> /register
   * - If logged in -> /pledge
   */
  const handleTakePledge = () => {
    if (!user) {
      navigate('/register');
      return;
    }
    navigate('/pledge');
  };

  return {
    user,
    userProfile,
    role: userProfile?.role,
    isLoggedIn: !!user,
    dashboardPath: getDashboardPath(),
    handleDashboard,
    handleSignOut,
    handleFindBlood,
    handleBecomeDonor,
    handleJoin,
    handleTakePledge,
    handleDirectoryClick,
    handlePledgeClick,
    handleBloodCamps,
    handleCreateCamp,
  };
};
