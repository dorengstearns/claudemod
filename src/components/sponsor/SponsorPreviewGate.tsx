'use client'

import { useSyncExternalStore } from 'react'
import { useSearchParams } from 'next/navigation'
import { ArrowRight } from 'lucide-react'
import { NativeSponsorSlot } from '@/components/sponsor/NativeSponsorSlot'
import { getSponsorBySlug, HOUSE_SLOT_VARIANTS } from '@/lib/sponsors'

const STORAGE_KEY = 'cm_house_ab_v1'
let cachedVariant: 'a' | 'b' | null = null

const emptySubscribe = () => () => {}

function getClientVariantSnapshot(): 'a' | 'b' | null {
  if (cachedVariant) return cachedVariant
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY)
    if (stored === 'a' || stored === 'b') {
      cachedVariant = stored
      return cachedVariant
    }
    const assigned: 'a' | 'b' = Math.random() < 0.5 ? 'a' : 'b'
    window.localStorage.setItem(STORAGE_KEY, assigned)
    cachedVariant = assigned
    return assigned
  } catch {
    cachedVariant = Math.random() < 0.5 ? 'a' : 'b'
    return cachedVariant
  }
}

function getServerVariantSnapshot(): 'a' | 'b' | null {
  return null
}

export function SponsorPreviewGate({
  hasActiveServerSponsor,
  placement = 'home',
  wrapperClassName,
}: {
  hasActiveServerSponsor: boolean
  placement?: 'home' | 'browse'
  wrapperClassName?: string
}) {
  const searchParams = useSearchParams()
  const clientVariant = useSyncExternalStore(
    emptySubscribe,
    getClientVariantSnapshot,
    getServerVariantSnapshot
  )

  if (hasActiveServerSponsor) return null

  const previewSlug = searchParams.get('preview_sponsor')
  if (previewSlug) {
    const sponsor = getSponsorBySlug(previewSlug)
    if (sponsor) {
      return (
        <div className={wrapperClassName}>
          <NativeSponsorSlot sponsor={sponsor} placement="admin_preview" />
        </div>
      )
    }
  }

  const rawPreviewHouse = searchParams.get('preview_house')?.trim().toLowerCase()
  const forcedHouseVariant: 'a' | 'b' | null =
    rawPreviewHouse === 'a' || rawPreviewHouse === 'b' ? rawPreviewHouse : null

  const activeVariant = forcedHouseVariant ?? clientVariant
  if (!activeVariant) {
    return (
      <div className={wrapperClassName}>
        <div
          className="min-h-[42px] rounded-lg border border-dashed border-border/50 bg-muted/15"
          aria-hidden="true"
        />
      </div>
    )
  }

  const variantConfig = HOUSE_SLOT_VARIANTS[activeVariant]
  const effectivePlacement = forcedHouseVariant ? 'admin_preview' : placement

  return (
    <div className={wrapperClassName}>
      <a
        href={`/go/${variantConfig.slug}?from=${effectivePlacement}`}
        className="group flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-4 min-h-[42px] rounded-lg border border-dashed border-border/70 bg-muted/20 hover:bg-muted/40 hover:border-emerald-500/40 transition-colors px-3.5 py-2"
      >
        {activeVariant === 'a' ? (
          <>
            <div className="flex items-center gap-2.5 min-w-0 flex-wrap sm:flex-nowrap">
              <span className="shrink-0 text-[10px] font-mono font-medium uppercase tracking-wider text-emerald-700 dark:text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-1.5 py-0.5 rounded leading-none">
                Sponsor
              </span>
              <p className="text-xs sm:text-[13px] text-muted-foreground leading-snug">
                <strong className="font-medium text-foreground">
                  Building for Claude Code or MCP?
                </strong>{' '}
                Put a native HTML card right here in front of 44,000+ monthly developers.
              </p>
            </div>
            <span className="shrink-0 inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400 group-hover:translate-x-0.5 transition-transform whitespace-nowrap self-end sm:self-auto">
              From $199/wk
              <ArrowRight className="h-3 w-3" aria-hidden="true" />
            </span>
          </>
        ) : (
          <>
            <div className="flex items-center gap-2.5 min-w-0 flex-wrap sm:flex-nowrap">
              <span className="shrink-0 text-[10px] font-mono font-medium uppercase tracking-wider text-emerald-700 dark:text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-1.5 py-0.5 rounded leading-none">
                Open slot
              </span>
              <p className="text-xs sm:text-[13px] text-muted-foreground leading-snug">
                <strong className="font-medium text-foreground">Sponsor ClaudeMod</strong> — reach
                44,000+ monthly Claude Code builders in this exact spot (1-of-1, static HTML).
              </p>
            </div>
            <span className="shrink-0 inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400 group-hover:translate-x-0.5 transition-transform whitespace-nowrap self-end sm:self-auto">
              See founding rates
              <ArrowRight className="h-3 w-3" aria-hidden="true" />
            </span>
          </>
        )}
      </a>
    </div>
  )
}
