import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'
import { Resend } from 'resend'
import { createServiceClient } from '@/lib/supabase/service'

export const dynamic = 'force-dynamic'

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function extractEmailAddress(header: string): string {
  const match = header.match(/<([^>]+)>/)
  return (match ? match[1] : header).trim()
}

function htmlToPlainText(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|tr|li|h[1-6])>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\r\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, 20_000)
}

function isAllowedRecipient(recipients: string[], allowlist: Set<string>): boolean {
  return recipients.some((addr) => allowlist.has(extractEmailAddress(addr).toLowerCase()))
}

/**
 * Resend Webhook Handler (`email.received`, `email.bounced`, `email.complained`).
 * - Verifies Svix webhook signatures.
 * - Auto-suppresses hard/permanent bounces and spam complaints in `newsletter_subscribers`.
 * - Forwards ONLY emails addressed to allowlisted recipients (default: `hello@claudemod.com`)
 *   as safe plain text with a fixed `From` display name and preserved `Reply-To`.
 */
export async function POST(request: NextRequest) {
  const inboundApiKey = process.env.RESEND_INBOUND_API_KEY?.trim() || process.env.RESEND_API_KEY?.trim()
  const sendApiKey = process.env.RESEND_API_KEY?.trim() || inboundApiKey
  const webhookSecret = process.env.RESEND_WEBHOOK_SECRET?.trim()
  const forwardTo = process.env.FORWARD_INBOUND_TO?.trim()
  const fromAddress = process.env.RESEND_FROM_EMAIL?.trim() || 'ClaudeMod <hello@claudemod.com>'
  const bareFromEmail = extractEmailAddress(fromAddress) || 'hello@claudemod.com'
  const allowedRecipients = new Set(
    (process.env.ALLOWED_INBOUND_RECIPIENTS || bareFromEmail)
      .split(',')
      .map((addr) => extractEmailAddress(addr).toLowerCase())
      .filter(Boolean)
  )

  if (!inboundApiKey || !sendApiKey || !webhookSecret || !forwardTo) {
    console.warn('[resend-inbound] Missing RESEND_API_KEY / RESEND_WEBHOOK_SECRET / FORWARD_INBOUND_TO')
    return NextResponse.json({ error: 'Inbound forwarding not configured' }, { status: 500 })
  }

  const inboundResend = new Resend(inboundApiKey)
  const sendResend = sendApiKey === inboundApiKey ? inboundResend : new Resend(sendApiKey)
  const payload = await request.text()

  let event: {
    type?: string
    data?: {
      email_id?: string
      from?: string
      to?: string[]
      subject?: string
      bounce?: {
        type?: string
        subType?: string
        message?: string
      }
    }
  }

  try {
    event = inboundResend.webhooks.verify({
      payload,
      headers: {
        id: request.headers.get('svix-id') ?? '',
        timestamp: request.headers.get('svix-timestamp') ?? '',
        signature: request.headers.get('svix-signature') ?? '',
      },
      webhookSecret,
    }) as typeof event
  } catch {
    return NextResponse.json({ error: 'Invalid webhook signature' }, { status: 400 })
  }

  // Handle outbound bounce & spam complaint events for automatic list hygiene
  if (event.type === 'email.bounced' || event.type === 'email.complained') {
    if (event.type === 'email.bounced') {
      const bounceType = event.data?.bounce?.type ?? ''
      if (bounceType && !/permanent|hard|suppressed/i.test(bounceType)) {
        return NextResponse.json({ received: true, skipped: 'transient_bounce' })
      }
    }

    const internalAddresses = new Set(
      [
        extractEmailAddress(forwardTo).toLowerCase(),
        bareFromEmail.toLowerCase(),
        extractEmailAddress(process.env.ADMIN_BCC_EMAIL || '').toLowerCase(),
      ].filter(Boolean)
    )

    const targets = Array.from(
      new Set(
        (event.data?.to ?? [])
          .map((r) => extractEmailAddress(r).toLowerCase())
          .filter((addr) => addr && !internalAddresses.has(addr))
      )
    )

    if (targets.length === 0) {
      return NextResponse.json({ received: true, skipped: 'no_external_recipients' })
    }

    const supabase = createServiceClient()
    const { error: suppressErr } = await supabase
      .from('newsletter_subscribers')
      .update({
        status: 'unsubscribed',
        unsubscribed_at: new Date().toISOString(),
      })
      .in('email', targets)
      .eq('status', 'active')

    if (suppressErr) {
      console.error('[resend-inbound] auto-suppress error:', suppressErr)
      return NextResponse.json({ error: suppressErr.message }, { status: 500 })
    }

    console.info('[resend-inbound] auto-suppressed', event.type, targets)
    return NextResponse.json({ suppressed: targets.length, type: event.type })
  }

  if (event.type !== 'email.received' || !event.data?.email_id) {
    return NextResponse.json({ received: true })
  }

  // Strict allowlist pre-check before calling receiving.get
  if (
    Array.isArray(event.data.to) &&
    event.data.to.length > 0 &&
    !isAllowedRecipient(event.data.to, allowedRecipients)
  ) {
    console.info('[resend-inbound] dropped unlisted recipient:', event.data.to)
    return NextResponse.json({ skipped: 'unlisted_recipient' })
  }

  // Loop protection: never re-forward emails already sent from our forwarding identity
  const eventSenderLower = (event.data.from ?? '').toLowerCase()
  if (
    eventSenderLower.includes(`via claudemod <${bareFromEmail.toLowerCase()}>`) ||
    eventSenderLower.includes(`claudemod inbox <${bareFromEmail.toLowerCase()}>`) ||
    (eventSenderLower.includes(bareFromEmail.toLowerCase()) && eventSenderLower.includes(forwardTo.toLowerCase()))
  ) {
    return NextResponse.json({ skipped: 'loop_guard' })
  }

  const { data: received, error: getErr } = await inboundResend.emails.receiving.get(event.data.email_id)

  if (getErr || !received) {
    console.warn('[resend-inbound] receiving.get failed (no raw forward fallback):', getErr)
    return NextResponse.json({ error: 'Failed to fetch inbound email' }, { status: 502 })
  }

  const originalFrom = received.from || event.data.from || 'unknown'
  const originalFromLower = originalFrom.toLowerCase()
  if (
    originalFromLower.includes(`via claudemod <${bareFromEmail.toLowerCase()}>`) ||
    originalFromLower.includes(`claudemod inbox <${bareFromEmail.toLowerCase()}>`) ||
    (originalFromLower.includes(bareFromEmail.toLowerCase()) && originalFromLower.includes(forwardTo.toLowerCase()))
  ) {
    return NextResponse.json({ skipped: 'loop_guard' })
  }

  const originalTo = (received.to && received.to.length > 0 ? received.to : event.data.to) ?? []
  if (!isAllowedRecipient(originalTo, allowedRecipients)) {
    console.info('[resend-inbound] dropped unlisted recipient (post-fetch):', originalTo)
    return NextResponse.json({ skipped: 'unlisted_recipient' })
  }

  const replyToList = received.reply_to && received.reply_to.length > 0 ? received.reply_to : [originalFrom]
  const showReplyTo =
    replyToList.map((r) => extractEmailAddress(r).toLowerCase()).join(',') !==
    extractEmailAddress(originalFrom).toLowerCase()

  const fromHeader = `ClaudeMod Inbox <${bareFromEmail}>`
  const rawSubject = (received.subject || event.data.subject || '(no subject)').replace(/[\r\n]+/g, ' ').trim()
  const subject = rawSubject.startsWith('[ClaudeMod Inbox]') ? rawSubject : `[ClaudeMod Inbox] ${rawSubject}`
  const attachments = received.attachments ?? []
  const attachmentNames = attachments.map((a) => a.filename || 'unnamed').filter(Boolean)

  const bannerHtml = `
    <div style="margin:0 0 16px 0;padding:10px 12px;background-color:#f4f4f5;border:1px solid #e4e4e7;border-radius:6px;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;font-size:12px;line-height:1.5;color:#27272a;">
      <div><strong style="color:#18181b;">From:</strong> ${escapeHtml(originalFrom)}</div>
      ${showReplyTo ? `<div><strong style="color:#18181b;">Reply-To:</strong> ${escapeHtml(replyToList.join(', '))}</div>` : ''}
      <div><strong style="color:#18181b;">To:</strong> ${escapeHtml(originalTo.join(', '))}</div>
      ${
        attachments.length > 0
          ? `<div><strong style="color:#18181b;">Attachments (${attachments.length}):</strong> ${escapeHtml(attachmentNames.join(', '))} (view in Resend Receiving)</div>`
          : ''
      }
    </div>`

  const textHeaderLines = [
    `From: ${originalFrom}`,
    ...(showReplyTo ? [`Reply-To: ${replyToList.join(', ')}`] : []),
    `To: ${originalTo.join(', ')}`,
    ...(attachments.length > 0
      ? [`Attachments (${attachments.length}): ${attachmentNames.join(', ')} (view in Resend Receiving)`]
      : []),
    '---',
    '',
  ]

  // Forward clean plain text only — never re-send raw third-party HTML phishing payloads
  const bodyText = (received.text?.trim() || htmlToPlainText(received.html || '')).slice(0, 20_000)
  const html = `${bannerHtml}<pre style="margin:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:14px;line-height:1.6;white-space:pre-wrap;word-break:break-word;">${escapeHtml(bodyText)}</pre>`
  const text = `${textHeaderLines.join('\n')}${bodyText}`

  const { data, error } = await sendResend.emails.send(
    {
      from: fromHeader,
      to: forwardTo,
      replyTo: replyToList,
      subject,
      html,
      text,
    },
    { idempotencyKey: `inbound-fwd-${event.data.email_id}` }
  )

  if (error) {
    console.error('[resend-inbound] send forward error:', error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  console.info('[resend-inbound] forwarded email', event.data.email_id, 'from', originalFrom, '-> id:', data?.id)
  return NextResponse.json({ forwarded: true, id: data?.id })
}
