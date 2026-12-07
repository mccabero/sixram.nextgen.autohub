// @ts-nocheck
import React, { useState, useEffect, useMemo, useRef } from 'react'
import { useParams, useNavigate, useLocation, useSearchParams } from 'react-router-dom'
import {
  Tag,
  Hash,
  Calendar,
  DollarSign,
  Trash2,
  Plus,
  Search,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronsLeft,
  ChevronsRight,
  X,
  ShieldCheck,
  Edit2,
  Box,
  Printer,
  UserPlus,
  Check,
  User,
  Wrench
} from 'lucide-react'
import { useToast } from '../contexts/toast'
import ConfirmModal from '../components/ui/ConfirmModal'
import PinVerificationModal from '../components/operations/PinVerificationModal'
import managementService, { getPackages, getPackage } from '../services/managementService'
import { getUsers } from '../services/adminService'
import { getJobStatuses, getServiceGroups } from '../services/configService'
import { completeJobOrder, openJobOrderFormPdf, getInvoicesSummary, unlockJobOrderEditing, getNextJobOrderReferenceNo } from '../services/operationService'
import { fetchVehicleById } from '../services/vehicleService'
import LinkedTransactionNotice from '../components/operations/LinkedTransactionNotice'
import DepositModal from '../components/operations/DepositModal'
import PriceEditLockedBadge from '../components/rbac/PriceEditLockedBadge'
import { findLinkedWorkflowRecord, pickWorkflowId, pickWorkflowReference } from '../utils/workflowLinks'
import { canConvertFromStatus } from '../utils/statusRules'
import { useCanEditPricePermission } from '../hooks/useCanEditPricePermission'
import { useShowIsChanganOption } from '../hooks/useShowIsChanganOption'
import useDebouncedValue from '../hooks/useDebouncedValue'

async function sendJson(path: string, method: string, body?: Record<string, unknown>) {
  const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null
  const headers: Record<string, string> = { Accept: 'application/json', 'Content-Type': 'application/json' }
  if (token) headers.Authorization = `Bearer ${token}`
  const res = await fetch(path, { method, headers, body: body ? JSON.stringify(body) : undefined })
  const text = await res.text().catch(() => '')
  if (!res.ok) {
    let message = text.trim()
    if (message) {
      try {
        const parsed = JSON.parse(message)
        if (typeof parsed === 'string' && parsed.trim()) message = parsed.trim()
        else if (parsed && typeof parsed === 'object') message = String((parsed as any).message ?? (parsed as any).Message ?? message)
      } catch {
        // keep raw API text
      }
    }
    throw new Error(message || `HTTP ${res.status}`)
  }
  if (!text) return null
  try { return JSON.parse(text) } catch { return text }
}

const saveJobOrder = (body: Record<string, unknown>) =>
  sendJson('/api/operations/joborders', 'POST', body)

const updateJobOrder = (id: string, body: Record<string, unknown>) =>
  sendJson(`/api/operations/joborders/${id}`, 'PUT', body)

const getJobOrderById = (id: string) =>
  sendJson(`/api/operations/joborders/${id}`, 'GET')

function extractInvoiceId(value: any, allowGenericId = true): any {
  if (!value) return null
  if (typeof value !== 'object') return null
  const direct =
    value.invoiceId
    ?? value.InvoiceId
    ?? value.invoiceID
    ?? value.InvoiceID
    ?? (allowGenericId ? (value.id ?? value.Id) : null)
  if (direct) return direct
  const nestedKeys = ['data', 'Data', 'invoice', 'Invoice', 'result', 'Result', 'payload', 'Payload']
  for (const key of nestedKeys) {
    const found = extractInvoiceId(value[key], allowGenericId)
    if (found) return found
  }
  return null
}

function CurrencyInput({ value, onChange, className, readOnly, disabled }: { value: number; onChange?: (v: number) => void; className?: string; readOnly?: boolean; disabled?: boolean }) {
  const [focused, setFocused] = useState(false)
  const [inputVal, setInputVal] = useState('')
  const locked = readOnly || disabled
  function handleFocus() { if (locked) return; setFocused(true); setInputVal(value === 0 ? '' : String(value)) }
  function handleChange(e: React.ChangeEvent<HTMLInputElement>) { if (locked) return; setInputVal(e.target.value) }
  function handleBlur() { if (locked) return; setFocused(false); onChange && onChange(parseFloat(inputVal.replace(/,/g, '')) || 0) }
  const display = focused ? inputVal : new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value)
  return <input value={display} onFocus={handleFocus} onChange={handleChange} onBlur={handleBlur} readOnly={readOnly} disabled={disabled} className={className} />
}

function normalizeOptions(items: any[]): any[] {
  return items.map(item => {
    const id = item.id !== undefined ? item.id
      : (Object.entries(item).find(([k, v]) => k !== 'id' && /id$/i.test(k) && v !== undefined)?.[1])
    const name = item.name !== undefined ? item.name
      : (Object.entries(item).find(([k]) => /name/i.test(k))?.[1] ?? '')
    return { ...item, id, name }
  })
}

function normalizeUsers(items: any[]): any[] {
  return items.map(u => {
    const id = u.id ?? u.userId ?? u.uuid
    const firstName = u.firstName ?? u.FirstName ?? u.firstname ?? ''
    const lastName = u.lastName ?? u.LastName ?? u.lastname ?? ''
    const name = u.name ?? u.fullName ?? ([firstName, lastName].filter(Boolean).join(' ').trim()) ?? u.username ?? u.email ?? ''
    const role = typeof u.role === 'object' && u.role !== null
      ? (u.role.name ?? u.role.Name ?? u.primaryRole ?? u.roleName ?? '')
      : (u.role ?? u.primaryRole ?? u.roleName ?? '')
    const assignedRoles = Array.isArray(u.roles)
      ? u.roles.map((r: any) => typeof r === 'object' && r !== null ? (r.name ?? r.Name ?? '') : String(r ?? '')).filter(Boolean)
      : []
    const position = String(u.position ?? u.Position ?? u.jobTitle ?? u.JobTitle ?? u.title ?? u.designation ?? u.Designation ?? role).trim()
    const isActive = (u.isActive ?? u.IsActive ?? (typeof u.status === 'string' ? (String(u.status).toLowerCase() === 'active') : undefined)) ?? true
    return { ...u, id, name, firstName, lastName, role: String(role ?? '').trim(), position, assignedRoles, isActive }
  })
}

async function apiGet(path: string) {
  const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (token) headers.Authorization = `Bearer ${token}`
  try {
    const res = await fetch(path, { headers })
    if (!res.ok) return null
    return await res.json()
  } catch {
    return null
  }
}

function Toggle({ checked, onChange, disabled }: { checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => !disabled && onChange(!checked)}
      className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none disabled:opacity-60 disabled:cursor-not-allowed ${checked ? 'bg-bosch-blue' : 'bg-gray-300'}`}
    >
      <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${checked ? 'translate-x-6' : 'translate-x-1'}`} />
    </button>
  )
}

interface ServiceRow { key: string; serviceId: string | number; serviceName: string; rate: number; hours: number; amount: number; isPackage: boolean; isRequired: boolean; isAdditional: boolean; packageKey?: string; search: string; suggestions: any[]; showDrop: boolean }
interface TechRow { key: string; userId: string | number; userName: string; search: string; suggestions: any[]; showDrop: boolean }

let _rowKey = 0
const newSvcRow = (): ServiceRow => ({ key: String(++_rowKey), serviceId: '', serviceName: '', rate: 0, hours: 1, amount: 0, isPackage: false, isRequired: false, isAdditional: false, search: '', suggestions: [], showDrop: false })
const newTechRow = (): TechRow => ({ key: String(++_rowKey), userId: '', userName: '', search: '', suggestions: [], showDrop: false })
const fmt = (n: number) => new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(n))
const fmtQty = (n: number) => new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(Number(n) || 0)


interface SearchableSelectOption { value: string; label: string }
interface PersonnelOption extends SearchableSelectOption { badge?: string }

function SearchableSelect({ options, value, onChange, disabled, placeholder }: {
  options: SearchableSelectOption[]
  value: string
  onChange: (val: string) => void
  disabled?: boolean
  placeholder?: string
}) {
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const searchRef = useRef<HTMLInputElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const selected = options.find(o => o.value === value)
  const filtered = query.trim()
    ? options.filter(o => o.label.toLowerCase().includes(query.toLowerCase()))
    : options

  function handleOpen() {
    if (disabled) return
    setQuery('')
    setOpen(true)
    setTimeout(() => searchRef.current?.focus(), 10)
  }

  useEffect(() => {
    if (!open) return
    function handler(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false); setQuery('')
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [open])

  return (
    <div ref={containerRef} className="flex-1 relative">
      <button type="button" disabled={disabled} onClick={handleOpen}
        className="w-full flex items-center gap-1 text-left disabled:opacity-50">
        <span className={`flex-1 text-sm truncate ${selected?.label ? 'text-slate-800' : 'text-slate-400'}`}>
          {selected?.label || placeholder}
        </span>
        <ChevronDown size={14} className={`shrink-0 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="absolute left-0 right-0 top-full mt-1 bg-white border rounded shadow z-50">
          <div className="flex items-center gap-2 px-3 py-2 border-b border-slate-100">
            <Search size={14} className="text-slate-400 shrink-0" />
            <input ref={searchRef} type="text" value={query}
              onChange={e => setQuery(e.target.value)}
              onKeyDown={e => { if (e.key === 'Escape') { setOpen(false); setQuery('') } }}
              onBlur={() => setTimeout(() => { setOpen(false); setQuery('') }, 150)}
              placeholder="Search…" className="flex-1 text-sm bg-transparent outline-none" />
          </div>
          <div className="max-h-56 overflow-y-auto">
            {filtered.length === 0 ? (
              <div className="px-3 py-2 text-sm text-slate-400">No results</div>
            ) : filtered.map(o => (
              <div key={o.value}
                onMouseDown={e => { e.preventDefault(); onChange(o.value); setQuery(''); setOpen(false) }}
                className={`px-3 py-2 hover:bg-slate-50 cursor-pointer text-sm ${o.value === value ? 'bg-blue-50 font-medium' : ''}`}>
                {o.label}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

function PersonnelSelect({ options, value, onChange, disabled, placeholder }: {
  options: PersonnelOption[]
  value: string
  onChange: (val: string) => void
  disabled?: boolean
  placeholder?: string
}) {
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const searchRef = useRef<HTMLInputElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const selected = options.find(o => o.value === value)
  const filtered = query.trim()
    ? options.filter(o =>
        o.label.toLowerCase().includes(query.toLowerCase()) ||
        String(o.badge ?? '').toLowerCase().includes(query.toLowerCase())
      )
    : options

  function handleOpen() {
    if (disabled) return
    setQuery('')
    setOpen(true)
    setTimeout(() => searchRef.current?.focus(), 10)
  }

  useEffect(() => {
    if (!open) return
    function handler(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false); setQuery('')
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [open])

  return (
    <div ref={containerRef} className="flex-1 relative">
      <button type="button" disabled={disabled} onClick={handleOpen}
        className="w-full flex items-center gap-1 text-left disabled:opacity-50">
        <span className={`flex-1 text-sm truncate ${selected?.label ? 'text-slate-800' : 'text-slate-400'}`}>
          {selected?.label || placeholder}
        </span>
        <ChevronDown size={14} className={`shrink-0 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="absolute left-0 right-0 top-full mt-1 bg-white border rounded shadow z-50">
          <div className="flex items-center gap-2 px-3 py-2 border-b border-slate-100">
            <Search size={14} className="text-slate-400 shrink-0" />
            <input ref={searchRef} type="text" value={query}
              onChange={e => setQuery(e.target.value)}
              onKeyDown={e => { if (e.key === 'Escape') { setOpen(false); setQuery('') } }}
              onBlur={() => setTimeout(() => { setOpen(false); setQuery('') }, 150)}
              placeholder="Search…" className="flex-1 text-sm bg-transparent outline-none" />
          </div>
          <div className="max-h-48 overflow-y-auto">
            {filtered.length === 0 ? (
              <div className="px-3 py-2 text-sm text-slate-400">No results</div>
            ) : filtered.map(o => (
              <div key={o.value}
                onMouseDown={e => { e.preventDefault(); onChange(o.value); setQuery(''); setOpen(false) }}
                className="px-3 py-2 hover:bg-slate-50 cursor-pointer">
                <div className="text-sm text-slate-800">{o.label}</div>
                {o.badge && <div className="text-xs text-slate-400 mt-0.5">{o.badge}</div>}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

const STATUS_STYLES: Record<string, string> = {
  OPEN: 'bg-sky-600 text-white',
  PENDING: 'bg-amber-500 text-white',
  CLOSED: 'bg-slate-400 text-white',
  VOID: 'bg-rose-600 text-white',
  DELETED: 'bg-rose-600 text-white'
}

const STATUS_ICONS: Record<string, React.ComponentType<{ size?: number }>> = {
  OPEN: ShieldCheck,
  PENDING: Edit2,
  CLOSED: X,
  VOID: X,
  DELETED: X
}

const MAX_TECHNICIANS = 5

let masterDataCache: {
  services?: any[]
  users?: any[]
  customers?: any[]
  serviceGroups?: any[]
  jobStatuses?: Array<{ id?: string | number; name: string; code: string }>
} | null = null

const vehiclesByCustomerCache = new Map<string, any[]>()

const ROLE_FILTERS: Record<string, string[]> = {
  marketer: ['MARKETER', 'ADVISOR', 'SERVICE ADVISOR', 'SA'],
}

function filterUsersByRole(users: any[], keywords: string[]): any[] {
  if (!keywords.length) return users
  return users.filter(u => {
    if (!u || u.isActive === false) return false
    const haystacks = [
      u.role,
      u.position,
      u.roleName,
      ...(Array.isArray(u.assignedRoles) ? u.assignedRoles : []),
      ...(Array.isArray(u.roles) ? u.roles.map((r: any) => typeof r === 'object' && r !== null ? (r.name ?? r.Name ?? '') : String(r ?? '')) : [])
    ].map(v => String(v ?? '').toUpperCase()).filter(Boolean)
    return keywords.some(kw => haystacks.some(h => h.includes(kw.toUpperCase())))
  })
}

function userDisplayName(u: any): string {
  return `${(u.firstName ?? u.name ?? '').trim()}${u.lastName ? ' ' + u.lastName : ''}`.trim()
}

function userBadge(u: any): string {
  return String(u.position ?? u.role ?? '').trim()
}

export default function ManageJobOrder() {
  const params = useParams<{ id: string }>()
  const navigate = useNavigate()
  const location = useLocation()
  const [searchParams] = useSearchParams()
  const id = params.id
  const isAdd = id === 'add' || (!id && location.pathname?.endsWith('/add'))
  const selectedVehicleId = searchParams.get('vehicleId')
  const { showToast } = useToast()
  const modalSearchRef = useRef<HTMLInputElement>(null)
  const showIsChanganOption = useShowIsChanganOption()

  const [form, setForm] = useState<any>({
    isChangan: false,
    isPackage: false,
    status: 'OPEN',
    referenceNo: '',
    transactionDate: new Date().toISOString().slice(0, 10),
    availmentTime: '',
    customer: '',
    customerId: '',
    vehicle: '',
    vehicleId: '',
    estimatedDays: 0,
    serviceGroup: '',
    serviceGroupId: '',
    odometer: 0,
    nextServiceReminderDays: 0,
    customerPO: '',
    serviceAdvisorId: '',
    summary: '',
    laborDiscount: 0,
    additionalDiscount: 0
  })
  const [errors, setErrors] = useState<any>({})

  const [serviceRows, setServiceRows] = useState<ServiceRow[]>([newSvcRow()])
  const [techRows, setTechRows] = useState<TechRow[]>([newTechRow()])
  const [carWashRows, setCarWashRows] = useState<TechRow[]>([newTechRow()])
  const [allServices, setAllServices] = useState<any[]>([])
  const [allUsers, setAllUsers] = useState<any[]>([])
  const [allCustomers, setAllCustomers] = useState<any[]>([])
  const [allVehicles, setAllVehicles] = useState<any[]>([])
  const [allServiceGroups, setAllServiceGroups] = useState<any[]>([])
  const [jobStatusList, setJobStatusList] = useState<Array<{ id?: string | number; name: string; code: string }>>([])
  const [rawStatusCandidates, setRawStatusCandidates] = useState<{ id?: string | number | null; code?: string | null } | null>(null)

  const [svcPage, setSvcPage] = useState(0)
  const [svcRpp, setSvcRpp] = useState(50)
  const [showBrowseModal, setShowBrowseModal] = useState(false)
  const [browseTab, setBrowseTab] = useState<'singles' | 'packages'>('singles')
  const [browseSingleSel, setBrowseSingleSel] = useState<Set<string | number>>(new Set())
  const [browsePkgSel, setBrowsePkgSel] = useState<any>(null)
  const [browseSearch, setBrowseSearch] = useState('')
  const [browsePage, setBrowsePage] = useState(0)
  const BROWSE_RPP = 12

  const [showPackageModal, setShowPackageModal] = useState(false)
  const [packagesList, setPackagesList] = useState<any[]>([])
  const [packagesLoading, setPackagesLoading] = useState(false)
  const [packageSearch, setPackageSearch] = useState('')
  const debouncedPackageSearch = useDebouncedValue(packageSearch)
  const [pkgPage, setPkgPage] = useState(1)
  const [pkgPageSize, setPkgPageSize] = useState(10)
  const [selectedPackages, setSelectedPackages] = useState<any[]>([])
  const [applyingPkgId, setApplyingPkgId] = useState<number | null>(null)
  const [saving, setSaving] = useState(false)
  const [printing, setPrinting] = useState(false)
  const [showCompleteConfirm, setShowCompleteConfirm] = useState(false)
  const [completing, setCompleting] = useState(false)
  const [linkedInvoice, setLinkedInvoice] = useState<Record<string, any> | null>(null)
  const [isEditUnlocked, setIsEditUnlocked] = useState(false)
  const [showUnlockModal, setShowUnlockModal] = useState(false)
  const [unlocking, setUnlocking] = useState(false)
  const [showDepositModal, setShowDepositModal] = useState(false)
  const canEditPrice = useCanEditPricePermission()
  const [vehicleSizeCategory, setVehicleSizeCategory] = useState<string>('')

  useEffect(() => {
    ;(async () => {
      if (masterDataCache) {
        setAllServices(masterDataCache.services ?? [])
        setAllUsers(masterDataCache.users ?? [])
        setAllCustomers(masterDataCache.customers ?? [])
        setAllServiceGroups(masterDataCache.serviceGroups ?? [])
        setJobStatusList(masterDataCache.jobStatuses ?? [])
        return
      }

      const results = await Promise.allSettled([
        managementService.getServices(),
        getUsers(),
        apiGet('/api/customers/summary'),
        getServiceGroups().catch(() => []),
        getJobStatuses().catch(() => [])
      ])

      const svcs = results[0].status === 'fulfilled' ? results[0].value : []
      const users = results[1].status === 'fulfilled' ? results[1].value : []
      const customersData = results[2].status === 'fulfilled' ? results[2].value : []
      const sgData = results[3].status === 'fulfilled' ? results[3].value : []
      const jobStatuses = results[4].status === 'fulfilled' ? results[4].value : []

      const normalizedServices = normalizeOptions(Array.isArray(svcs) ? svcs : [])
      const normalizedUsersList = normalizeUsers(Array.isArray(users) ? users : [])

      const rawCustomers: any[] = Array.isArray(customersData)
        ? customersData
        : (customersData?.items ?? customersData?.data ?? [])
      const normalizedCustomers = rawCustomers.map((c: any) => {
        const cid = c.id ?? c.customerId ?? ''
        const first = c.firstName ?? c.first_name ?? ''
        const last = c.lastName ?? c.last_name ?? ''
        const name = (first || last) ? `${first} ${last}`.trim() : (c.name ?? c.customerName ?? String(cid))
        return { ...c, id: cid, name }
      })

      const rawSG: any[] = Array.isArray(sgData) ? sgData : (sgData?.items ?? sgData?.data ?? [])
      const normalizedServiceGroups = rawSG.map((g: any) => ({ id: g.id ?? g.Id ?? '', name: g.name ?? g.Name ?? '' }))

      const mappedJobStatuses = (Array.isArray(jobStatuses) ? jobStatuses : []).map((j: any) => {
        const code = String(j.code ?? j.Code ?? j.name ?? j.Name ?? j.status ?? j.Status ?? '').toUpperCase()
        const name = j.name ?? j.Name ?? j.display ?? j.Status ?? j.status ?? code
        return { id: j.id ?? j.Id ?? '', name: String(name), code }
      })

      masterDataCache = {
        services: normalizedServices,
        users: normalizedUsersList,
        customers: normalizedCustomers,
        serviceGroups: normalizedServiceGroups,
        jobStatuses: mappedJobStatuses
      }

      setAllServices(normalizedServices)
      setAllUsers(normalizedUsersList)
      setAllCustomers(normalizedCustomers)
      setAllServiceGroups(normalizedServiceGroups)
      setJobStatusList(mappedJobStatuses)
    })()
  }, [])

  useEffect(() => {
    if (!isAdd || !selectedVehicleId || form.vehicleId) return

    const ctl = new AbortController()
    ;(async () => {
      try {
        const data: any = await fetchVehicleById(selectedVehicleId, ctl.signal)
        const src = data?.data ?? data?.vehicle ?? data
        const customerObj = src?.customer ?? src?.owner ?? null
        const first = String(customerObj?.firstName ?? customerObj?.FirstName ?? '')
        const last = String(customerObj?.lastName ?? customerObj?.LastName ?? '')
        const customerName = `${first} ${last}`.trim()
          || String(customerObj?.name ?? src?.customerName ?? src?.ownerName ?? '')
        const customerId = customerObj?.id ?? customerObj?.Id ?? src?.customerId ?? src?.customer_id ?? src?.ownerId ?? src?.owner_id ?? ''
        const plateNo = String(src?.plateNo ?? src?.plateNumber ?? src?.plate ?? '').trim()
        const makeName = String(src?.vehicleModel?.vehicleMake?.name ?? src?.vehicleModel?.vehicleMake?.Name ?? src?.vehicleMake?.name ?? src?.make ?? '').trim()
        const modelName = String(src?.vehicleModel?.name ?? src?.vehicleModel?.Name ?? src?.model ?? '').trim()
        const makeModel = [makeName, modelName].filter(Boolean).join(' ').trim()
        const vehicleLabel = plateNo ? (makeModel ? `${makeModel} (${plateNo})` : plateNo) : makeModel
        const isChangan = (
          src?.isChangan === true ||
          src?.is_changan === true ||
          Number(src?.isChangan) === 1 ||
          Number(src?.is_changan) === 1 ||
          String(src?.clientType ?? '').toUpperCase() === 'CHANGAN'
        )

        setForm((f: any) => ({
          ...f,
          isChangan,
          customer: customerName || f.customer,
          customerId: String(customerId || f.customerId || ''),
          vehicle: vehicleLabel || f.vehicle,
          vehicleId: String(src?.id ?? src?.vehicleId ?? src?.vehicle_id ?? selectedVehicleId ?? ''),
        }))
      } catch (error: any) {
        if (error?.name !== 'AbortError') {
          showToast('Failed to load selected vehicle', 'error')
        }
      }
    })()

    return () => ctl.abort()
  }, [form.vehicleId, isAdd, selectedVehicleId, showToast])

  useEffect(() => {
    if (!isAdd) return
    getNextJobOrderReferenceNo()
      .then((data: any) => {
        const refNo = String(data?.referenceNo ?? data?.ReferenceNo ?? data ?? '').trim()
        if (refNo) setForm((f: any) => ({ ...f, referenceNo: f.referenceNo || refNo }))
      })
      .catch(() => {})
  }, [isAdd])

  useEffect(() => {
    const cid = form.customerId
    if (!cid) { setAllVehicles([]); return }
    const cacheKey = String(cid)
    const cached = vehiclesByCustomerCache.get(cacheKey)
    if (cached) {
      setAllVehicles(cached)
      return
    }
    let mounted = true
    apiGet(`/api/Vehicles/by-customer/${cid}`).then(data => {
      if (!mounted) return
      const items: any[] = Array.isArray(data) ? data : (data?.items ?? data?.data ?? [])
      const normalizedVehicles = items.map((v: any) => {
        const vid = v.id ?? v.vehicleId ?? ''
        const plateNo = v.plateNo ?? v.plateNumber ?? v.plate ?? ''
        const makeName = v.vehicleModel?.vehicleMake?.name ?? v.vehicleModel?.vehicleMake?.Name ?? v.vehicleMake?.name ?? v.make ?? ''
        const modelName = v.vehicleModel?.name ?? v.vehicleModel?.Name ?? v.model ?? ''
        const makeModel = [makeName, modelName].filter(Boolean).join(' ')
        const label = plateNo ? (makeModel ? `${makeModel} (${plateNo})` : plateNo) : makeModel
        const sizeCategory = v.vehicleModel?.sizeCategory ?? v.vehicleModel?.SizeCategory ?? null
        return { id: vid, name: label, label, plateNo, sizeCategory }
      })
      vehiclesByCustomerCache.set(cacheKey, normalizedVehicles)
      setAllVehicles(normalizedVehicles)
    }).catch(() => setAllVehicles([]))
    return () => { mounted = false }
  }, [form.customerId])

  useEffect(() => {
    const v = allVehicles.find((v: any) => String(v.id) === String(form.vehicleId))
    setVehicleSizeCategory((v as any)?.sizeCategory ?? '')
  }, [form.vehicleId, allVehicles])

  useEffect(() => {
    if (isAdd || !id) return
    let mounted = true
    ;(async () => {
      try {
        const data: any = await getJobOrderById(id)
        if (!mounted || !data) return

        const vehicleObj = data.Vehicle ?? data.vehicle
        const vehicleModel = vehicleObj?.vehicleModel ?? vehicleObj?.VehicleModel
        const vehicleMake = vehicleModel?.vehicleMake ?? vehicleModel?.VehicleMake
        const makeName = String(vehicleMake?.name ?? vehicleMake?.Name ?? '').trim()
        const modelName = String(vehicleModel?.name ?? vehicleModel?.Name ?? '').trim()
        const plateNo = String(vehicleObj?.plateNo ?? vehicleObj?.PlateNo ?? '').trim()
        const makeModel = [makeName, modelName].filter(Boolean).join(' ').trim()
        const vehicleLabel = plateNo ? (makeModel ? `${makeModel} (${plateNo})` : plateNo) : makeModel

        const customerObj = data.Customer ?? data.customer
        const customerName = customerObj
          ? `${customerObj.FirstName ?? customerObj.firstName ?? ''} ${customerObj.LastName ?? customerObj.lastName ?? ''}`.trim()
          : (data.CustomerName ?? data.customerName ?? '')

        const sgObj = data.ServiceGroup ?? data.serviceGroup
        const sgName = sgObj?.name ?? sgObj?.Name ?? data.serviceGroupName ?? ''

        const candId = data.jobStatus?.id ?? data.JobStatus?.Id ?? data.jobStatusId ?? data.JobStatusId ?? null
        const candCodeOrName = String(
          data.jobStatus?.code ?? data.jobStatus?.name ?? data.JobStatus?.Code ?? data.JobStatus?.Name ?? data.status ?? data.Status ?? ''
        ).trim()
        setRawStatusCandidates({ id: candId ?? undefined, code: candCodeOrName || undefined })

        let resolvedCode: string | undefined
        if (Array.isArray(jobStatusList) && jobStatusList.length) {
          if (candId != null) {
            const byId = jobStatusList.find((s: any) => String(s.id) === String(candId))
            if (byId) resolvedCode = String(byId.code ?? byId.name ?? '')
          }
          if (!resolvedCode && candCodeOrName) {
            const cs = candCodeOrName.toUpperCase()
            const byCode = jobStatusList.find((s: any) => String(s.code).toUpperCase() === cs)
            if (byCode) resolvedCode = String(byCode.code)
            else {
              const byName = jobStatusList.find((s: any) => String(s.name).toUpperCase() === cs)
              if (byName) resolvedCode = String(byName.code)
            }
          }
        }

        const rawStatus = String(candCodeOrName || '').toUpperCase()
        const validStatus = rawStatus === 'OPEN' || rawStatus === 'CLOSED' || rawStatus === 'PENDING' ? rawStatus : 'OPEN'

        setForm((f: any) => ({
          ...f,
          status: (resolvedCode ? String(resolvedCode).toUpperCase() : validStatus),
          isChangan: data.IsChangan ?? data.isChangan ?? f.isChangan,
          isPackage: data.IsPackage ?? data.isPackage ?? f.isPackage,
          referenceNo: String(data.ReferenceNo ?? data.referenceNo ?? f.referenceNo ?? ''),
          transactionDate: String(data.TransactionDate ?? data.transactionDate ?? f.transactionDate ?? '').slice(0, 10),
          availmentTime: String(data.AvailmentTime ?? data.availmentTime ?? f.availmentTime ?? ''),
          estimatedDays: data.EstimatedDays ?? data.estimatedDays ?? f.estimatedDays,
          serviceGroup: sgName || f.serviceGroup,
          serviceGroupId: String(data.ServiceGroupId ?? data.serviceGroupId ?? f.serviceGroupId ?? ''),
          customer: customerName || f.customer,
          customerId: String(data.CustomerId ?? data.customerId ?? customerObj?.Id ?? customerObj?.id ?? f.customerId ?? ''),
          vehicle: vehicleLabel || f.vehicle,
          vehicleId: String(data.VehicleId ?? data.vehicleId ?? vehicleObj?.Id ?? vehicleObj?.id ?? f.vehicleId ?? ''),
          serviceAdvisorId: String(data.AdvisorUserId ?? data.advisorUserId ?? data.AdvisorUser?.Id ?? f.serviceAdvisorId ?? ''),
          odometer: data.Odometer ?? data.odometer ?? f.odometer,
          nextServiceReminderDays: data.NextOdometerReminder ?? data.nextOdometerReminder ?? data.nextServiceReminderDays ?? f.nextServiceReminderDays,
          customerPO: data.CustomerPO ?? data.customerPO ?? f.customerPO,
          summary: data.Summary ?? data.summary ?? f.summary,
          laborDiscount: data.LaborDiscount ?? data.laborDiscount ?? f.laborDiscount,
          additionalDiscount: data.AdditionalDiscount ?? data.additionalDiscount ?? f.additionalDiscount,
        }))

        const svcArr = data.jobOrderServices ?? data.JobOrderServices ?? data.services ?? data.Services ?? []
        const techArr = data.jobOrderTechnicians ?? data.JobOrderTechnicians ?? data.technicians ?? data.Technicians ?? []
        let parsedDetails: any = null
        const detailsRaw = data.jobOrderDetails ?? data.JobOrderDetails ?? data.details ?? data.Details
        if (!Array.isArray(svcArr) && typeof detailsRaw === 'string' && detailsRaw.trim()) {
          try { parsedDetails = JSON.parse(detailsRaw) } catch { parsedDetails = null }
        } else if (detailsRaw && typeof detailsRaw === 'object') parsedDetails = detailsRaw

        const servicesSource = Array.isArray(svcArr) && svcArr.length ? svcArr : (parsedDetails?.services ?? parsedDetails?.Services ?? [])
        const techsSource = Array.isArray(techArr) && techArr.length ? techArr : (parsedDetails?.technicians ?? parsedDetails?.Technicians ?? [])

        if (Array.isArray(servicesSource) && servicesSource.length) {
          setServiceRows(() => servicesSource.map((s: any) => {
            const sid = s.serviceId ?? s.ServiceId ?? s.service?.id ?? s.Service?.id ?? s.Service?.Id ?? s.id ?? ''
            const sname = s.serviceName ?? s.name ?? s.service?.name ?? s.Service?.name ?? s.Service?.Name ?? ''
            const rate = Number(s.rate ?? s.serviceRate ?? s.laborRate ?? s.service?.standardRate ?? s.service?.rate ?? s.Service?.standardRate ?? s.Service?.rate ?? s.standardRate ?? s.price ?? 0) || 0
            const hours = Number(s.hours ?? s.quantity ?? s.qty ?? 1) || 1
            const amount = Number(s.amount ?? s.total ?? (rate * hours)) || (rate * hours)
            const pkgId = s.packageId ?? s.PackageId ?? s.package_id ?? null
            const packageKey = pkgId != null ? String(pkgId) : undefined
            return { key: String(++_rowKey), serviceId: sid, serviceName: sname, rate, hours, amount, isPackage: !!(s.isPackage ?? s.IsPackage), isRequired: !!(s.isRequired ?? s.IsRequired), isAdditional: !!(s.isAdditional ?? s.IsAdditional), packageKey, search: sname, suggestions: [], showDrop: false }
          }))
        }

        if (Array.isArray(techsSource) && techsSource.length) {
          const techRowsMapped = techsSource.map((t: any) => {
            const uid = t.userId ?? t.UserId ?? t.technicianUserId ?? t.TechnicianUserId ?? t.technicianUser?.id ?? t.TechnicianUser?.id ?? t.id ?? ''
            const techUser = t.technicianUser ?? t.TechnicianUser ?? null
            const uname = t.userName || t.name || (techUser ? `${techUser.firstName ?? techUser.FirstName ?? ''} ${techUser.lastName ?? techUser.LastName ?? ''}`.trim() : '') || ''
            return { key: String(++_rowKey), userId: uid, userName: uname, search: uname, suggestions: [], showDrop: false }
          })
          const loadedSgName = String(sgName ?? '').trim().toLowerCase()
          if (loadedSgName.includes('car wash')) {
            setCarWashRows(() => techRowsMapped)
          } else {
            setTechRows(() => techRowsMapped)
          }
        }

        const pkgs = parsedDetails?.packages ?? parsedDetails?.Packages ?? data.packages ?? data.Packages ?? []
        if (Array.isArray(pkgs) && pkgs.length) {
          setSelectedPackages(pkgs.map((p: any) => ({ id: p.id ?? p.code ?? p.Id ?? p.Code ?? p.name ?? p.Name ?? '', name: p.name ?? p.Name ?? p.title ?? p.Title ?? '', isAdditional: !!(p.isAdditional ?? p.IsAdditional) })))
        }
      } catch (err: any) {
        showToast(err instanceof Error ? err.message : 'Failed to load job order', 'error')
      }
    })()
    return () => { mounted = false }
  }, [id, isAdd, showToast])

  useEffect(() => {
    let mounted = true

    async function loadLinkedInvoice() {
      if (isAdd || !id) {
        setLinkedInvoice(null)
        return
      }
      try {
        const invoices: any = await getInvoicesSummary()
        if (!mounted) return
        setLinkedInvoice(findLinkedWorkflowRecord(
          Array.isArray(invoices) ? invoices : [],
          id,
          ['jobOrderId', 'JobOrderId'],
        ))
      } catch {
        if (mounted) setLinkedInvoice(null)
      }
    }

    loadLinkedInvoice()
    return () => { mounted = false }
  }, [id, isAdd])

  useEffect(() => {
    if (!rawStatusCandidates || !Array.isArray(jobStatusList) || !jobStatusList.length) return
    const { id: candId, code: candCode } = rawStatusCandidates
    let resolved: any = null
    if (candId != null) resolved = jobStatusList.find(s => String(s.id) === String(candId))
    if (!resolved && candCode) {
      const cs = String(candCode).toUpperCase()
      resolved = jobStatusList.find(s => String(s.code).toUpperCase() === cs) || jobStatusList.find(s => String(s.name).toUpperCase() === cs)
    }
    if (resolved) {
      setForm((f: any) => {
        const newStatus = String(resolved.code).toUpperCase()
        if (String(f.status) === String(newStatus)) return f
        return { ...f, status: newStatus }
      })
      setRawStatusCandidates(null)
    }
  }, [jobStatusList, rawStatusCandidates])

  function updateField(key: string, value: any) {
    setForm((f: any) => ({ ...f, [key]: value }))
    setErrors((e: any) => ({ ...e, [key]: '' }))
  }

  function updateSvcRow(key: string, patch: Partial<ServiceRow>) {
    setServiceRows(rows => rows.map(r => { if (r.key !== key) return r; const u = { ...r, ...patch }; u.amount = Number(u.rate); return u }))
  }
  function searchSvc(key: string, q: string) {
    const suggestions = q.trim() ? filteredServices.filter(s => (s.name ?? '').toLowerCase().includes(q.toLowerCase())).slice(0, 10) : filteredServices.slice(0, 10)
    updateSvcRow(key, { search: q, serviceName: q, suggestions, showDrop: true })
  }
  function selectSvc(key: string, svc: any) {
    setServiceRows(rows => rows.map(r => {
      if (r.key !== key) return r
      const rate = Number(svc.standardRate ?? svc.rate ?? 0)
      return { ...r, serviceId: svc.id, serviceName: svc.name, search: svc.name, rate, hours: 1, amount: rate, suggestions: [], showDrop: false }
    }))
  }

  function updateTechRow(key: string, patch: Partial<TechRow>) {
    setTechRows(rows => rows.map(r => r.key === key ? { ...r, ...patch } : r))
  }
  function searchTech(key: string, q: string) {
    const selectedIds = new Set(techRows.filter(r => r.key !== key && r.userId).map(r => String(r.userId)))
    const pool = technicianUsers.filter(u => !selectedIds.has(String(u.id)))
    const query = q.toLowerCase()
    const suggestions = q.trim()
      ? pool.filter(u => {
          const name = String(u.name || `${u.firstName ?? ''} ${u.lastName ?? ''}`.trim()).toLowerCase()
          const badge = userBadge(u).toLowerCase()
          return name.includes(query) || badge.includes(query)
        }).slice(0, 10)
      : pool.slice(0, 10)
    updateTechRow(key, { search: q, userName: q, suggestions, showDrop: true })
  }
  function selectTech(key: string, u: any) {
    const name = `${(u.firstName ?? u.name ?? '').trim()}${u.lastName ? ' ' + u.lastName : ''}`.trim()
    updateTechRow(key, { userId: u.id, userName: name, search: name, suggestions: [], showDrop: false })
  }
  function addTechRow() {
    if (techRows.length >= MAX_TECHNICIANS) return
    setTechRows(rows => [...rows, newTechRow()])
  }

  function updateCarWashRow(key: string, patch: Partial<TechRow>) {
    setCarWashRows(rows => rows.map(r => r.key === key ? { ...r, ...patch } : r))
  }
  function searchCarWash(key: string, q: string) {
    const selectedIds = new Set(carWashRows.filter(r => r.key !== key && r.userId).map(r => String(r.userId)))
    const pool = carWasherUsers.filter(u => !selectedIds.has(String(u.id)))
    const suggestions = q.trim() ? pool.filter(x => (x.name ?? '').toLowerCase().includes(q.toLowerCase())).slice(0, 10) : pool.slice(0, 10)
    updateCarWashRow(key, { search: q, userName: q, suggestions, showDrop: true })
  }
  function selectCarWash(key: string, u: any) {
    const name = `${(u.firstName ?? u.name ?? '').trim()}${u.lastName ? ' ' + u.lastName : ''}`.trim()
    updateCarWashRow(key, { userId: u.id, userName: name, search: name, suggestions: [], showDrop: false })
  }
  function addCarWashRow() {
    if (carWashRows.length >= MAX_TECHNICIANS) return
    setCarWashRows(rows => [...rows, newTechRow()])
  }

  const subTotal = useMemo(
    () => serviceRows.reduce((s, r) => s + (r.amount || 0), 0),
    [serviceRows]
  )
  const vat = useMemo(() => showIsChanganOption ? subTotal * 0.12 : 0, [showIsChanganOption, subTotal])
  const totalDiscount = useMemo(
    () => Number(form.laborDiscount || 0) + Number(form.additionalDiscount || 0),
    [form.laborDiscount, form.additionalDiscount]
  )
  const totalAmount = useMemo(() => subTotal + vat - totalDiscount, [subTotal, vat, totalDiscount])
  const activeServiceCount = useMemo(() => serviceRows.filter(r => r.serviceId || r.serviceName).length, [serviceRows])
  const hasPackageContent = useMemo(
    () => selectedPackages.length > 0 || serviceRows.some(r => r.isPackage || !!r.packageKey),
    [selectedPackages, serviceRows]
  )

  const serviceAdvisorOptions = useMemo<PersonnelOption[]>(
    () => filterUsersByRole(allUsers, ROLE_FILTERS.marketer).map(u => ({ value: String(u.id), label: userDisplayName(u), badge: userBadge(u) || undefined })),
    [allUsers]
  )
  const technicianUsers = useMemo(
    () => filterUsersByRole(allUsers, ['TECH', 'TECHNICIAN', 'DETAILER']),
    [allUsers]
  )
  const carWasherUsers = useMemo(
    () => filterUsersByRole(allUsers, ['DETAILER', 'CAR_WASHER', 'CARWASHER', 'CAR WASHER']),
    [allUsers]
  )
  const isCarWasherGroup = useMemo(() => {
    const nameFromForm = String(form.serviceGroup ?? '').trim().toLowerCase()
    const sg = allServiceGroups.find(g => String(g.id) === String(form.serviceGroupId))
    const name = nameFromForm || String(sg?.name ?? '').trim().toLowerCase()
    return name.includes('car wash')
  }, [form.serviceGroup, form.serviceGroupId, allServiceGroups])
  const selectedTechnicianCount = useMemo(
    () => (isCarWasherGroup ? carWashRows : techRows).filter(r => r.userId).length,
    [isCarWasherGroup, carWashRows, techRows]
  )
  const SIZE_SUFFIX: Record<string, string> = { S: 'SM', M: 'MD', L: 'LG', XL: 'XL', XXL: 'XXL' }
  const ALL_SIZE_SUFFIXES = ['-SM', '-MD', '-LG', '-XL', '-XXL']
  function matchesVehicleSize(code: string): boolean {
    if (!vehicleSizeCategory) return true
    const suffix = SIZE_SUFFIX[vehicleSizeCategory]
    if (!suffix) return true
    const upper = (code ?? '').toUpperCase()
    if (upper.includes('-MO')) return false
    if (!ALL_SIZE_SUFFIXES.some(s => upper.endsWith(s))) return true
    return upper.endsWith(`-${suffix}`)
  }

  const filteredServices = useMemo(() => {
    let result = allServices
    if (form.serviceGroupId) result = result.filter(s => String(s.ServiceGroupId ?? s.serviceGroupId ?? '') === String(form.serviceGroupId))
    if (vehicleSizeCategory) result = result.filter(s => matchesVehicleSize(s.code ?? s.Code ?? ''))
    return result
  }, [allServices, form.serviceGroupId, vehicleSizeCategory])

  const statusOptions = useMemo<SearchableSelectOption[]>(
    () => (jobStatusList.length
      ? jobStatusList.map(s => ({ value: s.code, label: s.name }))
      : [{ value: 'OPEN', label: 'OPEN' }, { value: 'PENDING', label: 'PENDING' }, { value: 'CLOSED', label: 'CLOSED' }]),
    [jobStatusList]
  )

  const svcPageCount = Math.max(1, Math.ceil(serviceRows.length / svcRpp))
  const pagedSvcRows = serviceRows.slice(svcPage * svcRpp, (svcPage + 1) * svcRpp)

  async function loadPackages() {
    setPackagesLoading(true)
    try {
      const pkgs = await getPackages()
      setPackagesList(Array.isArray(pkgs) ? pkgs : [])
    } catch {
      setPackagesList([])
    } finally {
      setPackagesLoading(false)
    }
  }
  function openPackageModal() {
    setShowPackageModal(true)
    loadPackages()
    setTimeout(() => modalSearchRef.current?.focus(), 50)
  }
  useEffect(() => {
    if (!showPackageModal) return
    function onKeyDown(e: KeyboardEvent) { if (e.key === 'Escape') setShowPackageModal(false) }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [showPackageModal])

  const filteredPackages = packagesList.filter(p => {
    if (debouncedPackageSearch && !String(p.name || p.title || p.code || p.id).toLowerCase().includes(debouncedPackageSearch.toLowerCase())) return false
    if (vehicleSizeCategory && !matchesVehicleSize(p.code ?? p.Code ?? '')) return false
    return true
  })
  const totalPackages = filteredPackages.length
  const pkgPageCount = Math.max(1, Math.ceil(totalPackages / pkgPageSize))
  useEffect(() => { if (pkgPage > pkgPageCount) setPkgPage(pkgPageCount) }, [pkgPageCount, pkgPage])
  const pkgPageStart = totalPackages === 0 ? 0 : (pkgPage - 1) * pkgPageSize + 1
  const pkgPageEnd = Math.min(pkgPage * pkgPageSize, totalPackages)
  const currentPkgItems = filteredPackages.slice((pkgPage - 1) * pkgPageSize, pkgPage * pkgPageSize)

  useEffect(() => {
    setForm((f: any) => {
      if (!!f.isPackage === hasPackageContent) return f
      return { ...f, isPackage: hasPackageContent }
    })
  }, [hasPackageContent])

  function getPackageAmount(pkg: any): number {
    if (!pkg) return 0
    const tryNumber = (v: any) => { if (v == null) return null; const n = Number(v); return Number.isFinite(n) ? n : null }
    const candidates = [pkg.totalAmount, pkg.amount, pkg.price, pkg.total, pkg.listPrice, pkg.sellingPrice, pkg.unitPrice, pkg.rate, pkg.cost, pkg.value]
    for (const c of candidates) { const n = tryNumber(c); if (n != null) return n }
    const cents = tryNumber(pkg.amountInCents ?? pkg.priceInCents ?? pkg.totalInCents)
    if (cents != null) return cents / 100
    if (Array.isArray(pkg.items) || Array.isArray(pkg.components) || Array.isArray(pkg.products)) {
      const arr = pkg.items || pkg.components || pkg.products
      const sum = arr.reduce((s: any, it: any) => { const n = tryNumber(it.amount ?? it.price ?? it.total ?? it.unitPrice); return s + (n || 0) }, 0)
      if (sum > 0) return sum
    }
    return 0
  }

  const getPkgKey = (p: any) => String(p?.id ?? p?.Id ?? p?.code ?? p?.Code ?? p?.name ?? p?.Name ?? '')

  function applyPackage(pkg: any) {
    const pkgKey = getPkgKey(pkg)
    const pkgServices = Array.isArray(pkg.packageServices) ? pkg.packageServices : (Array.isArray(pkg.services) ? pkg.services : [])

    if (pkgServices.length) {
      setServiceRows(rows => {
        const base = rows.filter(r => r.serviceId || r.serviceName)
        const added = pkgServices.map((s: any) => {
          const svc = s.service ?? s
          const rate = Number(s.rate ?? svc.standardRate ?? 0)
          return { key: String(++_rowKey), serviceId: svc.id ?? s.serviceId ?? '', serviceName: svc.name ?? s.serviceName ?? '', rate, hours: 1, amount: rate, isPackage: true, isRequired: !!(s.isRequired ?? s.IsRequired), isAdditional: false, packageKey: pkgKey, search: svc.name ?? s.serviceName ?? '', suggestions: [], showDrop: false }
        })
        return base.length ? [...base, ...added] : added
      })
    }

    setSelectedPackages(prev => {
      if (pkgKey && prev.some(px => getPkgKey(px) === pkgKey)) return prev
      return [...prev, pkg]
    })
    setShowPackageModal(false)
  }

  async function handleApplyPackage(pkg: any) {
    const pkgId = pkg.id ?? pkg.Id
    setApplyingPkgId(pkgId)
    try {
      const full = await getPackage(String(pkgId))
      applyPackage(full ?? pkg)
    } catch {
      applyPackage(pkg)
    } finally {
      setApplyingPkgId(null)
    }
  }

  function handleApplyBrowseSelections() {
    if (browseTab === 'singles') {
      const toAdd = filteredServices.filter(s => browseSingleSel.has(s.id))
      if (toAdd.length === 0) return
      const existingIds = new Set(serviceRows.map(r => r.serviceId).filter(Boolean))
      const newRows = toAdd
        .filter(s => !existingIds.has(s.id))
        .map(s => {
          const rate = Number(s.standardRate ?? s.rate ?? 0)
          return { ...newSvcRow(), serviceId: s.id, serviceName: s.name, search: s.name, rate, hours: 1, amount: rate }
        })
      if (newRows.length > 0) {
        setServiceRows(rows => {
          const filled = rows.filter(r => r.serviceId || r.serviceName)
          return [...filled, ...newRows, newSvcRow()]
        })
      }
    } else if (browseTab === 'packages' && browsePkgSel) {
      handleApplyPackage(browsePkgSel)
    }
    setBrowseSingleSel(new Set())
    setBrowsePkgSel(null)
    setBrowseSearch('')
    setShowBrowseModal(false)
  }

  function removeSelectedPackage(idx: number) {
    const pkg = selectedPackages[idx]
    if (pkg) {
      const pkgKey = String(pkg.id ?? pkg.code ?? pkg.name ?? '')
      if (pkgKey) {
        setServiceRows(r => r.filter(row => row.packageKey !== pkgKey))
      }
    }
    setSelectedPackages(s => s.filter((_, i) => i !== idx))
  }

  function validate() {
    const e: any = {}
    if (!form.customerId && (!form.customer || !String(form.customer).trim())) e.customer = 'Required'
    if (form.serviceGroupId && (!form.serviceAdvisorId || !String(form.serviceAdvisorId).trim())) e.serviceAdvisorId = 'Required'
    if (form.serviceGroupId && isCarWasherGroup) {
      if (!carWashRows.some(r => r.userId && String(r.userId).trim())) e.technicians = 'Required'
    } else if (form.serviceGroupId) {
      if (!techRows.some(r => r.userId && String(r.userId).trim())) e.technicians = 'Required'
    }
    if (totalDiscount > 0 && !String(form.summary ?? '').trim()) e.summary = 'Remarks are required when any discount is greater than 0'
    setErrors(e)
    return Object.keys(e).length === 0
  }

  async function handleSave() {
    if (saving) return
    if (!validate()) { showToast('Please fill required fields', 'error'); return }
    setSaving(true)
    try {
      const resolvedJobStatus = jobStatusList.find(s => String(s.code).toUpperCase() === String(form.status).toUpperCase())
      const payload: Record<string, unknown> = {
        ...form,
        isPackage: hasPackageContent,
        advisorUserId: form.serviceAdvisorId ? Number(form.serviceAdvisorId) : undefined,
        nextOdometerReminder: form.nextServiceReminderDays !== '' && form.nextServiceReminderDays != null ? Number(form.nextServiceReminderDays) : undefined,
        createdById: isAdd && form.serviceAdvisorId ? Number(form.serviceAdvisorId) : undefined,
        updatedById: form.serviceAdvisorId ? Number(form.serviceAdvisorId) : undefined,
        jobStatusId: resolvedJobStatus?.id ? Number(resolvedJobStatus.id) : undefined,
        subTotal,
        vat12: vat,
        totalDiscount,
        totalAmount,
        services: serviceRows.filter(r => r.serviceId || r.serviceName).map(r => ({ serviceId: r.serviceId, name: r.serviceName, rate: r.rate, hours: r.hours, amount: r.amount, isPackage: r.isPackage, isRequired: r.isRequired, isAdditional: r.isAdditional, packageId: r.packageKey ? Number(r.packageKey) : undefined })),
        technicians: (isCarWasherGroup ? carWashRows : techRows).filter(r => r.userId).map(r => ({ userId: r.userId, name: r.userName })),
        packages: selectedPackages.map(p => ({ id: p.id ?? p.code, packageId: p.id ?? p.code, name: p.name ?? p.title, isAdditional: !!(p.isAdditional ?? p.IsAdditional) }))
      }
      if (isAdd) await saveJobOrder(payload)
      else await updateJobOrder(id as string, payload)
      showToast(isAdd ? 'Job Order added' : 'Job Order updated', 'success')
      navigate('/operations/job-order')
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save job order', 'error')
    } finally {
      setSaving(false)
    }
  }

  const TERMINAL_STATUSES = ['COMPLETED', 'INVOICED', 'CLOSED', 'CANCELLED', 'VOID', 'VOIDED', 'DELETED']
  const currentStatus = String(form.status || 'OPEN')
  const StatusIcon = STATUS_ICONS[currentStatus] || ShieldCheck
  const statusClass = STATUS_STYLES[currentStatus] || 'bg-slate-400 text-white'
  const linkedInvoiceId = pickWorkflowId(linkedInvoice)
  const linkedInvoiceReference = pickWorkflowReference(linkedInvoice)
  const canConvertToInvoice = !isAdd && canConvertFromStatus(currentStatus) && !linkedInvoiceId
  const isTerminal = !isAdd && TERMINAL_STATUSES.some(s => currentStatus.toUpperCase().includes(s))
  const canReopen = isTerminal && !isEditUnlocked && !unlocking
  const isLockedForEditing = isTerminal && !isEditUnlocked

  async function handlePrintJobOrder() {
    if (isAdd || printing || !id) return
    setPrinting(true)
    try {
      await openJobOrderFormPdf(id)
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to print job order form', 'error')
    } finally {
      setPrinting(false)
    }
  }

  function handleConvertToInvoice() {
    if (linkedInvoiceId) {
      navigate(`/operations/invoice/${linkedInvoiceId}`)
      return
    }
    if (!canConvertToInvoice || isAdd || !id) return
    setShowCompleteConfirm(true)
  }

  async function confirmCompleteJobOrder() {
    if (!id || completing) return

    setCompleting(true)
    try {
      const invoices: any = await getInvoicesSummary()
      const existingInvoice = findLinkedWorkflowRecord(
        Array.isArray(invoices) ? invoices : [],
        id,
        ['jobOrderId', 'JobOrderId'],
      )
      const existingInvoiceId = pickWorkflowId(existingInvoice)
      if (existingInvoiceId) {
        setLinkedInvoice(existingInvoice)
        setShowCompleteConfirm(false)
        showToast('This job order already has a linked invoice.', 'info')
        navigate(`/operations/invoice/${existingInvoiceId}`)
        return
      }

      const result: any = await completeJobOrder(id, {
        updatedById: form.serviceAdvisorId ? Number(form.serviceAdvisorId) : undefined,
      })
      const payload = result?.data ?? result?.Data ?? result
      const invoicePayload = payload?.invoice ?? payload?.Invoice ?? payload
      let newInvoiceId = extractInvoiceId(result)

      if (!newInvoiceId) {
        const refreshedJobOrder: any = await getJobOrderById(id)
        newInvoiceId = extractInvoiceId(refreshedJobOrder, false)
      }

      if (!newInvoiceId) {
        const invoices: any = await sendJson('/api/operations/invoices/summary', 'GET')
        const matchedInvoice = (Array.isArray(invoices) ? invoices : [])
          .find((item: any) => String(item?.jobOrderId ?? item?.JobOrderId ?? '') === String(id))
        newInvoiceId = matchedInvoice?.id ?? matchedInvoice?.Id
      }
      if (!newInvoiceId) {
        throw new Error('Job order was completed, but no invoice id was returned.')
      }
      setLinkedInvoice({
        id: newInvoiceId,
        invoiceNo: invoicePayload?.invoiceNo ?? invoicePayload?.InvoiceNo ?? '',
        jobOrderId: id,
      })

      setShowCompleteConfirm(false)
      showToast(
        invoicePayload?.existingInvoice || invoicePayload?.ExistingInvoice
          ? 'Job order completed and existing invoice opened'
          : 'Job order completed and invoice created',
        'success'
      )
      navigate(`/operations/invoice/${newInvoiceId}`)
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to complete job order', 'error')
    } finally {
      setCompleting(false)
    }
  }

  function handleUpdateJobOrderAccess() {
    if (!canReopen) return
    if (isEditUnlocked) {
      showToast('Editing is already enabled for this job order', 'info')
      return
    }
    setShowUnlockModal(true)
  }

  function closeUnlockModal() {
    if (unlocking) return
    setShowUnlockModal(false)
  }

  async function confirmUnlockEditing(code: string) {
    if (!/^\d{6}$/.test(code)) {
      showToast('Please enter a 6-digit code', 'error')
      return
    }

    setUnlocking(true)
    try {
      await unlockJobOrderEditing(id!, code)

      const openStatus = jobStatusList.find(s =>
        s.name.toUpperCase() === 'OPEN' || s.code.toUpperCase() === 'OPEN'
      )
      if (openStatus?.id) {
        await updateJobOrder(id!, { jobStatusId: Number(openStatus.id) })
        setForm((f: any) => ({ ...f, status: 'OPEN' }))
      }

      setIsEditUnlocked(true)
      setShowUnlockModal(false)
      showToast('Job order reopened successfully', 'success')
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to reopen job order', 'error')
    } finally {
      setUnlocking(false)
    }
  }

  return (
    <div>
      <ConfirmModal
        isOpen={showCompleteConfirm}
        title="Complete Job Order"
        message="Are you sure you want to complete this job order?"
        confirmLabel="Complete"
        cancelLabel="Cancel"
        onConfirm={confirmCompleteJobOrder}
        onCancel={() => !completing && setShowCompleteConfirm(false)}
        loading={completing}
      />
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <h2 className="text-lg font-semibold">{isAdd ? 'Add Job Order' : 'Manage Job Order'}</h2>
          <span className={`px-3 py-1 rounded-full ${statusClass} text-sm flex items-center gap-2`}>
            <StatusIcon size={14} />
            <span className="font-medium">{currentStatus}</span>
          </span>
          {form.isChangan && (
            <span className="px-3 py-1 rounded-full bg-sky-600 text-white text-sm font-medium">Changan</span>
          )}
          {isAdd && (
            <span className="px-3 py-1 rounded-full bg-amber-500 text-white text-sm flex items-center gap-2">
              <User size={14} />
              <span className="font-medium">New Job Order</span>
            </span>
          )}
        </div>
      </div>

      <div className="mt-4 flex flex-col gap-4">
        {linkedInvoiceId && (
          <LinkedTransactionNotice
            label="Completed Invoice"
            referenceNo={linkedInvoiceReference}
            hint="This job order already produced an invoice, so completing again is blocked."
            onOpen={() => navigate(`/operations/invoice/${linkedInvoiceId}`)}
          />
        )}

        <div className="bg-white rounded shadow-sm">
          <div className="rounded border overflow-hidden">
            <div className="bg-gray-100 px-4 py-2 flex items-center">
              <div className="text-sm font-medium text-slate-700">Actions</div>
            </div>
            <div className="p-4 flex flex-wrap items-center justify-between gap-3">
              {showIsChanganOption && (
                <div className="flex items-center gap-3">
                  <Toggle checked={!!form.isChangan} onChange={v => updateField('isChangan', v)} disabled={isLockedForEditing} />
                  <span className={`text-sm font-medium ${isLockedForEditing ? 'text-slate-400' : 'text-slate-600'}`}>Changan Client?</span>
                  {isLockedForEditing && (
                    <span className="px-3 py-1 rounded-full bg-amber-50 text-amber-700 text-xs font-semibold border border-amber-200">
                      Job order locked — use "Reopen" to edit
                    </span>
                  )}
                </div>
              )}
              <div className="flex flex-wrap items-center gap-2">
                {isTerminal && (
                  <button
                    onClick={handleUpdateJobOrderAccess}
                    disabled={!canReopen}
                    title="Use a one-time void code to reopen this job order for editing"
                    className={`px-4 py-2 rounded text-sm flex items-center gap-2 ${canReopen ? 'bg-bosch-blue text-white hover:opacity-90' : 'bg-bosch-blue/50 text-white cursor-not-allowed opacity-70'}`}
                  >
                    <Edit2 size={14} /> {unlocking ? 'Reopening...' : 'Reopen Job Order'}
                  </button>
                )}
                {!isAdd && !isTerminal && (
                  <button
                    onClick={() => setShowDepositModal(true)}
                    disabled={!id || !form.customerId}
                    title={form.customerId ? 'Create a deposit for this job order' : 'Job order must have a customer to create a deposit'}
                    className={`px-4 py-2 rounded text-sm flex items-center gap-2 ${id && form.customerId ? 'bg-amber-500 text-white hover:opacity-90' : 'bg-amber-200 text-amber-500 cursor-not-allowed'}`}
                  >
                    <DollarSign size={14} /> Create Deposit
                  </button>
                )}
                <button
                  onClick={handleConvertToInvoice}
                  disabled={(!canConvertToInvoice && !linkedInvoiceId) || completing}
                  title={linkedInvoiceId ? 'Open the linked invoice' : canConvertToInvoice ? 'Complete the job order and create an invoice' : 'Only OPEN job orders can be completed'}
                  className={`px-4 py-2 rounded text-sm flex items-center gap-2 ${(canConvertToInvoice || linkedInvoiceId) && !completing ? 'bg-emerald-600 text-white hover:bg-emerald-700' : 'bg-emerald-300 text-white opacity-60 cursor-not-allowed'}`}
                >
                  <UserPlus size={14} /> {linkedInvoiceId ? 'Open Invoice' : 'Complete Job Order'}
                </button>
                <button
                  onClick={handlePrintJobOrder}
                  disabled={isAdd || printing}
                  className={`px-4 py-2 rounded text-sm flex items-center gap-2 ${isAdd || printing ? 'bg-slate-200 text-slate-500 cursor-not-allowed' : 'bg-slate-200 text-slate-600 hover:bg-slate-300'}`}
                >
                  <Printer size={14} /> {printing ? 'Printing...' : 'Print Job Order Form'}
                </button>
              </div>
            </div>
          </div>
        </div>

        <fieldset disabled={isLockedForEditing} className={`flex flex-col gap-4${isLockedForEditing ? ' opacity-70' : ''}`}>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {[
            { label: 'Services', value: activeServiceCount, tone: 'bg-sky-50 text-sky-700 border-sky-100', icon: Wrench },
            { label: 'Technicians', value: selectedTechnicianCount, tone: 'bg-violet-50 text-violet-700 border-violet-100', icon: User },
            { label: 'Job Order Total', value: fmt(totalAmount), tone: 'bg-amber-50 text-amber-700 border-amber-100', icon: DollarSign }
          ].map(card => (
            <div key={card.label} className={`rounded border px-4 py-3 ${card.tone}`}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-medium uppercase tracking-wide">{card.label}</div>
                  <div className="mt-1 text-lg font-semibold">{card.value}</div>
                </div>
                <div className="shrink-0 rounded bg-white/70 p-2">
                  <card.icon size={16} />
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="bg-white rounded shadow-sm">
          <div className="rounded border">
            <div className="bg-gray-100 px-4 py-2 flex items-center rounded-t border-b">
              <div className="text-sm font-medium text-slate-700">Job Order Information</div>
            </div>
            <div className="p-4 grid grid-cols-1 gap-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700">Status</label>
                  <div className="mt-2 flex items-center gap-2 bg-slate-50 border rounded px-3 py-2">
                    <ShieldCheck className="text-slate-400 shrink-0" size={16} />
                    <span className="flex-1 text-sm text-slate-600">{currentStatus}</span>
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700">Reference No.</label>
                  <div className="mt-2 flex items-center gap-2 bg-slate-50 border rounded px-3 py-2">
                    <Hash className="text-slate-400 shrink-0" size={16} />
                    <input value={form.referenceNo} readOnly className="w-full bg-transparent outline-none text-sm text-slate-500 cursor-default" />
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700">Transaction Date</label>
                  <div className="mt-2 flex items-center gap-2 bg-white border rounded px-3 py-2">
                    <Calendar className="text-slate-400 shrink-0" size={16} />
                    <input type="date" value={form.transactionDate} onChange={e => updateField('transactionDate', e.target.value)} className="w-full bg-transparent outline-none text-sm" />
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700">Availment Time</label>
                  <div className="mt-2 flex items-center gap-2 bg-white border rounded px-3 py-2">
                    <Calendar className="text-slate-400 shrink-0" size={16} />
                    <input type="time" value={form.availmentTime} onChange={e => updateField('availmentTime', e.target.value)} className="w-full bg-transparent outline-none text-sm" />
                  </div>
                </div>
              </div>

              {showIsChanganOption && (
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-slate-700">Estimated Days</label>
                    <div className="mt-2 flex items-center gap-2 bg-white border rounded px-3 py-2">
                      <Hash className="text-slate-400 shrink-0" size={16} />
                      <input type="number" value={form.estimatedDays} onChange={e => updateField('estimatedDays', Number(e.target.value))} className="w-full bg-transparent outline-none text-sm" />
                    </div>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700">Odometer</label>
                    <div className="mt-2 flex items-center gap-2 bg-white border rounded px-3 py-2">
                      <Hash className="text-slate-400 shrink-0" size={16} />
                      <input type="number" value={form.odometer} onChange={e => updateField('odometer', Number(e.target.value))} className="w-full bg-transparent outline-none text-sm" />
                    </div>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700">Next Service Reminder (Days)</label>
                    <div className="mt-2 flex items-center gap-2 bg-white border rounded px-3 py-2">
                      <Calendar className="text-slate-400 shrink-0" size={16} />
                      <input type="number" value={form.nextServiceReminderDays} onChange={e => updateField('nextServiceReminderDays', Number(e.target.value))} className="w-full bg-transparent outline-none text-sm" />
                    </div>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700">Customer PO</label>
                    <div className="mt-2 flex items-center gap-2 bg-white border rounded px-3 py-2">
                      <Hash className="text-slate-400 shrink-0" size={16} />
                      <input value={form.customerPO} onChange={e => updateField('customerPO', e.target.value)} className="w-full bg-transparent outline-none text-sm" />
                    </div>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700">Customer <span className="text-rose-600">*</span></label>
                  <div className="mt-2 flex items-center gap-2 bg-white border rounded px-3 py-2">
                    <Tag className="text-slate-400 shrink-0" size={16} />
                    <SearchableSelect
                      options={allCustomers.map(c => ({ value: String(c.id), label: c.name }))}
                      value={String(form.customerId ?? '')}
                      onChange={cid => {
                        const sel = allCustomers.find(c => String(c.id) === cid)
                        updateField('customerId', sel ? sel.id : cid)
                        updateField('customer', sel ? sel.name : '')
                        updateField('vehicleId', '')
                        updateField('vehicle', '')
                      }}
                      placeholder="Search customer..."
                    />
                  </div>
                  {errors.customer && <div className="text-rose-600 text-sm mt-1">{errors.customer}</div>}
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700">Vehicle</label>
                  <div className="mt-2 flex items-center gap-2 bg-white border rounded px-3 py-2">
                    <Tag className="text-slate-400 shrink-0" size={16} />
                    <SearchableSelect
                      options={allVehicles.map(v => ({ value: String(v.id), label: v.label ?? v.name ?? '' }))}
                      value={String(form.vehicleId ?? '')}
                      onChange={vid => {
                        const sel = allVehicles.find(v => String(v.id) === vid)
                        updateField('vehicleId', sel ? sel.id : vid)
                        updateField('vehicle', sel ? (sel.label ?? sel.name ?? '') : '')
                      }}
                      disabled={!form.customerId}
                      placeholder={form.customerId ? 'Search vehicle...' : 'Select a customer first'}
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700">Service Group</label>
                  <div className="mt-2 flex items-center gap-2 bg-white border rounded px-3 py-2">
                    <Tag className="text-slate-400 shrink-0" size={16} />
                    <SearchableSelect
                      options={allServiceGroups.map(g => ({ value: String(g.id), label: g.name }))}
                      value={String(form.serviceGroupId ?? '')}
                      onChange={gid => {
                        const sel = allServiceGroups.find(g => String(g.id) === gid)
                        updateField('serviceGroupId', sel ? sel.id : gid)
                        updateField('serviceGroup', sel ? sel.name : '')
                      }}
                      placeholder="Search service group..."
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {selectedPackages.length > 0 && (
          <div className="bg-white rounded shadow-sm">
            <div className="rounded border overflow-hidden">
              <div className="bg-gray-100 px-4 py-2 flex items-center justify-between gap-3">
                <div className="text-sm font-medium text-slate-700">Selected Packages</div>
                <div className="text-xs text-slate-500">{selectedPackages.length} applied</div>
              </div>
              <div className="p-4 flex flex-wrap gap-2">
                {selectedPackages.map((sp: any, i: number) => (
                  <div key={i} className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500 text-white text-sm">
                    <Box className="w-4 h-4" />
                    <span className="font-medium truncate max-w-[220px]">{sp.name ?? sp.title ?? sp.code ?? sp.id}</span>
                    <button onClick={() => removeSelectedPackage(i)} className="ml-1 w-5 h-5 rounded-full bg-white text-amber-500 flex items-center justify-center">
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        <div className="bg-white rounded shadow-sm">
          <div className="rounded border">
            <div className="bg-gray-100 px-4 py-2 flex items-center justify-between rounded-t">
              <div className="text-sm font-medium text-slate-700">Services / Labor</div>
              {!isLockedForEditing && form.serviceGroupId && (
                <button
                  onClick={() => { setShowBrowseModal(true); loadPackages() }}
                  className="inline-flex items-center gap-2 px-3 py-1.5 bg-sky-600 text-white rounded text-xs font-medium hover:bg-sky-700"
                >
                  <Search size={12} /> Browse Services &amp; Packages
                </button>
              )}
            </div>
            <div className="p-4">
              <table className="w-full table-fixed text-sm">
                <thead>
                  <tr className="border-b text-slate-600 text-left">
                    <th className="pb-2 font-medium pr-3 w-1/2">Service Name</th>
                    <th className="pb-2 font-medium pr-3">Amount</th>
                    <th className="pb-2 font-medium pr-3 text-center w-16">Pkg</th>
                    <th className="pb-2 font-medium pr-3 text-center w-24">Required</th>
                    <th className="pb-2 w-8"></th>
                  </tr>
                </thead>
                <tbody>
                  {pagedSvcRows.map(row => (
                    <tr key={row.key} className="border-b last:border-b-0">
                      <td className="py-2 pr-3 align-middle">
                        <div className="flex items-center gap-2 border rounded px-3 py-2 bg-slate-50 border-slate-200">
                          <span className="min-w-0 flex-1 text-sm text-slate-700 truncate">{row.serviceName || <span className="text-slate-400 italic">No service selected</span>}</span>
                          {row.isAdditional && <span className="shrink-0 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700 ring-1 ring-amber-200">Additional</span>}
                        </div>
                      </td>
                      <td className="py-2 pr-3">
                        <div className={`relative flex items-center gap-2 border rounded px-3 py-2 ${canEditPrice ? 'bg-white' : 'bg-slate-50 border-slate-200'}`}>
                          <CurrencyInput value={row.rate} onChange={v => updateSvcRow(row.key, { rate: v })} disabled={!canEditPrice} className={`min-w-0 flex-1 bg-transparent outline-none text-sm disabled:cursor-not-allowed disabled:text-slate-400 ${!canEditPrice ? 'pr-14' : ''}`} />
                          {!canEditPrice && <PriceEditLockedBadge className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2" />}
                        </div>
                      </td>
                      <td className="py-2 pr-3 text-center">
                        <Toggle checked={row.isPackage} onChange={v => updateSvcRow(row.key, { isPackage: v })} />
                      </td>
                      <td className="py-2 pr-3 text-center">
                        <Toggle checked={row.isRequired} onChange={v => updateSvcRow(row.key, { isRequired: v })} />
                      </td>
                      <td className="py-2">
                        <button onClick={() => { setServiceRows(r => r.filter(x => x.key !== row.key)); setSvcPage(0) }} className="p-1.5 rounded bg-rose-500 text-white hover:bg-rose-600">
                          <Trash2 size={14} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="flex flex-wrap items-center justify-between gap-2 mt-3 pt-2 border-t text-xs text-slate-600">
                <div className="flex items-center gap-2">
                  <span>Rows per page:</span>
                  <select value={svcRpp} onChange={e => { setSvcRpp(Number(e.target.value)); setSvcPage(0) }} className="border rounded px-1.5 py-1 text-xs bg-white">
                    <option value={10}>10</option><option value={20}>20</option><option value={50}>50</option>
                  </select>
                  <span>{serviceRows.length === 0 ? '0' : `${svcPage * svcRpp + 1}–${Math.min((svcPage + 1) * svcRpp, serviceRows.length)}`} of {serviceRows.length}</span>
                </div>
                <div className="flex items-center gap-1">
                  <button onClick={() => setSvcPage(0)} disabled={svcPage === 0} className="p-1 rounded hover:bg-slate-100 disabled:opacity-40"><ChevronsLeft size={14} /></button>
                  <button onClick={() => setSvcPage(p => Math.max(0, p - 1))} disabled={svcPage === 0} className="p-1 rounded hover:bg-slate-100 disabled:opacity-40"><ChevronLeft size={14} /></button>
                  <button onClick={() => setSvcPage(p => Math.min(svcPageCount - 1, p + 1))} disabled={svcPage >= svcPageCount - 1} className="p-1 rounded hover:bg-slate-100 disabled:opacity-40"><ChevronRight size={14} /></button>
                  <button onClick={() => setSvcPage(svcPageCount - 1)} disabled={svcPage >= svcPageCount - 1} className="p-1 rounded hover:bg-slate-100 disabled:opacity-40"><ChevronsRight size={14} /></button>
                </div>
              </div>

            </div>
          </div>
        </div>

        {form.serviceGroupId && <div className="bg-white rounded shadow-sm">
          <div className="rounded border">
            <div className="bg-gray-100 px-4 py-2 flex items-center rounded-t border-b">
              <div className="text-sm font-medium text-slate-700">Service Personnel</div>
            </div>
            <div className="p-4 grid grid-cols-1 gap-4">
              <div className="flex flex-col gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700">Marketer <span className="text-rose-600">*</span></label>
                  <div className={`mt-2 flex items-center gap-2 bg-white border rounded px-3 py-2 ${errors.serviceAdvisorId ? 'border-rose-500' : ''}`}>
                    <User className="text-slate-400 shrink-0" size={16} />
                    <PersonnelSelect
                      options={serviceAdvisorOptions}
                      value={String(form.serviceAdvisorId ?? '')}
                      onChange={id => {
                        const sel = allUsers.find(u => String(u.id) === id)
                        updateField('serviceAdvisorId', sel ? sel.id : id)
                      }}
                      placeholder="Search marketer..."
                    />
                  </div>
                  {errors.serviceAdvisorId && <div className="text-rose-600 text-sm mt-1">{errors.serviceAdvisorId}</div>}
                </div>

                {/* Detailer — hidden when service group is Car Washer */}
                {!isCarWasherGroup && (
                  <div>
                    <label className="block text-sm font-medium text-slate-700">Detailer <span className="text-rose-600">*</span> <span className="text-xs text-slate-500 font-normal">(Max {MAX_TECHNICIANS})</span></label>
                    <div className="mt-2 flex flex-col gap-2">
                      {techRows.map(row => (
                        <div key={row.key} className="relative flex items-center gap-2 border rounded px-3 py-2 bg-white">
                          <Wrench className="text-slate-400 shrink-0" size={14} />
                          <div className="flex-1 relative">
                            <input
                              value={row.search}
                              onChange={e => searchTech(row.key, e.target.value)}
                              onFocus={() => {
                                const selectedIds = new Set(techRows.filter(r => r.key !== row.key && r.userId).map(r => String(r.userId)))
                                const pool = technicianUsers.filter(u => !selectedIds.has(String(u.id)))
                                const s = row.search.trim() ? pool.filter(x => (x.name ?? '').toLowerCase().includes(row.search.toLowerCase())).slice(0, 10) : pool.slice(0, 10)
                                updateTechRow(row.key, { suggestions: s, showDrop: true })
                              }}
                              onBlur={() => setTimeout(() => updateTechRow(row.key, { showDrop: false }), 150)}
                              placeholder="Select detailer..."
                              className="w-full bg-transparent outline-none text-sm"
                            />
                            {row.showDrop && row.suggestions.length > 0 && (
                              <div className="absolute z-50 left-0 right-0 top-full mt-0.5 bg-white border rounded shadow-lg max-h-48 overflow-y-auto" onMouseDown={e => e.preventDefault()}>
                                {row.suggestions.map((u: any) => (
                                  <div key={u.id} onClick={() => selectTech(row.key, u)} className="px-3 py-2 hover:bg-slate-50 cursor-pointer">
                                    <div className="text-sm text-slate-800">{userDisplayName(u)}</div>
                                    {userBadge(u) && <div className="text-xs text-slate-400 mt-0.5">{userBadge(u)}</div>}
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                          <button onClick={() => setTechRows(r => r.filter(x => x.key !== row.key))} className="p-1.5 rounded bg-rose-500 text-white hover:bg-rose-600">
                            <Trash2 size={14} />
                          </button>
                        </div>
                      ))}
                    </div>
                    <div className="flex justify-end mt-2">
                      <button
                        onClick={addTechRow}
                        disabled={techRows.length >= MAX_TECHNICIANS}
                        className={`inline-flex items-center gap-2 px-4 py-2 bg-emerald-600 text-white rounded hover:bg-emerald-700 text-sm font-medium ${techRows.length >= MAX_TECHNICIANS ? 'opacity-50 cursor-not-allowed hover:bg-emerald-600' : ''}`}
                      >
                        <Plus size={14} /> Add Detailer
                      </button>
                    </div>
                    {errors.technicians && <div className="text-rose-600 text-sm mt-1">{errors.technicians}</div>}
                  </div>
                )}

                {/* Car Washer — hidden when service group is NOT Car Washer */}
                {isCarWasherGroup && (
                  <div>
                    <label className="block text-sm font-medium text-slate-700">Car Washer <span className="text-rose-600">*</span> <span className="text-xs text-slate-500 font-normal">(Max {MAX_TECHNICIANS})</span></label>
                    <div className="mt-2 flex flex-col gap-2">
                      {carWashRows.map(row => (
                        <div key={row.key} className="relative flex items-center gap-2 border rounded px-3 py-2 bg-white">
                          <Wrench className="text-slate-400 shrink-0" size={14} />
                          <div className="flex-1 relative">
                            <input
                              value={row.search}
                              onChange={e => searchCarWash(row.key, e.target.value)}
                              onFocus={() => {
                                const selectedIds = new Set(carWashRows.filter(r => r.key !== row.key && r.userId).map(r => String(r.userId)))
                                const pool = carWasherUsers.filter(u => !selectedIds.has(String(u.id)))
                                const s = row.search.trim() ? pool.filter(x => (x.name ?? '').toLowerCase().includes(row.search.toLowerCase())).slice(0, 10) : pool.slice(0, 10)
                                updateCarWashRow(row.key, { suggestions: s, showDrop: true })
                              }}
                              onBlur={() => setTimeout(() => updateCarWashRow(row.key, { showDrop: false }), 150)}
                              placeholder="Select car washer..."
                              className="w-full bg-transparent outline-none text-sm"
                            />
                            {row.showDrop && row.suggestions.length > 0 && (
                              <div className="absolute z-50 left-0 right-0 top-full mt-0.5 bg-white border rounded shadow-lg max-h-48 overflow-y-auto" onMouseDown={e => e.preventDefault()}>
                                {row.suggestions.map((u: any) => (
                                  <div key={u.id} onClick={() => selectCarWash(row.key, u)} className="px-3 py-2 hover:bg-slate-50 cursor-pointer">
                                    <div className="text-sm text-slate-800">{userDisplayName(u)}</div>
                                    {userBadge(u) && <div className="text-xs text-slate-400 mt-0.5">{userBadge(u)}</div>}
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                          <button onClick={() => setCarWashRows(r => r.filter(x => x.key !== row.key))} className="p-1.5 rounded bg-rose-500 text-white hover:bg-rose-600">
                            <Trash2 size={14} />
                          </button>
                        </div>
                      ))}
                    </div>
                    <div className="flex justify-end mt-2">
                      <button
                        onClick={addCarWashRow}
                        disabled={carWashRows.length >= MAX_TECHNICIANS}
                        className={`inline-flex items-center gap-2 px-4 py-2 bg-emerald-600 text-white rounded hover:bg-emerald-700 text-sm font-medium ${carWashRows.length >= MAX_TECHNICIANS ? 'opacity-50 cursor-not-allowed hover:bg-emerald-600' : ''}`}
                      >
                        <Plus size={14} /> Add Car Washer
                      </button>
                    </div>
                    {errors.technicians && <div className="text-rose-600 text-sm mt-1">{errors.technicians}</div>}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>}

        <div className="bg-white rounded shadow-sm">
          <div className="rounded border overflow-hidden">
            <div className="bg-gray-100 px-4 py-2 flex items-center">
              <div className="text-sm font-medium text-slate-700">Summary</div>
            </div>
            <div className="p-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 items-stretch">
                <div className="rounded border bg-slate-50 p-4 flex flex-col h-full">
                  <label className="block text-sm font-medium text-slate-700">Remarks {totalDiscount > 0 && <span className="text-rose-600">*</span>}</label>
                  <div className={`mt-2 bg-white border rounded flex-1 flex flex-col min-h-[216px] ${errors.summary ? 'border-rose-400' : ''}`}>
                    <textarea value={form.summary} onChange={e => updateField('summary', e.target.value)} placeholder={totalDiscount > 0 ? 'Required when discount is applied' : 'Optional remarks'} className="w-full flex-1 p-3 bg-transparent outline-none text-sm resize-none" />
                  </div>
                  {errors.summary && <div className="text-rose-600 text-sm mt-1">{errors.summary}</div>}
                </div>
                <div className="rounded border bg-slate-50 p-4 flex flex-col gap-4 justify-center h-full">
                  {([
                    { label: 'Sub Total', req: true, value: fmt(subTotal) },
                    ...(showIsChanganOption ? [{ label: 'VAT (12%)', req: true, value: fmt(vat) }] : []),
                    { label: 'Service Discount', req: true, field: 'laborDiscount' },
                    { label: 'Additional Discount', req: true, field: 'additionalDiscount' },
                    { label: 'Total Amount', req: true, value: fmt(totalAmount) }
                  ] as Array<{ label: string; req: boolean; value?: string; field?: 'laborDiscount' | 'additionalDiscount' }>).map(({ label, req, value, field }) => (
                    <div key={label} className="flex items-center gap-4">
                      <span className="text-sm font-medium text-slate-700 w-36 shrink-0">{label} {req && <span className="text-rose-600">*</span>}</span>
                      <div className={`flex-1 flex items-center gap-2 border rounded px-3 py-2 ${label === 'Total Amount' ? 'bg-sky-50 border-sky-100' : 'bg-white'}`}>
                        <DollarSign className="text-slate-400 shrink-0" size={16} />
                        {field ? (
                          <CurrencyInput value={Number(form[field]) || 0} onChange={v => updateField(field, v)} className="w-full bg-transparent outline-none text-sm" />
                        ) : (
                          <input value={value} readOnly className={`w-full bg-transparent outline-none cursor-not-allowed ${label === 'Total Amount' ? 'text-base font-semibold text-sky-900' : 'text-sm text-slate-500'}`} />
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-4 flex justify-end gap-3 pb-4">
          <button onClick={() => navigate(-1)} className="px-4 py-2 border rounded bg-white text-slate-700 hover:bg-slate-50 text-sm">Cancel</button>
          <button onClick={handleSave} disabled={saving} className={`px-4 py-2 bg-bosch-blue text-white rounded text-sm ${saving ? 'opacity-70 cursor-not-allowed' : 'hover:opacity-90'}`}>
            {saving ? 'Saving...' : 'Save'}
          </button>
        </div>
        </fieldset>
      </div>

      <DepositModal
        isOpen={showDepositModal}
        jobOrderId={id ?? ''}
        customerId={form.customerId}
        isChangan={form.isChangan}
        grandTotal={totalAmount}
        onClose={() => setShowDepositModal(false)}
        onSaved={() => setShowDepositModal(false)}
      />

      <PinVerificationModal
        isOpen={showUnlockModal}
        title="Reopen Job Order"
        description="Enter a valid one-time 6-digit void code to reopen this job order for editing. The code expires automatically and cannot be used again."
        label="Void Code"
        digitAriaLabelPrefix="Code digit"
        confirmLabel="Reopen Job Order"
        cancelLabel="Cancel"
        loading={unlocking}
        onConfirm={confirmUnlockEditing}
        onCancel={closeUnlockModal}
      />

      {showBrowseModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center" role="dialog" aria-modal="true" aria-labelledby="browse-modal-title">
          <div className="absolute inset-0 bg-black/40" onClick={() => setShowBrowseModal(false)} />
          <div className="relative z-10 w-full max-w-4xl bg-white rounded shadow-lg overflow-hidden flex flex-col">
            <div className="bg-gray-100 px-4 py-3 flex items-center justify-between gap-3 border-b shrink-0">
              <div className="flex items-center gap-2 shrink-0">
                <Wrench size={16} className="text-slate-700" />
                <div id="browse-modal-title" className="text-sm font-medium text-slate-700">Browse Services &amp; Packages</div>
              </div>
              <div className="flex items-center gap-2 flex-1 justify-end">
                <div className="flex items-center gap-2 bg-white border rounded px-3 py-1.5 w-64">
                  <Search className="text-slate-400 shrink-0" size={14} />
                  <input
                    value={browseSearch}
                    onChange={e => { setBrowseSearch(e.target.value); setBrowsePage(0) }}
                    placeholder="Search..."
                    className="w-full bg-transparent outline-none text-sm"
                  />
                  {browseSearch && (
                    <button onClick={() => setBrowseSearch('')} className="text-slate-400 hover:text-slate-600 shrink-0"><X size={12} /></button>
                  )}
                </div>
                <button onClick={() => { setShowBrowseModal(false); setBrowseSearch('') }} className="p-1.5 rounded bg-rose-500 text-white hover:bg-rose-600"><X size={14} /></button>
              </div>
            </div>

            <div className="flex border-b bg-white shrink-0">
              <button
                onClick={() => { setBrowseTab('singles'); setBrowsePkgSel(null); setBrowsePage(0) }}
                className={`px-5 py-2.5 text-sm font-medium border-b-2 transition-colors ${browseTab === 'singles' ? 'border-sky-600 text-sky-700' : 'border-transparent text-slate-500 hover:text-slate-700'}`}
              >
                Individual Services
              </button>
              <button
                onClick={() => { setBrowseTab('packages'); setBrowseSingleSel(new Set()); setBrowsePage(0) }}
                className={`px-5 py-2.5 text-sm font-medium border-b-2 transition-colors ${browseTab === 'packages' ? 'border-sky-600 text-sky-700' : 'border-transparent text-slate-500 hover:text-slate-700'}`}
              >
                Packages
              </button>
            </div>

            <div className="p-4 overflow-y-auto max-h-[60vh]">
              {browseTab === 'singles' && (() => {
                const q = browseSearch.toLowerCase()
                const filtered = q ? filteredServices.filter((s: any) => String(s.name ?? '').toLowerCase().includes(q)) : filteredServices
                const pageCount = Math.ceil(filtered.length / BROWSE_RPP)
                const paged = filtered.slice(browsePage * BROWSE_RPP, (browsePage + 1) * BROWSE_RPP)
                return filtered.length === 0 ? (
                  <div className="text-center py-10 text-sm text-slate-400">{browseSearch ? 'No services match your search.' : 'No services available.'}</div>
                ) : (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      {paged.map((s: any) => {
                        const selected = browseSingleSel.has(s.id)
                        const alreadyAdded = serviceRows.some(r => r.serviceId === s.id)
                        return (
                          <div
                            key={s.id}
                            onClick={() => {
                              if (alreadyAdded) return
                              setBrowseSingleSel(prev => {
                                const next = new Set(prev)
                                if (next.has(s.id)) next.delete(s.id); else next.add(s.id)
                                return next
                              })
                            }}
                            className={`rounded border p-3 cursor-pointer transition-all select-none ${alreadyAdded ? 'opacity-50 cursor-not-allowed bg-slate-50 border-slate-200' : selected ? 'border-sky-500 bg-sky-50 ring-1 ring-sky-400' : 'border-slate-200 bg-white hover:border-sky-300 hover:bg-sky-50/40'}`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="text-sm font-medium text-slate-800 truncate">{s.name}</div>
                                {s.description && <div className="mt-0.5 text-[11px] text-slate-400 leading-tight line-clamp-2">{s.description}</div>}
                                <div className="mt-1 text-xs text-slate-500 tabular-nums">{fmt(Number(s.standardRate ?? s.rate ?? 0))} / {Number(s.standardHours ?? 1)} hr{Number(s.standardHours ?? 1) !== 1 ? 's' : ''}</div>
                              </div>
                              <div className={`shrink-0 mt-0.5 w-4 h-4 rounded border flex items-center justify-center ${selected ? 'bg-sky-600 border-sky-600' : 'border-slate-300 bg-white'}`}>
                                {selected && <Check size={10} className="text-white" />}
                              </div>
                            </div>
                            {alreadyAdded && <div className="mt-1.5 text-[11px] text-slate-400 font-medium">Already added</div>}
                          </div>
                        )
                      })}
                    </div>
                    {pageCount > 1 && (
                      <div className="flex items-center justify-center gap-1 mt-4">
                        <button onClick={() => setBrowsePage(0)} disabled={browsePage === 0} className="p-1 rounded hover:bg-slate-100 disabled:opacity-40"><ChevronsLeft size={14} /></button>
                        <button onClick={() => setBrowsePage(p => Math.max(0, p - 1))} disabled={browsePage === 0} className="p-1 rounded hover:bg-slate-100 disabled:opacity-40"><ChevronLeft size={14} /></button>
                        <span className="text-xs text-slate-500 px-2">Page {browsePage + 1} of {pageCount}</span>
                        <button onClick={() => setBrowsePage(p => Math.min(pageCount - 1, p + 1))} disabled={browsePage >= pageCount - 1} className="p-1 rounded hover:bg-slate-100 disabled:opacity-40"><ChevronRight size={14} /></button>
                        <button onClick={() => setBrowsePage(pageCount - 1)} disabled={browsePage >= pageCount - 1} className="p-1 rounded hover:bg-slate-100 disabled:opacity-40"><ChevronsRight size={14} /></button>
                      </div>
                    )}
                  </>
                )
              })()}

              {browseTab === 'packages' && (() => {
                if (packagesLoading) return <div className="text-center py-10 text-sm text-slate-400">Loading packages...</div>
                const q = browseSearch.toLowerCase()
                const filtered = q ? filteredPackages.filter((p: any) => String(p.name ?? p.title ?? p.code ?? '').toLowerCase().includes(q)) : filteredPackages
                const pageCount = Math.ceil(filtered.length / BROWSE_RPP)
                const paged = filtered.slice(browsePage * BROWSE_RPP, (browsePage + 1) * BROWSE_RPP)
                return filtered.length === 0 ? (
                  <div className="text-center py-10 text-sm text-slate-400">{browseSearch ? 'No packages match your search.' : 'No packages available.'}</div>
                ) : (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {paged.map((p: any, i: number) => {
                        const pKey = getPkgKey(p)
                        const isApplied = selectedPackages.some(sp => getPkgKey(sp) === pKey)
                        const selected = browsePkgSel && getPkgKey(browsePkgSel) === pKey
                        return (
                          <div
                            key={i}
                            onClick={() => { if (!isApplied) setBrowsePkgSel(selected ? null : p) }}
                            className={`rounded border p-3 cursor-pointer transition-all select-none ${isApplied ? 'opacity-50 cursor-not-allowed bg-slate-50 border-slate-200' : selected ? 'border-sky-500 bg-sky-50 ring-1 ring-sky-400' : 'border-slate-200 bg-white hover:border-sky-300 hover:bg-sky-50/40'}`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="text-xs text-slate-400 font-mono">{p.code ?? p.id}</div>
                                <div className="text-sm font-medium text-slate-800 truncate">{p.name ?? p.title}</div>
                                {(p.summary ?? p.description ?? p.subtitle) && <div className="mt-0.5 text-[11px] text-slate-400 leading-tight line-clamp-2">{p.summary ?? p.description ?? p.subtitle}</div>}
                                <div className="mt-1 text-xs text-slate-500 tabular-nums">{fmt(getPackageAmount(p))}</div>
                              </div>
                              <div className={`shrink-0 mt-0.5 w-4 h-4 rounded-full border flex items-center justify-center ${selected ? 'bg-sky-600 border-sky-600' : 'border-slate-300 bg-white'}`}>
                                {selected && <Check size={10} className="text-white" />}
                              </div>
                            </div>
                            {isApplied && <div className="mt-1.5 text-[11px] text-emerald-600 font-medium">Already applied</div>}
                          </div>
                        )
                      })}
                    </div>
                    {pageCount > 1 && (
                      <div className="flex items-center justify-center gap-1 mt-4">
                        <button onClick={() => setBrowsePage(0)} disabled={browsePage === 0} className="p-1 rounded hover:bg-slate-100 disabled:opacity-40"><ChevronsLeft size={14} /></button>
                        <button onClick={() => setBrowsePage(p => Math.max(0, p - 1))} disabled={browsePage === 0} className="p-1 rounded hover:bg-slate-100 disabled:opacity-40"><ChevronLeft size={14} /></button>
                        <span className="text-xs text-slate-500 px-2">Page {browsePage + 1} of {pageCount}</span>
                        <button onClick={() => setBrowsePage(p => Math.min(pageCount - 1, p + 1))} disabled={browsePage >= pageCount - 1} className="p-1 rounded hover:bg-slate-100 disabled:opacity-40"><ChevronRight size={14} /></button>
                        <button onClick={() => setBrowsePage(pageCount - 1)} disabled={browsePage >= pageCount - 1} className="p-1 rounded hover:bg-slate-100 disabled:opacity-40"><ChevronsRight size={14} /></button>
                      </div>
                    )}
                  </>
                )
              })()}
            </div>

            <div className="border-t px-4 py-3 flex items-center justify-between gap-3 bg-white shrink-0">
              <div className="text-xs text-slate-500">
                {browseTab === 'singles'
                  ? browseSingleSel.size > 0 ? `${browseSingleSel.size} service${browseSingleSel.size !== 1 ? 's' : ''} selected` : 'Click services to select'
                  : browsePkgSel ? `Package "${browsePkgSel.name ?? browsePkgSel.title}" selected` : 'Click a package to select'}
              </div>
              <div className="flex items-center gap-2">
                <button onClick={() => setShowBrowseModal(false)} className="px-4 py-2 border rounded bg-white text-slate-700 hover:bg-slate-50 text-sm">Cancel</button>
                <button
                  onClick={handleApplyBrowseSelections}
                  disabled={browseTab === 'singles' ? browseSingleSel.size === 0 : !browsePkgSel}
                  className="px-4 py-2 bg-sky-600 text-white rounded text-sm hover:bg-sky-700 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Add to Job Order
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {showPackageModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center" role="dialog" aria-modal="true" aria-labelledby="package-modal-title">
          <div className="absolute inset-0 bg-black/40" onClick={() => setShowPackageModal(false)} />
          <div className="relative z-10 w-full max-w-3xl bg-white rounded shadow-lg overflow-hidden">
            <div className="bg-gray-100 px-4 py-2 flex items-center justify-between border-b">
              <div className="flex items-center gap-2">
                <Box size={16} className="text-slate-700" />
                <div id="package-modal-title" className="text-sm font-medium text-slate-700">Select Package</div>
              </div>
              <div className="flex items-center gap-2">
                <div className="flex items-center gap-2 bg-white border rounded px-3 py-1.5">
                  <Search className="text-slate-400" size={14} />
                  <input ref={modalSearchRef} value={packageSearch} onChange={e => { setPackageSearch(e.target.value); setPkgPage(1) }} placeholder="Search packages..." className="w-56 bg-transparent outline-none text-sm" />
                </div>
                {packageSearch && (
                  <button onClick={() => { setPackageSearch(''); setPkgPage(1) }} className="px-2 py-1 rounded bg-slate-100 text-slate-700 text-xs">Clear</button>
                )}
                <button onClick={() => setShowPackageModal(false)} className="p-1.5 rounded bg-rose-500 text-white hover:bg-rose-600"><X size={14} /></button>
              </div>
            </div>

            <div className="p-4">
              {packagesLoading ? (
                <div className="text-center py-8 text-sm text-slate-500">Loading packages...</div>
              ) : (
                <>
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b text-slate-600 text-left">
                        <th className="pb-2 font-medium pr-3">Code</th>
                        <th className="pb-2 font-medium pr-3">Name</th>
                        <th className="pb-2 font-medium pr-3 text-right">Amount</th>
                        <th className="pb-2 w-28"></th>
                      </tr>
                    </thead>
                    <tbody>
                      {currentPkgItems.map((p, i) => {
                        const pKey = getPkgKey(p)
                        const isApplied = selectedPackages.some(sp => getPkgKey(sp) === pKey)
                        const isLoading = applyingPkgId === (p.id ?? p.Id)
                        return (
                          <tr key={i} className="border-b last:border-b-0">
                            <td className="py-2 pr-3 text-slate-700">{p.code ?? p.id}</td>
                            <td className="py-2 pr-3 text-slate-700">{p.name ?? p.title}</td>
                            <td className="py-2 pr-3 text-right text-slate-700">{fmt(getPackageAmount(p))}</td>
                            <td className="py-2 text-right">
                              <button
                                onClick={() => !isApplied && handleApplyPackage(p)}
                                disabled={isLoading || isApplied}
                                className={`inline-flex items-center gap-1 px-3 py-1.5 rounded ${isApplied ? 'bg-slate-300 text-slate-700' : 'bg-emerald-600 text-white hover:bg-emerald-700'} text-xs font-medium disabled:opacity-60 disabled:cursor-not-allowed`}
                              >
                                <Check size={12} />
                                {isLoading ? 'Loading...' : (isApplied ? 'Applied' : 'Apply')}
                              </button>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>

                  <div className="flex flex-wrap items-center justify-between gap-2 mt-3 pt-2 border-t text-xs text-slate-600">
                    <div className="flex items-center gap-2">
                      <span>Rows per page:</span>
                      <select value={pkgPageSize} onChange={e => { setPkgPageSize(Number(e.target.value)); setPkgPage(1) }} className="border rounded px-1.5 py-1 text-xs bg-white">
                        <option value={10}>10</option><option value={25}>25</option><option value={50}>50</option><option value={100}>100</option>
                      </select>
                      <span>{pkgPageStart}–{pkgPageEnd} of {totalPackages}</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <button onClick={() => setPkgPage(1)} disabled={pkgPage <= 1} className="p-1 rounded hover:bg-slate-100 disabled:opacity-40"><ChevronsLeft size={14} /></button>
                      <button onClick={() => setPkgPage(p => Math.max(1, p - 1))} disabled={pkgPage <= 1} className="p-1 rounded hover:bg-slate-100 disabled:opacity-40"><ChevronLeft size={14} /></button>
                      <button onClick={() => setPkgPage(p => Math.min(pkgPageCount, p + 1))} disabled={pkgPage >= pkgPageCount} className="p-1 rounded hover:bg-slate-100 disabled:opacity-40"><ChevronRight size={14} /></button>
                      <button onClick={() => setPkgPage(pkgPageCount)} disabled={pkgPage >= pkgPageCount} className="p-1 rounded hover:bg-slate-100 disabled:opacity-40"><ChevronsRight size={14} /></button>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
