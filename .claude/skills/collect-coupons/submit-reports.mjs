// 사용법: node submit-reports.mjs <candidates.json> [--dry]
import { readFileSync } from 'node:fs';
import { getCoupons, loadHistory, saveHistory, normCode, postAi, requireAiKey, today } from './lib.mjs';

const file = process.argv[2];
const dry = process.argv.includes('--dry');
if (!file) {
  console.error('사용법: node submit-reports.mjs <candidates.json> [--dry]');
  process.exit(1);
}
if (!dry) requireAiKey();

// 웹에서 바로 리딤할 수 있는 게임: gameId → 코드가 채워진 리딤 페이지 URL (사이트 기존 쿠폰의 quickUrl 형식과 동일)
const QUICK_URL = {
  5: (code) => `https://genshin.hoyoverse.com/ko/gift?code=${encodeURIComponent(code)}`,   // 원신
  6: (code) => `https://hsr.hoyoverse.com/gift?code=${encodeURIComponent(code)}`,          // 붕괴: 스타레일
  7: (code) => `https://zenless.hoyoverse.com/redemption?code=${encodeURIComponent(code)}`, // 젠레스 존 제로
};

const candidates = JSON.parse(readFileSync(file, 'utf8'));
const coupons = await getCoupons();
const history = loadHistory();

const key = (gameId, code) => `${gameId}:${normCode(code)}`;
const onSite = new Set(coupons.map((c) => key(c.gameId, c.code)));
const reported = new Set(history.couponReports.map((r) => key(r.gameId, r.code)));

const result = { sent: [], skipped: [], failed: [] };

for (const c of candidates) {
  const code = String(c.code).trim();
  const k = key(c.gameId, code);
  if (onSite.has(k)) { result.skipped.push(`${c.korName} ${code} (사이트에 이미 등록됨)`); continue; }
  if (reported.has(k)) { result.skipped.push(`${c.korName} ${code} (이전에 제보함)`); continue; }
  if (c.expiredAt && c.expiredAt < today()) { result.skipped.push(`${c.korName} ${code} (이미 만료: ${c.expiredAt})`); continue; }

  // 설명(description)은 보내지 않는다: AI 등록 쿠폰은 설명 없이 바로 사이트에 올라간다
  const body = {
    gameId: c.gameId,
    server: c.server ?? 'ALL',
    code,
    rewards: c.rewards ?? [],
    expiredAt: c.expiredAt ?? null,
    quickUrl: c.quickUrl ?? QUICK_URL[c.gameId]?.(code) ?? null,
  };

  const linkMark = body.quickUrl ? ' 🔗' : '';
  if (dry) { result.sent.push(`[DRY] ${c.korName} ${code}${linkMark}`); continue; }

  const r = await postAi('/coupons', body);
  if (r.ok && r.data.status === 'SKIPPED') {
    result.skipped.push(`${c.korName} ${code} (서버: ${r.data.message})`);
  } else if (r.ok) {
    result.sent.push(`#${r.data.couponId} ${c.korName} ${code}${linkMark} (출처: ${c.source ?? '미기재'})`);
    history.couponReports.push({ gameId: c.gameId, code, date: today(), source: c.source ?? null });
    reported.add(k);
  } else {
    result.failed.push(`${c.korName} ${code} → ${r.status} ${r.text}`);
  }
}

if (!dry) saveHistory(history);

console.log(`등록 ${result.sent.length}건${dry ? ' (dry run, 실제 전송 안 함)' : ''}`);
result.sent.forEach((s) => console.log('  +', s));
console.log(`건너뜀 ${result.skipped.length}건`);
result.skipped.forEach((s) => console.log('  -', s));
console.log(`실패 ${result.failed.length}건`);
result.failed.forEach((s) => console.log('  !', s));
