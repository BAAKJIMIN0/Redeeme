// 한국 시간 기준 날짜(YYYY-MM-DD). daysAgo=1이면 어제
export const kstDate = (daysAgo = 0): string =>
  new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000)
    .toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' });
