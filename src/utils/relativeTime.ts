/** The Backend sends UTC ISO, sometimes without the "Z": read it as UTC. */
const parseUtc = (iso: string): number => {
  const hasZone = /(Z|[+-]\d{2}:?\d{2})$/i.test(iso);
  return new Date(hasZone ? iso : `${iso}Z`).getTime();
};

/** "vừa xong", "5 phút trước", "2 giờ trước", "3 ngày trước", then the date. */
export const formatRelativeTime = (iso: string, now: number = Date.now()): string => {
  const t = parseUtc(iso);
  if (Number.isNaN(t)) return "";
  const seconds = Math.max(0, Math.floor((now - t) / 1000));
  if (seconds < 60) return "vừa xong";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} phút trước`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} giờ trước`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} ngày trước`;
  return new Date(t).toLocaleDateString("vi-VN");
};
