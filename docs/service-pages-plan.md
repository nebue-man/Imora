# Service pages, Basket and Admin — agreed plan

Agreed with the project owner on 2026-12-13/14. Terms are defined in `/GLOSSARY.md`, and the admin decision is in `docs/adr/0001`.

## Scope

- **Clickable cards.** The six cards on the `/photography` Services screen open `/photography/{wedding|portrait|product|event|commercial|videography}`.
- **Phones.** The cards keep the same scroll animation, in one column of narrower cards that slide in one after another over the lens. Each card is tappable.
- **Fixed services.** There are always exactly six. The Admin edits what's inside each Service, not the list of Services.
- **Imora is in Sri Lanka.** Change the footer text from India to Sri Lanka. The WhatsApp number will be +94; it's still a placeholder (TODO) until the owner provides the real one.

## Service page (top to bottom)

1. A cover photo with the Service name and description.
2. **Sub-services**, one row each: name, description, inclusions, price and an Add button. The owner can mark an item "can be added more than once", which gives it a quantity control.
3. **Packages**, as cards: their contents, the package price, "Save LKR X" compared with the sum of the items' prices, and an Add button. A Package can contain Sub-services from other Services.
4. **Active Discounts**: the original price crossed out next to the reduced one.
5. The "Ready to make your next memory?" section, then the footer.

It uses the same dark look, fonts and header as `/photography`.

## Money rules

- Every Price is a fixed amount in LKR and is the final price. There's no tax or VAT line.
- **Discounts:** each has a name, is a percentage or a fixed LKR amount off, and targets a whole Service, chosen Sub-services or chosen Packages. Start and end dates are optional, and expired Discounts hide themselves.
- Only the **single best Discount** applies to an item. Discounts never stack.
- A Package follows the Service page it's on: that Service's discounts apply to it, other Services' don't.

## Basket and booking

- **One Basket across all Service pages**, kept in the visitor's browser.
- A basket button with an item count sits above the WhatsApp button and opens a side panel: items, quantities, discounts, total, and "Send booking on WhatsApp".
- The Basket always shows **current** prices. Hidden or deleted items are dropped, with a note such as "1 item is no longer available".
- The WhatsApp message lists each item with its price and any Discount, then the total, then "Preferred date: ___".
- No online payment. The owner confirms the date and takes payment outside the website.

## Admin (`/admin`)

- **Hosting:** Neon Postgres through Vercel. Photos (package photos and one cover per Service) go in Vercel Blob.
- **Accounts:** one owner account to start (email and password), with room for more later. Password resets are done by a developer with a command; there is no email reset.
- **What it edits:** Service description and cover photo; Sub-services, Packages, Inclusions and Discounts.
- **Going live:** saved edits appear on the site immediately. Each item has a Visible/Hidden switch.
- **Deleting** asks for confirmation. There is no undo or history.
- Works on phones.
- **Security:** not linked from the site and hidden from search engines; passwords stored hashed; 7-day sessions; locked for 15 minutes after 5 failed logins; no two-factor login.

## Stages (one commit or more each, each tested on its own)

1. Clickable cards (phone version included) and the six Service pages, using placeholder LKR data from a single data file.
2. Basket and WhatsApp booking.
3. Neon database and Admin; the placeholder data moves into the database. **Before this stage, the owner creates free Vercel and Neon accounts as `nebue-man`.**
4. Hosting on Vercel, publishing automatically from `main`.
