// @ts-nocheck
import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { CheckCircle2, Clock, Copy, Hash, Loader2, RefreshCw, ShieldCheck, XCircle } from 'lucide-react'
import { useToast } from '../../contexts/toast'
import { generateVoidCode, getVoidCodes } from '../../services/adminService'

type VoidCodeHistoryItem = {
  id: number
  code: string | null
  maskedCode: string
  generatedById: number
  generatedByName: string | null
  generatedDateTime: string
  expiresAt: string
  usedById: number | null
  usedByName: string | null
  usedDateTime: string | null
  usedForAction: string | null
  usedForReferenceId: number | null
  status: 'ACTIVE' | 'USED' | 'EXPIRED'
}

type GeneratedVoidCode = {
  id: number
  code: string
  maskedCode: string
  expiresInMinutes: number
  generatedDateTime: string
  expiresAt: string
}

const MIN_EXPIRY_MINUTES = 1
const MAX_EXPIRY_MINUTES = 1440
const DEFAULT_EXPIRY_MINUTES = 5

function normalizeHistoryItem(item: any): VoidCodeHistoryItem {
  const normalizedStatus = String(item?.status ?? item?.Status ?? 'ACTIVE').toUpperCase()
  const status: VoidCodeHistoryItem['status'] =
    normalizedStatus === 'USED' || normalizedStatus === 'EXPIRED'
      ? normalizedStatus
      : 'ACTIVE'

  return {
    id: Number(item?.id ?? item?.Id ?? 0),
    code: item?.code ?? item?.Code ?? null,
    maskedCode: String(item?.maskedCode ?? item?.MaskedCode ?? '******'),
    generatedById: Number(item?.generatedById ?? item?.GeneratedById ?? 0),
    generatedByName: item?.generatedByName ?? item?.GeneratedByName ?? null,
    generatedDateTime: String(item?.generatedDateTime ?? item?.GeneratedDateTime ?? ''),
    expiresAt: String(item?.expiresAt ?? item?.ExpiresAt ?? ''),
    usedById: item?.usedById ?? item?.UsedById ?? null,
    usedByName: item?.usedByName ?? item?.UsedByName ?? null,
    usedDateTime: item?.usedDateTime ?? item?.UsedDateTime ?? null,
    usedForAction: item?.usedForAction ?? item?.UsedForAction ?? null,
    usedForReferenceId: item?.usedForReferenceId ?? item?.UsedForReferenceId ?? null,
    status,
  }
}

function normalizeGeneratedCode(item: any): GeneratedVoidCode {
  return {
    id: Number(item?.id ?? item?.Id ?? 0),
    code: String(item?.code ?? item?.Code ?? ''),
    maskedCode: String(item?.maskedCode ?? item?.MaskedCode ?? '******'),
    expiresInMinutes: Number(item?.expiresInMinutes ?? item?.ExpiresInMinutes ?? DEFAULT_EXPIRY_MINUTES),
    generatedDateTime: String(item?.generatedDateTime ?? item?.GeneratedDateTime ?? ''),
    expiresAt: String(item?.expiresAt ?? item?.ExpiresAt ?? ''),
  }
}

function formatDateTime(value?: string | null) {
  if (!value) return '—'
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return '—'
  return parsed.toLocaleString()
}

function formatValidityText(expiresAt?: string | null, status?: string) {
  if (status === 'USED') return 'Already used'
  if (status === 'EXPIRED') return 'Expired'
  if (!expiresAt) return 'No expiry'
  return `Valid until ${formatDateTime(expiresAt)}`
}

function sameHistoryItem(a: VoidCodeHistoryItem, b: VoidCodeHistoryItem) {
  return (
    a.id === b.id
    && a.code === b.code
    && a.maskedCode === b.maskedCode
    && a.generatedById === b.generatedById
    && a.generatedByName === b.generatedByName
    && a.generatedDateTime === b.generatedDateTime
    && a.expiresAt === b.expiresAt
    && a.usedById === b.usedById
    && a.usedByName === b.usedByName
    && a.usedDateTime === b.usedDateTime
    && a.usedForAction === b.usedForAction
    && a.usedForReferenceId === b.usedForReferenceId
    && a.status === b.status
  )
}

function sameHistoryList(current: VoidCodeHistoryItem[], next: VoidCodeHistoryItem[]) {
  if (current.length !== next.length) return false
  return current.every((item, index) => sameHistoryItem(item, next[index]))
}

function describeUsage(item: VoidCodeHistoryItem) {
  if (item.status === 'ACTIVE') return 'Ready for use'
  if (item.status === 'EXPIRED') return 'Expired before use'

  const action = String(item.usedForAction ?? '').toLowerCase()
  const reference = item.usedForReferenceId ? ` #${item.usedForReferenceId}` : ''

  if (action === 'unlock:joborder') return `Used on Job Order${reference} editing unlock`
  if (action.startsWith('void:')) {
    const rawType = action.replace('void:', '').replace(/s$/, '')
    const label = rawType
      .split(/[^a-z0-9]+/i)
      .filter(Boolean)
      .map(part => part.charAt(0).toUpperCase() + part.slice(1))
      .join(' ')
    return `Used on ${label || 'Transaction'}${reference} void`
  }

  return `Used${reference}`
}

function statusBadge(status: VoidCodeHistoryItem['status']) {
  if (status === 'USED') return 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
  if (status === 'EXPIRED') return 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300'
  return 'border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-800 dark:bg-sky-950/40 dark:text-sky-300'
}

function StatusIcon({ status }: { status: VoidCodeHistoryItem['status'] }) {
  if (status === 'USED') return <CheckCircle2 size={13} />
  if (status === 'EXPIRED') return <XCircle size={13} />
  return <Clock size={13} />
}

export default function VoidCodes() {
  const { showToast } = useToast()
  const [expiryMinutes, setExpiryMinutes] = useState(DEFAULT_EXPIRY_MINUTES)
  const [history, setHistory] = useState<VoidCodeHistoryItem[]>([])
  const [latestCode, setLatestCode] = useState<GeneratedVoidCode | null>(null)
  const [loading, setLoading] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [generating, setGenerating] = useState(false)
  const [copying, setCopying] = useState(false)

  const loadCodes = useCallback(async (options?: { silent?: boolean; refreshButton?: boolean }) => {
    const silent = options?.silent ?? false
    const refreshButton = options?.refreshButton ?? false

    if (!silent) {
      if (refreshButton) setRefreshing(true)
      else setLoading(true)
    }

    try {
      const response = await getVoidCodes(25)
      const items = Array.isArray(response) ? response.map(normalizeHistoryItem) : []
      setHistory(current => sameHistoryList(current, items) ? current : items)
    } catch (error: any) {
      if (!silent) showToast(error?.message || 'Failed to load void codes', 'error')
    } finally {
      if (!silent) {
        setLoading(false)
        setRefreshing(false)
      }
    }
  }, [showToast])

  useEffect(() => {
    void loadCodes()
    const pollId = window.setInterval(() => { void loadCodes({ silent: true }) }, 30000)
    return () => window.clearInterval(pollId)
  }, [loadCodes])

  const latestHistory = useMemo(
    () => (latestCode ? history.find(item => item.id === latestCode.id) ?? null : null),
    [history, latestCode]
  )

  const latestStatus: VoidCodeHistoryItem['status'] = useMemo(() => {
    if (latestHistory) return latestHistory.status
    if (!latestCode) return 'ACTIVE'
    const expiresAt = new Date(latestCode.expiresAt)
    return Number.isNaN(expiresAt.getTime()) || expiresAt.getTime() > Date.now() ? 'ACTIVE' : 'EXPIRED'
  }, [latestCode, latestHistory])

  const activeCount = useMemo(
    () => history.filter(item => item.status === 'ACTIVE').length,
    [history]
  )

  async function handleGenerate() {
    const minutes = Number(expiryMinutes)
    if (!Number.isFinite(minutes) || minutes < MIN_EXPIRY_MINUTES || minutes > MAX_EXPIRY_MINUTES) {
      showToast(`Expiration time must be between ${MIN_EXPIRY_MINUTES} and ${MAX_EXPIRY_MINUTES} minutes`, 'error')
      return
    }

    setGenerating(true)
    try {
      const response = await generateVoidCode(minutes)
      const generated = normalizeGeneratedCode(response)
      setLatestCode(generated)
      showToast('One-time void code generated', 'success')
      await loadCodes({ silent: true })
    } catch (error: any) {
      showToast(error?.message || 'Failed to generate void code', 'error')
    } finally {
      setGenerating(false)
    }
  }

  async function handleCopy() {
    if (!latestCode?.code) {
      showToast('Generate a code first', 'info')
      return
    }

    if (!navigator?.clipboard?.writeText) {
      showToast('Clipboard is not available in this browser', 'error')
      return
    }

    setCopying(true)
    try {
      await navigator.clipboard.writeText(latestCode.code)
      showToast('Code copied', 'success')
    } catch {
      showToast('Failed to copy code', 'error')
    } finally {
      setCopying(false)
    }
  }

  const busy = loading || refreshing || generating

  return (
    <div className="space-y-6">

      {/* Page header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
            <Hash size={14} />
            Void Codes
          </div>
          <h1 className="mt-3 text-2xl font-semibold text-slate-900 dark:text-slate-100">Void Code Generator</h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-500 dark:text-slate-400">
            Generate one-time 6-digit codes for job order edit unlocks and VOID actions. Each code is single-use and expires automatically.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800">
            <span className="text-slate-500 dark:text-slate-400">Active</span>
            <span className="font-semibold text-slate-900 dark:text-slate-100">{activeCount}</span>
          </div>
          <button
            type="button"
            onClick={() => loadCodes({ refreshButton: true })}
            disabled={busy}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
          >
            <RefreshCw size={16} className={refreshing ? 'animate-spin' : ''} />
            Refresh
          </button>
        </div>
      </div>

      {/* Generator + Code display */}
      <div className="grid gap-6 lg:grid-cols-2">

        {/* Generator */}
        <section className="rounded-2xl border border-slate-200/70 bg-white p-6 shadow-card dark:border-slate-700 dark:bg-slate-800">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-sky-50 text-sky-600 dark:bg-sky-500/10 dark:text-sky-300">
              <ShieldCheck size={20} />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">Generate Code</h2>
              <p className="text-sm text-slate-500 dark:text-slate-400">Set expiry and generate a one-time code.</p>
            </div>
          </div>

          <div className="mt-6 space-y-4">
            <div>
              <label htmlFor="void-code-expiry" className="mb-2 block text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Expires in (minutes)
              </label>
              <div className="flex gap-3">
                <input
                  id="void-code-expiry"
                  type="number"
                  min={MIN_EXPIRY_MINUTES}
                  max={MAX_EXPIRY_MINUTES}
                  step={1}
                  value={expiryMinutes}
                  onChange={e => setExpiryMinutes(Number(e.target.value))}
                  disabled={generating}
                  className="h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-900 outline-none transition focus:border-bosch-blue focus:ring-2 focus:ring-bosch-blue/15 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
                <button
                  type="button"
                  onClick={handleGenerate}
                  disabled={generating}
                  className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-lg bg-bosch-blue px-5 text-sm font-semibold text-white shadow-sm transition hover:bg-sky-500 disabled:cursor-not-allowed disabled:opacity-70"
                >
                  {generating ? <Loader2 size={16} className="animate-spin" /> : <Hash size={16} />}
                  {generating ? 'Generating...' : 'Generate'}
                </button>
              </div>
              <p className="mt-2 text-xs text-slate-400 dark:text-slate-500">Range: 1 – 1440 minutes</p>
            </div>

            <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-800/50 dark:bg-amber-950/30 dark:text-amber-300">
              Each code is valid for one use only. Once consumed or expired, it cannot be reused.
            </div>
          </div>
        </section>

        {/* Latest code display */}
        <section className="rounded-2xl border border-slate-200/70 bg-white p-6 shadow-card dark:border-slate-700 dark:bg-slate-800">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">Latest Code</h2>
              <p className="text-sm text-slate-500 dark:text-slate-400">Full code shown here only once.</p>
            </div>
            <span className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${statusBadge(latestStatus)}`}>
              <StatusIcon status={latestStatus} />
              {latestStatus}
            </span>
          </div>

          <div className="mt-5 rounded-xl bg-slate-950 px-4 py-5 text-center dark:bg-slate-900/80">
            <div className="text-[11px] uppercase tracking-[0.25em] text-slate-500">6-digit code</div>
            <div className="mt-2 font-mono text-4xl font-bold tracking-[0.3em] text-white">
              {latestCode?.code || '——————'}
            </div>
            <div className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs text-slate-300">
              <Clock size={12} />
              {latestCode ? formatValidityText(latestCode.expiresAt, latestStatus) : 'No code generated yet'}
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3">
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 dark:border-slate-700 dark:bg-slate-900/40">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Generated</div>
              <div className="mt-1 text-sm font-medium text-slate-800 dark:text-slate-200">{formatDateTime(latestCode?.generatedDateTime)}</div>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 dark:border-slate-700 dark:bg-slate-900/40">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Expires</div>
              <div className="mt-1 text-sm font-medium text-slate-800 dark:text-slate-200">{formatDateTime(latestCode?.expiresAt)}</div>
            </div>
          </div>

          <button
            type="button"
            onClick={handleCopy}
            disabled={!latestCode?.code || copying}
            className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
          >
            <Copy size={15} />
            {copying ? 'Copying...' : 'Copy Code'}
          </button>
        </section>
      </div>

      {/* History */}
      <section className="rounded-2xl border border-slate-200/70 bg-white shadow-card dark:border-slate-700 dark:bg-slate-800">
        <div className="border-b border-slate-100 px-6 py-4 dark:border-slate-700">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">Recent Code History</h2>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">Last 25 codes with full details and usage information.</p>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-700 dark:bg-slate-900/40 dark:text-slate-400">
                <th className="px-6 py-3">Code</th>
                <th className="px-6 py-3">Status</th>
                <th className="px-6 py-3">Generated</th>
                <th className="px-6 py-3">Expires</th>
                <th className="px-6 py-3">Usage</th>
              </tr>
            </thead>
            <tbody>
              {loading && history.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-12 text-center text-sm text-slate-400 dark:text-slate-500">
                    <Loader2 size={18} className="mx-auto mb-2 animate-spin" />
                    Loading code history...
                  </td>
                </tr>
              ) : history.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-12 text-center text-sm text-slate-400 dark:text-slate-500">
                    No codes generated yet.
                  </td>
                </tr>
              ) : history.map(item => (
                <tr key={item.id} className="border-b border-slate-100 last:border-0 hover:bg-slate-50/70 dark:border-slate-700/60 dark:hover:bg-slate-700/20">
                  <td className="px-6 py-4 align-middle">
                    <div className="font-mono text-base font-semibold tracking-[0.2em] text-slate-900 dark:text-slate-100">
                      {item.code?.trim() || item.maskedCode}
                    </div>
                    <div className="mt-0.5 text-xs text-slate-400 dark:text-slate-500">
                      by {item.generatedByName?.trim() || `User #${item.generatedById || 0}`}
                    </div>
                  </td>
                  <td className="px-6 py-4 align-middle">
                    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${statusBadge(item.status)}`}>
                      <StatusIcon status={item.status} />
                      {item.status}
                    </span>
                    <div className="mt-1.5 text-xs text-slate-400 dark:text-slate-500">{formatValidityText(item.expiresAt, item.status)}</div>
                  </td>
                  <td className="px-6 py-4 align-middle text-sm text-slate-600 dark:text-slate-300">{formatDateTime(item.generatedDateTime)}</td>
                  <td className="px-6 py-4 align-middle text-sm text-slate-600 dark:text-slate-300">{formatDateTime(item.expiresAt)}</td>
                  <td className="px-6 py-4 align-middle">
                    <div className="text-sm font-medium text-slate-700 dark:text-slate-200">{describeUsage(item)}</div>
                    <div className="mt-0.5 text-xs text-slate-400 dark:text-slate-500">
                      {item.usedDateTime
                        ? `by ${item.usedByName?.trim() || (item.usedById ? `User #${item.usedById}` : 'Unknown')} · ${formatDateTime(item.usedDateTime)}`
                        : item.status === 'ACTIVE'
                          ? 'Not yet used'
                          : 'Never used'}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
