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

// 개별 재검증 기록 검사. queries 중 그 코드만 들어 있는(다른 코드가 섞이지 않은) 검색어 수를 센다.
// community(커뮤니티 코드 검색 사용 여부)는 보고용이며 필수는 아니다.
export const COMMUNITY_PREFIX = '(커뮤니티';
export const checkRecheck = (code, queries, allCodes) => {
  const c = normCode(code);
  const qs = Array.isArray(queries) ? queries.map((q) => String(q)) : [];
  const solo = qs.filter((q) => {
    const s = q.toLowerCase();
    return s.includes(c) && !allCodes.some((other) => other !== c && !c.includes(other) && s.includes(other));
  });
  return { solo: solo.length, community: solo.some((q) => q.startsWith(COMMUNITY_PREFIX)) };
};
export const recheckOk = (r) => r.solo >= 2;

// 고정 출처(sources.mjs) 결과 파일이 오늘(KST) 만든 것인지 확인한다. 아니면 멈춘다.
export const requireSources = (path) => {
  let s;
  try { s = JSON.parse(readFileSync(path, 'utf8')); } catch { s = null; }
  if (!s || s.kind !== 'sources' || s.generatedAt !== today() || !Array.isArray(s.games)) {
    console.error(`오늘 만든 고정 출처 파일이 없습니다(--sources ${path ?? '(없음)'}). 먼저 실행하세요: node .claude/skills/collect-coupons/sources.mjs <scratchpad>/sources.json  — 아무것도 보내지 않았습니다.`);
    process.exit(1);
  }
  return s;
};

// 커뮤니티 쿠폰 공지(community.mjs notices) 결과 파일이 오늘(KST) 만든 것인지 확인한다. 아니면 멈춘다.
export const requireNotices = (path) => {
  let n;
  try { n = JSON.parse(readFileSync(path, 'utf8')); } catch { n = null; }
  if (!n || n.generatedAt !== today() || !Array.isArray(n.games)) {
    console.error(`오늘 만든 커뮤니티 공지 파일이 없습니다(--notices ${path ?? '(없음)'}). 먼저 실행하세요: node .claude/skills/collect-coupons/community.mjs notices <scratchpad>/notices.json  — 아무것도 보내지 않았습니다.`);
    process.exit(1);
  }
  return n;
};
