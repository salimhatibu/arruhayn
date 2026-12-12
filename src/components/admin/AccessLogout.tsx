import { LogOutIcon } from '@payloadcms/ui'

import { ACCESS_LOGOUT, accessEnabled } from '@/auth/access-config'

// The log-out button in the admin's side menu. With Cloudflare Access on it ends the Access session
// too; otherwise it is Payload's own log-out.
export function AccessLogout() {
  const href = accessEnabled() ? ACCESS_LOGOUT : '/admin/logout'
  return (
    <a className="nav__log-out" href={href} aria-label="Log out" title="Log out">
      <LogOutIcon />
    </a>
  )
}
