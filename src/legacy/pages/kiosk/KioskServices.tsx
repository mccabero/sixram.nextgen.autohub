import React, { useState, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { useKiosk } from '../../contexts/KioskContext'
import { KioskHeader, KioskStepBar, KioskFooter, KioskBtn } from '../../components/layout/KioskLayout'

type Service = {
  id: number; name: string; code: string; description: string | null
  standardRate: number; standardHours: number
  serviceGroup: { id: number; name: string } | null
}

type Package = {
  id: number; name: string; code: string
  summary: string | null; totalAmount: number
}

const PAGE_SIZE = 8

const SERVICE_ICONS: Record<string, string> = {
  'oil': '🛢️', 'lube': '🛢️', 'wash': '🚿', 'clean': '🚿',
  'detail': '✨', 'tire': '🛞', 'tyre': '🛞', 'wheel': '🛞',
  'battery': '🔋', 'ac': '🌬️', 'air': '🌬️', 'inspect': '🔍',
  'diagnos': '🩺', 'pms': '🔧', 'check': '🔧', 'maint': '🔧',
  'brake': '🛑', 'engine': '⚙️',
}
const GROUP_ICONS: Record<string, string> = {
  'all': '🗂️', 'wash': '🚿', 'detail': '✨', 'protect': '🛡️',
  'tire': '🛞', 'tyre': '🛞', 'engine': '⚙️', 'lube': '🛢️',
  'oil': '🛢️', 'battery': '🔋', 'ac': '🌬️', 'brake': '🛑',
  'inspect': '🔍', 'other': '🔧',
}
function iconFor(name: string) {
  const lower = name.toLowerCase()
  for (const [k, v] of Object.entries(SERVICE_ICONS)) if (lower.includes(k)) return v
  return '🔧'
}
function groupIconFor(group: string) {
  const lower = group.toLowerCase()
  if (lower === 'all') return '🗂️'
  for (const [k, v] of Object.entries(GROUP_ICONS)) if (lower.includes(k)) return v
  return '📋'
}
function formatRate(r: unknown) {
  const n = Number(r)
  if (!n) return 'Free'
  return `₱${n.toLocaleString('en-PH', { maximumFractionDigits: 0 })}`
}

export default function KioskServices() {
  const { session, toggleService, togglePackage } = useKiosk()
  const navigate = useNavigate()

  // Services state
  const [services, setServices] = useState<Service[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [activeGroup, setActiveGroup] = useState('All')
  const [search, setSearch] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)
  const [page, setPage] = useState(0)

  // Packages state
  const [viewMode, setViewMode] = useState<'services' | 'packages'>('services')
  const [packages, setPackages] = useState<Package[]>([])
  const [pkgLoading, setPkgLoading] = useState(false)
  const [pkgError, setPkgError] = useState<string | null>(null)
  const [pkgPage, setPkgPage] = useState(0)

  const loadServices = useCallback(() => {
    setLoading(true)
    setError(null)
    const qs = session.vehicleId != null ? `?vehicleId=${session.vehicleId}` : ''
    fetch(`/api/kiosk/services${qs}`)
      .then(r => { if (!r.ok) throw new Error(); return r.json() })
      .then((d: Service[]) => { setServices(d); setLoading(false) })
      .catch(() => { setError('Could not load services. Please ask staff for assistance.'); setLoading(false) })
  }, [session.vehicleId])

  const loadPackages = useCallback(() => {
    setPkgLoading(true)
    setPkgError(null)
    const qs = session.vehicleId != null ? `?vehicleId=${session.vehicleId}` : ''
    fetch(`/api/kiosk/packages${qs}`)
      .then(r => { if (!r.ok) throw new Error(); return r.json() })
      .then((d: Package[]) => { setPackages(d); setPkgLoading(false) })
      .catch(() => { setPkgError('Could not load packages. Please ask staff for assistance.'); setPkgLoading(false) })
  }, [session.vehicleId])

  useEffect(() => {
    if (!session.customerId || !session.vehicleId) { navigate('/kiosk', { replace: true }); return }
    loadServices()
  }, [session.customerId, session.vehicleId, navigate, loadServices])

  function switchToPackages() {
    setViewMode('packages')
    setSearchOpen(false)
    setSearch('')
    if (packages.length === 0 && !pkgLoading && !pkgError) {
      loadPackages()
    }
  }

  function switchToServices() {
    setViewMode('services')
    setPkgPage(0)
  }

  const groups = ['All', ...Array.from(new Set(services.map(s => s.serviceGroup?.name ?? 'Other')))]

  const filtered = services.filter(s => {
    const inGroup = activeGroup === 'All' || (s.serviceGroup?.name ?? 'Other') === activeGroup
    const q = search.trim().toLowerCase()
    const matchesSearch = !q || s.name.toLowerCase().includes(q) || s.code.toLowerCase().includes(q)
    return inGroup && matchesSearch
  })

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const safePage = Math.min(page, pageCount - 1)
  const paged = filtered.slice(safePage * PAGE_SIZE, safePage * PAGE_SIZE + PAGE_SIZE)

  const pkgPageCount = Math.max(1, Math.ceil(packages.length / PAGE_SIZE))
  const safePkgPage = Math.min(pkgPage, pkgPageCount - 1)
  const pagedPkgs = packages.slice(safePkgPage * PAGE_SIZE, safePkgPage * PAGE_SIZE + PAGE_SIZE)

  const selected = session.selectedServices
  const selectedPkgs = session.selectedPackages
  const isSelected = (id: number) => selected.some(s => s.id === id)
  const isPkgSelected = (id: number) => selectedPkgs.some(p => p.id === id)

  const totalSelected = selected.length + selectedPkgs.length

  function changeGroup(g: string) {
    setActiveGroup(g)
    setPage(0)
    setViewMode('services')
  }

  function changeSearch(v: string) {
    setSearch(v)
    setPage(0)
  }

  return (
    <div className="flex flex-col h-screen overflow-hidden">
      <KioskHeader />
      <KioskStepBar step={3} />

      <div className="flex flex-col flex-1 min-h-0">
        {/* Title */}
        <div className="px-5 pt-4 pb-3 flex-shrink-0 text-center">
          <div className="text-xl font-bold text-white">What do you need today?</div>
          <div className="text-slate-500 text-xs mt-1">Tap to select — you can choose multiple services or packages</div>
        </div>

        {/* Body: sidebar + content */}
        <div className="flex flex-1 min-h-0">

          {/* Left sidebar — category nav */}
          <div className="w-[88px] flex-shrink-0 bg-[#080e18] border-r border-slate-800/70 flex flex-col overflow-y-auto" style={{ scrollbarWidth: 'none' }}>

            {/* Search toggle button */}
            <button
              onPointerDown={() => {
                const next = !searchOpen
                setSearchOpen(next)
                if (!next) changeSearch('')
                if (next) setViewMode('services')
              }}
              className={`flex flex-col items-center gap-1.5 py-4 px-2 w-full border-b transition-all active:opacity-60
                ${searchOpen
                  ? 'border-bosch-blue/40 text-bosch-blue bg-bosch-blue/10'
                  : 'border-slate-800/70 text-slate-600 hover:text-slate-400'}`}>
              <span className="text-2xl leading-none">🔍</span>
              <span className="text-[10px] font-bold">Search</span>
            </button>

            {/* Packages button */}
            <button
              onPointerDown={() => viewMode === 'packages' ? switchToServices() : switchToPackages()}
              className="relative flex flex-col items-center gap-1.5 py-4 px-2 w-full border-b border-slate-800/70 transition-all active:opacity-60">
              {viewMode === 'packages' && (
                <div className="absolute left-0 top-4 bottom-4 w-[3px] rounded-r-full bg-bosch-yellow shadow-[0_0_6px_rgba(234,179,8,0.9)]" />
              )}
              {selectedPkgs.length > 0 && viewMode !== 'packages' && (
                <div className="absolute top-2.5 right-2 w-4 h-4 rounded-full bg-bosch-yellow flex items-center justify-center">
                  <span className="text-[8px] font-black text-black leading-none">{selectedPkgs.length}</span>
                </div>
              )}
              <span className={`text-2xl leading-none transition-opacity ${viewMode === 'packages' ? 'opacity-100' : 'opacity-35'}`}>📦</span>
              <span className={`text-[10px] font-bold text-center leading-tight w-full px-1 truncate transition-colors ${viewMode === 'packages' ? 'text-white' : 'text-slate-600'}`}>
                Packages
              </span>
              <span className={`text-[9px] font-semibold tabular-nums transition-colors ${viewMode === 'packages' ? 'text-bosch-yellow' : 'text-slate-700'}`}>
                {packages.length > 0 ? packages.length : '—'}
              </span>
            </button>

            {/* Service group buttons */}
            {groups.map(g => {
              const count = g === 'All'
                ? services.length
                : services.filter(s => (s.serviceGroup?.name ?? 'Other') === g).length
              const selCount = g === 'All'
                ? selected.length
                : selected.filter(s => (s.serviceGroup?.name ?? 'Other') === g).length
              const isActive = viewMode === 'services' && activeGroup === g
              return (
                <button key={g} onPointerDown={() => changeGroup(g)}
                  className="relative flex flex-col items-center gap-1.5 py-4 px-2 w-full transition-all active:opacity-60">
                  {isActive && (
                    <div className="absolute left-0 top-4 bottom-4 w-[3px] rounded-r-full bg-bosch-blue shadow-[0_0_6px_rgba(14,165,233,0.9)]" />
                  )}
                  {selCount > 0 && !isActive && (
                    <div className="absolute top-2.5 right-2 w-4 h-4 rounded-full bg-bosch-yellow flex items-center justify-center">
                      <span className="text-[8px] font-black text-black leading-none">{selCount}</span>
                    </div>
                  )}
                  <span className={`text-2xl leading-none transition-opacity ${isActive ? 'opacity-100' : 'opacity-35'}`}>
                    {groupIconFor(g)}
                  </span>
                  <span className={`text-[10px] font-bold text-center leading-tight w-full px-1 truncate transition-colors ${isActive ? 'text-white' : 'text-slate-600'}`}>
                    {g}
                  </span>
                  <span className={`text-[9px] font-semibold tabular-nums transition-colors ${isActive ? 'text-bosch-blue' : 'text-slate-700'}`}>
                    {count}
                  </span>
                </button>
              )
            })}
          </div>

          {/* Right: content area */}
          <div className="flex flex-col flex-1 min-h-0 min-w-0">

            {/* Search bar (services only) */}
            {searchOpen && viewMode === 'services' && (
              <div className="px-4 pt-3 pb-2 flex-shrink-0 border-b border-slate-800/50">
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 text-sm pointer-events-none">🔍</span>
                  <input
                    autoFocus
                    type="text"
                    value={search}
                    onChange={e => changeSearch(e.target.value)}
                    placeholder="Type service name or code…"
                    className="w-full bg-[#0d1521] border border-bosch-blue/50 rounded-xl pl-9 pr-10 py-2.5 text-sm text-white placeholder-slate-600 outline-none focus:border-bosch-blue transition-colors"
                  />
                  {search ? (
                    <button onPointerDown={() => changeSearch('')}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white text-xl leading-none">
                      ×
                    </button>
                  ) : (
                    <button onPointerDown={() => { setSearchOpen(false); changeSearch('') }}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-600 hover:text-slate-400 text-xs font-bold">
                      ESC
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Services grid */}
            {viewMode === 'services' && (
              <>
                <div className="flex-1 min-h-0 px-4 pt-3 pb-2 overflow-hidden">
                  {loading ? (
                    <div className="text-slate-500 text-sm text-center py-12">Loading services…</div>
                  ) : error ? (
                    <div className="flex flex-col items-center gap-3 py-12">
                      <div className="text-red-400 text-sm text-center">{error}</div>
                      <button onPointerDown={loadServices}
                        className="px-4 py-2 rounded-lg border border-bosch-blue text-bosch-blue text-sm font-semibold active:scale-95 transition-all">
                        ↺ Try Again
                      </button>
                    </div>
                  ) : paged.length === 0 ? (
                    <div className="text-slate-500 text-sm text-center py-12">
                      {search ? `No results for "${search}"` : 'No services available'}
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-3">
                      {paged.map(svc => {
                        const sel = isSelected(svc.id)
                        return (
                          <button key={svc.id} onPointerDown={() => toggleService(svc)}
                            className={`flex items-center gap-4 px-5 py-5 rounded-xl border-2 text-left transition-all active:scale-[0.98]
                              ${sel
                                ? 'border-bosch-blue bg-[#0b2540] shadow-lg shadow-bosch-blue/30'
                                : 'border-slate-800 bg-[#0d1521] hover:border-slate-700 hover:bg-[#111827]'}`}>
                            <span className="text-3xl flex-shrink-0">{iconFor(svc.name)}</span>
                            <div className="flex-1 min-w-0">
                              <div className={`font-semibold text-sm leading-tight ${sel ? 'text-white' : 'text-slate-300'}`}>{svc.name}</div>
                              {(svc.description || svc.code) && (
                                <div className={`text-[10px] mt-0.5 leading-tight line-clamp-2 ${sel ? 'text-sky-400/70' : 'text-slate-600'}`}>
                                  {svc.description || svc.code}
                                </div>
                              )}
                              <div className={`font-bold text-base mt-1.5 ${sel ? 'text-sky-300' : 'text-bosch-yellow'}`}>{formatRate(svc.standardRate)}</div>
                            </div>
                            <div className={`w-7 h-7 rounded-full flex-shrink-0 flex items-center justify-center transition-all
                              ${sel ? 'bg-bosch-blue text-white shadow-md shadow-bosch-blue/50' : 'bg-slate-800 border border-slate-700 text-slate-600'}`}>
                              <span className="text-xs font-bold">✓</span>
                            </div>
                          </button>
                        )
                      })}
                    </div>
                  )}
                </div>

                {!loading && !error && pageCount > 1 && (
                  <div className="px-4 py-3 flex items-center justify-between flex-shrink-0 border-t border-slate-800/50">
                    <button onPointerDown={() => setPage(p => Math.max(0, p - 1))} disabled={safePage === 0}
                      className="px-4 py-2 rounded-lg bg-[#0d1521] border border-slate-800 text-slate-400 text-sm font-semibold disabled:opacity-30 active:scale-95 transition-all">
                      ← Prev
                    </button>
                    <div className="flex items-center gap-1.5">
                      {Array.from({ length: pageCount }, (_, i) => (
                        <button key={i} onPointerDown={() => setPage(i)}
                          className={`w-7 h-7 rounded-full text-xs font-bold transition-all active:scale-95
                            ${i === safePage ? 'bg-bosch-blue text-white' : 'bg-[#0d1521] text-slate-500 border border-slate-800'}`}>
                          {i + 1}
                        </button>
                      ))}
                    </div>
                    <button onPointerDown={() => setPage(p => Math.min(pageCount - 1, p + 1))} disabled={safePage === pageCount - 1}
                      className="px-4 py-2 rounded-lg bg-[#0d1521] border border-slate-800 text-slate-400 text-sm font-semibold disabled:opacity-30 active:scale-95 transition-all">
                      Next →
                    </button>
                  </div>
                )}

                {!loading && !error && (
                  <div className="px-4 pb-2 flex-shrink-0 text-center">
                    <span className="text-slate-700 text-[10px]">
                      {filtered.length === 0 ? 'No services' : `${filtered.length} service${filtered.length !== 1 ? 's' : ''} · page ${safePage + 1} of ${pageCount}`}
                    </span>
                  </div>
                )}
              </>
            )}

            {/* Packages grid */}
            {viewMode === 'packages' && (
              <>
                <div className="flex-1 min-h-0 px-4 pt-3 pb-2 overflow-hidden">
                  {pkgLoading ? (
                    <div className="text-slate-500 text-sm text-center py-12">Loading packages…</div>
                  ) : pkgError ? (
                    <div className="flex flex-col items-center gap-3 py-12">
                      <div className="text-red-400 text-sm text-center">{pkgError}</div>
                      <button onPointerDown={loadPackages}
                        className="px-4 py-2 rounded-lg border border-bosch-blue text-bosch-blue text-sm font-semibold active:scale-95 transition-all">
                        ↺ Try Again
                      </button>
                    </div>
                  ) : pagedPkgs.length === 0 ? (
                    <div className="text-slate-500 text-sm text-center py-12">No packages available</div>
                  ) : (
                    <div className="grid grid-cols-2 gap-3">
                      {pagedPkgs.map(pkg => {
                        const sel = isPkgSelected(pkg.id)
                        return (
                          <button key={pkg.id} onPointerDown={() => togglePackage(pkg)}
                            className={`flex items-center gap-4 px-5 py-5 rounded-xl border-2 text-left transition-all active:scale-[0.98]
                              ${sel
                                ? 'border-bosch-yellow bg-[#1a1500] shadow-lg shadow-bosch-yellow/20'
                                : 'border-slate-800 bg-[#0d1521] hover:border-slate-700 hover:bg-[#111827]'}`}>
                            <span className="text-3xl flex-shrink-0">📦</span>
                            <div className="flex-1 min-w-0">
                              <div className={`font-semibold text-sm leading-tight ${sel ? 'text-white' : 'text-slate-300'}`}>{pkg.name}</div>
                              {pkg.summary && <div className={`text-[10px] mt-0.5 leading-tight truncate ${sel ? 'text-yellow-200/50' : 'text-slate-700'}`}>{pkg.summary}</div>}
                              <div className={`font-bold text-base mt-1.5 ${sel ? 'text-bosch-yellow' : 'text-bosch-yellow'}`}>{formatRate(pkg.totalAmount)}</div>
                            </div>
                            <div className={`w-7 h-7 rounded-full flex-shrink-0 flex items-center justify-center transition-all
                              ${sel ? 'bg-bosch-yellow text-black shadow-md shadow-bosch-yellow/40' : 'bg-slate-800 border border-slate-700 text-slate-600'}`}>
                              <span className="text-xs font-bold">✓</span>
                            </div>
                          </button>
                        )
                      })}
                    </div>
                  )}
                </div>

                {!pkgLoading && !pkgError && pkgPageCount > 1 && (
                  <div className="px-4 py-3 flex items-center justify-between flex-shrink-0 border-t border-slate-800/50">
                    <button onPointerDown={() => setPkgPage(p => Math.max(0, p - 1))} disabled={safePkgPage === 0}
                      className="px-4 py-2 rounded-lg bg-[#0d1521] border border-slate-800 text-slate-400 text-sm font-semibold disabled:opacity-30 active:scale-95 transition-all">
                      ← Prev
                    </button>
                    <div className="flex items-center gap-1.5">
                      {Array.from({ length: pkgPageCount }, (_, i) => (
                        <button key={i} onPointerDown={() => setPkgPage(i)}
                          className={`w-7 h-7 rounded-full text-xs font-bold transition-all active:scale-95
                            ${i === safePkgPage ? 'bg-bosch-yellow text-black' : 'bg-[#0d1521] text-slate-500 border border-slate-800'}`}>
                          {i + 1}
                        </button>
                      ))}
                    </div>
                    <button onPointerDown={() => setPkgPage(p => Math.min(pkgPageCount - 1, p + 1))} disabled={safePkgPage === pkgPageCount - 1}
                      className="px-4 py-2 rounded-lg bg-[#0d1521] border border-slate-800 text-slate-400 text-sm font-semibold disabled:opacity-30 active:scale-95 transition-all">
                      Next →
                    </button>
                  </div>
                )}

                {!pkgLoading && !pkgError && (
                  <div className="px-4 pb-2 flex-shrink-0 text-center">
                    <span className="text-slate-700 text-[10px]">
                      {packages.length === 0 ? 'No packages' : `${packages.length} package${packages.length !== 1 ? 's' : ''} · page ${safePkgPage + 1} of ${pkgPageCount}`}
                    </span>
                  </div>
                )}
              </>
            )}
          </div>

        </div>
      </div>

      {/* Bottom action bar */}
      <div className="bg-[#1c2530]/95 backdrop-blur-sm border-t border-white/10 px-5 py-4 flex flex-col gap-3 flex-shrink-0">
        {totalSelected > 0 && (
          <div className="flex gap-2">
            {selected.length > 0 && (
              <div className="flex-1 bg-bosch-blue/10 border border-bosch-blue/30 rounded-lg px-4 py-2 text-bosch-blue text-sm font-semibold text-center">
                {selected.length} service{selected.length > 1 ? 's' : ''}
              </div>
            )}
            {selectedPkgs.length > 0 && (
              <div className="flex-1 bg-bosch-yellow/10 border border-bosch-yellow/30 rounded-lg px-4 py-2 text-bosch-yellow text-sm font-semibold text-center">
                {selectedPkgs.length} package{selectedPkgs.length > 1 ? 's' : ''}
              </div>
            )}
          </div>
        )}
        <div className="flex gap-3">
          <KioskBtn variant="secondary" onPointerDown={() => navigate('/kiosk/verify')} className="flex-1">
            ← Back
          </KioskBtn>
          <KioskBtn variant="primary" onPointerDown={() => navigate('/kiosk/confirm')} disabled={totalSelected === 0} className="flex-1">
            Review →
          </KioskBtn>
        </div>
      </div>
    </div>
  )
}
