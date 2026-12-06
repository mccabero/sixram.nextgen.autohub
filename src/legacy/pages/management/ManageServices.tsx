// @ts-nocheck
import React, { useState, useEffect, useLayoutEffect, useRef } from 'react'
import { useParams, useNavigate, useLocation } from 'react-router-dom'
import { Wrench, Code2, Search, Hash, X, Trash2, Plus, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react'
import { createPortal } from 'react-dom'
import { useToast } from '../../contexts/toast'
import managementService from '../../services/managementService'
import configService from '../../services/configService'
import { useAuth } from '../../auth/useAuth'
import getCurrentUserId from '../../auth/getCurrentUserId'
import PriceEditLockedBadge from '../../components/rbac/PriceEditLockedBadge'
import ServiceJobOrderTable from '../../components/tables/ServiceJobOrderTable'
import { useCanEditPricePermission } from '../../hooks/useCanEditPricePermission'

function CurrencyInput({ value, onChange, className, disabled }: { value: number; onChange: (v: number) => void; className?: string; disabled?: boolean }) {
  const [focused, setFocused] = useState(false)
  const [inputVal, setInputVal] = useState('')
  function handleFocus() { if (disabled) return; setFocused(true); setInputVal(value === 0 ? '' : String(value)) }
  function handleChange(e: React.ChangeEvent<HTMLInputElement>) { if (disabled) return; setInputVal(e.target.value) }
  function handleBlur() { if (disabled) return; setFocused(false); onChange(parseFloat(inputVal.replace(/,/g, '')) || 0) }
  const display = focused ? inputVal : new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value)
  return <input value={display} onFocus={handleFocus} onChange={handleChange} onBlur={handleBlur} disabled={disabled} className={className} />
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

function FloatingDropdown({ anchorEl, open, children }: { anchorEl: HTMLElement | null; open: boolean; children: React.ReactNode }) {
  const [style, setStyle] = useState<React.CSSProperties | null>(null)

  useLayoutEffect(() => {
    if (!open || !anchorEl) { setStyle(null); return }
    const updatePosition = () => {
      const rect = anchorEl.getBoundingClientRect()
      const availableHeight = Math.max(160, window.innerHeight - rect.bottom - 12)
      setStyle({ position: 'fixed', top: rect.bottom + 2, left: rect.left, width: rect.width, maxHeight: Math.min(320, availableHeight), zIndex: 9999 })
    }
    updatePosition()
    window.addEventListener('resize', updatePosition)
    window.addEventListener('scroll', updatePosition, true)
    return () => { window.removeEventListener('resize', updatePosition); window.removeEventListener('scroll', updatePosition, true) }
  }, [open, anchorEl])

  if (!open || !style) return null
  return createPortal(
    <div style={style} className="bg-white border rounded shadow-lg overflow-y-auto">{children}</div>,
    document.body
  )
}

interface ProductRow { key: string; productId: string | number; productName: string; price: number; qty: number; amount: number; search: string; suggestions: any[]; showDrop: boolean; stockOnHand?: number; stockStatus?: string; lowStockThreshold?: number; unitOfMeasureName?: string; partNo?: string }

let _prodKey = 0
const newProdRow = (): ProductRow => ({ key: String(++_prodKey), productId: '', productName: '', price: 0, qty: 1, amount: 0, search: '', suggestions: [], showDrop: false })
const fmt = (n: number) => new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(n))
const fmtQty = (n: number) => new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(Number(n) || 0)
const optionMatches = (item: any, q: string, keys: string[]) => keys.some(k => String(item?.[k] ?? '').toLowerCase().includes(q))
function stockOnHandOf(product: any) { return Number(product?.stockOnHand ?? product?.StockOnHand ?? 0) || 0 }
function productStockFields(product: any) {
  return {
    stockOnHand: stockOnHandOf(product),
    stockStatus: String(product?.stockStatus ?? product?.StockStatus ?? ''),
    lowStockThreshold: Number(product?.lowStockThreshold ?? product?.LowStockThreshold ?? product?.reorderLevel ?? product?.ReorderLevel ?? 5),
    unitOfMeasureName: String(product?.unitOfMeasure?.name ?? product?.UnitOfMeasure?.Name ?? product?.unitOfMeasureName ?? product?.UnitOfMeasureName ?? ''),
    partNo: String(product?.partNo ?? product?.PartNo ?? ''),
  }
}
function stockStatusForQuantity(available: number, threshold?: number, fallback?: string) {
  if (available <= 0) return 'Out of Stock'
  if (available <= Number(threshold ?? 5)) return 'Low Stock'
  return fallback && !/out|low/i.test(fallback) ? fallback : 'In Stock'
}
function StockBadge({ status }: { status?: string }) {
  const normalized = String(status ?? '').toLowerCase()
  const classes = normalized.includes('out') ? 'bg-rose-50 text-rose-700 ring-rose-200' : normalized.includes('low') ? 'bg-amber-50 text-amber-700 ring-amber-200' : 'bg-emerald-50 text-emerald-700 ring-emerald-200'
  return <span className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ${classes}`}>{status || 'In Stock'}</span>
}
function StockAvailabilityPill({ available, unit, status, threshold }: { available: number; unit?: string; status?: string; threshold?: number }) {
  const tone = available <= 0 ? 'border-rose-200 bg-rose-50 text-rose-800' : 'border-slate-200 bg-slate-50 text-slate-700'
  const unitLabel = unit || 'units'
  return (
    <div className={`inline-flex max-w-full flex-wrap items-center gap-x-2 gap-y-1 rounded-2xl border px-2.5 py-1.5 text-xs ${tone}`}>
      <span className="shrink-0 text-[11px] uppercase tracking-wide text-slate-400">Stock</span>
      <span className="shrink-0 font-semibold tabular-nums text-slate-900">{fmtQty(available)}</span>
      <span className="shrink-0 text-slate-500">{unitLabel}</span>
      <StockBadge status={stockStatusForQuantity(available, threshold, status)} />
    </div>
  )
}
const productMeta = (prod: any) => [
  prod?.partNo ?? prod?.PartNo,
  `Price ${fmt(Number(prod?.sellingPrice ?? prod?.price ?? 0))}`,
  `Stock ${fmtQty(stockOnHandOf(prod))}`,
].filter(Boolean).join(' | ')

const TABS = ['General Information', 'Transaction']

export default function ManageServices() {
  const params = useParams()
  const navigate = useNavigate()
  const id = params.id
  const location = useLocation()
  const isAdd = id === 'add' || (!id && location.pathname?.endsWith('/add'))
  const { showToast } = useToast()
  const { user } = useAuth()
  const currentUserId = getCurrentUserId(user)
  const canEditPrice = useCanEditPricePermission()

  const [form, setForm] = useState<any>({ name: '', code: '', description: '', serviceGroupId: '', serviceCategoryId: '', standardRate: 0, standardHours: 0 })
  const [errors, setErrors] = useState<any>({})
  const [groups, setGroups] = useState<any[]>([])
  const [categories, setCategories] = useState<any[]>([])
  const [groupSearch, setGroupSearch] = useState('')
  const [groupSuggestions, setGroupSuggestions] = useState<any[]>([])
  const [groupShowDrop, setGroupShowDrop] = useState(false)
  const [catSearch, setCatSearch] = useState('')
  const [catSuggestions, setCatSuggestions] = useState<any[]>([])
  const [catShowDrop, setCatShowDrop] = useState(false)
  const [activeTab, setActiveTab] = useState(0)
  const [loadingService, setLoadingService] = useState(false)
  const [loadServiceError, setLoadServiceError] = useState(false)
  const [productRows, setProductRows] = useState<ProductRow[]>([newProdRow()])
  const [allProducts, setAllProducts] = useState<any[]>([])
  const [prodPage, setProdPage] = useState(0)
  const [prodRpp, setProdRpp] = useState(50)
  const productAnchorRefs = useRef<Record<string, HTMLDivElement | null>>({})

  useEffect(() => {
    ;(async () => {
      const [g, c, prods] = await Promise.all([configService.getServiceGroups(), configService.getServiceCategories(), managementService.getProducts()])
      setGroups(normalizeOptions(Array.isArray(g) ? g : []))
      setCategories(normalizeOptions(Array.isArray(c) ? c : []))
      setAllProducts(normalizeOptions(Array.isArray(prods) ? prods : []))
    })()
  }, [])

  useEffect(() => {
    if (!id || isAdd) return
    let cancelled = false
    setLoadingService(true)
    setLoadServiceError(false)
    ;(async () => {
      const data: any = await managementService.getService(id as string)
      if (cancelled) return
      setLoadingService(false)
      if (!data) {
        setLoadServiceError(true)
        showToast('Error loading Service', 'error')
        return
      }
      const serviceGroupId = data.serviceGroup?.id ?? data.serviceGroupId ?? ''
      const serviceCategoryId = data.serviceCategory?.id ?? data.serviceCategoryId ?? ''
      setForm({ name: data.name ?? '', code: data.code ?? '', description: data.description ?? '', serviceGroupId, serviceCategoryId, standardRate: data.standardRate ?? 0, standardHours: data.standardHours ?? 0 })
      setGroupSearch(data.serviceGroup?.name ?? '')
      setCatSearch(data.serviceCategory?.name ?? '')
      const svcProducts = Array.isArray(data.serviceProducts) && data.serviceProducts.length ? data.serviceProducts : []
      setProductRows(svcProducts.length
        ? svcProducts.map((p: any) => {
          const prod = p.product ?? p
          const pid = prod.id ?? p.productId ?? ''
          const pr = Number(p.price ?? prod.sellingPrice ?? 0)
          const q = Number(p.qty ?? 1)
          return { key: String(++_prodKey), productId: pid, productName: prod.name ?? prod.displayName ?? p.productName ?? '', price: pr, qty: q, amount: pr * q, search: prod.name ?? prod.displayName ?? p.productName ?? '', suggestions: [], showDrop: false, ...productStockFields(prod) }
        })
        : [newProdRow()])
    })()
    return () => { cancelled = true }
  }, [id, isAdd, showToast])

  function updateField(key: string, value: any) { setForm((f: any) => ({ ...f, [key]: value })); setErrors((e: any) => ({ ...e, [key]: '' })) }

  function onGroupSearch(q: string) {
    setGroupSearch(q)
    updateField('serviceGroupId', '')
    const filtered = q.trim() ? groups.filter(g => (g.name ?? '').toLowerCase().includes(q.toLowerCase())).slice(0, 10) : groups.slice(0, 10)
    setGroupSuggestions(filtered)
    setGroupShowDrop(true)
  }
  function selectGroup(g: any) { setGroupSearch(g.name ?? ''); updateField('serviceGroupId', g.id); setGroupSuggestions([]); setGroupShowDrop(false) }
  function clearGroup() { setGroupSearch(''); updateField('serviceGroupId', ''); setGroupSuggestions([]); setGroupShowDrop(false) }

  function onCatSearch(q: string) {
    setCatSearch(q)
    updateField('serviceCategoryId', '')
    const filtered = q.trim() ? categories.filter(c => (c.name ?? '').toLowerCase().includes(q.toLowerCase())).slice(0, 10) : categories.slice(0, 10)
    setCatSuggestions(filtered)
    setCatShowDrop(true)
  }
  function selectCat(c: any) { setCatSearch(c.name ?? ''); updateField('serviceCategoryId', c.id); setCatSuggestions([]); setCatShowDrop(false) }
  function clearCat() { setCatSearch(''); updateField('serviceCategoryId', ''); setCatSuggestions([]); setCatShowDrop(false) }

  function updateProdRow(key: string, patch: Partial<ProductRow>, markDirty = true) {
    setProductRows(rows => rows.map(r => { if (r.key !== key) return r; const u = { ...r, ...patch }; u.amount = Number(u.price) * Number(u.qty); return u }))
  }
  function searchProd(key: string, q: string) {
    const query = q.toLowerCase()
    const suggestions = q.trim() ? allProducts.filter(p => optionMatches(p, query, ['name', 'displayName', 'code', 'partNo', 'description'])).slice(0, 10) : allProducts.slice(0, 10)
    updateProdRow(key, { productId: '', search: q, productName: q, suggestions, showDrop: true, stockOnHand: undefined, stockStatus: '', lowStockThreshold: undefined, unitOfMeasureName: '', partNo: '' })
  }
  function selectProd(key: string, prod: any) {
    setProductRows(rows => rows.map(r => { if (r.key !== key) return r; const price = Number(prod.sellingPrice ?? prod.price ?? 0); return { ...r, productId: prod.id, productName: prod.displayName || prod.name, search: prod.displayName || prod.name, price, qty: r.qty || 1, amount: price * (r.qty || 1), suggestions: [], showDrop: false, ...productStockFields(prod) } }))
  }

  function validate() {
    const e: any = {}
    if (!form.name || !String(form.name).trim()) e.name = 'Required'
    if (!form.code || !String(form.code).trim()) e.code = 'Required'
    if (!form.serviceGroupId) e.serviceGroupId = 'Required'
    if (!form.serviceCategoryId) e.serviceCategoryId = 'Required'
    setErrors(e)
    return Object.keys(e).length === 0
  }

  async function handleSave() {
    if (!validate()) { showToast('Please fill required fields', 'error'); return }
    try {
      const body: any = {
        name: form.name,
        code: form.code,
        description: form.description || null,
        serviceGroupId: form.serviceGroupId || null,
        serviceCategoryId: form.serviceCategoryId || null,
        standardRate: Number(form.standardRate) || 0,
        standardHours: Number(form.standardHours) || 0,
        serviceProducts: productRows.filter(r => r.productId).map(r => ({ productId: r.productId, price: r.price, qty: r.qty, amount: r.amount })),
      }
      if (isAdd && typeof currentUserId === 'number') body.createdById = currentUserId
      if (!isAdd && typeof currentUserId === 'number') body.updatedById = currentUserId
      if (isAdd) await managementService.createService(body)
      else await managementService.updateService(id as string, body)
      showToast(isAdd ? 'Service added' : 'Service updated', 'success')
      navigate('/management/services')
    } catch { showToast('Error saving Service', 'error') }
  }

  const prodPageCount = Math.max(1, Math.ceil(productRows.length / prodRpp))
  const pagedProdRows = productRows.slice(prodPage * prodRpp, (prodPage + 1) * prodRpp)
  const productTotal = productRows.reduce((sum, row) => sum + row.amount, 0)

  return (
    <div>
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">{isAdd ? 'Add Service' : 'Manage Service'}</h2>
      </div>

      <div className="mt-4">
        <div className="border-b border-slate-200">
          <nav className="flex -mb-px space-x-2">
            {(isAdd ? [TABS[0]] : TABS).map((tab, index) => (
              <button
                key={tab}
                onClick={() => setActiveTab(index)}
                className={`px-4 py-2 ${activeTab === index ? 'border-b-2 border-bosch-blue text-bosch-blue' : 'text-slate-600 hover:text-bosch-blue'}`}
              >
                {tab}
              </button>
            ))}
          </nav>
        </div>

        <div className="mt-6">
          {activeTab === 0 && (
            <div className="p-4 bg-white rounded shadow-sm">
              {loadServiceError && (
                <div className="mb-4 rounded border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
                  Failed to load service data. Please refresh and try again.
                </div>
              )}
              <div className="rounded border overflow-hidden">
                  <div className="bg-gray-100 px-4 py-2 flex items-center justify-between">
                    <div className="text-sm font-medium text-slate-700">Service Information</div>
                    {loadingService && <span className="text-xs text-slate-400">Loading…</span>}
                  </div>

                <div className="p-4 grid grid-cols-1 gap-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-slate-700">Service Name <span className="text-rose-600">*</span></label>
                      <div className="mt-2 flex items-center gap-2 bg-white border rounded px-3 py-2">
                        <Wrench className="text-slate-400 shrink-0" size={16} />
                        <input
                          placeholder="Service Name"
                          value={form.name}
                          onChange={e => updateField('name', e.target.value)}
                          className="w-full bg-transparent outline-none text-sm"
                        />
                        {form.name && <button type="button" onClick={() => updateField('name', '')} className="text-slate-400 hover:text-slate-600 shrink-0"><X size={14} /></button>}
                      </div>
                      {errors.name && <div className="text-rose-600 text-sm mt-1">{errors.name}</div>}
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-slate-700">Service Code <span className="text-rose-600">*</span></label>
                      <div className="mt-2 flex items-center gap-2 bg-white border rounded px-3 py-2">
                        <Code2 className="text-slate-400 shrink-0" size={16} />
                        <input
                          placeholder="Service Code"
                          value={form.code}
                          onChange={e => updateField('code', e.target.value)}
                          className="w-full bg-transparent outline-none text-sm"
                        />
                        {form.code && <button type="button" onClick={() => updateField('code', '')} className="text-slate-400 hover:text-slate-600 shrink-0"><X size={14} /></button>}
                      </div>
                      {errors.code && <div className="text-rose-600 text-sm mt-1">{errors.code}</div>}
                    </div>

                    <div className="relative">
                      <label className="block text-sm font-medium text-slate-700">Service Group <span className="text-rose-600">*</span></label>
                      <div className="mt-2 flex items-center gap-2 bg-white border rounded px-3 py-2">
                        <Search className="text-slate-400 shrink-0" size={16} />
                        <input
                          placeholder="Search group..."
                          value={groupSearch}
                          onChange={e => onGroupSearch(e.target.value)}
                          onFocus={() => { const filtered = groupSearch.trim() ? groups.filter(g => (g.name ?? '').toLowerCase().includes(groupSearch.toLowerCase())).slice(0, 10) : groups.slice(0, 10); setGroupSuggestions(filtered); setGroupShowDrop(true) }}
                          onBlur={() => setTimeout(() => setGroupShowDrop(false), 150)}
                          className="w-full bg-transparent outline-none text-sm"
                        />
                        {groupSearch && <button type="button" onMouseDown={e => { e.preventDefault(); clearGroup() }} className="text-slate-400 hover:text-slate-600 shrink-0"><X size={14} /></button>}
                      </div>
                      {errors.serviceGroupId && <div className="text-rose-600 text-sm mt-1">{errors.serviceGroupId}</div>}
                      {groupShowDrop && groupSuggestions.length > 0 && (
                        <div className="absolute z-20 left-0 right-0 top-full mt-0.5 bg-white border rounded shadow-lg max-h-48 overflow-y-auto" onMouseDown={e => e.preventDefault()}>
                          {groupSuggestions.map((g: any) => (
                            <div key={g.id} onClick={() => selectGroup(g)} className="px-3 py-2 hover:bg-slate-50 cursor-pointer text-sm">{g.name}</div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="relative">
                      <label className="block text-sm font-medium text-slate-700">Service Category <span className="text-rose-600">*</span></label>
                      <div className="mt-2 flex items-center gap-2 bg-white border rounded px-3 py-2">
                        <Search className="text-slate-400 shrink-0" size={16} />
                        <input
                          placeholder="Search category..."
                          value={catSearch}
                          onChange={e => onCatSearch(e.target.value)}
                          onFocus={() => { const filtered = catSearch.trim() ? categories.filter(c => (c.name ?? '').toLowerCase().includes(catSearch.toLowerCase())).slice(0, 10) : categories.slice(0, 10); setCatSuggestions(filtered); setCatShowDrop(true) }}
                          onBlur={() => setTimeout(() => setCatShowDrop(false), 150)}
                          className="w-full bg-transparent outline-none text-sm"
                        />
                        {catSearch && <button type="button" onMouseDown={e => { e.preventDefault(); clearCat() }} className="text-slate-400 hover:text-slate-600 shrink-0"><X size={14} /></button>}
                      </div>
                      {errors.serviceCategoryId && <div className="text-rose-600 text-sm mt-1">{errors.serviceCategoryId}</div>}
                      {catShowDrop && catSuggestions.length > 0 && (
                        <div className="absolute z-20 left-0 right-0 top-full mt-0.5 bg-white border rounded shadow-lg max-h-48 overflow-y-auto" onMouseDown={e => e.preventDefault()}>
                          {catSuggestions.map((c: any) => (
                            <div key={c.id} onClick={() => selectCat(c)} className="px-3 py-2 hover:bg-slate-50 cursor-pointer text-sm">{c.name}</div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-slate-700">Standard Rate</label>
                      <div className={`relative mt-2 flex items-center gap-2 border rounded px-3 py-2 ${canEditPrice ? 'bg-white' : 'bg-slate-50 border-slate-200'}`}>
                        <Hash className="text-slate-400 shrink-0" size={16} />
                        <CurrencyInput value={Number(form.standardRate)} onChange={v => updateField('standardRate', v)} disabled={!canEditPrice} className={`min-w-0 flex-1 bg-transparent outline-none text-sm disabled:cursor-not-allowed disabled:text-slate-400 ${!canEditPrice ? 'pr-14' : ''}`} />
                        {!canEditPrice && <PriceEditLockedBadge className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2" />}
                      </div>
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-slate-700">Standard Hours</label>
                      <div className="mt-2 flex items-center gap-2 bg-white border rounded px-3 py-2">
                        <Hash className="text-slate-400 shrink-0" size={16} />
                        <input type="number" step="0.01" value={form.standardHours} onChange={e => updateField('standardHours', e.target.value)} className="w-full bg-transparent outline-none text-sm" />
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-slate-700">Description</label>
                    <textarea
                      rows={3}
                      placeholder="Short description shown to customers..."
                      value={form.description}
                      onChange={e => updateField('description', e.target.value)}
                      className="mt-2 w-full border rounded px-3 py-2 text-sm outline-none resize-none focus:border-bosch-blue"
                    />
                  </div>

                </div>
              </div>

              {/* Products / Materials */}
              <div className="mt-4 rounded border">
                <div className="bg-gray-100 px-4 py-2 flex flex-wrap items-center justify-between gap-2 rounded-t">
                  <div className="text-sm font-medium text-slate-700">Products / Materials</div>
                  <div className="text-xs text-slate-500">{productRows.length} rows | Total {fmt(productTotal)}</div>
                </div>
                <div className="p-4">
                  <div className="overflow-x-auto">
                    <table className="min-w-[900px] w-full table-fixed text-sm">
                      <thead className="sticky top-0 z-10 bg-white">
                        <tr className="border-b text-slate-600 text-left">
                          <th className="pb-2 font-medium pr-3 w-12 text-center">#</th>
                          <th className="pb-2 font-medium pr-3 w-1/2">Product Name</th>
                          <th className="pb-2 font-medium pr-3 text-right whitespace-nowrap w-40">Price</th>
                          <th className="pb-2 font-medium pr-3 text-right whitespace-nowrap w-24">Qty</th>
                          <th className="pb-2 font-medium pr-3 whitespace-nowrap w-56">Stock</th>
                          <th className="pb-2 font-medium pr-3 text-right whitespace-nowrap w-36">Amount</th>
                          <th className="pb-2 w-10"></th>
                        </tr>
                      </thead>
                      <tbody>
                        {pagedProdRows.map((row, index) => (
                          <tr key={row.key} className="border-b last:border-b-0 hover:bg-slate-50/70">
                            <td className="py-2 pr-3 text-center align-middle text-xs text-slate-400">{prodPage * prodRpp + index + 1}</td>
                            <td className="py-2 pr-3 align-middle">
                              <div className="relative" ref={node => { productAnchorRefs.current[row.key] = node }}>
                                <div className="flex items-center gap-2 border rounded px-3 py-2 bg-white">
                                  <Search className="text-slate-400 shrink-0" size={14} />
                                  <input
                                    value={row.search}
                                    onChange={e => searchProd(row.key, e.target.value)}
                                    onFocus={() => { const q = row.search.toLowerCase(); const s = row.search.trim() ? allProducts.filter(x => optionMatches(x, q, ['name', 'displayName', 'code', 'partNo', 'description'])).slice(0, 10) : allProducts.slice(0, 10); updateProdRow(row.key, { suggestions: s, showDrop: true }, false) }}
                                    onBlur={() => setTimeout(() => updateProdRow(row.key, { showDrop: false }, false), 150)}
                                    placeholder="Search product..."
                                    className="w-full bg-transparent outline-none text-sm"
                                  />
                                </div>
                                <FloatingDropdown anchorEl={productAnchorRefs.current[row.key] ?? null} open={row.showDrop && row.suggestions.length > 0}>
                                  <div onMouseDown={e => e.preventDefault()}>
                                    {row.suggestions.map((p: any) => {
                                      const available = stockOnHandOf(p)
                                      const hasStockWarning = available <= 0
                                      return (
                                        <div key={p.id} onClick={() => selectProd(row.key, p)} className={`cursor-pointer px-3 py-2 text-sm hover:bg-slate-50 ${hasStockWarning ? 'bg-amber-50/60 text-slate-700' : 'text-slate-700'}`}>
                                          <div className="flex items-center justify-between gap-3">
                                            <div className="min-w-0">
                                              <div className="truncate font-medium">{p.displayName || p.name}</div>
                                              <div className="mt-0.5 truncate text-xs text-slate-500">{productMeta(p)}</div>
                                            </div>
                                            <span className={`shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-xs ${hasStockWarning ? 'bg-amber-100 text-amber-700' : 'bg-slate-100 text-slate-600'}`}>{fmtQty(available)} on hand</span>
                                          </div>
                                        </div>
                                      )
                                    })}
                                  </div>
                                </FloatingDropdown>
                              </div>
                            </td>
                            <td className="py-2 pr-3 align-middle">
                              <div className={`relative flex items-center gap-2 border rounded px-3 py-2 ${canEditPrice ? 'bg-white' : 'bg-slate-50 border-slate-200'}`}>
                                <CurrencyInput value={row.price} onChange={v => updateProdRow(row.key, { price: v })} disabled={!canEditPrice} className={`min-w-0 flex-1 bg-transparent outline-none text-sm text-right tabular-nums disabled:cursor-not-allowed disabled:text-slate-400 ${!canEditPrice ? 'pr-20' : ''}`} />
                                {!canEditPrice && <PriceEditLockedBadge className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" />}
                              </div>
                            </td>
                            <td className="py-2 pr-3 align-middle">
                              <div className="border rounded px-3 py-2 bg-white">
                                <input type="number" step="1" min="1" value={row.qty} onChange={e => updateProdRow(row.key, { qty: Number(e.target.value) })} className="w-full bg-transparent outline-none text-sm text-right tabular-nums" />
                              </div>
                            </td>
                            <td className="py-2 pr-3 align-middle">
                              {row.productId
                                ? <StockAvailabilityPill available={Number(row.stockOnHand ?? 0)} unit={row.unitOfMeasureName} status={row.stockStatus} threshold={row.lowStockThreshold} />
                                : <span className="inline-flex whitespace-nowrap rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-400">Select product</span>
                              }
                            </td>
                            <td className="py-2 pr-3 align-middle">
                              <div className="border rounded px-3 py-2 bg-gray-50">
                                <input value={fmt(row.amount)} readOnly className="w-full bg-transparent outline-none text-sm text-right text-slate-500 cursor-not-allowed tabular-nums" />
                              </div>
                            </td>
                            <td className="py-2 align-middle">
                              <button onClick={() => { setProductRows(r => r.filter(x => x.key !== row.key)); setProdPage(0) }} title="Remove product" className="p-1.5 rounded bg-rose-500 text-white hover:bg-rose-600">
                                <Trash2 size={14} />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 mt-3 pt-2 border-t text-xs text-slate-600">
                    <div className="flex items-center gap-2">
                      <span>Rows per page:</span>
                      <select value={prodRpp} onChange={e => { setProdRpp(Number(e.target.value)); setProdPage(0) }} className="border rounded px-1.5 py-1 text-xs bg-white">
                        <option value={10}>10</option><option value={20}>20</option><option value={50}>50</option>
                      </select>
                      <span>{productRows.length === 0 ? '0' : `${prodPage * prodRpp + 1}-${Math.min((prodPage + 1) * prodRpp, productRows.length)}`} of {productRows.length}</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <button onClick={() => setProdPage(0)} disabled={prodPage === 0} className="p-1 rounded hover:bg-slate-100 disabled:opacity-40"><ChevronsLeft size={14} /></button>
                      <button onClick={() => setProdPage(p => Math.max(0, p - 1))} disabled={prodPage === 0} className="p-1 rounded hover:bg-slate-100 disabled:opacity-40"><ChevronLeft size={14} /></button>
                      <button onClick={() => setProdPage(p => Math.min(prodPageCount - 1, p + 1))} disabled={prodPage >= prodPageCount - 1} className="p-1 rounded hover:bg-slate-100 disabled:opacity-40"><ChevronRight size={14} /></button>
                      <button onClick={() => setProdPage(prodPageCount - 1)} disabled={prodPage >= prodPageCount - 1} className="p-1 rounded hover:bg-slate-100 disabled:opacity-40"><ChevronsRight size={14} /></button>
                    </div>
                  </div>

                  <div className="flex justify-end mt-3">
                    <button onClick={() => setProductRows(r => [...r, newProdRow()])} className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-600 text-white rounded hover:bg-emerald-700 text-sm font-medium">
                      <Plus size={14} /> Add Product
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-4">
                <button onClick={() => navigate('/management/services')} className="px-4 py-2 border rounded bg-white text-slate-700 hover:bg-slate-50 text-sm">Cancel</button>
                <button onClick={handleSave} className="px-4 py-2 bg-bosch-blue text-white rounded hover:opacity-90 text-sm">Save</button>
              </div>
            </div>
          )}

          {!isAdd && activeTab === 1 && (
            <ServiceJobOrderTable serviceId={id} />
          )}
        </div>
      </div>
    </div>
  )
}
