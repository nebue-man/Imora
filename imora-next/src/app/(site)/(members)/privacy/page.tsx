import type { Metadata } from 'next'
import Link from 'next/link'

// TODO(owner): have this checked against Sri Lanka's Personal Data Protection Act,
// No. 9 of 2022, and confirm the contact address before launch.
export const metadata: Metadata = {
  title: 'Privacy | Imora',
  description: 'What Imora keeps about Members and customers, why, and how to have it removed.',
  robots: { index: true, follow: true },
}

const CONTACT = 'hello@imora.studio'

export default function PrivacyPage() {
  return (
    <article className="mb-wide mb-prose">
      <h1>Privacy</h1>
      <p className="mb-lead">Last updated 28 December 2026. Imora is a photography, film and studio business in Sri Lanka.</p>

      <h2>What we keep about Members</h2>
      <ul>
        <li>Your name, email address and WhatsApp number, so you can sign in and so we can match your Bookings to you.</li>
        <li>Your password, stored only in a scrambled form we can’t read back.</li>
        <li>Your Points history: what you earned, spent or let expire, and when.</li>
        <li>A record of each Booking you send us: the reference, your name and WhatsApp number, what you booked, the prices, any Reward you used and the total.</li>
        <li>Whether you ticked “Send me offers”. We only email offers if you did, and you can untick it on your account page at any time.</li>
        <li>If you ask to join but don’t finish: only the email address you typed, with the link we sent to it.</li>
      </ul>

      <h2>What we keep if you book without an account</h2>
      <ul>
        <li>When you book a studio Space: your name and WhatsApp number, the Space, the day and time, the prices and the total. We need them to keep the time for you and to reach you about it. If someone books by phone, we write down the same details. We may add a short note for ourselves, such as what was agreed.</li>
        <li>When you send any other Booking: what you booked, the prices and the total. We only get your name and number from your WhatsApp message.</li>
        <li>Your IP address, only to count attempts so nobody can flood the site with Bookings.</li>
      </ul>
      <p>The site shows other visitors which times are taken, never who has them.</p>
      <p>Your basket is stored in your own browser, with the message for a time we’re holding for you. It isn’t used to follow you.</p>
      <p>Nothing here is deleted automatically yet. We keep Bookings as our business record, and you can ask us to remove yours (see “Your rights” below).</p>

      <h2>What we use it for</h2>
      <p>To arrange the Bookings you send us, to run your account and your Points, to send the emails your account needs (confirming your email address, changing it, and resetting your password), and, only if you agreed, to tell you about offers. We don’t sell your details or share them for anyone else’s marketing.</p>

      <h2>Who else handles it</h2>
      <p>Our website is hosted by Vercel, our database by Neon, and emails are sent through Resend. They store or pass on your details only to provide those services to us.</p>

      <h2>Deleting your account</h2>
      <p>You can delete your account yourself on your <Link className="mb-inline" href="/account">account page</Link>. Your name, email address, WhatsApp number, password and Points are then removed for good. Bookings that aren’t finished yet go back to their price without a Reward.</p>
      <p>We keep the records of your Bookings, including the name and WhatsApp number on them, because they are our business record of the work booked with us. They are no longer linked to an account. If you want them removed too, email us (see below) and we’ll remove them unless we still need them for our business records.</p>
      <p>We also keep a one-way code made from your email address and from your phone number. It can’t be turned back into either, and it contains no other details. It only lets us see that this email or number already received a Welcome reward, so the reward can’t be claimed twice by deleting and joining again.</p>

      <h2>Your rights</h2>
      <p>These apply whether or not you have an account. You can ask what we hold about you, ask us to correct it, or ask us to delete it. Email <a className="mb-inline" href={`mailto:${CONTACT}`}>{CONTACT}</a> and we’ll reply within a reasonable time.</p>
    </article>
  )
}
