// 사용법: node report-checked.mjs <verdicts.json> [--dry]
// verdicts.json의 verdict가 "EXPIRED"인 쿠폰만 사이트에 만료로 바로 반영한다(/api/ai/coupons/{id}/expire).
// 서버가 쿠폰의 만료일을 확인된 종료일(없으면 어제)로 바꾸고, 근거는 문제 신고(source=AI)로 남긴다.
// 이미 만료 처리된 쿠폰은 서버가 SKIPPED로 돌려준다.
import { readFileSync } from 'node:fs';
import { getCoupons, postAi, requireAiKey } from '../collect-coupons/lib.mjs';

const args = process.argv.slice(2);
const dry = args.includes('--dry');
const path = args.find((a) => !a.startsWith('--'));
if (!path) {
  console.error('사용법: node report-checked.mjs <verdicts.json> [--dry]');
  process.exit(1);
}
if (!dry) requireAiKey();

const verdicts = JSON.parse(readFileSync(path, 'utf8'));
const coupons = new Map((await getCoupons()).map((c) => [c.id, c]));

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
