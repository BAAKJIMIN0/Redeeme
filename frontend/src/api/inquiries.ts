import { client } from '@/api/client';

export const createInquiry = async (data: { title: string; content: string }) => {
  const response = await client.post('/inquiries', data);
  return response.data;
};
