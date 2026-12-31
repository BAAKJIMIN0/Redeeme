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

// AI 전용 API(/api/ai/**) 호출. 등록은 바로 반영되고 만료는 관리자 승인 대기함에 들어간다. X-AI-Key가 필요하다.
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
  return { ok: true, status: res.status, data: await res.json() }; // { status: CREATED|PENDING|SKIPPED, couponId, message }
};

// 만료 제안이 승인 대기 중인 쿠폰 ID. 관리자가 볼 차례이므로 다시 점검하지 않는다.
// 키가 없거나(dry) 조회에 실패하면 빈 목록으로 보고 전부 점검한다(다시 제안해도 서버가 SKIPPED로 건너뛴다).
export const getPendingExpiryIds = async () => {
  if (!process.env.AI_BOT_KEY) return new Set();
  try {
    const res = await fetch(`${API}/ai/coupons/pending-expiry`, { headers: { 'X-AI-Key': process.env.AI_BOT_KEY } });
    if (!res.ok) throw new Error(String(res.status));
    return new Set(await res.json());
  } catch (e) {
    console.error(`승인 대기 목록 조회 실패(${e.message}) — 대기 중인 쿠폰도 점검 대상에 넣습니다.`);
    return new Set();
  }
};

// 개별 재검증 기록 검사. queries 중 그 코드만 들어 있는(다른 코드가 섞이지 않은) 검색어 수를 센다.
// community(커뮤니티 코드 검색 사용 여부)는 보고용이며 필수는 아니다.
export const COMMUNITY_PREFIX = '(커뮤니티';
// 검색 엔진은 문장부호를 무시하므로 코드 끝의 ! 같은 기호는 빠져도 같은 검색어로 본다.
export const checkRecheck = (code, queries, allCodes) => {
  const bare = (x) => normCode(x).replace(/^[!?~.]+|[!?~.]+$/g, '') || normCode(x);
  const c = bare(code);
  const others = allCodes.map(bare);
  const qs = Array.isArray(queries) ? queries.map((q) => String(q)) : [];
  const solo = qs.filter((q) => {
    const s = q.toLowerCase();
    return s.includes(c) && !others.some((other) => other !== c && !c.includes(other) && s.includes(other));
  });
  return { solo: solo.length, community: solo.some((q) => q.startsWith(COMMUNITY_PREFIX)) };
};
export const recheckOk = (r) => r.solo >= 2;

// 고정 출처(sources.mjs) 결과 파일이 오늘(KST) 만든 것인지 확인한다. 아니면 멈춘다.
// 읽지 못한 출처는 직접 다시 연 기록(reopened.json)이 있어야 하고, 거기서 읽은 코드를 집계에 합친다.
export const requireSources = (path, reopenedPath) => {
  let s;
  try { s = JSON.parse(readFileSync(path, 'utf8')); } catch { s = null; }
  if (!s || s.kind !== 'sources' || s.generatedAt !== today() || !Array.isArray(s.games)) {
    console.error(`오늘 만든 고정 출처 파일이 없습니다(--sources ${path ?? '(없음)'}). 먼저 실행하세요: node .claude/skills/collect-coupons/sources.mjs <scratchpad>/sources.json  — 아무것도 보내지 않았습니다.`);
    process.exit(1);
  }
  let re = [];
  try { if (reopenedPath) re = JSON.parse(readFileSync(reopenedPath, 'utf8')); } catch { re = null; }
  if (!Array.isArray(re)) { console.error(`reopened.json을 읽을 수 없습니다(${reopenedPath}). 아무것도 보내지 않았습니다.`); process.exit(1); }
  const list = (x) => Array.isArray(x) ? x.map((c) => String(c).trim()).filter(Boolean) : [];
  const valid = (r) => (r.result === 'read' && list(r.active).length + list(r.expired).length > 0 && (r.updated === null || /^\d{4}-\d{2}-\d{2}$/.test(r.updated ?? '')))
    || (r.result === 'blocked' && String(r.detail ?? '').trim().length >= 5);
  const missing = s.failed.filter((f) => f.mustReopen && !re.some((r) => r.url === f.url && valid(r)));
  if (missing.length > 0) {
    console.error(`읽지 못한 고정 출처 ${missing.length}곳을 다시 확인한 기록이 없습니다 — WebFetch로 열고 --reopened <reopened.json>에 남기세요(SKILL.md 2단계). 아무것도 보내지 않았습니다.`);
    missing.forEach((f) => console.error(`  ? ${f.korName} ${f.name} ${f.url} — ${f.error}`));
    process.exit(1);
  }
  for (const f of s.failed.filter((x) => x.mustReopen)) {
    const r = re.find((x) => x.url === f.url && valid(x));
    if (r.result !== 'read') continue;
    const g = s.games.find((x) => x.gameId === f.gameId);
    const src = g.sources.find((x) => x.url === f.url);
    if (src) src.updated = r.updated;
    const age = r.updated && r.updated >= s.freshSince && r.updated <= today() ? 'Fresh' : 'Old';
    const expired = list(r.expired); const exp = new Set(expired.map(normCode));
    const add = (code, state) => {
      let row = [...g.newCodes, ...g.registered].find((x) => normCode(x.code) === normCode(code));
      if (!row) { row = { code, activeFresh: [], activeOld: [], expiredFresh: [], expiredOld: [], official: false, inHistory: false }; g.newCodes.push(row); }
      const key = state + age;
      if (!row[key].includes(f.name)) row[key].push(f.name);
    };
    list(r.active).filter((c) => !exp.has(normCode(c))).forEach((c) => add(c, 'active'));
    expired.forEach((c) => add(c, 'expired'));
    for (const n of g.newCodes) n.mustReview = n.activeFresh.length > 0 && !n.expiredFresh.length && !n.inHistory;
  }
  return s;
};

// 만료로 반영하면 안 되는 엇갈림: 사용 가능이라고 하는 최근 출처. 단, 그보다 나중에 갱신된 출처 2곳 이상이 만료라고 하면 옛 정보로 본다.
export const liveConflicts = (sources, couponId) => {
  for (const g of sources.games) {
    const r = g.registered.find((x) => x.id === couponId);
    if (!r) continue;
    const date = (name) => g.sources.find((x) => x.name === name)?.updated ?? '';
    return r.activeFresh.filter((n) => !n.endsWith('(인용)') && r.expiredFresh.filter((e) => date(e) > date(n)).length < 2).map((n) => `${n} ${date(n)}`);
  }
  return [];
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
