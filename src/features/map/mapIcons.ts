import type { Map as MapLibreMap, StyleImageInterface } from 'maplibre-gl'
import { categoryOrder, reportCategories } from '../reports/reportCategories.ts'
import type { ReportCategory } from '../reports/reports.ts'

export const brokenColour = reportCategories.broken_light.colour
// A deeper shade of the route purple, so the dot stands out on top of the route.
export const locationColour = '#8b44f7'
const locationRgb = '139, 68, 247'
export const darkStretchColour = '#1e1b4b'

// Drawn at twice the size, so it stays sharp. Bulb shape from Lucide (ISC licence).
const brokenLightSvg = `
  <svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 32 32">
    <circle cx="16" cy="16.75" r="13" fill="#000" opacity="0.22"/>
    <circle cx="16" cy="15" r="12" fill="${brokenColour}" stroke="#fff" stroke-width="2.25"/>
    <g transform="translate(6.4 5.4) scale(0.8)" fill="none" stroke="#fff" stroke-width="2.4"
      stroke-linecap="round" stroke-linejoin="round">
      <path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"/>
      <path d="M9 18h6"/>
      <path d="M10 22h4"/>
      <path d="M3 3l18 18"/>
    </g>
  </svg>`

let brokenLightImage: Promise<HTMLImageElement> | undefined

export function loadBrokenLightIcon(): Promise<HTMLImageElement> {
  brokenLightImage ??= (async () => {
    const image = new Image()
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(brokenLightSvg)}`
    await image.decode()
    return image
  })()
  return brokenLightImage
}

function reportSvg(colour: string, icon: string): string {
  return `
  <svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 32 32">
    <circle cx="16" cy="16.75" r="13" fill="#000" opacity="0.22"/>
    <circle cx="16" cy="15" r="12" fill="${colour}" stroke="#fff" stroke-width="2.25"/>
    <g transform="translate(6.4 5.4) scale(0.8)" fill="none" stroke="#fff" stroke-width="2.4"
      stroke-linecap="round" stroke-linejoin="round">
      <path d="${icon}"/>
    </g>
  </svg>`
}

let reportImages: Promise<[ReportCategory, HTMLImageElement][]> | undefined

/** One round icon per report category, in the category's colour, with its own picture. */
export function loadReportIcons(): Promise<[ReportCategory, HTMLImageElement][]> {
  reportImages ??= Promise.all(
    categoryOrder.map(async (category): Promise<[ReportCategory, HTMLImageElement]> => {
      const { colour, icon } = reportCategories[category]
      const image = new Image()
      image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(reportSvg(colour, icon))}`
      await image.decode()
      return [category, image]
    }),
  )
  return reportImages
}

// Moon shape from Lucide (ISC licence). Repeated along a dark stretch, so it is not colour alone.
const darkStretchSvg = reportSvg(darkStretchColour, 'M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z')

let darkStretchImage: Promise<HTMLImageElement> | undefined

export function loadDarkStretchIcon(): Promise<HTMLImageElement> {
  darkStretchImage ??= (async () => {
    const image = new Image()
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(darkStretchSvg)}`
    await image.decode()
    return image
  })()
  return darkStretchImage
}

/**
 * Where the user is: a purple circle with a white arrow pointing up, like the arrow in Google Maps.
 * The map turns it to where the walker faces or walks. The light purple ring around it beats like a
 * heart so you can see it is live, except for people who asked their phone for less motion.
 */
export function youAreHereIcon(map: MapLibreMap): StyleImageInterface {
  const size = 96
  const isReducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const context = canvas.getContext('2d', { willReadFrequently: true })

  const icon: StyleImageInterface = {
    width: size,
    height: size,
    data: new Uint8Array(size * size * 4),
    render() {
      if (!context) return false
      const middle = size / 2
      const dotRadius = 19
      const beat = isReducedMotion
        ? 0.5
        : (1 - Math.cos((performance.now() / 1600) * Math.PI * 2)) / 2

      context.clearRect(0, 0, size, size)
      context.beginPath()
      context.arc(middle, middle, dotRadius + 12 + 12 * beat, 0, Math.PI * 2)
      context.fillStyle = `rgba(${locationRgb}, ${0.4 - 0.15 * beat})`
      context.fill()

      context.beginPath()
      context.arc(middle, middle, dotRadius + 5, 0, Math.PI * 2)
      context.fillStyle = '#ffffff'
      context.shadowColor = 'rgba(0, 0, 0, 0.35)'
      context.shadowBlur = 8
      context.fill()
      context.shadowBlur = 0

      context.beginPath()
      context.arc(middle, middle, dotRadius, 0, Math.PI * 2)
      context.fillStyle = locationColour
      context.fill()

      context.beginPath()
      context.moveTo(middle, middle - 12)
      context.lineTo(middle + 9, middle + 10)
      context.lineTo(middle, middle + 5)
      context.lineTo(middle - 9, middle + 10)
      context.closePath()
      context.fillStyle = '#ffffff'
      context.strokeStyle = '#ffffff'
      context.lineJoin = 'round'
      context.lineWidth = 2
      context.fill()
      context.stroke()

      icon.data = context.getImageData(0, 0, size, size).data
      if (!isReducedMotion) map.triggerRepaint()
      return true
    },
  }
  return icon
}
