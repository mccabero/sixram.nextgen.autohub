import React, { useEffect, useState } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { useKiosk } from '../../contexts/KioskContext'
import { KioskHeader, KioskBtn } from '../../components/layout/KioskLayout'

const RESET_AFTER_S = 30

export default function KioskDone() {
  const navigate = useNavigate()
  const location = useLocation()
  const { session, reset } = useKiosk()
  const [countdown, setCountdown] = useState(RESET_AFTER_S)

  const state = location.state as { referenceNo?: string; services?: { name: string }[] } | null
  const referenceNo = state?.referenceNo ?? '—'
  const firstName = session.customer?.firstName ?? 'Customer'

  useEffect(() => {
    const id = setInterval(() => {
      setCountdown(c => {
        if (c <= 1) {
          clearInterval(id)
          reset()
          navigate('/kiosk', { replace: true })
          return 0
        }
        return c - 1
      })
    }, 1000)
    return () => clearInterval(id)
  }, [reset, navigate])

  function handleStartOver() {
    reset()
    navigate('/kiosk', { replace: true })
  }

  return (
    <div className="flex flex-col min-h-screen">
      <KioskHeader />

      <div className="flex-1 flex flex-col items-center justify-center gap-6 px-6 py-8">
        {/* Success ring */}
        <div
          className="w-24 h-24 rounded-full border-4 border-bosch-green bg-bosch-green/10 flex items-center justify-center text-5xl"
          style={{ animation: 'kiosk-done-pulse 2s infinite' }}
        >
          ✅
        </div>

        <div className="text-center space-y-1">
          <div className="text-2xl font-bold text-white">You&apos;re all set, {firstName}!</div>
          <div className="text-slate-400 text-sm">
            Your request has been received.<br />Please wait for your number to be called.
          </div>
        </div>

        {/* Ticket */}
        <div className="bg-[#1a2028]/95 backdrop-blur-sm border border-slate-700 rounded-xl px-10 py-6 text-center w-full max-w-xs">
          <div className="text-slate-500 text-[10px] tracking-widest uppercase mb-2">Availment No.</div>
          <div className="text-bosch-yellow font-black text-4xl tracking-tight leading-none">{referenceNo}</div>
          {state?.services && state.services.length > 0 && (
            <div className="text-slate-500 text-[11px] mt-3 leading-relaxed">
              {state.services.map(s => s.name).join(' · ')}
            </div>
          )}
        </div>

        {session.customer?.mobileNumber && (
          <div className="text-slate-400 text-xs text-center">
            📱 Confirmation sent to{' '}
            <span className="text-white font-semibold">{session.customer.mobileNumber}</span>
          </div>
        )}

        <KioskBtn variant="secondary" onPointerDown={handleStartOver} className="mt-2">
          Start Over (New Customer)
        </KioskBtn>
      </div>

      {/* Footer with countdown */}
      <div className="bg-[#1c2530]/80 backdrop-blur-sm border-t border-white/10 px-6 py-3 flex justify-between items-center flex-shrink-0">
        <span className="text-slate-500 text-xs">🔒 Secure & Private</span>
        <span className="text-slate-600 text-xs">
          ⏱ Resets in <span className="text-bosch-yellow font-bold">{countdown}s</span>
        </span>
      </div>

      <style>{`
        @keyframes kiosk-done-pulse {
          0%, 100% { box-shadow: 0 0 0 0 rgba(34,197,94,0.3); }
          50%       { box-shadow: 0 0 0 16px rgba(34,197,94,0); }
        }
      `}</style>
    </div>
  )
}
