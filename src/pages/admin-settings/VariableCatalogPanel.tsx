import { useMemo, useState } from 'react'
import {
  AlertCircle, Braces, Info, Layers, LockKeyhole, Pencil, Plus, RefreshCw,
  Search, Trash2, Variable, X,
} from 'lucide-react'
import { useApi } from '../../api/ApiProvider'
import { useApiQuery } from '../../api/useApiQuery'
import { useWorkspace } from '../../api/WorkspaceContext'
import type { GlobalVariableDefinition } from '../../types/mentoramp-api'

const KIND_OPTIONS = [
  'input', 'assumption', 'factor', 'formula', 'output', 'lookup',
  'manual', 'prior_output', 'scenario', 'context', 'valuation',
] as const

const DATA_TYPE_OPTIONS = ['number', 'string', 'boolean', 'date', 'vector', 'table'] as const

const ROW_CAP = 120

type VariableForm = {
  name: string
  label: string
  kind: string
  dataType: string
  required: boolean
  defaultValue: string
  description: string
  dependencies: string
  productApplicability: string
  basisApplicability: string
  source: string
}

const blankForm: VariableForm = {
  name: '', label: '', kind: 'input', dataType: 'number', required: true, defaultValue: '',
  description: '', dependencies: '', productApplicability: '', basisApplicability: '', source: '',
}

const csvList = (raw: string) => raw.split(',').map(value => value.trim()).filter(Boolean)
const csvText = (values: string[] | undefined) => (values ?? []).join(', ')
const yesNo = (value: boolean | undefined) => (value === undefined ? '—' : value ? 'Yes' : 'No')

function parseDefault(raw: string, dataType: string): unknown {
  const trimmed = raw.trim()
  if (!trimmed) return null
  if (dataType === 'number') {
    const numeric = Number(trimmed)
    if (!Number.isFinite(numeric)) throw new Error('Default value must be a number for the number data type.')
    return numeric
  }
  if (dataType === 'boolean') {
    const lowered = trimmed.toLowerCase()
    if (['true', '1', 'yes'].includes(lowered)) return true
    if (['false', '0', 'no'].includes(lowered)) return false
    throw new Error('Default value must be true or false for the boolean data type.')
  }
  if (dataType === 'vector' || dataType === 'table') {
    const parsed: unknown = JSON.parse(trimmed)
    if (parsed == null || typeof parsed !== 'object') throw new Error('Vector and table defaults must be JSON arrays or objects.')
    return parsed
  }
  return trimmed
}

function parseSource(raw: string): Record<string, unknown> | null {
  const trimmed = raw.trim()
  if (!trimmed) return null
  const parsed: unknown = JSON.parse(trimmed)
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Source must be a JSON object, for example {"type":"input","column_name":"premium"}.')
  return parsed as Record<string, unknown>
}

export function VariableCatalogPanel({ onNotify }: { onNotify: (message: string) => void }) {
  const { request, user } = useApi()
  const { products } = useWorkspace()
  const isAdmin = (user?.roles ?? []).some(role => role.toLowerCase() === 'admin')
  const [kindFilter, setKindFilter] = useState('')
  const [productFilter, setProductFilter] = useState('')
  const [search, setSearch] = useState('')
  const [selectedName, setSelectedName] = useState('')
  const [form, setForm] = useState<VariableForm>(blankForm)
  const [editingName, setEditingName] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [formError, setFormError] = useState('')
  const [actionError, setActionError] = useState('')

  // The product query parameter is applied client-side: /v1/variables/?product=... currently
  // returns 500 from the backend, while ?kind=... is supported server-side.
  const listPath = `/v1/variables/${kindFilter ? `?kind=${encodeURIComponent(kindFilter)}` : ''}`
  const variablesQuery = useApiQuery<GlobalVariableDefinition[]>(listPath)
  const detailQuery = useApiQuery<GlobalVariableDefinition>(selectedName ? `/v1/variables/${encodeURIComponent(selectedName)}` : null)

  const all = useMemo(() => variablesQuery.data ?? [], [variablesQuery.data])
  const detail = detailQuery.data
  const editing = useMemo(() => all.find(variable => variable.name === editingName) ?? null, [all, editingName])
  const rows = useMemo(() => {
    const term = search.trim().toLowerCase()
    return all.filter(variable => {
      if (productFilter && !(variable.product_applicability ?? []).some(value => value.toUpperCase() === productFilter.toUpperCase())) return false
      if (!term) return true
      return [variable.name, variable.label, variable.description].some(value => (value ?? '').toLowerCase().includes(term))
    })
  }, [all, productFilter, search])
  const visibleRows = rows.slice(0, ROW_CAP)
  const productOptions = useMemo(() => {
    const discovered = new Set<string>()
    for (const variable of all) for (const value of variable.product_applicability ?? []) discovered.add(value)
    return [...new Set([...products, ...discovered])]
  }, [all, products])

  const updateForm = (patch: Partial<VariableForm>) => setForm(current => ({ ...current, ...patch }))

  const startEdit = (variable: GlobalVariableDefinition) => {
    setEditingName(variable.name)
    setSelectedName(variable.name)
    setFormError('')
    setForm({
      name: variable.name,
      label: variable.label ?? '',
      kind: variable.kind,
      dataType: variable.data_type,
      required: variable.required ?? false,
      defaultValue: variable.default_value == null ? '' : typeof variable.default_value === 'object' ? JSON.stringify(variable.default_value) : String(variable.default_value),
      description: variable.description ?? '',
      dependencies: csvText(variable.dependencies),
      productApplicability: csvText(variable.product_applicability),
      basisApplicability: csvText(variable.basis_applicability),
      source: variable.source ? JSON.stringify(variable.source, null, 2) : '',
    })
  }

  const cancelEdit = () => {
    setEditingName(null)
    setForm(blankForm)
    setFormError('')
  }

  const saveVariable = async () => {
    if (!isAdmin || busy) return
    setFormError('')
    setActionError('')
    const name = form.name.trim()
    if (!name) { setFormError('Enter a variable name (snake_case by convention).'); return }
    let defaultValue: unknown
    let source: Record<string, unknown> | null
    try {
      defaultValue = parseDefault(form.defaultValue, form.dataType)
      source = parseSource(form.source)
    } catch (caught) {
      setFormError(caught instanceof SyntaxError ? `JSON could not be parsed: ${caught.message}` : (caught instanceof Error ? caught.message : 'Check the default value and source fields.'))
      return
    }
    setBusy(true)
    try {
      if (editing) {
        // PUT /v1/variables/{name} accepts the storage column names; definition-style keys such
        // as `label` / `kind` are ignored by the backend, and `dependencies` / `source` cannot be
        // updated through this endpoint.
        const updates: Record<string, unknown> = {}
        if (form.label !== (editing.label ?? '')) updates.display_name = form.label || null
        if (form.kind !== editing.kind) updates.source_type = form.kind
        if (form.dataType !== editing.data_type) updates.data_type = form.dataType
        if (form.required !== (editing.required ?? false)) updates.required = form.required
        if (form.description !== (editing.description ?? '')) updates.description = form.description || null
        if (defaultValue !== (editing.default_value ?? null)) updates.default_value = { value: defaultValue }
        const productApplicability = csvList(form.productApplicability)
        if (productApplicability.join(',') !== (editing.product_applicability ?? []).join(',')) updates.product_applicability = productApplicability
        const basisApplicability = csvList(form.basisApplicability)
        if (basisApplicability.join(',') !== (editing.basis_applicability ?? []).join(',')) updates.basis_applicability = basisApplicability
        if (!Object.keys(updates).length) {
          setFormError('Nothing changed, so no PUT request was sent.')
          return
        }
        await request<GlobalVariableDefinition>(`/v1/variables/${encodeURIComponent(editing.name)}`, {
          method: 'PUT',
          body: JSON.stringify(updates),
        })
        onNotify(`Variable ${editing.name} updated`)
        cancelEdit()
      } else {
        // `id` is required by the request schema but is regenerated by the registry.
        const body = {
          id: crypto.randomUUID(),
          name,
          label: form.label.trim() || null,
          kind: form.kind,
          data_type: form.dataType,
          source,
          dependencies: csvList(form.dependencies),
          required: form.required,
          default_value: defaultValue,
          product_applicability: csvList(form.productApplicability),
          basis_applicability: csvList(form.basisApplicability),
          description: form.description.trim() || null,
          status: 'valid' as const,
        }
        await request<GlobalVariableDefinition>('/v1/variables/', { method: 'POST', body: JSON.stringify(body) })
        onNotify(`Variable ${body.name} registered`)
        setForm(blankForm)
        setEditingName(null)
      }
      variablesQuery.refetch()
      if (selectedName) detailQuery.refetch()
    } catch (caught) {
      setActionError(caught instanceof Error ? caught.message : 'Could not save the variable.')
    } finally {
      setBusy(false)
    }
  }

  const deleteVariable = async (variable: GlobalVariableDefinition) => {
    if (!isAdmin || busy) return
    if (!window.confirm(`Delete "${variable.name}" from the global variable catalog?\n\nThe catalog entry is soft-deleted and every consumer of this semantic name loses its definition.`)) return
    setBusy(true)
    setActionError('')
    try {
      await request(`/v1/variables/${encodeURIComponent(variable.name)}`, { method: 'DELETE' })
      if (selectedName === variable.name) setSelectedName('')
      if (editingName === variable.name) cancelEdit()
      onNotify(`Variable ${variable.name} deleted`)
      variablesQuery.refetch()
    } catch (caught) {
      setActionError(caught instanceof Error ? caught.message : 'Could not delete the variable.')
    } finally {
      setBusy(false)
    }
  }

  return <section className="admin-panel admin-extras-panel admin-variables-panel">
    <header className="admin-panel-heading">
      <div className="admin-extras-heading-copy">
        <h3><Variable size={17} />Variable catalog</h3>
        <small>Global semantic variable registry from /v1/variables/ — what a variable is, not how a model resolves it.</small>
      </div>
      <button className="admin-small-button" disabled={variablesQuery.loading} onClick={variablesQuery.refetch}><RefreshCw size={14} />{variablesQuery.loading ? 'Reloading…' : 'Refresh'}</button>
    </header>

    {!isAdmin && <p className="admin-extras-readonly"><LockKeyhole size={14} />Read-only: registering, updating, or deleting catalog entries is restricted to platform administrators.</p>}
    {actionError && <div className="admin-extras-error" role="alert"><AlertCircle size={15} /><span>{actionError}</span><button aria-label="Dismiss variable catalog error" onClick={() => setActionError('')}><X size={14} /></button></div>}
    {variablesQuery.error && <div className="admin-extras-error" role="alert"><AlertCircle size={15} /><span>Could not load the variable catalog: {variablesQuery.error.message}</span><button onClick={variablesQuery.refetch}>Try again</button></div>}
    {variablesQuery.loading && <div className="admin-extras-loading"><RefreshCw size={15} className="admin-extras-spin" />Loading variable catalog…</div>}

    <div className="admin-extras-filters">
      <label>Kind<select value={kindFilter} onChange={event => { setKindFilter(event.target.value); setSelectedName('') }}><option value="">All kinds</option>{KIND_OPTIONS.map(kind => <option key={kind} value={kind}>{kind}</option>)}</select></label>
      <label>Product<select value={productFilter} onChange={event => setProductFilter(event.target.value)}><option value="">All products</option>{productOptions.map(product => <option key={product} value={product}>{product}</option>)}</select></label>
      <label className="admin-extras-search">Name / label / description<div><Search size={14} /><input value={search} onChange={event => setSearch(event.target.value)} placeholder="Filter the loaded catalog" /></div></label>
    </div>
    <div className="admin-extras-meta">
      <span><b>{all.length}</b> catalog entr{all.length === 1 ? 'y' : 'ies'} loaded{kindFilter ? ` · kind ${kindFilter}` : ''}</span>
      <span><b>{rows.length}</b> match{rows.length === 1 ? ' filter' : ' filters'}</span>
      {rows.length > visibleRows.length && <span>Showing first {visibleRows.length}</span>}
    </div>

    {!variablesQuery.loading && !variablesQuery.error && (
      visibleRows.length
        ? <div className="admin-extras-table-wrap is-tall"><table className="admin-extras-table admin-variables-table">
          <thead><tr><th>Name</th><th>Label</th><th>Kind</th><th>Data type</th><th>Required</th><th>Status</th><th>Description</th>{isAdmin && <th aria-label="Actions" />}</tr></thead>
          <tbody>{visibleRows.map(variable => <tr key={variable.name} className={selectedName === variable.name ? 'is-selected' : ''}>
            <td><button className="admin-extras-link" onClick={() => setSelectedName(variable.name)} title={`GET /v1/variables/${variable.name}`}>{variable.name}</button></td>
            <td>{variable.label || '—'}</td>
            <td><i className={`admin-extras-tag tag-${variable.kind}`}>{variable.kind}</i></td>
            <td>{variable.data_type}</td>
            <td>{yesNo(variable.required)}</td>
            <td><i className={`admin-extras-status status-${variable.status ?? 'valid'}`}>{variable.status ?? '—'}</i></td>
            <td className="is-wide" title={variable.description ?? undefined}>{variable.description || '—'}</td>
            {isAdmin && <td className="admin-extras-row-actions">
              <button className="admin-extras-icon-button" onClick={() => startEdit(variable)} disabled={busy} aria-label={`Edit variable ${variable.name}`}><Pencil size={14} />Edit</button>
              <button className="admin-extras-icon-button is-danger" onClick={() => void deleteVariable(variable)} disabled={busy} aria-label={`Delete variable ${variable.name}`}><Trash2 size={14} />Delete</button>
            </td>}
          </tr>)}</tbody>
        </table></div>
        : <div className="admin-extras-empty"><Variable size={20} /><span>{all.length ? 'No variables match the current filters.' : 'The variable catalog is empty.'}</span></div>
    )}

    {selectedName && <div className="admin-extras-detail">
      <div className="admin-extras-detail-heading"><h4><Braces size={15} />{selectedName}</h4><button aria-label="Close variable detail" onClick={() => setSelectedName('')}><X size={15} /></button></div>
      {detailQuery.loading && <div className="admin-extras-loading"><RefreshCw size={14} className="admin-extras-spin" />Loading definition…</div>}
      {detailQuery.error && <div className="admin-extras-error" role="alert"><AlertCircle size={14} /><span>{detailQuery.error.message}</span></div>}
      {detail && <><dl className="admin-extras-detail-list">
        <div><dt>Label</dt><dd>{detail.label || '—'}</dd></div>
        <div><dt>Kind</dt><dd>{detail.kind}</dd></div>
        <div><dt>Data type</dt><dd>{detail.data_type}</dd></div>
        <div><dt>Required</dt><dd>{yesNo(detail.required)}</dd></div>
        <div><dt>Default value</dt><dd>{detail.default_value == null ? '—' : typeof detail.default_value === 'object' ? JSON.stringify(detail.default_value) : String(detail.default_value)}</dd></div>
        <div><dt>Status</dt><dd>{detail.status ?? '—'}</dd></div>
        <div><dt>Products</dt><dd>{detail.product_applicability?.length ? detail.product_applicability.join(', ') : 'All products'}</dd></div>
        <div><dt>Bases</dt><dd>{detail.basis_applicability?.length ? detail.basis_applicability.join(', ') : 'No basis restriction'}</dd></div>
        <div><dt>Dependencies</dt><dd>{detail.dependencies?.length ? detail.dependencies.join(', ') : 'None'}</dd></div>
        <div><dt>Description</dt><dd>{detail.description || '—'}</dd></div>
      </dl><details className="admin-extras-json"><summary>Raw definition (source, IDs, status)</summary><pre>{JSON.stringify(detail, null, 2)}</pre></details></>}
    </div>}

    {isAdmin && <form className="admin-extras-form" onSubmit={event => { event.preventDefault(); void saveVariable() }}>
      <div className="admin-extras-form-heading">
        <span className="admin-extras-form-icon">{editing ? <Pencil size={15} /> : <Plus size={15} />}</span>
        <div><h4>{editing ? `Edit ${editing.name}` : 'Register a variable'}</h4><p>{editing
          ? 'PUT /v1/variables/{name} updates the catalog entry. Dependencies and source are model-version concerns and cannot be changed here.'
          : 'POST /v1/variables/ adds a global semantic definition. The backend generates the stored ID.'}</p></div>
        {editing && <button type="button" className="admin-extras-cancel" onClick={cancelEdit} disabled={busy}><X size={14} />Cancel edit</button>}
      </div>
      <div className="admin-extras-form-grid">
        <label>Name<input value={form.name} onChange={event => updateForm({ name: event.target.value })} maxLength={255} placeholder="account_value_open" disabled={busy || Boolean(editing)} required /></label>
        <label>Label<input value={form.label} onChange={event => updateForm({ label: event.target.value })} maxLength={255} placeholder="Account Value Open" disabled={busy} /></label>
        <label>Kind<select value={form.kind} onChange={event => updateForm({ kind: event.target.value })} disabled={busy}>{KIND_OPTIONS.map(kind => <option key={kind} value={kind}>{kind}</option>)}</select></label>
        <label>Data type<select value={form.dataType} onChange={event => updateForm({ dataType: event.target.value })} disabled={busy}>{DATA_TYPE_OPTIONS.map(type => <option key={type} value={type}>{type}</option>)}</select></label>
        <label>Default value<input value={form.defaultValue} onChange={event => updateForm({ defaultValue: event.target.value })} placeholder="Optional" disabled={busy} /></label>
        <label className="admin-extras-check"><input type="checkbox" checked={form.required} onChange={event => updateForm({ required: event.target.checked })} disabled={busy} />Required input</label>
        <label>Dependencies (CSV)<input value={form.dependencies} onChange={event => updateForm({ dependencies: event.target.value })} placeholder="premium, issue_age" disabled={busy || Boolean(editing)} /></label>
        <label>Products (CSV)<input value={form.productApplicability} onChange={event => updateForm({ productApplicability: event.target.value })} placeholder="MYGA, FIA" disabled={busy} /></label>
        <label>Bases (CSV)<input value={form.basisApplicability} onChange={event => updateForm({ basisApplicability: event.target.value })} placeholder="statutory, gaap" disabled={busy} /></label>
        <label className="admin-extras-span">Description<input value={form.description} onChange={event => updateForm({ description: event.target.value })} placeholder="What this variable means" disabled={busy} /></label>
        <label className="admin-extras-span">Source (JSON)<textarea rows={2} value={form.source} onChange={event => updateForm({ source: event.target.value })} placeholder='{"type":"input","column_name":"premium"}' disabled={busy || Boolean(editing)} spellCheck={false} /></label>
      </div>
      <p className="admin-extras-warning"><Info size={14} />Catalog entries are global: they describe semantics for every project and never resolve a runtime value. <Layers size={13} /> Model-specific defaults and formulas live in model-version variables.</p>
      {formError && <p role="alert" className="admin-extras-error"><AlertCircle size={14} /><span>{formError}</span></p>}
      <div className="admin-extras-form-actions">
        <button className="admin-primary-button" type="submit" disabled={busy}><Plus size={16} />{busy ? 'Saving…' : editing ? 'Save changes' : 'Register variable'}</button>
        <span className="admin-extras-form-note">Every write is recorded in the audit log.</span>
      </div>
    </form>}
  </section>
}

export default VariableCatalogPanel
