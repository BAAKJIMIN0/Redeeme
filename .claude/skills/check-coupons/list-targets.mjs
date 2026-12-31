// 사용법: node list-targets.mjs <출력경로.json> [게임이름...]
// 사이트에 등록된 쿠폰 중 점검 대상을 뽑아 JSON으로 저장한다.
// 마감일이 이미 지난 쿠폰(사이트에 만료로 표시됨)과 만료 제안이 승인 대기 중인 쿠폰은 뺀다.
import { writeFileSync } from 'node:fs';
import { getCoupons, getPendingExpiryIds, today } from '../collect-coupons/lib.mjs';

const [outPath, ...gameFilters] = process.argv.slice(2);
if (!outPath) {
  console.error('사용법: node list-targets.mjs <출력경로.json> [게임이름...]');
  process.exit(1);
}

const coupons = await getCoupons();
const pending = await getPendingExpiryIds();
const now = today();
const isDateExpired = (c) => Boolean(c.expiredAt && c.expiredAt.slice(0, 10) < now);
const matchesGame = (c) =>
  gameFilters.length === 0 ||
  gameFilters.some((g) => c.korName.includes(g) || (c.engName ?? '').toLowerCase().includes(g.toLowerCase()));

const targets = coupons
  .filter((c) => !isDateExpired(c) && !pending.has(c.id) && matchesGame(c))
  .map((c) => ({
    id: c.id,
    gameId: c.gameId,
    korName: c.korName,
    engName: c.engName,
    code: c.code.trim(),
    server: c.server,
    createdAt: c.createdAt?.slice(0, 10) ?? null,
    expiredAt: c.expiredAt?.slice(0, 10) ?? null,
    description: c.description ?? '',
  }))
  .sort((a, b) => a.gameId - b.gameId || a.id - b.id);

writeFileSync(outPath, JSON.stringify(targets, null, 2) + '\n');

const skipped = coupons.filter((c) => isDateExpired(c) && matchesGame(c)).length;
const waiting = coupons.filter((c) => !isDateExpired(c) && pending.has(c.id) && matchesGame(c)).length;
console.log(`점검 대상 ${targets.length}개 (마감일 지난 쿠폰 ${skipped}개, 승인 대기 ${waiting}개 제외) → ${outPath}`);
const byGame = Map.groupBy(targets, (t) => t.korName);
for (const [game, list] of byGame) {
  console.log(`  ${game}: ${list.length}개`);
}
