# Our own studio calendar instead of Google Calendar

Visitors need to see when a Space is free and hold a time. On 2026-12-27 we chose to keep the Studio calendar in Imora's own database, managed in `/admin`. The alternative was to connect the owner's Google Calendar. A Hold must be taken in the same step that saves the Booking, or two customers can get the same time. Our own database can guarantee that and an outside calendar can't.

## Considered options

- **No calendar, preferred date only:** the least work, but visitors would ask for times that are already taken.
- **Google Calendar as the master:** familiar on a phone. It adds a Google login to maintain, delays between the two calendars, and no way to stop two simultaneous Holds.
- **Own calendar in the Admin (chosen):** one place for Bookings, Holds and blocked time.

## Consequences

- The free times are only right if the owner also enters phone bookings, maintenance and Imora's own shoots.
- A one-way copy to Google Calendar can be added later without changing which one is the master.
