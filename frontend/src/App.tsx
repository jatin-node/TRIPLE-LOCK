
import { useEffect, useState } from 'react'
import axios from 'axios'
import { getApiErrorMessage } from './services/apiError'

import Login from './components/Login'
import Register from './components/Register'
import VerificationModal from './components/VerificationModal'
import DeviceSettings from './components/DeviceSettings'

import { ShieldCheck, X } from 'lucide-react'
import api from './services/api'
import { startAuthentication } from './services/webauthn'

type AuthMode = 'login' | 'register'
type AuthResult = 'success' | 'failure' | null
type AuthUser = { id: string; name: string; email: string }

function App() {
  const [mode, setMode] = useState<AuthMode>('login')
  const [showVerification, setShowVerification] = useState(false)
  const [result, setResult] = useState<AuthResult>(null)
  const [error, setError] = useState('')
  const [isRegistering, setIsRegistering] = useState(false)
  const [isPasskeyAuthenticating, setIsPasskeyAuthenticating] = useState(false)
  const [authenticatedUser, setAuthenticatedUser] = useState<AuthUser | null>(null)
  const [sessionReady, setSessionReady] = useState(false)

  useEffect(() => {
    api.get('/auth/session')
      .then((response) => setAuthenticatedUser(response.data.data.user))
      .catch(() => setAuthenticatedUser(null))
      .finally(() => setSessionReady(true))
  }, [])

  // Login prototype - backend login is not implemented yet
  function handleLogin(email: string, password: string) {
    setError('')

    if (!email.trim()) {
      setError('Please enter your email address.')
      return
    }

    if (password.length < 8) {
      setError('Password must contain at least 8 characters.')
      return
    }

    setError('Password sign-in is not connected yet. Use a registered passkey to sign in.')
  }

  async function handlePasskey() {
    if (isPasskeyAuthenticating) return
    setError('')
    setIsPasskeyAuthenticating(true)
    try {
      const optionsResponse = await api.post('/auth/webauthn/authentication/options')
      const credentialResponse = await startAuthentication(optionsResponse.data.data)
      const verifyResponse = await api.post('/auth/webauthn/authentication/verify', {
        response: credentialResponse,
      })
      setAuthenticatedUser(verifyResponse.data.data.user)
    } catch (err) {
      if (err instanceof DOMException && err.name === 'NotAllowedError') {
        setError('The passkey request was canceled or timed out.')
      } else if (err instanceof Error && err.message === 'Passkeys are unavailable in this app context.') {
        setError('Passkeys are unavailable in this app context. Use localhost or a supported secure origin.')
      } else if (axios.isAxiosError(err)) {
        setError(getApiErrorMessage(err))
      } else {
        setError('Passkey sign-in could not be completed.')
      }
    } finally {
      setIsPasskeyAuthenticating(false)
    }
  }

  async function handleSignOut() {
    try {
      await api.post('/auth/logout')
    } catch {
      // Clear the local authenticated view even if the session has expired.
    }
    setAuthenticatedUser(null)
    setError('')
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
      await api.post('/auth/register', {
        name,
        email,
        password,
      })

      setResult('success')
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

  // Prototype verification - real verification will be implemented later
  function finishVerification(success: boolean) {
    setShowVerification(false)
    setResult(success ? 'success' : 'failure')
  }

  function reset() {
    setResult(null)
    setError('')
  }

  function switchMode(nextMode: AuthMode) {
    setMode(nextMode)
    setError('')
    setResult(null)
  }

  return (
    <main className="app-shell">
      {!sessionReady ? (
        <section className="auth-card session-loading" aria-live="polite">Loading your session…</section>
      ) : authenticatedUser ? (
        <section className="auth-card settings-card">
          <DeviceSettings user={authenticatedUser} onSignOut={() => void handleSignOut()} />
        </section>
      ) : (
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
                  ? 'Your account has been created successfully.'
                  : 'Your verification process has been completed.'
                : 'We could not verify your identity. Please try again.'}
            </p>

            <button
              className="primary-button"
              onClick={reset}
            >
              {result === 'success' ? 'Close' : 'Try again'}
            </button>
          </div>
        ) : mode === 'login' ? (
          <Login
            onAuthenticate={handleLogin}
            onPasskey={() => void handlePasskey()}
            passkeyLoading={isPasskeyAuthenticating}
            onRegister={() => switchMode('register')}
            error={error}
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
      )}

      {showVerification && (
        <VerificationModal
          onVerify={() => finishVerification(true)}
          onClose={() => setShowVerification(false)}
        />
      )}
    </main>
  )
}

export default App
