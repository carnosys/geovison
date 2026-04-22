/**
 * Authentication Context
 * ======================
 * Provides authentication state and methods throughout the application.
 * Manages JWT tokens, user data, and authentication flows.
 */

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { toast } from 'sonner';

/** User data structure */
interface User {
  id: number;
  email: string;
  username: string;
  is_active: boolean;
  created_at: string;
}

/** Authentication context type */
interface AuthContextType {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<boolean>;
  register: (email: string, username: string, password: string) => Promise<boolean>;
  logout: () => void;
  getToken: () => string | null;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

/** API base URL */
const API_BASE_URL = (import.meta as any).env?.VITE_API_URL || 'http://localhost:8000';

/**
 * Authentication Provider component.
 * Wraps the application to provide auth state and methods.
 */
export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Restore session from localStorage immediately — no network wait before render
  useEffect(() => {
    const token = localStorage.getItem('access_token');
    const storedUser = localStorage.getItem('user');

    if (token && storedUser) {
      try {
        const parsed: User = JSON.parse(storedUser);
        setUser(parsed);  // optimistic — show page immediately
      } catch {
        localStorage.removeItem('access_token');
        localStorage.removeItem('user');
      }
    }

    // Loading done — page renders now regardless of token state
    setIsLoading(false);

    // Background validation: silently log out if token is expired/invalid
    if (token) {
      validateToken(token).then((valid) => {
        if (!valid) setUser(null);
      }).catch(() => {
        // Network error — keep the optimistic session
      });
    }
  }, []);

  /** Validate token with backend — returns true if valid */
  const validateToken = async (token: string): Promise<boolean> => {
    try {
      const response = await fetch(`${API_BASE_URL}/auth/me`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (!response.ok) {
        localStorage.removeItem('access_token');
        localStorage.removeItem('user');
        return false;
      }
      return true;
    } catch {
      // Backend unreachable — treat stored session as valid to avoid locking out offline users
      return true;
    }
  };

  /** Login user */
  const login = useCallback(async (email: string, password: string): Promise<boolean> => {
    try {
      const response = await fetch(`${API_BASE_URL}/auth/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ email, password })
      });

      if (!response.ok) {
        const error = await response.json();
        toast.error(error.detail || 'Login failed');
        return false;
      }

      const data = await response.json();
      
      // Store token and user data
      localStorage.setItem('access_token', data.access_token);
      localStorage.setItem('user', JSON.stringify(data.user));
      
      setUser(data.user);
      toast.success(`Welcome back, ${data.user.username}!`);
      return true;
    } catch (error) {
      toast.error('Network error. Please try again.');
      console.error('Login error:', error);
      return false;
    }
  }, []);

  /** Register user */
  const register = useCallback(async (email: string, username: string, password: string): Promise<boolean> => {
    try {
      const response = await fetch(`${API_BASE_URL}/auth/register`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ email, username, password })
      });

      if (!response.ok) {
        const error = await response.json();
        toast.error(error.detail || 'Registration failed');
        return false;
      }

      const data = await response.json();
      
      // Store token and user data
      localStorage.setItem('access_token', data.access_token);
      localStorage.setItem('user', JSON.stringify(data.user));
      
      setUser(data.user);
      toast.success(`Welcome, ${data.user.username}! Account created successfully.`);
      return true;
    } catch (error) {
      toast.error('Network error. Please try again.');
      console.error('Registration error:', error);
      return false;
    }
  }, []);

  /** Logout user */
  const logout = useCallback(() => {
    localStorage.removeItem('access_token');
    localStorage.removeItem('user');
    setUser(null);
    toast.success('Logged out successfully');
  }, []);

  /** Get current token */
  const getToken = useCallback(() => {
    return localStorage.getItem('access_token');
  }, []);

  const value: AuthContextType = {
    user,
    isAuthenticated: !!user,
    isLoading,
    login,
    register,
    logout,
    getToken
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

/**
 * Hook to use authentication context.
 * @throws Error if used outside AuthProvider
 */
export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
