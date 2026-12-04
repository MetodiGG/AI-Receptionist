# Catalogue-wide inventory and verified booking/range fixes — 4 December 2026

The inventory covers the **repository-backed** catalogue in Sofia, Lom and
Brusartsi (including excluded/expired records). It does not read or write
owner-managed GoRez profiles, reservations or calendars. A catalogue-level
scan is not a fresh inspection of every business website.

```sh
node scripts/audit-catalogue-booking-and-ranges.mjs --on 2026-12-04 --top 20
node scripts/audit-catalogue-booking-and-ranges.mjs --on 2026-12-04 --output /absolute/path/to/new-review-queue.json
```

After both batches, 1,824 of 1,851 source records are public on this date.
768 use a stored form and 1,056 use a phone; 189 of the latter have evidence
signals worth reviewing first, not verified new forms. Another 18 source
notes explicitly say that online booking is unavailable. 396 visible offers
in 124 businesses have structured ranges, 625 have a starting price, and 629
businesses have no currently visible price. These counts describe the catalogue,
not current coverage of the official websites. No live crawl or calls run
when the site's home page or booking button opens.

## Changed using direct source evidence

| Branch | Checked public source and action | Result |
|---|---|---|
| Mobile Luxury · mobile service in Sofia | [Service](https://www.mobileluxurybg.com/uslugi-otvatre-i-otvan.html) → [exact service booking](https://www.mobileluxurybg.com/rezervatsia.html?usluga=full) | Replace phone CTA with form; retain €40 for full cleaning, not the expired discount. |
| FlowHaven Pilates · Овча купел 2 | [Owner class rates](https://flowhavenpilates.com/) → [public FitSys calendar](https://book.flowhavenpilates.com/calendar/public) | Replace phone CTA; €17 for one regular group class. First visit, private classes and packs are separate. |
| Pilates Maria · Редута | [Exact studio booking page](https://pilatesmaria.com/book-now) → [public FitSys calendar](https://book.pilatesmaria.com/calendar/public) | Replace phone CTA; no in-person group tariff in the public studio or calendar view; online video rates excluded. |
| Pilates 54 · Младост 1, бл. 54А | [Current branch site and tariff](https://www.pilates54.bg/) → [public FitSys calendar](https://book.pilates54.bg/calendar/public) | Replace phone CTA; €18 one group class, 12-hour change/cancel terms. The old /pricing route returned 404 when followed in the browser. |
| Motorista · Младост 4 | [Light-car tariff](https://www.motorista.bg/avtomivka/leki-avtomobili) / [booking form](https://www.motorista.bg/avtomivka) | €200–340 for one whole-interior wash of a sedan or hatchback; existing booking form unchanged. |
| Abi Beauty · Лозенец and Дружба 1 | [Tariff explicitly covering both branches](https://abibeauty.bg/tseni/) / [official hair service page](https://abibeauty.bg/frizorski-uslugi/) | €23.01–28.12 for women's haircut with blow-dry. Keep the existing official form for supported services and note the published phone alternative when the haircut is not listed. |
| LUX · Корпус 2, МБАЛ „Света София“ | [Branch page with its own tariff image](https://www.mbal-sofia.com/services/1) | Original tariff shows €35/40 for the same headlight-polishing entry. Show €35–40, with applicability confirmed when calling. No directly bookable online form for the wash was confirmed. |
| JP Studio · Студентски град | [Owner catalogue](https://jpstudio.bg/) / [direct weekly schedule](https://book.jpstudio.bg/?from=top_nav) | Replace phone CTA. €12 one group class; €30 one individual class. Group cards for 4/8/12: €45/80/120. Individual cards for 8/12: €190/280. Exclude both the conditional €8 promo and five old offers not found in the current menu. |
| NOĀ Manicure · Драган Цанков 23 | [Owner price list](https://noabeautylounge.com/ceni/) / [FitSys exact Manicure menu](https://book.noabeautylounge.com/reservations/start?site=3) | Replace phone CTA with the manicure-only site selector result, not the general spa. Live prices €27/30/40 match the owner's menu; disclose €5 to remove another salon's coating for the gel offer. |
| TOPAL Center · Манастирски ливади | [Owner tariff](https://topalcenter.com/prices/) / [FitSys](https://book.topalcenter.com/reservations/start?site=1) | Replace phone CTA. Four confirmed rates (€30/50/80/55) are for distinct named services. |
| Ауто Бик · Асен Йорданов 6б | [Complete-service price by size](https://autobic.bg/uslugi) / [booking form](https://autobic.bg/zapazi-chas) | Replace phone CTA and show €10–23 per one tyre for comprehensive change and balancing. The sister branch at №11 explicitly has no booking. |
| Автокомплекс Комета · Самоковско шосе 181 | [Owner single page with booking form](https://autocenter-sofia.bg/) | Replace phone CTA. The official page contains the service, date and time request form; the business confirms it afterwards. No separate public form route. The displayed promotion expired; no new prices are assigned. |

This batch is in addition to the earlier, still local
[The One Famous review](./the-one-famous-20261204.md). It does not change
addresses, map pins, photos, durations, design, booking submission or calendars.
The phone remains stored as identity/contact where present; it is no longer
the primary action for the nine newly verified forms, excluding the previous
The One Famous correction. MaxPlus's schedule
requires an additional course button that opens a modal without a stable
direct form URL, so its phone CTA was not replaced. ZONA WASH already has
the official Timify form; a request for a quote or a generic contact form
does not qualify for promotion. Auto Park Solutions's service/import quote
form has no date or time and stays phone-backed. The additional The One
branches have official booking destinations, but their specialist ranges
need complete individual-menu review before a catalogue update.

## How to apply this rule to the remaining sites

1. Use the queue only to prioritize; start with the actual booking button on
   the official branch page and follow it to a rendered, branch-specific
   form or public schedule. Retain the meaningful query/branch parameters.
   Never enter customer data, select a slot, or submit a request to test.
2. Verify a price against the public booking menu and tariff. A closed
   range needs two evidenced amounts for the same service, unit and branch.
   Never use a starting amount as a maximum or combine a trial, separate
   service, package or fee with the standard tariff. Hold contradictions
   rather than guessing; keep a missing price absent.
3. If there is a verified form, use the existing catalogue `booking.kind=form`
   and exact HTTPS URL. Otherwise retain the verified booking phone. Do not
   change the booking settings of a GoRez-managed partner.
4. Record the actual source, review date and honest conditions in a dated
   review bound to the exact inventory. Preserve the former facts, and run
   the catalogue gate plus rendered card/details checks before any release.
   No periodic crawl or automatic promotion is configured.
