import type { Game } from '@/types';
import { createCoupon } from '@/api/admin';
import CouponEditRow from './CouponEditRow';

interface Props {
  games: Game[];
  onCreated: () => void;
  onCancel: () => void;
}

function AdminCouponCreateRow({ games, onCreated, onCancel }: Props) {
  const handleSave = async (data: Record<string, unknown>) => {
    try {
      await createCoupon(data);
      onCreated();
    } catch (err) {
      console.error('쿠폰 생성 실패:', err);
      alert('쿠폰 생성에 실패했습니다.');
    }
  };

  return <CouponEditRow games={games} onSave={handleSave} onCancel={onCancel} />;
}

export default AdminCouponCreateRow;
