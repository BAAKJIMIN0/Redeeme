import styles from './ExpiryBadge.module.css'
import { daysUntilExpiry } from '@/utils/couponExpiry';

interface ExpiryBadgeProps {
  expiredAt?: string;
}

type BadgeTone = 'blue' | 'green' | 'amber' | 'red';

function getBadgeInfo(expiredAt?: string): { label: string; tone: BadgeTone } {
  const diffDays = daysUntilExpiry(expiredAt);

  if (diffDays === null) return { label: '무기한', tone: 'blue' };
  if (diffDays < 0) return { label: '만료', tone: 'red' };
  if (diffDays === 0) return { label: 'D-DAY', tone: 'red' };
  if (diffDays < 7) return { label: `D-${diffDays}`, tone: 'amber' };
  return { label: `D-${diffDays}`, tone: 'green' };
}

function ExpiryBadge({ expiredAt }: ExpiryBadgeProps) {
  const { label, tone } = getBadgeInfo(expiredAt);
  return <span className={`${styles.badge} ${styles[tone]}`}>{label}</span>;
}

export default ExpiryBadge
