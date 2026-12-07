import type { TurnKind } from './turns.ts'

// Drawn for a turn to the left, with the walker coming from the bottom. A turn to the right is the
// same picture mirrored.
const paths: Record<string, string> = {
  turn: 'M16 21v-8a4 4 0 0 0-4-4H5M9 5 5 9l4 4',
  slight: 'M16 21v-6L8 7M8 13V7h6',
  sharp: 'M16 21V6L6 16M6 10v6h6',
  straight: 'M12 21V4M6 10l6-6 6 6',
  'u-turn': 'M16 21V9a4 4 0 0 0-8 0v8M4 13l4 4 4-4',
  roundabout: 'M12 21v-6M15 8.5l5-5M15 3.5h5v5M12 15a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7',
  arrive: 'M12 21s-6-5.3-6-11a6 6 0 0 1 12 0c0 5.7-6 11-6 11ZM12 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4',
}

function shapeOf(kind: TurnKind): { path: string; isMirrored: boolean } {
  const isMirrored = kind.endsWith('right')
  const side = kind.replace(/-?(left|right)$/, '')
  if (side === '') return { path: paths.turn, isMirrored }
  if (side === 'slight' || side === 'keep') return { path: paths.slight, isMirrored }
  return { path: paths[side], isMirrored }
}

function TurnIcon({ kind }: { kind: TurnKind }) {
  const { path, isMirrored } = shapeOf(kind)
  return (
    <svg className="turn-bar-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d={path} transform={isMirrored ? 'matrix(-1 0 0 1 24 0)' : undefined} />
    </svg>
  )
}

export default TurnIcon
