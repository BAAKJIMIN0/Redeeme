import { client } from '@/api/client';

interface UserInfo {
  id: number;
  nickname: string;
  role: string;
  email: string;
}

interface LoginResponse {
  token: string;
  user: UserInfo;
}

export const postGoogleLogin = async (idToken: string): Promise<LoginResponse> => {
  const response = await client.post<LoginResponse>('/auth/google', { idToken });
  return response.data;
};

export const getMe = async (): Promise<UserInfo> => {
  const response = await client.get<UserInfo>('/auth/me');
  return response.data;
};
