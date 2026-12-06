import React, { useState, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { Search } from 'lucide-react'
import { useKiosk } from '../../contexts/KioskContext'
import { KioskHeader, KioskStepBar, KioskFooter, KioskBtn } from '../../components/layout/KioskLayout'

type FoundCustomer = {
  id: number
  firstName: string
  lastName: string
  mobileNumber: string
  vehicles: { id: number; plateNo: string; year: number }[]
}

type VehicleMake = { id: number; name: string; models: { id: number; name: string }[] }
type FormState = { firstName: string; lastName: string; mobileNumber: string; email: string; address: string }

function inputCls(error?: string) {
  return `w-full px-3.5 py-2.5 rounded-lg text-sm bg-[#0f1623] border ${error ? 'border-red-600' : 'border-slate-700'} text-white placeholder-slate-600 focus:outline-none focus:border-bosch-blue focus:ring-2 focus:ring-bosch-blue/15 transition-all`
}

function Initials({ name }: { name: string }) {
  const [a, b] = name.trim().split(' ')
  return <>{(a?.[0] ?? '').toUpperCase()}{(b?.[0] ?? '').toUpperCase()}</>
}

export default function KioskRegister() {
  const { session, setRegistered } = useKiosk()
  const navigate = useNavigate()

  // 'search' → customer search, 'found' → existing customer confirm, 'new' → new customer form
  const [view, setView] = useState<'search' | 'found' | 'new'>('search')

  /* ── Search state ── */
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<FoundCustomer[]>([])
  const [searching, setSearching] = useState(false)
  const [searched, setSearched] = useState(false)
  const [selected, setSelected] = useState<FoundCustomer | null>(null)
  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null)

  /* ── Shared vehicle fields ── */
  const [makes, setMakes] = useState<VehicleMake[]>([])
  const [makeId, setMakeId] = useState('')
  const [modelId, setModelId] = useState('')

  /* ── New customer form ── */
  const [form, setForm] = useState<FormState>({ firstName: '', lastName: '', mobileNumber: '', email: '', address: '' })
  const [errors, setErrors] = useState<Record<string, string>>({})

  const [loading, setLoading] = useState(false)
  const [apiError, setApiError] = useState('')

  useEffect(() => {
    fetch('/api/kiosk/vehicle-models').then(r => r.json()).then(setMakes).catch(() => {})
  }, [])

  const models = makes.find(m => String(m.id) === makeId)?.models ?? []

  /* Debounced search */
  useEffect(() => {
    if (debounce.current) clearTimeout(debounce.current)
    if (query.trim().length < 2) { setResults([]); setSearched(false); return }
    debounce.current = setTimeout(async () => {
      setSearching(true)
      try {
        const res = await fetch(`/api/kiosk/customer-search?q=${encodeURIComponent(query.trim())}`)
        if (res.ok) setResults(await res.json())
        else setResults([])
      } catch { setResults([]) }
      setSearching(false)
      setSearched(true)
    }, 400)
  }, [query])

  function resetVehicle() { setMakeId(''); setModelId('') }

  function handleSelect(c: FoundCustomer) {
    setSelected(c)
    resetVehicle()
    setApiError('')
    setView('found')
  }

  function setField(k: keyof FormState, v: string) {
    setForm(f => ({ ...f, [k]: v } as FormState))
    setErrors(e => ({ ...e, [k]: '' }))
  }

  async function handleContinueFound() {
    if (!selected) return
    if (makeId && !modelId) { setErrors({ model: 'Please select a model' }); return }
    setLoading(true); setApiError('')
    try {
      const res = await fetch('/api/kiosk/add-vehicle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerId: selected.id,
          plateNo: session.plate.trim(),
          vehicleModelId: modelId ? Number(modelId) : 0,
        }),
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        setApiError(err?.message ?? 'Failed to add vehicle. Please ask staff for assistance.')
        return
      }
      const data = await res.json()
      setRegistered(selected.id, data.vehicleId, { firstName: selected.firstName, lastName: selected.lastName, mobileNumber: selected.mobileNumber })
      navigate('/kiosk/services')
    } catch { setApiError('Could not connect. Please try again.') }
    finally { setLoading(false) }
  }

  async function handleSubmitNew() {
    const e: Record<string, string> = {}
    if (!form.firstName.trim()) e.firstName = 'Required'
    if (!form.lastName.trim())  e.lastName  = 'Required'
    if (!form.mobileNumber.trim()) e.mobileNumber = 'Required'
    if (makeId && !modelId) e.model = 'Please select a model'
    if (Object.keys(e).length) { setErrors(e); return }

    setLoading(true); setApiError('')
    try {
      const res = await fetch('/api/kiosk/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          firstName: form.firstName.trim(),
          lastName:  form.lastName.trim(),
          mobileNumber: form.mobileNumber.trim(),
          email: form.email.trim() || undefined,
          address: form.address.trim() || undefined,
          plateNo: session.plate.trim(),
          vehicleModelId: modelId ? Number(modelId) : 0,
        }),
      })
      if (!res.ok) { setApiError('Registration failed. Please ask staff for assistance.'); return }
      const data = await res.json()
      setRegistered(data.customerId, data.vehicleId, { firstName: form.firstName.trim(), lastName: form.lastName.trim(), mobileNumber: form.mobileNumber.trim() })
      navigate('/kiosk/services')
    } catch { setApiError('Could not connect. Please try again.') }
    finally { setLoading(false) }
  }

  return (
    <div className="flex flex-col min-h-screen">
      <KioskHeader />
      <KioskStepBar step={2} />

      <div className="flex-1 overflow-y-auto px-5 py-5">
        <div className="max-w-sm mx-auto space-y-4">

          {/* Plate badge */}
          <div className="flex justify-center">
            <div className="inline-flex items-center gap-2 bg-bosch-yellow/10 border border-bosch-yellow/30 rounded-lg px-4 py-1.5">
              <span className="text-slate-500 text-[10px] uppercase tracking-widest">Plate:</span>
              <span className="text-bosch-yellow font-black text-sm tracking-widest">{session.plate.trim().toUpperCase()}</span>
            </div>
          </div>

          {/* ── SEARCH VIEW ── */}
          {view === 'search' && (
            <>
              <div className="text-center">
                <div className="text-white font-bold text-base">Do you have an existing account?</div>
                <div className="text-slate-500 text-xs mt-0.5">Search by name or mobile number</div>
              </div>

              {/* Search input */}
              <div className="relative">
                <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none" />
                <input
                  value={query}
                  onChange={e => setQuery(e.target.value)}
                  placeholder="e.g. Juan or 09171234567"
                  className="w-full pl-9 pr-4 py-2.5 rounded-lg text-sm bg-[#0f1623] border border-slate-700 text-white placeholder-slate-600 focus:outline-none focus:border-bosch-blue focus:ring-2 focus:ring-bosch-blue/15 transition-all"
                />
              </div>

              {/* Search feedback */}
              {searching && (
                <div className="text-slate-500 text-sm text-center py-2">Searching…</div>
              )}
              {!searching && searched && results.length === 0 && (
                <div className="bg-[#1a2028]/95 border border-slate-700 rounded-xl px-4 py-5 text-center">
                  <div className="text-slate-400 text-sm">No matching accounts found.</div>
                  <div className="text-slate-600 text-xs mt-1">Try a different name or number, or register below.</div>
                </div>
              )}

              {/* Results */}
              {results.length > 0 && (
                <div className="space-y-2">
                  {results.map(c => (
                    <div key={c.id} className="bg-[#1a2028]/95 backdrop-blur-sm border border-slate-700 rounded-xl p-4 flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-bosch-blue flex items-center justify-center text-white font-bold text-sm flex-shrink-0 shadow-lg shadow-bosch-blue/30">
                        <Initials name={`${c.firstName} ${c.lastName}`} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-white font-semibold text-sm truncate">{c.firstName} {c.lastName}</div>
                        <div className="text-slate-400 text-xs mt-0.5">📱 {c.mobileNumber}</div>
                        {c.vehicles.length > 0 && (
                          <div className="text-slate-500 text-[10px] mt-0.5 truncate">
                            🚗 {c.vehicles.map(v => v.plateNo).join(' · ')}
                          </div>
                        )}
                      </div>
                      <KioskBtn variant="primary" onPointerDown={() => handleSelect(c)} className="text-xs py-2 px-3 flex-shrink-0">
                        That's Me
                      </KioskBtn>
                    </div>
                  ))}
                </div>
              )}

              {/* Divider */}
              <div className="flex items-center gap-3">
                <div className="flex-1 h-px bg-slate-800" />
                <span className="text-slate-600 text-[10px] tracking-widest uppercase">Not in the list?</span>
                <div className="flex-1 h-px bg-slate-800" />
              </div>

              <KioskBtn variant="secondary" onPointerDown={() => { setView('new'); resetVehicle(); setApiError('') }} className="w-full">
                + Register as New Customer
              </KioskBtn>

              <KioskBtn variant="secondary" onPointerDown={() => navigate('/kiosk/verify')} className="w-full">
                ← Back
              </KioskBtn>
            </>
          )}

          {/* ── FOUND VIEW — existing customer selected ── */}
          {view === 'found' && selected && (
            <>
              {/* Customer card */}
              <div className="bg-[#1a2028]/95 backdrop-blur-sm border border-bosch-green/40 rounded-xl p-5 relative">
                <div className="absolute top-3 right-3 bg-bosch-green/15 text-bosch-green border border-bosch-green text-[9px] font-bold px-2 py-0.5 rounded-full tracking-widest uppercase">
                  Account Found
                </div>
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-full bg-bosch-blue flex items-center justify-center text-white font-black text-lg flex-shrink-0 shadow-lg shadow-bosch-blue/30">
                    <Initials name={`${selected.firstName} ${selected.lastName}`} />
                  </div>
                  <div>
                    <div className="text-white font-bold text-base">{selected.firstName} {selected.lastName}</div>
                    <div className="text-slate-400 text-xs mt-0.5">📱 {selected.mobileNumber}</div>
                    {selected.vehicles.length > 0 && (
                      <div className="text-slate-500 text-xs mt-0.5">
                        🚗 {selected.vehicles.map(v => v.plateNo).join(' · ')}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Vehicle info (optional) */}
              <div className="bg-[#111827] rounded-xl px-5 py-4 space-y-3">
                <SectionLabel>Vehicle Details <span className="text-slate-600 font-normal normal-case">(optional)</span></SectionLabel>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Make">
                    <select value={makeId} onChange={e => { setMakeId(e.target.value); setModelId(''); setErrors(prev => ({ ...prev, model: '' })) }} className={inputCls()}>
                      <option value="">Select Make…</option>
                      {makes.map(m => <option key={m.id} value={String(m.id)}>{m.name}</option>)}
                    </select>
                  </Field>
                  <Field label="Model" error={errors.model}>
                    <select value={modelId} onChange={e => { setModelId(e.target.value); if (e.target.value) setErrors(prev => ({ ...prev, model: '' })) }} className={inputCls(errors.model)} disabled={!makeId}>
                      <option value="">Select Model…</option>
                      {models.map(m => <option key={m.id} value={String(m.id)}>{m.name}</option>)}
                    </select>
                  </Field>
                </div>
              </div>

              {apiError && (
                <div className="bg-red-900/30 border border-red-800 rounded-xl px-4 py-3 text-red-400 text-sm text-center">
                  {apiError}
                </div>
              )}

              <div className="flex gap-3">
                <KioskBtn variant="secondary" onPointerDown={() => { setView('search'); setApiError('') }} className="flex-1">
                  ← Back
                </KioskBtn>
                <KioskBtn variant="primary" onPointerDown={handleContinueFound} disabled={loading} className="flex-1">
                  {loading ? 'Saving…' : 'Continue →'}
                </KioskBtn>
              </div>
            </>
          )}

          {/* ── NEW CUSTOMER FORM ── */}
          {view === 'new' && (
            <div className="rounded-2xl overflow-hidden shadow-[0_8px_32px_rgba(0,0,0,0.5)]">
              <div className="bg-[#1c2530]/95 backdrop-blur-sm px-6 pt-5 pb-4 text-center border-b border-white/10">
                <div className="text-white font-bold text-base">New Customer Registration</div>
                <div className="text-slate-500 text-xs mt-0.5">Fields marked * are required</div>
              </div>

              <div className="bg-[#111827] px-6 py-5 space-y-4">
                <SectionLabel>Personal Information</SectionLabel>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="First Name *" error={errors.firstName}>
                    <input value={form.firstName} onChange={e => setField('firstName', e.target.value)} placeholder="Juan" className={inputCls(errors.firstName)} />
                  </Field>
                  <Field label="Last Name *" error={errors.lastName}>
                    <input value={form.lastName} onChange={e => setField('lastName', e.target.value)} placeholder="Dela Cruz" className={inputCls(errors.lastName)} />
                  </Field>
                  <Field label="Mobile *" error={errors.mobileNumber}>
                    <input value={form.mobileNumber} onChange={e => setField('mobileNumber', e.target.value)} placeholder="09171234567" inputMode="tel" className={inputCls(errors.mobileNumber)} />
                  </Field>
                  <Field label="Email (optional)">
                    <input value={form.email} onChange={e => setField('email', e.target.value)} placeholder="juan@email.com" inputMode="email" className={inputCls()} />
                  </Field>
                  <div className="col-span-2">
                    <Field label="Address (optional)">
                      <input value={form.address} onChange={e => setField('address', e.target.value)} placeholder="House No., Street, Barangay, City" className={inputCls()} />
                    </Field>
                  </div>
                </div>

                <SectionLabel>Vehicle Information</SectionLabel>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Make">
                    <select value={makeId} onChange={e => { setMakeId(e.target.value); setModelId(''); setErrors(prev => ({ ...prev, model: '' })) }} className={inputCls()}>
                      <option value="">Select Make…</option>
                      {makes.map(m => <option key={m.id} value={String(m.id)}>{m.name}</option>)}
                    </select>
                  </Field>
                  <Field label="Model" error={errors.model}>
                    <select value={modelId} onChange={e => { setModelId(e.target.value); if (e.target.value) setErrors(prev => ({ ...prev, model: '' })) }} className={inputCls(errors.model)} disabled={!makeId}>
                      <option value="">Select Model…</option>
                      {models.map(m => <option key={m.id} value={String(m.id)}>{m.name}</option>)}
                    </select>
                  </Field>
                </div>

                {apiError && (
                  <div className="bg-red-900/30 border border-red-800 rounded-lg px-4 py-2.5 text-red-400 text-sm text-center">
                    {apiError}
                  </div>
                )}

                <div className="flex gap-3 pt-1">
                  <KioskBtn variant="secondary" onPointerDown={() => { setView('search'); setApiError('') }} className="flex-1">
                    ← Back
                  </KioskBtn>
                  <KioskBtn variant="primary" onPointerDown={handleSubmitNew} disabled={loading} className="flex-1">
                    {loading ? 'Saving…' : 'Continue →'}
                  </KioskBtn>
                </div>
              </div>
            </div>
          )}

        </div>
      </div>
      <KioskFooter />
    </div>
  )
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2 text-slate-600 text-[10px] tracking-widest uppercase">
      <div className="flex-1 h-px bg-slate-700" />{children}<div className="flex-1 h-px bg-slate-700" />
    </div>
  )
}

function Field({ label, error, children }: { label: string; error?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <label className="text-[10px] text-slate-500 uppercase tracking-wide font-semibold">{label}</label>
      {children}
      {error && <span className="text-red-400 text-[10px]">{error}</span>}
    </div>
  )
}
