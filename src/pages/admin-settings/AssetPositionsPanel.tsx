import { useMemo, useState } from 'react'
import {
  AlertCircle, ChevronLeft, ChevronRight, Info, LockKeyhole, Pencil, Plus,
  RefreshCw, Trash2, Warehouse, X,
} from 'lucide-react'
import { useApi } from '../../api/ApiProvider'
import { useApiQuery } from '../../api/useApiQuery'
import { useWorkspace } from '../../api/WorkspaceContext'
import { canWriteRegistries } from '../../api/permissions'
import type {
  ApiProduct,
  AssetPosition,
  AssetPositionCreateRequest,
  AssetPositionListResponse,
  AssetPositionUpdateRequest,
  ProductListResponse,
} from '../../types/mentoramp-api'

const PAGE_SIZE = 100

type PositionForm = {
  productId: string
  asOfDate: string
  assetClass: string
  securityId: string
  marketValue: string
  currency: string
  attributes: string
}

const blankForm: PositionForm = {
  productId: '', asOfDate: '', assetClass: '', securityId: '', marketValue: '', currency: 'USD', attributes: '',
}

const marketValueText = (value: string | number | null | undefined) => {
  if (value == null) return '—'
  const numeric = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(numeric)) return String(value)
  return numeric.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

const shortId = (value: string | null | undefined) => (value ? (value.length > 12 ? `${value.slice(0, 8)}…` : value) : '—')

/** `attributes` must be a JSON object; empty input means "no attributes". */
function parseAttributes(raw: string): Record<string, unknown> {
  const trimmed = raw.trim()
  if (!trimmed) return {}
  const parsed: unknown = JSON.parse(trimmed)
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Attributes must be a JSON object, for example {"duration_years": 5}.')
  }
  return parsed as Record<string, unknown>
}

export function AssetPositionsPanel({ onNotify }: { onNotify: (message: string) => void }) {
  const { projectId, project } = useWorkspace()
  const { request, user } = useApi()
  const canWrite = canWriteRegistries(user?.roles ?? [])
  const [offset, setOffset] = useState(0)
  const [form, setForm] = useState<PositionForm>(blankForm)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [formError, setFormError] = useState('')
  const [actionError, setActionError] = useState('')

  const listPath = projectId
    ? `/v1/asset-positions/?project_id=${encodeURIComponent(projectId)}&limit=${PAGE_SIZE}&offset=${offset}`
    : null
  const positionsQuery = useApiQuery<AssetPositionListResponse>(listPath)
  const productsQuery = useApiQuery<ProductListResponse>(
    projectId ? `/v1/products/?project_id=${encodeURIComponent(projectId)}&limit=200` : null,
  )

  const positions = positionsQuery.data?.positions ?? []
  const products = productsQuery.data?.products ?? []
  const total = positionsQuery.data?.total ?? 0
  const productLabel = (productId: string) => {
    const match = products.find(product => product.id === productId)
    return match ? `${match.name}${match.code ? ` · ${match.code}` : ''}` : shortId(productId)
  }
  const editing = useMemo(() => positions.find(position => position.id === editingId) ?? null, [positions, editingId])
  const firstShown = total === 0 ? 0 : offset + 1
  const lastShown = Math.min(offset + positions.length, total)
  const noProducts = !productsQuery.loading && !productsQuery.error && products.length === 0

  const updateForm = (patch: Partial<PositionForm>) => setForm(current => ({ ...current, ...patch }))

  const startEdit = (position: AssetPosition) => {
    setEditingId(position.id)
    setFormError('')
    setActionError('')
    setForm({
      productId: position.product_id,
      asOfDate: position.as_of_date.slice(0, 10),
      assetClass: position.asset_class,
      securityId: position.security_id ?? '',
      marketValue: String(position.market_value),
      currency: position.currency,
      attributes: position.attributes && Object.keys(position.attributes).length ? JSON.stringify(position.attributes, null, 2) : '',
    })
  }

  const cancelEdit = () => {
    setEditingId(null)
    setForm(blankForm)
    setFormError('')
  }

  const savePosition = async () => {
    if (!projectId || !canWrite || busy) return
    setFormError('')
    setActionError('')
    if (!form.productId) { setFormError('Choose the product this position belongs to.'); return }
    if (!form.asOfDate) { setFormError('Enter the as-of date for this position.'); return }
    if (!form.assetClass.trim()) { setFormError('Enter an asset class (for example Bonds or Equities).'); return }
    const marketValue = Number(form.marketValue)
    if (!form.marketValue.trim() || !Number.isFinite(marketValue)) { setFormError('Market value must be a number.'); return }
    const currency = form.currency.trim().toUpperCase()
    if (currency.length !== 3) { setFormError('Currency must be a 3-letter ISO code, for example USD.'); return }
    let attributes: Record<string, unknown>
    try {
      attributes = parseAttributes(form.attributes)
    } catch (caught) {
      setFormError(caught instanceof SyntaxError ? `Attributes are not valid JSON: ${caught.message}` : (caught instanceof Error ? caught.message : 'Attributes must be a JSON object.'))
      return
    }
    setBusy(true)
    try {
      if (editing) {
        const changes: AssetPositionUpdateRequest = {}
        if (form.productId !== editing.product_id) changes.product_id = form.productId
        if (form.asOfDate !== editing.as_of_date.slice(0, 10)) changes.as_of_date = form.asOfDate
        if (form.assetClass.trim() !== editing.asset_class) changes.asset_class = form.assetClass.trim()
        const securityId = form.securityId.trim() || null
        if (securityId !== (editing.security_id ?? null)) changes.security_id = securityId
        if (marketValue !== Number(editing.market_value)) changes.market_value = marketValue
        if (currency !== editing.currency) changes.currency = currency
        if (JSON.stringify(attributes) !== JSON.stringify(editing.attributes ?? {})) changes.attributes = attributes
        if (!Object.keys(changes).length) {
          setFormError('Nothing changed, so no PATCH request was sent.')
          return
        }
        await request<AssetPosition>(`/v1/asset-positions/${encodeURIComponent(editing.id)}`, {
          method: 'PATCH',
          body: JSON.stringify(changes),
        })
        onNotify(`Asset position updated (${Object.keys(changes).length} field${Object.keys(changes).length === 1 ? '' : 's'})`)
        cancelEdit()
      } else {
        const body: AssetPositionCreateRequest = {
          product_id: form.productId,
          as_of_date: form.asOfDate,
          asset_class: form.assetClass.trim(),
          security_id: form.securityId.trim() || null,
          market_value: marketValue,
          currency,
          attributes,
        }
        await request<AssetPosition>('/v1/asset-positions/', { method: 'POST', body: JSON.stringify(body) })
        onNotify('Asset position created')
        setForm(blankForm)
      }
      positionsQuery.refetch()
    } catch (caught) {
      setActionError(caught instanceof Error ? caught.message : 'Could not save the asset position.')
    } finally {
      setBusy(false)
    }
  }

  const deletePosition = async (position: AssetPosition) => {
    if (!canWrite || busy) return
    const label = `${position.asset_class} · ${position.as_of_date.slice(0, 10)} · ${marketValueText(position.market_value)} ${position.currency}`
    if (!window.confirm(`Delete this asset position?\n\n${label}\n\nThe backend soft-deletes the row and records an audit entry.`)) return
    setBusy(true)
    setActionError('')
    try {
      await request(`/v1/asset-positions/${encodeURIComponent(position.id)}`, { method: 'DELETE' })
      if (editingId === position.id) cancelEdit()
      onNotify('Asset position deleted')
      positionsQuery.refetch()
    } catch (caught) {
      setActionError(caught instanceof Error ? caught.message : 'Could not delete the asset position.')
    } finally {
      setBusy(false)
    }
  }

  const productOption = (product: ApiProduct) => (
    <option key={product.id} value={product.id}>{product.name}{product.code ? ` · ${product.code}` : ''}{product.status ? ` (${product.status})` : ''}</option>
  )

  return <section className="admin-panel admin-extras-panel admin-positions-panel">
    <header className="admin-panel-heading">
      <div className="admin-extras-heading-copy">
        <h3><Warehouse size={17} />Asset positions</h3>
        <small>Investment holdings for {project?.name ?? 'the selected project'} from /v1/asset-positions/.</small>
      </div>
      <button className="admin-small-button" disabled={positionsQuery.loading || !projectId} onClick={positionsQuery.refetch}>
        <RefreshCw size={14} />{positionsQuery.loading ? 'Reloading…' : 'Refresh'}
      </button>
    </header>

    {!projectId && <div className="admin-extras-notice"><Info size={15} /><span>Select a project to load its asset positions.</span></div>}
    {actionError && <div className="admin-extras-error" role="alert"><AlertCircle size={15} /><span>{actionError}</span><button aria-label="Dismiss asset position error" onClick={() => setActionError('')}><X size={14} /></button></div>}
    {productsQuery.error && <div className="admin-extras-error" role="alert"><AlertCircle size={15} /><span>Could not load products for the product selector: {productsQuery.error.message}</span></div>}
    {positionsQuery.error && <div className="admin-extras-error" role="alert"><AlertCircle size={15} /><span>Could not load asset positions: {positionsQuery.error.message}</span><button aria-label="Retry asset positions" onClick={positionsQuery.refetch}>Try again</button></div>}
    {positionsQuery.loading && <div className="admin-extras-loading"><RefreshCw size={15} className="admin-extras-spin" />Loading asset positions…</div>}

    <div className="admin-extras-meta">
      <span><b>{total}</b> position{total === 1 ? '' : 's'} in project</span>
      <span>Showing {firstShown}–{lastShown}</span>
      <span><b>{productsQuery.data?.total ?? products.length}</b> product{products.length === 1 ? '' : 's'} available</span>
    </div>

    {!positionsQuery.loading && !positionsQuery.error && (
      positions.length
        ? <div className="admin-extras-table-wrap"><table className="admin-extras-table">
          <thead><tr><th>As of</th><th>Asset class</th><th>Security ID</th><th className="is-numeric">Market value</th><th>Ccy</th><th>Product</th>{canWrite && <th aria-label="Actions" />}</tr></thead>
          <tbody>{positions.map(position => <tr key={position.id} className={editingId === position.id ? 'is-editing' : ''}>
            <td>{position.as_of_date.slice(0, 10)}</td>
            <td>{position.asset_class}</td>
            <td title={position.security_id ?? undefined}>{position.security_id || '—'}</td>
            <td className="is-numeric">{marketValueText(position.market_value)}</td>
            <td>{position.currency}</td>
            <td title={position.product_id}>{productLabel(position.product_id)}</td>
            {canWrite && <td className="admin-extras-row-actions">
              <button className="admin-extras-icon-button" onClick={() => startEdit(position)} disabled={busy} aria-label={`Edit position ${position.id}`}><Pencil size={14} />Edit</button>
              <button className="admin-extras-icon-button is-danger" onClick={() => void deletePosition(position)} disabled={busy} aria-label={`Delete position ${position.id}`}><Trash2 size={14} />Delete</button>
            </td>}
          </tr>)}</tbody>
        </table></div>
        : <div className="admin-extras-empty"><Warehouse size={20} /><span>No asset positions were returned for this project.</span></div>
    )}

    {total > positions.length && <div className="admin-extras-pagination">
      <button className="admin-small-button" disabled={offset === 0 || positionsQuery.loading} onClick={() => setOffset(value => Math.max(0, value - PAGE_SIZE))}><ChevronLeft size={14} />Previous</button>
      <span>Page {Math.floor(offset / PAGE_SIZE) + 1} of {Math.max(1, Math.ceil(total / PAGE_SIZE))}</span>
      <button className="admin-small-button" disabled={lastShown >= total || positionsQuery.loading} onClick={() => setOffset(value => value + PAGE_SIZE)}>Next<ChevronRight size={14} /></button>
    </div>}

    {canWrite
      ? <form className="admin-extras-form" onSubmit={event => { event.preventDefault(); void savePosition() }}>
        <div className="admin-extras-form-heading">
          <span className="admin-extras-form-icon">{editing ? <Pencil size={15} /> : <Plus size={15} />}</span>
          <div><h4>{editing ? 'Edit asset position' : 'Create asset position'}</h4><p>{editing ? `PATCH /v1/asset-positions/${editing.id} sends only the fields you changed.` : 'POST /v1/asset-positions/ stores a dated holding against a product in this project.'}</p></div>
          {editing && <button type="button" className="admin-extras-cancel" onClick={cancelEdit} disabled={busy}><X size={14} />Cancel edit</button>}
        </div>
        <div className="admin-extras-form-grid">
          <label>Product
            <select value={form.productId} onChange={event => updateForm({ productId: event.target.value })} disabled={busy || !products.length} required>
              <option value="">{productsQuery.loading ? 'Loading products…' : products.length ? 'Select a product' : 'No products in this project'}</option>
              {products.map(productOption)}
            </select>
          </label>
          <label>As-of date<input type="date" value={form.asOfDate} onChange={event => updateForm({ asOfDate: event.target.value })} disabled={busy} required /></label>
          <label>Asset class<input value={form.assetClass} onChange={event => updateForm({ assetClass: event.target.value })} maxLength={100} placeholder="Bonds, Equities, Derivatives…" disabled={busy} required /></label>
          <label>Security ID<input value={form.securityId} onChange={event => updateForm({ securityId: event.target.value })} maxLength={255} placeholder="Optional identifier" disabled={busy} /></label>
          <label>Market value<input type="number" step="0.01" value={form.marketValue} onChange={event => updateForm({ marketValue: event.target.value })} placeholder="0.00" disabled={busy} required /></label>
          <label>Currency<input value={form.currency} onChange={event => updateForm({ currency: event.target.value })} maxLength={3} placeholder="USD" disabled={busy} required /></label>
          <label className="admin-extras-span">Attributes (JSON)<textarea rows={3} value={form.attributes} onChange={event => updateForm({ attributes: event.target.value })} placeholder='{"duration_years": 5, "credit_quality": "AAA"}' disabled={busy} spellCheck={false} /></label>
        </div>
        {noProducts && <p className="admin-extras-warning"><Info size={14} />Asset positions must reference a product, and this project has none. Create a product first — the backend returns 404 for unknown product IDs.</p>}
        {formError && <p role="alert" className="admin-extras-error"><AlertCircle size={14} /><span>{formError}</span></p>}
        <div className="admin-extras-form-actions">
          <button className="admin-primary-button" type="submit" disabled={busy || !projectId || (!products.length && !editing)}>
            <Plus size={16} />{busy ? 'Saving…' : editing ? 'Save changes' : 'Create position'}
          </button>
          <span className="admin-extras-form-note">Writes are recorded in the project audit trail.</span>
        </div>
      </form>
      : <p className="admin-extras-readonly"><LockKeyhole size={14} />Read-only: creating, editing, or deleting asset positions requires the registry write permission.</p>}
  </section>
}

export default AssetPositionsPanel
