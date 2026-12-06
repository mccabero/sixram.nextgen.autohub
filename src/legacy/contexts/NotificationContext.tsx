// @ts-nocheck
import React, { createContext, useContext, useState, useEffect, useCallback } from 'react'
import { useAuth } from '../auth/useAuth'

export type KioskNotification = {
  id: number
  referenceNo: string
  createdDateTime: string
  customerName: string
  plate: string
  vehicleModel: string
}

type NotificationContextValue = {
  kioskCount: number
  kioskItems: KioskNotification[]
  refresh: () => void
}

const NotificationContext = createContext<NotificationContextValue>({
  kioskCount: 0,
  kioskItems: [],
  refresh: () => {},
})

const POLL_INTERVAL = 30_000

export function NotificationProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth()
  const [kioskCount, setKioskCount] = useState(0)
  const [kioskItems, setKioskItems] = useState<KioskNotification[]>([])

  const fetchCount = useCallback(async () => {
    if (!user) return
    try {
      const res = await fetch('/api/notifications/kiosk-count', { headers: { 'X-No-Loading': 'true' } })
      if (!res.ok) return
      const data = await res.json()
      setKioskCount(data.count ?? 0)
      setKioskItems(data.items ?? [])
    } catch {
      // silent — network error shouldn't break the UI
    }
  }, [user])

  useEffect(() => {
    fetchCount()
    const id = setInterval(fetchCount, POLL_INTERVAL)
    return () => clearInterval(id)
  }, [fetchCount])

  useEffect(() => {
    function onStorage(e: StorageEvent) {
      if (e.key === 'kiosk_new_submission') fetchCount()
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [fetchCount])

  return (
    <NotificationContext.Provider value={{ kioskCount, kioskItems, refresh: fetchCount }}>
      {children}
    </NotificationContext.Provider>
  )
}

export function useNotifications() {
  return useContext(NotificationContext)
}
