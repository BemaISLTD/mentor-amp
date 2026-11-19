// Live Assumption / Factor Table Explorer (§4.1, handoff §2A/§2E).
// Replaces the static mockups on the "Assumption Tables" and "Factor Tables"
// screens with real Assumption Engine data. All governance display follows
// CONV-02: synthetic or non-production-approved content is never presented as
// production; every result area with governance fields shows the shared badge
// /banner from components/ui/GovernanceBadges.
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Activity,
  Calculator,
  ChevronLeft,
  ChevronRight,
  Database,
  FunctionSquare,
  Gauge,
  Hash,
  LineChart,
  LoaderCircle,
  Percent,
  Search,
  Table2,
  TrendingDown,
  TriangleAlert,
  Upload,
} from 'lucide-react'
import { useApi } from '../../api/ApiProvider'
import { useApiQuery } from '../../api/useApiQuery'
import { useWorkspace } from '../../api/WorkspaceContext'
import { useApp } from '../../context/useApp'
import { GovernanceClassificationBadge, GovernanceNoticeBanner } from '../../components/ui/GovernanceBadges'
import './assumptions-engine.css'

const INTERPOLATION_OPTIONS = ['STEP_FLOOR', 'STEP_NEAREST', 'LINEAR', 'BILINEAR', 'MULTILINEAR']
const BOUNDARY_OPTIONS = ['FAIL_CLOSED', 'CLAMP_TO_BOUNDS', 'EXTRAPOLATE_FLAT']
const RECORDS_LIMIT = 25
const SAMPLE_PREVIEW_SHOWN = 10

/** CONV-02 filter: keep only tables that are non-synthetic AND production approved. */
function isProductionApprovedTable(table) {
  return !table.is_synthetic && table.is_production_approved === true
}

function shapeLabel(shape) {
  return Array.isArray(shape) && shape.length ? shape.join(' × ') : '—'
}

/** Compact actuarial number formatting (rates keep ~6 significant digits). */
function fmtNum(value) {
  if (value === null || value === undefined || value === '') return '—'
  if (typeof value !== 'number' || !Number.isFinite(value)) return String(value)
  if (Number.isInteger(value)) return value.toLocaleString()
  return Number(value.toPrecision(6)).toLocaleString(undefined, { maximumFractionDigits: 8 })
}

function fmtInt(value) {
  return typeof value === 'number' && Number.isFinite(value) ? value.toLocaleString() : '—'
}

function parseNumber(raw) {
  if (raw === null || raw === undefined || String(raw).trim() === '') return null
  const parsed = Number(raw)
  return Number.isFinite(parsed) ? parsed : null
}

/** POST helper mirroring useApiQuery's state shape for action endpoints. */
function useApiAction() {
  const { request } = useApi()
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const run = useCallback(async (path, body) => {
    setBusy(true)
    setError(null)
    try {
      const result = await request(path, { method: 'POST', body: JSON.stringify(body ?? {}) })
      setData(result)
      return result
    } catch (caught) {
      setData(null)
      setError(caught instanceof Error ? caught : new Error('Backend request failed.'))
      return null
    } finally {
      setBusy(false)
    }
  }, [request])
  const reset = useCallback(() => { setData(null); setError(null) }, [])
  return { run, data, error, busy, reset }
}

function AeState({ loading, error, onRetry, children, isEmpty, emptyText, emptyIcon: EmptyIcon }) {
  if (loading) return <p className="ae-state" role="status"><LoaderCircle size={15} className="ae-spin" />Loading from the Assumption Engine…</p>
  if (error) return <div className="ae-error" role="alert"><TriangleAlert size={15} /><span>{error.message}</span>{onRetry && <button type="button" onClick={onRetry}>Retry</button>}</div>
  if (isEmpty) return <p className="ae-state ae-empty">{EmptyIcon && <EmptyIcon size={15} />}{emptyText}</p>
  return children
}

function AeField({ label, hint, children }) {
  return <label className="ae-field"><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>
}

function AeResultRow({ label, value, mono }) {
  return <div className="ae-result-row"><span>{label}</span><b className={mono ? 'ae-mono' : undefined}>{value}</b></div>
}

function AeSubmit({ busy, disabled, children }) {
  return <button type="submit" className="ae-primary" disabled={busy || disabled}>{busy ? <LoaderCircle size={15} className="ae-spin" /> : <Hash size={15} />}{children}</button>
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export function AssumptionsEngine({ kind = 'assumption', onNotify, onOpenDataManager, onReturnToProjection }) {
  const isAssumption = kind !== 'factor'
  const { projectId } = useWorkspace()
  const tablesQuery = useApiQuery(projectId ? `/v1/projects/${encodeURIComponent(projectId)}/assumptions/tables` : null)

  const [productionOnly, setProductionOnly] = useState(false)
  const [tableSearch, setTableSearch] = useState('')
  const [selectedTableId, setSelectedTableId] = useState(null)

  const allTables = useMemo(() => {
    const data = tablesQuery.data
    if (!data) return []
    return [
      ...(data.project_tables ?? []).map(table => ({ ...table, _group: 'Project override' })),
      ...(data.global_reference_tables ?? []).map(table => ({ ...table, _group: 'Global reference' })),
    ]
  }, [tablesQuery.data])

  const visibleTables = useMemo(() => {
    const needle = tableSearch.trim().toLowerCase()
    return allTables.filter(table => {
      if (productionOnly && !isProductionApprovedTable(table)) return false
      if (!needle) return true
      return `${table.version_label} ${table.table_id} ${table.source_reference} ${table.status}`.toLowerCase().includes(needle)
    })
  }, [allTables, productionOnly, tableSearch])

  // Auto-select the first table once the registry loads (or when the current
  // selection disappears after a project switch).
  useEffect(() => {
    if (!tablesQuery.data) return
    if (selectedTableId && allTables.some(table => table.table_id === selectedTableId)) return
    setSelectedTableId(allTables[0]?.table_id ?? null)
  }, [tablesQuery.data, allTables, selectedTableId])

  const detailPath = selectedTableId ? `/v1/assumptions/tables/${encodeURIComponent(selectedTableId)}` : null
  const detailQuery = useApiQuery(detailPath)
  const selectedTable = allTables.find(table => table.table_id === selectedTableId) ?? detailQuery.data ?? null

  return <div className="ae-root">
    {tablesQuery.data?.notice && <div className="ae-notice"><Activity size={14} /><span>{tablesQuery.data.notice}</span></div>}

    <section className="ae-card" aria-label="Assumption engine table library">
      <div className="ae-card-head">
        <h2>{isAssumption ? 'Assumption table library' : 'Factor table library'}</h2>
        <span className="ae-count">{visibleTables.length} of {allTables.length} registry tables</span>
      </div>
      <div className="ae-toolbar">
        <label className="ae-search"><Search size={16} /><input value={tableSearch} onChange={event => setTableSearch(event.target.value)} placeholder="Search version label, id, source…" aria-label="Search assumption engine tables" /></label>
        <label className={`ae-toggle${productionOnly ? ' ae-toggle-on' : ''}`} title="CONV-02: hides every table that is synthetic or lacks production approval">
          <input type="checkbox" checked={productionOnly} onChange={event => setProductionOnly(event.target.checked)} />
          <i aria-hidden="true" />
          <span>Production approved only</span>
        </label>
      </div>
      <div className="ae-list-head" aria-hidden="true">
        <span>Table</span><span>Status</span><span>Classification (CONV-02)</span><span>Cells</span><span>Shape</span><span>Effective</span><span>Source</span>
      </div>
      <AeState loading={tablesQuery.loading && !tablesQuery.data} error={tablesQuery.error} onRetry={tablesQuery.refetch}
        isEmpty={!tablesQuery.loading && !tablesQuery.error && visibleTables.length === 0}
        emptyText={productionOnly
          ? 'No non-synthetic, production-approved tables are registered for this project yet. Every seeded table is illustrative (CONV-02), so this view is intentionally empty with the filter on.'
          : 'No registry tables match the current search.'}
        emptyIcon={Table2}>
        <div className="ae-table-list" role="list">
          {visibleTables.map(table => <button key={`${table.scope}-${table.table_id}`} type="button" role="listitem"
            className={`ae-table-row${selectedTableId === table.table_id ? ' ae-row-selected' : ''}`}
            onClick={() => setSelectedTableId(table.table_id)}>
            <span className="ae-table-name"><Table2 size={16} /><b>{table.version_label}</b><small>{table.table_id} · {table._group}</small></span>
            <span className="ae-table-status"><AeStatus status={table.status} /></span>
            <span className="ae-table-class"><GovernanceClassificationBadge isSynthetic={table.is_synthetic} isProductionApproved={table.is_production_approved} classification={table.classification} governanceNotice={table.governance_notice} /></span>
            <span className="ae-table-num" title="Total grid cells">{fmtInt(table.total_cells)}</span>
            <span className="ae-table-num ae-shape" title="Grid shape">{shapeLabel(table.shape)}</span>
            <span className="ae-table-date">{table.effective_date || '—'}</span>
            <span className="ae-table-source" title={table.source_reference}>{table.source_reference || '—'}</span>
          </button>)}
        </div>
      </AeState>
    </section>

    {selectedTableId && <div className="ae-detail-grid">
      <AeTableDetail table={selectedTable} query={detailQuery} kind={kind} onNotify={onNotify} />
      <AeLookupPlayground tableId={selectedTableId} detail={detailQuery.data} loading={detailQuery.loading && !detailQuery.data} error={detailQuery.error} onNotify={onNotify} />
    </div>}

    <AeRecordBrowser kind={kind} projectId={projectId} selectedTableId={selectedTableId} onNotify={onNotify} onOpenDataManager={onOpenDataManager} />

    {isAssumption && <AeCalculators onNotify={onNotify} onReturnToProjection={onReturnToProjection} />}
  </div>
}

function AeStatus({ status }) {
  const approved = status === 'approved' || status === 'validated'
  return <span className={`ae-status${approved ? '' : ' ae-status-warn'}`}><i />{status || 'unknown'}</span>
}

// ---------------------------------------------------------------------------
// Detail panel
// ---------------------------------------------------------------------------

function AeTableDetail({ table, query, kind, onNotify }) {
  const { projectionInputs, updateProjectionInputs } = useApp()
  const detail = query.data
  const display = detail ?? table
  const idList = kind === 'factor' ? (projectionInputs.factorTableIds ?? []) : (projectionInputs.assumptionTableIds ?? [])
  const pinned = idList.includes(display?.table_id)
  const pinLabel = display ? `${display.version_label} (${display.table_id})` : 'table'

  const pinToProjection = () => {
    if (!display) return
    if (display.is_synthetic || !display.is_production_approved) {
      onNotify?.(`${pinLabel} is synthetic / illustrative — pinned for demo use only, never as production-approved input`)
    } else {
      onNotify?.(`${pinLabel} pinned for projection setup`)
    }
    const key = kind === 'factor' ? 'factorTableIds' : 'assumptionTableIds'
    const draftFlag = kind === 'factor' ? 'factorValidated' : 'assumptionValidated'
    updateProjectionInputs(current => ({
      ...current,
      [key]: [display.table_id, ...(current[key] ?? []).filter(id => id !== display.table_id)],
      draft: { ...current.draft, [draftFlag]: current[key]?.[0] === display.table_id ? current.draft[draftFlag] : false },
    }))
  }

  return <section className="ae-card" aria-label="Selected table detail">
    <AeState loading={query.loading && !detail} error={query.error} onRetry={query.refetch} isEmpty={false}>
      {display && <>
        <div className="ae-card-head">
          <div className="ae-detail-title"><Table2 size={19} /><span><h2>{display.version_label}</h2><small>{display.table_id} · {display.scope === 'project' ? `project ${display.project_id}` : 'global reference'}</small></span></div>
          <button type="button" className={`ae-outline${pinned ? ' ae-pinned' : ''}`} onClick={pinToProjection}><Database size={14} />{pinned ? 'Pinned for projection' : 'Pin for projection'}</button>
        </div>
        <GovernanceNoticeBanner notice={display.governance_notice} isSynthetic={display.is_synthetic} isProductionApproved={display.is_production_approved} />
        <dl className="ae-facts">
          <div><dt>Status</dt><dd><AeStatus status={display.status} /></dd></div>
          <div><dt>Fixture registration</dt><dd>{display.fixture_registration_status || '—'}</dd></div>
          <div><dt>Source reference</dt><dd>{display.source_reference || '—'}</dd></div>
          <div><dt>Effective date</dt><dd>{display.effective_date || '—'}</dd></div>
          <div><dt>Created by</dt><dd>{display.created_by || '—'}</dd></div>
          <div><dt>Approved by</dt><dd>{display.approved_by ? `${display.approved_by}${display.approved_at ? ` · ${display.approved_at}` : ''}` : 'No independent approver'}</dd></div>
          <div><dt>Approval authority</dt><dd>{display.approval_authority || '—'}</dd></div>
          <div><dt>Interpolation</dt><dd>{display.interpolation || '—'}</dd></div>
          <div><dt>Boundary policy</dt><dd>{display.boundary_policy || '—'}</dd></div>
          <div><dt>Shape / cells</dt><dd>{shapeLabel(display.shape)} · {fmtInt(display.total_cells)} cells</dd></div>
          <div className="ae-facts-wide"><dt>Fingerprint (SHA-256)</dt><dd className="ae-mono" title={display.fingerprint_sha256}>{display.fingerprint_sha256 || '—'}</dd></div>
        </dl>
        {display.dimensions?.length > 0 && <>
          <h3 className="ae-sub">Dimensions</h3>
          <div className="ae-mini-table"><div className="ae-mini-head"><span>Name</span><span>Type</span><span>Values</span><span>Coverage</span></div>
            {display.dimensions.map(dim => <div key={dim.name} className="ae-mini-row">
              <b>{dim.name}</b>
              <span className="ae-chip">{dim.dimension_type}</span>
              <span>{dim.dimension_type === 'CATEGORICAL'
                ? (dim.values ?? []).slice(0, 8).join(', ') + ((dim.values ?? []).length > 8 ? ' …' : '')
                : (dim.values ?? []).slice(0, 6).join(', ') + ((dim.values ?? []).length > 6 ? ' …' : '')}</span>
              <span>{dim.dimension_type === 'CATEGORICAL' ? `${fmtInt(dim.count)} tokens` : `${fmtNum(dim.min)} – ${fmtNum(dim.max)} (${fmtInt(dim.count)} levels)`}</span>
            </div>)}
          </div>
        </>}
        {detail?.sample_preview && <>
          <h3 className="ae-sub">Sample preview <small>Showing first {Math.min(SAMPLE_PREVIEW_SHOWN, detail.sample_preview.length)} of {detail.sample_preview.length} engine sample coordinates</small></h3>
          {detail.sample_preview.length === 0 ? <p className="ae-state ae-empty">The engine returned no sample coordinates for this table.</p> : <div className="ae-mini-table">
            <div className="ae-mini-head" style={{ gridTemplateColumns: `repeat(${(display.dimensions ?? []).length || 1}, minmax(0,1fr)) minmax(80px,.9fr)` }}>
              {(display.dimensions ?? []).map(dim => <span key={dim.name}>{dim.name}</span>)}<span>value</span>
            </div>
            {detail.sample_preview.slice(0, SAMPLE_PREVIEW_SHOWN).map((row, index) => <div key={index} className="ae-mini-row" style={{ gridTemplateColumns: `repeat(${(display.dimensions ?? []).length || 1}, minmax(0,1fr)) minmax(80px,.9fr)` }}>
              {(display.dimensions ?? []).map(dim => <span key={dim.name}>{row.coordinates?.[dim.name] ?? '—'}</span>)}
              <b>{fmtNum(row.value)}</b>
            </div>)}
          </div>}
        </>}
      </>}
    </AeState>
  </section>
}

// ---------------------------------------------------------------------------
// Lookup playground
// ---------------------------------------------------------------------------

function AeLookupPlayground({ tableId, detail, loading, error, onNotify }) {
  const action = useApiAction()
  const [coords, setCoords] = useState({})
  const [interpolation, setInterpolation] = useState('')
  const [boundary, setBoundary] = useState('')
  const [localError, setLocalError] = useState(null)
  const dimensions = detail?.dimensions ?? []

  useEffect(() => {
    setCoords({})
    setInterpolation('')
    setBoundary('')
    setLocalError(null)
    action.reset()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tableId])

  const submit = async event => {
    event.preventDefault()
    setLocalError(null)
    const coordinates = {}
    for (const dim of dimensions) {
      const raw = coords[dim.name]
      if (raw === undefined || String(raw).trim() === '') { setLocalError(`Enter a value for “${dim.name}”.`); return }
      if (dim.dimension_type === 'CATEGORICAL') coordinates[dim.name] = String(raw)
      else {
        const num = parseNumber(raw)
        if (num === null) { setLocalError(`“${dim.name}” must be a number.`); return }
        coordinates[dim.name] = num
      }
    }
    const body = { coordinates }
    if (interpolation) body.interpolation = interpolation
    if (boundary) body.boundary_policy = boundary
    const result = await action.run(`/v1/assumptions/tables/${encodeURIComponent(tableId)}/lookup`, body)
    if (result) onNotify?.(`Lookup returned ${fmtNum(result.value)} (${result.interpolation_used})`)
  }

  return <section className="ae-card" aria-label="Lookup playground">
    <div className="ae-card-head"><h2><FunctionSquare size={16} /> Lookup playground</h2><span className="ae-count">{tableId}</span></div>
    <AeState loading={loading} error={error} isEmpty={!detail} emptyText="Select a table to build a lookup." emptyIcon={FunctionSquare}>
      <p className="ae-hint">Sends <code>POST /v1/assumptions/tables/{'{table_id}'}/lookup</code>. Leave the overrides blank to use the table&apos;s own {detail ? <>default <b>{detail.interpolation}</b> / <b>{detail.boundary_policy}</b></> : 'defaults'}.</p>
      <form className="ae-form" onSubmit={submit}>
        {dimensions.map(dim => <AeField key={dim.name} label={dim.name} hint={dim.dimension_type === 'CATEGORICAL' ? `${dim.count ?? (dim.values ?? []).length} allowed tokens` : dim.min != null ? `grid spans ${fmtNum(dim.min)} – ${fmtNum(dim.max)}` : undefined}>
          {dim.dimension_type === 'CATEGORICAL'
            ? <select value={coords[dim.name] ?? ''} onChange={event => setCoords(current => ({ ...current, [dim.name]: event.target.value }))}>
              <option value="">Select…</option>
              {(dim.values ?? []).map(value => <option key={value} value={value}>{String(value)}</option>)}
            </select>
            : <input type="number" step={dim.dimension_type === 'INTEGER' ? 1 : 'any'} min={dim.min ?? undefined} max={dim.max ?? undefined} value={coords[dim.name] ?? ''} onChange={event => setCoords(current => ({ ...current, [dim.name]: event.target.value }))} placeholder={dim.min != null ? `${dim.min} – ${dim.max}` : 'number'} />}
        </AeField>)}
        <AeField label="Interpolation override" hint="optional"><select value={interpolation} onChange={event => setInterpolation(event.target.value)}><option value="">Table default</option>{INTERPOLATION_OPTIONS.map(option => <option key={option}>{option}</option>)}</select></AeField>
        <AeField label="Boundary policy override" hint="optional"><select value={boundary} onChange={event => setBoundary(event.target.value)}><option value="">Table default</option>{BOUNDARY_OPTIONS.map(option => <option key={option}>{option}</option>)}</select></AeField>
        <div className="ae-form-actions"><AeSubmit busy={action.busy} disabled={!dimensions.length}>Run lookup</AeSubmit></div>
      </form>
      {localError && <div className="ae-error" role="alert"><TriangleAlert size={15} /><span>{localError}</span></div>}
      {action.error && <div className="ae-error" role="alert"><TriangleAlert size={15} /><span>{action.error.message}</span></div>}
      {action.data && <div className="ae-result">
        <div className="ae-result-value"><small>Value</small><b>{fmtNum(action.data.value)}</b></div>
        <div className="ae-result-rows">
          <AeResultRow label="Coordinates" value={JSON.stringify(action.data.coordinates)} mono />
          <AeResultRow label="Interpolation used" value={action.data.interpolation_used} />
          <AeResultRow label="Boundary policy used" value={action.data.boundary_policy_used} />
          <AeResultRow label="Fingerprint verified" value={action.data.fingerprint_verified ? 'Verified' : 'NOT verified'} />
          <div className="ae-result-row"><span>Governance (CONV-02)</span><GovernanceClassificationBadge isSynthetic={action.data.is_synthetic} classification={action.data.classification} /></div>
        </div>
      </div>}
    </AeState>
  </section>
}

// ---------------------------------------------------------------------------
// Paginated record browser (§2E)
// ---------------------------------------------------------------------------

const PROJECT_INPUTS_CATEGORY = { assumption: 'assumption_table', factor: 'factor_table' }

function AeRecordBrowser({ kind, projectId, selectedTableId, onNotify, onOpenDataManager }) {
  const isAssumption = kind !== 'factor'
  const inputsQuery = useApiQuery(projectId ? `/v1/projects/${encodeURIComponent(projectId)}/inputs` : null)
  const datasets = useMemo(() => {
    const wanted = PROJECT_INPUTS_CATEGORY[isAssumption ? 'assumption' : 'factor']
    return (inputsQuery.data?.inputs ?? []).filter(input => String(input.category) === wanted)
  }, [inputsQuery.data, isAssumption])

  const [datasetId, setDatasetId] = useState(null)
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [offset, setOffset] = useState(0)

  useEffect(() => {
    if (!datasets.length) { setDatasetId(null); return }
    setDatasetId(current => (current && datasets.some(d => d.id === current) ? current : datasets[0].id))
  }, [datasets])
  useEffect(() => { setOffset(0) }, [datasetId, search])
  // Debounce the server-side search box.
  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(searchInput.trim()), 350)
    return () => window.clearTimeout(timer)
  }, [searchInput])

  const recordsPath = datasetId
    ? `/v1/inputs/${isAssumption ? 'assumptions' : 'factors'}/${encodeURIComponent(datasetId)}/records?limit=${RECORDS_LIMIT}&offset=${offset}&search=${encodeURIComponent(search)}`
    : null
  const recordsQuery = useApiQuery(recordsPath)
  const payload = recordsQuery.data
  const total = payload?.total ?? 0
  const columns = payload?.columns?.length ? payload.columns : [...new Set((payload?.records ?? []).flatMap(row => Object.keys(row ?? {})))]
  const rangeStart = total === 0 ? 0 : offset + 1
  const rangeEnd = Math.min(offset + RECORDS_LIMIT, total)
  const selectedIsDataset = datasets.some(dataset => dataset.id === selectedTableId)

  return <section className="ae-card" aria-label="Table record browser">
    <div className="ae-card-head">
      <h2><Table2 size={16} /> Record browser</h2>
      <span className="ae-count">{payload ? `${rangeStart}–${rangeEnd} of ${total.toLocaleString()} rows` : 'imported dataset rows'}</span>
    </div>
    <div className="ae-toolbar ae-toolbar-records">
      <label className="ae-field ae-inline"><span>Dataset ({isAssumption ? 'assumption' : 'factor'} imports for this project)</span>
        <select value={datasetId ?? ''} onChange={event => { setDatasetId(event.target.value || null); onNotify?.(`Browsing ${event.target.selectedOptions[0]?.textContent ?? 'dataset'} records`) }}>
          {datasets.length === 0 && <option value="">No imported datasets</option>}
          {datasets.map(dataset => <option key={dataset.id} value={dataset.id}>{dataset.name ?? dataset.id}{dataset.version_label ? ` · ${dataset.version_label}` : ''}</option>)}
        </select>
      </label>
      <label className="ae-search"><Search size={16} /><input value={searchInput} onChange={event => setSearchInput(event.target.value)} placeholder="Search all cells…" aria-label="Search records" /></label>
    </div>
    {!isAssumption || selectedIsDataset ? null : <p className="ae-hint">Registry table <code>{selectedTableId}</code> lives in the Assumption Engine; the record browser below pages the imported {isAssumption ? 'assumption' : 'factor'} datasets from §2E. {selectedTableId ? 'Engine tables that were imported appear in the selector above.' : ''}</p>}
    <AeState loading={inputsQuery.loading || (recordsQuery.loading && !recordsQuery.data)} error={inputsQuery.error ?? recordsQuery.error} onRetry={inputsQuery.refetch}
      isEmpty={!inputsQuery.loading && !recordsQuery.loading && !recordsQuery.error && (!datasets.length || (payload && payload.records.length === 0))}
      emptyText={datasets.length === 0 ? `No ${isAssumption ? 'assumption' : 'factor'} table datasets have been imported for this project yet.` : 'No rows match the current search.'}
      emptyIcon={Upload}>
      {payload && columns.length > 0 && <div className="ae-records-scroll">
        <table className="ae-records-table">
          <thead><tr>{columns.map(column => <th key={column}>{column}</th>)}</tr></thead>
          <tbody>{payload.records.map((row, index) => <tr key={offset + index}>{columns.map(column => <td key={column}>{row[column] == null ? '—' : typeof row[column] === 'number' ? fmtNum(row[column]) : String(row[column])}</td>)}</tr>)}</tbody>
        </table>
      </div>}
    </AeState>
    <div className="ae-pager">
      <button type="button" className="ae-outline" disabled={offset === 0 || recordsQuery.loading} onClick={() => setOffset(Math.max(0, offset - RECORDS_LIMIT))}><ChevronLeft size={15} /> Previous</button>
      <span>{payload ? `${rangeStart}–${rangeEnd} of ${total.toLocaleString()}` : '—'}</span>
      <button type="button" className="ae-outline" disabled={!payload || offset + RECORDS_LIMIT >= total || recordsQuery.loading} onClick={() => setOffset(offset + RECORDS_LIMIT)}>Next <ChevronRight size={15} /></button>
    </div>
    {onOpenDataManager && <p className="ae-hint ae-hint-right"><button type="button" className="ae-link" onClick={() => onOpenDataManager(isAssumption ? 'assumption_table' : 'factor_table')}><Upload size={13} /> Import another {isAssumption ? 'assumption' : 'factor'} table</button></p>}
  </section>
}

// ---------------------------------------------------------------------------
// Calculators (§4.1.5) — assumption explorer
// ---------------------------------------------------------------------------

function AeCalculators() {
  const [tab, setTab] = useState('mortality')
  const tabs = [
    ['mortality', 'Mortality projection', TrendingDown],
    ['monthly', 'Monthly decrement', Percent],
    ['curves', 'Yield curves', LineChart],
    ['baseline', 'Baseline lapse', Gauge],
    ['dynamic', 'Dynamic lapse', Activity],
  ]
  return <section className="ae-card" aria-label="Assumption calculators">
    <div className="ae-card-head"><h2><Calculator size={16} /> Assumption calculators</h2><span className="ae-count">Live engine endpoints · /v1/assumptions/*</span></div>
    <div className="ae-tabs" role="tablist">
      {tabs.map(([id, label, Icon]) => <button key={id} role="tab" aria-selected={tab === id} className={tab === id ? 'ae-tab-active' : ''} onClick={() => setTab(id)}><Icon size={14} />{label}</button>)}
    </div>
    {tab === 'mortality' && <AeMortalityProjection />}
    {tab === 'monthly' && <AeMonthlyDecrement />}
    {tab === 'curves' && <AeYieldCurves />}
    {tab === 'baseline' && <AeBaselineLapse />}
    {tab === 'dynamic' && <AeDynamicLapse />}
  </section>
}

function governanceFooter({ isSynthetic, isProductionApproved, classification, notice }) {
  return <div className="ae-result-gov">
    <GovernanceClassificationBadge isSynthetic={isSynthetic} isProductionApproved={isProductionApproved} classification={classification} governanceNotice={notice} />
    {notice && <small>{notice}</small>}
  </div>
}

function AeMortalityProjection() {
  const tablesQuery = useApiQuery('/v1/assumptions/mortality/tables')
  const action = useApiAction()
  const [form, setForm] = useState({ table_id: '', sex: 'M', attained_age: '42', base_year: '2025', projection_year: '2035', improvement_table_id: '', base_qx: '', mode: 'FIXED_ATTAINED_AGE', terminal_age: '' })
  const [localError, setLocalError] = useState(null)
  const set = (key) => value => setForm(current => ({ ...current, [key]: value }))
  const tables = tablesQuery.data?.mortality_tables ?? []
  const selected = tables.find(table => table.table_id === form.table_id) ?? null

  useEffect(() => {
    if (!form.table_id && tables.length) setForm(current => ({ ...current, table_id: tables[0].table_id }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tablesQuery.data])

  const sexValues = useMemo(() => {
    const dim = selected?.dimensions?.find(d => d.name === 'sex' && d.dimension_type === 'CATEGORICAL')
    return dim?.values?.length ? dim.values : ['M', 'F', 'U']
  }, [selected])

  const submit = async event => {
    event.preventDefault()
    setLocalError(null)
    const attained = parseNumber(form.attained_age)
    const baseYear = parseNumber(form.base_year)
    const projYear = parseNumber(form.projection_year)
    if (!form.table_id) return setLocalError('Choose a mortality table.')
    if (attained === null || attained < 0 || attained > 150) return setLocalError('Attained age must be an integer between 0 and 150.')
    if (baseYear === null || baseYear < 1900 || baseYear > 2200 || projYear === null || projYear < 1900 || projYear > 2200) return setLocalError('Base and projection years must be between 1900 and 2200.')
    const baseQx = parseNumber(form.base_qx)
    if (form.base_qx !== '' && (baseQx === null || baseQx < 0 || baseQx > 1)) return setLocalError('base_qx override must be between 0.0 and 1.0.')
    const terminal = parseNumber(form.terminal_age)
    if (form.terminal_age !== '' && (terminal === null || terminal < 1 || terminal > 150)) return setLocalError('Terminal age must be between 1 and 150.')
    const body = {
      table_id: form.table_id,
      attained_age: Math.trunc(attained),
      sex: form.sex,
      base_year: Math.trunc(baseYear),
      projection_year: Math.trunc(projYear),
      mode: form.mode,
    }
    if (form.improvement_table_id) body.improvement_table_id = form.improvement_table_id
    if (baseQx !== null) body.base_qx = baseQx
    if (terminal !== null) body.terminal_age = Math.trunc(terminal)
    await action.run('/v1/assumptions/mortality/project', body)
  }

  return <div className="ae-calc">
    <AeState loading={tablesQuery.loading && !tablesQuery.data} error={tablesQuery.error} onRetry={tablesQuery.refetch} isEmpty={!tables.length && !tablesQuery.loading} emptyText="No mortality tables (attained_age × sex dimensions) are registered." emptyIcon={TrendingDown}>
      <p className="ae-hint">Table: <code>{form.table_id || '—'}</code> · source {selected?.source_reference || '—'}</p>
      <form className="ae-form ae-form-wide" onSubmit={submit}>
        <AeField label="Mortality table"><select value={form.table_id} onChange={event => set('table_id')(event.target.value)}>{tables.map(t => <option key={t.table_id} value={t.table_id}>{t.version_label} · {t.table_id}{t.is_synthetic ? ' (synthetic)' : ''}</option>)}</select></AeField>
        <AeField label="Attained age" hint="0 – 150"><input type="number" min="0" max="150" step="1" value={form.attained_age} onChange={event => set('attained_age')(event.target.value)} /></AeField>
        <AeField label="Sex"><select value={form.sex} onChange={event => set('sex')(event.target.value)}>{sexValues.map(v => <option key={v}>{v}</option>)}</select></AeField>
        <AeField label="Base year"><input type="number" min="1900" max="2200" step="1" value={form.base_year} onChange={event => set('base_year')(event.target.value)} /></AeField>
        <AeField label="Projection year"><input type="number" min="1900" max="2200" step="1" value={form.projection_year} onChange={event => set('projection_year')(event.target.value)} /></AeField>
        <AeField label="Improvement table" hint="Scale G2 / MP matrix — optional"><select value={form.improvement_table_id} onChange={event => set('improvement_table_id')(event.target.value)}><option value="">None (unadjusted base)</option>{tables.filter(t => t.table_id !== form.table_id).map(t => <option key={t.table_id} value={t.table_id}>{t.version_label} · {t.table_id}</option>)}</select></AeField>
        <AeField label="base_qx override" hint="optional, 0 – 1"><input type="number" min="0" max="1" step="any" value={form.base_qx} onChange={event => set('base_qx')(event.target.value)} /></AeField>
        <AeField label="Mode"><select value={form.mode} onChange={event => set('mode')(event.target.value)}><option value="FIXED_ATTAINED_AGE">FIXED_ATTAINED_AGE</option><option value="GENERATIONAL">GENERATIONAL</option></select></AeField>
        <AeField label="Terminal age" hint="optional, 1 – 150"><input type="number" min="1" max="150" step="1" value={form.terminal_age} onChange={event => set('terminal_age')(event.target.value)} /></AeField>
        <div className="ae-form-actions"><AeSubmit busy={action.busy}>Project qx</AeSubmit></div>
      </form>
      {localError && <div className="ae-error" role="alert"><TriangleAlert size={15} /><span>{localError}</span></div>}
      {action.error && <div className="ae-error" role="alert"><TriangleAlert size={15} /><span>{action.error.message}</span></div>}
      {action.data && <div className="ae-result ae-result-stack">
        <div className="ae-result-value"><small>Projected qx</small><b>{fmtNum(action.data.projected_qx)}</b></div>
        <div className="ae-result-rows">
          <AeResultRow label="Base qx" value={fmtNum(action.data.base_qx)} />
          <AeResultRow label="Method" value={action.data.method} />
          <AeResultRow label="Mode" value={action.data.mode} />
          <AeResultRow label="Age / sex" value={`${action.data.attained_age} · ${action.data.sex}`} />
          <AeResultRow label="Years" value={`${action.data.base_year} → ${action.data.projection_year}`} />
          {action.data.terminal_age != null && <AeResultRow label="Terminal age" value={action.data.terminal_age} />}
        </div>
        {governanceFooter({ isSynthetic: action.data.is_synthetic, notice: action.data.governance_notice })}
      </div>}
    </AeState>
  </div>
}

function AeMonthlyDecrement() {
  const action = useApiAction()
  const [form, setForm] = useState({ annual_qx: '0.012', method: 'constant_force', month_index: '1' })
  const [localError, setLocalError] = useState(null)
  const submit = async event => {
    event.preventDefault()
    setLocalError(null)
    const qx = parseNumber(form.annual_qx)
    const month = parseNumber(form.month_index)
    if (qx === null || qx < 0 || qx > 1) return setLocalError('annual_qx must be between 0.0 and 1.0.')
    if (month === null || month < 1 || month > 12) return setLocalError('month_index must be an integer between 1 and 12.')
    await action.run('/v1/assumptions/mortality/monthly-decrement', { annual_qx: qx, method: form.method, month_index: Math.trunc(month) })
  }
  return <div className="ae-calc">
    <p className="ae-hint"><code>POST /v1/assumptions/mortality/monthly-decrement</code> — converts an annual qx to a monthly decrement (constant force of interest or UDD).</p>
    <form className="ae-form" onSubmit={submit}>
      <AeField label="Annual qx" hint="0 – 1"><input type="number" min="0" max="1" step="any" value={form.annual_qx} onChange={event => setForm(c => ({ ...c, annual_qx: event.target.value }))} /></AeField>
      <AeField label="Method"><select value={form.method} onChange={event => setForm(c => ({ ...c, method: event.target.value }))}><option value="constant_force">constant_force</option><option value="udd">udd</option></select></AeField>
      <AeField label="Month index" hint="1 – 12 (used by UDD)"><input type="number" min="1" max="12" step="1" value={form.month_index} onChange={event => setForm(c => ({ ...c, month_index: event.target.value }))} /></AeField>
      <div className="ae-form-actions"><AeSubmit busy={action.busy}>Convert</AeSubmit></div>
    </form>
    {localError && <div className="ae-error" role="alert"><TriangleAlert size={15} /><span>{localError}</span></div>}
    {action.error && <div className="ae-error" role="alert"><TriangleAlert size={15} /><span>{action.error.message}</span></div>}
    {action.data && <div className="ae-result">
      <div className="ae-result-value"><small>Monthly decrement</small><b>{fmtNum(action.data.monthly_decrement)}</b></div>
      <div className="ae-result-rows">
        <AeResultRow label="Annual qx" value={fmtNum(action.data.annual_qx)} />
        <AeResultRow label="Method" value={action.data.method} />
        <AeResultRow label="Month index" value={action.data.month_index} />
      </div>
    </div>}
  </div>
}

function AeYieldCurves() {
  const curvesQuery = useApiQuery('/v1/assumptions/curves')
  const [excludeSynthetic, setExcludeSynthetic] = useState(false)
  const [curveId, setCurveId] = useState(null)
  const [tenorInput, setTenorInput] = useState('5.5')
  const [localError, setLocalError] = useState(null)
  const dfAction = useApiAction()

  const curves = useMemo(() => {
    const all = curvesQuery.data?.curves ?? []
    return excludeSynthetic ? all.filter(curve => !curve.is_synthetic && curve.is_production_approved !== false) : all
  }, [curvesQuery.data, excludeSynthetic])

  useEffect(() => {
    if (!curves.length) { setCurveId(null); return }
    setCurveId(current => (current && curves.some(c => c.curve_id === current) ? current : curves[0].curve_id))
  }, [curves])

  const detailQuery = useApiQuery(curveId ? `/v1/assumptions/curves/${encodeURIComponent(curveId)}` : null)
  const detail = detailQuery.data
  const selectedCurve = curves.find(curve => curve.curve_id === curveId) ?? null

  const submit = async event => {
    event.preventDefault()
    setLocalError(null)
    const tenor = parseNumber(tenorInput)
    if (tenor === null || tenor < 0) return setLocalError('tenor_years must be a number ≥ 0.')
    await dfAction.run(`/v1/assumptions/curves/${encodeURIComponent(curveId)}/discount-factor`, { tenor_years: tenor })
  }

  return <div className="ae-calc">
    <div className="ae-toolbar">
      <AeField label="Curve"><select value={curveId ?? ''} onChange={event => { setCurveId(event.target.value || null); dfAction.reset() }}>{curves.length === 0 && <option value="">No curves</option>}{curves.map(curve => <option key={curve.curve_id} value={curve.curve_id}>{curve.curve_id} · {curve.curve_type} · {curve.compounding}{curve.is_synthetic ? ' (synthetic)' : ''}</option>)}</select></AeField>
      <label className="ae-toggle" title="CONV-02: excludes synthetic / non-production-approved curves"><input type="checkbox" checked={excludeSynthetic} onChange={event => setExcludeSynthetic(event.target.checked)} /><i aria-hidden="true" /><span>Synthetic excluded</span></label>
    </div>
    <AeState loading={curvesQuery.loading || (detailQuery.loading && !detail)} error={curvesQuery.error ?? detailQuery.error} onRetry={curvesQuery.refetch}
      isEmpty={!curves.length && !curvesQuery.loading}
      emptyText={excludeSynthetic ? 'Every registered curve is synthetic / illustrative — none pass the CONV-02 production filter.' : 'No yield curves are registered.'}
      emptyIcon={LineChart}>
      {detail && <>
        <GovernanceNoticeBanner notice={detail.governance_notice} isSynthetic={detail.is_synthetic} isProductionApproved={detail.is_production_approved} />
        {detail.methodology && <p className="ae-hint"><b>Methodology:</b> {detail.methodology}</p>}
        <div className="ae-two-col">
          <div className="ae-points">
            <h3 className="ae-sub">Curve points <small>{detail.points?.length ?? 0} tenors</small></h3>
            <div className="ae-mini-table"><div className="ae-mini-head ae-mini-head-3"><span>tenor_years</span><span>rate</span><span>discount factor</span></div>
              {(detail.points ?? []).map(point => <div key={point.tenor_years} className="ae-mini-row ae-mini-head-3">
                <span>{fmtNum(point.tenor_years)}</span><span>{fmtNum(point.rate)}</span><b>{point.discount_factor == null ? '—' : fmtNum(point.discount_factor)}</b>
              </div>)}
            </div>
          </div>
          <div className="ae-df">
            <h3 className="ae-sub">Discount factor calculator</h3>
            <form className="ae-form" onSubmit={submit}>
              <AeField label="Tenor (years)" hint={selectedCurve ? `curve spans ${fmtNum(selectedCurve.min_tenor)} – ${fmtNum(selectedCurve.max_tenor)}y` : undefined}><input type="number" min="0" step="any" value={tenorInput} onChange={event => setTenorInput(event.target.value)} /></AeField>
              <div className="ae-form-actions"><AeSubmit busy={dfAction.busy} disabled={!curveId}>Calculate DF</AeSubmit></div>
            </form>
            {localError && <div className="ae-error" role="alert"><TriangleAlert size={15} /><span>{localError}</span></div>}
            {dfAction.error && <div className="ae-error" role="alert"><TriangleAlert size={15} /><span>{dfAction.error.message}</span></div>}
            {dfAction.data && <div className="ae-result ae-result-stack">
              <div className="ae-result-value"><small>Discount factor @ {fmtNum(dfAction.data.tenor_years)}y</small><b>{fmtNum(dfAction.data.discount_factor)}</b></div>
              <div className="ae-result-rows">
                <AeResultRow label="Interpolated rate" value={fmtNum(dfAction.data.interpolated_rate)} />
                <AeResultRow label="Curve type" value={dfAction.data.curve_type} />
                <AeResultRow label="Compounding" value={dfAction.data.compounding} />
              </div>
              {governanceFooter({ isSynthetic: dfAction.data.is_synthetic, isProductionApproved: selectedCurve?.is_production_approved, classification: selectedCurve?.classification, notice: detail.governance_notice })}
            </div>}
          </div>
        </div>
      </>}
    </AeState>
  </div>
}

function parseRateCsv(raw) {
  return String(raw ?? '').split(',').map(part => part.trim()).filter(Boolean).map(part => {
    const value = Number(part)
    return Number.isFinite(value) ? value : null
  })
}

function AeBaselineLapse() {
  const action = useApiAction()
  const [form, setForm] = useState({ duration: '5', expiration_shock_rate: '', post_shock_rate: '', ultimate_rate: '', early_duration_rates: '', grading_years: '' })
  const [localError, setLocalError] = useState(null)
  const set = key => value => setForm(current => ({ ...current, [key]: value }))
  const hasOverride = [form.expiration_shock_rate, form.post_shock_rate, form.ultimate_rate].some(raw => String(raw).trim() !== '')

  const submit = async event => {
    event.preventDefault()
    setLocalError(null)
    const duration = parseNumber(form.duration)
    if (duration === null || duration < 1) return setLocalError('duration must be a positive integer (policy year).')
    const body = { duration: Math.trunc(duration) }
    const optionalRate = (raw, key, label) => {
      if (String(raw).trim() === '') return true
      const value = parseNumber(raw)
      // CONV-04: 0.0 is a valid rate — only reject non-numeric or out-of-range.
      if (value === null || value < 0 || value > 1) { setLocalError(`${label} must be a number between 0.0 and 1.0 (0.0 is valid).`); return false }
      body[key] = value
      return true
    }
    if (!optionalRate(form.expiration_shock_rate, 'expiration_shock_rate', 'Expiration shock rate')) return
    if (!optionalRate(form.post_shock_rate, 'post_shock_rate', 'Post-shock rate')) return
    if (!optionalRate(form.ultimate_rate, 'ultimate_rate', 'Ultimate rate')) return
    const earlyRaw = form.early_duration_rates.trim()
    if (hasOverride && earlyRaw === '') return setLocalError('CONV-04: early_duration_rates is required whenever an expiration shock, post-shock, or ultimate rate override is provided — list one rate per early duration, e.g. "0.02, 0.02, 0.03, 0.03, 0.04".')
    if (earlyRaw !== '') {
      const rates = parseRateCsv(earlyRaw)
      if (rates.some(rate => rate === null || rate < 0 || rate > 1)) return setLocalError('early_duration_rates must be a comma-separated list of numbers between 0.0 and 1.0.')
      body.early_duration_rates = rates
    }
    if (form.grading_years.trim() !== '') {
      const grading = parseNumber(form.grading_years)
      if (grading === null || grading < 0) return setLocalError('grading_years must be a non-negative integer.')
      body.grading_years = Math.trunc(grading)
    }
    await action.run('/v1/assumptions/behavior/baseline-lapse', body)
  }

  return <div className="ae-calc">
    <p className="ae-hint"><code>POST /v1/assumptions/behavior/baseline-lapse</code> — omit every override to evaluate the default illustrative schedule. <b>CONV-04:</b> shock / post-shock / ultimate overrides require <code>early_duration_rates</code>; 0.0 is a valid rate.</p>
    <form className="ae-form ae-form-wide" onSubmit={submit}>
      <AeField label="Duration" hint="policy year ≥ 1"><input type="number" min="1" step="1" value={form.duration} onChange={event => set('duration')(event.target.value)} /></AeField>
      <AeField label="Expiration shock rate" hint="optional, 0 – 1"><input type="number" min="0" max="1" step="any" value={form.expiration_shock_rate} onChange={event => set('expiration_shock_rate')(event.target.value)} placeholder="default schedule" /></AeField>
      <AeField label="Post-shock rate" hint="optional, 0 – 1"><input type="number" min="0" max="1" step="any" value={form.post_shock_rate} onChange={event => set('post_shock_rate')(event.target.value)} placeholder="default schedule" /></AeField>
      <AeField label="Ultimate rate" hint="optional, 0 – 1"><input type="number" min="0" max="1" step="any" value={form.ultimate_rate} onChange={event => set('ultimate_rate')(event.target.value)} placeholder="default schedule" /></AeField>
      <AeField label="Early duration rates (CSV)" hint={hasOverride ? 'required with overrides' : 'optional — e.g. 0.02, 0.02, 0.03, 0.03, 0.04'}><input value={form.early_duration_rates} onChange={event => set('early_duration_rates')(event.target.value)} placeholder="0.02, 0.02, 0.03, 0.03, 0.04" className={hasOverride && !form.early_duration_rates.trim() ? 'ae-input-missing' : undefined} /></AeField>
      <AeField label="Grading years" hint="optional"><input type="number" min="0" step="1" value={form.grading_years} onChange={event => set('grading_years')(event.target.value)} /></AeField>
      <div className="ae-form-actions"><AeSubmit busy={action.busy}>Evaluate lapse</AeSubmit></div>
    </form>
    {localError && <div className="ae-error" role="alert"><TriangleAlert size={15} /><span>{localError}</span></div>}
    {action.error && <div className="ae-error" role="alert"><TriangleAlert size={15} /><span>{action.error.message}</span></div>}
    {action.data && <div className="ae-result">
      <div className="ae-result-value"><small>Baseline lapse @ duration {fmtInt(action.data.duration)}</small><b>{fmtNum(action.data.baseline_lapse_rate)}</b></div>
      <div className="ae-result-rows">
        <AeResultRow label="Surrender period" value={`${action.data.surrender_period_years} yr`} />
        <AeResultRow label="Shock duration" value={action.data.shock_duration} />
      </div>
      {governanceFooter({ isSynthetic: action.data.is_synthetic, notice: action.data.governance_notice })}
    </div>}
  </div>
}

function AeDynamicLapse() {
  const action = useApiAction()
  const [form, setForm] = useState({ base_lapse: '0.05', market_rate: '0.06', contract_rate: '0.03', buffer: '0.01', threshold: '0.02', alpha: '2', beta: '1', max_lapse_rate: '0.5' })
  const [localError, setLocalError] = useState(null)
  const set = key => value => setForm(current => ({ ...current, [key]: value }))
  const submit = async event => {
    event.preventDefault()
    setLocalError(null)
    const required = [['base_lapse', 'Base lapse'], ['market_rate', 'Market rate'], ['contract_rate', 'Contract rate']]
    const body = {}
    for (const [key, label] of required) {
      const value = parseNumber(form[key])
      if (value === null || value < 0 || value > 1) return setLocalError(`${label} must be a rate between 0.0 and 1.0.`)
      body[key] = value
    }
    const optional = [['buffer', 'Buffer'], ['threshold', 'Threshold'], ['max_lapse_rate', 'Max lapse rate']]
    for (const [key, label] of optional) {
      if (String(form[key]).trim() === '') continue
      const value = parseNumber(form[key])
      if (value === null || value < 0) return setLocalError(`${label} must be a non-negative number.`)
      body[key] = value
    }
    for (const [key, label] of [['alpha', 'Alpha'], ['beta', 'Beta']]) {
      if (String(form[key]).trim() === '') continue
      const value = parseNumber(form[key])
      if (value === null || value < 0) return setLocalError(`${label} must be a non-negative elasticity parameter.`)
      body[key] = value
    }
    await action.run('/v1/assumptions/behavior/evaluate', body)
  }
  const fields = [
    ['base_lapse', 'Base lapse', 'required'], ['market_rate', 'Market rate', 'required'], ['contract_rate', 'Contract rate', 'required'],
    ['buffer', 'Buffer', 'optional'], ['threshold', 'Threshold', 'optional'], ['alpha', 'Alpha', 'optional'], ['beta', 'Beta', 'optional'], ['max_lapse_rate', 'Max lapse rate', 'optional'],
  ]
  return <div className="ae-calc">
    <p className="ae-hint"><code>POST /v1/assumptions/behavior/evaluate</code> — interest-sensitivity (spread) driven lapse multiplier.</p>
    <form className="ae-form ae-form-wide" onSubmit={submit}>
      {fields.map(([key, label, hint]) => <AeField key={key} label={label} hint={hint}><input type="number" step="any" min="0" value={form[key]} onChange={event => set(key)(event.target.value)} /></AeField>)}
      <div className="ae-form-actions"><AeSubmit busy={action.busy}>Evaluate</AeSubmit></div>
    </form>
    {localError && <div className="ae-error" role="alert"><TriangleAlert size={15} /><span>{localError}</span></div>}
    {action.error && <div className="ae-error" role="alert"><TriangleAlert size={15} /><span>{action.error.message}</span></div>}
    {action.data && <div className="ae-result">
      <div className="ae-result-value"><small>Effective lapse rate</small><b>{fmtNum(action.data.effective_lapse_rate)}</b></div>
      <div className="ae-result-rows">
        <AeResultRow label="Spread" value={fmtNum(action.data.spread)} />
        <AeResultRow label="Dynamic multiplier" value={fmtNum(action.data.dynamic_multiplier)} />
        <AeResultRow label="Max lapse rate" value={fmtNum(action.data.max_lapse_rate)} />
      </div>
      {governanceFooter({ isSynthetic: action.data.is_synthetic, notice: action.data.governance_notice })}
    </div>}
  </div>
}
