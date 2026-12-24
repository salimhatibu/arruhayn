import { ACCESS_LOGOUT, accessEnabled } from '@/auth/access-config'
import { Word } from '@/components/site/Word'

// The sign-in page. Beside the form the site's name stands on its construction lines, the way a
// calligrapher sets it out: its stroke and its alif measured in nuqtas.
const dots = (n: number) => Array.from({ length: n }, (_, i) => <span key={i} className="nuqta" style={{ '--i': i } as React.CSSProperties} />)

export function StaffNotice() {
  const access = accessEnabled()
  return (
    <div className="staff-notice">
      <div className="measured" aria-hidden="true">
        <div className="measured__sheet">
          <span className="measured__line" style={{ top: '5.2cqw' }} />
          <span className="measured__line" style={{ top: '24.8cqw', animationDelay: '0.12s' }} />
          <Word sag={50} />
          <span className="measured__dots measured__dots--across">{dots(9)}</span>
          <span className="measured__dots measured__dots--up">{dots(5)}</span>
        </div>
      </div>
      <h1>{access ? 'You are not on the staff list' : 'Sign in to the staff desk'}</h1>
      {access ? (
        <p>
          Cloudflare confirmed your email, but it is not on the staff list. Ask an admin to add you under Settings, Staff, or{' '}
          <a href={ACCESS_LOGOUT}>sign in with a different email</a>.
        </p>
      ) : (
        <p>Use the email and password an admin set up for you. After five wrong attempts the account locks for 15 minutes.</p>
      )}
    </div>
  )
}
