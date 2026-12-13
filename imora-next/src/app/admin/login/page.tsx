import { redirect } from 'next/navigation'
import { currentAdmin } from '@/lib/admin/session'
import { loginAction } from '@/lib/admin/actions'
import { ActionForm } from '@/components/admin/ActionForm'

export default async function LoginPage() {
  if (await currentAdmin()) redirect('/admin')
  return (
    <main className="ad-main ad-login">
      <h1>Imora Admin</h1>
      <ActionForm action={loginAction} submitLabel="Log in">
        <label className="ad-field">
          <span className="ad-label">Email</span>
          <input name="email" type="email" autoComplete="username" required />
        </label>
        <label className="ad-field">
          <span className="ad-label">Password</span>
          <input name="password" type="password" autoComplete="current-password" required />
        </label>
      </ActionForm>
      <p className="ad-hint">Forgot the password? Ask the developer to reset it.</p>
    </main>
  )
}
