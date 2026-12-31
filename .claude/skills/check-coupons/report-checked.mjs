// 사용법: node report-checked.mjs <verdicts.json> --notices <notices.json> --sources <sources.json> [--reopened <reopened.json>] [--partial] [--dry]
// 점검 대상(마감일이 안 지났고 승인 대기 중이 아닌 쿠폰)이 하나라도 빠지면 거부한다. 일부 게임만 점검할 때만 --partial을 붙인다.
// verdicts.json의 verdict가 "EXPIRED"인 쿠폰만 관리자 승인 대기함에 만료 제안으로 넣는다(/api/ai/coupons/{id}/expire).
// 쿠폰의 만료일은 관리자가 승인해야 확인된 종료일(없으면 어제)로 바뀐다.
// 이미 만료됐거나, 승인 대기 중이거나, 관리자가 최근에 반려한 쿠폰은 서버가 SKIPPED로 돌려준다.
import { readFileSync } from 'node:fs';
import { checkRecheck, getCoupons, getPendingExpiryIds, liveConflicts, postAi, normCode, recheckOk, requireAiKey, requireNotices, requireSources, today } from '../collect-coupons/lib.mjs';

const args = process.argv.slice(2);
const dry = args.includes('--dry');
const path = args.find((a, i) => !a.startsWith('--') && !['--notices', '--sources', '--reopened'].includes(args[i - 1]));
if (!path) {
  console.error('사용법: node report-checked.mjs <verdicts.json> --notices <notices.json> --sources <sources.json> [--reopened <reopened.json>] [--partial] [--dry]');
  process.exit(1);
}
const opt = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : null; };
requireNotices(opt('--notices'));
const sources = requireSources(opt('--sources'), opt('--reopened'));
if (!dry) requireAiKey();

const verdicts = JSON.parse(readFileSync(path, 'utf8'));

// UNKNOWN은 개별 재검증(SKILL.md 2-1)을 거쳤다는 기록이 있어야 한다.
// 그 쿠폰 코드만 들어 있는(다른 점검 대상 코드가 섞이지 않은) 검색어가 2개 이상이어야 한다. 모자란 쿠폰은 확인 안 됨으로 남기고 나머지만 제안한 뒤 종료 코드 1로 끝낸다.
const allCodes = [...new Set(verdicts.map((v) => String(v.code ?? '').trim().toLowerCase()).filter(Boolean))];
const rc = (v) => checkRecheck(String(v.code ?? ''), v.recheck?.queries, allCodes);
const notRechecked = verdicts.filter((v) => v.verdict === 'UNKNOWN' && !(String(v.code ?? '').trim() && recheckOk(rc(v))));
if (notRechecked.length > 0) {
  console.error(`개별 재검증 기록(그 코드만 넣은 recheck.queries 2개 이상)이 모자란 UNKNOWN ${notRechecked.length}건 — 이 쿠폰만 빼고 제안합니다. 실제로 더 검색한 뒤 기록을 고쳐 다시 실행하세요(하지 않은 검색을 적지 말 것).`);
  notRechecked.forEach((v) => { const r = rc(v); console.error(`  ? #${v.couponId} ${v.korName ?? ''} ${v.code ?? ''} (단독 검색어 ${r.solo}개)`); });
}

const coupons = new Map((await getCoupons()).map((c) => [c.id, c]));

// 중간에 멈춘 점검이 끝난 것처럼 보이지 않게, 판정이 빠진 쿠폰이 있으면 아무것도 보내지 않는다.
const pending = await getPendingExpiryIds();
const judged = new Set(verdicts.filter((v) => ['EXPIRED', 'ACTIVE', 'UNKNOWN'].includes(v.verdict)).map((v) => v.couponId));
const unjudged = [...coupons.values()].filter((c) => !(c.expiredAt && c.expiredAt.slice(0, 10) < today()) && !pending.has(c.id) && !judged.has(c.id));
if (unjudged.length > 0 && !args.includes('--partial')) {
  console.error(`판정이 빠진 쿠폰 ${unjudged.length}건 — 마저 점검하세요. 아무것도 보내지 않았습니다.`);
  unjudged.forEach((c) => console.error(`  ? #${c.id} ${c.korName} ${c.code.trim()}`));
  await new Promise((r) => setTimeout(r, 200)); // Windows Node가 fetch 직후 종료할 때 내는 오류 방지
  process.exit(1);
}

const sent = [];
const skipped = [];
const failed = [];
const conflicted = [];

for (const v of verdicts.filter((v) => v.verdict === 'EXPIRED')) {
  const c = coupons.get(v.couponId);
  if (!c) { skipped.push(`#${v.couponId} 사이트에 없음(이미 삭제됨)`); continue; }
  const label = `#${c.id} ${c.korName} ${c.code.trim()}`;
  const live = liveConflicts(sources, c.id);
  if (live.length) { conflicted.push(`${label}: 사용 가능이라는 최근 출처 ${live.join(', ')}`); continue; }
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
console.log(`만료 제안 ${sent.length}건${dry ? ' (dry run)' : ''}, 건너뜀 ${skipped.length}건, 실패 ${failed.length}건`);
sent.forEach((s) => console.log('  +', s));
if (!dry) console.log(`관리자 승인 대기 총 ${(await getPendingExpiryIds()).size}건`);
// 최근 출처가 만료라고만 하는데 만료로 판정하지 않은 쿠폰은 관리자가 볼 수 있게 알린다(판정은 바꾸지 않는다)
for (const g of sources.games) for (const r of g.registered) {
  const v = verdicts.find((x) => x.couponId === r.id && normCode(x.code ?? '') === normCode(r.code));
  if (v && v.verdict !== 'EXPIRED' && r.expiredFresh.length && !r.activeFresh.length) console.log(`  ? #${r.id} ${g.korName} ${r.code}: 최근 출처(${r.expiredFresh.join('+')})는 만료라고 하고 사용 가능이라는 최근 출처는 없는데 ${v.verdict}로 판정함 — 보고에 적을 것`);
}
skipped.forEach((s) => console.log('  -', s));
failed.forEach((s) => console.log('  !', s));
if (conflicted.length) console.log(`출처가 엇갈려 만료로 제안하지 않음 ${conflicted.length}건 — 불확실로 보고할 것`);
conflicted.forEach((s) => console.log('  ~', s));
if (notRechecked.length) {
  console.log(`실패: 재검증 기록이 모자란 쿠폰 ${notRechecked.length}건이 남았습니다.`);
  await new Promise((r) => setTimeout(r, 200)); // Windows Node가 fetch 직후 종료할 때 내는 오류 방지
  process.exitCode = 1;
}
