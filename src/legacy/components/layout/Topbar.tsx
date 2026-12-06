// @ts-nocheck
import React, { useRef, useState, useEffect } from 'react'
import { Menu, Bell, Car, ExternalLink } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import ThemeToggle from '../ui/ThemeToggle'
import ProfileMenu from './ProfileMenu'
import { useNotifications } from '../../contexts/NotificationContext'

function timeAgo(dateStr: string) {
  const diff = Date.now() - new Date(dateStr).getTime()
  const mins = Math.floor(diff / 60_000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins}m ago`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return `${hrs}h ago`
  return `${Math.floor(hrs / 24)}d ago`
}

export default function Topbar({ onMenu }: { onMenu?: () => void }) {
  const navigate = useNavigate()
  const { kioskCount, kioskItems } = useNotifications()
  const [open, setOpen] = useState(false)
  const panelRef = useRef<HTMLDivElement>(null)

  // Close on outside click
  useEffect(() => {
    if (!open) return
    function handler(e: MouseEvent) {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [open])

  function goToAvailment(id?: number) {
    setOpen(false)
    navigate(id ? `/operations/availment/${id}` : '/operations/availment')
  }

  return (
    <header className="sticky top-0 z-20 bg-white dark:bg-[#1a2028] border-b border-gray-100 dark:border-[#2b3845]">
      <div className="w-full mx-auto px-4 sm:px-6 lg:px-12 h-16 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <button className="md:hidden p-2" onClick={onMenu}><Menu /></button>
        </div>

        <div className="flex items-center gap-3">

          {/* Bell with dropdown */}
          <div className="relative" ref={panelRef}>
            <button
              onClick={() => setOpen(v => !v)}
              className="relative p-2 rounded-lg text-slate-500 hover:text-slate-700 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-200 dark:hover:bg-slate-700/50 transition-colors"
              title="Kiosk notifications"
            >
              <Bell size={18} />
              {kioskCount > 0 && (
                <span className="absolute top-1 right-1 min-w-[16px] h-4 rounded-full bg-rose-500 text-white text-[10px] font-bold leading-4 text-center px-0.5">
                  {kioskCount > 99 ? '99+' : kioskCount}
                </span>
              )}
            </button>

            {open && (
              <div className="absolute right-0 top-full mt-2 w-80 rounded-xl shadow-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1a2028] overflow-hidden z-50">
                {/* Header */}
                <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 dark:border-slate-700">
                  <div>
                    <div className="text-sm font-semibold text-slate-800 dark:text-slate-100">Kiosk Availments</div>
                    <div className="text-xs text-slate-400 mt-0.5">
                      {kioskCount > 0 ? `${kioskCount} pending — walk-in` : 'No pending availments'}
                    </div>
                  </div>
                  {kioskCount > 0 && (
                    <span className="inline-flex items-center justify-center min-w-[22px] h-5 rounded-full bg-rose-500 text-white text-[11px] font-bold px-1.5">
                      {kioskCount > 99 ? '99+' : kioskCount}
                    </span>
                  )}
                </div>

                {/* List */}
                <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-700/60">
                  {kioskItems.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-10 gap-2">
                      <Bell size={24} className="text-slate-300 dark:text-slate-600" />
                      <span className="text-sm text-slate-400">All clear — no pending kiosk submissions</span>
                    </div>
                  ) : (
                    kioskItems.map(item => (
                      <button
                        key={item.id}
                        onClick={() => goToAvailment(item.id)}
                        className="w-full text-left px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-700/40 transition-colors flex items-start gap-3"
                      >
                        <div className="mt-0.5 w-8 h-8 rounded-full bg-sky-100 dark:bg-sky-900/40 flex items-center justify-center flex-shrink-0">
                          <Car size={14} className="text-sky-600 dark:text-sky-400" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-medium text-slate-800 dark:text-slate-100 truncate">
                              {item.customerName || 'Walk-in Customer'}
                            </span>
                            <span className="text-[11px] text-slate-400 flex-shrink-0">{timeAgo(item.createdDateTime)}</span>
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                            {item.plate && <span className="font-mono font-semibold text-slate-600 dark:text-slate-300">{item.plate}</span>}
                            {item.vehicleModel && <span className="ml-1">· {item.vehicleModel}</span>}
                          </div>
                          <div className="text-[11px] text-sky-600 dark:text-sky-400 font-mono mt-0.5">{item.referenceNo}</div>
                        </div>
                      </button>
                    ))
                  )}
                </div>

                {/* Footer */}
                <div className="border-t border-slate-100 dark:border-slate-700 px-4 py-2.5">
                  <button
                    onClick={() => goToAvailment()}
                    className="w-full flex items-center justify-center gap-1.5 text-xs font-semibold text-sky-600 dark:text-sky-400 hover:text-sky-700 dark:hover:text-sky-300 transition-colors"
                  >
                    View all availments <ExternalLink size={11} />
                  </button>
                </div>
              </div>
            )}
          </div>

          <ThemeToggle />
          <ProfileMenu />
        </div>
      </div>
    </header>
  )
}
