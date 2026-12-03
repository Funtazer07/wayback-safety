import { useCallback, useEffect, useRef, useState } from 'react'
import { reportPlace, type NewPlaceReport } from './reports.ts'

/** How long Undo is possible. The report is only sent after this. */
export const UNDO_SECONDS = 2

export type PendingItem = {
  id: number
  report: NewPlaceReport
  status: 'waiting' | 'sending' | 'failed'
}

export type PendingReport = ReturnType<typeof usePendingReport>

/**
 * Holds a new report for a short time so it can be undone, then sends it. Reports have no owner on
 * the server, so a report that is sent cannot be taken back by its reporter.
 */
export function usePendingReport(onSent: () => void) {
  const [items, setItems] = useState<PendingItem[]>([])
  // The same list, for timers and page events that run outside a render.
  const itemsRef = useRef<PendingItem[]>([])
  const timers = useRef(new Map<number, number>())
  const nextId = useRef(1)
  const onSentRef = useRef(onSent)
  useEffect(() => {
    onSentRef.current = onSent
  })

  const update = useCallback((change: (items: PendingItem[]) => PendingItem[]) => {
    itemsRef.current = change(itemsRef.current)
    setItems(itemsRef.current)
  }, [])

  const send = useCallback(
    async (id: number) => {
      const item = itemsRef.current.find((each) => each.id === id)
      // Only one send at a time per report, so a double tap cannot save it twice.
      if (!item || item.status === 'sending') return
      window.clearTimeout(timers.current.get(id))
      timers.current.delete(id)
      update((list) => list.map((each) => (each.id === id ? { ...each, status: 'sending' } : each)))
      try {
        await reportPlace(item.report)
        update((list) => list.filter((each) => each.id !== id))
        onSentRef.current()
      } catch {
        update((list) =>
          list.map((each) => (each.id === id ? { ...each, status: 'failed' } : each)),
        )
      }
    },
    [update],
  )

  const sendAllWaiting = useCallback(() => {
    for (const item of itemsRef.current) {
      if (item.status === 'waiting') void send(item.id)
    }
  }, [send])

  function start(report: NewPlaceReport) {
    // An earlier report that can still be undone is sent now, so it is never lost.
    sendAllWaiting()
    const id = nextId.current++
    update((list) => [...list, { id, report, status: 'waiting' }])
    timers.current.set(
      id,
      window.setTimeout(() => void send(id), UNDO_SECONDS * 1000),
    )
  }

  function undo(id: number) {
    window.clearTimeout(timers.current.get(id))
    timers.current.delete(id)
    update((list) => list.filter((each) => each.id !== id || each.status !== 'waiting'))
  }

  function dismiss(id: number) {
    update((list) => list.filter((each) => each.id !== id))
  }

  // Closing the app, locking the phone or leaving the map does not lose a report that was not undone.
  useEffect(() => {
    const allTimers = timers.current
    function onHide() {
      if (document.visibilityState === 'hidden') sendAllWaiting()
    }
    window.addEventListener('pagehide', sendAllWaiting)
    document.addEventListener('visibilitychange', onHide)
    return () => {
      window.removeEventListener('pagehide', sendAllWaiting)
      document.removeEventListener('visibilitychange', onHide)
      for (const timer of allTimers.values()) window.clearTimeout(timer)
      allTimers.clear()
      for (const item of itemsRef.current) {
        if (item.status === 'waiting') reportPlace(item.report).catch(() => {})
      }
      itemsRef.current = []
    }
  }, [sendAllWaiting])

  return {
    /** The newest report: the one the banner shows. */
    current: items[items.length - 1] ?? null,
    start,
    undo,
    dismiss,
    retry: (id: number) => void send(id),
  }
}
