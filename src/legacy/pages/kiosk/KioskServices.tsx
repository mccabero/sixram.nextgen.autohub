// @ts-nocheck
import React, { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useKiosk } from '../../contexts/KioskContext'
import { KioskHeader, KioskStepBar, KioskFooter, KioskBtn } from '../../components/layout/KioskLayout'

type Service = {
  id: number; name: string; code: string
  standardRate: number; standardHours: number
  serviceGroup: { id: number; name: string } | null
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
function formatHours(h: unknown) {
  const n = Number(h)
  if (!n) return null
  return `~${Math.round(n * 60)} mins`
}

export default function KioskServices() {
  const { session, toggleService } = useKiosk()
  const navigate = useNavigate()
  const [services, setServices] = useState<Service[]>([])
  const [loading, setLoading] = useState(true)
  const [activeGroup, setActiveGroup] = useState('All')
  const [search, setSearch] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)
  const [page, setPage] = useState(0)

  useEffect(() => {
    if (!session.customerId || !session.vehicleId) { navigate('/kiosk', { replace: true }); return }
    fetch('/api/kiosk/services')
      .then(r => r.json())
      .then(d => { setServices(d); setLoading(false) })
      .catch(() => setLoading(false))
  }, [])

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

  const selected = session.selectedServices
  const isSelected = (id: number) => selected.some(s => s.id === id)

  function changeGroup(g: string) {
    setActiveGroup(g)
    setPage(0)
  }

  function changeSearch(v: string) {
    setSearch(v)
    setPage(0)
  }

  return (
    <div className="flex flex-col min-h-screen">
      <KioskHeader />
      <KioskStepBar step={3} />

      <div className="flex flex-col flex-1 min-h-0">
        {/* Title */}
        <div className="px-5 pt-4 pb-3 flex-shrink-0 text-center">
          <div className="text-xl font-bold text-white">What do you need today?</div>
          <div className="text-slate-500 text-xs mt-1">Tap to select — you can choose multiple services</div>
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
              }}
              className={`flex flex-col items-center gap-1.5 py-4 px-2 w-full border-b transition-all active:opacity-60
                ${searchOpen
                  ? 'border-bosch-blue/40 text-bosch-blue bg-bosch-blue/10'
                  : 'border-slate-800/70 text-slate-600 hover:text-slate-400'}`}>
              <span className="text-2xl leading-none">🔍</span>
              <span className="text-[10px] font-bold">Search</span>
            </button>

            {groups.map(g => {
              const count = g === 'All'
                ? services.length
                : services.filter(s => (s.serviceGroup?.name ?? 'Other') === g).length
              const selCount = g === 'All'
                ? selected.length
                : selected.filter(s => (s.serviceGroup?.name ?? 'Other') === g).length
              const isActive = activeGroup === g
              return (
                <button key={g} onPointerDown={() => changeGroup(g)}
                  className="relative flex flex-col items-center gap-1.5 py-4 px-2 w-full transition-all active:opacity-60">
                  {/* Active left accent */}
                  {isActive && (
                    <div className="absolute left-0 top-4 bottom-4 w-[3px] rounded-r-full bg-bosch-blue shadow-[0_0_6px_rgba(14,165,233,0.9)]" />
                  )}
                  {/* Selection badge */}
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

          {/* Right: service grid + pagination */}
          <div className="flex flex-col flex-1 min-h-0 min-w-0">

            {/* Collapsible search bar */}
            {searchOpen && (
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

            <div className="flex-1 overflow-y-auto px-4 pt-3 pb-2">
              {loading ? (
                <div className="text-slate-500 text-sm text-center py-12">Loading services…</div>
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
                        className={`relative flex flex-col items-center gap-1.5 p-4 rounded-xl border-2 text-center active:scale-95 transition-all
                          ${sel
                            ? 'border-bosch-blue bg-[#0b2540] shadow-xl shadow-bosch-blue/30'
                            : 'border-slate-800 bg-[#0d1521] hover:border-slate-700 hover:bg-[#111827]'}`}>
                        <div className={`absolute top-2 right-2 w-6 h-6 rounded-full flex items-center justify-center transition-all
                          ${sel ? 'bg-bosch-blue text-white' : 'bg-slate-800 text-slate-700'}`}>
                          <span className="text-[10px] font-bold">✓</span>
                        </div>
                        <span className="text-3xl mt-1">{iconFor(svc.name)}</span>
                        <span className={`font-semibold text-xs leading-snug ${sel ? 'text-white' : 'text-slate-300'}`}>{svc.name}</span>
                        <span className={`text-[10px] font-mono tracking-wide ${sel ? 'text-sky-400/70' : 'text-slate-600'}`}>{svc.code}</span>
                        <span className={`font-bold text-sm mt-0.5 ${sel ? 'text-sky-300' : 'text-bosch-yellow'}`}>{formatRate(svc.standardRate)}</span>
                        {formatHours(svc.standardHours) && (
                          <span className={`text-[10px] ${sel ? 'text-slate-400' : 'text-slate-600'}`}>{formatHours(svc.standardHours)}</span>
                        )}
                      </button>
                    )
                  })}
                </div>
              )}
            </div>

            {/* Pagination */}
            {!loading && pageCount > 1 && (
              <div className="px-4 py-3 flex items-center justify-between flex-shrink-0 border-t border-slate-800/50">
                <button
                  onPointerDown={() => setPage(p => Math.max(0, p - 1))}
                  disabled={safePage === 0}
                  className="px-4 py-2 rounded-lg bg-[#0d1521] border border-slate-800 text-slate-400 text-sm font-semibold disabled:opacity-30 active:scale-95 transition-all"
                >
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
                <button
                  onPointerDown={() => setPage(p => Math.min(pageCount - 1, p + 1))}
                  disabled={safePage === pageCount - 1}
                  className="px-4 py-2 rounded-lg bg-[#0d1521] border border-slate-800 text-slate-400 text-sm font-semibold disabled:opacity-30 active:scale-95 transition-all"
                >
                  Next →
                </button>
              </div>
            )}

            {!loading && (
              <div className="px-4 pb-2 flex-shrink-0 text-center">
                <span className="text-slate-700 text-[10px]">
                  {filtered.length === 0 ? 'No services' : `${filtered.length} service${filtered.length !== 1 ? 's' : ''} · page ${safePage + 1} of ${pageCount}`}
                </span>
              </div>
            )}
          </div>

        </div>
      </div>

      {/* Bottom action bar */}
      <div className="bg-[#1c2530]/95 backdrop-blur-sm border-t border-white/10 px-5 py-4 flex flex-col gap-3 flex-shrink-0">
        {selected.length > 0 && (
          <div className="bg-bosch-blue/10 border border-bosch-blue/30 rounded-lg px-4 py-2 text-bosch-blue text-sm font-semibold text-center">
            {selected.length} service{selected.length > 1 ? 's' : ''} selected
          </div>
        )}
        <div className="flex gap-3">
          <KioskBtn variant="secondary" onPointerDown={() => navigate('/kiosk/verify')} className="flex-1">
            ← Back
          </KioskBtn>
          <KioskBtn variant="primary" onPointerDown={() => navigate('/kiosk/confirm')} disabled={selected.length === 0} className="flex-1">
            Review →
          </KioskBtn>
        </div>
      </div>
    </div>
  )
}
