
import {
  Fingerprint,
  ScanFace,
  LockKeyhole,
  ArrowRight,
  X,
} from 'lucide-react'

import '../styles/verification-modal.css'

interface VerificationModalProps {
  onVerify: () => Promise<void>
  onClose: () => void
  error?: string
  loading?: boolean
}

function VerificationModal({
  onVerify,
  onClose,
  error,
  loading = false,
}: VerificationModalProps) {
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
          aria-label="Close verification"
          type="button"
          disabled={loading}
        >
          <X size={19} />
        </button>

        <div className="modal-symbol">
          <Fingerprint size={29} />
        </div>

        <div className="eyebrow">
          TRIPLE-LOCK · DEVICE VERIFICATION
        </div>

        <h2 id="verification-title">
          Verify it's you
        </h2>

        <p className="modal-copy">
          Choose a verification method available on your device.
        </p>

        <div className="device-method-list">

          <div className="device-method-card">
            <div className="device-method-icon">
              <Fingerprint size={25} />
            </div>

            <div className="device-method-text">
              <strong>Fingerprint</strong>
              <span>Verify using your fingerprint</span>
            </div>
          </div>

          <div className="device-method-card">
            <div className="device-method-icon">
              <ScanFace size={25} />
            </div>

            <div className="device-method-text">
              <strong>Face Recognition</strong>
              <span>Verify using facial recognition</span>
            </div>
          </div>

          <div className="device-method-card">
            <div className="device-method-icon">
              <LockKeyhole size={25} />
            </div>

            <div className="device-method-text">
              <strong>Device PIN</strong>
              <span>Verify using your device PIN</span>
            </div>
          </div>

        </div>

        <button
          className="primary-button"
          type="button"
          onClick={() => void onVerify()}
          disabled={loading}
        >
          {loading ? 'Waiting for verification…' : 'Verify with device'}
          {!loading && <ArrowRight size={17} />}
        </button>

        {error && <p className="inline-error">{error}</p>}

        <p className="verification-footer">
          Secure verification powered by your device.
        </p>
      </section>
    </div>
  )
}

export default VerificationModal
