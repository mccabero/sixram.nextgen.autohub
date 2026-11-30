// @ts-nocheck
import React, { useEffect, useRef, useState } from 'react'
import { ChevronDown, Search, X } from 'lucide-react'

export type SearchableSelectOption = {
  value: string
  label: string
  subtitle?: string
}

type Props = {
  options: SearchableSelectOption[]
  value: string
  onChange: (val: string) => void
  onClear?: () => void
  onSearch?: (q: string) => void
  onOpen?: () => void
  placeholder?: string
  disabled?: boolean
  loading?: boolean
  noResultsText?: string
  displayValue?: string
  icon?: React.ReactNode
  hasError?: boolean
}

export default function SearchableSelect({
  options,
  value,
  onChange,
  onClear,
  onSearch,
  onOpen,
  placeholder = 'Select…',
  disabled = false,
  loading = false,
  noResultsText = 'No results found',
  displayValue,
  icon,
  hasError = false,
}: Props) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const searchRef = useRef<HTMLInputElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)

  const selected = options.find(o => o.value === value)
  const displayLabel = selected?.label ?? displayValue ?? ''
  const filteredOptions = onSearch
    ? options
    : query.trim()
      ? options.filter(o =>
          o.label.toLowerCase().includes(query.toLowerCase()) ||
          String(o.subtitle ?? '').toLowerCase().includes(query.toLowerCase())
        )
      : options

  function handleOpen() {
    if (disabled) return
    setQuery('')
    onOpen?.()
    setOpen(true)
    setTimeout(() => searchRef.current?.focus(), 10)
  }

  function handleSelect(val: string) {
    onChange(val)
    setOpen(false)
    setQuery('')
  }

  useEffect(() => {
    if (!open) return
    function handler(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false)
        setQuery('')
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [open])

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        disabled={disabled}
        onClick={handleOpen}
        className={`mt-2 w-full flex items-center gap-2 bg-white border rounded px-3 py-2 text-left transition-colors ${hasError ? 'border-rose-400' : 'border-slate-200'} ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer hover:border-slate-400'}`}
      >
        {icon && <span className="text-slate-400 shrink-0">{icon}</span>}
        <span className={`flex-1 text-sm truncate ${displayLabel ? 'text-slate-800' : 'text-slate-400'}`}>
          {displayLabel || placeholder}
        </span>
        {value && onClear && (
          <span
            role="button"
            onMouseDown={e => { e.stopPropagation(); e.preventDefault(); onClear() }}
            className="text-slate-400 hover:text-slate-600 shrink-0 cursor-pointer"
          >
            <X size={14} />
          </span>
        )}
        <ChevronDown size={14} className={`shrink-0 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="absolute z-50 left-0 right-0 top-full mt-1 bg-white border border-slate-200 rounded shadow-lg">
          <div className="flex items-center gap-2 px-3 py-2 border-b border-slate-100">
            <Search size={14} className="text-slate-400 shrink-0" />
            <input
              ref={searchRef}
              type="text"
              value={query}
              onChange={e => { setQuery(e.target.value); onSearch?.(e.target.value) }}
              onKeyDown={e => { if (e.key === 'Escape') { setOpen(false); setQuery('') } }}
              onBlur={() => setTimeout(() => { setOpen(false); setQuery('') }, 150)}
              placeholder="Search…"
              className="flex-1 text-sm bg-transparent outline-none"
            />
          </div>
          <div className="max-h-56 overflow-y-auto">
            {loading ? (
              <div className="px-3 py-2 text-sm text-slate-400">Loading…</div>
            ) : filteredOptions.length === 0 ? (
              <div className="px-3 py-2 text-sm text-slate-400">{noResultsText}</div>
            ) : filteredOptions.map(o => (
              <button
                key={o.value}
                type="button"
                onMouseDown={e => { e.preventDefault(); handleSelect(o.value) }}
                className={`w-full text-left px-3 py-2 hover:bg-slate-50 border-b border-slate-50 last:border-0 ${o.value === value ? 'bg-blue-50' : ''}`}
              >
                <div className="text-sm text-slate-800">{o.label}</div>
                {o.subtitle && <div className="text-xs text-slate-400 mt-0.5">{o.subtitle}</div>}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
