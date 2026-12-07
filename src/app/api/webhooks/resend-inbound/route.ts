import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'
import { Resend } from 'resend'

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

function extractSenderLabel(fromHeader: string): string {
  const cleaned = fromHeader.replace(/[\r\n]/g, ' ').trim()
  const match = cleaned.match(/^(.*)<[^>]+>$/)
  const rawName = match?.[1]?.trim().replace(/^["']|["']$/g, '')
  const candidate = rawName || extractEmailAddress(cleaned) || 'Sender'
  return candidate.replace(/["<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 60) || 'Sender'
}

function injectHtmlBanner(originalHtml: string | null, originalText: string | null, bannerHtml: string): string {
  if (!originalHtml) {
    const escapedText = escapeHtml(originalText || '')
    return `${bannerHtml}<pre style="margin:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:14px;line-height:1.6;white-space:pre-wrap;word-break:break-word;">${escapedText}</pre>`
  }
  const bodyMatch = originalHtml.match(/<body[^>]*>/i)
  if (bodyMatch && bodyMatch.index !== undefined) {
    const insertAt = bodyMatch.index + bodyMatch[0].length
    return `${originalHtml.slice(0, insertAt)}${bannerHtml}${originalHtml.slice(insertAt)}`
  }
  return `${bannerHtml}${originalHtml}`
}

/**
 * Resend Inbound Receiving Webhook (`email.received`).
 * Verifies the Svix webhook signature and forwards incoming emails to
 * FORWARD_INBOUND_TO while preserving original Reply-To and sender metadata.
 */
export async function POST(request: NextRequest) {
  const inboundApiKey = process.env.RESEND_INBOUND_API_KEY?.trim() || process.env.RESEND_API_KEY?.trim()
  const sendApiKey = process.env.RESEND_API_KEY?.trim() || inboundApiKey
  const webhookSecret = process.env.RESEND_WEBHOOK_SECRET?.trim()
  const forwardTo = process.env.FORWARD_INBOUND_TO?.trim()
  const fromAddress = process.env.RESEND_FROM_EMAIL?.trim() || 'ClaudeMod <hello@claudemod.com>'
  const bareFromEmail = extractEmailAddress(fromAddress) || 'hello@claudemod.com'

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

  if (event.type !== 'email.received' || !event.data?.email_id) {
    return NextResponse.json({ received: true })
  }

  // Loop protection: never re-forward emails already sent from our forwarding identity
  const eventSenderLower = (event.data.from ?? '').toLowerCase()
  if (
    eventSenderLower.includes(`via claudemod <${bareFromEmail.toLowerCase()}>`) ||
    (eventSenderLower.includes(bareFromEmail.toLowerCase()) && eventSenderLower.includes(forwardTo.toLowerCase()))
  ) {
    return NextResponse.json({ skipped: 'loop_guard' })
  }

  const { data: received, error: getErr } = await inboundResend.emails.receiving.get(event.data.email_id)

  if (getErr || !received) {
    console.warn('[resend-inbound] receiving.get failed, falling back to raw forward:', getErr)
    const { data, error } = await inboundResend.emails.receiving.forward({
      emailId: event.data.email_id,
      to: forwardTo,
      from: fromAddress,
    })
    if (error) {
      console.error('[resend-inbound] fallback forward error:', error)
      return NextResponse.json({ error: error.message }, { status: 500 })
    }
    return NextResponse.json({ forwarded: true, fallback: true, id: data?.id })
  }

  const originalFrom = received.from || event.data.from || 'unknown'
  const originalFromLower = originalFrom.toLowerCase()
  if (
    originalFromLower.includes(`via claudemod <${bareFromEmail.toLowerCase()}>`) ||
    (originalFromLower.includes(bareFromEmail.toLowerCase()) && originalFromLower.includes(forwardTo.toLowerCase()))
  ) {
    return NextResponse.json({ skipped: 'loop_guard' })
  }

  const originalTo = (received.to && received.to.length > 0 ? received.to : event.data.to) ?? [bareFromEmail]
  const replyToList = received.reply_to && received.reply_to.length > 0 ? received.reply_to : [originalFrom]
  const showReplyTo =
    replyToList.map((r) => extractEmailAddress(r).toLowerCase()).join(',') !==
    extractEmailAddress(originalFrom).toLowerCase()

  const senderLabel = extractSenderLabel(originalFrom)
  const fromHeader = `"${senderLabel} via ClaudeMod" <${bareFromEmail}>`
  const subject = received.subject || event.data.subject || '(no subject)'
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

  const html = injectHtmlBanner(received.html, received.text, bannerHtml)
  const text = `${textHeaderLines.join('\n')}${received.text || ''}`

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
