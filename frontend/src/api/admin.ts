import { client } from '@/api/client';

export const updateCoupon = async (id: number, data: Record<string, unknown>) => {
  const response = await client.put(`/admin/coupons/${id}`, data);
  return response.data;
};

export const deleteCoupon = async (id: number) => {
  const response = await client.delete(`/admin/coupons/${id}`);
  return response.data;
};

export const createCoupon = async (data: Record<string, unknown>) => {
  const response = await client.post('/admin/coupon-create', data);
  return response.data;
};

export const getReports = async () => {
  const response = await client.get('/admin/coupon-reports');
  return response.data;
};

export const acceptReport = async (id: number) => {
  const response = await client.post(`/admin/coupon-reports/${id}/accept`);
  return response.data;
};

export const deleteReport = async (id: number) => {
  const response = await client.delete(`/admin/coupon-reports/${id}`);
  return response.data;
};

export const getCouponIssueReports = async (couponId?: number) => {
  const response = await client.get('/admin/coupon-issue-reports', {
    params: couponId ? { couponId } : undefined,
  });
  return response.data;
};

export const getCouponIssueReportCounts = async () => {
  const response = await client.get('/admin/coupon-issue-reports/counts');
  return response.data;
};

export const approveCouponExpiry = async (couponId: number, expiredAt: string) => {
  const response = await client.post(`/admin/coupon-issue-reports/coupons/${couponId}/approve`, { expiredAt });
  return response.data;
};

export const rejectCouponExpiry = async (couponId: number) => {
  const response = await client.post(`/admin/coupon-issue-reports/coupons/${couponId}/reject`);
  return response.data;
};

export const deleteCouponIssueReport = async (id: number) => {
  const response = await client.delete(`/admin/coupon-issue-reports/${id}`);
  return response.data;
};

export const getInquiries = async () => {
  const response = await client.get('/admin/inquiries');
  return response.data;
};

export const deleteInquiry = async (id: number) => {
  const response = await client.delete(`/admin/inquiries/${id}`);
  return response.data;
};

export const createEvent = async (data: Record<string, unknown>) => {
  const response = await client.post('/admin/events', data);
  return response.data;
};

export const updateEvent = async (id: number, data: Record<string, unknown>) => {
  const response = await client.put(`/admin/events/${id}`, data);
  return response.data;
};

export const deleteEvent = async (id: number) => {
  const response = await client.delete(`/admin/events/${id}`);
  return response.data;
};

export const getEventReports = async () => {
  const response = await client.get('/admin/event-reports');
  return response.data;
};

export const acceptEventReport = async (id: number) => {
  const response = await client.post(`/admin/event-reports/${id}/accept`);
  return response.data;
};

export const deleteEventReport = async (id: number) => {
  const response = await client.delete(`/admin/event-reports/${id}`);
  return response.data;
};
