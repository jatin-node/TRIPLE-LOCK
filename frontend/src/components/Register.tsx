
import { useState } from 'react'
import { ArrowRight } from 'lucide-react'
import PasswordField from './PasswordField'

interface RegisterProps {
  onRegister: (email: string, password: string) => void
  onLogin: () => void
  error: string
}

function Register({ onRegister, onLogin, error }: RegisterProps) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()

    if (password !== confirmPassword) {
      return
    }

    if (password.length < 8) {
      return
    }

    onRegister(email, password)
  }

  return (
    <>
      <div className="eyebrow">USER AUTHENTICATION APPLICATION</div>
      <h1>Create your account</h1>
      <p className="subtitle">
        Register and secure your account with an authenticator.
      </p>

      <form onSubmit={handleSubmit}>
        <label htmlFor="register-email">Organizational email</label>
        <input
          id="register-email"
          type="email"
          placeholder="name@organization.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />

        <PasswordField
          id="register-password"
          label="Password"
          value={password}
          onChange={setPassword}
          autoComplete="new-password"
        />

        <PasswordField
          id="confirm-password"
          label="Confirm password"
          value={confirmPassword}
          onChange={setConfirmPassword}
          placeholder="Re-enter your password"
          autoComplete="new-password"
        />

        {error && <p className="inline-error">{error}</p>}

        <button className="primary-button" type="submit">
          Create account <ArrowRight size={17} />
        </button>
      </form>

      <p className="switch-mode">
        Already have an account?{' '}
        <button type="button" onClick={onLogin}>
          Sign in
        </button>
      </p>
    </>
  )
}

export default Register
