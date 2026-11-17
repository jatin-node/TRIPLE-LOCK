import api from './api'

type CredentialDescriptorJSON = { id: string; type: 'public-key'; transports?: AuthenticatorTransport[] }
type CreationOptionsJSON = Omit<PublicKeyCredentialCreationOptions, 'challenge' | 'user' | 'excludeCredentials'> & {
  challenge: string
  user: Omit<PublicKeyCredentialUserEntity, 'id'> & { id: string }
  excludeCredentials?: CredentialDescriptorJSON[]
}
type RequestOptionsJSON = Omit<PublicKeyCredentialRequestOptions, 'challenge' | 'allowCredentials'> & {
  challenge: string
  allowCredentials?: CredentialDescriptorJSON[]
}

function decodeBase64Url(value: string): ArrayBuffer {
  const padded = value.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - value.length % 4) % 4)
  const binary = atob(padded)
  return Uint8Array.from(binary, (char) => char.charCodeAt(0)).buffer
}

function encodeBase64Url(value: ArrayBuffer): string {
  const bytes = new Uint8Array(value)
  let binary = ''
  bytes.forEach((byte) => { binary += String.fromCharCode(byte) })
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
}

function ensureAvailable() {
  if (!window.isSecureContext || !navigator.credentials) {
    throw new Error('Device passkeys need a secure browser connection and a supported device.')
  }
}

function serializeRegistration(credential: PublicKeyCredential) {
  const response = credential.response as AuthenticatorAttestationResponse
  return {
    id: credential.id,
    rawId: encodeBase64Url(credential.rawId),
    type: credential.type,
    response: {
      clientDataJSON: encodeBase64Url(response.clientDataJSON),
      attestationObject: encodeBase64Url(response.attestationObject),
      transports: response.getTransports?.() || [],
    },
    clientExtensionResults: credential.getClientExtensionResults(),
    authenticatorAttachment: credential.authenticatorAttachment,
  }
}

function serializeAuthentication(credential: PublicKeyCredential) {
  const response = credential.response as AuthenticatorAssertionResponse
  return {
    id: credential.id,
    rawId: encodeBase64Url(credential.rawId),
    type: credential.type,
    response: {
      clientDataJSON: encodeBase64Url(response.clientDataJSON),
      authenticatorData: encodeBase64Url(response.authenticatorData),
      signature: encodeBase64Url(response.signature),
      userHandle: response.userHandle ? encodeBase64Url(response.userHandle) : null,
    },
    clientExtensionResults: credential.getClientExtensionResults(),
    authenticatorAttachment: credential.authenticatorAttachment,
  }
}

export async function enrollDevicePasskey(authTransactionId: string) {
  ensureAvailable()
  const { data } = await api.post('/auth/device/register/options', { authTransactionId })
  const options = data.data as CreationOptionsJSON
  const credential = await navigator.credentials.create({
    publicKey: {
      ...options,
      challenge: decodeBase64Url(options.challenge),
      user: { ...options.user, id: decodeBase64Url(options.user.id) },
      excludeCredentials: options.excludeCredentials?.map((item) => ({ ...item, id: decodeBase64Url(item.id) })),
    },
  }) as PublicKeyCredential | null
  if (!credential) throw new Error('Device verification was cancelled.')
  await api.post('/auth/device/register/verify', { authTransactionId, response: serializeRegistration(credential) })
}

export async function verifyDevicePasskey(authTransactionId: string) {
  ensureAvailable()
  const { data } = await api.post('/auth/device/authenticate/options', { authTransactionId })
  await completeDeviceAuthentication(authTransactionId, data.data as RequestOptionsJSON, false)
}

async function completeDeviceAuthentication(authTransactionId: string, options: RequestOptionsJSON, completeLogin: boolean) {
  const credential = await navigator.credentials.get({
    publicKey: {
      ...options,
      challenge: decodeBase64Url(options.challenge),
      allowCredentials: options.allowCredentials?.map((item) => ({ ...item, id: decodeBase64Url(item.id) })),
    },
  }) as PublicKeyCredential | null
  if (!credential) throw new Error('Device verification was cancelled.')
  await api.post('/auth/device/authenticate/verify', { authTransactionId, response: serializeAuthentication(credential) })
  if (completeLogin) await api.post('/auth/complete', { authTransactionId })
}

export async function signInWithDevicePasskey(email: string) {
  ensureAvailable()
  const { data } = await api.post('/auth/device/passwordless/options', { email })
  const { authTransactionId, options } = data.data as { authTransactionId: string; options: RequestOptionsJSON }
  await completeDeviceAuthentication(authTransactionId, options, true)
}
