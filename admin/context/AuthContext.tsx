import React, { createContext, useContext, useState, useEffect } from 'react';
import { UserRole, AdminGrade } from '../types';

interface AuthUser {
  id: string;
  name: string;
  role: UserRole;
  adminGrade?: AdminGrade;
}

interface AuthContextType {
  user: AuthUser | null;
  isAuthenticated: boolean;
  login: (userData: AuthUser, token: string) => void;
  logout: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(null);

  useEffect(() => {
    // 초기 로드 시 스토리지에서 세션 복구
    const savedUser = localStorage.getItem('ilkkun_user');
    const token = localStorage.getItem('ilkkun_access_token');
    if (savedUser && token) {
      setUser(JSON.parse(savedUser));
    }
  }, []);

  const login = (userData: AuthUser, token: string) => {
    localStorage.setItem('ilkkun_access_token', token);
    localStorage.setItem('ilkkun_user', JSON.stringify(userData));
    setUser(userData);
  };

  const logout = () => {
    localStorage.removeItem('ilkkun_access_token');
    localStorage.removeItem('ilkkun_user');
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, isAuthenticated: !!user, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
};
