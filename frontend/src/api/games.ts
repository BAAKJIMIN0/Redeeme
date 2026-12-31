import { client } from '@/api/client';
import type { Game } from '@/types';

export const getGames = async (): Promise<Game[]> => {
  const response = await client.get<Game[]>('/games');
  return response.data;
};
