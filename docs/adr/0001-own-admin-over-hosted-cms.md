# Own admin page instead of a hosted CMS

The shop owner needs to manage Sub-services, Packages, Prices and Discounts without a developer. On 2026-12-13 the project owner chose to build our own login-only Admin at `/admin`, backed by Neon Postgres on Vercel, with photos in Vercel Blob. A hosted CMS (Sanity) was recommended instead, because it would have meant no login, security or editing screens to build. The project owner preferred to keep editing inside Imora's own website.

## Considered options

- **Hosted CMS (Sanity):** the least to build and maintain. The editing dashboard lives outside the site.
- **Google Sheet:** the cheapest option, but one mistyped cell can break a page, and there's no proper form.
- **Own Admin (chosen):** fully custom. We own the login and its security: hashed passwords, 7-day sessions and a lockout after 5 failed attempts. Password resets are done by a developer until an email service exists.

## Consequences

- Login security and database backups are our responsibility. A hosted service won't cover them for us.
- Moving to a CMS later would mean migrating the data out of Postgres and removing `/admin`.
