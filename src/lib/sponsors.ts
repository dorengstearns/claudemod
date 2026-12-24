export interface NativeSponsorBooking {
  slug: string
  name: string
  monogram: string
  domainLabel: string
  copy: string
  ctaLabel: string
  targetUrl: string
  startsAt: string
  endsAt: string
  dateRangeLabel: string
  pricePaidUsd: number
}

export const NATIVE_SPONSOR_BOOKINGS: NativeSponsorBooking[] = [
  {
    slug: 'rocketsloth',
    name: 'Rocket Sloth',
    monogram: 'RS',
    domainLabel: 'rocketsloth.ai',
    copy: 'Vibe-coded a game, web app or tool? Add display ads with Rocket Sloth from Claude Code, Cursor or any MCP client.',
    ctaLabel: 'Get started',
    targetUrl: 'https://rocketsloth.ai/signup?src=claudemod',
    // Paired with Vercel's daily 03:00 UTC refresh-stars cron so `/` and `/browse`
    // turn ON on Jan 11 03:00 UTC (Jan 10 8:00 PM MST) and OFF on Jan 18 03:00 UTC.
    startsAt: '2027-01-11T00:00:00Z',
    endsAt: '2027-01-18T02:55:00Z',
    dateRangeLabel: 'Jan 11 – Jan 18, 2027',
    pricePaidUsd: 199,
  },
]

export function getActiveNativeSponsor(now: Date = new Date()): NativeSponsorBooking | null {
  const ts = now.getTime()
  return (
    NATIVE_SPONSOR_BOOKINGS.find((booking) => {
      const start = Date.parse(booking.startsAt)
      const end = Date.parse(booking.endsAt)
      return ts >= start && ts < end
    }) ?? null
  )
}

export function getSponsorBySlug(slug: string): NativeSponsorBooking | null {
  const normalized = slug.trim().toLowerCase()
  return NATIVE_SPONSOR_BOOKINGS.find((b) => b.slug.toLowerCase() === normalized) ?? null
}

export function getBookingStatus(
  booking: NativeSponsorBooking,
  now: Date = new Date()
): 'scheduled' | 'live' | 'completed' {
  const ts = now.getTime()
  const start = Date.parse(booking.startsAt)
  const end = Date.parse(booking.endsAt)
  if (ts < start) return 'scheduled'
  if (ts >= end) return 'completed'
  return 'live'
}
