
import { useState } from 'react'
import { ArrowRight } from 'lucide-react'
import PasswordField from './PasswordField'

interface LoginProps {
  onAuthenticate: (email: string, password: string) => Promise<void>
  onFaceScan: (email: string) => void
  onRegister: () => void
  error: string
  loading: boolean
}

function Login({
  onAuthenticate,
  onFaceScan,
  onRegister,
  error,
  loading,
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
        void onAuthenticate(email, password)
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
          minLength={12}
          placeholder="At least 12 characters"
        />

        {error && <p className="inline-error">{error}</p>}

        <button className="primary-button" type="submit" disabled={loading}>
          {loading ? 'Signing in…' : 'Authenticate'} {!loading && <ArrowRight size={17} />}
        </button>

        <button
          className="secondary-button"
          type="button"
          onClick={() => onFaceScan(email)}
          disabled={loading}
        >
          Use face or device verification
        </button>
      </form>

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
