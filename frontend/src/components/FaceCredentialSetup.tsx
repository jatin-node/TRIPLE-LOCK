import { useState } from 'react'
import axios from 'axios'
import { startRegistration } from '@simplewebauthn/browser'
import { ScanFace, ArrowRight } from 'lucide-react'
import api from '../services/api'
import { getApiErrorMessage } from '../services/apiError'

interface FaceCredentialSetupProps {
  authTransactionId: string
  onComplete: () => void
}

function FaceCredentialSetup({ authTransactionId, onComplete }: FaceCredentialSetupProps) {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function enableFaceVerification() {
    setLoading(true)
    setError('')
    try {
      const optionsResponse = await api.post('/webauthn/register/signup/options', { authTransactionId })
      const credential = await startRegistration({ optionsJSON: optionsResponse.data.data.options })
      await api.post('/webauthn/register/signup/verify', {
        authTransactionId,
        response: credential,
      })
      onComplete()
    } catch (err) {
      setError(
        axios.isAxiosError(err)
          ? getApiErrorMessage(err)
          : err instanceof DOMException && err.name === 'NotAllowedError'
            ? 'Device verification was cancelled or timed out.'
            : 'Unable to enable face or device verification.',
      )
    } finally {
      setLoading(false)
    }
  }

  return (
    <section className="mfa-setup" aria-labelledby="face-setup-title">
      <div className="eyebrow">TRIPLE-LOCK · OPTIONAL SECURITY</div>
      <div className="modal-symbol"><ScanFace size={29} /></div>
      <h1 id="face-setup-title">Enable face verification?</h1>
      <p className="subtitle">
        Set up your device now so you can sign in later with face recognition,
        fingerprint, or your device PIN.
      </p>

      <button className="primary-button" type="button" disabled={loading} onClick={() => void enableFaceVerification()}>
        {loading ? 'Setting up device…' : 'Scan face to enable'}
        {!loading && <ArrowRight size={17} />}
      </button>
      <button className="secondary-button" type="button" disabled={loading} onClick={onComplete}>
        Skip for now
      </button>
      {error && <p className="inline-error" role="alert">{error}</p>}
    </section>
  )
}

export default FaceCredentialSetup
