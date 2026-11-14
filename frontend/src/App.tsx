
import { useState } from 'react'
import Login from './components/Login'
import Register from './components/Register'
import VerificationModal from './components/VerificationModal'
import { ShieldCheck, X } from 'lucide-react'

type AuthMode = 'login' | 'register'
type AuthResult = 'success' | 'failure' | null

function App() {
  const [mode, setMode] = useState<AuthMode>('login')
  const [showVerification, setShowVerification] = useState(false)
  const [result, setResult] = useState<AuthResult>(null)
  const [error, setError] = useState('')

  function handleCredentials(email: string, password: string) {
    setError('')

    if (password.length < 8) {
      setError('Password must contain at least 8 characters.')
      return
    }

    if (!email.trim()) {
      setError('Please enter your email address.')
      return
    }

    setShowVerification(true)
  }

  function finishVerification(success: boolean) {
    setShowVerification(false)
    setResult(success ? 'success' : 'failure')
  }

  function reset() {
    setResult(null)
    setError('')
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
                ? 'Your verification process has been completed.'
                : 'We could not verify your identity. Please try again.'}
            </p>

            <button className="primary-button" onClick={reset}>
              {result === 'success' ? 'Close' : 'Try again'}
            </button>
          </div>
        ) : mode === 'login' ? (
          <Login
            onAuthenticate={handleCredentials}
            onPasskey={() => setShowVerification(true)}
            onRegister={() => {
              setMode('register')
              setError('')
            }}
            error={error}
          />
        ) : (
          <Register
            onRegister={handleCredentials}
            onLogin={() => {
              setMode('login')
              setError('')
            }}
            error={error}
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
