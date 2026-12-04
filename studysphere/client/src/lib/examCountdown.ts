export function getExamCountdown(isoDate: string, timeZone: string) {
  const nowKey = new Intl.DateTimeFormat('en-CA', { timeZone }).format(new Date());
  const examKey = new Intl.DateTimeFormat('en-CA', { timeZone }).format(new Date(isoDate));
  const [ny = 1970, nm = 1, nd = 1] = nowKey.split('-').map(Number);
  const [ey = 1970, em = 1, ed = 1] = examKey.split('-').map(Number);
  const diffDays = Math.round(
    (Date.UTC(ey, em - 1, ed) - Date.UTC(ny, nm - 1, nd)) / 86_400_000,
  );
  if (diffDays < 0) return { label: 'Completed', variant: 'secondary' as const, isPast: true };
  if (diffDays === 0) return { label: 'Today', variant: 'destructive' as const, isPast: false };
  if (diffDays === 1) return { label: '1 day left', variant: 'destructive' as const, isPast: false };
  if (diffDays <= 3) {
    return { label: `${diffDays} days left`, variant: 'destructive' as const, isPast: false };
  }
  if (diffDays <= 10) {
    return { label: `${diffDays} days left`, variant: 'warning' as const, isPast: false };
  }
  return { label: `${diffDays} days left`, variant: 'info' as const, isPast: false };
}
