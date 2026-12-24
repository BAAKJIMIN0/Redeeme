// 사용법: node report-checked.mjs <verdicts.json> --notices <notices.json> [--partial] [--dry]
// 점검 대상(마감일이 안 지난 쿠폰)이 하나라도 빠지면 거부한다. 일부 게임만 점검할 때만 --partial을 붙인다.
// verdicts.json의 verdict가 "EXPIRED"인 쿠폰만 사이트에 만료로 바로 반영한다(/api/ai/coupons/{id}/expire).
// 서버가 쿠폰의 만료일을 확인된 종료일(없으면 어제)로 바꾸고, 근거는 문제 신고(source=AI)로 남긴다.
// 이미 만료 처리된 쿠폰은 서버가 SKIPPED로 돌려준다.
import { readFileSync } from 'node:fs';
import { checkRecheck, getCoupons, postAi, recheckOk, requireAiKey, requireNotices, today } from '../collect-coupons/lib.mjs';

const args = process.argv.slice(2);
const dry = args.includes('--dry');
const path = args.find((a, i) => !a.startsWith('--') && args[i - 1] !== '--notices');
if (!path) {
  console.error('사용법: node report-checked.mjs <verdicts.json> --notices <notices.json> [--dry]');
  process.exit(1);
}
const ni = args.indexOf('--notices');
requireNotices(ni >= 0 ? args[ni + 1] : null);
if (!dry) requireAiKey();

const verdicts = JSON.parse(readFileSync(path, 'utf8'));

// UNKNOWN은 개별 재검증(SKILL.md 2-1)을 거쳤다는 기록이 있어야 한다.
// 그 쿠폰 코드만 들어 있는(다른 점검 대상 코드가 섞이지 않은) 검색어가 2개 이상이어야 한다. 하나라도 어기면 아무것도 보내지 않는다.
const allCodes = [...new Set(verdicts.map((v) => String(v.code ?? '').trim().toLowerCase()).filter(Boolean))];
const rc = (v) => checkRecheck(String(v.code ?? ''), v.recheck?.queries, allCodes);
const notRechecked = verdicts.filter((v) => v.verdict === 'UNKNOWN' && !(String(v.code ?? '').trim() && recheckOk(rc(v))));
if (notRechecked.length > 0) {
  console.error(`개별 재검증 기록(그 코드만 넣은 recheck.queries 2개 이상)이 모자란 UNKNOWN ${notRechecked.length}건 — 2-1단계를 먼저 하세요. 아무것도 반영하지 않았습니다.`);
  notRechecked.forEach((v) => { const r = rc(v); console.error(`  ? #${v.couponId} ${v.korName ?? ''} ${v.code ?? ''} (단독 검색어 ${r.solo}개)`); });
  process.exit(1);
}

const coupons = new Map((await getCoupons()).map((c) => [c.id, c]));

// 중간에 멈춘 점검이 끝난 것처럼 보이지 않게, 판정이 빠진 쿠폰이 있으면 아무것도 보내지 않는다.
const judged = new Set(verdicts.filter((v) => ['EXPIRED', 'ACTIVE', 'UNKNOWN'].includes(v.verdict)).map((v) => v.couponId));
const unjudged = [...coupons.values()].filter((c) => !(c.expiredAt && c.expiredAt.slice(0, 10) < today()) && !judged.has(c.id));
if (unjudged.length > 0 && !args.includes('--partial')) {
  console.error(`판정이 빠진 쿠폰 ${unjudged.length}건 — 마저 점검하세요. 아무것도 반영하지 않았습니다.`);
  unjudged.forEach((c) => console.error(`  ? #${c.id} ${c.korName} ${c.code.trim()}`));
  await new Promise((r) => setTimeout(r, 200)); // Windows Node가 fetch 직후 종료할 때 내는 오류 방지
  process.exit(1);
}

const sent = [];
const skipped = [];
const failed = [];

for (const v of verdicts.filter((v) => v.verdict === 'EXPIRED')) {
  const c = coupons.get(v.couponId);
  if (!c) { skipped.push(`#${v.couponId} 사이트에 없음(이미 삭제됨)`); continue; }
  const label = `#${c.id} ${c.korName} ${c.code.trim()}`;
  if (!v.evidence || !v.sourceUrl) { failed.push(`${label} → 근거(evidence)·출처(sourceUrl) 누락`); continue; }

  const body = {
    expiredAt: /^\d{4}-\d{2}-\d{2}$/.test(v.expiredAt ?? '') ? v.expiredAt : null,
    evidence: String(v.evidence).slice(0, 300),
    sourceUrl: String(v.sourceUrl).slice(0, 300),
  };
  if (dry) { sent.push(`[DRY] ${label} (만료일 ${body.expiredAt ?? '어제'}) — ${body.evidence}`); continue; }

  const r = await postAi(`/coupons/${c.id}/expire`, body);
  if (r.ok && r.data.status === 'SKIPPED') skipped.push(`${label} (서버: ${r.data.message})`);
  else if (r.ok) sent.push(`${label} — ${r.data.message}`);
  else failed.push(`${label} → ${r.status} ${r.text}`);
}

const count = (k) => verdicts.filter((v) => v.verdict === k).length;
console.log(`판정: 만료 ${count('EXPIRED')} / 사용 가능 ${count('ACTIVE')} / 불확실 ${count('UNKNOWN')}`);
console.log(`만료 반영 ${sent.length}건${dry ? ' (dry run)' : ''}, 건너뜀 ${skipped.length}건, 실패 ${failed.length}건`);
sent.forEach((s) => console.log('  +', s));
skipped.forEach((s) => console.log('  -', s));
failed.forEach((s) => console.log('  !', s));
