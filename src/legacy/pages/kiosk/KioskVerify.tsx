// @ts-nocheck
import React from 'react'
import { useNavigate } from 'react-router-dom'
import { useKiosk } from '../../contexts/KioskContext'
import { KioskHeader, KioskStepBar, KioskFooter, KioskCard, KioskBtn } from '../../components/layout/KioskLayout'

export default function KioskVerify() {
  const { session } = useKiosk()
  const navigate = useNavigate()

  if (session.found === null) {
    navigate('/kiosk', { replace: true })
    return null
  }

  return (
    <div className="flex flex-col min-h-screen">
      <KioskHeader />
      <KioskStepBar step={2} />
      <div className="flex-1 flex flex-col items-center justify-center gap-5 px-5 py-8">
        {session.found ? <FoundView /> : <NotFoundView />}
      </div>
      <KioskFooter />
    </div>
  )
}

function FoundView() {
  const { session } = useKiosk()
  const navigate = useNavigate()
  const { customer, vehicle } = session
  const initials = `${customer?.firstName?.[0] ?? ''}${customer?.lastName?.[0] ?? ''}`.toUpperCase()

  return (
    <>
      <div className="text-center">
        <div className="text-2xl font-bold text-white mb-1">Vehicle Found</div>
        <div className="text-slate-400 text-sm">Is this you? Please confirm before continuing</div>
      </div>

      <KioskCard className="w-full max-w-sm">
        <div className="p-5 relative">
          {/* Green left accent */}
          <div className="absolute left-0 top-0 bottom-0 w-1 bg-bosch-green rounded-l-xl" />
          {/* Verified badge */}
          <div className="absolute top-3 right-3 bg-bosch-green/15 text-bosch-green border border-bosch-green text-[9px] font-bold px-2 py-0.5 rounded-full tracking-widest uppercase">
            Verified
          </div>
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-full bg-bosch-blue flex items-center justify-center text-white font-black text-lg flex-shrink-0 shadow-lg shadow-bosch-blue/30">
              {initials}
            </div>
            <div className="min-w-0">
              <div className="text-white font-bold text-base truncate">
                {customer?.firstName} {customer?.lastName}
              </div>
              <div className="text-slate-400 text-xs mt-0.5">📱 {customer?.mobileNumber}</div>
              {vehicle && (
                <div className="text-slate-400 text-xs mt-0.5">{vehicle.year} {vehicle.vehicle}</div>
              )}
              <div className="inline-block mt-2 bg-bosch-yellow/15 border border-bosch-yellow/40 text-bosch-yellow font-black text-[11px] tracking-widest px-2.5 py-0.5 rounded">
                {session.plate.trim().toUpperCase()}
              </div>
            </div>
          </div>
        </div>
      </KioskCard>

      {/* Last visit teaser */}
      <KioskCard className="w-full max-w-sm">
        <div className="px-5 py-4">
          <div className="text-[10px] text-slate-500 uppercase tracking-widest mb-2">Last Visit</div>
          <div className="flex justify-between items-center text-sm">
            <span className="text-slate-300">Thank you for being a valued customer!</span>
          </div>
        </div>
      </KioskCard>

      <div className="flex gap-3 w-full max-w-sm">
        <KioskBtn variant="secondary" onPointerDown={() => navigate('/kiosk')} className="flex-1">
          ← Change
        </KioskBtn>
        <KioskBtn variant="primary" onPointerDown={() => navigate('/kiosk/services')} className="flex-1">
          Yes, that&apos;s me →
        </KioskBtn>
      </div>
      <span className="text-slate-600 text-xs">
        Not you?{' '}
        <span className="text-bosch-blue cursor-pointer" onPointerDown={() => navigate('/kiosk')}>
          Search again
        </span>
      </span>
    </>
  )
}

function NotFoundView() {
  const { session } = useKiosk()
  const navigate = useNavigate()

  return (
    <>
      <KioskCard className="w-full max-w-sm text-center">
        <div className="p-7">
          <div className="text-5xl mb-4">🔍</div>
          <div className="text-red-400 font-bold text-lg mb-2">Plate Not Found</div>
          <div className="text-slate-400 text-sm leading-relaxed">
            <span className="font-semibold text-bosch-yellow">{session.plate.trim().toUpperCase()}</span> is not in our system yet.
            <br />Looks like it&apos;s your first visit — welcome!
            <br />Let&apos;s set up your profile in just a minute.
          </div>
        </div>
      </KioskCard>

      <div className="flex gap-3 w-full max-w-sm">
        <KioskBtn variant="secondary" onPointerDown={() => navigate('/kiosk')} className="flex-1">
          ← Try Again
        </KioskBtn>
        <KioskBtn variant="primary" onPointerDown={() => navigate('/kiosk/register')} className="flex-1">
          Register Now →
        </KioskBtn>
      </div>
    </>
  )
}
