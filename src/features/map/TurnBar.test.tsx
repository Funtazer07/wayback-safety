import { render, screen } from '@testing-library/react'
import { expect, test } from 'vitest'
import TurnBar from './TurnBar.tsx'

test('shows the next turn with the distance and the street', () => {
  render(<TurnBar turn={{ kind: 'left', street: 'Willemstraat', at: 4 }} metres={104} />)

  const bar = screen.getByRole('region', { name: 'Next turn' })
  expect(bar).toHaveTextContent('In 100 m')
  expect(screen.getByRole('status')).toHaveTextContent('Turn left onto Willemstraat')
})

test('says "Now" when the walker is at the turn', () => {
  render(<TurnBar turn={{ kind: 'right', street: 'Vestdijk', at: 4 }} metres={8} />)

  expect(screen.getByRole('region', { name: 'Next turn' })).toHaveTextContent('Now')
})

test('a path without a name only shows the turn', () => {
  render(<TurnBar turn={{ kind: 'slight-right', street: '', at: 4 }} metres={300} />)

  expect(screen.getByRole('status')).toHaveTextContent(/^Turn slightly right$/)
})

test('the last step tells the walker they arrive', () => {
  render(<TurnBar turn={{ kind: 'arrive', street: 'Stratumseind', at: 9 }} metres={1500} />)

  expect(screen.getByRole('region', { name: 'Next turn' })).toHaveTextContent('In 1.5 km')
  expect(screen.getByRole('status')).toHaveTextContent(/^You arrive at your destination$/)
})
