// 사용법: node sources.mjs <out.json> [게임이름...]
// sources.json의 고정 출처를 전부 읽어 코드별로 "사용 가능 목록에 있는 출처 / 만료 목록에 있는 출처"를 모은다.
// 결과는 판단 재료다. 등록·만료 판정은 SKILL.md 기준으로 한다.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { API, getCoupons, loadHistory, normCode, today } from './lib.mjs';

const [outPath, ...names] = process.argv.slice(2);
if (!outPath) { console.error('사용법: node sources.mjs <out.json> [게임이름...]'); process.exit(1); }

const CONFIG = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'sources.json'), 'utf8')).games;
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
const FRESH_DAYS = 14; // 갱신일이 이보다 오래됐거나 모르면 근거(fresh)로 세지 않는다
const GAP = 1000;      // 같은 사이트에 보내는 요청 간격(ms). 서로 다른 사이트는 동시에 읽는다
const GF_OFFICIAL = new Set(['discord', 'x-codes', 'nexon-forum', 'hoyolab-material', 'er-news']);
const GF_CITED = new Set(['hoyo-codes', 'wiki', 'x-fan']);
const MAX_TEXT = 2500;
const ER_POSTS = 40;     // 이터널 리턴 공지 중 본문을 읽을 최근 글 수(약 3주치)
const MAX_ACTIVE = 25;   // 사용 가능 코드가 이보다 많으면 지난 코드를 안 지우는 누적 목록으로 보고 '사용 가능' 근거에서 뺀다

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const text = (h) => h.replace(/<[^>]+>/g, ' ').replace(/&#0*39;|&apos;|&rsquo;/g, "'").replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ').replace(/&[a-z]+;|&#x?[0-9a-f]+;/gi, ' ').replace(/\s+/g, ' ').trim();

async function get(url, headers = {}) {
  const res = await fetch(url, { headers: { 'User-Agent': UA, 'Accept-Language': 'en,ko;q=0.8', ...headers }, signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const body = await res.text();
  // 봇 확인 화면은 202나 200으로 오기도 한다. 페이지 구조가 바뀐 것과 구분해서 적는다(우회하지 않는다).
  const waf = res.headers.get('x-amzn-waf-action') ?? res.headers.get('cf-mitigated');
  if (waf || res.status === 202 || (body.length < 20_000 && /awswaf|captcha|just a moment|verify you are human/i.test(body))) throw new Error(`차단: 봇 확인 화면(${shape(body, res.status)}${waf ? `, ${waf}` : ''})`);
  return body;
}
// 실패 원인을 나중에 알 수 있게 응답 모양을 남긴다
function shape(html, status = 200) {
  return `HTTP ${status}, ${html.length}자, 제목 "${text(html.match(/<title[^>]*>([^<]*)/i)?.[1] ?? '없음').slice(0, 60)}", 소제목 ${(html.match(/<h[1-6]\b/g) ?? []).length}개`;
}

// 코드처럼 생긴 문자열: 대문자·숫자 6자 이상, 글자+숫자 혼합, 또는 대문자가 중간에 섞인 긴 영문(TempestWitch)
const STOP = new Set(['LIMITED', 'IGITEMS', 'HOYOVERSE', 'HOYOLAB', 'YOUTUBE', 'TWITTER', 'DISCORD', 'IMPORTANT', 'TRENDING', 'TOPICS', 'UPDATE', 'UPDATED', 'EXPIRED', 'ACTIVE', 'REVIEW', 'REWARDS', 'SERVER', 'GLOBAL', 'COGNOSPHERE', 'ANDROID', 'WINDOWS', 'REDEEM', 'PLAYSTATION', 'BLUESTACKS', 'POCKETGAMER', 'POCKETTACTICS']);
const extract = (s) => [...new Set([...s.matchAll(/(?<![A-Za-z0-9_\-/.])[A-Za-z0-9]{6,24}(?![A-Za-z0-9_\-/])/g)].map((m) => m[0])
  .filter((c) => /[A-Za-z]/.test(c) && !STOP.has(c.toUpperCase()) && (/^[A-Z0-9]+$/.test(c) || /^(?=.*[A-Z])(?=.*\d)[A-Za-z0-9]+$/.test(c) || (c.length >= 9 && /[a-z][A-Z]/.test(c)))))];

function updatedAt(html) {
  const meta = [...html.matchAll(/(?:dateModified|article:modified_time)[^0-9]{1,20}(20\d\d-\d\d-\d\d)/g)].map((m) => m[1]);
  const seen = [...text(html).matchAll(/(?:updated|last checked)(?: on)?:?\s+([A-Z][a-z]{2,8})\.? (\d{1,2})(?:st|nd|rd|th)?,? (20\d\d)/gi)]
    .map((m) => new Date(`${m[1]} ${m[2]}, ${m[3]} UTC`)).filter((d) => !isNaN(d)).map((d) => d.toISOString().slice(0, 10));
  return [...meta, ...seen].filter((d) => d <= today()).sort().at(-1) ?? null;
}

// 제목(h1~h6)으로 구역을 나눈다. 하위 제목은 상위 구역의 상태를 물려받는다.
function sections(html) {
  const body = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, ' ');
  const hs = [...body.matchAll(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/g)];
  const stack = [];
  return hs.map((h, i) => {
    const level = +h[1];
    const title = text(h[2]);
    while (stack.length && stack.at(-1).level >= level) stack.pop();
    let state = stack.at(-1)?.state ?? 'other';
    if (/\bhow\b|why|what|where|faq|tips/i.test(title)) state = 'other';
    else if (/expired|not working|\bpast\b|inactive|만료/i.test(title) && !/active (?:&|and) expired|&(?:amp;)? expired/i.test(title)) state = 'expired';
    else if (state !== 'expired' && level > 1 && /active|working|\bnew(?:est)?\b|latest|current|permanent|at a glance|list of .*codes|codes (?:&|and) rewards|(?:redeem|coupon) all/i.test(title)) state = 'active';
    stack.push({ level, state });
    return { state, title, text: text(body.slice(h.index + h[0].length, hs[i + 1]?.index ?? body.length)) };
  }).flatMap((s) => {
    // 제목 대신 본문 문장으로 목록을 여는 페이지: "Here are all of the new ZZZ codes: ... Expired codes: ..."
    const [head, ...past] = s.text.split(/\bexpired codes:/i);
    const at = head.match(/here are all (?:of )?the (?:new|active|current|working)[^:.]{0,60}codes:/i);
    const live = s.state !== 'expired' && at ? [{ ...s, state: 'active', text: head.slice(at.index + at[0].length) }] : [{ ...s, text: head }];
    return past.length ? [...live, { ...s, state: 'expired', text: past.join(' ') }] : live;
  }).filter((s) => s.state !== 'other');
}

const READ = {
  async page(s) {
    const html = await get(s.url);
    const sec = sections(html);
    if (!sec.some((x) => x.state === 'active')) throw new Error(`사용 가능 구역을 찾지 못함(${shape(html)})`);
    const of = (st) => sec.filter((x) => x.state === st).map((x) => x.text).join('\n');
    // 읽기는 됐는데 코드가 0개면 조용히 '정보 없음'이 되지 않게 실패로 알린다
    if (!extract(of('active')).length && !/\b(?:no|aren't any|are not any)\b[^.]{0,40}\bcodes?\b/i.test(of('active'))) throw new Error(`사용 가능 구역에 코드가 없음(${shape(html)})`);
    return { updated: updatedAt(html), active: of('active'), expired: of('expired') };
  },
  // 페이지에 들어 있는 JSON: 코드별 상태·종료 시각·근거(공식 X/디스코드/포럼, 손 확인, 다른 코드 트래커 인용)
  async gachafeed(s) {
    const html = await get(s.url);
    const raw = html.match(/<script type="application\/json">(\[\{"game"[\s\S]*?\])<\/script>/)?.[1];
    const checked = text(html).match(/Checked ([A-Z][a-z]{2}) (\d{1,2}), (20\d\d)/);
    if (!raw || !checked) throw new Error('코드 데이터를 찾지 못함(페이지 구조 확인 필요)');
    const list = JSON.parse(raw);
    const isOn = (c) => c.status === 'active' && !(c.expiresAt && Date.parse(c.expiresAt) < Date.now());
    const kst = (t) => new Date(Date.parse(t) + 9 * 3600e3).toISOString().slice(0, 16).replace('T', ' ');
    const line = (c) => `${c.code} (${c.rewards || '보상 미기재'}; 종료 ${c.expiresAt ? `KST ${kst(c.expiresAt)}` : '미기재'}; 근거 ${c.sources.join('+')}${c.reports ? `; 안 된다는 익명 신고 ${c.reports}건` : ''})`;
    const on = list.filter(isOn);
    return {
      updated: new Date(`${checked[1]} ${checked[2]}, ${checked[3]} UTC`).toISOString().slice(0, 10),
      active: on.map(line).join('\n'), expired: list.filter((c) => !isOn(c)).map(line).join('\n'), codes: on.map((c) => c.code),
      officialCodes: on.filter((c) => c.sources.some((x) => GF_OFFICIAL.has(x))).map((c) => normCode(c.code)),
      citedCodes: on.filter((c) => c.sources.every((x) => GF_CITED.has(x))).map((c) => normCode(c.code)), // 다른 트래커 인용뿐이라 독립 출처가 아니다
    };
  },
  async hoyocodes(s) {
    const { codes } = JSON.parse(await get(s.url));
    if (!Array.isArray(codes)) throw new Error('응답 형식이 바뀜');
    return { updated: today(), active: codes.filter((c) => c.status === 'OK').map((c) => `${c.code} (${c.rewards || '보상 미기재'})`).join('\n'), expired: '', codes: codes.filter((c) => c.status === 'OK').map((c) => c.code) };
  },
  async hoyolab(s) {
    const r = JSON.parse(await get(`https://bbs-api-os.hoyolab.com/community/painter/wapi/circle/channel/guide/material?game_id=${s.gid}`,
      { 'x-rpc-language': 'ko-kr', 'x-rpc-app_version': '2.42.0', 'x-rpc-client_type': '4' }));
    if (r.retcode !== 0 || !Array.isArray(r.data?.modules) || !r.data.modules.length) throw new Error(`응답 이상(retcode ${r.retcode})`);
    const bonuses = r.data.modules.flatMap((m) => m.exchange_group?.bonuses ?? []);
    const live = bonuses.filter((b) => b.exchange_code && (!Number(b.offline_at) || Number(b.offline_at) * 1000 > Date.now()));
    const kst = (t) => (Number(t) ? new Date(Number(t) * 1000 + 9 * 3600e3).toISOString().slice(0, 16).replace('T', ' ') : '미기재');
    return { updated: today(), active: live.map((b) => `${b.exchange_code} (종료 KST ${kst(b.offline_at)})`).join('\n'), expired: '', codes: live.map((b) => b.exchange_code) };
  },
  // 이터널 리턴 공식 공지: 제목에 쿠폰이라는 말이 없는 글(콜라보·개발 일지)에도 코드가 있어서 최근 글의 본문을 읽는다
  async ernews(s) {
    const list = await get(s.url);
    const ids = [...list.matchAll(/\/posts\/news\/(\d+)/g)].map((m) => +m[1]);
    if (!ids.length) throw new Error('공지 목록을 찾지 못함(페이지 구조 확인 필요)');
    const max = Math.max(...ids);
    const queue = Array.from({ length: ER_POSTS + 3 }, (_, i) => max + 3 - i); // 목록에 아직 안 뜬 새 글까지
    const posts = []; const codes = new Set(); let readCount = 0; let errorCount = 0;
    await Promise.all(Array.from({ length: 3 }, async () => {
      while (queue.length) {
        const id = queue.shift();
        const url = `https://playeternalreturn.com/posts/news/${id}?hl=ko-KR`;
        try {
          const html = await get(url);
          const title = text(html.match(/<title>([^<]*)/)?.[1] ?? '').replace(/ :: 이터널 리턴$/, '');
          if (/^News ::/.test(title)) continue; // 없는 글 번호
          readCount++;
          const body = text(html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, ' ')).split('최근 게시글')[0];
          const found = [...body.matchAll(/쿠폰\s*(?:번호|코드)\s*[:：]\s*(\S{4,30})|쿠폰\s+((?=[A-Z0-9]*[A-Z])[A-Z0-9]{6,24})(?![A-Za-z0-9])/g)];
          if (!found.length) continue;
          found.forEach((m) => codes.add(m[1] ?? m[2]));
          posts.push({ id, url, title, text: body.slice(Math.max(0, found[0].index - 300), found.at(-1).index + 400) });
        } catch { errorCount++; }
        await sleep(300);
      }
    }));
    if (!readCount || errorCount > 5) throw new Error(`공지 본문을 읽지 못함(실패 ${errorCount}건)`);
    posts.sort((x, y) => y.id - x.id);
    return { updated: today(), active: posts.map((p) => `[${p.title}] ${p.url}\n${p.text}`).join('\n\n'), expired: '', codes: [...codes], posts: posts.map(({ url, title }) => ({ url, title })) };
  },
};

const games = (await (await fetch(`${API}/games`)).json()).filter((g) => g.active && (!names.length || names.some((n) => g.korName.includes(n) || g.engName.toLowerCase().includes(n.toLowerCase()))));
const coupons = await getCoupons();
const history = new Set(loadHistory().couponReports.map((r) => `${r.gameId}:${normCode(r.code)}`));
const freshSince = new Date(Date.parse(today()) - FRESH_DAYS * 86400e3).toISOString().slice(0, 10);

// 사이트별 줄을 세워 같은 사이트에는 차례로, 다른 사이트끼리는 동시에 요청한다.
const jobs = games.flatMap((g) => (CONFIG[g.id] ?? []).map((s) => ({ gameId: g.id, s, host: s.url ? new URL(s.url).host : 'hoyolab' })));
const read = new Map();
await Promise.all([...Map.groupBy(jobs, (j) => j.host).values()].map(async (list) => {
  for (const [i, j] of list.entries()) {
    if (i) await sleep(GAP);
    const base = { name: j.s.name, url: j.s.url ?? 'https://www.hoyolab.com', official: Boolean(j.s.official), server: j.s.server ?? null };
    try {
      const r = await READ[j.s.kind ?? 'page'](j.s);
      read.set(j, { ...base, ok: true, cumulative: !r.codes && extract(r.active).length > MAX_ACTIVE, fresh: Boolean(r.updated && r.updated >= freshSince), ...r });
    } catch (e) { read.set(j, { ...base, ok: false, fresh: false, error: e.message }); }
  }
}));

const has = (s, code) => {
  const t = s.toLowerCase(); const c = normCode(code);
  for (let i = t.indexOf(c); i !== -1; i = t.indexOf(c, i + 1)) if (!/[a-z0-9]/.test(t[i - 1] ?? ' ') && !/[a-z0-9]/.test(t[i + c.length] ?? ' ')) return true;
  return false;
};
const result = { kind: 'sources', generatedAt: today(), partial: names.length > 0, freshSince, games: [], failed: [], weak: [] };
for (const g of games) {
  const src = jobs.filter((j) => j.gameId === g.id).map((j) => read.get(j));
  src.filter((s) => !s.ok).forEach((s) => result.failed.push({ gameId: g.id, korName: g.korName, name: s.name, url: s.url, error: s.error,
    mustReopen: !s.server || g.servers.includes(s.server) || g.servers.includes('ALL') }));
  // 사이트가 지원하지 않는 서버의 목록은 근거로 쓰지 않는다(본문은 activeText에 참고로 남긴다)
  const ok = src.filter((s) => s.ok && (!s.server || g.servers.includes(s.server) || g.servers.includes('ALL')));
  // weak: 최근 갱신된 쓸 만한 출처가 없는 게임 → 웹 검색을 extended로 해야 한다
  if (!ok.some((s) => s.fresh && !s.cumulative)) result.weak.push(g.korName);
  const mine = coupons.filter((c) => c.gameId === g.id);
  const onSite = new Set(mine.map((c) => normCode(c.code)));
  const tally = (code) => {
    // 같은 페이지의 양쪽 구역에 다 있으면 엇갈림이므로 만료 쪽으로 센다
    const exp = ok.filter((s) => has(s.expired, code));
    const act = ok.filter((s) => !s.cumulative && has(s.active, code) && !exp.includes(s));
    return {
      activeFresh: act.filter((s) => s.fresh).map((s) => (s.citedCodes?.includes(normCode(code)) ? `${s.name}(인용)` : s.name)), activeOld: act.filter((s) => !s.fresh).map((s) => s.name),
      expiredFresh: exp.filter((s) => s.fresh).map((s) => s.name), expiredOld: exp.filter((s) => !s.fresh).map((s) => s.name),
      official: act.some((s) => s.fresh && (s.official || s.officialCodes?.includes(normCode(code)))),
    };
  };
  const found = new Map();
  for (const s of ok.filter((s) => !s.cumulative)) for (const c of s.codes ?? extract(s.active)) if (!onSite.has(normCode(c)) && !found.has(normCode(c))) found.set(normCode(c), c);
  const newCodes = [...found.values()].map((code) => ({ code, ...tally(code), inHistory: history.has(`${g.id}:${normCode(code)}`) }))
    .sort((a, b) => b.activeFresh.length - a.activeFresh.length);
  // mustReview: 최근 출처가 사용 가능이라고 하고 만료라는 최근 출처가 없는 새 코드 → 등록하거나 보류 기록을 남겨야 한다
  for (const n of newCodes) n.mustReview = n.activeFresh.length > 0 && !n.expiredFresh.length && !n.inHistory;
  const registered = mine.filter((c) => !c.expiredAt || c.expiredAt.slice(0, 10) >= today()).map((c) => ({ id: c.id, code: c.code.trim(), createdAt: c.createdAt?.slice(0, 10) ?? null, ...tally(c.code) }));
  result.games.push({
    gameId: g.id, korName: g.korName, servers: g.servers, newCodes, registered,
    sources: src.map(({ active, expired, codes, officialCodes, citedCodes, ...s }) => ({ ...s, activeText: (active ?? '').slice(0, s.official || s.name === 'gachafeed' ? MAX_TEXT * 3 : MAX_TEXT) })),
  });
}
writeFileSync(outPath, JSON.stringify(result, null, 2));

console.log(`고정 출처 ${read.size}곳 중 ${read.size - result.failed.length}곳 읽음 → ${outPath}`);
for (const g of result.games) {
  console.log(`- ${g.korName}: ${g.sources.map((s) => `${s.name}(${s.ok ? `${s.updated ?? '갱신일 모름'}${s.fresh ? '' : ' 오래됨'}${s.cumulative ? ' 누적 목록이라 제외' : ''}${s.server && !g.servers.includes(s.server) && !g.servers.includes('ALL') ? ` ${s.server} 서버 목록이라 제외` : ''}` : '실패'})`).join(', ') || '고정 출처 없음'}`);
  for (const n of g.newCodes.filter((n) => n.mustReview)) console.log(`    검토 필요 ${n.code}: 사용 가능 ${n.activeFresh.join('+')}${n.expiredOld.length ? ` / 만료(오래된 출처) ${n.expiredOld.join('+')}` : ''}${n.official ? ' [공식]' : ''}`);
  for (const r of g.registered.filter((r) => r.expiredFresh.length)) console.log(`    만료 의심 #${r.id} ${r.code}: 만료 ${r.expiredFresh.join('+')}${r.activeFresh.length ? ` / 사용 가능 ${r.activeFresh.join('+')}` : ''}`);
  for (const p of g.sources.flatMap((s) => s.posts ?? [])) console.log(`    공지 ${p.title.slice(0, 80)} ${p.url}`);
}
if (result.weak.length) console.log(`! 최신 고정 출처가 없는 게임: ${result.weak.join(', ')} — extended 웹 검색 필수(SKILL.md 2-2)`);
for (const f of result.failed) console.log(`! 읽지 못함: ${f.korName} ${f.name} — ${f.error} ${f.mustReopen ? '(WebFetch로 열고 reopened.json에 기록)' : '(지원하지 않는 서버 목록이라 생략 가능)'} ${f.url}`);
