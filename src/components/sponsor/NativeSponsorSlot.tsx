import { ArrowRight } from 'lucide-react'
import type { NativeSponsorCreative } from '@/lib/sponsors'
import { cn } from '@/lib/utils'

interface NativeSponsorSlotProps {
  sponsor: NativeSponsorCreative | null
  placement: 'home' | 'browse' | 'admin_preview'
  className?: string
}

/**
 * Pure Server Component native card styled to match the directory aesthetic.
 * Uses standard Tailwind utility classes only (no `.ad-*` / `.sponsor-*` classes)
 * and a plain `<a>` tag (not Next.js `<Link>`) so viewport prefetching never
 * triggers false outbound click counts.
 */
export function NativeSponsorSlot({ sponsor, placement, className }: NativeSponsorSlotProps) {
  if (!sponsor) return null

  return (
    <a
      href={`/go/${sponsor.slug}?from=${placement}`}
      target="_blank"
      rel="noopener noreferrer sponsored"
      className={cn(
        'group block rounded-xl border border-emerald-500/30 bg-card hover:border-emerald-500/60 transition-colors px-4 py-3.5 shadow-2xs',
        className
      )}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <div className="h-8 w-8 rounded-lg bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-center text-xs font-mono font-semibold text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5 sm:mt-0">
            {sponsor.monogram}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-semibold text-sm text-foreground">{sponsor.name}</span>
              <span className="text-xs font-mono text-muted-foreground">{sponsor.domainLabel}</span>
              <span className="text-[10px] font-mono text-muted-foreground border border-border/70 px-1.5 py-0.5 rounded leading-none">
                Sponsored
              </span>
            </div>
            <p className="text-sm text-muted-foreground leading-snug mt-0.5">{sponsor.copy}</p>
          </div>
        </div>

        <div className="shrink-0 flex items-center justify-end sm:pl-2">
          <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400 group-hover:translate-x-0.5 transition-transform inline-flex items-center gap-1 whitespace-nowrap">
            {sponsor.ctaLabel}
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
        </div>
      </div>
    </a>
  )
}
