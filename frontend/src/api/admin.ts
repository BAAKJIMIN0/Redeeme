import axios from 'axios';
import { API_BASE_URL } from '@/api/config';

const BASE_URL = `${API_BASE_URL}/api/admin`;

export const updateCoupon = async (token: string, id: number, data: Record<string, unknown>) => {
  const response = await axios.put(`${BASE_URL}/coupons/${id}`, data, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return response.data;
};

export const deleteCoupon = async (token: string, id: number) => {
  const response = await axios.delete(`${BASE_URL}/coupons/${id}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return response.data;
};

export const createCoupon = async (token: string, data: Record<string, unknown>) => {
  const response = await axios.post(`${BASE_URL}/coupon-create`, data, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return response.data;
};

export const getReports = async (token: string) => {
  const response = await axios.get(`${BASE_URL}/coupon-reports`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return response.data;
};

export const acceptReport = async (token: string, id: number) => {
  const response = await axios.post(`${BASE_URL}/coupon-reports/${id}/accept`, null, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return response.data;
};

export const deleteReport = async (token: string, id: number) => {
  const response = await axios.delete(`${BASE_URL}/coupon-reports/${id}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return response.data;
};

export const getCouponIssueReports = async (token: string, couponId?: number) => {
  const response = await axios.get(`${BASE_URL}/coupon-issue-reports`, {
    headers: { Authorization: `Bearer ${token}` },
    params: couponId ? { couponId } : undefined,
  });
  return response.data;
};

export const getCouponIssueReportCounts = async (token: string) => {
  const response = await axios.get(`${BASE_URL}/coupon-issue-reports/counts`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return response.data;
};

export const approveCouponExpiry = async (token: string, couponId: number, expiredAt: string) => {
  const response = await axios.post(`${BASE_URL}/coupon-issue-reports/coupons/${couponId}/approve`, { expiredAt }, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return response.data;
};

export const rejectCouponExpiry = async (token: string, couponId: number) => {
  const response = await axios.post(`${BASE_URL}/coupon-issue-reports/coupons/${couponId}/reject`, null, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return response.data;
};

export const deleteCouponIssueReport = async (token: string, id: number) => {
  const response = await axios.delete(`${BASE_URL}/coupon-issue-reports/${id}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return response.data;
};

export const getInquiries = async (token: string) => {
  const response = await axios.get(`${BASE_URL}/inquiries`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return response.data;
};

export const deleteInquiry = async (token: string, id: number) => {
  const response = await axios.delete(`${BASE_URL}/inquiries/${id}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return response.data;
};

export const createEvent = async (token: string, data: Record<string, unknown>) => {
  const response = await axios.post(`${BASE_URL}/events`, data, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return response.data;
};

export const updateEvent = async (token: string, id: number, data: Record<string, unknown>) => {
  const response = await axios.put(`${BASE_URL}/events/${id}`, data, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return response.data;
};

export const deleteEvent = async (token: string, id: number) => {
  const response = await axios.delete(`${BASE_URL}/events/${id}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return response.data;
};

export const getEventReports = async (token: string) => {
  const response = await axios.get(`${BASE_URL}/event-reports`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return response.data;
};

export const acceptEventReport = async (token: string, id: number) => {
  const response = await axios.post(`${BASE_URL}/event-reports/${id}/accept`, null, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return response.data;
};

export const deleteEventReport = async (token: string, id: number) => {
  const response = await axios.delete(`${BASE_URL}/event-reports/${id}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return response.data;
};
