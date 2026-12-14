import { createContext, useContext, useEffect, useState, useRef } from 'react';
import { supabase } from '../lib/supabaseClient';

const AuthContext = createContext(null);

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [userProfile, setUserProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const inFlightProfileRef = useRef({ userId: null, promise: null });

  useEffect(() => {
    // Check active sessions and sets the user
    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user ?? null);
      if (session?.user) {
        fetchUserProfile(session.user.id);
      } else {
        setLoading(false);
      }
    });

    // Listen for changes on auth state (sign in, sign out, etc.)
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'INITIAL_SESSION') return;
      setUser(session?.user ?? null);
      if (session?.user) {
        fetchUserProfile(session.user.id);
      } else {
        setUserProfile(null);
        setLoading(false);
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  const fetchUserProfile = async (userId) => {
    if (inFlightProfileRef.current.userId === userId && inFlightProfileRef.current.promise) {
      return inFlightProfileRef.current.promise;
    }

    const promise = (async () => {
      try {
        const { data, error } = await supabase
          .from('users')
          .select('*')
          .eq('id', userId)
          .single();

        if (error) {
          console.error('fetchUserProfile query error:', error);
          setUserProfile(null);
          return;
        }

        if (!data) {
          console.warn('fetchUserProfile: no profile row found for user', userId);
          setUserProfile(null);
          return;
        }

        setUserProfile(data);
      } catch (err) {
        console.error('fetchUserProfile unexpected error:', err);
        setUserProfile(null);
      } finally {
        if (inFlightProfileRef.current.userId === userId) {
          inFlightProfileRef.current = { userId: null, promise: null };
        }
        setLoading(false);
      }
    })();

    inFlightProfileRef.current = { userId, promise };
    return promise;
  };

  const signUp = async ({ email, password, userData, role }) => {
    try {
      // All profile fields are passed as metadata so the database trigger
      // can create the users / donor_profiles rows automatically.
      const { data: authData, error: authError } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            // common fields (all roles)
            name: userData.name,
            role: role,
            phone: userData.phone,
            city: userData.city,
            // donor-specific fields (ignored by trigger for other roles)
            blood_group: userData.blood_group ?? null,
            date_of_birth: userData.date_of_birth ?? null,
            last_donation_date: userData.last_donation_date ?? null,
          }
        }
      });

      if (authError) throw authError;

      return { success: true, userId: authData.user.id };
    } catch (error) {
      console.error('Signup error:', error);
      return { success: false, error: error.message };
    }
  };

  const signIn = async (email, password) => {
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password
      });

      if (error) throw error;

      // Check if email is verified
      if (!data.user.email_confirmed_at) {
        await supabase.auth.signOut();
        throw new Error('Please verify your email before logging in');
      }

      // Confirm session propagated before returning (prevents first-click race)
      const { data: sessionData } = await supabase.auth.getSession();
      if (!sessionData.session) throw new Error('Session not established');
      await fetchUserProfile(data.user.id);
      return { success: true, user: data.user };
    } catch (error) {
      console.error('Login error:', error);
      return { success: false, error: error.message };
    }
  };

  const signOut = async () => {
    try {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
      setUser(null);
      setUserProfile(null);
      return { success: true };
    } catch (error) {
      console.error('Signout error:', error);
      return { success: false, error: error.message };
    }
  };

  const requestPasswordReset = async (email) => {
    try {
      const redirectTo = typeof window !== 'undefined'
        ? `${window.location.origin}/reset-password`
        : undefined;
      const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });
      if (error) throw error;
      return { success: true };
    } catch (error) {
      console.error('Password reset request error:', error);
      return { success: false, error: error.message };
    }
  };

  const updatePassword = async (newPassword) => {
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;
      return { success: true };
    } catch (error) {
      console.error('Password update error:', error);
      return { success: false, error: error.message };
    }
  };

  const value = {
    user,
    userProfile,
    loading,
    signUp,
    signIn,
    signOut,
    requestPasswordReset,
    updatePassword,
    refreshProfile: () => user && fetchUserProfile(user.id)
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};
