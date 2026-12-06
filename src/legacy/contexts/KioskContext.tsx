import React, { createContext, useContext, useState, useCallback, useEffect } from 'react'

type KioskCustomer = {
  id: number
  firstName: string
  lastName: string
  mobileNumber: string
  email: string | null
}

type KioskVehicle = {
  id: number
  plateNo: string
  year: number
  vehicle: string
  vehicleModelId: number
}

type KioskService = {
  id: number
  name: string
  code: string
  standardRate: number
  standardHours: number
  serviceGroup: { id: number; name: string } | null
}

type KioskPackage = {
  id: number
  name: string
  code: string
  totalAmount: number
}

type KioskBranding = {
  companyName: string
  companyTag: string
  companyLogo: string
  backgroundImage: string
}

type KioskSession = {
  plate: string
  found: boolean | null
  customer: KioskCustomer | null
  vehicle: KioskVehicle | null
  customerId: number | null
  vehicleId: number | null
  selectedServices: KioskService[]
  selectedPackages: KioskPackage[]
}

type KioskContextValue = {
  session: KioskSession
  branding: KioskBranding
  setBranding: (b: KioskBranding) => void
  setPlate: (plate: string) => void
  setLookupResult: (result: { found: boolean; customer?: KioskCustomer; vehicle?: KioskVehicle }) => void
  setRegistered: (customerId: number, vehicleId: number, customer?: Pick<KioskCustomer, 'firstName' | 'lastName' | 'mobileNumber'> | null) => void
  toggleService: (service: KioskService) => void
  togglePackage: (pkg: KioskPackage) => void
  reset: () => void
}

const defaultSession: KioskSession = {
  plate: '',
  found: null,
  customer: null,
  vehicle: null,
  customerId: null,
  vehicleId: null,
  selectedServices: [],
  selectedPackages: [],
}

const defaultBranding: KioskBranding = {
  companyName: 'NextGen AutoHub',
  companyTag: 'Self-Service Kiosk',
  companyLogo: '',
  backgroundImage: '/login-bg.jpg',
}

const SESSION_STORAGE_KEY = 'kiosk_session'
const SESSION_TTL_MS = 5 * 60 * 1000

function persistSession(s: KioskSession) {
  if (!s.plate && !s.customerId) {
    try { sessionStorage.removeItem(SESSION_STORAGE_KEY) } catch {}
    return
  }
  try {
    sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify({ s, t: Date.now() }))
  } catch {}
}

function restoreSession(): KioskSession | null {
  try {
    const raw = sessionStorage.getItem(SESSION_STORAGE_KEY)
    if (!raw) return null
    const { s, t } = JSON.parse(raw) as { s: KioskSession; t: number }
    if (Date.now() - t > SESSION_TTL_MS) {
      sessionStorage.removeItem(SESSION_STORAGE_KEY)
      return null
    }
    return s
  } catch {
    return null
  }
}

const KioskContext = createContext<KioskContextValue | null>(null)

export function KioskProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<KioskSession>(() => restoreSession() ?? defaultSession)
  const [branding, setBranding] = useState<KioskBranding>(defaultBranding)

  useEffect(() => { persistSession(session) }, [session])

  const setPlate = useCallback((plate: string) => {
    setSession(s => ({ ...s, plate }))
  }, [])

  const setLookupResult = useCallback((result: { found: boolean; customer?: KioskCustomer; vehicle?: KioskVehicle }) => {
    setSession(s => ({
      ...s,
      found: result.found,
      customer: result.customer ?? null,
      vehicle: result.vehicle ?? null,
      customerId: result.customer?.id ?? null,
      vehicleId: result.vehicle?.id ?? null,
    }))
  }, [])

  const setRegistered = useCallback((customerId: number, vehicleId: number, customer?: Pick<KioskCustomer, 'firstName' | 'lastName' | 'mobileNumber'> | null) => {
    setSession(s => ({
      ...s,
      customerId,
      vehicleId,
      customer: customer ? {
        id: customerId,
        firstName: customer.firstName,
        lastName: customer.lastName,
        mobileNumber: customer.mobileNumber,
        email: s.customer?.email ?? null,
      } : s.customer,
    }))
  }, [])

  const toggleService = useCallback((service: KioskService) => {
    setSession(s => {
      const exists = s.selectedServices.some(sv => sv.id === service.id)
      if (exists) {
        return { ...s, selectedServices: s.selectedServices.filter(sv => sv.id !== service.id) }
      }
      return { ...s, selectedServices: [...s.selectedServices, service] }
    })
  }, [])

  const togglePackage = useCallback((pkg: KioskPackage) => {
    setSession(s => {
      const exists = s.selectedPackages.some(p => p.id === pkg.id)
      if (exists) return { ...s, selectedPackages: s.selectedPackages.filter(p => p.id !== pkg.id) }
      return { ...s, selectedPackages: [...s.selectedPackages, pkg] }
    })
  }, [])

  const reset = useCallback(() => {
    try { sessionStorage.removeItem(SESSION_STORAGE_KEY) } catch {}
    setSession(defaultSession)
  }, [])

  return (
    <KioskContext.Provider value={{ session, branding, setBranding, setPlate, setLookupResult, setRegistered, toggleService, togglePackage, reset }}>
      {children}
    </KioskContext.Provider>
  )
}

export function useKiosk() {
  const ctx = useContext(KioskContext)
  if (!ctx) throw new Error('useKiosk must be used inside KioskProvider')
  return ctx
}
