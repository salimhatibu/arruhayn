import { Word } from '@/components/site/Word'

import { Glyph } from './Glyph'

export function Logo() {
  return (
    <span className="admin-wordmark" role="img" aria-label="Arruhayn staff desk">
      <Word />
      <span>Staff desk</span>
    </span>
  )
}

// The first step of the trail in the top bar.
export function Icon() {
  return <Glyph name="home" size={20} />
}
