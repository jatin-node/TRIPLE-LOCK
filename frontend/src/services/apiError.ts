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