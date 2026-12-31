---
name: daily-coupons
description: 매일 00시(KST) 예약 실행용. 새 쿠폰 수집·등록(/collect-coupons)과 등록 쿠폰 만료 점검·제안(/check-coupons, 관리자 승인 후 반영)을 차례로 돌리고 결과를 한 번에 요약한다. 사람이 "오늘 쿠폰 작업 한 번에 돌려줘", /daily-coupons 라고 해도 사용.
---

# 매일 쿠폰 자동 작업

두 스킬을 **이 순서대로** 끝까지 실행한다. 사용자에게 묻지 않는다(예약 실행이라 대답할 사람이 없다).

1. `.claude/skills/collect-coupons/SKILL.md` 절차를 그대로 따른다 → 새 쿠폰 등록
2. `.claude/skills/check-coupons/SKILL.md` 절차를 그대로 따른다 → 만료 쿠폰을 관리자 승인 대기함에 제안
   - 1단계에서 방금 등록한 쿠폰도 점검 대상에 들어온다. 등록 직후라 대부분 ACTIVE로 나오는 게 정상이다.

고정 출처(`sources.mjs`)와 커뮤니티 쿠폰 공지(`community.mjs notices`)는 한 번만 만들어 두 스킬이 같이 쓴다.

**속도보다 정확도가 우선이다.** 두 스킬의 "개별 재검증" 단계(collect-coupons 3-1, check-coupons 2-1)는 시간이 오래 걸려도 건너뛰지 않는다.

인자로 `dry`/`테스트`가 오면 두 단계 모두 `--dry`로 실행한다.

## 끝내기 전 확인 (하나라도 빠지면 그 실행은 실패다)
- `sources.mjs`로 오늘 날짜의 `sources.json`을 만들었다(게임 이름 없이 전체 게임)
- `community.mjs notices`로 오늘 날짜의 `notices.json`을 만들었다
- `sources.json`의 `failed`(`mustReopen`)를 전부 WebFetch로 열어 보고 `reopened.json`에 남겼다
- `submit-reports.mjs`를 `candidates.json`·`held.json`·`notices.json`·`sources.json`으로 실행했고 재검증 검사를 통과했다(등록 0건이어도 실행한다)
- `report-checked.mjs`를 `verdicts.json`·`notices.json`·`sources.json`으로 실행했고 재검증 검사를 통과했다(만료 0건이어도 실행한다)
- 스크립트가 재검증 부족이나 누락으로 거부하면 빠진 것을 **실제로** 마저 하고 다시 실행한다. 통과하려고 하지 않은 검색이나 열람을 기록하지 않는다. `report-checked.mjs`가 일부만 제안하고 종료 코드 1로 끝난 것도 실패다. 끝내 못 하면 최종 보고의 한 줄 요약과 **푸시 알림 둘 다 맨 앞에** `실패:`를 붙이고 이유를 적는다. 일부만 하고 "완료"라고 쓰지 않는다
- 시간이 오래 걸린다는 이유로 중간에 끝내지 않는다

## 시작 전 확인
- `AI_BOT_KEY` 환경변수가 없으면(dry가 아닐 때) 검색을 시작하지 말고, "AI_BOT_KEY가 설정되지 않아 실행하지 않음"이라고 보고하고 끝낸다.
- 날짜는 한국 시간 기준이다. 검색어의 "현재 년월"도 KST로 정한다(예약 실행 환경은 UTC).

## 최종 보고 (한 번에)
1. 한 줄 요약: `새 쿠폰 N건 등록 / 만료 제안 M건 (승인 대기 총 P건) / 불확실 K건 (재검증 전 X건)`
   - P는 `report-checked.mjs`가 출력한 "관리자 승인 대기 총"이다. 1건 이상이면 **푸시 알림에도** `승인 대기 P건`을 넣고 https://redeeme.cc/admin/coupon-issue-reports 에서 확인하라고 적는다
2. 등록한 쿠폰 표 (collect-coupons 보고 형식)
3. 만료 제안한 쿠폰 표 (check-coupons 보고 형식)
4. 불확실(UNKNOWN) 쿠폰 표: 관리자가 직접 볼 목록
5. 실패한 요청이 있으면 상태 코드와 함께 맨 위에 따로 적는다. 고정 출처나 커뮤니티를 못 읽었으면(403/429 등) 어느 사이트인지도 적는다. 막힌 것을 "공지 없음"으로 쓰지 않는다
