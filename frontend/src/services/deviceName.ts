// A readable default name for the device being enrolled, e.g. "Windows device".
export function defaultDeviceName(): string {
  const nav = navigator as Navigator & { userAgentData?: { platform?: string } }
  const platform = `${nav.userAgentData?.platform ?? ''} ${nav.platform ?? ''} ${nav.userAgent ?? ''}`
  if (/iPhone|iPad|iPod/i.test(platform)) return 'iPhone / iPad'
  if (/Android/i.test(platform)) return 'Android device'
  if (/Win/i.test(platform)) return 'Windows device'
  if (/Mac/i.test(platform)) return 'Mac'
  if (/Linux|X11/i.test(platform)) return 'Linux device'
  return 'This device'
}
