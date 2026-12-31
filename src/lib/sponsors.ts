export interface NativeSponsorCreative {
  slug: string
  name: string
  monogram: string
  domainLabel: string
  copy: string
  ctaLabel: string
  targetUrl: string
}

export interface NativeSponsorBooking extends NativeSponsorCreative {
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

export const SPONSOR_PREVIEW_DRAFTS: NativeSponsorCreative[] = [
  {
    slug: 'ngrok',
    name: 'ngrok',
    monogram: 'ng',
    domainLabel: 'ngrok.com/mcp',
    copy: 'Run ngrok setup ai-agents to wire tunnels, webhook verification, MCP gateways, and isolated sandbox endpoints straight into Claude Code.',
    ctaLabel: 'Get started',
    targetUrl: 'https://ngrok.com/mcp?utm_source=claudemod',
  },
  {
    slug: 'example-repo',
    name: 'anthropics/claude-code',
    monogram: 'CC',
    domainLabel: 'github.com/anthropics/claude-code',
    copy: 'Agentic coding tool that lives in your terminal, understands your codebase, and helps you ship faster through natural language commands.',
    ctaLabel: 'View on GitHub',
    targetUrl: 'https://github.com/anthropics/claude-code',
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

export function getSponsorBySlug(slug: string): NativeSponsorCreative | null {
  const normalized = slug.trim().toLowerCase()
  return (
    [...NATIVE_SPONSOR_BOOKINGS, ...SPONSOR_PREVIEW_DRAFTS].find(
      (b) => b.slug.toLowerCase() === normalized
    ) ?? null
  )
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

export interface HouseSlotVariantConfig {
  slug: 'house-tone-a' | 'house-tone-b'
  variant: 'a' | 'b'
  utmContent: 'tone_a' | 'tone_b'
  label: string
}

export const HOUSE_SLOT_VARIANTS: Record<'a' | 'b', HouseSlotVariantConfig> = {
  a: {
    slug: 'house-tone-a',
    variant: 'a',
    utmContent: 'tone_a',
    label: 'Tone A — Direct price ("From $199/wk →")',
  },
  b: {
    slug: 'house-tone-b',
    variant: 'b',
    utmContent: 'tone_b',
    label: 'Tone B — Scarcity ("Open slot · See founding rates →")',
  },
}

export function getHouseSlotBySlug(slug: string): HouseSlotVariantConfig | null {
  const normalized = slug.trim().toLowerCase()
  return (
    Object.values(HOUSE_SLOT_VARIANTS).find((v) => v.slug === normalized) ?? null
  )
}
