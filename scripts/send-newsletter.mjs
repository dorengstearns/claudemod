#!/usr/bin/env node
/**
 * ClaudeMod Weekly newsletter sender.
 *
 * Usage:
 *   node scripts/send-newsletter.mjs --dry-run
 *   node scripts/send-newsletter.mjs --test you@example.com
 *   node scripts/send-newsletter.mjs --send
 *   node scripts/send-newsletter.mjs --send --offset 0 --limit 90
 *   node scripts/send-newsletter.mjs --issue scripts/newsletters/2026-12-14.json --test you@example.com
 */

import { execSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { createClient } = require('@supabase/supabase-js')
const { Resend } = require('resend')

const SITE_URL = 'https://www.claudemod.com'
const DEFAULT_ISSUE_PATH = 'scripts/newsletters/2026-12-28.json'
const PLACEHOLDER_TOKEN = '00000000-0000-4000-8000-000000000000'

const args = process.argv.slice(2)
const isSend = args.includes('--send')
const testIdx = args.indexOf('--test')
const testRecipient = testIdx !== -1 ? args[testIdx + 1] : null
const isDryRun = args.includes('--dry-run') || (!isSend && !testRecipient)
const issueIdx = args.indexOf('--issue')
const issueArg = issueIdx !== -1 ? args[issueIdx + 1] : DEFAULT_ISSUE_PATH
const fromIdx = args.indexOf('--from')
const fromOverride = fromIdx !== -1 ? args[fromIdx + 1] : null
const offsetIdx = args.indexOf('--offset')
const offsetRaw = offsetIdx !== -1 ? args[offsetIdx + 1] : null
const limitIdx = args.indexOf('--limit')
const limitRaw = limitIdx !== -1 ? args[limitIdx + 1] : null

if (testIdx !== -1 && (!testRecipient || testRecipient.startsWith('--'))) {
  throw new Error('--test requires an email address')
}

let offset = 0
if (offsetIdx !== -1) {
  if (!offsetRaw || offsetRaw.startsWith('--') || !/^\d+$/.test(offsetRaw)) {
    throw new Error('--offset requires a non-negative integer')
  }
  offset = Number.parseInt(offsetRaw, 10)
}

let limit = null
if (limitIdx !== -1) {
  if (!limitRaw || limitRaw.startsWith('--') || !/^\d+$/.test(limitRaw) || Number.parseInt(limitRaw, 10) <= 0) {
    throw new Error('--limit requires a positive integer')
  }
  limit = Number.parseInt(limitRaw, 10)
}

const issuePath = path.resolve(process.cwd(), issueArg)
if (!fs.existsSync(issuePath)) {
  throw new Error(`Newsletter issue file not found: ${issuePath}`)
}
const issue = JSON.parse(fs.readFileSync(issuePath, 'utf8'))
const issueSlug = path.basename(issuePath, path.extname(issuePath))

// Load .env.local
const envPath = path.resolve(process.cwd(), '.env.local')
const env = {}
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/)
    if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, '').trim()
  }
}

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL
const RESEND_API_KEY = process.env.RESEND_API_KEY || env.RESEND_API_KEY
const FROM_EMAIL = fromOverride || process.env.RESEND_FROM_EMAIL || env.RESEND_FROM_EMAIL || 'ClaudeMod <hello@claudemod.com>'
const REPLY_TO = process.env.RESEND_REPLY_TO || env.RESEND_REPLY_TO || 'hello@claudemod.com'

let serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_SERVICE_ROLE_KEY
if (!serviceKey) {
  const apiKeysRaw = execSync(
    'npx supabase projects api-keys --remote=liizqxiqrtlzzaxyebww -o json',
    { cwd: process.cwd(), encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }
  )
  serviceKey = JSON.parse(apiKeysRaw).find((k) => k.name === 'service_role' || k.id === 'service_role')?.api_key
}
if (!SUPABASE_URL || !serviceKey) {
  throw new Error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY')
}

const supabase = createClient(SUPABASE_URL, serviceKey, {
  auth: { autoRefreshToken: false, persistSession: false },
})

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function modUrl(slug) {
  return `${SITE_URL}/mods/${slug}`
}

function isDailyQuotaError(err) {
  return err?.name === 'daily_quota_exceeded' || /daily.*quota/i.test(err?.message || '')
}

function isRetryableError(err) {
  if (isDailyQuotaError(err)) {
    return false
  }
  const status = err?.statusCode
  if (typeof status === 'number') {
    return status >= 500 || status === 429
  }
  return true
}

async function sendEmailWithRetry(resend, payload, idempotencyKey, maxRetries = 4) {
  const options = idempotencyKey ? { idempotencyKey } : undefined
  let lastError = null

  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      const { data, error } = await resend.emails.send(payload, options)
      if (!error) {
        return { data, error: null }
      }
      lastError = error
      if (!isRetryableError(error) || attempt === maxRetries - 1) {
        return { data: null, error }
      }
    } catch (err) {
      lastError = err
      if (!isRetryableError(err) || attempt === maxRetries - 1) {
        return { data: null, error: err }
      }
    }

    const delayMs = Math.min(1000 * 2 ** attempt, 16000) + Math.floor(Math.random() * 500)
    await sleep(delayMs)
  }

  return { data: null, error: lastError }
}

function renderNewsletter(issueData, unsubscribeToken, options = {}) {
  const { isPreviewSend = false } = options
  const token = unsubscribeToken || PLACEHOLDER_TOKEN
  const unsubConfirmUrl = `${SITE_URL}/newsletter/unsubscribe?token=${encodeURIComponent(token)}`
  const unsubApiUrl = `${SITE_URL}/api/newsletter/unsubscribe?token=${encodeURIComponent(token)}`
  const sp = issueData.spotlight
  const topPicksLabel = issueData.topPicksLabel || 'Top Picks'
  const moreModsLabel = issueData.moreModsLabel || 'Fresh From the Community Queue'
  const breakoutsLabel = issueData.ecosystemBreakoutsLabel || 'Ecosystem Breakouts'

  const sponsor = issueData.sponsor || null
  const sponsorHref = (() => {
    if (!sponsor?.linkUrl) return null
    if (!isPreviewSend) return sponsor.linkUrl
    try {
      const u = new URL(sponsor.linkUrl)
      if (u.hostname.endsWith('claudemod.com') && u.pathname.startsWith('/go/')) {
        u.searchParams.set('from', 'admin_preview')
        return u.toString()
      }
    } catch {
      // Fall back to raw URL
    }
    return sponsor.linkUrl
  })()

  // Plain text
  const textLines = [
    `ClaudeMod Weekly — ${issueData.dateLabel}`,
    '',
    issueData.intro,
    '',
    `=== ${sp.sectionLabel.toUpperCase()} ===`,
    `${sp.name} (by ${sp.author})`,
    sp.summary,
    ...sp.installCommands.map((c) => `  ${c}`),
    `View ${sp.name} on ClaudeMod: ${modUrl(sp.slug)}`,
    `Built a Claude Code mod? Submit it at ${SITE_URL}/submit to be considered for next week's spotlight.`,
    ...(sponsor && sponsorHref
      ? [
          '',
          '=== SPONSORED ===',
          `${sponsor.name} [Sponsored]`,
          sponsor.body,
          ...(sponsor.displayUrl ? [`Repository: ${sponsor.displayUrl}`] : []),
          `${sponsor.ctaLabel || 'Link'}: ${sponsorHref}`,
        ]
      : []),
    '',
    `=== ${topPicksLabel.toUpperCase()} ===`,
    ...issueData.topPicks.flatMap((p) => {
      const metaParts = [p.stars, p.badge ? `${p.badge} by ${p.author}` : (p.author ? `by ${p.author}` : null)].filter(Boolean)
      const heading = metaParts.length ? `${p.name} (${metaParts.join(' · ')})` : p.name
      return [
        `- ${heading}`,
        `  ${p.summary}`,
        ...p.installCommands.map((c) => `  $ ${c}`),
        `  ${modUrl(p.slug)}`,
        '',
      ]
    }),
    `=== ${moreModsLabel.toUpperCase()} ===`,
    ...issueData.communityQueue.flatMap((q) => {
      const names = q.items.map((it) => it.name).join(' & ')
      const links = q.items.map((it) => `${it.name}: ${modUrl(it.slug)}`).join(' | ')
      return [
        `- ${names} (${q.author}) — ${q.summary}`,
        `  ${links}`,
      ]
    }),
    '',
    `=== ${breakoutsLabel.toUpperCase()} ===`,
    ...issueData.ecosystemBreakouts.flatMap((b) => [
      `- ${b.name} (${b.stars}) — ${b.summary}`,
      `  ${modUrl(b.slug)}`,
    ]),
    ...(issueData.securityNote
      ? [
          '',
          `=== ${(issueData.securityNote.label || 'Security Update').toUpperCase()} ===`,
          issueData.securityNote.body,
          ...(issueData.securityNote.linkUrl
            ? [`${issueData.securityNote.linkText || 'Learn more'}: ${issueData.securityNote.linkUrl}`]
            : []),
        ]
      : []),
    ...(issueData.signOff ? ['', issueData.signOff] : []),
    '',
    '---',
    `Browse all ${issueData.totalListings} listings: ${SITE_URL}`,
    `Submit a mod: ${SITE_URL}/submit`,
    `Sponsor an issue: ${SITE_URL}/sponsor`,
    `Unsubscribe: ${unsubConfirmUrl}`,
  ]
  const text = textLines.join('\n')

  // HTML
  const renderInstallBox = (cmds, isSpotlight = false) => {
    const boxClass = isSpotlight ? 'email-code-spotlight' : 'email-code'
    const bg = isSpotlight ? '#ffffff' : '#f4f4f5'
    const border = isSpotlight ? '#bbf7d0' : '#e4e4e7'
    return `
    <div class="${boxClass}" style="margin-top: 10px; background-color: ${bg}; border: 1px solid ${border}; border-radius: 6px; padding: 10px 12px; font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; font-size: 12px; line-height: 1.55; color: #18181b; overflow-x: auto;">
      ${cmds.map((c) => `<div style="white-space: pre-wrap; word-break: break-all;">${escapeHtml(c)}</div>`).join('')}
    </div>`
  }

  const topPicksHtml = issueData.topPicks
    .map((p, idx) => {
      const metaParts = [
        p.stars ? `<span class="email-muted" style="color: #71717a;">${escapeHtml(p.stars)}</span>` : null,
        p.badge
          ? `<span class="email-badge" style="display: inline-block; font-size: 11px; font-weight: 500; color: #047857; background-color: #ecfdf5; border: 1px solid #a7f3d0; border-radius: 4px; padding: 1px 6px;">${escapeHtml(p.badge)}</span>`
          : null,
        p.author ? `<span class="email-muted" style="color: #71717a;">${escapeHtml(p.author)}</span>` : null,
      ].filter(Boolean)

      const dividerStyle = idx > 0 ? 'border-top: 1px solid #e4e4e7; padding-top: 18px; margin-top: 18px;' : ''
      const dividerClass = idx > 0 ? 'email-divider' : ''
      return `
        <div class="${dividerClass}" style="${dividerStyle}">
          <div style="margin-bottom: 4px;">
            <a class="email-heading" href="${escapeHtml(modUrl(p.slug))}" style="font-size: 16px; font-weight: 600; color: #18181b; text-decoration: none;">${escapeHtml(p.name)}</a>
            ${metaParts.length ? `<span style="font-size: 13px; margin-left: 6px;">${metaParts.join(' · ')}</span>` : ''}
          </div>
          <p class="email-text" style="margin: 6px 0 0; font-size: 15px; line-height: 1.6; color: #3f3f46;">
            ${escapeHtml(p.summary)}
          </p>
          ${renderInstallBox(p.installCommands, false)}
        </div>`
    })
    .join('\n')

  const communityQueueHtml = issueData.communityQueue
    .map((q, idx) => {
      const linkedNames = q.items
        .map(
          (it) =>
            `<a class="email-link" href="${escapeHtml(modUrl(it.slug))}" style="font-weight: 600; color: #18181b; text-decoration: underline; text-decoration-color: #d4d4d8; text-underline-offset: 2px;">${escapeHtml(it.name)}</a>`
        )
        .join(' &amp; ')
      const marginTop = idx > 0 ? 'margin-top: 12px;' : ''
      return `
        <div class="email-text" style="${marginTop} font-size: 15px; line-height: 1.6; color: #3f3f46;">
          ${linkedNames} <span class="email-muted" style="color: #71717a; font-size: 13px;">(${escapeHtml(q.author)})</span> — ${escapeHtml(q.summary)}
        </div>`
    })
    .join('\n')

  const breakoutsHtml = issueData.ecosystemBreakouts
    .map((b, idx) => {
      const marginTop = idx > 0 ? 'margin-top: 12px;' : ''
      return `
        <div class="email-text" style="${marginTop} font-size: 15px; line-height: 1.6; color: #3f3f46;">
          <a class="email-link" href="${escapeHtml(modUrl(b.slug))}" style="font-weight: 600; color: #18181b; text-decoration: underline; text-decoration-color: #d4d4d8; text-underline-offset: 2px;">${escapeHtml(b.name)}</a>
          <span class="email-muted" style="color: #71717a; font-size: 13px;">(${escapeHtml(b.stars)})</span> — ${escapeHtml(b.summary)}
        </div>`
    })
    .join('\n')

  const html = `<!doctype html>
<html lang="en" dir="ltr">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="color-scheme" content="light dark" />
    <meta name="supported-color-schemes" content="light dark" />
    <title>${escapeHtml(issueData.subject)}</title>
    <style>
      :root {
        color-scheme: light dark;
        supported-color-schemes: light dark;
      }
      @media (prefers-color-scheme: dark) {
        .email-body {
          background-color: #09090b !important;
          color: #f4f4f5 !important;
        }
        .email-card {
          background-color: #18181b !important;
          border-color: #27272a !important;
        }
        .email-header,
        .email-divider {
          border-color: #27272a !important;
        }
        .email-heading,
        .email-link {
          color: #fafafa !important;
        }
        .email-text {
          color: #d4d4d8 !important;
        }
        .email-muted {
          color: #a1a1aa !important;
        }
        .email-spotlight {
          background-color: #052e16 !important;
          border-color: #065f46 !important;
          border-left-color: #10b981 !important;
        }
        .email-spotlight-label {
          color: #6ee7b7 !important;
        }
        .email-spotlight-border {
          border-color: #065f46 !important;
        }
        .email-code {
          background-color: #27272a !important;
          border-color: #3f3f46 !important;
          color: #f4f4f5 !important;
        }
        .email-code-spotlight {
          background-color: #09090b !important;
          border-color: #065f46 !important;
          color: #ecfdf5 !important;
        }
        .email-badge {
          background-color: #064e3b !important;
          border-color: #047857 !important;
          color: #a7f3d0 !important;
        }
        .email-footer {
          background-color: #111113 !important;
          border-color: #27272a !important;
          color: #a1a1aa !important;
        }
        .email-security-box {
          background-color: #18181b !important;
          border-color: #3f3f46 !important;
          border-left-color: #10b981 !important;
        }
        .email-sponsor-box {
          background-color: #141417 !important;
          border-color: #27272a !important;
        }
        .email-sponsor-pill {
          background-color: #27272a !important;
          border-color: #3f3f46 !important;
          color: #d4d4d8 !important;
        }
      }
    </style>
  </head>
  <body class="email-body" style="margin: 0; padding: 0; background-color: #fafafa; color: #18181b; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;">
    <div lang="en" dir="ltr" class="email-body" style="background-color: #fafafa; color: #18181b;">
      <span style="display: none; font-size: 1px; color: #fafafa; line-height: 1px; max-height: 0px; max-width: 0px; opacity: 0; overflow: hidden;">
        ${escapeHtml(issueData.preheader)}
      </span>

      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" class="email-body" style="background-color: #fafafa;">
        <tr>
          <td align="center" style="padding: 28px 14px;">
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" class="email-card" style="max-width: 600px; background-color: #ffffff; border: 1px solid #e4e4e7; border-radius: 10px; overflow: hidden;">
              <!-- Header bar -->
              <tr>
                <td class="email-header" style="padding: 18px 24px; border-bottom: 1px solid #e4e4e7;">
                  <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                    <tr>
                      <td style="font-size: 15px; font-weight: 600; color: #18181b; letter-spacing: -0.01em;">
                        <span style="display: inline-block; width: 8px; height: 8px; border-radius: 999px; background-color: #10b981; margin-right: 8px; vertical-align: middle;"></span><a class="email-heading" href="${SITE_URL}" style="color: #18181b; text-decoration: none; vertical-align: middle;">ClaudeMod Weekly</a>
                      </td>
                      <td align="right" class="email-muted" style="font-size: 12px; color: #71717a; font-family: ui-monospace, SFMono-Regular, Menlo, monospace;">
                        ${escapeHtml(issueData.dateLabel)}
                      </td>
                    </tr>
                  </table>
                </td>
              </tr>

              <!-- Main body -->
              <tr>
                <td style="padding: 24px;">
                  <p class="email-text" style="margin: 0 0 20px; font-size: 16px; line-height: 1.6; color: #3f3f46;">
                    ${escapeHtml(issueData.intro)}
                  </p>

                  <!-- Community Spotlight at top -->
                  <div class="email-spotlight" style="background-color: #f0fdf4; border: 1px solid #a7f3d0; border-left: 4px solid #10b981; border-radius: 8px; padding: 18px 18px 16px;">
                    <div class="email-spotlight-label" style="font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.07em; color: #047857; margin-bottom: 6px;">
                      ${escapeHtml(sp.sectionLabel)}
                    </div>
                    <div style="margin-bottom: 10px;">
                      <a class="email-heading" href="${escapeHtml(modUrl(sp.slug))}" style="font-size: 18px; font-weight: 700; color: #18181b; text-decoration: none;">${escapeHtml(sp.name)}</a>
                      <span class="email-muted" style="font-size: 13px; color: #52525b; margin-left: 6px;">by ${escapeHtml(sp.author)}</span>
                    </div>
                    ${
                      sp.imageUrl
                        ? `<div style="margin: 12px 0;">
                            <a href="${escapeHtml(modUrl(sp.slug))}" style="text-decoration: none;">
                              <img src="${escapeHtml(sp.imageUrl)}" alt="${escapeHtml(sp.imageAlt || sp.name)}" style="display: block; width: 100%; max-width: 100%; height: auto; border-radius: 6px; border: 1px solid #d1fae5;" />
                            </a>
                          </div>`
                        : ''
                    }
                    <p class="email-text" style="margin: 10px 0 0; font-size: 15px; line-height: 1.6; color: #27272a;">
                      ${escapeHtml(sp.summary)}
                    </p>
                    ${renderInstallBox(sp.installCommands, true)}
                    <div style="margin-top: 14px;">
                      <a href="${escapeHtml(modUrl(sp.slug))}" style="display: inline-block; padding: 12px 18px; min-height: 44px; box-sizing: border-box; line-height: 20px; background-color: #059669; color: #ffffff; font-size: 14px; font-weight: 600; border-radius: 6px; text-decoration: none;">View ${escapeHtml(sp.name)} on ClaudeMod &rarr;</a>
                    </div>
                    <div class="email-spotlight-border email-muted" style="margin-top: 14px; padding-top: 10px; border-top: 1px solid #d1fae5; font-size: 12px; line-height: 1.5; color: #52525b;">
                      Built a Claude Code mod? <a class="email-spotlight-label" href="${SITE_URL}/submit" style="color: #047857; text-decoration: underline;">Submit it here</a> to be considered for next week&rsquo;s spotlight.
                    </div>
                  </div>

                  ${
                    sponsor && sponsorHref
                      ? `<!-- Sponsored Mention -->
                  <div class="email-sponsor-box" style="margin-top: 22px; background-color: #fafafa; border: 1px solid #e4e4e7; border-radius: 8px; padding: 15px 18px;">
                    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-bottom: 6px;">
                      <tr>
                        <td style="padding-right: 8px;">
                          <a class="email-heading" href="${escapeHtml(sponsorHref)}" rel="sponsored noopener" style="font-size: 16px; font-weight: 600; color: #18181b; text-decoration: none;">${escapeHtml(sponsor.name)}</a>
                        </td>
                        <td align="right" style="vertical-align: middle; white-space: nowrap;">
                          <span class="email-sponsor-pill" style="display: inline-block; font-size: 11px; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-weight: 600; text-transform: uppercase; letter-spacing: 0.05em; color: #52525b; background-color: #f4f4f5; border: 1px solid #d4d4d8; border-radius: 4px; padding: 2px 7px;">Sponsored</span>
                        </td>
                      </tr>
                    </table>
                    <p class="email-text" style="margin: 6px 0 10px; font-size: 14px; line-height: 1.6; color: #3f3f46;">
                      ${escapeHtml(sponsor.body)}
                    </p>
                    <div style="font-size: 13px; line-height: 1.5;">
                      <a class="email-spotlight-label" href="${escapeHtml(sponsorHref)}" rel="sponsored noopener" style="color: #047857; font-weight: 600; text-decoration: underline; text-underline-offset: 2px;">${escapeHtml(sponsor.ctaLabel || sponsor.displayUrl || sponsor.linkUrl)}</a>${
                        sponsor.displayUrl && sponsor.ctaLabel
                          ? `<span class="email-muted" style="color: #71717a; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; margin-left: 6px;">(${escapeHtml(sponsor.displayUrl.replace(/^https?:\/\//, ''))})</span>`
                          : ''
                      }
                    </div>
                  </div>`
                      : ''
                  }

                  <!-- Top Picks -->
                  <div class="email-divider" style="margin-top: 26px; padding-top: 22px; border-top: 1px solid #e4e4e7;">
                    <div class="email-muted" style="font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.07em; color: #71717a; margin-bottom: 14px;">
                      ${escapeHtml(topPicksLabel)}
                    </div>
                    ${topPicksHtml}
                  </div>

                  <!-- More Mods / Community Queue -->
                  <div class="email-divider" style="margin-top: 26px; padding-top: 22px; border-top: 1px solid #e4e4e7;">
                    <div class="email-muted" style="font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.07em; color: #71717a; margin-bottom: 12px;">
                      ${escapeHtml(moreModsLabel)}
                    </div>
                    ${communityQueueHtml}
                  </div>

                  <!-- Ecosystem Breakouts -->
                  <div class="email-divider" style="margin-top: 26px; padding-top: 22px; border-top: 1px solid #e4e4e7;">
                    <div class="email-muted" style="font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.07em; color: #71717a; margin-bottom: 12px;">
                      ${escapeHtml(breakoutsLabel)}
                    </div>
                    ${breakoutsHtml}
                  </div>

                  ${
                    issueData.securityNote
                      ? `<div class="email-security-box" style="margin-top: 26px; background-color: #f4f4f5; border: 1px solid #e4e4e7; border-left: 3px solid #10b981; border-radius: 8px; padding: 14px 16px;">
                          <div class="email-spotlight-label" style="font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.07em; color: #047857; margin-bottom: 6px;">
                            ${escapeHtml(issueData.securityNote.label || 'Directory Security Update')}
                          </div>
                          <p class="email-text" style="margin: 0; font-size: 14px; line-height: 1.55; color: #3f3f46;">
                            ${escapeHtml(issueData.securityNote.body)}
                          </p>
                          ${
                            issueData.securityNote.linkUrl
                              ? `<div style="margin-top: 8px;">
                                  <a class="email-link" href="${escapeHtml(issueData.securityNote.linkUrl)}" style="font-size: 13px; font-weight: 600; color: #18181b; text-decoration: underline; text-decoration-color: #10b981; text-underline-offset: 2px;">${escapeHtml(issueData.securityNote.linkText || 'Learn more')}</a>
                                </div>`
                              : ''
                          }
                        </div>`
                      : ''
                  }

                  ${
                    issueData.signOff
                      ? `<div class="email-divider" style="margin-top: 26px; padding-top: 18px; border-top: 1px solid #e4e4e7;">
                          <p class="email-text" style="margin: 0; font-size: 15px; line-height: 1.6; color: #3f3f46;">
                            ${escapeHtml(issueData.signOff)}
                          </p>
                        </div>`
                      : ''
                  }
                </td>
              </tr>

              <!-- Footer -->
              <tr>
                <td class="email-footer" style="padding: 18px 24px; background-color: #fafafa; border-top: 1px solid #e4e4e7; font-size: 12px; line-height: 1.6; color: #71717a;">
                  <div style="margin-bottom: 8px;">
                    <a class="email-link" href="${SITE_URL}" style="color: #18181b; font-weight: 500; text-decoration: none;">Browse all ${escapeHtml(issueData.totalListings)} listings</a>
                    &nbsp;&middot;&nbsp;
                    <a class="email-link" href="${SITE_URL}/submit" style="color: #18181b; font-weight: 500; text-decoration: none;">Submit a mod</a>
                    &nbsp;&middot;&nbsp;
                    <a class="email-link" href="${SITE_URL}/sponsor" style="color: #18181b; font-weight: 500; text-decoration: none;">Sponsor an issue</a>
                  </div>
                  <div>
                    You received this because you subscribed to the ClaudeMod weekly digest.
                    <a class="email-muted" href="${escapeHtml(unsubConfirmUrl)}" style="color: #52525b; text-decoration: underline;">Unsubscribe in 1 click</a>.
                  </div>
                </td>
              </tr>
            </table>
          </td>
        </tr>
      </table>
    </div>
  </body>
</html>`

  return {
    subject: issueData.subject,
    text,
    html,
    unsubApiUrl,
    unsubConfirmUrl,
  }
}

// Fetch active subscribers
const { data: subscribers, error: subErr } = await supabase
  .from('newsletter_subscribers')
  .select('id, email, unsubscribe_token, source')
  .eq('status', 'active')
  .is('unsubscribed_at', null)
  .order('created_at', { ascending: true })
  .order('id', { ascending: true })

if (subErr) {
  throw new Error(`Failed to load newsletter_subscribers: ${subErr.message}`)
}

const allSubscribers = subscribers || []
const missingTokens = allSubscribers.filter((s) => !s.unsubscribe_token)
if (missingTokens.length > 0) {
  throw new Error(`Found ${missingTokens.length} active subscriber(s) missing unsubscribe_token`)
}

const targetSubscribers =
  limit !== null ? allSubscribers.slice(offset, offset + limit) : allSubscribers.slice(offset)

console.log(`Issue loaded: ${path.relative(process.cwd(), issuePath)} (slug: ${issueSlug})`)
console.log(`Subject (${issue.subject.length} chars): ${issue.subject}`)
console.log(`Active subscribers total: ${allSubscribers.length}`)
console.log(
  `Selected batch window: offset=${offset}, limit=${limit ?? 'none'}, count=${targetSubscribers.length}`
)

if (isDryRun) {
  const preview = renderNewsletter(issue, PLACEHOLDER_TOKEN, { isPreviewSend: true })
  console.log('\n=== DRY RUN PLAIN-TEXT PREVIEW ===\n')
  console.log(preview.text)
  console.log('\n=== DRY RUN COMPLETE (no emails sent) ===')
  process.exit(0)
}

if (!RESEND_API_KEY) {
  throw new Error('Missing RESEND_API_KEY in environment / .env.local')
}
const resend = new Resend(RESEND_API_KEY)

if (testRecipient) {
  const normalizedTest = testRecipient.trim().toLowerCase()
  const matched = (subscribers || []).find((s) => s.email.toLowerCase() === normalizedTest)
  const token = matched?.unsubscribe_token || PLACEHOLDER_TOKEN
  const rendered = renderNewsletter(issue, token, { isPreviewSend: true })

  console.log(`\nSending TEST email to ${normalizedTest} (from: ${FROM_EMAIL})...`)
  console.log(`Using ${matched ? 'real subscriber' : 'placeholder'} unsubscribe token.`)

  const { data, error } = await sendEmailWithRetry(
    resend,
    {
      from: FROM_EMAIL,
      to: normalizedTest,
      replyTo: REPLY_TO,
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
      headers: {
        'List-Unsubscribe': `<${rendered.unsubApiUrl}>`,
        'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
      },
    },
    null
  )

  if (error) {
    console.error('Resend test send failed:', error)
    process.exit(1)
  }

  console.log(`TEST SENT -> id=${data?.id}`)
  process.exit(0)
}

if (isSend) {
  const list = targetSubscribers
  console.log(
    `\nSending ClaudeMod Weekly to ${list.length} subscriber(s) in batch [offset=${offset}, total=${allSubscribers.length}] (from: ${FROM_EMAIL})...`
  )
  let sent = 0
  let failed = 0

  for (let i = 0; i < list.length; i++) {
    const sub = list[i]
    if (i > 0) await sleep(650)
    const rendered = renderNewsletter(issue, sub.unsubscribe_token)
    const idempotencyKey = `newsletter-${issueSlug}-${sub.id}`

    const { data, error } = await sendEmailWithRetry(
      resend,
      {
        from: FROM_EMAIL,
        to: sub.email,
        replyTo: REPLY_TO,
        subject: rendered.subject,
        html: rendered.html,
        text: rendered.text,
        headers: {
          'List-Unsubscribe': `<${rendered.unsubApiUrl}>`,
          'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
        },
      },
      idempotencyKey
    )

    if (error) {
      failed++
      const globalIdx = offset + i + 1
      console.error(`  FAILED [${globalIdx}/${allSubscribers.length}] ${sub.email}:`, error)
      if (isDailyQuotaError(error)) {
        console.error(
          `\nDaily quota exceeded. Stop immediately and resume in 24h with:\n  node scripts/send-newsletter.mjs --issue ${issueArg} --send --offset ${offset + i}`
        )
        process.exit(1)
      }
    } else {
      sent++
      const globalIdx = offset + i + 1
      console.log(`  SENT [${globalIdx}/${allSubscribers.length}] ${sub.email} -> id=${data?.id}`)
    }
  }

  console.log(`\nNewsletter send complete! Sent: ${sent} | Failed: ${failed}`)
  if (failed > 0) process.exit(1)
}
