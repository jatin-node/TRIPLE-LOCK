import { useCallback, useEffect, useState } from 'react'
import { Fingerprint, LogOut, Monitor, Plus, Trash2 } from 'lucide-react'
import api from '../services/api'
import { getApiErrorMessage } from '../services/apiError'
import { startRegistration } from '../services/webauthn'
import '../styles/device-settings.css'

interface Device {
  id: string
  device_name: string
  device_type: string
  platform: string | null
  last_seen_at: string | null
  created_at: string
  credential_type: string
  backed_up: boolean
}

interface DeviceSettingsProps {
  user: { id: string; name: string; email: string }
  onSignOut: () => void
}

const localPasskeyError = (error: unknown) => {
  if (error instanceof DOMException) {
    if (error.name === 'NotAllowedError') return 'The passkey request was canceled or timed out.'
    if (error.name === 'InvalidStateError') return 'This passkey is already registered.'
    if (error.name === 'NotSupportedError') return 'This device does not support passkeys.'
  }
  if (error instanceof Error && error.message === 'Passkeys are unavailable in this app context.') {
    return 'Passkeys are unavailable in this app context. Use localhost or a supported secure origin.'
  }
  return 'The passkey operation could not be completed.'
}

function DeviceSettings({ user, onSignOut }: DeviceSettingsProps) {
  const [devices, setDevices] = useState<Device[]>([])
  const [deviceName, setDeviceName] = useState('')
  const [loading, setLoading] = useState(true)
  const [working, setWorking] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const loadDevices = useCallback(async () => {
    try {
      const response = await api.get('/devices')
      setDevices(response.data.data.devices)
      setError('')
    } catch (err) {
      setError(getApiErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let ignore = false
    api.get('/devices')
      .then((response) => {
        if (!ignore) setDevices(response.data.data.devices)
      })
      .catch((err: unknown) => {
        if (!ignore) setError(getApiErrorMessage(err))
      })
      .finally(() => {
        if (!ignore) setLoading(false)
      })

    return () => {
      ignore = true
    }
  }, [])

  async function addPasskey() {
    if (working) return
    setWorking(true)
    setError('')
    setNotice('')
    try {
      const optionsResponse = await api.post('/auth/webauthn/registration/options')
      const credentialResponse = await startRegistration(optionsResponse.data.data)
      await api.post('/auth/webauthn/registration/verify', {
        response: credentialResponse,
        deviceName: deviceName.trim() || 'Passkey device',
      })
      setDeviceName('')
      setNotice('Passkey registered successfully.')
      await loadDevices()
    } catch (err) {
      setError(
        err instanceof DOMException ? localPasskeyError(err) : getApiErrorMessage(err)
      )
    } finally {
      setWorking(false)
    }
  }

  async function revoke(device: Device) {
    if (working) return
    setWorking(true)
    setError('')
    setNotice('')
    try {
      await api.delete(`/devices/${device.id}`)
      setNotice(`${device.device_name} was revoked.`)
      await loadDevices()
    } catch (err) {
      setError(getApiErrorMessage(err))
    } finally {
      setWorking(false)
    }
  }

  return (
    <section className="device-settings">
      <div className="settings-heading">
        <div>
          <div className="eyebrow">TRIPLE-LOCK · DEVICE SECURITY</div>
          <h1>Your passkeys</h1>
          <p className="subtitle">Signed in as {user.email}</p>
        </div>
        <button className="icon-button" type="button" onClick={onSignOut} aria-label="Sign out">
          <LogOut size={18} />
        </button>
      </div>

      <div className="device-add-panel">
        <div className="device-add-icon"><Fingerprint size={24} /></div>
        <div className="device-add-copy">
          <strong>Add a passkey</strong>
          <span>Use your device PIN, fingerprint, face recognition, or a security key.</span>
        </div>
        <label className="device-name-field">
          <span>Device name</span>
          <input
            value={deviceName}
            maxLength={150}
            placeholder="My laptop"
            onChange={(event) => setDeviceName(event.target.value)}
          />
        </label>
        <button className="primary-button" type="button" onClick={addPasskey} disabled={working}>
          <Plus size={17} /> {working ? 'Working…' : 'Add passkey'}
        </button>
      </div>

      {error && <p className="inline-error" role="alert">{error}</p>}
      {notice && <p className="inline-success" role="status">{notice}</p>}

      <div className="device-list-heading">
        <h2>Registered devices</h2>
        <span>{devices.length}</span>
      </div>

      {loading ? (
        <p className="device-empty">Loading devices…</p>
      ) : devices.length === 0 ? (
        <p className="device-empty">No passkeys registered yet.</p>
      ) : (
        <div className="registered-device-list">
          {devices.map((device) => (
            <article className="registered-device" key={device.id}>
              <div className="registered-device-icon"><Monitor size={20} /></div>
              <div className="registered-device-copy">
                <strong>{device.device_name}</strong>
                <span>
                  {device.credential_type === 'multiDevice' ? 'Synced passkey' : 'Device-bound passkey'}
                  {device.backed_up ? ' · backed up' : ''}
                </span>
                <small>Added {new Date(device.created_at).toLocaleDateString()}</small>
              </div>
              <button
                className="icon-button danger"
                type="button"
                disabled={working}
                aria-label={`Revoke ${device.device_name}`}
                onClick={() => void revoke(device)}
              >
                <Trash2 size={17} />
              </button>
            </article>
          ))}
        </div>
      )}
    </section>
  )
}

export default DeviceSettings
