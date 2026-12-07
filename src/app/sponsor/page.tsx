import Link from 'next/link'
import type { Metadata } from 'next'
import { ArrowLeft, ArrowRight, Check, Mail, Sparkles, ShieldCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { getCategoryCounts, getTotalModCount } from '@/lib/queries/mods'

export const revalidate = 86400

export const metadata: Metadata = {
  title: 'Sponsor ClaudeMod',
  description:
    'Reach 36,000+ developers (130k+ monthly pageviews) building with Claude Code. Native ad-blocker-proof placements and Founding Sponsor rates starting at $49/issue and $149/mo.',
  alternates: {
    canonical: '/sponsor',
  },
}

const SPONSOR_EMAIL = 'hello@claudemod.com'

function bookingHref(tier: string, extraPrompt: string) {
  const subject = `Sponsor ClaudeMod — ${tier}`
  const body = [
    `Hi — we'd like to book ${tier} on ClaudeMod.`,
    '',
    'Product name & URL:',
    extraPrompt,
    'Preferred start date / issue:',
  ].join('\n')
  return `mailto:${SPONSOR_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
}

export default async function SponsorPage() {
  const [totalCount, categoryCounts] = await Promise.all([
    getTotalModCount(),
    getCategoryCounts(),
  ])

  const claudeModsCount = categoryCounts['mod'] ?? 0

  return (
    <div className="container mx-auto max-w-5xl px-4 py-8 sm:py-12">
      <Link
        href="/"
        prefetch={false}
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground mb-6 transition-colors"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Back to ClaudeMod
      </Link>

      {/* Compact Editorial Masthead */}
      <header className="max-w-3xl mb-8">
        <p className="text-[11px] font-mono font-semibold uppercase tracking-[0.12em] text-emerald-600 dark:text-emerald-400 mb-2">
          Sponsorships · Founding Rates
        </p>
        <h1 className="text-3xl sm:text-[2.25rem] font-semibold tracking-[-0.03em] leading-[1.15] text-foreground mb-3">
          Reach developers building with Claude Code
        </h1>
        <p className="text-base text-muted-foreground leading-relaxed">
          Clean, static HTML placements on the largest independent directory for Claude Code mods,
          plugins, and MCP servers. Zero ad networks, never blocked by ad blockers.
        </p>
      </header>

      {/* 3-Metric Proof Bar */}
      <section
        aria-label="Traffic and directory metrics"
        className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-border/70 border border-border/70 rounded-xl bg-card mb-12"
      >
        <div className="p-5">
          <div className="text-2xl sm:text-[1.75rem] font-semibold tracking-[-0.02em] tabular-nums text-foreground">
            130,000+
          </div>
          <div className="text-xs text-muted-foreground mt-1">
            Monthly pageviews · 36,000+ unique devs (3.6 pages/visit)
          </div>
        </div>
        <div className="p-5">
          <div className="text-2xl sm:text-[1.75rem] font-semibold tracking-[-0.02em] text-foreground">
            #2 on Google
          </div>
          <div className="text-xs text-muted-foreground mt-1">
            Right below Anthropic&apos;s docs for &ldquo;claude mods&rdquo;
          </div>
        </div>
        <div className="p-5">
          <div className="text-2xl sm:text-[1.75rem] font-semibold tracking-[-0.02em] tabular-nums text-foreground">
            {totalCount > 0 ? `${totalCount}+` : '440+'}
          </div>
          <div className="text-xs text-muted-foreground mt-1">
            Curated listings{claudeModsCount > 0 ? ` (${claudeModsCount} Claude Mods)` : ''}
          </div>
        </div>
      </section>

      {/* Transparent Founding Sponsor Pricing */}
      <section className="mb-14">
        <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 mb-5">
          <h2 className="text-lg font-semibold tracking-[-0.015em] text-foreground">
            Founding Sponsor Pricing
          </h2>
          <p className="text-xs text-muted-foreground">
            Locked-in introductory rates · Simple invoice or card link
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-stretch">
          {/* Tier 1: Site-Wide Native Slot (Best Value) */}
          <div className="flex flex-col rounded-xl border border-emerald-500/50 bg-card p-6 relative">
            <div className="flex items-center justify-between gap-2 mb-3">
              <h3 className="text-base font-semibold text-foreground">
                Site-Wide Native Slot
              </h3>
              <span className="text-[11px] font-mono font-medium text-emerald-700 dark:text-emerald-400 bg-emerald-500/10 border border-emerald-500/25 px-2 py-0.5 rounded">
                Best value
              </span>
            </div>

            <div className="mb-3">
              <div className="flex items-baseline gap-2 flex-wrap">
                <span className="text-2xl font-semibold tracking-tight tabular-nums text-foreground">
                  $199
                </span>
                <span className="text-xs text-muted-foreground">/ week</span>
                <span className="text-xs text-muted-foreground">·</span>
                <span className="text-2xl font-semibold tracking-tight tabular-nums text-foreground">
                  $599
                </span>
                <span className="text-xs text-muted-foreground">/ month</span>
              </div>
              <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400 mt-1">
                Save 25% monthly · includes 4 Weekly Digest mentions free
              </p>
            </div>

            <p className="text-sm text-muted-foreground leading-relaxed mb-5">
              Exclusive 1-of-1 static HTML card across the homepage (35k/mo) and{' '}
              <code className="text-xs font-mono bg-muted px-1 py-0.5 rounded">/browse</code> (33k/mo) —
              ~68k monthly impressions, never rotated.
            </p>

            <ul className="space-y-2 text-xs text-muted-foreground mb-6 flex-1">
              <li className="flex items-start gap-2">
                <Check className="h-3.5 w-3.5 text-emerald-500 shrink-0 mt-0.5" aria-hidden="true" />
                Logo, 1-line technical pitch, and direct CTA link
              </li>
              <li className="flex items-start gap-2">
                <Check className="h-3.5 w-3.5 text-emerald-500 shrink-0 mt-0.5" aria-hidden="true" />
                Rendered as native HTML (100% ad-blocker-proof)
              </li>
              <li className="flex items-start gap-2">
                <Check className="h-3.5 w-3.5 text-emerald-500 shrink-0 mt-0.5" aria-hidden="true" />
                Monthly booking includes all 4 Weekly Digest mentions free
              </li>
            </ul>

            <a href={bookingHref('Site-Wide Native Slot', 'Plan (Weekly $199 / Monthly $599):')}>
              <Button className="w-full gap-2 cursor-pointer">
                <Mail className="h-4 w-4" aria-hidden="true" />
                Book native slot
              </Button>
            </a>
          </div>

          {/* Tier 2: Featured Listing */}
          <div className="flex flex-col rounded-xl border border-border/70 bg-card p-6">
            <div className="flex items-center justify-between gap-2 mb-3">
              <h3 className="text-base font-semibold text-foreground">
                Featured Listing
              </h3>
              <span className="text-[11px] font-mono text-muted-foreground">
                Commercial tools
              </span>
            </div>

            <div className="mb-3">
              <div className="flex items-baseline gap-1.5">
                <span className="text-2xl font-semibold tracking-tight tabular-nums text-foreground">
                  $149
                </span>
                <span className="text-xs text-muted-foreground">/ month</span>
              </div>
              <p className="text-[11px] text-muted-foreground mt-1">
                Category pin · flat monthly rate
              </p>
            </div>

            <p className="text-sm text-muted-foreground leading-relaxed mb-5">
              Pin your commercial mod, plugin, or MCP server at the top of its category with a
              clear <code className="text-xs font-mono bg-muted px-1 py-0.5 rounded">Sponsored</code>{' '}
              label.
            </p>

            <ul className="space-y-2 text-xs text-muted-foreground mb-6 flex-1">
              <li className="flex items-start gap-2">
                <Check className="h-3.5 w-3.5 text-emerald-500 shrink-0 mt-0.5" aria-hidden="true" />
                Top-of-category placement on /browse and category tabs
              </li>
              <li className="flex items-start gap-2">
                <Check className="h-3.5 w-3.5 text-emerald-500 shrink-0 mt-0.5" aria-hidden="true" />
                Includes copy-paste install commands &amp; README preview
              </li>
              <li className="flex items-start gap-2">
                <Check className="h-3.5 w-3.5 text-emerald-500 shrink-0 mt-0.5" aria-hidden="true" />
                Organic GitHub star rankings remain independent
              </li>
            </ul>

            <a href={bookingHref('Featured Listing ($149/mo)', 'Category (Mod / Plugin / MCP Server):')}>
              <Button variant="outline" className="w-full gap-2 cursor-pointer">
                <Mail className="h-4 w-4" aria-hidden="true" />
                Book featured listing
              </Button>
            </a>
          </div>

          {/* Tier 3: Weekly Digest Mention */}
          <div className="flex flex-col rounded-xl border border-border/70 bg-card p-6">
            <div className="flex items-center justify-between gap-2 mb-3">
              <h3 className="text-base font-semibold text-foreground">
                Weekly Digest Mention
              </h3>
              <span className="text-[11px] font-mono text-muted-foreground">
                Founding rate
              </span>
            </div>

            <div className="mb-3">
              <div className="flex items-baseline gap-1.5">
                <span className="text-2xl font-semibold tracking-tight tabular-nums text-foreground">
                  $49
                </span>
                <span className="text-xs text-muted-foreground">/ issue</span>
              </div>
              <p className="text-[11px] text-muted-foreground mt-1">
                Free with Monthly Native Slot
              </p>
            </div>

            <p className="text-sm text-muted-foreground leading-relaxed mb-5">
              A concise developer pitch and link inside ClaudeMod Weekly, read by opted-in Claude
              Code builders and engineering leads.
            </p>

            <ul className="space-y-2 text-xs text-muted-foreground mb-6 flex-1">
              <li className="flex items-start gap-2">
                <Check className="h-3.5 w-3.5 text-emerald-500 shrink-0 mt-0.5" aria-hidden="true" />
                2–3 sentence technical blurb written for engineers
              </li>
              <li className="flex items-start gap-2">
                <Check className="h-3.5 w-3.5 text-emerald-500 shrink-0 mt-0.5" aria-hidden="true" />
                Delivered every week alongside top new open-source mods
              </li>
              <li className="flex items-start gap-2">
                <Check className="h-3.5 w-3.5 text-emerald-500 shrink-0 mt-0.5" aria-hidden="true" />
                Standalone or included free with a Monthly Native Slot
              </li>
            </ul>

            <a href={bookingHref('Weekly Digest Mention ($49/issue)', 'Preferred 1-2 line developer pitch:')}>
              <Button variant="outline" className="w-full gap-2 cursor-pointer">
                <Mail className="h-4 w-4" aria-hidden="true" />
                Book digest mention
              </Button>
            </a>
          </div>
        </div>
      </section>

      {/* What Placements Look Like */}
      <section className="mb-14">
        <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 mb-5">
          <h2 className="text-lg font-semibold tracking-[-0.015em] text-foreground">
            What placements look like
          </h2>
          <p className="text-xs text-muted-foreground">
            Styled to match the directory — no flashing banners or third-party trackers
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
          {/* Mockup 1: Site-Wide Native Slot */}
          <div className="flex flex-col gap-2.5">
            <div className="text-xs font-mono text-muted-foreground">
              01 · Site-Wide Native Slot (Homepage &amp; /browse)
            </div>
            <div className="flex-1 flex flex-col justify-between rounded-xl border border-border/70 bg-card p-5 space-y-3">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="h-7 w-7 rounded-md bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-center text-xs font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                      AS
                    </div>
                    <span className="font-semibold text-sm text-foreground">Acme Sandbox</span>
                  </div>
                  <span className="text-[11px] font-mono text-muted-foreground border border-border/70 px-1.5 py-0.5 rounded">
                    Sponsored
                  </span>
                </div>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  Spin up isolated Firecracker microVMs for Claude Code subagents in 90ms. Zero-config snapshots and automatic teardown.
                </p>
              </div>
              <div className="pt-1 flex items-center justify-between text-xs">
                <span className="font-mono text-muted-foreground">acmesandbox.dev</span>
                <span className="font-medium text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1">
                  Try free <ArrowRight className="h-3 w-3" aria-hidden="true" />
                </span>
              </div>
            </div>
            <p className="text-[11px] text-muted-foreground">
              Example native card · rendered as static HTML
            </p>
          </div>

          {/* Mockup 2: Featured Category Listing */}
          <div className="flex flex-col gap-2.5">
            <div className="text-xs font-mono text-muted-foreground">
              02 · Featured Category Listing (/browse &amp; tabs)
            </div>
            <div className="flex-1 flex flex-col justify-between rounded-xl border border-border/70 bg-card p-5 space-y-3">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2 text-[13px] text-muted-foreground">
                  <div className="flex items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-400">
                      <Sparkles className="h-3 w-3" aria-hidden="true" />
                      Sponsored
                    </span>
                    <span>·</span>
                    <span>MCP Server</span>
                  </div>
                  <span className="font-mono text-xs">by acme-dev</span>
                </div>
                <div>
                  <div className="font-semibold text-base tracking-[-0.015em] text-foreground">
                    Acme Postgres MCP
                  </div>
                  <p className="text-sm text-muted-foreground mt-1 line-clamp-2">
                    Read-only schema inspection, query plan explainers, and branch-isolated dev databases over MCP.
                  </p>
                </div>
              </div>
              <div className="rounded-md border border-border/70 bg-muted/40 px-3 py-2 font-mono text-xs text-foreground truncate">
                claude mcp add acme-postgres npx @acme/mcp-postgres
              </div>
            </div>
            <p className="text-[11px] text-muted-foreground">
              Example featured card · matches native ModCard layout
            </p>
          </div>
        </div>
      </section>

      {/* Audience Fit & Editorial Policy */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-8 border-t border-border/60">
        <div>
          <h2 className="text-base font-semibold tracking-[-0.015em] text-foreground mb-2">
            Who fits best
          </h2>
          <p className="text-sm text-muted-foreground mb-4 leading-relaxed">
            Visitors are engineers running Claude Code daily in the terminal and IDE. Placements convert best for technical tools built for that workflow:
          </p>
          <ul className="grid grid-cols-1 gap-2 text-sm text-muted-foreground">
            <li className="flex items-center gap-2">
              <Check className="h-4 w-4 text-emerald-500 shrink-0" aria-hidden="true" />
              AI coding tools, IDEs, and terminal harnesses
            </li>
            <li className="flex items-center gap-2">
              <Check className="h-4 w-4 text-emerald-500 shrink-0" aria-hidden="true" />
              MCP servers, hosting, and API gateways
            </li>
            <li className="flex items-center gap-2">
              <Check className="h-4 w-4 text-emerald-500 shrink-0" aria-hidden="true" />
              Agent sandboxes, evals, and observability
            </li>
            <li className="flex items-center gap-2">
              <Check className="h-4 w-4 text-emerald-500 shrink-0" aria-hidden="true" />
              Code review, security, and developer infra
            </li>
          </ul>
        </div>

        <div className="rounded-xl border border-border/70 bg-muted/30 p-5">
          <div className="flex items-start gap-3">
            <ShieldCheck className="h-5 w-5 text-emerald-500 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-2 text-sm text-muted-foreground leading-relaxed">
              <h2 className="text-base font-semibold tracking-[-0.015em] text-foreground">
                Editorial independence &amp; booking
              </h2>
              <p>
                Every paid placement is clearly labeled and uses{' '}
                <code className="bg-muted px-1.5 py-0.5 rounded font-mono text-xs text-foreground">
                  rel=&quot;sponsored noopener&quot;
                </code>
                . Organic search rankings, GitHub star sorting, and static permission scans are never
                for sale.
              </p>
              <p>
                Booking takes one email — reply with your link and preferred week or month, get a
                clean invoice or card checkout link, and pause or cancel anytime before the next
                cycle.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Final Emerald CTA Banner */}
      <section className="mt-10 rounded-xl border border-emerald-600/25 dark:border-emerald-400/20 bg-emerald-600/[0.06] dark:bg-emerald-500/[0.08] px-6 py-7 sm:px-8 sm:py-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="max-w-xl space-y-1.5">
            <h2 className="text-base sm:text-lg font-semibold tracking-[-0.015em] text-foreground">
              Ready to sponsor ClaudeMod?
            </h2>
            <p className="text-sm text-muted-foreground leading-relaxed">
              Send your product link, preferred placement, or custom multi-month inquiry to{' '}
              <a
                href={`mailto:${SPONSOR_EMAIL}?subject=${encodeURIComponent('Sponsoring ClaudeMod')}`}
                className="font-medium text-foreground underline underline-offset-4 hover:text-emerald-600 dark:hover:text-emerald-400"
              >
                {SPONSOR_EMAIL}
              </a>{' '}
              — usually replies within one business day.
            </p>
          </div>
          <a
            href={bookingHref('Custom Sponsorship Inquiry', 'Placement interest (Native Slot / Featured Listing / Digest / Bundle):')}
            className="shrink-0"
          >
            <Button className="min-h-11 px-5 text-sm font-medium gap-2 w-full sm:w-auto cursor-pointer bg-emerald-600 text-white hover:bg-emerald-700 dark:bg-emerald-500 dark:text-zinc-950 dark:hover:bg-emerald-400">
              <Mail className="h-4 w-4" aria-hidden="true" />
              Get in touch
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </a>
        </div>
      </section>
    </div>
  )
}
