'use client'
import Link from 'next/link'
import { formatLKR } from '@/lib/services/pricing'
import { pointsText, rewardFor, rewardProgress, type MemberPoints, type RewardLevel } from '@/lib/rewards/rules'

interface Props {
  points: MemberPoints
  /** The Basket's total before any Reward. */
  total: number
  picked: RewardLevel | null
  onPick: (id: number | null) => void
  onLeave: () => void
}

/** "Use your Points": closed until clicked, then the Rewards this Member can put on the Basket. */
export default function UsePoints({ points, total, picked, onPick, onLeave }: Props) {
  return (
    <details className="bk-rewards">
      <summary>Use your Points</summary>
      {points.signedIn ? <Options points={points} total={total} picked={picked} onPick={onPick} /> : (
        <p className="bk-rewards-note">
          <Link href="/sign-in" onClick={onLeave}>Sign in</Link> to use your Points, or{' '}
          <Link href="/join" onClick={onLeave}>join</Link> to start earning them.
        </p>
      )}
    </details>
  )
}

function Options({ points, total, picked, onPick }: Omit<Props, 'points' | 'onLeave'> & { points: MemberPoints & { signedIn: true } }) {
  const { usable, next } = rewardProgress(points.levels, points.available)
  // A Reward just sent with this Basket has its Points held, but it is still this Basket's Reward.
  const options = picked && !usable.some((l) => l.id === picked.id) ? [...usable, picked] : usable
  return (
    <>
      <p className="bk-rewards-note">
        You have {pointsText(points.available)} to use.
        {points.held > 0 && ` ${pointsText(points.held)} ${points.held === 1 ? 'is' : 'are'} held for Bookings you’ve already sent. If you no longer want one of those, tell us on WhatsApp.`}
      </p>
      {options.length > 0 && (
        <fieldset className="bk-rewards-options">
          <legend className="bk-sr">Pick a Reward</legend>
          <label>
            <input type="radio" name="bk-reward" checked={!picked} onChange={() => onPick(null)} />
            <span>Keep saving my Points</span>
          </label>
          {options.map((l) => (
            <label key={l.id}>
              <input type="radio" name="bk-reward" checked={picked?.id === l.id} onChange={() => onPick(l.id)} />
              <span>
                {l.percent}% off for {pointsText(l.points)}
                <small>Saves {formatLKR(rewardFor(l, total).off)} here (up to {formatLKR(l.maxOff)})</small>
              </span>
            </label>
          ))}
        </fieldset>
      )}
      {next && <p className="bk-rewards-note">{pointsText(next.missing)} more for {next.level.percent}% off.</p>}
    </>
  )
}
