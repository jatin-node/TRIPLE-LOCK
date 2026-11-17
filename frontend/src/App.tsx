
import { useState } from 'react'
import axios from 'axios'
import { getApiErrorMessage } from './services/apiError'

import Login from './components/Login'
import Register from './components/Register'
import MfaSetup from './components/MfaSetup'
import MfaChallenge, { type MfaFactor } from './components/MfaChallenge'

import { ShieldCheck, X } from 'lucide-react'
import api from './services/api'

type AuthMode = 'login' | 'register'
type AuthResult = 'success' | 'failure' | null

function App() {
  const [mode, setMode] = useState<AuthMode>('login')
  const [result, setResult] = useState<AuthResult>(null)
  const [error, setError] = useState('')
  const [isRegistering, setIsRegistering] = useState(false)
  const [isAuthenticating, setIsAuthenticating] = useState(false)
  const [mfaTransactionId, setMfaTransactionId] = useState('')
  const [availableFactors, setAvailableFactors] = useState<MfaFactor[]>([])
  const [mfaSetupTransactionId, setMfaSetupTransactionId] = useState('')
  const [registrationTransactionId, setRegistrationTransactionId] = useState('')

  async function handleLogin(email: string, password: string) {
    setError('')

    if (!email.trim()) {
      setError('Please enter your email address.')
      return
    }

    if (password.length < 12) {
      setError('Password must contain at least 12 characters.')
      return
    }

    setIsAuthenticating(true)
    try {
      const response = await api.post('/auth/login', { email, password })
      if (response.data.data.requiresMfa) {
        setMfaTransactionId(response.data.data.authTransactionId)
        setAvailableFactors(response.data.data.availableFactors || [])
      }
      else if (response.data.data.requiresMfaSetup) setMfaSetupTransactionId(response.data.data.authTransactionId)
      else setResult('success')
    } catch (err) {
      setError(axios.isAxiosError(err) ? getApiErrorMessage(err) : 'Unable to sign in.')
    } finally {
      setIsAuthenticating(false)
    }
  }

  // Actual user registration through the backend
  async function handleRegister(
    name: string,
    email: string,
    password: string
  ) {
    if (isRegistering) return

    setError('')
    setIsRegistering(true)

    try {
      const response = await api.post('/auth/register', {
        name,
        email,
        password,
      })

      setRegistrationTransactionId(response.data.data.authTransactionId)
    } catch (err) {
      if (axios.isAxiosError(err)) {
        const serverMessage = err.response?.data?.message

        setError(serverMessage || getApiErrorMessage(err))
      } else {
        setError('An unexpected error occurred.')
      }
    } finally {
      setIsRegistering(false)
    }
  }

  async function finishMfa() {
    await api.post('/auth/complete', { authTransactionId: mfaTransactionId })
    setMfaTransactionId('')
    setResult('success')
  }

  async function finishMfaSetup() {
    await api.post('/auth/complete', { authTransactionId: mfaSetupTransactionId })
    setMfaSetupTransactionId('')
    setResult('success')
  }

  function reset() {
    setResult(null)
    setError('')
    setRegistrationTransactionId('')
    setMfaTransactionId('')
    setAvailableFactors([])
    setMfaSetupTransactionId('')
  }

  function closeResult() {
    if (result === 'success' && mode === 'register') {
      switchMode('login')
      return
    }
    reset()
  }

  function switchMode(nextMode: AuthMode) {
    setMode(nextMode)
    setError('')
    setResult(null)
    setMfaTransactionId('')
    setAvailableFactors([])
    setMfaSetupTransactionId('')
    setRegistrationTransactionId('')
  }

  return (
    <main className="app-shell">
      <section className="auth-card">
        {result ? (
          <div className="result-panel">
            <div className={`result-icon ${result}`}>
              {result === 'success'
                ? <ShieldCheck size={30} />
                : <X size={30} />}
            </div>

            <h2>
              {result === 'success'
                ? mode === 'login'
                  ? 'Authentication successful'
                  : 'Registration successful'
                : 'Verification failed'}
            </h2>

            <p>
              {result === 'success'
                ? mode === 'register'
                  ? 'Your email is verified. Your account is ready; sign in to continue.'
                  : "You're signed in. Your session is active."
                : 'We could not verify your identity. Please try again.'}
            </p>

            <button
              className="primary-button"
              onClick={closeResult}
            >
              {result !== 'success'
                ? 'Try again'
                : mode === 'register'
                  ? 'Continue to sign in'
                  : 'Back to sign in'}
            </button>
          </div>
        ) : mode === 'login' && mfaSetupTransactionId ? (
          <MfaSetup authTransactionId={mfaSetupTransactionId} onComplete={finishMfaSetup} />
        ) : mode === 'login' && mfaTransactionId ? (
          <MfaChallenge authTransactionId={mfaTransactionId} availableFactors={availableFactors} onComplete={finishMfa} />
        ) : mode === 'login' ? (
          <Login
            onAuthenticate={handleLogin}
            onRegister={() => switchMode('register')}
            error={error}
            loading={isAuthenticating}
          />
        ) : registrationTransactionId ? (
          <MfaSetup authTransactionId={registrationTransactionId} allowedMethods={['email']} onComplete={() => { setRegistrationTransactionId(''); setResult('success') }} />
        ) : (
          <Register
            onRegister={handleRegister}
            onLogin={() => switchMode('login')}
            error={error}
            loading={isRegistering}
          />
        )}
      </section>

    </main>
  )
}

export default App
