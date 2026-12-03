// @ts-nocheck
import React, { createContext, useContext, useState, useCallback } from 'react'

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
}

type KioskContextValue = {
  session: KioskSession
  branding: KioskBranding
  setBranding: (b: KioskBranding) => void
  setPlate: (plate: string) => void
  setLookupResult: (result: { found: boolean; customer?: KioskCustomer; vehicle?: KioskVehicle }) => void
  setRegistered: (customerId: number, vehicleId: number, customer?: Pick<KioskCustomer, 'firstName' | 'lastName' | 'mobileNumber'> | null) => void
  toggleService: (service: KioskService) => void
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
}

const defaultBranding: KioskBranding = {
  companyName: 'NextGen AutoHub',
  companyTag: 'Self-Service Kiosk',
  companyLogo: '',
  backgroundImage: '/login-bg.jpg',
}

const KioskContext = createContext<KioskContextValue | null>(null)

export function KioskProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<KioskSession>(defaultSession)
  const [branding, setBranding] = useState<KioskBranding>(defaultBranding)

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
      customer: customer ? { ...s.customer, id: customerId, email: null, ...customer } : s.customer,
    }))
  }, [])

  const toggleService = useCallback((service: KioskService) => {
    setSession(s => {
      const exists = s.selectedServices.some(sv => sv.id === service.id)
      if (exists) {
        return { ...s, selectedServices: s.selectedServices.filter(sv => sv.id !== service.id) }
      }
      // Replace any other selection in the same group, then add this one
      const groupId = service.serviceGroup?.id ?? null
      const withoutSameGroup = s.selectedServices.filter(sv => (sv.serviceGroup?.id ?? null) !== groupId)
      return { ...s, selectedServices: [...withoutSameGroup, service] }
    })
  }, [])

  const reset = useCallback(() => setSession(defaultSession), [])

  return (
    <KioskContext.Provider value={{ session, branding, setBranding, setPlate, setLookupResult, setRegistered, toggleService, reset }}>
      {children}
    </KioskContext.Provider>
  )
}

export function useKiosk() {
  const ctx = useContext(KioskContext)
  if (!ctx) throw new Error('useKiosk must be used inside KioskProvider')
  return ctx
}
