// @ts-nocheck
import React, { useState, useEffect } from 'react'
import { useParams, useNavigate, useLocation } from 'react-router-dom'
import { Layers, Truck, Car, Grid3x3 } from 'lucide-react'
import { useToast } from '../../contexts/toast'
import configService from '../../services/configService'
import { useAuth } from '../../auth/useAuth'
import getCurrentUserId from '../../auth/getCurrentUserId'
import VehicleModelApplicableProductsTable from '../../components/tables/VehicleModelApplicableProductsTable'
import SearchableSelect from '../../components/ui/SearchableSelect'

const TABS = ['General Information', 'Applicable Products']

export default function ManageVehicleModels(){
  const params = useParams()
  const navigate = useNavigate()
  const id = params.id
  const location = useLocation()
  const isAdd = id === 'add' || (!id && location.pathname?.endsWith('/add'))
  const { showToast } = useToast()
  const { user } = useAuth()
  const currentUserId = getCurrentUserId(user)
  const visibleTabs = isAdd ? [TABS[0]] : TABS

  const [form, setForm] = useState({ name: '', vehicleMake: '', description: '', bodyType: '', classification: '', sizeCategory: '' })
  const [activeTab, setActiveTab] = useState(0)
  const [errors, setErrors] = useState<{ name?: string; description?: string }>({})
  const [vehicleMakes, setVehicleMakes] = useState<any[]>([])
  const [bodyTypes, setBodyTypes] = useState<any[]>([])
  const [classifications, setClassifications] = useState<any[]>([])

  useEffect(()=>{
    if (!id || isAdd) return
    ;(async ()=>{
      try{
        const data: any = await configService.getVehicleModel(id as string)
        if (data) setForm({
          name: data.name ?? '',
          vehicleMake: String(data.vehicleMakeId ?? data.vehicleMake?.id ?? data.vehicleMake ?? ''),
          description: data.description ?? '',
          bodyType: String(data.bodyParameterId ?? data.bodyParameter?.id ?? data.bodyTypeParameterId ?? data.bodyTypeParameter?.id ?? data.bodyType ?? ''),
          classification: String(data.classificationParameterId ?? data.classificationParameter?.id ?? data.classification ?? ''),
          sizeCategory: data.sizeCategory ?? '',
        })
      }catch(e){ showToast('Error loading Vehicle Model', 'error') }
    })()
  },[id, location.pathname])

  useEffect(()=>{
    let mounted = true
    ;(async ()=>{
      try{
        const makes: any = await configService.getVehicleMakes()
        if (mounted && Array.isArray(makes)) setVehicleMakes(makes)
        const params: any = await configService.getParameters()
        if (!mounted) return
        if (Array.isArray(params)){
          const bodies = params.filter((p:any)=> {
            const pg = (p.parameterGroup && p.parameterGroup.name) || p.parameterGroupName || ''
            return String(pg).toLowerCase().includes('body')
          })
          const classes = params.filter((p:any)=> {
            const pg = (p.parameterGroup && p.parameterGroup.name) || p.parameterGroupName || ''
            return String(pg).toLowerCase().includes('class')
          })
          setBodyTypes(bodies)
          setClassifications(classes)
        }
      }catch(e){ /* ignore */ }
    })()
    return ()=>{ mounted = false }
  },[])

  function updateField(key: string, value: any){ setForm(f=> ({ ...f, [key]: value})); setErrors(e=> ({ ...e, [key]: '' })) }

  const BODY_SIZE_MAP: Record<string, string> = {
    HATCH: 'S', SEDAN: 'M', COUPE: 'M', CONV: 'M', CROSS: 'M', WAGON: 'M',
    MPV: 'L', SUV: 'L', PICKUP: 'XL', VAN: 'XXL',
  }

  function handleBodyTypeChange(v: string) {
    const bt = bodyTypes.find((b: any) => String(b.id) === v)
    const code = (bt?.code ?? bt?.Code ?? '').toUpperCase()
    const size = BODY_SIZE_MAP[code] ?? ''
    setForm(f => ({ ...f, bodyType: v, sizeCategory: size || f.sizeCategory }))
    setErrors(e => ({ ...e, bodyType: '' }))
  }

  useEffect(() => {
    if (activeTab > visibleTabs.length - 1) setActiveTab(0)
  }, [activeTab, visibleTabs.length])

  function validate(){ const e: any = {}; if (!form.name || !String(form.name).trim()) e.name = 'Required'; if (!form.description || !String(form.description).trim()) e.description = 'Required'; setErrors(e); return Object.keys(e).length === 0 }

  async function handleSave(){
    if (!validate()){ showToast('Please fill required fields', 'error'); return }
    try{
      const body: any = { name: form.name, description: form.description }
      if (form.vehicleMake) {
        body.vehicleMakeId = Number(form.vehicleMake)
        body.VehicleMakeId = Number(form.vehicleMake)
      }
      if (form.bodyType) {
        body.bodyTypeParameterId = Number(form.bodyType)
        body.bodyParameterId = Number(form.bodyType)
        body.BodyParameterId = Number(form.bodyType)
        body.bodyTypeParameterID = Number(form.bodyType)
      }
      if (form.classification) {
        body.classificationParameterId = Number(form.classification)
        body.ClassificationParameterId = Number(form.classification)
      }
      body.sizeCategory = form.sizeCategory || null
      if (isAdd && typeof currentUserId === 'number') body.createdById = currentUserId
      if (!isAdd && typeof currentUserId === 'number') body.updatedById = currentUserId
      if (isAdd) await configService.createVehicleModel(body)
      else await configService.updateVehicleModel(id as string, body)
      showToast(isAdd ? 'Vehicle Model added' : 'Vehicle Model updated', 'success')
      navigate('/configuration/vehicle-models')
    }catch(e){ showToast('Error saving Vehicle Model', 'error') }
  }

  return (
    <div>
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">{isAdd ? 'Add Vehicle Model' : 'Manage Vehicle Model'}</h2>
      </div>

      <div className="mt-4">
        <div className="border-b border-slate-200">
          <nav className="flex -mb-px space-x-2">
            {visibleTabs.map((tab, index) => (
              <button
                key={tab}
                type="button"
                onClick={() => setActiveTab(index)}
                className={`px-4 py-2 ${activeTab === index ? 'border-b-2 border-bosch-blue text-bosch-blue' : 'text-slate-600 hover:text-bosch-blue'}`}
              >
                {tab}
              </button>
            ))}
          </nav>
        </div>

        <div className="mt-6 flex flex-col gap-4">
          {activeTab === 0 && (
            <>
              <div className="bg-white rounded shadow-sm">
                <div className="rounded border overflow-hidden">
                  <div className="bg-gray-100 px-4 py-2 flex items-center">
                    <div className="text-sm font-medium text-slate-700">General Information</div>
                  </div>
                  <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-slate-700">Name <span className="text-rose-600">*</span></label>
                      <div className="mt-2 flex items-center gap-2 bg-white border rounded px-3 py-2">
                        <Layers className="text-slate-400 shrink-0" size={16} />
                        <input placeholder="Name" value={form.name} onChange={e=>updateField('name', e.target.value)} className="w-full bg-transparent outline-none text-sm" />
                      </div>
                      {errors.name && <div className="text-rose-600 text-sm mt-1">{errors.name}</div>}
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-slate-700">Vehicle Make</label>
                      <SearchableSelect
                        options={vehicleMakes.map(m => ({ value: String(m.id), label: m.name ?? '' }))}
                        value={form.vehicleMake}
                        onChange={v => updateField('vehicleMake', v)}
                        placeholder="Select vehicle make"
                        icon={<Truck size={16} />}
                        noResultsText="No vehicle makes"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-slate-700">Body Type</label>
                      <SearchableSelect
                        options={bodyTypes.map(b => ({ value: String(b.id), label: b.name ?? '' }))}
                        value={form.bodyType}
                        onChange={handleBodyTypeChange}
                        placeholder="Select body type"
                        icon={<Car size={16} />}
                        noResultsText="No body types"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-slate-700">Size Category</label>
                      <div className="mt-2 flex items-center gap-2 bg-white border rounded px-3 py-2">
                        <select
                          value={form.sizeCategory}
                          onChange={e => updateField('sizeCategory', e.target.value)}
                          className="w-full bg-transparent outline-none text-sm text-slate-700"
                        >
                          <option value="">— None —</option>
                          <option value="S">S — Small (Hatchback)</option>
                          <option value="M">M — Medium (Sedan / Crossover)</option>
                          <option value="L">L — Large (MPV / SUV)</option>
                          <option value="XL">XL — Extra Large (Pickup)</option>
                          <option value="XXL">XXL — Extra Extra Large (Van)</option>
                        </select>
                      </div>
                      {form.sizeCategory && (
                        <p className="text-xs text-slate-400 mt-1">Auto-detected from body type. You can override this.</p>
                      )}
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-slate-700">Classification</label>
                      <SearchableSelect
                        options={classifications.map(c => ({ value: String(c.id), label: c.name ?? '' }))}
                        value={form.classification}
                        onChange={v => updateField('classification', v)}
                        placeholder="Select classification"
                        icon={<Grid3x3 size={16} />}
                        noResultsText="No classifications"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-sm font-medium text-slate-700">Description <span className="text-rose-600">*</span></label>
                      <div className="mt-2 bg-white border rounded">
                        <textarea value={form.description} onChange={e=>updateField('description', e.target.value)} placeholder="Description" className="w-full p-3 bg-transparent outline-none text-sm resize-none h-24" />
                      </div>
                      {errors.description && <div className="text-rose-600 text-sm mt-1">{errors.description}</div>}
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-3 pb-4">
                <button onClick={()=>navigate('/configuration/vehicle-models')} className="px-4 py-2 border rounded bg-white text-slate-700 hover:bg-slate-50 text-sm">Cancel</button>
                <button onClick={handleSave} className="px-4 py-2 bg-bosch-blue text-white rounded hover:opacity-90 text-sm">Save</button>
              </div>
            </>
          )}

          {activeTab === 1 && !isAdd && (
            <VehicleModelApplicableProductsTable vehicleModelId={id} />
          )}
        </div>
      </div>
    </div>
  )
}
