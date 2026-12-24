// 한국 커뮤니티(디시인사이드 마이너 갤러리, 아카라이브 채널)에서 리딤 코드를 확인한다.
// 공개 목록·글 페이지만 읽는다(로그인·내부 API 없음). 사이트 부담을 줄이려고 요청 간격을 둔다.
//
//   node community.mjs notices <out.json> [게임이름...]          ← 기본(필수)
//     갤러리·채널 공지 중 리딤/쿠폰/코드 공지만 읽는다. 관리진이 갱신하는 목록이라 신뢰도가 높고 요청도 적다.
//   node community.mjs scan <out.json> [게임이름...] [--days 14]   ← 선택(쿠폰 공지가 없는 게임만)
//     최근 N일(기본 14일) 글을 키워드로 검색해 본문에서 코드처럼 생긴 문자열을 뽑는다.
//   node community.mjs code <gameId> <CODE> [<out.json>]   ← 선택
//     코드 하나를 두 커뮤니티에서 검색한다. 디시 검색은 최근 글 일부만 보므로 오래된 코드는 잘 안 나온다. 본문·댓글에서 코드 주변 문장을 보여 준다.
//
// 결과는 판단 재료일 뿐이다. 등록·만료 판정은 SKILL.md 기준으로 사람이(모델이) 한다.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { API, getCoupons, normCode, today } from './lib.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const CONFIG = JSON.parse(readFileSync(join(HERE, 'communities.json'), 'utf8')).games;
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
const GAP = { dc: 1200, arca: 4000 }; // 사이트별 요청 간격(ms). 아카라이브는 빠르게 보내면 429로 한동안 막는다.
const MAX_POSTS = 15; // 게임·사이트·키워드당 여는 글 수 상한

// 개인 1회용 코드 나눔·굿즈 동봉 코드 등 "누구나 쓰는 코드"가 아닐 가능성이 높은 글의 단서.
// 제목은 넓게 본다. 본문은 갤러리 머리말("추첨·나눔글 규칙" 등)이 모든 글에 붙어 있어서 확실한 표현만 본다.
const PERSONAL_HINTS = ['쓸 사람', '쓸사람', '나눔', '배급', '추첨', '선착순', '포카', '굿즈', '동봉', '친구 초대', '친구초대', '초대 코드', '초대코드', '팝니다', '삽니다', '구합니다', '호요랩 리딤', '1인 1회', '개인 코드'];
const PERSONAL_BODY = ['쓸 사람', '쓸사람', '선착순', '동봉', '1인 1회', '개인 코드', '먼저 쓰', '가져가', '썼다고', '쓰실 분', '쓰실분', '쓸 분', '쓸분', '쓴 사람은', '사용하시면 댓글', '쓰고 댓글', 'pc방', 'PC방'];
const personal = (title, body) => [...new Set([...hits(title, PERSONAL_HINTS), ...hits(body, PERSONAL_BODY)])];
// 상점 할인쿠폰 등 리딤 코드와 무관한 글의 단서
const NOISE_HINTS = ['할인쿠폰', '할인 쿠폰', '갤스', '갤럭시 스토어', '구플', '컬쳐', '문상', '쌀먹', '원스토어', '페이백'];
// 코드 판정에 쓸 만한 말(코드 주변 문장에서 표시)
const NEG_WORDS = ['만료', '안됨', '안 됨', '안돼', '안 돼', '막힘', '종료', '유효하지', '사용할 수 없', '이미 사용', '끝남', '끝났'];
// 코드처럼 생겼지만 코드가 아닌 흔한 단어
const STOP = new Set(['HOYOLAB', 'HOYOVERSE', 'YOUTUBE', 'TWITTER', 'DISCORD', 'NAVER', 'KAKAO', 'GOOGLE', 'STEAM', 'UPDATE', 'EVENT', 'NOTICE', 'CHROME', 'WINDOWS', 'IPHONE', 'ANDROID', 'NIKKE', 'GENSHIN', 'IMPACT', 'HTTPS', 'LIVESTREAM', 'SERVER', 'GLOBAL', 'KOREA', 'DCINSIDE']);

const last = { dc: 0, arca: 0 };
const blocked = { dc: false, arca: false };
const errors = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function get(site, url) {
  if (blocked[site]) return null;
  for (let attempt = 0; attempt < 2; attempt++) {
    const wait = last[site] + GAP[site] - Date.now();
    if (wait > 0) await sleep(wait);
    last[site] = Date.now();
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA, 'Accept-Language': 'ko-KR,ko;q=0.9' } });
      if (res.ok) return await res.text();
      if (res.status === 429 && attempt === 0) { await sleep(70_000); continue; } // 한 번만 쉬었다가 다시
      errors.push(`${site} ${res.status} ${url}`);
      if (res.status === 429 || res.status === 403) blocked[site] = true; // 이후 이 사이트는 건너뛴다
      return null;
    } catch (e) {
      errors.push(`${site} ${e.message} ${url}`);
      return null;
    }
  }
  return null;
}

const decode = (s) => s
  .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0*39;|&apos;/g, "'")
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&amp;/g, '&');
const text = (html) => decode(html.replace(/<br\s*\/?>|<\/p>|<\/div>|<\/li>/gi, '\n').replace(/<[^>]+>/g, ' ')).replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim();
const hits = (s, words) => words.filter((w) => s.includes(w));

// 대문자·숫자 6~20자(대문자 포함), 또는 대소문자가 섞인 영문+숫자 코드(예: gift4u, RVRomance)
function extractCodes(s) {
  const out = new Set();
  for (const m of s.matchAll(/(?<![A-Za-z0-9])[A-Za-z0-9]{6,20}(?![A-Za-z0-9])/g)) {
    const c = m[0];
    if (/^\d+$/.test(c) || STOP.has(c.toUpperCase())) continue;
    const upper = /^[A-Z0-9]+$/.test(c) && /[A-Z]/.test(c);
    const mixed = /[A-Za-z]/.test(c) && /\d/.test(c);
    if (upper || mixed) out.add(c);
  }
  return [...out];
}

const around = (s, code, n = 60) => {
  const res = [];
  let i = s.indexOf(code);
  while (i !== -1 && res.length < 3) { res.push(s.slice(Math.max(0, i - n), i + code.length + n).replace(/\s+/g, ' ')); i = s.indexOf(code, i + code.length); }
  return res;
};

// ---- 디시인사이드 ----
async function dcSearch(gall, keyword) {
  const html = await get('dc', `https://gall.dcinside.com/mgallery/board/lists/?id=${gall}&s_type=search_subject_memo&s_keyword=${encodeURIComponent(keyword)}`);
  if (!html) return [];
  return [...html.matchAll(/<tr class="ub-content us-post[\s\S]*?<\/tr>/g)].map(([row]) => {
    const no = row.match(/data-no="(\d+)"/)?.[1];
    const date = row.match(/gall_date" title="([^"]+)"/)?.[1] ?? '';
    const title = text(row.match(/<td class="gall_tit[\s\S]*?<\/a>/)?.[0] ?? '');
    const notice = /icon_notice|<b>공지<\/b>/.test(row);
    return no && { site: 'dc', url: `https://gall.dcinside.com/mgallery/board/view/?id=${gall}&no=${no}`, date: date.slice(0, 10), title, notice };
  }).filter(Boolean);
}
async function dcBody(url) {
  const html = await get('dc', url);
  if (!html) return null;
  const title = decode(html.match(/<title>([^<]*)/)?.[1] ?? '').replace(/ - [^-]*갤러리( - 커뮤니티 포털 디시인사이드)?$/, '');
  const body = text(html.match(/<div class="write_div"[^>]*>([\s\S]*?)<script/)?.[1] ?? '');
  const written = html.match(/class="gall_date" title="([^"]+)"/)?.[1]?.slice(0, 10) ?? null; // 처음 쓴 날짜. 디시는 수정일을 보여 주지 않으니 갱신일은 제목·본문에서 읽는다
  return { title, body, comments: '', written }; // 디시 댓글은 내부 API라 읽지 않는다
}

// ---- 아카라이브 ----
async function arcaSearch(channel, keyword) {
  const html = await get('arca', `https://arca.live/b/${channel}?target=title_content&keyword=${encodeURIComponent(keyword)}`);
  if (!html) return [];
  return [...html.matchAll(/<a class="vrow column[^"]*"[^>]*href="(\/b\/[^"?]+)[^"]*"[\s\S]*?<\/a>/g)].map(([row, href]) => {
    const date = row.match(/datetime="([^"]+)"/)?.[1] ?? '';
    const title = text(row.match(/<span class="title">([\s\S]*?)<\/span>/)?.[1] ?? '');
    return { site: 'arca', url: `https://arca.live${href}`, date: date.slice(0, 10), title, notice: /notice/.test(row.slice(0, 200)) };
  });
}
async function arcaBody(url) {
  const html = await get('arca', url);
  if (!html) return null;
  const title = decode(html.match(/<title>([^<]*)/)?.[1] ?? '').replace(/ - [^-]+채널$/, '');
  const body = text(html.match(/class="fr-view article-content"[^>]*>([\s\S]*?)<\/div>\s*<\/div>/)?.[1] ?? '');
  const comments = [...html.matchAll(/<div class="message">([\s\S]*?)<\/div>\s*<\/div>/g)].map((m) => text(m[1])).join('\n');
  return { title, body, comments };
}

const SITES = {
  dc: { key: 'dc', search: dcSearch, body: dcBody },
  arca: { key: 'arca', search: arcaSearch, body: arcaBody },
};

const kstDaysAgo = (n) => new Date(Date.now() + 9 * 3600e3 - n * 86400e3).toISOString().slice(0, 10);

// ---- 공지 ----
const NOTICE_TITLE = /리딤|쿠폰|코드|cdk/i;
const NOTICE_SKIP = /초대|나눔|규정|제보|신문고|호출|대문|갤길/;
const NOTICE_MAX_BODY = 3000;
const MAX_NOTICES = 2; // 게임·사이트당

async function dcNotices(gall) {
  const html = await get('dc', `https://gall.dcinside.com/mgallery/board/lists/?id=${gall}`);
  if (!html) return [];
  return [...html.matchAll(/<tr class="ub-content[^"]*"[^>]*data-type="icon_notice"[\s\S]*?<\/tr>/g)].map(([row]) => {
    const no = row.match(/data-no="(\d+)"/)?.[1];
    const title = text(row.match(/<td class="gall_tit[\s\S]*?<\/a>/)?.[0] ?? '');
    return no && { site: 'dc', url: `https://gall.dcinside.com/mgallery/board/view/?id=${gall}&no=${no}`, title };
  }).filter(Boolean);
}
async function arcaNotices(channel) {
  const html = await get('arca', `https://arca.live/b/${channel}`);
  if (!html) return [];
  return [...html.matchAll(/<a class="vrow column[^"]*notice[^"]*"[^>]*href="(\/b\/[^"?]+)[^"]*"[\s\S]*?<\/a>/g)].map(([row, href]) => ({
    site: 'arca', url: `https://arca.live${href}`, title: text(row.match(/<span class="title">([\s\S]*?)<\/span>/)?.[1] ?? ''),
  }));
}
const NOTICE_LIST = { dc: dcNotices, arca: arcaNotices };

async function notices(outPath, names) {
  const { games, onSite } = await loadSite();
  const result = { generatedAt: today(), games: [], noNotice: [], unread: [], missingConfig: [], blocked, errors };
  for (const g of games) {
    if (!match(g, names)) continue;
    const unread = []; // 차단·오류로 다 읽지 못한 사이트
    const cfg = CONFIG[String(g.id)];
    if (!cfg) { result.missingConfig.push(g.korName); continue; }
    const found = [];
    for (const site of Object.values(SITES)) {
      if (!cfg[site.key]) continue;
      const errorsBefore = errors.length;
      const list = (await NOTICE_LIST[site.key](cfg[site.key])).filter((n) => NOTICE_TITLE.test(n.title) && !NOTICE_SKIP.test(n.title));
      for (const n of list.slice(0, MAX_NOTICES)) {
        const b = await site.body(n.url);
        if (!b) continue;
        const codes = extractCodes(`${n.title}\n${b.body}`);
        found.push({
          ...n, title: b.title || n.title, written: b.written ?? null,
          body: b.body.length > NOTICE_MAX_BODY ? `${b.body.slice(0, NOTICE_MAX_BODY)} …(생략)` : b.body,
          codes: codes.map((code) => ({ code, onSite: onSite.get(g.id)?.has(normCode(code)) ?? false })),
        });
      }
      if (blocked[site.key] || errors.length > errorsBefore) unread.push(site.key);
    }
    // '공지 없음'은 모든 사이트를 실제로 읽었을 때만이다. 못 읽었으면 unread로 따로 적는다.
    if (unread.length) result.unread.push({ korName: g.korName, sites: unread });
    else if (!found.length) result.noNotice.push(g.korName);
    result.games.push({ gameId: g.id, korName: g.korName, servers: g.servers, unread, notices: found });
  }
  writeFileSync(outPath, JSON.stringify(result, null, 2));
  console.log(`커뮤니티 쿠폰 공지 → ${outPath}`);
  for (const g of result.games) for (const n of g.notices) {
    const fresh = n.codes.filter((c) => !c.onSite).map((c) => c.code);
    console.log(`- ${g.korName} [${n.site}] ${n.title}${n.written ? ` (처음 작성 ${n.written})` : ''}: 코드처럼 보이는 문자열 ${n.codes.length}개` + (fresh.length ? `, 사이트에 없음 ${fresh.join(' ')}` : ''));
  }
  if (result.unread.length) console.log(`! 읽지 못한 게임(차단·오류, 공지가 없는 것이 아님): ${result.unread.map((u) => `${u.korName}(${u.sites.join('+')})`).join(', ')}`);
  if (result.noNotice.length) console.log(`! 쿠폰 공지가 없는 게임: ${result.noNotice.join(', ')} — 웹 검색으로 확인(필요하면 scan)`);
  if (result.missingConfig.length) console.log(`! communities.json에 없는 게임: ${result.missingConfig.join(', ')}`);
  for (const [s, b] of Object.entries(blocked)) if (b) console.log(`! ${s} 차단됨(403/429) — 이번 실행에서는 건너뜀`);
}

const match = (g, names) => !names.length || names.some((n) => g.korName.includes(n) || g.engName.toLowerCase().includes(n.toLowerCase()));
async function loadSite() {
  const games = (await (await fetch(`${API}/games`)).json()).filter((g) => g.active);
  const onSite = new Map();
  for (const c of await getCoupons()) {
    if (!onSite.has(c.gameId)) onSite.set(c.gameId, new Set());
    onSite.get(c.gameId).add(normCode(c.code));
  }
  return { games, onSite };
}

async function scan(outPath, names, days) {
  const games = await (await fetch(`${API}/games`)).json();
  const onSite = new Map(); // gameId -> Set(code)
  for (const c of await getCoupons()) {
    const gid = c.gameId ?? c.game?.id;
    if (!onSite.has(gid)) onSite.set(gid, new Set());
    onSite.get(gid).add(normCode(c.code));
  }
  const since = kstDaysAgo(days);
  const result = { generatedAt: today(), since, games: [], missingConfig: [], blocked, errors };

  for (const g of games.filter((g) => g.active)) {
    if (names.length && !names.some((n) => g.korName.includes(n) || g.engName.toLowerCase().includes(n.toLowerCase()))) continue;
    const cfg = CONFIG[String(g.id)];
    if (!cfg) { result.missingConfig.push(g.korName); continue; }
    const posts = [];
    const seen = new Set();
    for (const site of Object.values(SITES)) {
      const board = cfg[site.key];
      if (!board) continue;
      for (const kw of cfg.keywords) {
        const list = (await site.search(board, kw)).filter((p) => p.date >= since && !seen.has(p.url));
        for (const p of list.slice(0, MAX_POSTS)) {
          seen.add(p.url);
          if (hits(p.title, NOISE_HINTS).length) continue;
          const b = await site.body(p.url);
          if (!b) continue;
          const all = `${p.title}\n${b.body}`;
          const codes = extractCodes(all);
          if (!codes.length) continue;
          posts.push({
            ...p, title: b.title || p.title,
            personalHints: personal(b.title || p.title, b.body),
            codes: codes.map((code) => ({ code, onSite: onSite.get(g.id)?.has(normCode(code)) ?? false })),
            excerpt: b.body.slice(0, 500),
            commentNegatives: b.comments ? hits(b.comments, NEG_WORDS) : [],
          });
        }
      }
    }
    // 코드별로 몇 개 글·몇 개 커뮤니티에 나왔는지 모은다(사이트에 이미 있는 코드는 뺀다)
    const byCode = {};
    for (const p of posts) for (const { code, onSite: dup } of p.codes) {
      if (dup) continue;
      const k = code.toUpperCase();
      byCode[k] ??= { code, posts: 0, sites: [], personalOnly: true, urls: [] };
      const e = byCode[k];
      e.posts++; if (!e.sites.includes(p.site)) e.sites.push(p.site);
      if (!p.personalHints.length) e.personalOnly = false;
      if (e.urls.length < 4) e.urls.push(p.url);
    }
    result.games.push({ gameId: g.id, korName: g.korName, servers: g.servers, newCodes: Object.values(byCode).sort((a, b) => b.posts - a.posts), posts });
  }

  writeFileSync(outPath, JSON.stringify(result, null, 2));
  console.log(`커뮤니티 검색 (${since} 이후) → ${outPath}`);
  for (const g of result.games) {
    const fresh = g.newCodes.filter((c) => !c.personalOnly);
    console.log(`- ${g.korName}: 코드 있는 글 ${g.posts.length}개, 사이트에 없는 코드 ${g.newCodes.length}개` +
      (fresh.length ? ` → ${fresh.map((c) => `${c.code}(${c.sites.join('+')}, 글 ${c.posts})`).join(', ')}` : ''));
  }
  if (result.missingConfig.length) console.log(`! communities.json에 없는 게임: ${result.missingConfig.join(', ')}`);
  for (const [s, b] of Object.entries(blocked)) if (b) console.log(`! ${s} 차단됨(403/429) — 이번 실행에서는 건너뜀`);
  if (errors.length) console.log(`! 실패한 요청 ${errors.length}건 (out.json의 errors)`);
}

async function code(gameId, codeStr, outPath) {
  const cfg = CONFIG[String(gameId)];
  if (!cfg) { console.error(`communities.json에 gameId ${gameId}가 없습니다.`); process.exit(1); }
  const found = [];
  for (const site of Object.values(SITES)) {
    const board = cfg[site.key];
    if (!board) continue;
    for (const p of (await site.search(board, codeStr)).slice(0, 6)) {
      const b = await site.body(p.url);
      if (!b) continue;
      const lc = codeStr.toLowerCase();
      const find = (s) => { const i = s.toLowerCase().indexOf(lc); return i === -1 ? [] : around(s, s.slice(i, i + codeStr.length)); };
      const inBody = find(`${p.title}\n${b.body}`);
      const inComments = find(b.comments);
      found.push({ ...p, title: b.title || p.title, inBody, inComments, commentNegatives: b.comments ? hits(b.comments, NEG_WORDS) : [], personalHints: personal(b.title || p.title, b.body) });
    }
  }
  const out = { gameId, korName: cfg.korName, code: codeStr, query: `(커뮤니티 dc:${cfg.dc} arca:${cfg.arca}) "${codeStr}"`, posts: found, blocked, errors };
  if (outPath) writeFileSync(outPath, JSON.stringify(out, null, 2));
  console.log(JSON.stringify(out, null, 2));
}

const args = process.argv.slice(2);
const daysIdx = args.indexOf('--days');
const days = daysIdx >= 0 ? Number(args.splice(daysIdx, 2)[1]) : 14;
const [cmd, ...rest] = args;
if (cmd === 'notices' && rest[0]) await notices(rest[0], rest.slice(1));
else if (cmd === 'scan' && rest[0]) await scan(rest[0], rest.slice(1), days);
else if (cmd === 'code' && rest[1]) await code(rest[0], rest[1], rest[2]);
else {
  console.error('사용법: node community.mjs notices <out.json> [게임이름...]\n        node community.mjs scan <out.json> [게임이름...] [--days 14]\n        node community.mjs code <gameId> <CODE> [<out.json>]');
  process.exit(1);
}
