'use client'
import Link from 'next/link'
import { timeText, type SlotTime } from '@/lib/calendar/rules'
import { otherTimes, timesFor, type StudioTimes } from '@/lib/calendar/times'
import { formatDay } from '@/lib/services/day'

interface Props {
  gone: SlotTime
  loaded: { times: StudioTimes; at: Date } | null
  /** The other hires in this Basket, which are as good as taken. */
  others: SlotTime[]
  /** What this visitor holds now. */
  holding: SlotTime[]
  onPick: (time: SlotTime) => void
  onLeave: () => void
}

/** Under a Basket line whose time someone else just took: the nearest times that are still free. */
export default function OtherTimes({ gone, loaded, others, holding, onPick, onLeave }: Props) {
  const free = loaded ? otherTimes(gone, timesFor(loaded.times, others, holding), loaded.at) : []
  return (
    <div className="bk-gone" role="alert">
      <p>This time is no longer free.{free.length > 0 && ` Free on ${formatDay(free[0].day)}:`}</p>
      {free.length > 0 && (
        <div className="hire-times">
          {free.map((t) => (
            <button key={t.startHour} type="button" className="hire-time" onClick={() => onPick(t)}>{timeText(t)}</button>
          ))}
        </div>
      )}
      <Link href={`/studio/${gone.space}#times`} onClick={onLeave}>See all free times</Link>
    </div>
  )
}
