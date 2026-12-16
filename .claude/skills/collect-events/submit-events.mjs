// 사용법: node submit-events.mjs <events.json> [--dry]
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const API = 'https://redeeme.cc/api';
const HISTORY_PATH = join(dirname(fileURLToPath(import.meta.url)), 'history.json');

const fmt = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const addDays = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return fmt(d); };
const today = fmt(new Date());

const file = process.argv[2];
const dry = process.argv.includes('--dry');
if (!file) {
  console.error('사용법: node submit-events.mjs <events.json> [--dry]');
  process.exit(1);
}

const candidates = JSON.parse(readFileSync(file, 'utf8'));
const history = existsSync(HISTORY_PATH)
  ? JSON.parse(readFileSync(HISTORY_PATH, 'utf8'))
  : { eventReports: [] };

const res = await fetch(`${API}/events?from=${addDays(-60)}&to=${addDays(365)}`);
if (!res.ok) throw new Error(`일정 목록 조회 실패: ${res.status}`);
const events = await res.json();

const key = (gameId, date) => `${gameId}:${date}`;
const onSite = new Set(events.map((e) => key(e.gameId, e.eventDate)));
const reported = new Set(history.eventReports.map((r) => key(r.gameId, r.eventDate)));

const sent = [];
const skipped = [];
const failed = [];

for (const e of candidates) {
  const label = `${e.korName} ${e.eventDate} ${e.eventTime ?? '(시간 미정)'} ${e.title}`;
  const k = key(e.gameId, e.eventDate);
  if (!e.title?.trim() || !e.eventDate) { skipped.push(`${label} (제목/날짜 없음)`); continue; }
  if (e.eventDate < today) { skipped.push(`${label} (이미 지난 방송)`); continue; }
  if (onSite.has(k)) { skipped.push(`${label} (사이트에 같은 날 일정 있음)`); continue; }
  if (reported.has(k)) { skipped.push(`${label} (이전에 제보함)`); continue; }

  const tail = `[AI] ${e.note ? e.note + ' / ' : ''}출처: ${e.source ?? '미기재'}`;
  const body = {
    gameId: e.gameId,
    korName: e.korName,
    title: e.title.trim(),
    description: e.description ? `${e.description}\n${tail}` : tail,
    eventDate: e.eventDate,
    eventTime: e.eventTime ? (e.eventTime.length === 5 ? `${e.eventTime}:00` : e.eventTime) : null,
    link: e.link ?? null,
    source: 'AI',
  };

  if (dry) { sent.push(`[DRY] ${label}`); continue; }

  const r = await fetch(`${API}/event-reports`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (r.ok) {
    sent.push(label);
    history.eventReports.push({ gameId: e.gameId, eventDate: e.eventDate, title: body.title, date: today });
    reported.add(k);
  } else {
    failed.push(`${label} → ${r.status} ${(await r.text()).slice(0, 200)}`);
  }
}

if (!dry) writeFileSync(HISTORY_PATH, JSON.stringify(history, null, 2) + '\n');

console.log(`제보 ${sent.length}건${dry ? ' (dry run, 실제 전송 안 함)' : ''}`);
sent.forEach((s) => console.log('  +', s));
console.log(`건너뜀 ${skipped.length}건`);
skipped.forEach((s) => console.log('  -', s));
console.log(`실패 ${failed.length}건`);
failed.forEach((s) => console.log('  !', s));
