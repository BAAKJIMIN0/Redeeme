import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import styles from './AdminCouponItem.module.css';
import type { Coupon, Game } from '@/types';
import { updateCoupon, deleteCoupon } from '@/api/admin';
import { formatRelativeTime } from '@/utils/formatRelativeTime';
import LinkIcon from '@/components/LinkIcon/LinkIcon';
import ExpiryBadge from '@/components/ExpiryBadge/ExpiryBadge';
import RewardList from '@/components/RewardList/RewardList';
import { useToast } from '@/hooks/useToast';
import CouponEditRow from './CouponEditRow';

interface Props {
  coupon: Coupon;
  games: Game[];
  reportCount: number;
  onChanged: () => void;
}

function AdminCouponItem({ coupon, games, reportCount, onChanged }: Props) {
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [editing, setEditing] = useState(false);

  const iconUrl = '/gameIcons/gameIcon_' + coupon.slug + '.png';

  const handleCopy = () => {
    navigator.clipboard.writeText(coupon.code);
    showToast('코드가 클립보드에 복사되었습니다');
  };

  const handleSave = async (data: Record<string, unknown>) => {
    try {
      await updateCoupon(coupon.id, data);
      setEditing(false);
      onChanged();
    } catch (err) {
      console.error('쿠폰 수정 실패:', err);
      alert('쿠폰 수정에 실패했습니다.');
    }
  };

  const handleDelete = async () => {
    if (!confirm('정말 이 쿠폰을 삭제하시겠습니까?')) return;
    try {
      await deleteCoupon(coupon.id);
      onChanged();
    } catch (err) {
      console.error('쿠폰 삭제 실패:', err);
      alert('쿠폰 삭제에 실패했습니다.');
    }
  };

  if (editing) {
    return <CouponEditRow coupon={coupon} games={games} onSave={handleSave} onCancel={() => setEditing(false)} />;
  }

  return (
    <tr>
      <td className={styles.centerText}>
        <img className={styles.gameImg} src={iconUrl} alt={coupon.korName} />
      </td>
      <td className={styles.centerText}>{coupon.server}</td>
      <td>
        <div className={styles.codeRow}>
          <span className={styles.codeBox} onClick={handleCopy}>{coupon.code}</span>
          {coupon.quickUrl && (
            <a href={coupon.quickUrl} target="_blank" rel="noopener noreferrer" className={styles.linkIcon} title="쿠폰 교환 페이지">
              <LinkIcon />
            </a>
          )}
        </div>
        <div className={styles.codeDescription}>{coupon.description}</div>
      </td>
      <td>
        <RewardList rewards={coupon.rewards || []} />
      </td>
      <td className={styles.centerText}>
        <ExpiryBadge expiredAt={coupon.expiredAt} />
      </td>
      <td className={styles.centerText}>{formatRelativeTime(coupon.createdAt)}</td>
      <td className={styles.centerText}>
        {reportCount > 0 ? (
          <button
            type="button"
            className={styles.reportCountBtn}
            onClick={() => navigate(`/admin/coupon-issue-reports?couponId=${coupon.id}`)}
            title="쿠폰 신고 보기"
          >
            {reportCount}
          </button>
        ) : (
          <span className={styles.reportCountZero}>-</span>
        )}
      </td>
      <td className={styles.actionCell}>
        <button className={styles.editBtn} onClick={() => setEditing(true)}>수정</button>
        <button className={styles.deleteBtn} onClick={handleDelete}>삭제</button>
      </td>
    </tr>
  );
}

export default AdminCouponItem;
