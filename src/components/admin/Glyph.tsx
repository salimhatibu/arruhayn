// The desk's line icons, one weight on a 24-unit grid. Collections keep theirs in listMeta.ts.
const PATHS = {
  home: 'M4 11.5 12 5l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1v-7.5Z',
  search: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13Zm9.5 3-4.8-4.8',
  plus: 'M12 5v14M5 12h14',
  arrow: 'M5 12h14m-5.5-5.5L19 12l-5.5 5.5',
  out: 'M14 5h5v5m0-5-8 8M18 14v4a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h4',
  leave: 'M14 5H6a1 1 0 0 0-1 1v12a1 1 0 0 0 1 1h8m-3-7h9m-3.5-3.5L20 12l-3.5 3.5',
  settings: 'M5 8h8m4 0h2M5 16h2m4 0h8M15 10a2 2 0 1 0 0-4 2 2 0 0 0 0 4Zm-6 8a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z',
  download: 'M12 4v11m0 0-4-4m4 4 4-4M5 19h14',
  close: 'M6 6l12 12M18 6 6 18',
  clock: 'M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm0-12.5V12l3 2',
  check: 'm5 12.5 4.5 4.5L19 7.5',
} as const

export type GlyphName = keyof typeof PATHS

export function Glyph({ name, d, size = 18 }: { name?: GlyphName; d?: string; size?: number }) {
  return (
    <svg className="glyph" width={size} height={size} style={{ width: `${size / 15}rem`, height: `${size / 15}rem` }} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d ?? PATHS[name ?? 'arrow']} />
    </svg>
  )
}
