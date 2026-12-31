---
name: check-coupons
description: redeeme.cc에 등록된 쿠폰을 하나씩 웹에서 검색해 아직 사용 가능한지 확인하고, 만료가 확인된 쿠폰을 관리자 승인 대기함에 넣는다(관리자가 승인해야 만료로 바뀐다). 마감일이 비어 있거나 날짜보다 일찍 막힌 쿠폰도 잡는다. "쿠폰 만료됐는지 확인해줘", "등록된 쿠폰 점검해줘", "아직 쓸 수 있는지 봐줘" 같은 요청이나 /check-coupons 호출 시 사용.
---

# 등록 쿠폰 만료 점검

redeeme.cc(운영 사이트)에 **이미 등록된 쿠폰**을 하나씩 검색해서 만료 여부를 판정하고, 만료가 확인된 것만 **AI 전용 API(`POST /api/ai/coupons/{id}/expire`)로 관리자 승인 대기함에 제안**한다.
제안만으로는 쿠폰이 바뀌지 않는다. 관리자가 "쿠폰 신고보기" 화면에서 근거와 출처를 보고 승인하면 그때 만료일(확인된 종료일, 모르면 제안 전날)이 반영된다. 관리자는 `evidence`와 `sourceUrl`만 보고 판단하므로 구체적으로 적는다.
새 쿠폰 찾기는 `/collect-coupons`의 일이다. 이 스킬은 기존 쿠폰만 본다.

## 인증
실제 제안에는 환경변수 `AI_BOT_KEY`가 필요하다(스크립트가 `X-AI-Key` 헤더로 보냄). 키 값을 출력하거나 남기지 않는다.

## 인자 (선택)
- `dry` / `테스트`: 검색·판정만 하고 **실제 제안은 하지 않음** (`--dry`로 스크립트 실행)
- 게임 이름(예: `니케 원신`): 해당 게임 쿠폰만 점검

## 절차

### 1. 점검 대상 뽑기
```bash
node .claude/skills/check-coupons/list-targets.mjs <scratchpad>/targets.json [게임이름...]
```
등록 쿠폰 중 마감일이 이미 지난 쿠폰(사이트에 이미 만료로 보이는 쿠폰)과 만료 제안이 승인 대기 중인 쿠폰을 빼고 저장한다.
각 항목: `id, gameId, korName, engName, code, server, createdAt, expiredAt, description`.

### 2. 쿠폰별 검색
게임 단위로 나눠 **한 턴에 병렬로** 검색한다. 쿠폰 수가 많으니 이 순서로 효율을 챙긴다.
0. **고정 출처(필수)**: collect-coupons 2단계의 `sources.json`을 쓴다(없으면 `node .claude/skills/collect-coupons/sources.mjs <scratchpad>/sources.json`). `registered`에 등록 쿠폰마다 사용 가능/만료로 올린 출처가 있다. `activeFresh`만 있으면 ACTIVE 근거, `expiredFresh`가 있으면 해당 페이지를 열어 확인하고 3단계 기준으로 판정한다. 둘 다 있으면 엇갈림이다. 출처의 `updated`가 쿠폰의 `createdAt`보다 이르면 근거로 쓰지 않는다. `activeOld`(오래된 출처)만 사용 가능이라고 하는 것은 엇갈림으로 보지 않는다. 읽지 못한 출처는 collect-coupons 2단계의 `reopened.json`에 옮긴 목록도 함께 본다.
1. **게임별 코드 정리 페이지**(고정 출처로 판정하지 못한 게임): `{korName} 쿠폰 코드 {현재 년월}`, `{engName} codes {Month YYYY}`로 검색한다. 최근 업데이트된 정리 페이지를 WebFetch로 열고 Active/Expired(사용 가능/만료) 목록을 확인한다. 한 페이지로 여러 쿠폰을 한 번에 판정할 수 있다.
2. 공식 공지(공식 사이트·공식 X·공식 카페)에 종료 일시가 있으면 가장 강한 근거다.
3. **커뮤니티 쿠폰 공지(필수)**: collect-coupons 2단계의 `notices.json`을 쓴다(같은 실행에서 이미 만들었으면 다시 만들지 않는다. 없으면 `node .claude/skills/collect-coupons/community.mjs notices <scratchpad>/notices.json`). 공지 `body`를 읽고 판정한다.
   - 공지에 종료 시각이 있고 그 시각이 지났다 → EXPIRED 근거(공지 URL을 `sourceUrl`로).
   - 공지의 사용 가능 목록에 있고 공지 갱신일(제목·본문의 날짜)이 쿠폰 등록일 이후다 → ACTIVE 근거.
   - 공지에 없다는 것만으로는 만료로 보지 않는다(공지가 모든 코드를 싣지는 않는다).

출처는 공식이 아니어도 된다(블로그, 커뮤니티, 정리 사이트 모두 허용). 대신 **판정마다 출처 URL을 남긴다.**

### 2-1. 불확실 쿠폰 개별 재검증 (필수, 건너뛰지 않는다)
1차(정리 페이지)로 판정하지 못한 쿠폰은 **전부** 코드 단위로 다시 검색한다. 시간이 걸려도 된다. 속도보다 정확도가 우선이다.
1. 쿠폰마다 **검색어 2개 이상**을 쓴다: `"{code}"`, `{engName} {code}`, `{korName} {code}`, `{engName} {code} expired`. 코드에 `!` 같은 기호가 있으면 철자 그대로 넣는다. 다른 사이트를 인용한 글("gachafeed에 따르면")은 원래 출처와 합쳐 1곳으로 센다.
   **검색어 하나에는 코드 하나만 넣는다.** 여러 코드를 한 검색어로 묶으면 각 코드의 결과가 섞여서 판정이 흐려진다. 스크립트가 이를 검사한다.
   독립적이므로 여러 쿠폰의 검색을 **한 턴에 병렬로** 보낸다.
2. 결과가 빈약하면(관련 결과 0~1개) 같은 쿠폰을 **`extended` 모드로 한 번 더** 검색한다.
3. 코드가 언급된 페이지는 검색 요약만 보지 말고 **WebFetch로 열어** 날짜·만료 표시를 직접 확인한다. 공식 채널(공식 X·HoYoLAB 공지·공식 카페)이 보이면 우선 연다.
4. 재검증 결과로 3단계 기준을 **다시 적용**한다. 기준을 충족하면 EXPIRED/ACTIVE로 확정하고, 그래도 안 되면 UNKNOWN으로 둔다.
5. 재검증한 쿠폰은 판정 파일에 `recheck`를 남긴다(4단계 참고). **UNKNOWN에 `recheck`가 없거나 그 코드만 넣은 검색어가 2개 미만이면 스크립트가 그 쿠폰을 빼고 제안한 뒤 실패(종료 코드 1)로 끝낸다.** **실제로 실행한 검색어만 적는다.** 기록이 모자라다고 거부되면 검색을 더 하고 나서 고친다. 하지 않은 검색을 적는 것은 금지다.

### 3. 판정 기준
- **EXPIRED**: 아래 중 하나에 해당해야 한다.
  - 공식 공지에 종료 일시가 있고 그 시각이 지났다
  - 최근 업데이트된 출처의 만료 목록에 코드가 있고, 다른 출처와 충돌하지 않는다
  - 사용 횟수 소진·조기 종료를 여러 출처(2곳 이상)가 보고한다. 커뮤니티 쿠폰 공지도 출처 1곳으로 친다. 출처는 **쿠폰 등록일(`createdAt`) 이후** 날짜여야 하고, 같은 시기의 다른 출처가 사용 가능이라고 하면 UNKNOWN이다
- **ACTIVE**: 최근 업데이트된 출처의 사용 가능 목록에 있다.
- **UNKNOWN**: 정보가 없거나, 출처끼리 엇갈리거나, 출처의 업데이트 날짜가 쿠폰 등록일(`createdAt`)보다 오래됐다.

- **날짜를 비교한다.** 사용 가능이라는 최근 출처가 있으면 만료로 제안하지 않는다(스크립트도 막는다). 단, 그 출처보다 **나중에 갱신된 출처 2곳 이상**이 만료라고 하면 옛 정보로 보고 EXPIRED로 판정할 수 있다. 막힌 쿠폰은 최종 보고의 불확실 표에 넣는다.

애매하면 UNKNOWN으로 둔다. 관리자가 승인 전에 확인하지만, 그렇다고 기준을 낮추지 않는다. 잘못된 제안이 많으면 확인이 형식적으로 변하고, 살아 있는 쿠폰이 "만료"로 바뀔 수 있다.
서버 구분에 주의한다. 글로벌에서 만료돼도 사이트 쿠폰의 `server`(예: KR)에서는 살아 있을 수 있다.

### 4. 판정 파일 작성 → 승인 대기함에 제안
스크래치패드에 `verdicts.json`을 작성한다. **점검한 모든 쿠폰**을 넣는다. 만료로 제안할 것이 없어도 파일을 만들고 스크립트를 **반드시 실행**한다(재검증 검사가 이 스크립트에 있다).
```json
[
  {
    "couponId": 51, "code": "NIKKE4EVER", "korName": "승리의 여신: 니케",
    "verdict": "EXPIRED",
    "evidence": "공식 X 공지: 2026-11-10 23:59 종료",
    "expiredAt": "2026-11-10",
    "sourceUrl": "https://..."
  },
  {
    "couponId": 52, "code": "ABC123", "korName": "원신", "verdict": "UNKNOWN",
    "evidence": "개별 검색·extended 검색 모두 언급 없음", "sourceUrl": null,
    "recheck": { "queries": ["\"ABC123\"", "Genshin ABC123", "(extended) Genshin ABC123 expired"], "opened": [] }
  }
]
```
- `verdict`: `EXPIRED` | `ACTIVE` | `UNKNOWN`
- `EXPIRED`는 `evidence`(한국어 한 줄)와 `sourceUrl`이 필수다. 없으면 스크립트가 제안하지 않는다.
- `recheck`: 2-1단계를 거친 쿠폰에 넣는다. `queries`(실제로 쓴 검색어 2개 이상, extended는 앞에 `(extended)`. **그 쿠폰 코드만 들어 있는 검색어가 2개 이상**이어야 한다), `opened`(WebFetch로 연 URL). **UNKNOWN은 필수**, 재검증으로 확정한 EXPIRED/ACTIVE도 넣는다.
- `expiredAt`(선택): 출처에 실제 종료일이 있으면 `YYYY-MM-DD`로 넣는다. 없거나 오늘 이후 날짜면 서버가 어제 날짜로 처리한다.

```bash
node .claude/skills/check-coupons/report-checked.mjs <scratchpad>/verdicts.json --notices <scratchpad>/notices.json --sources <scratchpad>/sources.json --reopened <scratchpad>/reopened.json        # 실제 제안
node .claude/skills/check-coupons/report-checked.mjs <scratchpad>/verdicts.json --notices <scratchpad>/notices.json --sources <scratchpad>/sources.json --reopened <scratchpad>/reopened.json --dry  # 테스트
```
`--reopened`는 읽지 못한 고정 출처가 없으면 뺀다.
**점검 대상이 하나라도 판정에서 빠지면 스크립트가 거부한다.** 게임 이름을 받아 일부만 점검할 때만 `--partial`을 붙인다.
`EXPIRED`만 제안한다. 이미 만료됐거나, 승인 대기 중이거나, 관리자가 최근 14일 안에 "아직 사용 가능"으로 반려한 쿠폰은 서버가 `SKIPPED`로 건너뛴다(반려한 날 이후의 종료일을 `expiredAt`으로 보내면 새 근거로 보고 받는다).

## 최종 보고 형식
1. 요약: 점검 N개 → 만료 / 사용 가능 / 불확실 개수, 제안 건수, 관리자 승인 대기 총 건수(스크립트가 출력한다)
2. 만료 제안한 쿠폰 표 (게임 / 코드 / 제안한 만료일 / 근거 / 출처)
3. 불확실한 쿠폰 표 (게임 / 코드 / 이유 / 재검증에 쓴 검색어 수). 관리자가 직접 확인할 목록
   - 재검증으로 판정이 바뀐 쿠폰 수도 함께 적는다 (예: `불확실 23 → 재검증 후 확정 15, 남은 불확실 8`)
4. 사용 가능 확인된 쿠폰은 게임별 개수만

## 주의
- 관리자 API(`/api/admin/**`)는 호출하지 않는다. 쓰기 요청은 스크립트를 통한 `/api/ai/**` 호출만 한다.
- 운영 API에 시험 요청을 보내지 않는다. 테스트는 `--dry`로만 한다.
- 실제로 게임에 코드를 입력해 보는 방식은 쓰지 않는다(계정 로그인이 필요하고 계정당 1회 소모).
- 프로젝트 코드는 수정하지 않는다.
