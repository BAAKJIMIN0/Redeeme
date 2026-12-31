import { createContext, useEffect, useState, type ReactNode } from 'react';
import { postGoogleLogin, getMe } from '@/api/auth';
import { clearToken, getSavedToken, isAuthError, saveToken } from '@/api/client';

interface AuthUser {
  id: number;
  nickname: string;
  role: string;
  email: string;
}

interface AuthContextType {
  user: AuthUser | null;
  loading: boolean;
  login: (credential: string) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextType | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (getSavedToken()) {
      getMe()
        .then((userInfo) => {
          setUser(userInfo);
        })
        .catch((error) => {
          // 서버가 토큰을 거절했을 때만 지운다. 배포 중 502나 네트워크 오류로 로그아웃되지 않게 한다
          if (isAuthError(error)) clearToken();
        })
        .finally(() => setLoading(false));
    } else {
      queueMicrotask(() => setLoading(false));
    }
  }, []);

  const login = async (credential: string) => {
    const response = await postGoogleLogin(credential);
    saveToken(response.token);
    setUser(response.user);
  };

  const logout = () => {
    clearToken();
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export { AuthContext };
