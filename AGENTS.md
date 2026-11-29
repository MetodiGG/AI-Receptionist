<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Catalogue pricing reviews

For every current or future catalogue business with a website, follow its
actual “Запази час” / “Book” entry first and inspect the service menu there,
then its Services / Prices pages. A homepage-only visit or crawler signal is
not a completed pricing review. Inspect each branch and specialist where their
tariffs differ; do not infer chain-wide prices, durations or available slots.

Keep literal published amounts, currency, ranges, “from”, units, package totals,
exclusions and conditional online prices with a source URL and review date.
Never invent a price, convert an old tariff into a supposedly published one,
or copy promotions, retail products, deposits or package totals as one visit.
Conflicting or inaccessible tariffs remain pending; obtain owner confirmation
instead of claiming complete coverage. Per the owner's 2026-11-13 request,
prices are optional for new verified appointment businesses: a genuinely
unpublished tariff needs an explicit `not_publicly_listed` receipt covering
the actual booking and services pages. This is `service_reviewed`, not a
completed price review, and missing prices must remain absent. A blocked menu
is not evidence of an unpublished tariff. Respect access limits and
provider terms, and never submit a booking during a pricing review.

Do not publish an unconfirmed or expired catalogue offer. Withhold the
entire offer, including its title, amount and terms, until there is new
evidence for that branch. Do not recast an expired offer as an unpriced
service or extend confirmation dates without evidence. When no confirmed
services remain, keep the source record for review but withhold its public
catalogue profile. This rule never edits native reservations or calendars.

Follow the pricing workflow in README.md. New or changed listings require a
dated review bound to their exact service inventory. Do not refresh the legacy
baseline or review fingerprints to bypass that gate. Keep newly reviewed price
qualifications in the public service description. Run `pnpm catalogue:check`,
the pricing Python tests, `pnpm test` and `pnpm build` before handoff.

## Production publishing

Owner's standing instruction: „Публикувай промените дотук, внимавай да не
промениш дизайна, функционалността и настройките на сайта.“ Apply it to every
production release. Publishing authorizes only the changes the owner approved
for that release. Use the actual deployed revision as the base, review the
complete release diff against that revision, and keep unrelated local work out.

Do not change the design, existing features, configuration, reservations,
calendars or credentials unless the owner separately and explicitly asks.
Verify the exact release with the relevant tests and a preview before moving
the production branch. After deploy, check the public domain without creating
bookings, payments, notifications or edits. If the live or release base moved,
recheck the full diff instead of overwriting it.

Before every publication, measure performance against the deployed baseline
on a cold mobile load and exercise the homepage search/results and affected
interactions. Compare load time, transferred resources and long tasks or
interaction delays under the same settings. Fix material regressions before
releasing; record the measurements and recheck the live site after deployment.
Never use live bookings, payments or calendar changes as performance tests.
