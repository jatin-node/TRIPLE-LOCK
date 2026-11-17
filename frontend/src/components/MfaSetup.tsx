import { useState } from 'react'
import axios from 'axios'
import { ArrowRight, LockKeyhole, Mail, Smartphone } from 'lucide-react'
import api from '../services/api'
import { getApiErrorMessage } from '../services/apiError'
import { enrollDevicePasskey } from '../services/devicePasskey'

interface MfaSetupProps {
  authTransactionId: string
  onComplete: () => void | Promise<void>
  allowedMethods?: Method[]
  verificationOnly?: boolean
  enableDevicePasskey?: boolean
}

type Method = 'email' | 'totp' | 'device'

function MfaSetup({ authTransactionId, onComplete, allowedMethods = ['email', 'totp'], verificationOnly = false, enableDevicePasskey = false }: MfaSetupProps) {
  const [method, setMethod] = useState<Method>(allowedMethods[0] || 'email')
  const [code, setCode] = useState('')
  const [totpUri, setTotpUri] = useState('')
  const [secret, setSecret] = useState('')
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([])
  const [emailVerified, setEmailVerified] = useState(false)

  async function startTotp() {
    setError('')
    setLoading(true)
    try {
      const response = await api.post('/mfa/totp/enroll', { authTransactionId })
      setTotpUri(response.data.data.otpauthUri)
      setSecret(response.data.data.secret)
      setNotice('Add this account to your authenticator app, then enter its current six-digit code.')
    } catch (err) {
      setError(axios.isAxiosError(err) ? getApiErrorMessage(err) : 'Unable to start authenticator setup.')
    } finally {
      setLoading(false)
    }
  }

  async function sendEmailCode() {
    setError('')
    setLoading(true)
    try {
      const response = await api.post('/mfa/email-otp/send', { authTransactionId })
      setNotice(`A verification code was sent to ${response.data.data.destination}.`)
    } catch (err) {
      setError(axios.isAxiosError(err) ? getApiErrorMessage(err) : 'Unable to send the verification code.')
    } finally {
      setLoading(false)
    }
  }

  async function setupDevicePasskey() {
    setError('')
    setLoading(true)
    try {
      await enrollDevicePasskey(authTransactionId)
      setNotice('Device passkey added. Your device may use its PIN, fingerprint, or face verification.')
      await onComplete()
    } catch (err) {
      setError(axios.isAxiosError(err) ? getApiErrorMessage(err) : err instanceof Error ? err.message : 'Unable to set up device verification.')
    } finally {
      setLoading(false)
    }
  }

  async function verifyCode(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setLoading(true)
    try {
      const endpoint = method === 'email' ? '/mfa/email-otp/verify' : '/mfa/totp/enroll/verify'
      const response = await api.post(endpoint, { authTransactionId, code })
      if (method === 'totp') {
        setRecoveryCodes(response.data.data.recoveryCodes || [])
        setNotice('Authenticator enabled. Save these recovery codes somewhere safe; each works once.')
        return
      }
      setEmailVerified(true)
      setSecret('')
      await onComplete()
    } catch (err) {
      setError(axios.isAxiosError(err) ? getApiErrorMessage(err) : 'The verification code could not be checked.')
    } finally {
      setLoading(false)
    }
  }

  async function completeSetup() {
    setLoading(true)
    setError('')
    try {
      await onComplete()
      setRecoveryCodes([])
      setSecret('')
    } catch (err) {
      setError(axios.isAxiosError(err) ? getApiErrorMessage(err) : 'Unable to finish setup.')
    } finally {
      setLoading(false)
    }
  }

  function selectMethod(next: Method) {
    setMethod(next)
    setError('')
    setNotice('')
    setCode('')
    setTotpUri('')
    setSecret('')
  }

  return (
    <section className="mfa-setup" aria-labelledby="mfa-title">
      <div className="eyebrow">TRIPLE-LOCK · MULTI-FACTOR AUTHENTICATION</div>
      <h1 id="mfa-title">{verificationOnly ? 'Verify your email' : 'Set up a verification method'}</h1>
      <p className="subtitle">{verificationOnly ? 'Confirm your email address to continue signing in.' : 'Choose how you want to add a second layer of protection.'}</p>

      <div className="mfa-methods" role="group" aria-label="Verification method">
        {allowedMethods.includes('email') && <button type="button" className={`mfa-method ${method === 'email' ? 'selected' : ''}`} onClick={() => selectMethod('email')}><Mail size={19} /> Email code</button>}
        {allowedMethods.includes('totp') && <button type="button" className={`mfa-method ${method === 'totp' ? 'selected' : ''}`} onClick={() => selectMethod('totp')}><Smartphone size={19} /> Authenticator app</button>}
        {enableDevicePasskey && <button type="button" className={`mfa-method ${method === 'device' ? 'selected' : ''}`} onClick={() => selectMethod('device')}><LockKeyhole size={19} /> Device PIN or biometrics</button>}
      </div>

      {method === 'device' ? (
        <button className="primary-button" type="button" disabled={loading} onClick={setupDevicePasskey}>
          {loading ? 'Setting up device…' : 'Set up device verification'} {!loading && <ArrowRight size={17} />}
        </button>
      ) : method === 'email' ? (
        <button className="primary-button" type="button" disabled={loading} onClick={sendEmailCode}>
          {loading ? 'Sending code…' : 'Send email code'} {!loading && <ArrowRight size={17} />}
        </button>
      ) : (
        <>
          {!totpUri ? (
            <button className="primary-button" type="button" disabled={loading} onClick={startTotp}>
              {loading ? 'Preparing setup…' : 'Set up authenticator'} {!loading && <ArrowRight size={17} />}
            </button>
          ) : (
            <div className="totp-setup-details">
              <p>Scan the setup link with your authenticator app, or enter this key manually:</p>
              <code>{secret}</code>
              <a href={totpUri}>Open authenticator setup</a>
            </div>
          )}
        </>
      )}

      {notice && <p className="mfa-notice" role="status">{notice}</p>}
      {recoveryCodes.length > 0 && (
        <div className="totp-setup-details" aria-label="Recovery codes">
          <p>These codes are shown once. Store them somewhere safe.</p>
          <ul>{recoveryCodes.map((recoveryCode) => <li key={recoveryCode}><code>{recoveryCode}</code></li>)}</ul>
          <button className="primary-button" type="button" disabled={loading} onClick={completeSetup}>{loading ? 'Finishing…' : 'I saved my codes'}</button>
        </div>
      )}
      {emailVerified && recoveryCodes.length === 0 && <button className="primary-button" type="button" disabled={loading} onClick={completeSetup}>{loading ? 'Finishing…' : verificationOnly ? 'Back to sign in' : 'Continue'}</button>}
      {!emailVerified && recoveryCodes.length === 0 && (method === 'email' ? notice : totpUri) && (
        <form onSubmit={verifyCode}>
          <label htmlFor="mfa-code">Six-digit code</label>
          <input id="mfa-code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))} required />
          <button className="primary-button" type="submit" disabled={loading || code.length !== 6}>
            {loading ? 'Verifying…' : 'Verify and continue'} {!loading && <ArrowRight size={17} />}
          </button>
        </form>
      )}
      {error && <p className="inline-error" role="alert">{error}</p>}
    </section>
  )
}

export default MfaSetup
