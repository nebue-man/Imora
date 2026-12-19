# Better Auth in our own database for Member sign-in

Members join and sign in with email and password, need their email confirmed, and can reset a password and delete their account. On 2026-12-19 we chose the open-source Better Auth library, storing Members in Imora's own Neon database. The alternatives were more hand-written login code like `/admin`'s, or the hosted Neon Auth that Vercel attached to the project. Email confirmation and password resets are where hand-written login code usually goes wrong, and keeping Members in our database means Members, Bookings and Points share one database and one backup.

## Considered options

- **Hand-written, like `/admin`:** no new dependency, but we would own every confirmation, reset and session edge case for many strangers instead of one owner.
- **Hosted Neon Auth:** the same library run by Neon. Members would live outside our tables, and every Points query would cross a service boundary.
- **Better Auth in our database (chosen):** a maintained library with a Drizzle adapter. It needs an email-sending service (Resend) for confirmation and reset emails only.

## Consequences

- `/admin` keeps its own login. Shop owner and Member sign-in stay separate, so a Member account can never reach the Admin.
- Moving away later means migrating the Member tables and every session.
