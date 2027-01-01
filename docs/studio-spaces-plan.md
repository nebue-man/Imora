# Studio Spaces and the live calendar — agreed plan

Agreed with the project owner on 2026-12-27. Terms are defined in `/GLOSSARY.md`; why the calendar is our own is in `docs/adr/0003`.

## Scope

- **Four Spaces, always:** Infinity Wall Studio, Audio Recording Studio, IMORA Resonance, IMORA Chromatic (called Infinity Room, Audio Studio, Podcast Space and Color Wall until 2026-12-29). The Admin edits what is inside each one, not the list. All four can be hired now, and all four are independent: different customers can use them at the same time.
- **Hire or Service?** In a Space the customer runs their own session. If Imora's team produces it, it is a Service on the Photography side. The Podcast Space and Audio Studio pages and the Podcast & Audio Production page link to each other. "Audio recording" stays a Sub-service because our engineer runs it.
- **No editing with a hire.** The customer leaves with raw recordings. Editing is sold as a Service.

## Pages

- `/studio` shows the four Spaces as tall photo panels filling the screen. The one pointed at widens and shows its details. On phones they stack.
- Each Space has its own page: `/studio/infinity-room`, `/studio/audio-studio`, `/studio/podcast-space`, `/studio/color-wall`. It shows photos, a 3D view, what's included, the Hourly price and the Studio packages.
- The old `/studio` content (3D room, camera angles, equipment) moves to the Podcast Space page.
- Photos are stock placeholders until the owner sends real ones. The owner will also send a 3D render of each Space, expected as 360° images. Until then the Podcast Space keeps its 3D room and the others get a simple placeholder model.

## Prices

- Each Space has an **Hourly price** (the customer picks the hours) and its own **Studio packages** (set hours plus Inclusions at one Price).
- Discounts work on Spaces: "everything" includes them, and a Discount can target one Space or chosen Studio packages. Points and Rewards already cover both sides.

Names, prices and inclusions from the owner, 2026-12-29. The page addresses keep the earlier names. The 1-hour "Basic" is the Hourly price, so a customer can take more hours at that rate; "with cameras" adds three cameras.

| Space (address) | Basic, per hour (LKR) | Studio packages |
|---|---|---|
| Infinity Wall Studio (`infinity-room`) | 6,000 | Creator: 3 hours, 15,000. Full Day: 8 hours, 25,000 |
| Audio Recording Studio (`audio-studio`) | 4,000 | None |
| IMORA Resonance (`podcast-space`) | 5,000 | Creator: 3 hours, 12,000. Pro: 5 hours, 20,000. With cameras: Basic 1 hour 10,000, Creator 20,000, Pro 35,000 |
| IMORA Chromatic (`color-wall`) | 3,000 | Creator: 2 hours, 5,500. Pro: 5 hours, 12,500. Full Day: 8 hours, 20,000 |

## Add-ons

The Infinity Wall Studio and IMORA Chromatic pages list Add-ons after "Hire it". The items and their prices are **placeholders** in `src/lib/spaces/addons.ts` until the owner gives the real list (asked for 2027-01-01). They aren't in the Basket or its total; customers ask on WhatsApp.

## Calendar rules

- Open every day, 8 am to 8 pm, the same for all Spaces. The owner can change the hours and close single days.
- Whole hours, starting on the hour. Shortest hire 1 hour (2 until 2026-12-29), longest one opening day. More days are separate lines.
- 30 minutes between customers, so the next start is on the following hour.
- Booked at least 24 hours and at most 90 days ahead.
- The Studio calendar in the Admin is the master. The owner adds phone bookings, maintenance and Imora's own shoots to it.

## Booking a Slot

- Each Space is its own Basket line, with its own day, start time and hours. Everything in the Basket, Services included, is sent as one Booking.
- To hold a Slot a visitor gives a name and WhatsApp number. Members have theirs filled in. One number can have at most 3 Holds that aren't Confirmed.
- The site takes the Hold **before** WhatsApp opens, then shows until when it is held and an "Open WhatsApp" button. If the Slot has just gone, it says so and offers other times. Bookings without a Space work as before.
- A Hold lasts 24 hours. If the owner doesn't Confirm, only the Slot is freed. The Booking stays in the list marked "Hold ran out", and can still be Confirmed if the Slot is free.
- A Confirmed Booking is never closed by the 60-day rule before its session date.
- Only the owner changes or cancels a Slot, in the Admin. They can move it, or remove one Space from a Booking. Cancelling the Booking frees all its Slots.
- Two people can never hold the same Slot, even if they send at the same moment. The database enforces this, not only the page.

## Stages (each tested and committed on `dev`)

1. **The look.** The `/studio` panels, the four Space pages, homepage and footer wording. Data comes from one placeholder file.
2. **Admin.** Spaces, Hourly prices, Studio packages, photos, and Discounts on them. The data moves into the database. Each Space can then have several photos; stage 1 shows one. A fixed-amount Discount on a Space comes off each hour, and once off each Studio package.
3. **Calendar.** Opening hours, closed days, blocked times and phone bookings in the Admin. The opening hours on the Space pages, fixed text until then, follow the Admin.
4. **Booking.** Choosing a time, the Basket, Holds and Confirming. The privacy page is updated, because names and numbers of non-Members are now stored.

Stage 2 needs migration 0005 (`npm run db:setup`, which also loads the starter Spaces) on a database **before** its code is deployed there: every page that reads the Catalog, not only `/studio`, now reads the new tables. Done on the preview database 2026-12-28; the live one is still to do.

Stage 3 needs migration 0006 in the same way. It adds the Postgres extension `btree_gist`, which the two constraints that stop clashing Slots need. The gap is between customers only: blocked time can touch a customer's Slot, so the owner blocks clearing-up time too if a shoot needs it. The limits of 24 hours and 90 days are for visitors, not for the owner.

Stage 4 needs migration 0007 in the same way. Done on the preview database 2026-12-28; the live one is still to do. How it works:
- A Hold that ran out is marked `freed`, not deleted. Its Slot keeps its Space, day and hours, so it can still be Confirmed. The constraints can't look at the clock, so every transaction that takes time frees the lapsed Holds first.
- When a customer changes a Basket they already sent, the new Booking replaces the old one, which is Cancelled. This also works after its Hold ran out. Once any of it is Confirmed, the Basket can't change it. If the customer took the Space out and sends the Services just as the owner Confirms, the Services are saved as their own Booking beside it, and the Basket says so.
- The Basket asks the server how its Hold stands (`/api/holds`), because the owner may have Confirmed or Cancelled it. The Booking reference is the proof; the answer has no name or number.
- Moving a Booking's Slot keeps its Space and length, because the price was agreed for those. Confirm takes all Slots of a Booking or none.
- A phone booking with a price also becomes a Booking, so the job can earn Points. Without a price it only keeps the time.
- With a Confirmed Slot, the 60 days start after the session.
- The messages from `saveSlot` name the customer who has the time. They are for the Admin; visitors must never see them.
- The database doesn't check opening hours or closed days, so a day closed at the same moment as a Hold is taken only shows up in the list on the Opening hours page.

Known limits: phone numbers aren't checked, so someone could hold times under made-up numbers (at most 20 tries an hour from one connection), and each change to a Basket starts a new 24 hours. The owner sees every Hold and can Cancel it.

Testing uses the preview database only. **`dev` must not go to `main` while the prices are placeholders**, and the live site changes only when the owner approves the launch.
