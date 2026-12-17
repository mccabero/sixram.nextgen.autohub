// @ts-nocheck
import React, { useMemo, useState, useEffect } from 'react'
import { useNavigate, useLocation, useParams, useSearchParams } from 'react-router-dom'
import { Hash, Calendar, File, DollarSign, Tag, CreditCard, Briefcase, FileText, Loader2 } from 'lucide-react'
import SearchableSelect from '../../components/ui/SearchableSelect'
import { getDepositById, saveDeposit, updateDeposit, getJobOrdersSummary } from '../../services/operationService'
import { getJobStatuses, getParametersByGroup } from '../../services/configService'
import { fetchCustomers } from '../../services/customerService'
import { useToast } from '../../contexts/toast'
import { useShowIsChanganOption } from '../../hooks/useShowIsChanganOption'

type DepositForm = {
  isChangan: boolean
  isRefund: boolean
  referenceNo: string
  jobStatusId: string
  transactionDate: string
  customerId: string
  jobOrderId: string
  paymentTypeParameterId: string
  depositAmount: number
  paymentReferenceNo: string
  description: string
  refundAmount: number
  refundDate: string
  refundReason: string
}

type CustomerOption = { id: string; name: string }
type PaymentTypeOption = { id: string; name: string }
type JobOrderOption = { id: string; customerId: string; referenceNo: string; jobStatus: string }
type JobStatusOption = { id: string; name: string }

function isOpenOrActiveJobOrder(jobStatus: string): boolean {
  const s = jobStatus.trim().toUpperCase()
  return !['COMPLETED', 'CLOSED', 'INVOICED', 'CANCELLED', 'VOID', 'VOIDED', 'DELETED'].some(t => s.includes(t))
}

function CurrencyInput({ value, onChange, className }: { value: number; onChange: (v: number) => void; className?: string }) {
  const [focused, setFocused] = useState(false)
  const [inputVal, setInputVal] = useState('')
  function handleFocus() { setFocused(true); setInputVal(value === 0 ? '' : String(value)) }
  function handleChange(e: React.ChangeEvent<HTMLInputElement>) { setInputVal(e.target.value) }
  function handleBlur() { setFocused(false); onChange(parseFloat(inputVal.replace(/,/g, '')) || 0) }
  const display = focused ? inputVal : new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value)
  return <input value={display} onFocus={handleFocus} onChange={handleChange} onBlur={handleBlur} className={className} />
}

function Toggle({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none ${checked ? 'bg-bosch-blue' : 'bg-gray-300'}`}
    >
      <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${checked ? 'translate-x-6' : 'translate-x-1'}`} />
    </button>
  )
}

const DEFAULT_FORM: DepositForm = {
  isChangan: false,
  isRefund: false,
  referenceNo: '',
  jobStatusId: '',
  transactionDate: new Date().toISOString().slice(0, 10),
  customerId: '',
  jobOrderId: '',
  paymentTypeParameterId: '',
  depositAmount: 0,
  paymentReferenceNo: '',
  description: '',
  refundAmount: 0,
  refundDate: '',
  refundReason: '',
}

export default function ManageDeposit() {
  const navigate = useNavigate()
  const location = useLocation()
  const { id: routeId } = useParams<{ id: string }>()
  const [searchParams] = useSearchParams()
  const isAddMode = location.pathname.endsWith('/add') || !routeId
  const sourceJobOrderId = searchParams.get('jobOrderId') ?? ''
  const sourceCustomerId = searchParams.get('customerId') ?? ''
  const { showToast } = useToast()
  const showIsChanganOption = useShowIsChanganOption()

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [customers, setCustomers] = useState<CustomerOption[]>([])
  const [paymentTypes, setPaymentTypes] = useState<PaymentTypeOption[]>([])
  const [allJobOrders, setAllJobOrders] = useState<JobOrderOption[]>([])
  const [jobStatuses, setJobStatuses] = useState<JobStatusOption[]>([])
  const [form, setForm] = useState<DepositForm>(DEFAULT_FORM)

  useEffect(() => {
    let mounted = true

    async function load() {
      setLoading(true)
      try {
        const [customerResult, jobStatusResult, jobOrderResult, paymentTypeResult] = await Promise.all([
          fetchCustomers(),
          getJobStatuses(),
          getJobOrdersSummary(),
          getParametersByGroup('PAYMENT TYPE'),
        ])
        if (!mounted) return

        const normalizedCustomers: CustomerOption[] = (customerResult?.customers ?? [])
          .map((c: any) => ({ id: String(c.id), name: String(c.name ?? '').trim() }))
          .filter((c: CustomerOption) => c.id)

        const normalizedStatuses: JobStatusOption[] = (Array.isArray(jobStatusResult) ? jobStatusResult : [])
          .map((s: any) => ({ id: String(s.id ?? s.Id ?? ''), name: String(s.name ?? s.Name ?? '') }))
          .filter((s: JobStatusOption) => s.id)

        const normalizedJobOrders: JobOrderOption[] = (Array.isArray(jobOrderResult) ? jobOrderResult : [])
          .map((jo: any) => ({
            id: String(jo.id ?? jo.Id ?? ''),
            customerId: String(jo.customerId ?? jo.CustomerId ?? ''),
            referenceNo: String(jo.referenceNo ?? jo.ReferenceNo ?? jo.id ?? ''),
            jobStatus: String(jo.jobStatus ?? jo.JobStatus ?? ''),
          }))
          .filter((jo: JobOrderOption) => jo.id)

        const normalizedPaymentTypes: PaymentTypeOption[] = (Array.isArray(paymentTypeResult) ? paymentTypeResult : [])
          .map((pt: any) => ({
            id: String(pt.id ?? pt.Id ?? ''),
            name: String(pt.name ?? pt.Name ?? ''),
          }))
          .filter((pt: PaymentTypeOption) => pt.id && pt.name)

        setCustomers(normalizedCustomers)
        setJobStatuses(normalizedStatuses)
        setAllJobOrders(normalizedJobOrders)
        setPaymentTypes(normalizedPaymentTypes)

        if (isAddMode) {
          const openStatus = normalizedStatuses.find(s => s.name.toUpperCase() === 'OPEN')
          setForm(f => ({
            ...f,
            jobStatusId: f.jobStatusId || openStatus?.id || f.jobStatusId,
            customerId: sourceCustomerId || f.customerId,
            jobOrderId: sourceJobOrderId || f.jobOrderId,
          }))
        } else if (routeId) {
          const deposit: any = await getDepositById(routeId)
          if (!mounted || !deposit) return
          setForm({
            isChangan: Boolean(deposit.isChangan ?? deposit.IsChangan ?? false),
            isRefund: Boolean(deposit.isRefund ?? deposit.IsRefund ?? false),
            referenceNo: String(deposit.referenceNo ?? deposit.ReferenceNo ?? ''),
            jobStatusId: String(deposit.jobStatusId ?? deposit.JobStatusId ?? ''),
            transactionDate: String(deposit.transactionDateTime ?? deposit.TransactionDateTime ?? '').slice(0, 10),
            customerId: String(deposit.customerId ?? deposit.CustomerId ?? ''),
            jobOrderId: String(deposit.jobOrderId ?? deposit.JobOrderId ?? ''),
            paymentTypeParameterId: String(deposit.paymentTypeParameterId ?? deposit.PaymentTypeParameterId ?? ''),
            depositAmount: Number(deposit.depositAmount ?? deposit.DepositAmount ?? 0),
            paymentReferenceNo: String(deposit.paymentReferenceNo ?? deposit.PaymentReferenceNo ?? ''),
            description: String(deposit.description ?? deposit.Description ?? ''),
            refundAmount: Number(deposit.refundAmount ?? deposit.RefundAmount ?? 0),
            refundDate: String(deposit.refundDateTime ?? deposit.RefundDateTime ?? '').slice(0, 10),
            refundReason: String(deposit.refundReason ?? deposit.RefundReason ?? ''),
          })
        }
      } catch (err: any) {
        showToast(err instanceof Error ? err.message : 'Failed to load form', 'error')
      } finally {
        if (mounted) setLoading(false)
      }
    }

    load()
    return () => { mounted = false }
  }, [isAddMode, routeId, sourceCustomerId, sourceJobOrderId])

  function updateField(key: keyof DepositForm, value: any) {
    setForm(f => ({ ...f, [key]: value }))
  }

  function handleCustomerChange(customerId: string) {
    setForm(f => ({ ...f, customerId, jobOrderId: '' }))
  }

  function handlePaymentTypeChange(paymentTypeParameterId: string) {
    const pt = paymentTypes.find(p => p.id === paymentTypeParameterId)
    const isCash = pt?.name.trim().toUpperCase() === 'CASH'
    setForm(f => ({ ...f, paymentTypeParameterId, paymentReferenceNo: isCash ? '' : f.paymentReferenceNo }))
  }

  const selectedPaymentType = paymentTypes.find(pt => pt.id === form.paymentTypeParameterId)
  const isCash = selectedPaymentType?.name.trim().toUpperCase() === 'CASH'

  const customerJobOrders = useMemo(() => {
    if (!form.customerId) return []
    return allJobOrders.filter(jo => {
      if (jo.customerId !== form.customerId) return false
      if (!isAddMode && jo.id === form.jobOrderId) return true
      return isOpenOrActiveJobOrder(jo.jobStatus)
    })
  }, [allJobOrders, form.customerId, form.jobOrderId, isAddMode])

  async function handleSave() {
    if (saving) return
    setSaving(true)
    try {
      const payload: Record<string, unknown> = {
        IsChangan: form.isChangan,
        IsRefund: form.isRefund,
        ReferenceNo: form.referenceNo || undefined,
        JobStatusId: form.jobStatusId ? Number(form.jobStatusId) : undefined,
        TransactionDateTime: form.transactionDate ? new Date(form.transactionDate).toISOString() : undefined,
        CustomerId: form.customerId ? Number(form.customerId) : undefined,
        JobOrderId: form.jobOrderId ? Number(form.jobOrderId) : undefined,
        PaymentTypeParameterId: form.paymentTypeParameterId ? Number(form.paymentTypeParameterId) : undefined,
        DepositAmount: Number(form.depositAmount) || 0,
        PaymentReferenceNo: !isCash ? (form.paymentReferenceNo || undefined) : undefined,
        Description: form.description || undefined,
        RefundAmount: form.isRefund ? Number(form.refundAmount) || 0 : undefined,
        RefundDateTime: form.isRefund && form.refundDate ? new Date(form.refundDate).toISOString() : undefined,
        RefundReason: form.isRefund ? form.refundReason || undefined : undefined,
      }

      if (isAddMode) {
        await saveDeposit(payload)
      } else {
        await updateDeposit(routeId!, payload)
      }
      showToast('Deposit saved successfully', 'success')
      navigate('/operations/deposit')
    } catch (err: any) {
      showToast(err instanceof Error ? err.message : 'Failed to save deposit', 'error')
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-[16rem] items-center justify-center">
        <div className="inline-flex items-center gap-2 text-sm text-slate-500">
          <Loader2 size={16} className="animate-spin" />
          Loading deposit form...
        </div>
      </div>
    )
  }

  const customerOptions = customers.map(c => ({ value: c.id, label: c.name }))
  const paymentTypeOptions = paymentTypes.map(pt => ({ value: pt.id, label: pt.name }))
  const jobOrderOptions = customerJobOrders.map(jo => ({
    value: jo.id,
    label: jo.referenceNo || `Job Order #${jo.id}`,
    subtitle: jo.jobStatus,
  }))
  const jobStatusOptions = jobStatuses.map(s => ({ value: s.id, label: s.name }))

  return (
    <div>
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">{isAddMode ? 'Add Deposit' : 'Manage Deposit'}</h2>
      </div>

      <div className="mt-4 flex flex-col gap-4">

        <div className="bg-white rounded shadow-sm">
          <div className="rounded border overflow-visible">
            <div className="bg-gray-100 px-4 py-2 flex items-center rounded-t">
              <div className="text-sm font-medium text-slate-700">Deposit Information</div>
            </div>
            <div className="p-4 grid grid-cols-1 gap-4">

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-6">
                {showIsChanganOption && (
                  <div>
                    <div className="text-sm font-medium text-slate-700 mb-2">Changan Client?</div>
                    <div className="flex items-center gap-2">
                      <Toggle checked={!!form.isChangan} onChange={v => updateField('isChangan', v)} />
                      <span className="text-sm text-slate-500">{form.isChangan ? 'Yes' : 'No'}</span>
                    </div>
                  </div>
                )}
                <div>
                  <div className="text-sm font-medium text-slate-700 mb-2">Is Refund?</div>
                  <div className="flex items-center gap-2">
                    <Toggle checked={!!form.isRefund} onChange={v => updateField('isRefund', v)} />
                    <span className="text-sm text-slate-500">{form.isRefund ? 'Refund' : 'Normal'}</span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700">Status</label>
                  <SearchableSelect
                    options={jobStatusOptions}
                    value={form.jobStatusId}
                    onChange={v => updateField('jobStatusId', v)}
                    onClear={() => updateField('jobStatusId', '')}
                    placeholder="Select status"
                    icon={<Tag size={16} />}
                    disabled
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700">Reference No.</label>
                  <div className="mt-2 flex items-center gap-2 bg-gray-50 border rounded px-3 py-2">
                    <Hash className="text-slate-400 shrink-0" size={16} />
                    <input placeholder="DEP000123" value={form.referenceNo} readOnly className="w-full bg-transparent outline-none text-sm text-slate-500 cursor-not-allowed" />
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
                  <label className="block text-sm font-medium text-slate-700">Payment Type</label>
                  <SearchableSelect
                    options={paymentTypeOptions}
                    value={form.paymentTypeParameterId}
                    onChange={handlePaymentTypeChange}
                    onClear={() => handlePaymentTypeChange('')}
                    placeholder="Select payment type"
                    icon={<CreditCard size={16} />}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700">Customer</label>
                  <SearchableSelect
                    options={customerOptions}
                    value={form.customerId}
                    onChange={handleCustomerChange}
                    onClear={() => handleCustomerChange('')}
                    placeholder="Search customer..."
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700">Job Order</label>
                  <SearchableSelect
                    options={jobOrderOptions}
                    value={form.jobOrderId}
                    onChange={v => updateField('jobOrderId', v)}
                    onClear={() => updateField('jobOrderId', '')}
                    placeholder={form.customerId ? 'Select job order' : 'Select customer first'}
                    disabled={!form.customerId}
                    icon={<Briefcase size={16} />}
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700">Deposit Amount <span className="text-rose-600">*</span></label>
                  <div className="mt-2 flex items-center gap-2 bg-white border rounded px-3 py-2">
                    <DollarSign className="text-slate-400 shrink-0" size={16} />
                    <CurrencyInput value={Number(form.depositAmount)} onChange={v => updateField('depositAmount', v)} className="w-full bg-transparent outline-none text-sm" />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700">Payment Reference No.</label>
                  <div className={`mt-2 flex items-center gap-2 border rounded px-3 py-2 ${isCash ? 'bg-slate-50' : 'bg-white'}`}>
                    <File className="text-slate-400 shrink-0" size={16} />
                    <input
                      placeholder={isCash ? 'N/A for cash' : 'Payment Reference No.'}
                      value={isCash ? '' : form.paymentReferenceNo}
                      onChange={e => updateField('paymentReferenceNo', e.target.value)}
                      disabled={isCash}
                      className="w-full bg-transparent outline-none text-sm disabled:text-slate-400 disabled:cursor-not-allowed"
                    />
                  </div>
                </div>
              </div>

              {form.isRefund && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-slate-700">Refund Amount</label>
                    <div className="mt-2 flex items-center gap-2 bg-white border rounded px-3 py-2">
                      <DollarSign className="text-slate-400 shrink-0" size={16} />
                      <CurrencyInput value={Number(form.refundAmount)} onChange={v => updateField('refundAmount', v)} className="w-full bg-transparent outline-none text-sm" />
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-slate-700">Refund Date</label>
                    <div className="mt-2 flex items-center gap-2 bg-white border rounded px-3 py-2">
                      <Calendar className="text-slate-400 shrink-0" size={16} />
                      <input type="date" value={form.refundDate} onChange={e => updateField('refundDate', e.target.value)} className="w-full bg-transparent outline-none text-sm" />
                    </div>
                  </div>

                  <div className="lg:col-span-2">
                    <label className="block text-sm font-medium text-slate-700">Refund Reason</label>
                    <div className="mt-2 flex items-center gap-2 bg-white border rounded px-3 py-2">
                      <FileText className="text-slate-400 shrink-0" size={16} />
                      <input placeholder="Reason for refund" value={form.refundReason} onChange={e => updateField('refundReason', e.target.value)} className="w-full bg-transparent outline-none text-sm" />
                    </div>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-slate-700">Description</label>
                <div className="mt-2 bg-white border rounded">
                  <textarea value={form.description} onChange={e => updateField('description', e.target.value)} placeholder="Optional description" className="w-full p-3 bg-transparent outline-none h-24 text-sm resize-none" />
                </div>
              </div>

            </div>
          </div>
        </div>

        <div className="flex justify-end gap-3 pb-4">
          <button onClick={() => navigate(-1)} className="px-4 py-2 border rounded bg-white text-slate-700 hover:bg-slate-50 text-sm">Cancel</button>
          <button onClick={handleSave} disabled={saving} className={'px-4 py-2 bg-bosch-blue text-white rounded hover:opacity-90 text-sm inline-flex items-center gap-2' + (saving ? ' opacity-70 cursor-not-allowed' : '')}>
            {saving && <Loader2 size={14} className="animate-spin" />}
            {saving ? 'Saving...' : 'Save'}
          </button>
        </div>

      </div>
    </div>
  )
}
