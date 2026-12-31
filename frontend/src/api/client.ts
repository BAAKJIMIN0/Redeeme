import axios from 'axios';
import { API_BASE_URL } from '@/api/config';

const TOKEN_KEY = 'token';

export const getSavedToken = () => localStorage.getItem(TOKEN_KEY);
export const saveToken = (token: string) => localStorage.setItem(TOKEN_KEY, token);
export const clearToken = () => localStorage.removeItem(TOKEN_KEY);

// 백엔드 호출은 모두 이 client로 한다. 로그인 상태면 토큰을 자동으로 붙인다
export const client = axios.create({ baseURL: `${API_BASE_URL}/api` });

export const isAuthError = (error: unknown) =>
  axios.isAxiosError(error) && [401, 403].includes(error.response?.status ?? 0);

client.interceptors.request.use((config) => {
  const token = getSavedToken();
  if (token) config.headers.set('Authorization', `Bearer ${token}`);
  return config;
});
