// @ts-nocheck
import React, { useEffect, useRef } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Wrench } from 'lucide-react'
import { KioskProvider, useKiosk } from '../../contexts/KioskContext'

const IDLE_TIMEOUT_MS = 2 * 60 * 1000

function useBrandingLoader() {
  const { setBranding } = useKiosk()

  useEffect(() => {
    let mounted = true
    ;(async () => {
      try {
        const [companyRes, settingsRes] = await Promise.allSettled([
          fetch('/api/companyinfo'),
          fetch('/api/login-settings'),
        ])

        if (!mounted) return

        let name = '', tag = '', logo = '', bg = '/login-bg.jpg'

        if (companyRes.status === 'fulfilled' && companyRes.value.ok) {
          const data = await companyRes.value.json()
          const items = Array.isArray(data) ? data
            : Array.isArray(data?.items) ? data.items
            : Array.isArray(data?.companyInfo) ? data.companyInfo
            : []
          if (items.length) {
            const first = items[0] ?? {}
            name = first.name ?? first.Name ?? first.companyName ?? first.CompanyName ?? ''
            tag  = first.tagline ?? first.slogan ?? first.description ?? first.info ?? ''
            logo = first.logo ?? first.logoUrl ?? first.logoPath ?? first.Logo ?? ''
          }
        }

        if (settingsRes.status === 'fulfilled' && settingsRes.value.ok) {
          const s = await settingsRes.value.json()
          if (s?.companyName) name = s.companyName
          if (s?.logoUrl) logo = s.logoUrl
          if (s?.backgroundImageUrl ?? s?.backgroundUrl) bg = s.backgroundImageUrl ?? s.backgroundUrl
        }

        if (mounted) {
          setBranding({
            companyName: name || 'NextGen AutoHub',
            companyTag:  tag  || 'Self-Service Kiosk',
            companyLogo: logo,
            backgroundImage: bg,
          })
        }
      } catch {}
    })()
    return () => { mounted = false }
  }, [])
}

function KioskIdleReset() {
  const navigate = useNavigate()
  const { reset } = useKiosk()
  const location = useLocation()
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const resetTimer = () => {
    if (timer.current) clearTimeout(timer.current)
    if (location.pathname !== '/kiosk') {
      timer.current = setTimeout(() => {
        reset()
        navigate('/kiosk', { replace: true })
      }, IDLE_TIMEOUT_MS)
    }
  }

  useEffect(() => {
    const events = ['pointerdown', 'pointermove', 'keydown', 'scroll', 'touchstart']
    events.forEach(e => window.addEventListener(e, resetTimer, { passive: true }))
    resetTimer()
    return () => {
      events.forEach(e => window.removeEventListener(e, resetTimer))
      if (timer.current) clearTimeout(timer.current)
    }
  }, [location.pathname])

  return null
}

function KioskInner() {
  const { branding } = useKiosk()
  useBrandingLoader()

  return (
    <div
      className="min-h-screen flex flex-col relative overflow-hidden bg-cover bg-center bg-no-repeat select-none"
      style={{ backgroundImage: `url('${branding.backgroundImage}')` }}
    >
      {/* Dark overlay */}
      <div className="absolute inset-0 bg-black/60" />
      {/* Vignette */}
      <div className="absolute inset-0 pointer-events-none" style={{ background: 'radial-gradient(ellipse at center, transparent 40%, rgba(0,0,0,0.5) 100%)' }} />

      <div className="relative z-10 flex flex-col min-h-screen">
        <KioskIdleReset />
        <Outlet />
      </div>
    </div>
  )
}

export default function KioskLayout() {
  return (
    <KioskProvider>
      <KioskInner />
    </KioskProvider>
  )
}

/* ─── Shared kiosk UI primitives exported for all pages ─── */

export function KioskHeader() {
  const { branding } = useKiosk()
  const [time, setTime] = React.useState('')

  React.useEffect(() => {
    const fmt = () => new Date().toLocaleTimeString('en-PH', { hour: '2-digit', minute: '2-digit' })
    setTime(fmt())
    const id = setInterval(() => setTime(fmt()), 30000)
    return () => clearInterval(id)
  }, [])

  return (
    <div className="bg-[#1c2530]/95 backdrop-blur-sm border-b border-white/10 px-6 py-4 flex items-center justify-between flex-shrink-0">
      <div className="flex items-center gap-3">
        {branding.companyLogo ? (
          <img
            src={branding.companyLogo}
            alt={branding.companyName}
            className="h-10 w-auto max-w-[140px] object-contain drop-shadow"
            onError={e => { (e.target as HTMLImageElement).style.display = 'none' }}
          />
        ) : (
          <div className="w-10 h-10 rounded-xl bg-bosch-blue flex items-center justify-center shadow-lg shadow-bosch-blue/40 flex-shrink-0">
            <Wrench size={20} className="text-white" />
          </div>
        )}
        <div>
          <div className="text-white font-bold text-base leading-tight">{branding.companyName}</div>
          <div className="text-slate-400 text-[10px] tracking-widest uppercase">Self-Service Kiosk</div>
        </div>
      </div>
      <div className="text-right">
        <div className="text-bosch-blue font-bold text-lg">{time}</div>
        <div className="text-slate-500 text-[10px]">
          {new Date().toLocaleDateString('en-PH', { weekday: 'short', month: 'short', day: 'numeric' })}
        </div>
      </div>
    </div>
  )
}

export function KioskStepBar({ step }: { step: number }) {
  const steps = ['Plate', 'Verify', 'Service', 'Confirm']
  return (
    <div className="bg-[#1c2530]/80 backdrop-blur-sm px-6 py-3 flex items-center flex-shrink-0">
      {steps.map((label, i) => {
        const num = i + 1
        const done = num < step
        const active = num === step
        return (
          <React.Fragment key={label}>
            <div className="flex flex-col items-center gap-1">
              <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold border-2 transition-all
                ${done   ? 'bg-bosch-green border-bosch-green text-white'
                : active ? 'border-bosch-blue text-bosch-blue bg-transparent'
                :          'border-slate-700 text-slate-600'}`}>
                {done ? '✓' : num}
              </div>
              <span className={`text-[9px] tracking-wide ${done ? 'text-bosch-green' : active ? 'text-bosch-blue' : 'text-slate-600'}`}>
                {label}
              </span>
            </div>
            {i < steps.length - 1 && (
              <div className={`flex-1 h-px mx-1 mb-3.5 ${done ? 'bg-bosch-green' : 'bg-slate-700'}`} />
            )}
          </React.Fragment>
        )
      })}
    </div>
  )
}

export function KioskFooter() {
  return (
    <div className="bg-[#1c2530]/80 backdrop-blur-sm border-t border-white/10 px-6 py-3 flex justify-between items-center flex-shrink-0">
      <span className="text-slate-500 text-xs">🔒 Secure & Private</span>
      <span className="text-slate-600 text-xs">Self-Service Kiosk</span>
    </div>
  )
}

export function KioskCard({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`bg-[#1a2028]/95 backdrop-blur-sm border border-slate-700 rounded-xl shadow-[0_8px_32px_rgba(0,0,0,0.5)] ${className}`}>
      {children}
    </div>
  )
}

export function KioskBtn({ children, variant = 'primary', className = '', disabled = false, onPointerDown }: {
  children: React.ReactNode
  variant?: 'primary' | 'secondary' | 'danger'
  className?: string
  disabled?: boolean
  onPointerDown?: () => void
}) {
  const base = 'flex items-center justify-center gap-2 font-semibold rounded-xl px-5 py-3.5 text-sm transition-all active:scale-95 disabled:opacity-40'
  const variants = {
    primary:   'bg-bosch-blue hover:bg-sky-500 text-white shadow-lg shadow-bosch-blue/30',
    secondary: 'bg-transparent border border-slate-600 text-slate-400 hover:border-slate-400 hover:text-slate-200',
    danger:    'bg-red-600/20 border border-red-700 text-red-400 hover:bg-red-600/30',
  }
  return (
    <button disabled={disabled} onPointerDown={onPointerDown} className={`${base} ${variants[variant]} ${className}`}>
      {children}
    </button>
  )
}
