// KST(UTC+9) 분 단위 ISO 문자열. 기록과 ROADMAP에 같은 형식을 쓴다.
export function nowKst(date = new Date()) {
  const k = new Date(date.getTime() + 9 * 3600 * 1000);
  return k.toISOString().slice(0, 16) + '+09:00';
}
