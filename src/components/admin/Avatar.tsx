import type { ServerProps } from 'payload'

import { firstName } from './desk'

// The account button in the top bar: the person's initial, instead of asking Gravatar for a picture.
export function Avatar({ user }: ServerProps) {
  return (
    <span className="desk-avatar" aria-hidden="true">
      {(firstName(user) || user?.email || '?').charAt(0).toUpperCase()}
    </span>
  )
}
