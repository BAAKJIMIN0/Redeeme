import { client } from '@/api/client';

export const createCouponReport = async (data: Record<string, unknown>) => {
  const response = await client.post('/coupon-reports', data);
  return response.data;
};
