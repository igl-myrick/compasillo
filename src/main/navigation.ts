import { pathToFileURL } from 'node:url'

export interface AppLocation {
  indexFile: string
  devServerUrl?: string | undefined
}

/** Whether a navigation target is the app's own page (dev server or bundled index). */
export function isOwnAppUrl(url: string, location: AppLocation): boolean {
  if (!URL.canParse(url)) return false
  const target = new URL(url)
  if (location.devServerUrl) return target.origin === new URL(location.devServerUrl).origin

  // Compare protocol, host and path: on Windows a file URL with a host is a UNC
  // share, so the path alone would let file://attacker/... through.
  const own = pathToFileURL(location.indexFile)
  return (
    target.protocol === own.protocol && target.host === own.host && target.pathname === own.pathname
  )
}
