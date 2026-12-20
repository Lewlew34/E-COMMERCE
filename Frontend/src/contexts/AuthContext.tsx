import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import type { User, UserRole } from '../types/auth.types';
import { authApi } from '../api';

interface AuthContextType {
  user: User | null;
  role: UserRole | null;
  isAuthenticated: boolean;
  loading: boolean;
  setAuthenticatedUser: (user: User) => void;
  logout: () => Promise<void>;
  refreshSession: () => Promise<void>;
  isAdmin: boolean;
  isSeller: boolean;
  isCustomer: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const clearLegacyStorage = () => {
  try {
    sessionStorage.removeItem('tech_store_session_user');
    localStorage.removeItem('tech_store_user');
    localStorage.removeItem('techmart_auth_user');
    localStorage.removeItem('currentUser');
    localStorage.removeItem('user');
    localStorage.removeItem('auth_user');
  } catch {
    // Storage may be unavailable; session validation still runs against the server.
  }
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const sessionRevision = useRef(0);

  const verifySession = async (showSpinner = false) => {
    const requestRevision = sessionRevision.current;
    if (showSpinner) setLoading(true);
    clearLegacyStorage();

    try {
      const serverUser = await authApi.getMe();
      if (requestRevision === sessionRevision.current) {
        setUser(serverUser ?? null);
      }
    } catch {
      if (requestRevision === sessionRevision.current) {
        setUser(null);
      }
    } finally {
      if (requestRevision === sessionRevision.current) {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    let active = true;
    void verifySession(true);

    const handleUnauthorized = () => {
      if (!active) return;
      sessionRevision.current += 1;
      clearLegacyStorage();
      setUser(null);
      setLoading(false);
    };

    const handlePageShow = (event: PageTransitionEvent) => {
      if (!active) return;
      if (event.persisted) {
        void verifySession(false);
      }
    };

    window.addEventListener('auth:unauthorized', handleUnauthorized);
    window.addEventListener('pageshow', handlePageShow);

    return () => {
      active = false;
      window.removeEventListener('auth:unauthorized', handleUnauthorized);
      window.removeEventListener('pageshow', handlePageShow);
    };
  }, []);

  const setAuthenticatedUser = (authenticatedUser: User) => {
    sessionRevision.current += 1;
    clearLegacyStorage();
    setUser(authenticatedUser);
    setLoading(false);
  };

  const logout = async () => {
    sessionRevision.current += 1;
    clearLegacyStorage();
    setUser(null);
    setLoading(false);
    try {
      await authApi.logout();
    } catch {
      // UI is already signed out; verify server state to avoid stale session.
      await verifySession(false);
    }
  };

  const currentRole = user?.role ? String(user.role).toLowerCase() : null;
  const isAdmin = currentRole === 'admin';
  const isSeller = currentRole === 'staff' || currentRole === 'seller';
  const isCustomer = currentRole === 'customer';

  return (
    <AuthContext.Provider
      value={{
        user,
        role: user ? user.role : null,
        isAuthenticated: !!user,
        loading,
        setAuthenticatedUser,
        logout,
        refreshSession: () => verifySession(false),
        isAdmin,
        isSeller,
        isCustomer,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
