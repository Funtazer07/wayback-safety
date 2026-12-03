import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { LngLat } from './geometry.ts'
import type { MeasuredRoute } from './lamps.ts'
import RoutePlanner from './RoutePlanner.tsx'

const services = vi.hoisted(() => ({
  fetchRoutes: vi.fn(),
  fetchPlaceReports: vi.fn(),
  measureRouteLamps: vi.fn(),
  findLampNear: vi.fn(),
  fetchBrokenLights: vi.fn(),
  reportBrokenLight: vi.fn(),
  searchPlaces: vi.fn(),
}))

vi.mock('./routes.ts', () => ({ fetchRoutes: services.fetchRoutes }))
vi.mock('./places.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./places.ts')>()),
  searchPlaces: services.searchPlaces,
}))
vi.mock('../reports/reports.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../reports/reports.ts')>()),
  fetchPlaceReports: services.fetchPlaceReports,
}))
vi.mock('./brokenLights.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./brokenLights.ts')>()),
  fetchBrokenLights: services.fetchBrokenLights,
  reportBrokenLight: services.reportBrokenLight,
}))
vi.mock('./lamps.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./lamps.ts')>()),
  measureRouteLamps: services.measureRouteLamps,
  findLampNear: services.findLampNear,
}))

// MapLibre needs a real browser. The stand-in's buttons play the user's taps and long press.
vi.mock('./MapView.tsx', () => ({
  default: (props: {
    brokenLights: unknown[]
    onTap?: (point: LngLat) => void
    onHold: (point: LngLat) => void
  }) => (
    <div>
      <p>Broken lights on the map: {props.brokenLights.length}</p>
      <button type="button" onClick={() => props.onTap?.([5.4791, 51.4385])}>
        Tap Stratumseind
      </button>
      <button type="button" onClick={() => props.onTap?.([5.4797, 51.4433])}>
        Tap the station
      </button>
      <button type="button" onClick={() => props.onHold([5.4784, 51.4412])}>
        Hold at Vestdijk
      </button>
    </div>
  ),
}))

// Two ways from Stratumseind to the station, side by side about 150 m apart.
function way(longitude: number): LngLat[] {
  return Array.from({ length: 12 }, (_, step) => [longitude, 51.4385 + step * 0.0004])
}
const viaCityCentre = { coordinates: way(5.4791), duration: 840 }
const quickWay = { coordinates: way(5.4813), duration: 660 }

function measured(route: typeof viaCityCentre, lampsPerKm: number, brokenCount = 0) {
  return {
    ...route,
    length: 1000,
    lampCount: lampsPerKm,
    brokenCount,
    lampsPerKm,
    longestDark: 90,
    darkStretches: [],
  } as MeasuredRoute
}

const onRouteChange = vi.fn()

function click(name: string | RegExp) {
  fireEvent.click(screen.getByRole('button', { name }))
}

const vestdijkLamp = {
  lampId: '776',
  coordinates: [5.478385, 51.441212] as LngLat,
  street: 'Vestdijk',
  number: '002',
}

beforeEach(() => {
  vi.clearAllMocks()
  localStorage.clear()
  services.fetchPlaceReports.mockResolvedValue([])
  services.fetchBrokenLights.mockResolvedValue([])
  services.reportBrokenLight.mockImplementation(async (lamp: typeof vestdijkLamp) => ({
    lampId: lamp.lampId,
    coordinates: lamp.coordinates,
    street: lamp.street,
    reportedAt: '2026-10-16T22:30:00.000Z',
  }))
  services.fetchRoutes.mockResolvedValue([quickWay, viaCityCentre])
  // The quick way has fewer lights; a broken light takes one off the route through the centre.
  services.measureRouteLamps.mockImplementation(async (route, brokenPlaces: Set<string>) =>
    route === quickWay
      ? measured(quickWay, 27)
      : measured(viaCityCentre, 91 - brokenPlaces.size, brokenPlaces.size),
  )
  services.findLampNear.mockResolvedValue(vestdijkLamp)
  services.searchPlaces.mockResolvedValue([station])
})

const station = {
  id: 'adr-station',
  label: 'Stationsplein 17, 5611AC Eindhoven',
  coordinates: [5.4797, 51.4433] as LngLat,
}

function typeSearch(text: string) {
  fireEvent.change(screen.getByRole('searchbox', { name: 'Where are you going?' }), {
    target: { value: text },
  })
}

test('a destination typed in the search bar gets its routes, like a tap on the map', async () => {
  render(<RoutePlanner onRouteChange={onRouteChange} />)
  click('Tap Stratumseind')

  typeSearch('stationsplein 17')
  fireEvent.click(await screen.findByRole('button', { name: station.label }))

  expect(await screen.findByRole('region', { name: 'Choose a route' })).toBeInTheDocument()
  expect(services.searchPlaces).toHaveBeenCalledWith('stationsplein 17', expect.any(AbortSignal))
  expect(services.fetchRoutes).toHaveBeenCalledWith(
    [5.4791, 51.4385],
    station.coordinates,
    expect.any(AbortSignal),
  )
  // The search bar makes room for the map; only the × to start over stays.
  expect(screen.queryByRole('searchbox')).not.toBeInTheDocument()
})

test('the × shown with the routes clears them and brings the search bar back', async () => {
  render(<RoutePlanner onRouteChange={onRouteChange} />)
  click('Tap Stratumseind')
  click('Tap the station')
  expect(await screen.findByRole('region', { name: 'Choose a route' })).toBeInTheDocument()

  click('Start over')

  expect(screen.queryByRole('region', { name: 'Choose a route' })).not.toBeInTheDocument()
  expect(screen.getByRole('searchbox', { name: 'Where are you going?' })).toHaveValue('')
})

test('a destination searched before the start is planned once the start is tapped', async () => {
  render(<RoutePlanner onRouteChange={onRouteChange} />)

  typeSearch('stationsplein')
  fireEvent.click(await screen.findByRole('button', { name: station.label }))
  expect(screen.getByText('Tap the map where you start, or use My location.')).toBeInTheDocument()
  expect(services.fetchRoutes).not.toHaveBeenCalled()

  click('Tap Stratumseind')

  expect(await screen.findByRole('region', { name: 'Choose a route' })).toBeInTheDocument()
})

test('the map finds the user on opening, so a search starts from there without a tap', async () => {
  vi.stubGlobal('navigator', {
    ...navigator,
    geolocation: {
      watchPosition: (found: PositionCallback) => {
        found({
          coords: { longitude: 5.4791, latitude: 51.4385, accuracy: 10 },
        } as GeolocationPosition)
        return 1
      },
      clearWatch: vi.fn(),
    },
  })
  render(<RoutePlanner onRouteChange={onRouteChange} />)

  typeSearch('stationsplein 17')
  fireEvent.click(await screen.findByRole('button', { name: station.label }))

  expect(await screen.findByRole('region', { name: 'Choose a route' })).toBeInTheDocument()
  expect(services.fetchRoutes).toHaveBeenCalledWith(
    [5.4791, 51.4385],
    station.coordinates,
    expect.any(AbortSignal),
  )
})

afterEach(() => {
  // Close the map first: it stops watching the location on the way out.
  cleanup()
  vi.unstubAllGlobals()
})

test('the search says so when nothing is found', async () => {
  services.searchPlaces.mockResolvedValue([])
  render(<RoutePlanner onRouteChange={onRouteChange} />)

  typeSearch('Amsterdam')

  expect(await screen.findByText(/No address found in Eindhoven/)).toBeInTheDocument()
})

test('the search says so when the service cannot be reached', async () => {
  services.searchPlaces.mockRejectedValue(new Error('network'))
  render(<RoutePlanner onRouteChange={onRouteChange} />)

  typeSearch('Vestdijk')

  expect(await screen.findByRole('alert')).toHaveTextContent('Could not search.')
})

test('a home is saved with the search bar, and from then on one tap plans the walk home', async () => {
  render(<RoutePlanner onRouteChange={onRouteChange} />)
  click('Tap Stratumseind')

  click('Set home')
  typeSearch('stationsplein 17')
  fireEvent.click(await screen.findByRole('button', { name: station.label }))

  await screen.findByRole('region', { name: 'Choose a route' })
  expect(JSON.parse(localStorage.getItem('wayback.home')!)).toEqual({
    label: station.label,
    coordinates: station.coordinates,
  })
  await waitFor(() =>
    expect(onRouteChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ destinationLabel: 'Home' }),
    ),
  )

  click('Start over')
  services.fetchRoutes.mockClear()
  click('Tap Stratumseind')
  click('Home')

  await screen.findByRole('region', { name: 'Choose a route' })
  expect(services.fetchRoutes).toHaveBeenCalledWith(
    [5.4791, 51.4385],
    station.coordinates,
    expect.any(AbortSignal),
  )
})

test('a saved home can be removed again', () => {
  localStorage.setItem(
    'wayback.home',
    JSON.stringify({ label: station.label, coordinates: station.coordinates }),
  )
  render(<RoutePlanner onRouteChange={onRouteChange} />)

  click('Change home')
  click('Remove saved home')

  expect(screen.getByRole('button', { name: 'Set home' })).toBeInTheDocument()
  expect(localStorage.getItem('wayback.home')).toBeNull()
})

test('a searched address is the walk’s destination name', async () => {
  render(<RoutePlanner onRouteChange={onRouteChange} />)
  click('Tap Stratumseind')
  typeSearch('stationsplein')
  fireEvent.click(await screen.findByRole('button', { name: station.label }))

  await waitFor(() =>
    expect(onRouteChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ destinationLabel: station.label }),
    ),
  )
})

test('Start over empties the search bar', async () => {
  render(<RoutePlanner onRouteChange={onRouteChange} />)
  click('Tap Stratumseind')
  typeSearch('stationsplein')
  fireEvent.click(await screen.findByRole('button', { name: station.label }))

  click('Start over')

  expect(screen.getByRole('searchbox')).toHaveValue('')
})

test('a user picks a start and a destination and gets the recommended route first while longer alternatives remain available', async () => {
  render(<RoutePlanner onRouteChange={onRouteChange} />)
  expect(screen.getByText('Tap the map where you start, or use My location.')).toBeInTheDocument()

  click('Tap Stratumseind')
  expect(screen.getByText(/You can also tap where you want to go/)).toBeInTheDocument()
  click('Tap the station')

  const list = await screen.findByRole('region', { name: 'Choose a route' })
  const [first, second] = within(list).getAllByRole('button')
  expect(first).toHaveTextContent('Fastest')
  expect(first).toHaveAttribute('aria-pressed', 'true')
  expect(second).toHaveTextContent('Most street lights')
  expect(second).toHaveTextContent('91 lights')
  expect(services.fetchRoutes).toHaveBeenCalledWith(
    [5.4791, 51.4385],
    [5.4797, 51.4433],
    expect.any(AbortSignal),
  )
})

test('choosing a route closes the list and keeps a short summary', async () => {
  render(<RoutePlanner onRouteChange={onRouteChange} />)
  click('Tap Stratumseind')
  click('Tap the station')

  fireEvent.click(await screen.findByRole('button', { name: /Fastest/ }))

  expect(screen.queryByRole('region', { name: 'Choose a route' })).not.toBeInTheDocument()
  expect(screen.getByRole('region', { name: 'Your route' })).toHaveTextContent('Fastest')

  click('Other routes')
  expect(screen.getByRole('region', { name: 'Choose a route' })).toBeInTheDocument()
})

test('a long press reports the nearest street light, and the routes are counted again', async () => {
  render(<RoutePlanner onRouteChange={onRouteChange} />)
  click('Tap Stratumseind')
  click('Tap the station')
  fireEvent.click(await screen.findByRole('button', { name: /Fastest/ }))

  click('Hold at Vestdijk')
  const menu = screen.getByRole('dialog', { name: 'Report a problem here' })
  const report = await within(menu).findByRole('button', { name: /Vestdijk, number 002/ })
  fireEvent.click(report)

  expect(await screen.findByText('Thank you. The light is marked as broken.')).toBeInTheDocument()
  // The user's choice stays: still the fastest route, with the list closed.
  expect(screen.getByRole('region', { name: 'Your route' })).toHaveTextContent('Fastest')
  click('Other routes')
  expect(screen.getByRole('region', { name: 'Choose a route' })).toHaveTextContent(
    '90 lights, 90 per km',
  )
  expect(services.reportBrokenLight).toHaveBeenCalledWith(vestdijkLamp)
})

test('the user is told when a report could not be saved', async () => {
  services.reportBrokenLight.mockRejectedValue(new Error('Network error'))
  render(<RoutePlanner onRouteChange={onRouteChange} />)

  click('Hold at Vestdijk')
  fireEvent.click(await screen.findByRole('button', { name: /Vestdijk, number 002/ }))

  expect(
    await screen.findByText('Could not save this. Check your connection and try again.'),
  ).toBeInTheDocument()
})

test('lights other users reported are loaded when the map opens', async () => {
  services.fetchBrokenLights.mockResolvedValue([
    {
      lampId: '776',
      coordinates: vestdijkLamp.coordinates,
      street: 'Vestdijk',
      reportedAt: '2026-10-16T22:30:00.000Z',
    },
  ])
  render(<RoutePlanner onRouteChange={onRouteChange} />)
  expect(await screen.findByText('Broken lights on the map: 1')).toBeInTheDocument()

  click('Hold at Vestdijk')

  expect(await screen.findByText(/is already reported as broken/)).toBeInTheDocument()
})

test('a light that is already reported cannot be reported twice', async () => {
  render(<RoutePlanner onRouteChange={onRouteChange} />)
  click('Hold at Vestdijk')
  fireEvent.click(await screen.findByRole('button', { name: /Vestdijk, number 002/ }))
  await screen.findByText('Broken lights on the map: 1')

  click('Hold at Vestdijk')

  expect(await screen.findByText(/is already reported as broken/)).toBeInTheDocument()
  expect(screen.getByRole('button', { name: /Broken street light/ })).toBeDisabled()
})

test('a long press far from any street light says so', async () => {
  services.findLampNear.mockResolvedValue(null)
  render(<RoutePlanner onRouteChange={onRouteChange} />)

  click('Hold at Vestdijk')

  expect(await screen.findByText(/No street light found near this spot/)).toBeInTheDocument()
  click('Cancel')
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

test('tells which route is on the map, so the walk can show it', async () => {
  render(<RoutePlanner onRouteChange={onRouteChange} />)
  expect(onRouteChange).toHaveBeenLastCalledWith(null)

  click('Tap Stratumseind')
  click('Tap the station')
  await screen.findByRole('region', { name: 'Choose a route' })
  await waitFor(() =>
    expect(onRouteChange).toHaveBeenLastCalledWith(
      expect.objectContaining({
        coordinates: quickWay.coordinates,
        seconds: quickWay.duration,
        metres: expect.any(Number),
      }),
    ),
  )

  fireEvent.click(screen.getByRole('button', { name: /Fastest/ }))
  expect(onRouteChange).toHaveBeenLastCalledWith(
    expect.objectContaining({ coordinates: quickWay.coordinates }),
  )

  click('Start over')
  expect(onRouteChange).toHaveBeenLastCalledWith(null)
})

test('Cancel clears the chosen route without starting a walk', async () => {
  const onStartWalk = vi.fn()
  render(<RoutePlanner onRouteChange={onRouteChange} onStartWalk={onStartWalk} />)
  click('Tap Stratumseind')
  click('Tap the station')
  await screen.findByRole('region', { name: 'Choose a route' })
  expect(screen.getByRole('button', { name: 'Start walk' })).toBeInTheDocument()
  click('Cancel')
  expect(screen.queryByRole('region', { name: 'Choose a route' })).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Cancel' })).not.toBeInTheDocument()
  expect(onRouteChange).toHaveBeenLastCalledWith(null)
  expect(onStartWalk).not.toHaveBeenCalled()
  expect(screen.getByRole('button', { name: 'My location' })).toBeInTheDocument()
})

test('route reports appear on the matching route and remain in its selected summary', async () => {
  services.fetchPlaceReports.mockResolvedValue([
    { id: 'quiet', category: 'quiet', coordinates: [5.4813, 51.4408], reportedAt: new Date() },
    { id: 'dark', category: 'dark_area', coordinates: [5.4813, 51.4408], reportedAt: new Date() },
    {
      id: 'unsafe',
      category: 'unsafe',
      coordinates: [5.4791, 51.4408],
      reportedAt: new Date(Date.now() - 60_000),
    },
  ])
  render(<RoutePlanner onRouteChange={onRouteChange} />)
  click('Tap Stratumseind')
  click('Tap the station')
  const list = await screen.findByRole('region', { name: 'Choose a route' })
  await waitFor(() => expect(within(list).getByText('Quiet')).toBeInTheDocument())
  const [first, second] = within(list).getAllByRole('button')
  expect(second).toHaveTextContent('Reported unsafe')
  expect(second).not.toHaveTextContent('Quiet')
  expect(first).toHaveTextContent('Quiet')
  expect(first).toHaveTextContent('Less light reported')
  fireEvent.click(first)
  const summary = screen.getByRole('region', { name: 'Your route' })
  expect(summary).toHaveTextContent('Quiet')
  expect(summary).toHaveTextContent('Less light reported')
})

test('SOS and Report share a control row anchored above the route panel', async () => {
  render(<RoutePlanner onRouteChange={vi.fn()} sosControl={<button>SOS</button>} />)
  expect(screen.getByRole('button', { name: 'Report' }).parentElement).toContainElement(
    screen.getByRole('button', { name: 'SOS' }),
  )
  fireEvent.click(screen.getByRole('button', { name: 'Tap Stratumseind' }))
  fireEvent.click(screen.getByRole('button', { name: 'Tap the station' }))
  await screen.findByText('Most street lights')
  const controls = screen.getByRole('button', { name: 'Report' }).parentElement
  expect(controls).toContainElement(screen.getByRole('button', { name: 'SOS' }))
  expect(controls?.parentElement).toHaveClass('map-bottom')
})

test('a recent report changes the suggested route and the explanation survives selecting it', async () => {
  const longer = { ...viaCityCentre, duration: 780 }
  services.fetchRoutes.mockResolvedValue([quickWay, longer])
  services.measureRouteLamps.mockImplementation(async (route) =>
    measured(route, route === quickWay ? 90 : 30),
  )
  services.fetchPlaceReports.mockResolvedValue([
    {
      id: 'unsafe',
      category: 'unsafe',
      coordinates: [5.4813, 51.4408],
      reportedAt: new Date(Date.now() - 20 * 60_000),
    },
  ])
  render(<RoutePlanner onRouteChange={onRouteChange} />)
  click('Tap Stratumseind')
  click('Tap the station')
  const list = await screen.findByRole('region', { name: 'Choose a route' })
  await waitFor(() =>
    expect(within(list).getByText(/Avoids a spot reported 20 minutes ago/)).toBeInTheDocument(),
  )
  const [recommended, fastest] = within(list).getAllByRole('button')
  expect(recommended).toHaveTextContent('2 min longer')
  expect(recommended).toHaveAttribute('aria-pressed', 'true')
  expect(fastest).toHaveTextContent('1 recent report on this route')
  fireEvent.click(recommended)
  expect(screen.getByRole('region', { name: 'Your route' })).toHaveTextContent(
    'Avoids a spot reported 20 minutes ago',
  )
  click('Other routes')
  fireEvent.click(screen.getByRole('button', { name: /Fastest/ }))
  expect(screen.getByRole('region', { name: 'Your route' })).toHaveTextContent(
    '1 recent report on this route',
  )
})

test('a report loaded after planning updates the suggestion without overwriting a manual choice', async () => {
  let loadReports: (reports: unknown[]) => void = () => {}
  services.fetchPlaceReports.mockReturnValue(
    new Promise((resolve) => {
      loadReports = resolve
    }),
  )
  render(<RoutePlanner onRouteChange={onRouteChange} />)
  click('Tap Stratumseind')
  click('Tap the station')
  await screen.findByRole('region', { name: 'Choose a route' })
  fireEvent.click(screen.getByRole('button', { name: /Most street lights/ }))
  loadReports([
    {
      id: 'unsafe',
      category: 'unsafe',
      coordinates: [5.4791, 51.4408],
      reportedAt: new Date(Date.now() - 60_000),
    },
  ])
  await waitFor(() =>
    expect(screen.getByRole('region', { name: 'Your route' })).toHaveTextContent(
      '1 recent report on this route',
    ),
  )
  expect(onRouteChange).toHaveBeenLastCalledWith(
    expect.objectContaining({ coordinates: viaCityCentre.coordinates }),
  )
})

test('reports arriving after the route response still affect the initial suggestion', async () => {
  let loadReports: (reports: unknown[]) => void = () => {}
  services.fetchPlaceReports.mockReturnValue(
    new Promise((resolve) => {
      loadReports = resolve
    }),
  )
  const longer = { ...viaCityCentre, duration: 780 }
  services.fetchRoutes.mockResolvedValue([quickWay, longer])
  services.measureRouteLamps.mockImplementation(async (route) =>
    measured(route, route === quickWay ? 90 : 30),
  )
  render(<RoutePlanner onRouteChange={onRouteChange} />)
  click('Tap Stratumseind')
  click('Tap the station')
  await screen.findByRole('region', { name: 'Choose a route' })
  expect(onRouteChange).toHaveBeenLastCalledWith(
    expect.objectContaining({ coordinates: quickWay.coordinates }),
  )
  loadReports([
    {
      id: 'late',
      category: 'unsafe',
      coordinates: [5.4813, 51.4408],
      reportedAt: new Date(Date.now() - 60_000),
    },
  ])
  await waitFor(() =>
    expect(onRouteChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ coordinates: longer.coordinates }),
    ),
  )
  expect(screen.getByRole('button', { name: /Avoids a spot/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
})

test('only passing time updates the report age without changing the map route or card order', async () => {
  const start = new Date('2026-12-02T22:00:00Z')
  vi.useFakeTimers()
  vi.setSystemTime(start)
  try {
    const longer = { ...viaCityCentre, duration: 780 }
    services.fetchRoutes.mockResolvedValue([quickWay, longer])
    services.measureRouteLamps.mockImplementation(async (route) =>
      measured(route, route === quickWay ? 90 : 30),
    )
    services.fetchPlaceReports.mockResolvedValue([
      {
        id: 'unsafe',
        category: 'unsafe',
        coordinates: [5.4813, 51.4408],
        reportedAt: new Date(+start - 179 * 60_000),
      },
      ...[1, 2, 3].map((id) => ({
        id: String(id),
        category: 'dark_area',
        coordinates: [5.4791, 51.4408],
        reportedAt: new Date(+start - 60 * 60_000),
      })),
    ])
    await act(async () => {
      render(<RoutePlanner onRouteChange={onRouteChange} />)
    })
    act(() => click('Tap Stratumseind'))
    await act(async () => click('Tap the station'))
    const list = screen.getByRole('region', { name: 'Choose a route' })
    const before = within(list).getAllByRole('button')
    expect(before[0]).toHaveTextContent('Avoids a spot reported 2 hours ago')
    expect(onRouteChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ coordinates: longer.coordinates }),
    )
    const calls = onRouteChange.mock.calls.length
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2 * 60_000)
    })
    const after = within(list).getAllByRole('button')
    expect(after[0]).toBe(before[0])
    expect(after[0]).toHaveTextContent('Avoids a spot reported 3 hours ago')
    expect(after[0]).toHaveAttribute('aria-pressed', 'true')
    expect(after[1]).toHaveTextContent('Fastest')
    expect(onRouteChange).toHaveBeenCalledTimes(calls)
    expect(services.fetchRoutes).toHaveBeenCalledTimes(1)
  } finally {
    cleanup()
    vi.useRealTimers()
  }
})
