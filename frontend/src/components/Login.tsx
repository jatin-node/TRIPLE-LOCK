
import { useState } from 'react'
import { ArrowRight, Fingerprint } from 'lucide-react'
import PasswordField from './PasswordField'

interface LoginProps {
  onAuthenticate: (email: string, password: string) => void
  onPasskey: () => void
  passkeyLoading: boolean
  loading: boolean
  onRegister: () => void
  error: string
}

function Login({
  onAuthenticate,
  onPasskey,
  passkeyLoading,
  loading,
  onRegister,
  error
}: LoginProps) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')

  return (
    <>
      <div className="eyebrow">USER AUTHENTICATION APPLICATION</div>
      <h1>Welcome back</h1>
      <p className="subtitle">
        Authenticate to continue to your organization.
      </p>

      <form onSubmit={(e) => {
        e.preventDefault()
        onAuthenticate(email, password)
      }}>
        <label htmlFor="email">Organizational email</label>
        <input
          id="email"
          type="email"
          placeholder="name@organization.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          autoComplete="username"
          required
        />

        <PasswordField
          id="password"
          label="Password"
          value={password}
          onChange={setPassword}
        />

        {error && <p className="inline-error">{error}</p>}

        <button className="primary-button" type="submit" disabled={loading || passkeyLoading}>
          {loading ? 'Checking…' : <>Authenticate <ArrowRight size={17} /></>}
        </button>
      </form>

      <button className="secondary-button passkey-button" type="button" onClick={onPasskey} disabled={passkeyLoading || loading}>
        <Fingerprint size={18} />
        {passkeyLoading ? 'Checking passkey…' : 'Sign in with a passkey'}
      </button>

      <p className="switch-mode">
        New to TRIPLE-LOCK?{' '}
        <button type="button" onClick={onRegister}>
          Create an account
        </button>
      </p>
    </>
  )
}

export default Login
