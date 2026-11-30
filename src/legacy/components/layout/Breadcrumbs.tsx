// @ts-nocheck
import React, { useEffect, useState } from 'react'
import { useLocation, Link } from 'react-router-dom'
import configService from '../../services/configService'


export default function Breadcrumbs() {
  const loc = useLocation()
  const parts = loc.pathname.split('/').filter(Boolean)
  const [loadedNames, setLoadedNames] = useState<Record<string, string>>({})
  const LABELS: Record<string, string> = {
    dashboard: 'Dashboard',
    customers: 'Customers',
    customer: 'Customer',
    vehicles: 'Vehicles',
    operations: 'Operations',
    management: 'Management',
    reports: 'Reports',
    configuration: 'Configuration',
    administrators: 'Administrators',
  }

  function prettify(segment: string) {
    return segment.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase())
  }

  function toTitleCase(s: string) {
    if (!s) return s
    return s.split(/\s+/).map(w => {
      if (!w) return ''
      return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()
    }).join(' ')
  }

  // Fetch resource name for configuration detail pages in an effect to avoid
  // triggering setState (via loadingManager) during render.
  useEffect(() => {
    if (parts[0] !== 'configuration' || !parts[2] || parts[2] === 'add') return
    const resource = parts[1]
    const id = parts[2]
    if (loadedNames[id]) return

    let mounted = true
    ;(async () => {
      try {
        let data: any = null
        switch (resource) {
          case 'parameters': data = await configService.getParameter(id); break
          case 'parameter-groups': data = await configService.getParameterGroup(id); break
          case 'vehicle-makes': data = await configService.getVehicleMake(id); break
          case 'vehicle-models': data = await configService.getVehicleModel(id); break
          case 'unit-of-measures': data = await configService.getUnitOfMeasure(id); break
          case 'job-statuses': data = await configService.getJobStatus(id); break
          case 'inspection-templates': data = await configService.getInspectionChecklistTemplate(id); break
          case 'product-groups': data = await configService.getProductGroup(id); break
          case 'product-categories': data = await configService.getProductCategory(id); break
          case 'service-categories': data = await configService.getServiceCategory(id); break
          case 'service-groups': data = await configService.getServiceGroup(id); break
          default: data = null
        }
        let name: any = null
        if (resource === 'parameters') {
          name = data?.parameterGroup?.name || data?.name || data?.code || data?.title || data?.description
        } else {
          name = data?.name || data?.parameterGroup?.name || data?.code || data?.title || data?.description
        }
        if (mounted && name) setLoadedNames(s => ({ ...s, [id]: toTitleCase(String(name)) }))
      } catch (e) { /* ignore */ }
    })()

    return () => { mounted = false }
  }, [loc.pathname])

  let acc = ''
  const SKIP_TOP_LEVEL = new Set(['operations', 'management', 'reports', 'configuration', 'administrators'])
  const crumbs: Array<{ path: string; label: string; isLast: boolean }> = []

  for (let i = 0; i < parts.length; i++) {
    const p = parts[i]
    acc += `/${p}`
    const isLast = i === parts.length - 1

    if (i === 0 && SKIP_TOP_LEVEL.has(p)) continue

    if (i === 0 && (p === 'customers' || p === 'customer')) {
      crumbs.push({ path: '/customers', label: 'Customers', isLast })
      continue
    }

    if (i === 1 && parts[0] === 'administrators' && p === 'company') {
      crumbs.push({ path: '/administrators/company-information', label: 'Company Information', isLast })
      continue
    }

    if (i === 2 && parts[0] === 'administrators' && parts[1] === 'company') {
      crumbs.push({ path: acc, label: p, isLast })
      continue
    }

    if (i === 1 && (parts[0] === 'customers' || parts[0] === 'customer')) {
      const second = parts[1]
      let label = ''
      if (second === 'add') label = 'Add'
      else if (/^\d+$/.test(second)) label = second
      else label = LABELS[second] || prettify(second)
      crumbs.push({ path: acc, label, isLast })
      continue
    }

    if (parts[0] === 'configuration' && i === 2 && p !== 'add') {
      crumbs.push({ path: acc, label: loadedNames[p] || p, isLast })
      continue
    }

    let label = LABELS[p] || prettify(p)
    let pathForCrumb = acc
    if (p === 'company' && parts[0] === 'administrators') {
      label = 'Company Information'
      pathForCrumb = '/administrators/company-information'
    }
    crumbs.push({ path: pathForCrumb, label, isLast })
  }

  return (
    <nav className="text-sm text-slate-500">
      <Link to="/dashboard" className="text-slate-400">Home</Link>
      {crumbs.map((c, i) => (
        <span key={i} className="ml-2">
          <span className="text-slate-400">/</span>&nbsp;
          {c.isLast ? (
            <span className="capitalize text-slate-700">{c.label}</span>
          ) : (
            <Link to={c.path} className="text-slate-500">{c.label}</Link>
          )}
        </span>
      ))}
    </nav>
  )
}
