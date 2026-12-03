/**
 * Integer-paise fee splitting (FR-GRP-06).
 * Example: 10000 paise / 3 -> [3334, 3333, 3333]; sum strictly equals original fee.
 */
export function splitIntegerPaise(totalPaise: number, count: number): number[] {
  if (count <= 0) return [];
  const safeTotal = Math.max(0, Math.round(totalPaise));
  const base = Math.floor(safeTotal / count);
  const remainder = safeTotal % count;
  return Array.from({ length: count }, (_, idx) => (idx < remainder ? base + 1 : base));
}

export function formatPaise(paise: number): string {
  const safe = Math.round(paise);
  if (safe % 100 === 0) {
    return `₹${safe / 100}`;
  }
  return `₹${(safe / 100).toFixed(2)}`;
}

export function formatIstTime(utcMs: number): string {
  return (
    new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).format(new Date(utcMs)) + ' IST'
  );
}

export function formatIstDateTime(utcMs: number): string {
  return (
    new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      month: 'short',
      day: '2-digit',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).format(new Date(utcMs)) + ' IST'
  );
}

export function formatCountdown(deadlineUtcMs: number, nowMs: number): string {
  const diffSec = Math.max(0, Math.floor((deadlineUtcMs - nowMs) / 1000));
  if (diffSec === 0) return 'Closed';
  const mins = Math.floor(diffSec / 60);
  const secs = diffSec % 60;
  if (mins >= 1) {
    return `${mins}m ${String(secs).padStart(2, '0')}s`;
  }
  return `${secs}s`;
}

export function generateRequestId(): string {
  return 'req_' + Math.random().toString(36).slice(2, 8);
}
