
import { useState } from 'react'
import axios from 'axios'
import { getApiErrorMessage } from './services/apiError'

import Login from './components/Login'
import Register from './components/Register'
import VerificationModal from './components/VerificationModal'

import { ShieldCheck, X } from 'lucide-react'
import api from './services/api'

type AuthMode = 'login' | 'register'
type AuthResult = 'success' | 'failure' | null

function App() {
  const [mode, setMode] = useState<AuthMode>('login')
  const [showVerification, setShowVerification] = useState(false)
  const [result, setResult] = useState<AuthResult>(null)
  const [error, setError] = useState('')
  const [isRegistering, setIsRegistering] = useState(false)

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

    setShowVerification(true)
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
            onPasskey={() => setShowVerification(true)}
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
