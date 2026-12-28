export interface KritiItineraryItem {
  id: string;
  title: string;
  /** ISO timestamp with timezone offset, e.g. '2027-01-08T10:00:00+05:30'. */
  startIso: string;
  endIso: string;
  venue?: string;
}

/**
 * Live KRITI itinerary schedule synced against the delegate's clock.
 * Populate with official session entries once finalized; returns '---' when empty or idle.
 */
export const KRITI_ITINERARY: readonly KritiItineraryItem[] = [];

/**
 * Return a compact live label for the Delegate Card's LIVE NOW slot:
 * - Single active session: its title
 * - Multiple overlapping sessions: "<first title> · +N"
 * - Nothing active right now: "---"
 */
export function getCurrentlyHappeningLabel(
  nowMs: number,
  items: readonly KritiItineraryItem[] = KRITI_ITINERARY
): string {
  const active = items.filter((item) => {
    const start = Date.parse(item.startIso);
    const end = Date.parse(item.endIso);
    if (!Number.isFinite(start) || !Number.isFinite(end)) return false;
    return nowMs >= start && nowMs < end;
  });
  if (active.length === 0) return '---';
  if (active.length === 1) return active[0].title;
  return `${active[0].title} · +${active.length - 1}`;
}
