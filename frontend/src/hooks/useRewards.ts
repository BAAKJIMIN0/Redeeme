import { useState } from 'react';
import type { RewardItem } from '@/types';

const EMPTY_REWARD: RewardItem = { item: '', amount: 0 };

// 보상 입력칸 목록을 관리한다. 쿠폰 등록·수정 줄과 쿠폰 제보 폼이 같이 쓴다
export const useRewards = (initial: RewardItem[] = [EMPTY_REWARD]) => {
  const [rewards, setRewards] = useState<RewardItem[]>(initial);

  const changeReward = (index: number, changes: Partial<RewardItem>) => {
    setRewards(rewards.map((reward, i) => (i === index ? { ...reward, ...changes } : reward)));
  };

  const addReward = () => setRewards([...rewards, EMPTY_REWARD]);

  const removeReward = (index: number) => setRewards(rewards.filter((_, i) => i !== index));

  const resetRewards = () => setRewards([EMPTY_REWARD]);

  // 아이템 이름을 비워둔 칸은 저장하지 않는다
  const filledRewards = rewards.filter((reward) => reward.item.trim() !== '');

  return { rewards, filledRewards, changeReward, addReward, removeReward, resetRewards };
};
