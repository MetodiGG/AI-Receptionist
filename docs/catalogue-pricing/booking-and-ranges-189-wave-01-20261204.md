# Sofia: official appointments and current tariffs, 4 December 2026

Follow-up to the 189 phone-backed records flagged `verify_online_booking_signal`
against `67df4786bf141c46a87e0adccf557a25269d2e69`. This is a staged catalogue-only
change. It does not update business addresses, contact numbers, map pins,
partner eligibility, bookings or calendars. No appointment was placed.

## Result

- The initial site scan covered all 189 IDs across 159 report groups with
  business IDs. For 180 IDs it retrieved at least one successful page from
  the owner site group. This scan discovers signals, not usable destinations.
- 53 IDs reached a record-by-record disposition. 8 switch to an exact form
  and 45 keep the phone, including one tariff correction. The other 136
  remain queued, with their phone and prices unchanged. An incomplete
  appointment check is not a finding that the business does not book online.
- 36 offers have a new source receipt; 6 of those are closed ranges. An
  explicit starting price or a promotion is not used as a range endpoint.

| Operator | Decision and price basis |
|---|---|
| Escape Way · Crystal Skull | [Exact room form and tariff](https://escapeway.bg/rooms/crystal-skull/book). €68–128 per group of 2–8, VAT included, not per player. |
| Balkan Barber · Prespa 7 | [Owner tariff](https://balkanbarber.com/services-for-man/) and [specific FitSys flow](https://book.balkanbarber.com/reservations/start?site=1). Merge five equivalent staff-priced pairs: haircut €40–55, regular-client touch-up €30–45, cut and beard €50–65, ritual €75–85, and beard €30–45. Classic shave stays €45. Head/face massage is disclosed as an add-on. |
| Barberians · Ricardo Vaccarini 1 | [Owner contact](https://barberians.bg/contacts/) links the [exact Setmore](https://barberians.setmore.com/bg). Retain the senior haircut separately from the owner tariff. Do not copy the toner offer: €23 in Setmore and €28 on the owner's list. |
| Bulgarian Male · Cherkovna 3A | [Owner contact](https://bulgarianmale.com/kontakti/) links [the site-specific FitSys flow](https://book.bulgarianmale.com/reservations/start?site=1). The three reviewed EUR amounts are fixed, not a haircut range. |
| House of Pilates · Vincent Van Gogh 1 | [Public class calendar](https://book.houseofpilates.bg/calendar/public) via the owner's booking platform, not the login landing page. [Group single](https://houseofpilates.bg/prices) is €20.45, separate from individual and package rates. |
| Reformer Vibe · Knyaginya Klementina 38 | [First-party date/trainer/time form](https://reformer-vibe.com/booking). [Retail tariff](https://reformer-vibe.com/pricing) has €19 group, €29 individual and €45 duet for two; confirmed packages remain separate. |
| Barbershop A3 · Maria Luiza 28 | [First-party service wizard](https://barbershop-a3.bg/booking/) expressly names the Maria Luiza branch and publishes 30 BGN adult and 20 BGN child haircuts. Do not use the same flow for Skobelev. |
| Kosara Style · Knyaz Boris I 132 | [First-party booking](https://kosara.style/zapazi-chas) for hair services. Published [haircut rates](https://kosara.style/podstrigvane-sofia) stay fixed at €20 adult and €15 child, excluding promotions. No changes to the separate manicure booking. |
| VeroniQue · 20-ti April 13 | [Sofia timetable](https://veronique-bg.com/grafik-i-ceni) shows €13 for an ordinary 60-minute adult/teenage ballet class, not €15. Retain phone signup; the timetable names a dedicated class line alongside the school's existing general phone. A trial or monthly package is a different offer. |

Examples of retained phone destinations: the AutoTest portal did not expose a
verifiable branch selector; My Reformer Space's public calendar mixes Vazov 39
and Dospevski 93 without a verified location-specific link; Premier Padel's
online route is for court hire, not coaching; VR Sofia expressly requires a
telephone confirmation; Alpha Detailing takes inspection requests, not an
appointment for the paid service; and English Next Door's page did not expose
the exact classes. No scope or prices were broadened to make those links fit.

Each change in the [catalogue overlay](../../lib/discovery/catalogue-data/booking-and-ranges-189-wave-01-20261204.mjs)
has a review date, source list, exact predecessor digest and a sealed pricing
receipt. A later edit to those source facts cannot silently inherit this
review. Deactivating the overlay and this wave's receipts restores the prior
catalogue facts; the underlying rows and prior release stay in history.
