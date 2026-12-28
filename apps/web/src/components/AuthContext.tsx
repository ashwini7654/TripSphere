'use client';

import { createContext, useContext, useEffect, useState } from 'react';
import { apiFetch, ROLE_META, SessionUser, UserRoleType } from '@/lib/api';

interface AuthContextValue {
  user: SessionUser | null;
  token: string | null;
  isModalOpen: boolean;
  modalTab: 'login' | 'register';
  openAuthModal: (tab?: 'login' | 'register') => void;
  closeAuthModal: () => void;
  login: (email: string, password: string) => Promise<void>;
  register: (input: {
    fullName: string;
    email: string;
    password: string;
    phone?: string;
    role: 'TRAVELER' | 'PROPERTY_MANAGER';
  }) => Promise<void>;
  quickDemoLogin: (role: UserRoleType) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);
const SESSION_KEY = 'tripsphere_active_session';

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalTab, setModalTab] = useState<'login' | 'register'>('login');

  useEffect(() => {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { user: SessionUser; token: string };
        if (parsed?.user && parsed?.token) {
          setUser(parsed.user);
          setToken(parsed.token);
        }
      }
    } catch {
      // ignore invalid storage
    }
  }, []);

  function saveSession(nextUser: SessionUser, nextToken: string) {
    setUser(nextUser);
    setToken(nextToken);
    localStorage.setItem(SESSION_KEY, JSON.stringify({ user: nextUser, token: nextToken }));
    localStorage.setItem(`tripsphere_token_${nextUser.role.toLowerCase()}`, nextToken);
  }

  async function login(email: string, password: string) {
    const res = await apiFetch<{ accessToken: string; user: SessionUser }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    saveSession(res.data.user, res.data.accessToken);
    setIsModalOpen(false);
  }

  async function register(input: {
    fullName: string;
    email: string;
    password: string;
    phone?: string;
    role: 'TRAVELER' | 'PROPERTY_MANAGER';
  }) {
    const res = await apiFetch<{ accessToken: string; user: SessionUser }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    saveSession(res.data.user, res.data.accessToken);
    setIsModalOpen(false);
  }

  async function quickDemoLogin(role: UserRoleType) {
    await login(ROLE_META[role].email, 'TripSphere!2026');
  }

  function logout() {
    setUser(null);
    setToken(null);
    localStorage.removeItem(SESSION_KEY);
  }

  function openAuthModal(tab: 'login' | 'register' = 'login') {
    setModalTab(tab);
    setIsModalOpen(true);
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isModalOpen,
        modalTab,
        openAuthModal,
        closeAuthModal: () => setIsModalOpen(false),
        login,
        register,
        quickDemoLogin,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
