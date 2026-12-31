// 서버는 시각을 UTC로 저장하고 시간대 표시 없이 보낸다("2026-12-30T15:05:51").
// 그대로 new Date()에 넣으면 한국 시간으로 읽혀 9시간 어긋나므로 UTC임을 붙여서 읽는다.
export const parseServerTime = (value: string): Date =>
  new Date(/(Z|[+-]\d{2}:\d{2})$/.test(value) ? value : `${value}Z`);
