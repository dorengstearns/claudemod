import { ExternalLink, MousePointerClick, Users } from 'lucide-react'
import { NativeSponsorSlot } from '@/components/sponsor/NativeSponsorSlot'
import { Badge } from '@/components/ui/badge'
import { getBookingStatus, NATIVE_SPONSOR_BOOKINGS } from '@/lib/sponsors'

export type SponsorClickRow = {
  id: string
  sponsor_slug: string
  placement: string
  visitor_hash: string | null
  is_bot: boolean
  created_at: string
}

const STATUS_BADGE = {
  scheduled: {
    label: 'Scheduled',
    className: 'bg-sky-500/10 text-sky-700 dark:text-sky-400 border-sky-500/25',
  },
  live: {
    label: 'Live',
    className: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30',
  },
  completed: {
    label: 'Completed',
    className: 'bg-muted text-muted-foreground border-border/70',
  },
} as const

export function AdminSponsors({ clicks }: { clicks: SponsorClickRow[] }) {
  const now = new Date()

  if (NATIVE_SPONSOR_BOOKINGS.length === 0) {
    return (
      <div className="rounded-xl border border-border/60 bg-card px-6 py-12 text-center">
        <p className="text-sm text-muted-foreground">No native sponsor bookings yet.</p>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {NATIVE_SPONSOR_BOOKINGS.map((booking) => {
        const status = getBookingStatus(booking, now)
        const badge = STATUS_BADGE[status]
        const startMs = Date.parse(booking.startsAt)
        const endMs = Date.parse(booking.endsAt)

        const bookingClicks = clicks.filter((c) => c.sponsor_slug === booking.slug)
        const campaignClicks = bookingClicks.filter((c) => {
          if (c.is_bot || c.placement === 'admin_preview') return false
          const ts = Date.parse(c.created_at)
          return ts >= startMs && ts < endMs
        })

        const uniqueHashes = new Set(
          campaignClicks.map((c) => c.visitor_hash).filter((h): h is string => Boolean(h))
        )
        const homeClicks = campaignClicks.filter((c) => c.placement === 'home').length
        const browseClicks = campaignClicks.filter((c) => c.placement === 'browse').length
        const excludedPreviewCount = bookingClicks.filter((c) => c.placement === 'admin_preview').length
        const excludedBotCount = bookingClicks.filter((c) => c.is_bot && c.placement !== 'admin_preview').length
        const excludedOutsideWindowCount = bookingClicks.filter((c) => {
          if (c.is_bot || c.placement === 'admin_preview') return false
          const ts = Date.parse(c.created_at)
          return ts < startMs || ts >= endMs
        }).length

        return (
          <div
            key={booking.slug}
            className="rounded-xl border border-border/70 bg-card p-5 space-y-5 shadow-xs"
          >
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-base font-semibold text-foreground">{booking.name}</h2>
                  <Badge variant="outline" className={badge.className}>
                    {badge.label}
                  </Badge>
                  <span className="text-xs font-mono text-emerald-700 dark:text-emerald-400">
                    ${booking.pricePaidUsd} paid
                  </span>
                </div>
                <p className="text-xs text-muted-foreground">
                  {booking.dateRangeLabel} · Site-Wide Native Slot (Homepage &amp; /browse)
                </p>
                <a
                  href={booking.targetUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-mono text-muted-foreground hover:text-foreground underline underline-offset-2 break-all"
                >
                  {booking.targetUrl}
                  <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                </a>
              </div>
            </div>

            {/* Deliverable Click Report */}
            <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-border/60 rounded-lg border border-border/60 bg-background/50">
              <div className="p-4">
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground mb-1">
                  <MousePointerClick className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                  <span>Campaign Outbound Clicks</span>
                </div>
                <div className="text-2xl font-semibold tabular-nums text-foreground">
                  {campaignClicks.length.toLocaleString()}
                </div>
              </div>

              <div className="p-4">
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground mb-1">
                  <Users className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                  <span>Unique Visitors</span>
                </div>
                <div className="text-2xl font-semibold tabular-nums text-foreground">
                  {uniqueHashes.size.toLocaleString()}
                </div>
              </div>

              <div className="p-4">
                <div className="text-xs text-muted-foreground mb-1.5">Placement Split</div>
                <div className="flex items-center gap-4 text-sm tabular-nums">
                  <div>
                    <span className="font-semibold text-foreground">{homeClicks}</span>{' '}
                    <span className="text-xs text-muted-foreground">Home</span>
                  </div>
                  <div>
                    <span className="font-semibold text-foreground">{browseClicks}</span>{' '}
                    <span className="text-xs text-muted-foreground">/browse</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Card Preview */}
            <div className="space-y-2">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-muted-foreground">
                <div className="flex items-center gap-3 flex-wrap">
                  <span className="font-medium">Live card preview</span>
                  <a
                    href={`/?preview_sponsor=${booking.slug}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-400 hover:underline underline-offset-2"
                  >
                    Preview on Homepage ↗
                  </a>
                  <a
                    href={`/browse?preview_sponsor=${booking.slug}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-400 hover:underline underline-offset-2"
                  >
                    Preview on /browse ↗
                  </a>
                </div>
                <span className="font-mono text-[11px]">
                  Clicks from this preview log as admin_preview and do not count toward campaign total
                </span>
              </div>
              <NativeSponsorSlot sponsor={booking} placement="admin_preview" />
            </div>

            {/* Audit footer */}
            <div className="pt-2 border-t border-border/50 text-[11px] text-muted-foreground flex flex-wrap gap-x-4 gap-y-1">
              <span>
                Window: <code className="font-mono">{booking.startsAt}</code> →{' '}
                <code className="font-mono">{booking.endsAt}</code>
              </span>
              <span>
                Excluded: {excludedPreviewCount} preview · {excludedBotCount} bot · {excludedOutsideWindowCount}{' '}
                outside window
              </span>
            </div>
          </div>
        )
      })}
    </div>
  )
}
