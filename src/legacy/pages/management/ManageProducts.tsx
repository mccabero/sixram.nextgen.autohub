// @ts-nocheck
import React, { useEffect, useMemo, useState } from 'react'
import { useParams, useNavigate, useLocation } from 'react-router-dom'
import { ShoppingCart, Hash, X, Boxes, AlertTriangle, PackageCheck, ArrowRight, Layers, Tag, Wrench, Ruler, Truck } from 'lucide-react'
import { useToast } from '../../contexts/toast'
import managementService from '../../services/managementService'
import configService from '../../services/configService'
import { useAuth } from '../../auth/useAuth'
import getCurrentUserId from '../../auth/getCurrentUserId'
import PriceEditLockedBadge from '../../components/rbac/PriceEditLockedBadge'
import ProductInventoryTransactionsTable from '../../components/tables/ProductInventoryTransactionsTable'
import ProductJobOrderTable from '../../components/tables/ProductJobOrderTable'
import { useCanEditPricePermission } from '../../hooks/useCanEditPricePermission'
import SearchableSelect from '../../components/ui/SearchableSelect'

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
    const id = item.id !== undefined ? item.id : (Object.entries(item).find(([k, v]) => k !== 'id' && /id$/i.test(k) && v !== undefined)?.[1])
    const name = item.name !== undefined ? item.name : (Object.entries(item).find(([k]) => /name/i.test(k))?.[1] ?? '')
    return { ...item, id, name }
  })
}

const fmtQty = (n: number) => new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(Number(n) || 0)
const stockOnHandOf = (product: any) => Number(product?.stockOnHand ?? product?.StockOnHand ?? 0) || 0

function productStockFields(product: any, fallback: any = {}) {
  return {
    stockOnHand: stockOnHandOf(product ?? fallback),
    stockStatus: String(product?.stockStatus ?? product?.StockStatus ?? fallback?.stockStatus ?? fallback?.StockStatus ?? ''),
    unitOfMeasureName: String(product?.unitOfMeasure?.name ?? product?.UnitOfMeasure?.Name ?? product?.unitOfMeasureName ?? product?.UnitOfMeasureName ?? fallback?.unitOfMeasureName ?? fallback?.UnitOfMeasureName ?? ''),
  }
}

const TABS = ['General Information', 'Inventory', 'Job Orders']
const INVENTORY_TAB_INDEX = 1
const JOB_ORDERS_TAB_INDEX = 2

export default function ManageProducts() {
  const params = useParams()
  const navigate = useNavigate()
  const id = params.id
  const location = useLocation()
  const isAdd = id === 'add' || (!id && location.pathname?.endsWith('/add'))
  const { showToast } = useToast()
  const { user } = useAuth()
  const currentUserId = getCurrentUserId(user)
  const canEditPrice = useCanEditPricePermission()

  const [form, setForm] = useState<any>({ name: '', description: '', productGroupId: '', productCategoryId: '', unitOfMeasureId: '', manufacturerId: '', supplierId: '', purchaseCost: 0, markupRate: 0, sellingPrice: 0, lowStockThreshold: 5, stockOnHand: 0, stockStatus: '', unitOfMeasureName: '' })
  const [errors, setErrors] = useState<any>({})
  const [groups, setGroups] = useState<any[]>([])
  const [categories, setCategories] = useState<any[]>([])
  const [uoms, setUoms] = useState<any[]>([])
  const [manufacturers, setManufacturers] = useState<any[]>([])
  const [suppliers, setSuppliers] = useState<any[]>([])
  const [activeTab, setActiveTab] = useState(0)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    ;(async () => {
      const [g, c, u, m, s] = await Promise.all([configService.getProductGroups(), configService.getProductCategories(), configService.getUnitOfMeasures(), managementService.getManufacturers(), managementService.getSuppliers()])
      setGroups(normalizeOptions(Array.isArray(g) ? g : []))
      setCategories(normalizeOptions(Array.isArray(c) ? c : []))
      setUoms(normalizeOptions(Array.isArray(u) ? u : []))
      setManufacturers(normalizeOptions(Array.isArray(m) ? m : []))
      setSuppliers(normalizeOptions(Array.isArray(s) ? s : []))
    })()
  }, [])

  useEffect(() => {
    if (!id || isAdd) return
    ;(async () => {
      try {
        const data: any = await managementService.getProduct(id as string)
        if (data) {
          setForm((previous: any) => ({
            name: data.name ?? '',
            description: data.description ?? '',
            productGroupId: data.productGroupId ?? '',
            productCategoryId: data.productCategoryId ?? '',
            unitOfMeasureId: data.unitOfMeasureId ?? '',
            manufacturerId: data.manufacturerId ?? '',
            supplierId: data.supplierId ?? '',
            purchaseCost: data.purchaseCost ?? 0,
            markupRate: data.markupRate ?? 0,
            sellingPrice: data.sellingPrice ?? 0,
            lowStockThreshold: data.lowStockThreshold ?? data.reorderLevel ?? previous.lowStockThreshold ?? 5,
            stockOnHand: Number(data.stockOnHand ?? data.StockOnHand ?? previous.stockOnHand ?? 0) || 0,
            stockStatus: String(data.stockStatus ?? data.StockStatus ?? previous.stockStatus ?? ''),
            unitOfMeasureName: String(data.unitOfMeasure?.name ?? data.UnitOfMeasure?.Name ?? data.unitOfMeasureName ?? data.UnitOfMeasureName ?? previous.unitOfMeasureName ?? ''),
          }))
        }
      } catch { showToast('Error loading Product', 'error') }
    })()
  }, [id, isAdd, location.pathname, groups, categories, uoms, manufacturers, suppliers, showToast])

  useEffect(() => {
    if (!id || isAdd) return
    let mounted = true
    ;(async () => {
      const products = await managementService.getProducts()
      if (!mounted || !Array.isArray(products)) return
      const product = products.find((item: any) => String(item.id ?? item.Id) === String(id))
      if (!product) return
      setForm((previous: any) => ({
        ...previous,
        ...productStockFields(product, previous),
        lowStockThreshold: product.lowStockThreshold ?? product.LowStockThreshold ?? product.reorderLevel ?? product.ReorderLevel ?? previous.lowStockThreshold ?? 5,
      }))
    })()
    return () => { mounted = false }
  }, [id, isAdd])

  function updateField(key: string, value: any) { setForm((f: any) => ({ ...f, [key]: value })); setErrors((e: any) => ({ ...e, [key]: '' })) }

  function validate() {
    const e: any = {}
    if (!form.name?.trim()) e.name = 'Required'
    if (!form.productGroupId) e.productGroupId = 'Required'
    if (!form.productCategoryId) e.productCategoryId = 'Required'
    if (!form.manufacturerId) e.manufacturerId = 'Required'
    if (!form.unitOfMeasureId) e.unitOfMeasureId = 'Required'
    if (!form.supplierId) e.supplierId = 'Required'
    if (Number(form.lowStockThreshold) < 0) e.lowStockThreshold = 'Must be zero or greater'
    setErrors(e)
    return Object.keys(e).length === 0
  }

  async function handleSave() {
    if (saving) return
    if (!validate()) { showToast('Please fill required fields', 'error'); return }
    setSaving(true)
    try {
      const body: any = { name: form.name, description: form.description, productGroupId: form.productGroupId || null, productCategoryId: form.productCategoryId || null, unitOfMeasureId: form.unitOfMeasureId || null, manufacturerId: form.manufacturerId || null, supplierId: form.supplierId || null, purchaseCost: Number(form.purchaseCost) || 0, markupRate: Number(form.markupRate) || 0, sellingPrice: Number(form.sellingPrice) || 0, lowStockThreshold: Number(form.lowStockThreshold) || 0, reorderLevel: Number(form.lowStockThreshold) || 0 }
      if (isAdd && typeof currentUserId === 'number') body.createdById = currentUserId
      if (!isAdd && typeof currentUserId === 'number') body.updatedById = currentUserId
      if (isAdd) await managementService.createProduct(body)
      else await managementService.updateProduct(id as string, body)
      showToast(isAdd ? 'Product added' : 'Product updated', 'success')
      navigate('/management/products')
    } catch (error: any) {
      showToast(error?.message || 'Error saving Product', 'error')
    } finally {
      setSaving(false)
    }
  }

  const stockOnHand = Number(form.stockOnHand ?? 0) || 0
  const reorderLevel = Number(form.lowStockThreshold ?? 0) || 0
  const unitLabel = String(form.unitOfMeasureName || 'units')
  const isOutOfStock = !isAdd && stockOnHand <= 0
  const isSoonOut = !isAdd && !isOutOfStock && reorderLevel > 0 && stockOnHand <= reorderLevel
  const isWatchStock = !isAdd && !isOutOfStock && !isSoonOut && reorderLevel > 0 && stockOnHand <= reorderLevel * 1.5
  const InventoryStatusIcon = isAdd ? Boxes : (isOutOfStock || isSoonOut || isWatchStock ? AlertTriangle : PackageCheck)
  const inventoryTone = isAdd
    ? 'border-slate-200 bg-slate-50 text-slate-700'
    : isOutOfStock
      ? 'border-rose-200 bg-rose-50 text-rose-800'
      : isSoonOut
        ? 'border-amber-200 bg-amber-50 text-amber-800'
        : isWatchStock
          ? 'border-yellow-200 bg-yellow-50 text-yellow-800'
          : 'border-emerald-200 bg-emerald-50 text-emerald-800'
  const inventoryStatusLabel = isAdd
    ? 'Stock appears after save'
    : isOutOfStock
      ? 'Out of stock'
      : isSoonOut
        ? 'Soon to be out of stock'
        : isWatchStock
          ? 'Watch stock'
          : 'Healthy stock'
  const inventoryStatusMessage = isAdd
    ? 'Create the product first, then use the Inventory tab to record opening stock.'
    : isOutOfStock
      ? 'This product cannot be used until stock is added.'
      : isSoonOut
        ? `Current stock is at or below the reorder level of ${fmtQty(reorderLevel)} ${unitLabel}.`
        : isWatchStock
          ? `Only ${fmtQty(stockOnHand - reorderLevel)} ${unitLabel} above reorder level. Consider restocking soon.`
          : `Stock is above the reorder level by ${fmtQty(stockOnHand - reorderLevel)} ${unitLabel}.`

  return (
    <div>
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">{isAdd ? 'Add Product' : 'Manage Product'}</h2>
      </div>

      <div className="mt-4">
        <div className="border-b border-slate-200">
          <nav className="flex -mb-px space-x-2">
            {(isAdd ? [TABS[0]] : TABS).map((tab, index) => (
              <button key={tab} onClick={() => setActiveTab(index)} className={`px-4 py-2 ${activeTab === index ? 'border-b-2 border-bosch-blue text-bosch-blue' : 'text-slate-600 hover:text-bosch-blue'}`}>
                {tab}
              </button>
            ))}
          </nav>
        </div>

        <div className="mt-6">
          {activeTab === 0 && (
            <div className="flex flex-col gap-4">
              <div className="bg-white rounded shadow-sm">
                <div className="rounded border overflow-visible">
                  <div className="bg-gray-100 px-4 py-2 flex items-center">
                    <div className="text-sm font-medium text-slate-700">Product Information</div>
                  </div>
                  <div className="p-4 grid grid-cols-1 gap-4">
                    <div className={`rounded-2xl border p-4 ${inventoryTone}`}>
                      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                        <div className="flex items-start gap-3">
                          <div className="rounded-xl bg-white/80 p-2 shadow-sm">
                            <InventoryStatusIcon size={22} />
                          </div>
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="text-sm font-semibold text-slate-900">Inventory Status</h3>
                              <span className="rounded-full bg-white/80 px-2.5 py-1 text-xs font-semibold shadow-sm">{inventoryStatusLabel}</span>
                            </div>
                            <p className="mt-1 text-sm opacity-90">{inventoryStatusMessage}</p>
                          </div>
                        </div>
                        {!isAdd && (
                          <button
                            type="button"
                            onClick={() => setActiveTab(INVENTORY_TAB_INDEX)}
                            className="inline-flex items-center justify-center gap-2 rounded-lg bg-white px-3 py-2 text-sm font-medium text-slate-700 shadow-sm ring-1 ring-black/5 hover:bg-slate-50"
                          >
                            Manage inventory <ArrowRight size={14} />
                          </button>
                        )}
                      </div>

                      <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
                        <div className="rounded-xl bg-white/85 p-4 shadow-sm ring-1 ring-black/5">
                          <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Current stock on hand</div>
                          <div className="mt-2 flex items-end gap-2">
                            <span className="text-3xl font-bold tabular-nums text-slate-900">{isAdd ? '-' : fmtQty(stockOnHand)}</span>
                            <span className="pb-1 text-sm text-slate-500">{unitLabel}</span>
                          </div>
                        </div>
                        <div className="rounded-xl bg-white/85 p-4 shadow-sm ring-1 ring-black/5">
                          <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Reorder level</div>
                          <div className="mt-2 flex items-end gap-2">
                            <span className="text-3xl font-bold tabular-nums text-slate-900">{fmtQty(reorderLevel)}</span>
                            <span className="pb-1 text-sm text-slate-500">{unitLabel}</span>
                          </div>
                        </div>
                        <div className="rounded-xl bg-white/85 p-4 shadow-sm ring-1 ring-black/5">
                          <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Restock guidance</div>
                          <div className="mt-2 text-sm font-medium text-slate-800">
                            {isAdd ? 'Record opening stock after saving.' : isOutOfStock ? 'Stock in immediately.' : isSoonOut ? 'Reorder soon to avoid blocking sales/jobs.' : isWatchStock ? 'Monitor closely.' : 'No action needed right now.'}
                          </div>
                          {!isAdd && form.stockStatus && <div className="mt-1 text-xs text-slate-500">System status: {form.stockStatus}</div>}
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-sm font-medium text-slate-700">Product Group <span className="text-rose-600">*</span></label>
                        <SearchableSelect
                          options={groups.map(g => ({ value: String(g.id), label: g.name }))}
                          value={String(form.productGroupId)}
                          onChange={v => updateField('productGroupId', v)}
                          onClear={() => updateField('productGroupId', '')}
                          placeholder="Select group..."
                          icon={<Layers size={16} />}
                          hasError={!!errors.productGroupId}
                        />
                        {errors.productGroupId && <div className="text-rose-600 text-sm mt-1">{errors.productGroupId}</div>}
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-slate-700">Product Category <span className="text-rose-600">*</span></label>
                        <SearchableSelect
                          options={categories.map(c => ({ value: String(c.id), label: c.name }))}
                          value={String(form.productCategoryId)}
                          onChange={v => updateField('productCategoryId', v)}
                          onClear={() => updateField('productCategoryId', '')}
                          placeholder="Select category..."
                          icon={<Tag size={16} />}
                          hasError={!!errors.productCategoryId}
                        />
                        {errors.productCategoryId && <div className="text-rose-600 text-sm mt-1">{errors.productCategoryId}</div>}
                      </div>
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-slate-700">Product Name <span className="text-rose-600">*</span></label>
                      <div className="mt-2 flex items-center gap-2 bg-white border rounded px-3 py-2">
                        <ShoppingCart className="text-slate-400 shrink-0" size={16} />
                        <input placeholder="Product Name" value={form.name} onChange={e => updateField('name', e.target.value)} className="w-full bg-transparent outline-none text-sm" />
                        {form.name && <button type="button" onClick={() => updateField('name', '')} className="text-slate-400 hover:text-slate-600 shrink-0"><X size={14} /></button>}
                      </div>
                      {errors.name && <div className="text-rose-600 text-sm mt-1">{errors.name}</div>}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                      <div>
                        <label className="block text-sm font-medium text-slate-700">Supplier <span className="text-rose-600">*</span></label>
                        <SearchableSelect
                          options={suppliers.map(s => ({ value: String(s.id), label: s.name }))}
                          value={String(form.supplierId)}
                          onChange={v => updateField('supplierId', v)}
                          onClear={() => updateField('supplierId', '')}
                          placeholder="Select supplier..."
                          icon={<Truck size={16} />}
                          hasError={!!errors.supplierId}
                        />
                        {errors.supplierId && <div className="text-rose-600 text-sm mt-1">{errors.supplierId}</div>}
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-slate-700">Reorder Level</label>
                        <div className={`mt-2 flex items-center gap-2 bg-white border rounded px-3 py-2${errors.lowStockThreshold ? ' border-rose-400' : ''}`}>
                          <Hash className="text-slate-400 shrink-0" size={16} />
                          <input type="number" step="0.01" min="0" placeholder="5" value={form.lowStockThreshold} onChange={e => updateField('lowStockThreshold', e.target.value)} className="w-full bg-transparent outline-none text-sm" />
                        </div>
                        {errors.lowStockThreshold && <div className="text-rose-600 text-sm mt-1">{errors.lowStockThreshold}</div>}
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-slate-700">Manufacturer <span className="text-rose-600">*</span></label>
                        <SearchableSelect
                          options={manufacturers.map(m => ({ value: String(m.id), label: m.name }))}
                          value={String(form.manufacturerId)}
                          onChange={v => updateField('manufacturerId', v)}
                          onClear={() => updateField('manufacturerId', '')}
                          placeholder="Select manufacturer..."
                          icon={<Wrench size={16} />}
                          hasError={!!errors.manufacturerId}
                        />
                        {errors.manufacturerId && <div className="text-rose-600 text-sm mt-1">{errors.manufacturerId}</div>}
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-slate-700">Unit of Measure <span className="text-rose-600">*</span></label>
                        <SearchableSelect
                          options={uoms.map(u => ({ value: String(u.id), label: u.name }))}
                          value={String(form.unitOfMeasureId)}
                          onChange={v => { updateField('unitOfMeasureId', v); updateField('unitOfMeasureName', uoms.find(u => String(u.id) === v)?.name ?? '') }}
                          onClear={() => { updateField('unitOfMeasureId', ''); updateField('unitOfMeasureName', '') }}
                          placeholder="Select UoM..."
                          icon={<Ruler size={16} />}
                          hasError={!!errors.unitOfMeasureId}
                        />
                        {errors.unitOfMeasureId && <div className="text-rose-600 text-sm mt-1">{errors.unitOfMeasureId}</div>}
                      </div>
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-slate-700">Description</label>
                      <div className="mt-2 bg-white border rounded">
                        <textarea rows={4} value={form.description} onChange={e => updateField('description', e.target.value)} placeholder="Product description" className="w-full p-3 bg-transparent outline-none text-sm resize-none" />
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="bg-white rounded shadow-sm">
                <div className="rounded border overflow-hidden">
                  <div className="bg-gray-100 px-4 py-2 flex items-center">
                    <div className="text-sm font-medium text-slate-700">Price Information</div>
                  </div>
                  <div className="p-4 grid grid-cols-1 gap-4">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div>
                        <label className="block text-sm font-medium text-slate-700">Purchase Cost <span className="text-rose-600">*</span></label>
                        <div className={`relative mt-2 flex items-center gap-2 border rounded px-3 py-2 ${canEditPrice ? 'bg-white' : 'bg-slate-50 border-slate-200'}`}>
                          <Hash className="text-slate-400 shrink-0" size={16} />
                          <CurrencyInput value={Number(form.purchaseCost)} onChange={v => updateField('purchaseCost', v)} disabled={!canEditPrice} className={`min-w-0 flex-1 bg-transparent outline-none text-sm disabled:cursor-not-allowed disabled:text-slate-400 ${!canEditPrice ? 'pr-14' : ''}`} />
                          {!canEditPrice && <PriceEditLockedBadge className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2" />}
                        </div>
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-slate-700">Markup Rate <span className="text-rose-600">*</span></label>
                        <div className={`relative mt-2 flex items-center gap-2 border rounded px-3 py-2 ${canEditPrice ? 'bg-white' : 'bg-slate-50 border-slate-200'}`}>
                          <Hash className="text-slate-400 shrink-0" size={16} />
                          <CurrencyInput value={Number(form.markupRate)} onChange={v => updateField('markupRate', v)} disabled={!canEditPrice} className={`min-w-0 flex-1 bg-transparent outline-none text-sm disabled:cursor-not-allowed disabled:text-slate-400 ${!canEditPrice ? 'pr-14' : ''}`} />
                          {!canEditPrice && <PriceEditLockedBadge className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2" />}
                        </div>
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-slate-700">Selling Price <span className="text-rose-600">*</span></label>
                        <div className={`relative mt-2 flex items-center gap-2 border rounded px-3 py-2 ${canEditPrice ? 'bg-white' : 'bg-slate-50 border-slate-200'}`}>
                          <Hash className="text-slate-400 shrink-0" size={16} />
                          <CurrencyInput value={Number(form.sellingPrice)} onChange={v => updateField('sellingPrice', v)} disabled={!canEditPrice} className={`min-w-0 flex-1 bg-transparent outline-none text-sm disabled:cursor-not-allowed disabled:text-slate-400 ${!canEditPrice ? 'pr-14' : ''}`} />
                          {!canEditPrice && <PriceEditLockedBadge className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2" />}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-3 pb-4">
                <button onClick={() => navigate('/management/products')} className="px-4 py-2 border rounded bg-white text-slate-700 hover:bg-slate-50 text-sm">Cancel</button>
                <button onClick={handleSave} disabled={saving} className={'px-4 py-2 bg-bosch-blue text-white rounded text-sm ' + (saving ? 'opacity-70 cursor-not-allowed' : 'hover:opacity-90')}>{saving ? 'Saving...' : 'Save'}</button>
              </div>
            </div>
          )}

          {!isAdd && activeTab === INVENTORY_TAB_INDEX && (
            <ProductInventoryTransactionsTable productId={id} />
          )}

          {!isAdd && activeTab === JOB_ORDERS_TAB_INDEX && (
            <ProductJobOrderTable productId={id} />
          )}
        </div>
      </div>
    </div>
  )
}
