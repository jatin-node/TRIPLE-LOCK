import { useEffect, useState } from 'react'
import axios from 'axios'
import { ShieldCheck } from 'lucide-react'

import Login from './components/Login'
import Register from './components/Register'
import VerificationModal, { type VerificationMode } from './components/VerificationModal'
import DeviceSettings from './components/DeviceSettings'

import api from './services/api'
import { getApiErrorMessage, getPasskeyErrorMessage } from './services/apiError'
import { defaultDeviceName } from './services/deviceName'
import { startAuthentication, startRegistration } from './services/webauthn'

type AuthMode = 'login' | 'register'
type AuthUser = { id: string; name: string; email: string }
// Set once the password is accepted: what the device step must do for this person.
type PendingDevice = { mode: VerificationMode; name: string }

function App() {
  const [mode, setMode] = useState<AuthMode>('login')
  const [error, setError] = useState('')
  const [isSigningIn, setIsSigningIn] = useState(false)
  const [isRegistering, setIsRegistering] = useState(false)
  const [registered, setRegistered] = useState(false)
  const [isPasskeyAuthenticating, setIsPasskeyAuthenticating] = useState(false)
  const [authenticatedUser, setAuthenticatedUser] = useState<AuthUser | null>(null)
  const [sessionReady, setSessionReady] = useState(false)

  const [pendingDevice, setPendingDevice] = useState<PendingDevice | null>(null)
  const [deviceName, setDeviceName] = useState(defaultDeviceName)
  const [isVerifying, setIsVerifying] = useState(false)
  const [modalError, setModalError] = useState('')

  useEffect(() => {
    api.get('/auth/session')
      .then((response) => setAuthenticatedUser(response.data.data.user))
      .catch(() => setAuthenticatedUser(null))
      .finally(() => setSessionReady(true))
  }, [])

  // Step 1: password. On success the server says whether this person must verify an
  // existing device or enrol their first one; no session exists until that step is done.
  async function beginSignIn(email: string, password: string) {
    const response = await api.post('/auth/login', { email, password })
    const { nextStep, user } = response.data.data as {
      nextStep: 'DEVICE_VERIFICATION' | 'DEVICE_ENROLLMENT'
      user: { name: string }
    }
    setModalError('')
    setPendingDevice({
      mode: nextStep === 'DEVICE_ENROLLMENT' ? 'enroll' : 'authenticate',
      name: user.name,
    })
  }

  async function handleLogin(email: string, password: string) {
    if (isSigningIn) return
    setError('')

    if (!email.trim()) {
      setError('Please enter your email address.')
      return
    }
    if (!password) {
      setError('Please enter your password.')
      return
    }

    setIsSigningIn(true)
    try {
      await beginSignIn(email.trim(), password)
    } catch (err) {
      setError(getApiErrorMessage(err))
    } finally {
      setIsSigningIn(false)
    }
  }

  // Step 2: the device. Same button, two ceremonies depending on the account.
  async function handleVerifyDevice() {
    if (!pendingDevice || isVerifying) return
    setIsVerifying(true)
    setModalError('')
    try {
      let response
      if (pendingDevice.mode === 'enroll') {
        const options = await api.post('/auth/login/enroll/options')
        const credential = await startRegistration(options.data.data)
        response = await api.post('/auth/login/enroll/verify', {
          response: credential,
          deviceName: deviceName.trim() || defaultDeviceName(),
        })
      } else {
        const options = await api.post('/auth/login/device/options')
        const credential = await startAuthentication(options.data.data)
        response = await api.post('/auth/login/device/verify', { response: credential })
      }
      setAuthenticatedUser(response.data.data.user)
      setPendingDevice(null)
      setError('')
    } catch (err) {
      // 401 means the password step is no longer valid (expired, or the attempt was rejected),
      // so go back to the password form. Anything else can be retried in place.
      if (axios.isAxiosError(err) && [401, 403].includes(err.response?.status ?? 0)) {
        if (err.response?.status === 403) {
          await api.post('/auth/login/cancel').catch(() => undefined)
        }
        setPendingDevice(null)
        setError(getApiErrorMessage(err))
      } else {
        setModalError(getPasskeyErrorMessage(err))
      }
    } finally {
      setIsVerifying(false)
    }
  }

  // Optional shortcut: a registered passkey on its own is a strong, user-verified sign-in.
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
      setError(getPasskeyErrorMessage(err))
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
    setMode('login') // always land on the sign-in form, even right after registering
    setError('')
  }

  async function handleRegister(name: string, email: string, password: string) {
    if (isRegistering) return

    setError('')
    setIsRegistering(true)

    try {
      await api.post('/auth/register', { name, email, password })
    } catch (err) {
      setError(getApiErrorMessage(err))
      setIsRegistering(false)
      return
    }

    // The account exists. Carry on straight to registering this device; if that
    // automatic sign-in fails for any reason, fall back to a manual sign-in.
    setMode('login')
    try {
      await beginSignIn(email, password)
    } catch {
      setRegistered(true)
    } finally {
      setIsRegistering(false)
    }
  }

  function closeDeviceStep() {
    void api.post('/auth/login/cancel').catch(() => undefined)
    setPendingDevice(null)
    setModalError('')
  }

  function switchMode(nextMode: AuthMode) {
    setMode(nextMode)
    setError('')
    setRegistered(false)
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
          {registered ? (
            <div className="result-panel">
              <div className="result-icon success"><ShieldCheck size={30} /></div>
              <h2>Account created</h2>
              <p>Sign in with your password to register your first device.</p>
              <button className="primary-button" onClick={() => switchMode('login')}>
                Sign in
              </button>
            </div>
          ) : mode === 'login' ? (
            <Login
              onAuthenticate={(email, password) => void handleLogin(email, password)}
              onPasskey={() => void handlePasskey()}
              passkeyLoading={isPasskeyAuthenticating}
              loading={isSigningIn}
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

      {pendingDevice && !authenticatedUser && (
        <VerificationModal
          mode={pendingDevice.mode}
          userName={pendingDevice.name}
          deviceName={deviceName}
          onDeviceNameChange={setDeviceName}
          loading={isVerifying}
          error={modalError}
          onVerify={() => void handleVerifyDevice()}
          onClose={closeDeviceStep}
        />
      )}
    </main>
  )
}

export default App
