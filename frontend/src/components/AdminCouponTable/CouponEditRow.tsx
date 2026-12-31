import { useState } from 'react';
import styles from './AdminCouponItem.module.css';
import type { Coupon, Game } from '@/types';
import { useRewards } from '@/hooks/useRewards';
import { formatRelativeTime } from '@/utils/formatRelativeTime';
import LinkIcon from '@/components/LinkIcon/LinkIcon';
import GameIconPicker from './GameIconPicker';

interface Props {
  coupon?: Coupon; // 수정할 쿠폰. 새로 등록할 때는 없다
  games: Game[];
  onSave: (data: Record<string, unknown>) => void;
  onCancel: () => void;
}

// 쿠폰을 입력하는 표의 한 줄. 등록(AdminCouponCreateRow)과 수정(AdminCouponItem)이 같이 쓴다
function CouponEditRow({ coupon, games, onSave, onCancel }: Props) {
  const [gameId, setGameId] = useState(coupon?.gameId ?? games[0]?.id ?? 0);
  const [server, setServer] = useState(coupon?.server ?? games[0]?.servers?.[0] ?? '');
  const [code, setCode] = useState(coupon?.code ?? '');
  const [description, setDescription] = useState(coupon?.description ?? '');
  const [expiredAt, setExpiredAt] = useState(coupon?.expiredAt ?? '');
  const [quickUrl, setQuickUrl] = useState(coupon?.quickUrl ?? '');
  const [showUrlInput, setShowUrlInput] = useState(false);
  const { rewards, filledRewards, changeReward, addReward, removeReward } = useRewards(
    coupon ? coupon.rewards ?? [] : undefined,
  );

  const selectedGame = games.find((g) => g.id === gameId);
  const servers = selectedGame?.servers ?? [];

  const handleGameChange = (id: number) => {
    setGameId(id);
    const game = games.find((g) => g.id === id);
    setServer(game?.servers?.[0] ?? '');
  };

  const handleSave = () => {
    if (!gameId) return;
    onSave({
      gameId,
      korName: selectedGame?.korName ?? coupon?.korName ?? '',
      code,
      description,
      server,
      rewards: filledRewards,
      expiredAt: expiredAt || null,
      quickUrl: quickUrl || null,
    });
  };

  return (
    <tr className={styles.editingRow}>
      <td className={styles.centerText}>
        <GameIconPicker games={games} selectedGameId={gameId} onChange={handleGameChange} />
      </td>
      <td>
        {servers.length > 1 ? (
          <select className={styles.editInput} value={server} onChange={(e) => setServer(e.target.value)}>
            {servers.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        ) : (
          <span>{servers[0] ?? server}</span>
        )}
      </td>
      <td>
        <div className={styles.codeEditRow}>
          <input className={styles.editInput} value={code} onChange={(e) => setCode(e.target.value)} placeholder="코드" />
          <button
            type="button"
            className={`${styles.linkIconBtn} ${quickUrl ? styles.linkIconActive : ''}`}
            onClick={() => setShowUrlInput(!showUrlInput)}
            title="링크 URL"
          >
            <LinkIcon />
          </button>
        </div>
        {showUrlInput && (
          <input className={styles.urlInput} value={quickUrl} onChange={(e) => setQuickUrl(e.target.value)} placeholder="링크 URL" />
        )}
        <input className={styles.editInput} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="설명" />
      </td>
      <td>
        {rewards.map((reward, i) => (
          <div key={i} className={styles.rewardEditRow}>
            <input className={styles.editInput} value={reward.item} onChange={(e) => changeReward(i, { item: e.target.value })} placeholder="아이템" />
            <input className={styles.editInputSmall} type="number" value={reward.amount} onChange={(e) => changeReward(i, { amount: Number(e.target.value) })} />
            <button className={styles.cancelBtn} type="button" onClick={() => removeReward(i)}>−</button>
          </div>
        ))}
        <button className={styles.editBtn} type="button" onClick={addReward}>+ 보상</button>
      </td>
      <td>
        <input className={styles.editInput} type="date" value={expiredAt} onChange={(e) => setExpiredAt(e.target.value)} />
      </td>
      <td className={styles.centerText}>{coupon ? formatRelativeTime(coupon.createdAt) : '-'}</td>
      <td className={styles.centerText}>-</td>
      <td className={styles.actionCell}>
        <button className={styles.saveBtn} onClick={handleSave}>저장</button>
        <button className={styles.cancelBtn} onClick={onCancel}>취소</button>
      </td>
    </tr>
  );
}

export default CouponEditRow;
