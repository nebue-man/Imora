# Members, Points and Rewards — agreed plan

Agreed with the project owner on 2026-12-19 in a grilling session. Terms are defined in `/GLOSSARY.md` (section "Members and Points"), and the sign-in decision is in `docs/adr/0002`.

## Why

All three goals count: more repeat customers, more word of mouth, and a list of customers who agreed to hear about offers. Referrals are **out of this phase**.

## Rules

### Members
- Joining is optional. Anyone can still book over WhatsApp without an account.
- Sign-in is email + password (Better Auth, ADR 0002). The site only sends emails about the account itself: joining, changing the email and resetting the password (Resend).
- One email and one phone number each belong to at most one Member.
- Joining asks for an email address first. The name, WhatsApp number and password are given after opening the link we send, and nothing else is stored before that. (Changed 2026-12-28: before, someone could join with another person's email and a password of their own, and the real owner's confirmation made that account work.)
- Email changes need the password, then approval from the current address, then the new address confirmed. Phone changes go through the Shop owner in /admin, because the phone number ties Rewards to the real WhatsApp sender.
- Sign-up has an **unticked** "Send me offers" box. The site gets a privacy page (Sri Lanka Personal Data Protection Act, No. 9 of 2022). Members can delete their own account.

### Welcome reward
- Placeholder: **2 Points**, added once the Member confirms their email.
- One-way fingerprints of the email and phone of everyone who got a Welcome reward are kept after deletion, so rejoining gives no second Welcome reward. The privacy page says so.

### Bookings
- Pressing "Book on WhatsApp" saves a Booking: the items, the Prices and Discounts shown at that moment, any Reward picked, and the Member if signed in.
- States: **Requested → Job done**, or **Cancelled**. Requested Bookings with no activity for **60 days** close themselves and release held Points.
- The Shop owner can add Bookings by hand (all Studio Hire for now, and plain WhatsApp chats), and attach any Booking to a Member by searching their phone number.
- Work marked Job done before someone joined earns no Points.

### Points
- Every Job done earns a placeholder **1 Point**. The owner can change the number on a single Booking when ticking Job done.
- The owner can add or remove Points by hand, with a required note shown in the Member's history.
- Points expire **12 months after the Member's last Job done** (placeholder). Held Points never expire.
- Studio Hire follows exactly the same rules. Studio packages come in a later phase.

### Rewards
- The owner sets **several levels** (placeholders: 10 Points = 15% off, 20 Points = 25% off), each with a **maximum LKR off** (placeholder LKR 25,000).
- Using a Reward is the Member's choice. In the Basket, a collapsed **"Use your Points"** section opens on click to show the Rewards they can use.
- A picked Reward appears in the WhatsApp message. Its Points are **held**: spent when the Booking is Job done, released if Cancelled.
- A Reward applies only when the Booking's WhatsApp number matches the Member's phone. The owner checks this when ticking Job done.
- For Studio Bookings, the owner applies Rewards in /admin.

### Discounts
- A Discount can now target **everything** (a sale for all customers, such as Black Friday). It is set up in /admin and added to the Basket automatically, with the original Price crossed out.
- Unchanged: when several Discounts fit an item, the **biggest wins** and they never add together.
- A Reward applies **on top of** the discounted price, within its cap.

### My account
One page with: Points balance and expiry date, progress to the next Reward, Bookings and their states, Points history (earned, held, spent, expired, adjusted), profile (name, email, phone, offers box), and Delete my account.

## Stages

One commit per stage, previewed on `dev` before going live.

1. **Members:** join, confirm email, sign in, reset password, privacy page, delete account, Welcome reward (with the fingerprints).
2. **Booking records:** saved from the Basket, added by hand in /admin, linked by phone; Requested, Job done and Cancelled states; 60-day auto-close; Points on Job done; hand adjustments.
3. **Rewards:** the "Use your Points" section in the Basket, held Points, levels and caps in /admin, and the everything-sale Discount.
4. **Expiry:** Points expire 12 months after the last Job done; held Points are exempt.

## Still needed from the owner

- Real numbers for every placeholder: Welcome reward, Points per job, Reward levels and caps, expiry period.
- A Resend account and a sending domain, for the account emails.
- The privacy page's contact details.

## Stage 1 setup (done in code on 2026-12-19)

Before Members work on a deployed site, in Vercel → Settings → Environment Variables, for **Production and Preview**:
- `BETTER_AUTH_SECRET` and `MEMBER_FINGERPRINT_SECRET`: random 32+ characters each (see `imora-next/.env.example`). Use different values for Production and Preview. Never change `MEMBER_FINGERPRINT_SECRET` on Production once Members exist.
- `RESEND_API_KEY` and `EMAIL_FROM`: from a Resend account with a verified sending domain. Without them, joining and password resets fail on a deployed site (local dev prints the emails instead).

Database: the new tables are in `drizzle/0001_members.sql`. `npm run db:setup` adds them. They were added to the **preview** database on 2026-12-19. Live gets them by running `db:setup` against the live database when this goes to `main`.

## Stage 2 notes (done in code on 2026-12-20)

- **Saving from the Basket.** Pressing "Send booking on WhatsApp" opens WhatsApp at once and saves the Booking in the background (`POST /api/bookings`, from this site only, 20 per visitor per hour). The message ends with a **Booking reference** such as `Booking ref: IM-7K3Q9P`. The browser sends only item references and quantities; Prices and Discounts are worked out again on the server. It also sends the total it showed: if that isn't today's total, higher or lower, no time is held and the customer sees the new one first (owner's choice, 2027-01-01). A signed-in Member with a confirmed email is attached at once. Someone who opens WhatsApp but never sends the message still leaves a Requested Booking, which closes itself after 60 days.
- **Admin.** /admin/bookings lists Bookings by state and finds them by reference, phone or name. "Add by hand" covers Studio Hire and plain WhatsApp chats. On a Booking: attach a Member by searching their phone, detach (Requested only), Job done (with the number of Points for that job), Cancel, and **Keep open**. Keep open counts as activity, for work booked more than 60 days ahead. /admin/members finds Members; each Member's page shows Points, history and Bookings, adds or removes Points with a note, and changes their WhatsApp number.
- **Points.** Job done and its Points are written in one step, at most once per Booking, and only to the Member attached at that moment. Attaching after Job done gives nothing. Removing Points can't take a balance below 0.
- **60-day rule.** "Activity" means: created, attached, detached or Keep open. The clean-up runs whenever Bookings or a Member's Points are read, and before Points change. Pressing Job done, Add Reward or Keep open on a Booking past its 60 days still works if nothing has closed it yet. There is no scheduled job.
- **Phone changes** by the owner also store the new number's Welcome fingerprint, so it can't earn a second Welcome reward.
- **Not yet:** reopening a Cancelled Booking. The privacy page doesn't yet say that Booking records (with name and phone) are kept after a Member deletes their account.
- Database: `drizzle/0002_bookings.sql`, applied to the **preview** database on 2026-12-20. Live gets it from `npm run db:setup` against the live database when this goes to `main`.

## Stage 3 notes (done in code on 2026-12-25)

- **Holding Points.** The picked Reward is saved on the Booking with its terms at that moment. Points are "held" simply because they are on a Requested Booking, so cancelling, the 60-day rule, detaching and removing the Reward all free them with no further step. Job done spends them in the same transaction. The Member is locked while Points are held or removed, so two Bookings sent at once can't use the same Points.
- **Basket.** "Use your Points" is closed until clicked. Guests see a sign-in link there. The Reward and the total after it are in the WhatsApp message. The Reward is saved in the same step as the Booking and its Hold. If it can't be used after all, nothing is held: the Basket takes it off, shows the new total, and the customer presses again (owner's choice, 2027-01-01). A page opened before that change doesn't send its total, so it is still held as before: at today's Price, and without a Reward it can't have.
- **Changing a sent Basket** makes a new Booking, which replaces the one that was held: that one is Cancelled in the same step, so its Points can go on the new one. Once the owner has Confirmed it, it stays.
- **Admin.** /admin/rewards sets the levels and their caps. On a Requested Booking the owner can add or remove a Reward (this is how Studio Hire uses them). Job done with a Reward needs a tick that the message came from the Member's number.
- **Deleting an account** takes the Reward off that Member's Requested Bookings. Finished Bookings keep the total that was agreed.
- **Discounts** can apply to Everything. A fixed amount comes off each item, not off the whole Basket.
- **Not in /admin yet:** the Welcome reward and Points per job are still set in code.
- Database: `drizzle/0003_rewards.sql`, which also adds the two placeholder levels. Applied to the **preview** database on 2026-12-25. Live gets it from `npm run db:setup` against the live database when this goes to `main`.

## Stage 4 notes (done in code on 2026-12-25)

- **When.** Points can be used through the same calendar day 12 months after the last Job done, in Sri Lankan time (`src/lib/points/expiry.ts`).
- **Two cases the plan didn't cover** (confirmed by the owner on 2026-12-25): with no Job done yet, Points such as the Welcome reward don't expire; and Points added after the last job, for example by hand, restart the 12 months for the whole balance.
- **Held Points** don't expire. If their Booking is Cancelled, or the Reward removed, after the 12 months are over, they expire then.
- **Finished work attached to a Member later** earns nothing, so it doesn't restart or start the 12 months either. Each Booking records whether its job counted (`job_counted`). A job done with 0 Points does count (confirmed by the owner on 2026-12-25).
- **No scheduled job.** Points that ran out are written off the next time anything reads the Member's Points (My account, the Basket, /admin), and before a Job done restarts the 12 months. The history entry is dated the day they ran out, or the day a Cancelled Booking stopped holding them.
- **My account** shows the last day to use them; so does the Member's page in /admin. No email is sent about it (agreed: only account emails exist).
- Database: `drizzle/0004_job_counted.sql`, applied to the **preview** database on 2026-12-25. Live gets it from `npm run db:setup` against the live database when this goes to `main`.
