import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Search, Delete } from 'lucide-react'
import { useKiosk } from '../../contexts/KioskContext'
import { KioskHeader, KioskStepBar, KioskFooter, KioskCard, KioskBtn } from '../../components/layout/KioskLayout'

const NUM_ROW    = ['1','2','3','4','5','6','7','8','9','0']
const ROW_QWERTY = ['Q','W','E','R','T','Y','U','I','O','P']
const ROW_ASDF   = ['A','S','D','F','G','H','J','K','L']
const ROW_ZXCV   = ['Z','X','C','V','B','N','M']

function KbKey({ label, onPointerDown }: { label: string; onPointerDown: () => void }) {
  return (
    <button
      onPointerDown={onPointerDown}
      className="flex-1 aspect-square self-start flex items-center justify-center rounded-lg bg-[#1a2028]/90 backdrop-blur-sm border border-slate-700 text-slate-200 font-semibold text-sm active:scale-90 active:bg-slate-700 transition-all"
    >
      {label}
    </button>
  )
}

export default function KioskHome() {
  const { session, setPlate, setLookupResult } = useKiosk()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const navigate = useNavigate()
  const plate = session.plate

  function typeKey(k: string) { if (plate.length < 10) setPlate(plate + k) }
  function typeSpc() { if (plate.length < 10 && !plate.endsWith(' ')) setPlate(plate + ' ') }
  function del() { setPlate(plate.slice(0, -1)) }
  function clear() { setPlate('') }

  async function handleSearch() {
    const q = plate.trim()
    if (!q) return
    const PLATE_RE = /^[A-Z0-9]{2,}(\s[A-Z0-9]+)*$/
    if (!PLATE_RE.test(q.toUpperCase())) {
      setError('Please enter a valid plate number (e.g. ABC 1234)')
      return
    }
    setLoading(true)
    setError('')
    try {
      const res = await fetch(`/api/kiosk/lookup?plate=${encodeURIComponent(q)}`)
      const data = await res.json()
      setLookupResult(data)
      navigate('/kiosk/verify')
    } catch {
      setError('Could not connect. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex flex-col min-h-screen">
      <KioskHeader />
      <KioskStepBar step={1} />

      <div className="flex-1 flex flex-col items-center justify-center gap-3 px-3 py-3">
        <div className="w-full max-w-xl flex flex-col gap-3">

        {/* Welcome */}
        <div className="text-center">
          <div className="text-3xl font-bold text-white mb-1">Welcome!</div>
          <div className="text-slate-400 text-sm">Enter your plate number to get started</div>
        </div>

        {/* Plate display */}
        <KioskCard className="w-full">
          <div className="flex items-center gap-3 px-4 py-3">
            <span className="text-[9px] text-slate-500 tracking-widest uppercase whitespace-nowrap">Plate No.</span>
            <span className={`flex-1 font-black text-2xl tracking-widest uppercase min-h-[1.2em] ${plate ? 'text-bosch-yellow' : 'text-slate-700'}`}>
              {plate || 'AAA 1234'}
            </span>
            {plate && (
              <button onPointerDown={del} className="text-slate-600 hover:text-red-400 transition-colors active:scale-90">
                <Delete size={16} />
              </button>
            )}
          </div>
        </KioskCard>

        {/* QWERTY keyboard */}
        <div className="w-full space-y-1">

          {/* Numbers */}
          <div className="flex gap-1">
            {NUM_ROW.map(k => <KbKey key={k} label={k} onPointerDown={() => typeKey(k)} />)}
          </div>

          <div className="h-px bg-slate-800 mx-1" />

          {/* QWERTY */}
          <div className="flex gap-1">
            {ROW_QWERTY.map(k => <KbKey key={k} label={k} onPointerDown={() => typeKey(k)} />)}
          </div>

          {/* ASDF — half-key indent each side */}
          <div className="flex gap-1 px-[5%]">
            {ROW_ASDF.map(k => <KbKey key={k} label={k} onPointerDown={() => typeKey(k)} />)}
          </div>

          {/* ZXCV + backspace — DEL stretches to match square key height */}
          <div className="flex gap-1 pl-[10%]">
            {ROW_ZXCV.map(k => <KbKey key={k} label={k} onPointerDown={() => typeKey(k)} />)}
            <button onPointerDown={del}
              className="flex-[1.5] rounded-lg bg-red-900/30 border border-red-800 text-red-400 flex items-center justify-center active:scale-95 transition-all">
              <Delete size={15} />
            </button>
          </div>

          {/* Space */}
          <div className="flex gap-1 px-[10%]">
            <button onPointerDown={typeSpc}
              className="flex-1 self-start aspect-[8/1] flex items-center justify-center rounded-lg bg-[#1a2028]/90 backdrop-blur-sm border border-slate-700 text-slate-500 font-semibold text-xs tracking-widest active:scale-95 transition-all">
              SPACE
            </button>
          </div>
        </div>

        {error && (
          <div className="w-full bg-red-900/30 border border-red-800 rounded-lg px-4 py-2 text-red-400 text-xs text-center">
            {error}
          </div>
        )}

        {/* Actions */}
        <div className="flex gap-3 w-full">
          <KioskBtn variant="secondary" onPointerDown={clear} className="flex-1 py-3">
            ✕ Clear
          </KioskBtn>
          <KioskBtn variant="primary" onPointerDown={handleSearch} disabled={!plate.trim() || loading} className="flex-1 py-3">
            {loading ? 'Searching…' : <><Search size={15} /> Search</>}
          </KioskBtn>
        </div>

        </div>
      </div>

      <KioskFooter />
    </div>
  )
}
