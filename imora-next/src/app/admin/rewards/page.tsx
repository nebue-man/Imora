import { requireAdmin } from '@/lib/admin/session'
import { deleteRewardLevel, saveRewardLevel } from '@/lib/rewards/actions'
import { rewardLevels } from '@/lib/rewards/db'
import { rewardLabel, type RewardLevel } from '@/lib/rewards/rules'
import { AdminBar } from '@/components/admin/AdminBar'
import { ActionForm } from '@/components/admin/ActionForm'
import { TextField } from '@/components/admin/fields'

function LevelFields({ level }: { level?: RewardLevel }) {
  return (
    <div className="ad-row">
      <TextField name="points" label="Points needed" inputMode="numeric" defaultValue={level?.points} />
      <TextField name="percent" label="Percentage off" inputMode="numeric" defaultValue={level?.percent} />
      <TextField name="maxOff" label="Most it can take off (LKR)" inputMode="numeric" defaultValue={level?.maxOff.toLocaleString('en-US')} />
    </div>
  )
}

export default async function RewardsAdminPage({ searchParams }: { searchParams: Promise<{ saved?: string; deleted?: string }> }) {
  const admin = await requireAdmin()
  const [{ saved, deleted }, levels] = await Promise.all([searchParams, rewardLevels()])
  return (
    <>
      <AdminBar email={admin.email} />
      <main className="ad-main">
        <h1>Rewards</h1>
        {saved && <p className="ad-note" role="status">Saved. It’s live on the site now.</p>}
        {deleted && <p className="ad-note" role="status">Deleted.</p>}
        <p className="ad-hint">
          What Members can spend their Points on. A Reward comes off the total after any Discount, up to the most you set here.
          Changes only affect new Bookings: one that already has a Reward keeps the terms it was sent with.
        </p>
        {levels.length === 0 && <p className="ad-hint">No Rewards yet, so Members can only save their Points.</p>}
        {levels.map((l) => (
          <section key={l.id} className="ad-section" aria-labelledby={`h-${l.id}`}>
            <h2 id={`h-${l.id}`}>{rewardLabel(l)}</h2>
            <ActionForm action={saveRewardLevel.bind(null, l.id)} submitLabel="Save" inline>
              <LevelFields level={l} />
            </ActionForm>
            <ActionForm action={deleteRewardLevel.bind(null, l.id)} submitLabel="Delete" inline danger confirm={`Delete “${rewardLabel(l)}”? This can’t be undone.`} />
          </section>
        ))}
        <section className="ad-section" aria-labelledby="h-new">
          <h2 id="h-new">Add a Reward</h2>
          <ActionForm action={saveRewardLevel.bind(null, null)} submitLabel="Add Reward" inline>
            <LevelFields />
          </ActionForm>
        </section>
      </main>
    </>
  )
}
