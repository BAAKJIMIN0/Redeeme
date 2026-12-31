import { kstDate } from '@/utils/kstDate';

const DAY_MS = 24 * 60 * 60 * 1000;

// 만료까지 남은 날 수(한국 날짜 기준). 당일이면 0, 지났으면 음수, 마감일이 없으면 null
export const daysUntilExpiry = (expiredAt?: string | null): number | null => {
  if (!expiredAt) return null;
  return Math.round((Date.parse(expiredAt.slice(0, 10)) - Date.parse(kstDate())) / DAY_MS);
};

// 만료 여부는 항상 이 함수로 판단한다. 마감일 당일은 자정까지 사용 가능하다
export const isExpired = (expiredAt?: string | null): boolean => {
  const days = daysUntilExpiry(expiredAt);
  return days !== null && days < 0;
};
