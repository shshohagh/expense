import React, { createContext, useContext, useState, useEffect } from 'react';
import { User, AuthState } from '../types';
import { setAuthToken, clearAuthToken, getAuthToken } from '../services/authToken';

interface UpdateUserInput extends Partial<User> {
  password?: string;
  currentPassword?: string;
}

interface AuthContextType extends AuthState {
  login: (token: string, user: User) => void;
  logout: () => void;
  updateUser: (user: UpdateUserInput) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AuthState>({
    user: null,
    token: null,
    isAuthenticated: false,
    isLoading: true,
    isPendingApproval: false
  });

  useEffect(() => {
    // Clear any legacy session tokens previously cached in browser storage
    try {
      localStorage.removeItem('app_token');
      localStorage.removeItem('app_user');
      localStorage.removeItem('app_local_session_user');
      localStorage.removeItem('app_local_session_user_token');
      localStorage.removeItem('token');
      localStorage.removeItem('auth_token');
    } catch {
      // Ignore storage errors
    }

    setState({
      user: null,
      token: null,
      isAuthenticated: false,
      isLoading: false,
      isPendingApproval: false
    });
  }, []);

  const login = (token: string, user: User) => {
    if (!token || !user) return;

    const normalizedUser: User = {
      ...user,
      id: String(user.id),
      status: user.status || 'APPROVED'
    };

    if (normalizedUser.status === 'APPROVED') {
      setAuthToken(token);
      setState({
        user: normalizedUser,
        token,
        isAuthenticated: true,
        isLoading: false,
        isPendingApproval: false
      });
    } else {
      clearAuthToken();
      setState({
        user: normalizedUser,
        token: null,
        isAuthenticated: false,
        isLoading: false,
        isPendingApproval: normalizedUser.status === 'PENDING'
      });
    }
  };

  const logout = () => {
    clearAuthToken();
    setState({
      user: null,
      token: null,
      isAuthenticated: false,
      isLoading: false,
      isPendingApproval: false
    });
  };

  const updateUser = async (userData: UpdateUserInput) => {
    if (!state.user) return;

    const activeToken = getAuthToken() || state.token;
    const res = await fetch('/api/user/profile', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        ...(activeToken ? { 'Authorization': `Bearer ${activeToken}` } : {})
      },
      body: JSON.stringify(userData)
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Failed to update profile');
    }

    const { password: _pw, currentPassword: _cpw, ...safeUpdates } = userData;
    const updated: User = {
      ...state.user,
      ...safeUpdates,
      ...(data.user ? { ...data.user, id: String(data.user.id) } : {})
    };

    setState(prev => ({
      ...prev,
      user: updated
    }));
  };

  return (
    <AuthContext.Provider value={{ ...state, login, logout, updateUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
