// @ts-nocheck
import React, { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useKiosk } from '../../contexts/KioskContext'
import { KioskHeader, KioskStepBar, KioskFooter, KioskBtn } from '../../components/layout/KioskLayout'

function formatRate(r: unknown) {
  const n = Number(r)
  if (!n) return 'Free'
  return `₱${n.toLocaleString('en-PH', { maximumFractionDigits: 0 })}`
}

export default function KioskConfirm() {
  const { session } = useKiosk()
  const navigate = useNavigate()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const { customer, vehicle, selectedServices, customerId, vehicleId, plate } = session

  useEffect(() => {
    if (!customerId || !vehicleId || selectedServices.length === 0) {
      navigate('/kiosk', { replace: true })
    }
  }, [customerId, vehicleId, selectedServices.length, navigate])

  if (!customerId || !vehicleId || selectedServices.length === 0) return null

  const total = selectedServices.reduce((sum, s) => sum + Number(s.standardRate ?? 0), 0)

  async function handleConfirm() {
    setLoading(true); setError('')
    try {
      const res = await fetch('/api/kiosk/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerId,
          vehicleId,
          services: selectedServices.map(s => ({ serviceId: s.id, name: s.name, rate: Number(s.standardRate ?? 0) })),
        }),
      })
      const data = await res.json()
      if (!res.ok) { setError(`Submission failed: ${data?.error ?? res.status}`); return }
      navigate('/kiosk/done', { state: { referenceNo: data.referenceNo, services: selectedServices } })
    } catch {
      setError('Could not connect. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex flex-col min-h-screen">
      <KioskHeader />
      <KioskStepBar step={4} />

      <div className="flex-1 overflow-y-auto px-5 py-5">
        <div className="max-w-sm mx-auto space-y-4">
          <div className="text-center">
            <div className="text-xl font-bold text-white mb-1">Review Your Request</div>
            <div className="text-slate-500 text-sm">Please check the details before submitting</div>
          </div>

          {/* Customer & Vehicle */}
          <div className="bg-[#1a2028]/95 backdrop-blur-sm border border-slate-700 rounded-xl overflow-hidden">
            <div className="px-5 pt-4 pb-2">
              <PanelTitle>Customer & Vehicle</PanelTitle>
            </div>
            <div className="px-5 pb-4 space-y-0">
              <Row label="Name" value={`${customer?.firstName ?? ''} ${customer?.lastName ?? ''}`.trim()} />
              <Row label="Mobile" value={customer?.mobileNumber ?? '—'} />
              {vehicle && <Row label="Vehicle" value={vehicle.vehicle} />}
              <Row label="Plate" value={
                <span className="text-bosch-yellow font-black tracking-widest text-sm">{plate.trim().toUpperCase()}</span>
              } />
            </div>
          </div>

          {/* Services */}
          <div className="bg-[#1a2028]/95 backdrop-blur-sm border border-slate-700 rounded-xl overflow-hidden">
            <div className="px-5 pt-4 pb-2">
              <PanelTitle>Selected Services</PanelTitle>
            </div>
            <div className="px-5 pb-4">
              {selectedServices.map(svc => (
                <div key={svc.id} className="flex justify-between items-center py-2 border-b border-slate-800 last:border-0 text-sm">
                  <span className="text-slate-300">{svc.name}</span>
                  <span className="text-bosch-yellow font-semibold">{formatRate(svc.standardRate)}</span>
                </div>
              ))}
              {total > 0 && (
                <div className="flex justify-between items-center pt-3 mt-1 border-t border-slate-700">
                  <span className="text-slate-500 text-xs uppercase tracking-widest">Est. Total</span>
                  <span className="text-bosch-yellow font-black text-xl">
                    ₱{total.toLocaleString('en-PH', { maximumFractionDigits: 0 })}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Walk-in info */}
          <div className="bg-[#1a2028]/95 backdrop-blur-sm border border-bosch-blue/30 rounded-xl overflow-hidden">
            <div className="px-5 pt-4 pb-2">
              <PanelTitle>Walk-In Info</PanelTitle>
            </div>
            <div className="px-5 pb-4">
              <Row label="Date" value={new Date().toLocaleDateString('en-PH', { year: 'numeric', month: 'short', day: 'numeric' })} />
              <Row label="Type" value={<span className="text-bosch-green text-sm font-semibold">Walk-in</span>} />
            </div>
          </div>

          {error && (
            <div className="bg-red-900/30 border border-red-800 rounded-xl px-4 py-3 text-red-400 text-sm text-center">
              {error}
            </div>
          )}

          {/* Submit */}
          <button onPointerDown={handleConfirm} disabled={loading}
            className="w-full py-4 rounded-xl bg-bosch-blue hover:bg-sky-500 text-white font-bold text-base shadow-lg shadow-bosch-blue/30 disabled:opacity-50 active:scale-95 transition-all">
            {loading ? 'Submitting…' : '✅  Confirm & Submit Request'}
          </button>

          <KioskBtn variant="secondary" onPointerDown={() => navigate('/kiosk/services')} className="w-full">
            ← Change Services
          </KioskBtn>
        </div>
      </div>

      <KioskFooter />
    </div>
  )
}

function PanelTitle({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2 text-slate-500 text-[10px] tracking-widest uppercase mb-0">
      {children}<div className="flex-1 h-px bg-slate-700" />
    </div>
  )
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex justify-between items-center py-2 border-b border-slate-800 last:border-0 text-sm">
      <span className="text-slate-500">{label}</span>
      <span className="text-slate-200 font-medium">{value}</span>
    </div>
  )
}
