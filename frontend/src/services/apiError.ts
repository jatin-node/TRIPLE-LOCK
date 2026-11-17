import axios from 'axios'

export function getApiErrorMessage(error: unknown): string {
  if (!axios.isAxiosError(error)) {
    return 'Something went wrong. Please try again.'
  }

  if (!error.response) {
    return 'Unable to connect to the server. Please try again later.'
  }

  const status = error.response.status
  const message = error.response.data?.message

  // Display known, user-friendly server messages
  if (
    typeof message === 'string' &&
    [400, 401, 403, 404, 409, 422].includes(status)
  ) {
    return message
  }

  if (status === 429) {
    return 'Too many attempts. Please try again later.'
  }

  if (status >= 500) {
    return 'Service is temporarily unavailable. Please try again later.'
  }

  return 'Something went wrong. Please try again.'
}
// Friendly text for anything that can go wrong during a passkey ceremony or its API calls.
export function getPasskeyErrorMessage(error: unknown): string {
  if (error instanceof DOMException) {
    if (error.name === 'NotAllowedError') return 'The passkey request was canceled or timed out.'
    if (error.name === 'InvalidStateError') return 'This passkey is already registered.'
    if (error.name === 'NotSupportedError') return 'This device does not support passkeys.'
  }
  if (error instanceof Error && error.message === 'Passkeys are unavailable in this app context.') {
    return 'Passkeys are unavailable in this app context. Use localhost or a supported secure origin.'
  }
  if (axios.isAxiosError(error)) return getApiErrorMessage(error)
  return 'The passkey operation could not be completed.'
}
