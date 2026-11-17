import { useEffect } from 'react'
import { Fingerprint, ScanFace, LockKeyhole, ArrowRight, X } from 'lucide-react'

import '../styles/verification-modal.css'

export type VerificationMode = 'authenticate' | 'enroll'

interface VerificationModalProps {
  mode: VerificationMode
  userName: string
  deviceName: string
  onDeviceNameChange: (value: string) => void
  loading: boolean
  error: string
  onVerify: () => void
  onClose: () => void
}

function VerificationModal({
  mode,
  userName,
  deviceName,
  onDeviceNameChange,
  loading,
  error,
  onVerify,
  onClose,
}: VerificationModalProps) {
  const enrolling = mode === 'enroll'

  // A browser passkey prompt cannot be cancelled from here, so ignore closing while it is open.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !loading) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [loading, onClose])

  return (
    <div className="modal-backdrop">
      <section
        className="verification-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="verification-title"
      >
        <button
          className="modal-close"
          onClick={onClose}
          disabled={loading}
          aria-label="Close verification"
          type="button"
        >
          <X size={19} />
        </button>

        <div className="modal-symbol">
          <Fingerprint size={29} />
        </div>

        <div className="eyebrow">TRIPLE-LOCK · DEVICE VERIFICATION</div>

        <h2 id="verification-title">
          {enrolling ? 'Set up this device' : 'Verify it\u2019s you'}
        </h2>

        <p className="modal-copy">
          {enrolling
            ? `Welcome, ${userName}. Register this device so it can verify you on future sign-ins.`
            : `Welcome back, ${userName}. Confirm with the device you registered.`}{' '}
          Choose a method available on your device.
        </p>

        <div className="device-method-list">
          <div className="device-method-card">
            <div className="device-method-icon"><Fingerprint size={25} /></div>
            <div className="device-method-text">
              <strong>Fingerprint</strong>
              <span>Verify using your fingerprint</span>
            </div>
          </div>

          <div className="device-method-card">
            <div className="device-method-icon"><ScanFace size={25} /></div>
            <div className="device-method-text">
              <strong>Face Recognition</strong>
              <span>Verify using facial recognition</span>
            </div>
          </div>

          <div className="device-method-card">
            <div className="device-method-icon"><LockKeyhole size={25} /></div>
            <div className="device-method-text">
              <strong>Device PIN</strong>
              <span>Verify using your device PIN</span>
            </div>
          </div>
        </div>

        {enrolling && (
          <div className="modal-field">
            <label htmlFor="device-name">Device name</label>
            <input
              id="device-name"
              type="text"
              value={deviceName}
              maxLength={100}
              onChange={(event) => onDeviceNameChange(event.target.value)}
              disabled={loading}
            />
          </div>
        )}

        {error && <p className="inline-error" role="alert">{error}</p>}

        <button
          className="primary-button"
          type="button"
          onClick={onVerify}
          disabled={loading}
          autoFocus
        >
          {loading
            ? 'Waiting for your device…'
            : enrolling ? 'Register this device' : 'Verify with device'}
          {!loading && <ArrowRight size={17} />}
        </button>

        <p className="verification-footer">Secure verification powered by your device.</p>
      </section>
    </div>
  )
}

export default VerificationModal
