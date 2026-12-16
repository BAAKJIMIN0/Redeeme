import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

// 기본은 운영 사이트. 로컬 서버로 시험할 때만 REDEEME_API=http://localhost:8080/api 로 바꾼다.
export const API = process.env.REDEEME_API ?? 'https://redeeme.cc/api';
export const HISTORY_PATH = join(dirname(fileURLToPath(import.meta.url)), 'history.json');

// 한국 시간 기준 오늘 날짜. 클라우드 실행 환경은 UTC라서 00시(KST)에 돌면 로컬 날짜가 하루 밀린다.
export const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' });

export const normCode = (code) => String(code).trim().toLowerCase();

export const loadHistory = () => {
  if (!existsSync(HISTORY_PATH)) return { couponReports: [], issueReports: [] };
  return JSON.parse(readFileSync(HISTORY_PATH, 'utf8'));
};

export const saveHistory = (h) => writeFileSync(HISTORY_PATH, JSON.stringify(h, null, 2) + '\n');

export const getCoupons = async () => {
  const res = await fetch(`${API}/coupons`);
  if (!res.ok) throw new Error(`쿠폰 목록 조회 실패: ${res.status}`);
  return res.json();
};

// AI 전용 API(/api/ai/**) 호출. 서버가 검토 없이 바로 반영하므로 X-AI-Key가 필요하다.
export const requireAiKey = () => {
  const key = process.env.AI_BOT_KEY;
  if (!key) {
    console.error('AI_BOT_KEY 환경변수가 없습니다. 실제 반영에는 키가 필요합니다 (테스트는 --dry).');
    process.exit(1);
  }
  return key;
};

export const postAi = async (path, body) => {
  const res = await fetch(`${API}/ai${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-AI-Key': requireAiKey() },
    body: JSON.stringify(body),
  });
  if (!res.ok) return { ok: false, status: res.status, text: (await res.text()).slice(0, 200) };
  return { ok: true, status: res.status, data: await res.json() }; // { status: CREATED|EXPIRED|SKIPPED, couponId, message }
};
