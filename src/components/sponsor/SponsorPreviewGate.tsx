'use client'

import { useSearchParams } from 'next/navigation'
import { NativeSponsorSlot } from '@/components/sponsor/NativeSponsorSlot'
import { getSponsorBySlug } from '@/lib/sponsors'

export function SponsorPreviewGate({
  hasActiveServerSponsor,
  wrapperClassName,
}: {
  hasActiveServerSponsor: boolean
  wrapperClassName?: string
}) {
  const searchParams = useSearchParams()
  if (hasActiveServerSponsor) return null
  const previewSlug = searchParams.get('preview_sponsor')
  if (!previewSlug) return null
  const sponsor = getSponsorBySlug(previewSlug)
  if (!sponsor) return null

  return (
    <div className={wrapperClassName}>
      <NativeSponsorSlot sponsor={sponsor} placement="admin_preview" />
    </div>
  )
}
