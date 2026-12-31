import crypto from 'node:crypto'
import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import { getHouseSlotBySlug, getSponsorBySlug } from '@/lib/sponsors'

export const dynamic = 'force-dynamic'

const ALLOWED_PLACEMENTS = new Set(['home', 'browse', 'admin_preview', 'digest'])
const DIGEST_ISSUE_RE = /^digest-\d{4}-\d{2}-\d{2}$/

function resolvePlacement(rawFrom: string): string {
  if (ALLOWED_PLACEMENTS.has(rawFrom)) return rawFrom
  if (DIGEST_ISSUE_RE.test(rawFrom)) return rawFrom
  return 'site'
}
const BOT_UA_RE =
  /bot|crawler|spider|slurp|curl|wget|python-requests|go-http-client|headless|facebookexternalhit|twitterbot|linkedinbot|slackbot|discordbot|whatsapp|telegrambot/i

function getClientIp(request: NextRequest): string {
  const forwarded = request.headers.get('x-forwarded-for')
  if (forwarded) return forwarded.split(',')[0].trim()
  return request.headers.get('x-real-ip')?.trim() || 'unknown'
}

function isPrefetchRequest(request: NextRequest): boolean {
  const headerValues = [
    request.headers.get('purpose'),
    request.headers.get('sec-purpose'),
    request.headers.get('next-router-prefetch'),
    request.headers.get('x-moz'),
  ]
  return headerValues.some((v) => v && /prefetch|preview/i.test(v))
}

function redirectWithHeaders(url: string | URL): NextResponse {
  const res = NextResponse.redirect(url, 302)
  res.headers.set('Cache-Control', 'private, no-store, no-cache, must-revalidate')
  res.headers.set('X-Robots-Tag', 'noindex, nofollow')
  res.headers.set('Referrer-Policy', 'origin')
  return res
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params
  const sponsor = getSponsorBySlug(slug)
  const houseSlot = sponsor ? null : getHouseSlotBySlug(slug)
  if (!sponsor && !houseSlot) {
    return redirectWithHeaders(new URL('/', request.url))
  }

  const rawFrom = request.nextUrl.searchParams.get('from')?.trim().toLowerCase() ?? ''
  const placement = resolvePlacement(rawFrom)
  const isNonCountingPreview =
    placement === 'admin_preview' || request.nextUrl.searchParams.get('preview') === '1'

  const targetUrl = sponsor
    ? sponsor.targetUrl
    : (() => {
        const u = new URL('/sponsor', request.url)
        u.searchParams.set('utm_source', 'house_slot')
        u.searchParams.set('utm_campaign', placement)
        u.searchParams.set('utm_content', houseSlot!.utmContent)
        return u
      })()

  if (isPrefetchRequest(request) || isNonCountingPreview) {
    return redirectWithHeaders(targetUrl)
  }

  const ua = request.headers.get('user-agent')?.trim() ?? ''
  const isBot = !ua || BOT_UA_RE.test(ua)
  const ip = getClientIp(request)
  const visitorHash = crypto
    .createHash('sha256')
    .update(`${ip}|${ua}|claudemod-click-v1`)
    .digest('hex')
    .slice(0, 24)
  const referer = (request.headers.get('referer') ?? '').slice(0, 500) || null

  try {
    const supabase = createServiceClient()
    const { error } = await supabase.from('sponsor_clicks').insert({
      sponsor_slug: sponsor ? sponsor.slug : houseSlot!.slug,
      placement,
      visitor_hash: visitorHash,
      is_bot: isBot,
      user_agent: ua.slice(0, 300) || null,
      referer,
    })
    if (error) {
      console.error('[go] click insert error:', error)
    }
  } catch (err) {
    console.error('[go] click log failed:', err)
  }

  return redirectWithHeaders(targetUrl)
}
