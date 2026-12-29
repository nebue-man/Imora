'use client'
import { useState } from 'react'
import { useBasket } from '@/components/basket/BasketProvider'
import { Price } from '@/components/services/Pricing'
import { longestHire, MAX_DAYS_AHEAD, timeText, weekOf, whenText } from '@/lib/calendar/rules'
import { freeTimes, timesFor } from '@/lib/calendar/times'
import { addDays, todayInColombo, utcDate } from '@/lib/services/day'
import { formatLKR } from '@/lib/services/pricing'
import type { Day } from '@/lib/services/types'
import type { SpacePageData } from '@/lib/spaces'
import { hoursText, MIN_HOURS, theSpace } from '@/lib/spaces/types'
import { useStudioTimes } from './useStudioTimes'

const BY_THE_HOUR = 'hour'
/** Beside packages called Creator and Pro, the Hourly price is the owner's "Basic". */
const hourlyName = (hasPackages: boolean) => (hasPackages ? 'Basic' : 'By the hour')
const monthName = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const fullDay = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const monthOf = (day: Day) => day.slice(0, 7)

/** The weeks of a month, Monday first, with the days outside it left empty. */
function weeksOf(month: string): (Day | null)[][] {
  const weeks: (Day | null)[][] = []
  for (let day = weekOf(`${month}-01`)[0]; day < `${month}-32`; day = addDays(day, 7)) {
    weeks.push(weekOf(day).map((d) => (monthOf(d) === month ? d : null)))
  }
  return weeks
}

/** The ways to hire a Space, and picking a free day and time for one of them. */
export default function HireSpace({ space, packages, askHref }: Pick<SpacePageData, 'space' | 'packages'> & { askHref: string }) {
  const { basket, dispatch, open, hold } = useBasket()
  const { loaded, failed, refresh } = useStudioTimes(true)
  const [option, setOption] = useState(BY_THE_HOUR)
  const [hourly, setHourly] = useState(MIN_HOURS)
  const [pickedDay, setPickedDay] = useState<Day | null>(null)
  const [pickedStart, setPickedStart] = useState<number | null>(null)
  const [pickedMonth, setPickedMonth] = useState<string | null>(null)

  const pkg = packages.find((p) => p.id === option)
  const hours = pkg?.hours ?? hourly
  const price = pkg ? pkg.pricing.final : space.hourly.final * hours

  const now = loaded?.at ?? new Date(0)
  const first = todayInColombo(now)
  const last = addDays(first, MAX_DAYS_AHEAD)
  const holding = hold.kept?.standing.state === 'held' ? hold.kept.standing.times : []
  const times = loaded && timesFor(loaded.times, basket.items.flatMap((i) => i.slot ?? []), holding)
  const free = new Map(
    times ? Array.from({ length: MAX_DAYS_AHEAD + 1 }, (_, i) => addDays(first, i)).map((d) => [d, freeTimes(space.slug, d, hours, times, now)]) : [],
  )
  const firstFree = [...free].find(([, t]) => t.length > 0)?.[0]
  const day = pickedDay && free.get(pickedDay)?.length ? pickedDay : firstFree
  const slots = (day && free.get(day)) || []
  const slot = slots.find((t) => t.startHour === pickedStart)
  const month = pickedMonth ?? monthOf(day ?? first)

  const choose = (id: string) => {
    setOption(id)
    document.getElementById('times')?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  }
  const add = () => {
    if (!slot) return
    const { day, startHour, endHour } = slot
    dispatch({ type: 'add', kind: pkg ? 'studioPackage' : 'spaceHour', id: pkg?.id ?? space.slug, repeatable: false, time: { day, startHour, endHour } })
    setPickedStart(null)
    open()
  }

  return (
    <>
      <div className="sp-packages">
        <article className="sp-package">
          <h3>{hourlyName(packages.length > 0)}</h3>
          <p className="sp-desc">{hoursText(MIN_HOURS)}, or as many as you need.{space.inclusions.length > 0 && ' These come with every hire:'}</p>
          <ul className="sp-contents">
            {space.inclusions.map((inc) => <li key={inc}>{inc}</li>)}
          </ul>
          <div className="sp-buy">
            <Price pricing={space.hourly} per="per hour" />
            <button type="button" className="bk-add" onClick={() => choose(BY_THE_HOUR)} aria-label={`Pick a time for ${theSpace(space.name)} by the hour`}>Pick a time</button>
          </div>
        </article>
        {packages.map((p) => (
          <article className="sp-package" key={p.id}>
            <h3>{p.name}</h3>
            <p className="sp-desc">{hoursText(p.hours)}{space.inclusions.length + p.inclusions.length > 0 && ', with:'}</p>
            <ul className="sp-contents">
              {[...new Set([...p.inclusions, ...space.inclusions])].map((inc) => <li key={inc}>{inc}</li>)}
            </ul>
            <div className="sp-buy">
              <Price pricing={p.pricing} />
              <button type="button" className="bk-add" onClick={() => choose(p.id)} aria-label={`Pick a time for ${theSpace(space.name)}, ${p.name} package`}>Pick a time</button>
            </div>
          </article>
        ))}
      </div>

      <div className="hire" id="times">
        <div className="hire-what">
          <h3>Pick a time</h3>
          <label className="hire-field">
            <span>Hire</span>
            <select value={option} onChange={(e) => setOption(e.target.value)}>
              <option value={BY_THE_HOUR}>{packages.length > 0 ? 'Basic, by the hour' : 'By the hour'}</option>
              {packages.map((p) => <option key={p.id} value={p.id}>{p.name}, {hoursText(p.hours)}</option>)}
            </select>
          </label>
          {!pkg && (
            <label className="hire-field">
              <span>For</span>
              <select value={hourly} onChange={(e) => setHourly(Number(e.target.value))}>
                {Array.from({ length: Math.max(1, (times ? longestHire(times) : 12) - MIN_HOURS + 1) }, (_, i) => MIN_HOURS + i).map((h) => (
                  <option key={h} value={h}>{hoursText(h)}</option>
                ))}
              </select>
            </label>
          )}
        </div>

        {!times ? (
          <p className="hire-note" role="status">
            {failed ? <>We couldn&rsquo;t load the free times. <button type="button" onClick={refresh}>Try again</button> or <a href={askHref} target="_blank" rel="noopener noreferrer">ask on WhatsApp</a>.</> : 'Loading free times…'}
          </p>
        ) : !day ? (
          <p className="hire-note" role="status">
            Nothing is free for {hoursText(hours)} in the next {MAX_DAYS_AHEAD} days. <a href={askHref} target="_blank" rel="noopener noreferrer">Ask us on WhatsApp</a>.
          </p>
        ) : (
          <div className="hire-pick">
            <div>
              <div className="hire-month">
                <button type="button" onClick={() => setPickedMonth(monthOf(addDays(`${month}-01`, -1)))} disabled={month <= monthOf(first)} aria-label="Month before">←</button>
                <strong aria-live="polite">{monthName.format(utcDate(`${month}-01`))}</strong>
                <button type="button" onClick={() => setPickedMonth(monthOf(addDays(`${month}-28`, 7)))} disabled={month >= monthOf(last)} aria-label="Month after">→</button>
              </div>
              <table className="hire-days">
                <thead><tr>{WEEKDAYS.map((d) => <th key={d} scope="col">{d}</th>)}</tr></thead>
                <tbody>
                  {weeksOf(month).map((week, n) => (
                    <tr key={n}>
                      {week.map((d, i) => (
                        <td key={i}>
                          {d && (
                            <button
                              type="button"
                              disabled={!free.get(d)?.length}
                              aria-pressed={d === day}
                              aria-label={`${fullDay.format(utcDate(d))}${free.get(d)?.length ? '' : ', nothing free'}`}
                              onClick={() => { setPickedDay(d); setPickedMonth(monthOf(d)) }}
                            >
                              {Number(d.slice(8))}
                            </button>
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div>
              <p className="hire-day">{fullDay.format(utcDate(day))}</p>
              <div className="hire-times" role="group" aria-label={`Free times on ${fullDay.format(utcDate(day))}`}>
                {slots.map((t) => (
                  <button key={t.startHour} type="button" className="hire-time" aria-pressed={t === slot} onClick={() => setPickedStart(t.startHour)}>{timeText(t)}</button>
                ))}
              </div>
              <div className="hire-add">
                <p role="status">{slot ? <>{whenText(slot)}<strong>{formatLKR(price)}</strong></> : 'Pick a start time.'}</p>
                <button type="button" className="bk-send" disabled={!slot} onClick={add}>Add to basket</button>
              </div>
            </div>
          </div>
        )}
      </div>
    </>
  )
}
