import { useState } from 'react'
import axios from 'axios'
import { ArrowRight, KeyRound, LockKeyhole, Mail, Smartphone } from 'lucide-react'
import api from '../services/api'
import { getApiErrorMessage } from '../services/apiError'
import { verifyDevicePasskey } from '../services/devicePasskey'

export type MfaFactor = 'email' | 'totp' | 'recovery' | 'device'

interface MfaChallengeProps {
  authTransactionId: string
  onComplete: () => void | Promise<void>
  availableFactors: MfaFactor[]
}

function MfaChallenge({ authTransactionId, onComplete, availableFactors }: MfaChallengeProps) {
  const [factor, setFactor] = useState<MfaFactor>(availableFactors[0] || 'totp')
  const [code, setCode] = useState('')
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [factorVerified, setFactorVerified] = useState(false)

  async function sendEmailCode() {
    setLoading(true)
    setError('')
    try {
      const response = await api.post('/mfa/email-otp/send', { authTransactionId })
      setNotice(`A code was sent to ${response.data.data.destination}.`)
    } catch (err) {
      setError(axios.isAxiosError(err) ? getApiErrorMessage(err) : 'Unable to send an email code.')
    } finally {
      setLoading(false)
    }
  }

  async function verify(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setLoading(true)
    setError('')
    try {
      const endpoints: Record<MfaFactor, string> = {
        email: '/mfa/email-otp/verify',
        totp: '/mfa/totp/verify',
        recovery: '/mfa/recovery/verify',
        device: '/auth/device/authenticate/verify',
      }
      await api.post(endpoints[factor], { authTransactionId, code })
      setFactorVerified(true)
      await onComplete()
    } catch (err) {
      setError(axios.isAxiosError(err) ? getApiErrorMessage(err) : 'The code could not be verified.')
    } finally {
      setLoading(false)
    }
  }

  async function continueLogin() {
    setLoading(true)
    setError('')
    try {
      await onComplete()
    } catch (err) {
      setError(axios.isAxiosError(err) ? getApiErrorMessage(err) : 'Unable to complete sign in.')
    } finally {
      setLoading(false)
    }
  }

  async function verifyDevice() {
    setLoading(true)
    setError('')
    try {
      await verifyDevicePasskey(authTransactionId)
      await onComplete()
    } catch (err) {
      setError(axios.isAxiosError(err) ? getApiErrorMessage(err) : err instanceof Error ? err.message : 'Device verification failed.')
    } finally {
      setLoading(false)
    }
  }

  function choose(next: MfaFactor) {
    setFactor(next)
    setCode('')
    setNotice('')
    setError('')
  }

  const isRecovery = factor === 'recovery'
  const codeLength = factor === 'email' || factor === 'totp' ? 6 : 10

  return (
    <section className="mfa-setup" aria-labelledby="mfa-challenge-title">
      <div className="eyebrow">TRIPLE-LOCK · MULTI-FACTOR AUTHENTICATION</div>
      <h1 id="mfa-challenge-title">Verify it’s you</h1>
      <p className="subtitle">Choose an enabled factor to continue signing in.</p>
      <div className="mfa-methods" role="group" aria-label="Verification method">
        {availableFactors.includes('totp') && <button type="button" className={`mfa-method ${factor === 'totp' ? 'selected' : ''}`} onClick={() => choose('totp')}><Smartphone size={19} /> Authenticator</button>}
        {availableFactors.includes('email') && <button type="button" className={`mfa-method ${factor === 'email' ? 'selected' : ''}`} onClick={() => choose('email')}><Mail size={19} /> Email code</button>}
        {availableFactors.includes('recovery') && <button type="button" className={`mfa-method ${factor === 'recovery' ? 'selected' : ''}`} onClick={() => choose('recovery')}><KeyRound size={19} /> Recovery code</button>}
        {availableFactors.includes('device') && <button type="button" className={`mfa-method ${factor === 'device' ? 'selected' : ''}`} onClick={() => choose('device')}><LockKeyhole size={19} /> Device PIN or biometrics</button>}
      </div>
      {factor === 'device' && <button className="primary-button" type="button" disabled={loading} onClick={verifyDevice}>{loading ? 'Waiting for your device…' : 'Verify with device'} {!loading && <ArrowRight size={17} />}</button>}
      {factor === 'email' && <button className="primary-button" type="button" disabled={loading} onClick={sendEmailCode}>{loading ? 'Sending…' : 'Send email code'} {!loading && <ArrowRight size={17} />}</button>}
      {notice && <p className="mfa-notice" role="status">{notice}</p>}
      {factor !== 'device' && <form onSubmit={verify}>
        <label htmlFor="mfa-challenge-code">{isRecovery ? 'Recovery code' : 'Six-digit code'}</label>
        <input
          id="mfa-challenge-code"
          inputMode={isRecovery ? 'text' : 'numeric'}
          autoComplete="one-time-code"
          maxLength={codeLength}
          pattern={isRecovery ? '[A-Fa-f0-9]{10}' : '[0-9]{6}'}
          value={code}
          onChange={(event) => setCode(isRecovery ? event.target.value.replace(/[^a-fA-F0-9]/g, '').slice(0, 10).toUpperCase() : event.target.value.replace(/\D/g, '').slice(0, 6))}
          required
        />
        <button className="primary-button" type="submit" disabled={loading || code.length !== codeLength}>{loading ? 'Verifying…' : 'Verify and continue'} {!loading && <ArrowRight size={17} />}</button>
      </form>}
      {factorVerified && <button className="primary-button" type="button" disabled={loading} onClick={continueLogin}>{loading ? 'Finishing…' : 'Continue sign in'} {!loading && <ArrowRight size={17} />}</button>}
      {error && <p className="inline-error" role="alert">{error}</p>}
    </section>
  )
}

export default MfaChallenge
