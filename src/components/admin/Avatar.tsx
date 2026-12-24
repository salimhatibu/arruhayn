import { Glyph } from './Glyph'
import { LIST_ICONS } from './listMeta'

// The account button in the top bar on phones: a plain icon, instead of asking Gravatar for a picture.
export function Avatar() {
  return <Glyph d={LIST_ICONS.scholars} size={20} />
}
