// @ts-nocheck
import React, { useEffect, useState } from 'react'
import { Calendar, CreditCard, DollarSign, File, Hash, Loader2, X } from 'lucide-react'
import SearchableSelect from '../ui/SearchableSelect'
import { getNextDepositReferenceNo, saveDeposit } from '../../services/operationService'
import { getJobStatuses, getParametersByGroup } from '../../services/configService'
import { useToast } from '../../contexts/toast'

type DepositModalForm = {
  referenceNo: string
  jobStatusId: string
  transactionDate: string
  paymentTypeParameterId: string
  depositAmount: number
  paymentReferenceNo: string
  description: string
}

type PaymentTypeOption = { id: string; name: string }

type Props = {
  isOpen: boolean
  jobOrderId: string | number
  customerId: string | number
  isChangan?: boolean
  grandTotal?: number
  onClose: () => void
  onSaved: () => void
}

function CurrencyInput({ value, onChange, disabled }: { value: number; onChange: (v: number) => void; disabled?: boolean }) {
  const [focused, setFocused] = useState(false)
  const [inputVal, setInputVal] = useState('')
  function handleFocus() { if (disabled) return; setFocused(true); setInputVal(value === 0 ? '' : String(value)) }
  function handleChange(e: React.ChangeEvent<HTMLInputElement>) { setInputVal(e.target.value) }
  function handleBlur() { setFocused(false); onChange(parseFloat(inputVal.replace(/,/g, '')) || 0) }
  const display = focused
    ? inputVal
    : new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value)
  return (
    <input
      value={display}
      onFocus={handleFocus}
      onChange={handleChange}
      onBlur={handleBlur}
      disabled={disabled}
      className="w-full bg-transparent outline-none text-sm disabled:cursor-not-allowed"
    />
  )
}

const DEFAULT_FORM: DepositModalForm = {
  referenceNo: '',
  jobStatusId: '',
  transactionDate: new Date().toISOString().slice(0, 10),
  paymentTypeParameterId: '',
  depositAmount: 0,
  paymentReferenceNo: '',
  description: '',
}

export default function DepositModal({ isOpen, jobOrderId, customerId, isChangan = false, grandTotal, onClose, onSaved }: Props) {
  const { showToast } = useToast()
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [paymentTypes, setPaymentTypes] = useState<PaymentTypeOption[]>([])
  const [form, setForm] = useState<DepositModalForm>(DEFAULT_FORM)

  useEffect(() => {
    if (!isOpen) return
    let mounted = true

    async function load() {
      setLoading(true)
      setForm(DEFAULT_FORM)
      try {
        const [refResult, jobStatusResult, paymentTypeResult] = await Promise.all([
          getNextDepositReferenceNo(),
          getJobStatuses(),
          getParametersByGroup('PAYMENT TYPE'),
        ])
        if (!mounted) return

        const referenceNo = String(refResult?.referenceNo ?? refResult?.ReferenceNo ?? '').trim()

        const statuses = (Array.isArray(jobStatusResult) ? jobStatusResult : [])
          .map((s: any) => ({ id: String(s.id ?? s.Id ?? ''), name: String(s.name ?? s.Name ?? '') }))
        const openStatus = statuses.find(s => s.name.toUpperCase() === 'OPEN')

        const normalizedTypes: PaymentTypeOption[] = (Array.isArray(paymentTypeResult) ? paymentTypeResult : [])
          .map((pt: any) => ({ id: String(pt.id ?? pt.Id ?? ''), name: String(pt.name ?? pt.Name ?? '') }))
          .filter(pt => pt.id && pt.name)

        setPaymentTypes(normalizedTypes)
        setForm(f => ({
          ...f,
          referenceNo: referenceNo || f.referenceNo,
          jobStatusId: openStatus?.id ?? f.jobStatusId,
        }))
      } catch (err: any) {
        showToast(err instanceof Error ? err.message : 'Failed to load deposit form', 'error')
      } finally {
        if (mounted) setLoading(false)
      }
    }

    load()
    return () => { mounted = false }
  }, [isOpen])

  if (!isOpen) return null

  function updateField(key: keyof DepositModalForm, value: any) {
    setForm(f => ({ ...f, [key]: value }))
  }

  function handlePaymentTypeChange(paymentTypeParameterId: string) {
    const pt = paymentTypes.find(p => p.id === paymentTypeParameterId)
    const isCash = pt?.name.trim().toUpperCase() === 'CASH'
    setForm(f => ({ ...f, paymentTypeParameterId, paymentReferenceNo: isCash ? '' : f.paymentReferenceNo }))
  }

  const selectedPaymentType = paymentTypes.find(pt => pt.id === form.paymentTypeParameterId)
  const isCash = selectedPaymentType?.name.trim().toUpperCase() === 'CASH'
  const paymentTypeOptions = paymentTypes.map(pt => ({ value: pt.id, label: pt.name }))

  async function handleSave() {
    if (saving) return
    if (!form.paymentTypeParameterId) { showToast('Select a payment type', 'error'); return }
    if (!form.depositAmount || form.depositAmount <= 0) { showToast('Enter a deposit amount', 'error'); return }
    if (grandTotal != null && grandTotal > 0 && form.depositAmount > grandTotal) {
      showToast(`Deposit cannot exceed the job order total (${new Intl.NumberFormat('en-US', { minimumFractionDigits: 2 }).format(grandTotal)})`, 'error')
      return
    }
    if (!isCash && !form.paymentReferenceNo.trim()) { showToast('Payment reference is required for non-cash payments', 'error'); return }

    setSaving(true)
    try {
      await saveDeposit({
        IsChangan: isChangan,
        IsRefund: false,
        ReferenceNo: form.referenceNo || undefined,
        JobStatusId: form.jobStatusId ? Number(form.jobStatusId) : undefined,
        TransactionDateTime: form.transactionDate ? new Date(form.transactionDate).toISOString() : undefined,
        CustomerId: customerId ? Number(customerId) : undefined,
        JobOrderId: jobOrderId ? Number(jobOrderId) : undefined,
        PaymentTypeParameterId: Number(form.paymentTypeParameterId),
        DepositAmount: Number(form.depositAmount),
        PaymentReferenceNo: !isCash ? form.paymentReferenceNo.trim() || undefined : undefined,
        Description: form.description.trim() || undefined,
      })
      showToast('Deposit saved successfully', 'success')
      onSaved()
      onClose()
    } catch (err: any) {
      showToast(err instanceof Error ? err.message : 'Failed to save deposit', 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-black/40" onClick={() => { if (!saving) onClose() }} />
      <div className="relative z-10 w-full max-w-lg rounded-xl bg-white shadow-xl overflow-hidden">

        {/* Header */}
        <div className="bg-gray-100 px-4 py-3 border-b flex items-center justify-between">
          <div className="text-sm font-semibold text-slate-700">Create Deposit</div>
          <button
            type="button"
            onClick={() => { if (!saving) onClose() }}
            disabled={saving}
            className="text-slate-400 hover:text-slate-600 disabled:opacity-50"
          >
            <X size={16} />
          </button>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-12">
            <div className="inline-flex items-center gap-2 text-sm text-slate-500">
              <Loader2 size={16} className="animate-spin" />
              Loading...
            </div>
          </div>
        ) : (
          <div className="p-4 flex flex-col gap-4">

            {/* Row 1: Reference No + Transaction Date */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-700">Reference No.</label>
                <div className="mt-2 flex items-center gap-2 bg-slate-50 border rounded px-3 py-2">
                  <Hash className="text-slate-400 shrink-0" size={15} />
                  <input
                    value={form.referenceNo}
                    readOnly
                    className="w-full bg-transparent outline-none text-sm text-slate-500 cursor-default"
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700">Transaction Date</label>
                <div className="mt-2 flex items-center gap-2 bg-white border rounded px-3 py-2">
                  <Calendar className="text-slate-400 shrink-0" size={15} />
                  <input
                    type="date"
                    value={form.transactionDate}
                    onChange={e => updateField('transactionDate', e.target.value)}
                    className="w-full bg-transparent outline-none text-sm"
                  />
                </div>
              </div>
            </div>

            {/* Row 2: Payment Type + Deposit Amount */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-700">Payment Type <span className="text-rose-600">*</span></label>
                <SearchableSelect
                  options={paymentTypeOptions}
                  value={form.paymentTypeParameterId}
                  onChange={handlePaymentTypeChange}
                  onClear={() => handlePaymentTypeChange('')}
                  placeholder="Select type"
                  icon={<CreditCard size={15} />}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700">Deposit Amount <span className="text-rose-600">*</span></label>
                <div className="mt-2 flex items-center gap-2 bg-white border rounded px-3 py-2">
                  <DollarSign className="text-slate-400 shrink-0" size={15} />
                  <CurrencyInput
                    value={form.depositAmount}
                    onChange={v => updateField('depositAmount', v)}
                  />
                </div>
                {grandTotal != null && grandTotal > 0 && (
                  <p className="mt-1 text-xs text-slate-400">
                    JO total: {new Intl.NumberFormat('en-US', { minimumFractionDigits: 2 }).format(grandTotal)}
                  </p>
                )}
              </div>
            </div>

            {/* Row 3: Payment Reference No */}
            <div>
              <label className="block text-sm font-medium text-slate-700">
                Payment Reference No.{!isCash && form.paymentTypeParameterId && <span className="text-rose-600"> *</span>}
              </label>
              <div className={`mt-2 flex items-center gap-2 border rounded px-3 py-2 ${isCash ? 'bg-slate-50' : 'bg-white'}`}>
                <File className="text-slate-400 shrink-0" size={15} />
                <input
                  placeholder={isCash ? 'N/A for cash' : 'Reference number'}
                  value={isCash ? '' : form.paymentReferenceNo}
                  onChange={e => updateField('paymentReferenceNo', e.target.value)}
                  disabled={isCash}
                  className="w-full bg-transparent outline-none text-sm disabled:text-slate-400 disabled:cursor-not-allowed"
                />
              </div>
            </div>

            {/* Row 4: Description */}
            <div>
              <label className="block text-sm font-medium text-slate-700">Description</label>
              <div className="mt-2 bg-white border rounded">
                <textarea
                  value={form.description}
                  onChange={e => updateField('description', e.target.value)}
                  placeholder="Optional description"
                  className="w-full p-3 bg-transparent outline-none h-16 text-sm resize-none"
                />
              </div>
            </div>

          </div>
        )}

        {/* Footer */}
        {!loading && (
          <div className="flex items-center justify-end gap-3 border-t bg-slate-50 px-4 py-3">
            <button
              type="button"
              onClick={() => { if (!saving) onClose() }}
              disabled={saving}
              className="px-4 py-2 rounded border bg-white text-slate-700 text-sm hover:bg-slate-50 disabled:opacity-60"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="px-4 py-2 rounded bg-bosch-blue text-white text-sm hover:opacity-90 disabled:opacity-70 inline-flex items-center gap-2"
            >
              {saving && <Loader2 size={14} className="animate-spin" />}
              {saving ? 'Saving...' : 'Save Deposit'}
            </button>
          </div>
        )}

      </div>
    </div>
  )
}
