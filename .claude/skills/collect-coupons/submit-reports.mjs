// 사용법: node submit-reports.mjs <candidates.json> --held <held.json> --notices <notices.json> --sources <sources.json> [--reopened <reopened.json>] [--dry]
// 읽지 못한 고정 출처가 있으면 직접 다시 연 기록(--reopened)이 필수다.
// sources.json에서 '검토 필요'로 나온 코드는 candidates나 held 중 한 곳에 반드시 있어야 한다(조용히 빠뜨리는 것을 막는다).
// held.json: 보류한 후보와 개별 재검증 기록(SKILL.md 3-1). 보류가 없으면 []. 기록이 모자라면 아무것도 등록하지 않는다.
import { readFileSync } from 'node:fs';
// history.json은 자동 반영 전(수동 검토 시절) 제보·반려 코드 목록으로 읽기만 한다. 중복 등록은 서버가 막는다.
import { checkRecheck, getCoupons, loadHistory, normCode, postAi, recheckOk, requireAiKey, requireNotices, requireSources, today } from './lib.mjs';

const args = process.argv.slice(2);
const dry = args.includes('--dry');
const opt = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : null; };
const heldFile = opt('--held');
const file = args.find((a, i) => !a.startsWith('--') && !['--held', '--notices', '--sources', '--reopened'].includes(args[i - 1]));
if (!file || !heldFile) {
  console.error('사용법: node submit-reports.mjs <candidates.json> --held <held.json> --notices <notices.json> --sources <sources.json> [--reopened <reopened.json>] [--dry]\n  held.json은 필수다(보류 후보가 없으면 []).');
  process.exit(1);
}
requireNotices(opt('--notices'));
const sources = requireSources(opt('--sources'), opt('--reopened'));

// 보류 후보는 전부 개별 재검증(그 코드만 넣은 검색어 2개 이상)을 거쳐야 한다.
const held = JSON.parse(readFileSync(heldFile, 'utf8'));
if (!Array.isArray(held)) { console.error('held.json은 배열이어야 합니다.'); process.exit(1); }
const heldCodes = [...new Set(held.map((h) => normCode(h.code ?? '')).filter(Boolean))];
const notRechecked = held.filter((h) => !recheckOk(checkRecheck(h.code ?? '', h.recheck?.queries, heldCodes)));
if (notRechecked.length > 0) {
  console.error(`개별 재검증 기록이 모자란 보류 후보 ${notRechecked.length}건 — 3-1단계를 먼저 하세요. 아무것도 등록하지 않았습니다.`);
  console.error('  (후보마다 그 코드만 넣은 recheck.queries 2개 이상)');
  notRechecked.forEach((h) => { const r = checkRecheck(h.code ?? '', h.recheck?.queries, heldCodes); console.error(`  ? ${h.korName ?? ''} ${h.code ?? ''} (단독 검색어 ${r.solo}개)`); });
  process.exit(1);
}
const candidates = JSON.parse(readFileSync(file, 'utf8'));
const key = (gameId, code) => `${gameId}:${normCode(code)}`;
const handled = new Set([...candidates, ...held].map((x) => key(x.gameId, x.code ?? '')));
const already = new Set((await getCoupons()).map((c) => key(c.gameId, c.code))); // 직접 연 페이지에는 이미 만료 처리된 쿠폰도 섞여 있다
const missed = sources.games.flatMap((g) => g.newCodes.filter((n) => n.mustReview && !already.has(key(g.gameId, n.code)) && !handled.has(key(g.gameId, n.code))).map((n) => `${g.korName} ${n.code} (${n.activeFresh.join('+')})`));
if (missed.length > 0) {
  console.error(`고정 출처에 있는데 판단하지 않은 새 코드 ${missed.length}건 — 등록(candidates)하거나 보류(held)에 이유를 남기세요. 아무것도 등록하지 않았습니다.`);
  missed.forEach((m) => console.error('  ?', m));
  await new Promise((r) => setTimeout(r, 200)); // Windows Node가 fetch 직후 종료할 때 내는 오류 방지
  process.exit(1);
}
// 최근 갱신된 고정 출처가 만료라고 하는 코드는 등록하지 않는다.
const saysExpired = new Map(sources.games.flatMap((g) => g.newCodes.filter((n) => n.expiredFresh.length).map((n) => [key(g.gameId, n.code), n.expiredFresh.join('+')])));
if (!dry) requireAiKey();

// 웹에서 바로 리딤할 수 있는 게임: gameId → 코드가 채워진 리딤 페이지 URL (사이트 기존 쿠폰의 quickUrl 형식과 동일)
const QUICK_URL = {
  5: (code) => `https://genshin.hoyoverse.com/ko/gift?code=${encodeURIComponent(code)}`,   // 원신
  6: (code) => `https://hsr.hoyoverse.com/gift?code=${encodeURIComponent(code)}`,          // 붕괴: 스타레일
  7: (code) => `https://zenless.hoyoverse.com/redemption?code=${encodeURIComponent(code)}`, // 젠레스 존 제로
};

const coupons = await getCoupons();
const history = loadHistory();

const onSite = new Set(coupons.map((c) => key(c.gameId, c.code)));
const reported = new Set(history.couponReports.map((r) => key(r.gameId, r.code)));

const result = { sent: [], skipped: [], failed: [] };

for (const c of candidates) {
  const code = String(c.code).trim();
  const k = key(c.gameId, code);
  if (onSite.has(k)) { result.skipped.push(`${c.korName} ${code} (사이트에 이미 등록됨)`); continue; }
  if (saysExpired.has(k)) { result.skipped.push(`${c.korName} ${code} (최근 출처가 만료로 표시: ${saysExpired.get(k)})`); continue; }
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
    reported.add(k);
  } else {
    result.failed.push(`${c.korName} ${code} → ${r.status} ${r.text}`);
  }
}


console.log(`보류 후보 ${held.length}건 재검증 기록 확인됨`);
console.log(`등록 ${result.sent.length}건${dry ? ' (dry run, 실제 전송 안 함)' : ''}`);
result.sent.forEach((s) => console.log('  +', s));
console.log(`건너뜀 ${result.skipped.length}건`);
result.skipped.forEach((s) => console.log('  -', s));
console.log(`실패 ${result.failed.length}건`);
result.failed.forEach((s) => console.log('  !', s));
