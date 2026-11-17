
import { useEffect, useState } from 'react'
import axios from 'axios'
import { getApiErrorMessage } from './services/apiError'

import Login from './components/Login'
import Register from './components/Register'
import MfaSetup from './components/MfaSetup'
import MfaChallenge, { type MfaFactor } from './components/MfaChallenge'

import { ShieldCheck, X } from 'lucide-react'
import api from './services/api'
import { signInWithDevicePasskey } from './services/devicePasskey'

type AuthMode = 'login' | 'register'
type AuthResult = 'success' | 'failure' | 'email-verified' | null

function App() {
  const [mode, setMode] = useState<AuthMode>('login')
  const [result, setResult] = useState<AuthResult>(null)
  const [error, setError] = useState('')
  const [isRegistering, setIsRegistering] = useState(false)
  const [isAuthenticating, setIsAuthenticating] = useState(false)
  const [isCheckingSession, setIsCheckingSession] = useState(true)

  const [mfaTransactionId, setMfaTransactionId] = useState('')
  const [availableFactors, setAvailableFactors] = useState<MfaFactor[]>([])
  const [mfaSetupTransactionId, setMfaSetupTransactionId] = useState('')
  const [registrationTransactionId, setRegistrationTransactionId] = useState('')
  const [emailVerificationTransactionId, setEmailVerificationTransactionId] = useState('')

  // Restore an existing authenticated session when the app starts.
  useEffect(() => {
    let isMounted = true

    async function restoreSession() {
      try {
        const response = await api.get('/auth/me')

        if (isMounted && response.data.success) {
          setMode('login')
          setResult('success')
        }
      } catch (err) {
        if (
          axios.isAxiosError(err) &&
          err.response?.status !== 401 &&
          isMounted
        ) {
          console.error('Session restoration failed:', err.message)
        }
      } finally {
        if (isMounted) {
          setIsCheckingSession(false)
        }
      }
    }

    restoreSession()

    return () => {
      isMounted = false
    }
  }, [])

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

      if (response.data.data.requiresEmailVerification) {
        setEmailVerificationTransactionId(response.data.data.authTransactionId)
      } else if (response.data.data.requiresMfa) {
        setMfaTransactionId(response.data.data.authTransactionId)
        setAvailableFactors(response.data.data.availableFactors || [])
      } else if (response.data.data.requiresMfaSetup) {
        setMfaSetupTransactionId(response.data.data.authTransactionId)
      } else {
        setResult('success')
      }
    } catch (err) {
      setError(
        axios.isAxiosError(err)
          ? getApiErrorMessage(err)
          : 'Unable to sign in.'
      )
    } finally {
      setIsAuthenticating(false)
    }
  }

  async function handleDeviceLogin(email: string) {
    setError('')
    setIsAuthenticating(true)
    try {
      await signInWithDevicePasskey(email)
      setResult('success')
    } catch (err) {
      setError(axios.isAxiosError(err) ? getApiErrorMessage(err) : err instanceof Error ? err.message : 'Unable to sign in with this device.')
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
    await api.post('/auth/complete', {
      authTransactionId: mfaTransactionId,
    })

    setMfaTransactionId('')
    setResult('success')
  }

  async function finishMfaSetup() {
    await api.post('/auth/complete', {
      authTransactionId: mfaSetupTransactionId,
    })

    setMfaSetupTransactionId('')
    setEmailVerificationTransactionId('')
    setResult('success')
  }

  function reset() {
    setResult(null)
    setError('')
    setRegistrationTransactionId('')
    setEmailVerificationTransactionId('')
    setMfaTransactionId('')
    setAvailableFactors([])
    setMfaSetupTransactionId('')
  }

  function switchMode(nextMode: AuthMode) {
    setMode(nextMode)
    setError('')
    setResult(null)
    setMfaTransactionId('')
    setAvailableFactors([])
    setMfaSetupTransactionId('')
    setRegistrationTransactionId('')
    setEmailVerificationTransactionId('')
  }

  // Wait until the existing session has been checked.
  if (isCheckingSession) {
    return (
      <main className="app-shell">
        <section className="auth-card">
          <p className="subtitle">Checking your authentication session...</p>
        </section>
      </main>
    )
  }

  return (
    <main className="app-shell">
      <section className="auth-card">
        {result ? (
          <div className="result-panel">
            <div className={`result-icon ${result}`}>
              {result === 'success' || result === 'email-verified'
                ? <ShieldCheck size={30} />
                : <X size={30} />}
            </div>

            <h2>
              {result === 'email-verified'
                ? 'Email verified'
                : result === 'success'
                ? mode === 'login'
                  ? 'Authentication successful'
                  : 'Registration successful'
                : 'Verification failed'}
            </h2>

            <p>
              {result === 'email-verified'
                ? 'Your email is verified. Sign in with your email and password to continue.'
                : result === 'success'
                ? mode === 'register'
                  ? 'Your account has been created successfully.'
                  : 'Your verification process has been completed.'
                : 'We could not verify your identity. Please try again.'}
            </p>

            <button
              className="primary-button"
              onClick={reset}
            >
              {result === 'email-verified' ? 'Back to sign in' : result === 'success' ? 'Close' : 'Try again'}
            </button>
          </div>
        ) : mode === 'login' && emailVerificationTransactionId ? (
          <MfaSetup
            authTransactionId={emailVerificationTransactionId}
            allowedMethods={['email']}
            verificationOnly
            onComplete={() => {
              setEmailVerificationTransactionId('')
              setResult('email-verified')
            }}
          />
        ) : mode === 'login' && mfaSetupTransactionId ? (
          <MfaSetup
            authTransactionId={mfaSetupTransactionId}
            enableDevicePasskey
            onComplete={finishMfaSetup}
          />
        ) : mode === 'login' && mfaTransactionId ? (
          <MfaChallenge
            authTransactionId={mfaTransactionId}
            availableFactors={availableFactors}
            onComplete={finishMfa}
          />
        ) : mode === 'login' ? (
          <Login
            onAuthenticate={handleLogin}
            onDeviceAuthenticate={handleDeviceLogin}
            onRegister={() => switchMode('register')}
            error={error}
            loading={isAuthenticating}
          />
        ) : registrationTransactionId ? (
          <MfaSetup
            authTransactionId={registrationTransactionId}
            allowedMethods={['email']}
            onComplete={() => {
              setRegistrationTransactionId('')
              setResult('success')
            }}
          />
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
