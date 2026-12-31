import { client } from '@/api/client';
import type { GameEvent } from '@/types';

export const getEvents = async (from: string, to: string): Promise<GameEvent[]> => {
  const response = await client.get<GameEvent[]>('/events', {
    params: { from, to },
  });

  return response.data;
};

export const reportEvent = async (data: Record<string, unknown>) => {
  const response = await client.post('/event-reports', data);
  return response.data;
};
