import { useState } from 'react'
import { ArrowLeft, ArrowRight, Boxes, Plus, RefreshCw, Trash2 } from 'lucide-react'
import { useApi } from '../../api/ApiProvider'
import { useApiQuery } from '../../api/useApiQuery'
import { useWorkspace } from '../../api/WorkspaceContext'
import { canWriteRegistries } from '../../api/permissions'

const EMPTY_PRODUCTS = []
const EMPTY_MAPPINGS = []

export function ProductCatalog({ onBack, onNotify }) {
  const { projectId } = useWorkspace()
  const { request, user } = useApi()
  const canWrite = canWriteRegistries(user?.roles ?? [])
  const productsQuery = useApiQuery(projectId ? `/v1/products/?project_id=${encodeURIComponent(projectId)}&limit=500` : null)
  const products = productsQuery.data?.products ?? EMPTY_PRODUCTS
  const [selection, setSelection] = useState({ projectId: '', productId: '' })
  const scopedProducts = products.filter(product => product.project_id === projectId)
  const selectionIsCurrent = selection.projectId === projectId
  const selectedProductId = selectionIsCurrent && selection.productId
    ? selection.productId
    : scopedProducts[0]?.id ?? ''
  const selectedProduct = scopedProducts.find(product => product.id === selectedProductId) ?? null
  const activeProductId = selectedProduct?.id ?? (selectionIsCurrent ? selection.productId : '')
  const mappingsQuery = useApiQuery(activeProductId ? `/v1/products/${encodeURIComponent(activeProductId)}/mappings` : null)
  const mappings = mappingsQuery.data ?? EMPTY_MAPPINGS
  const [productFormOpen, setProductFormOpen] = useState(false)
  const [productBusy, setProductBusy] = useState(false)
  const [productError, setProductError] = useState('')
  const [productForm, setProductForm] = useState({ code: '', name: '', product_type: 'FIA', description: '' })
  const [mappingForm, setMappingForm] = useState({ source_system: '', source_product_code: '', effective_from: '', effective_to: '', mapping_data: '{}' })
  const [mappingBusy, setMappingBusy] = useState(false)
  const [mappingError, setMappingError] = useState('')
  const [deleteBusyId, setDeleteBusyId] = useState('')
  const [deleteError, setDeleteError] = useState('')

  const createProduct = async event => {
    event.preventDefault()
    if (!projectId || !canWrite || productBusy) return
    if (!productForm.code.trim() || !productForm.name.trim()) {
      setProductError('Product code and name are required.')
      return
    }
    setProductBusy(true)
    setProductError('')
    try {
      const created = await request('/v1/products/', {
        method: 'POST',
        body: JSON.stringify({
          project_id: projectId,
          code: productForm.code.trim(),
          name: productForm.name.trim(),
          product_type: productForm.product_type,
          description: productForm.description.trim() || null,
          status: 'active',
          configuration: {},
        }),
      })
      setProductForm({ code: '', name: '', product_type: 'FIA', description: '' })
      setProductFormOpen(false)
      setSelection({ projectId, productId: created.id })
      productsQuery.refetch()
      onNotify(`Product ${created.code} created.`)
    } catch (error) {
      setProductError(error instanceof Error ? error.message : 'Could not create the product.')
    } finally {
      setProductBusy(false)
    }
  }

  const createMapping = async event => {
    event.preventDefault()
    if (!selectedProduct || !canWrite || mappingBusy) return
    if (!mappingForm.source_system.trim() || !mappingForm.source_product_code.trim()) {
      setMappingError('Source system and source product code are required.')
      return
    }
    setMappingBusy(true)
    setMappingError('')
    let mappingData
    try {
      mappingData = JSON.parse(mappingForm.mapping_data)
      if (!mappingData || typeof mappingData !== 'object' || Array.isArray(mappingData)) {
        throw new Error('Mapping data must be a JSON object.')
      }
    } catch (error) {
      setMappingError(error instanceof Error ? error.message : 'Mapping data must be valid JSON.')
      setMappingBusy(false)
      return
    }
    try {
      await request(`/v1/products/${encodeURIComponent(selectedProduct.id)}/mappings`, {
        method: 'POST',
        body: JSON.stringify({
          source_system: mappingForm.source_system.trim(),
          source_product_code: mappingForm.source_product_code.trim(),
          effective_from: mappingForm.effective_from,
          ...(mappingForm.effective_to ? { effective_to: mappingForm.effective_to } : {}),
          mapping_data: mappingData,
        }),
      })
      setMappingForm({ source_system: '', source_product_code: '', effective_from: '', effective_to: '', mapping_data: '{}' })
      mappingsQuery.refetch()
      onNotify('Product mapping created.')
    } catch (error) {
      setMappingError(error instanceof Error ? error.message : 'Could not create the product mapping.')
    } finally {
      setMappingBusy(false)
    }
  }

  const deleteMapping = async mapping => {
    if (!selectedProduct || !canWrite || deleteBusyId) return
    if (!window.confirm(`Delete the ${mapping.source_system} mapping for ${mapping.source_product_code}?`)) return
    setDeleteBusyId(mapping.id)
    setDeleteError('')
    try {
      await request(`/v1/products/${encodeURIComponent(selectedProduct.id)}/mappings/${encodeURIComponent(mapping.id)}`, { method: 'DELETE' })
      mappingsQuery.refetch()
      onNotify('Product mapping deleted.')
    } catch (error) {
      setDeleteError(error instanceof Error ? error.message : 'Could not delete the product mapping.')
    } finally {
      setDeleteBusyId('')
    }
  }

  return <section className="space-y-5">
    <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#d8e0e6] bg-white p-5 shadow-sm">
      <div className="flex items-start gap-3">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#eff8de] text-[#315100]"><Boxes size={21} /></span>
        <div><p className="text-xs font-bold uppercase tracking-[.14em] text-[#66758a]">Registry management</p><h2 className="mt-1 text-xl font-bold text-[#101d3a]">Product Catalog &amp; Mappings</h2><p className="mt-1 text-sm text-[#687789]">Manage products and source-system identifiers for this workspace.</p></div>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-[#d8e0e6] bg-white px-3 text-sm font-bold text-[#14213d] hover:bg-[#f5f8fa]" onClick={onBack}><ArrowLeft size={15} />Model Library</button>
        <button type="button" className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-[#a4f000] bg-[#a4f000] px-3 text-sm font-bold text-[#102006] hover:brightness-95" onClick={() => { setProductError(''); setProductFormOpen(open => !open) }} disabled={!canWrite}><Plus size={15} />{productFormOpen ? 'Close product form' : 'Add product'}</button>
      </div>
    </header>

    {!projectId && <p role="alert" className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">Select a workspace to view its product catalog.</p>}
    {productsQuery.error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">Could not load products: {productsQuery.error.message}</p>}

    {productFormOpen && <form onSubmit={createProduct} className="grid gap-3 rounded-2xl border border-[#d8e0e6] bg-white p-5 shadow-sm md:grid-cols-2">
      <div className="md:col-span-2"><h3 className="font-bold text-[#101d3a]">Create a product</h3><p className="mt-1 text-xs text-[#687789]">The product is created in the currently selected workspace.</p></div>
      <label className="grid gap-1 text-xs font-semibold text-[#46556a]">Product code<input required maxLength={100} value={productForm.code} onChange={event => setProductForm(current => ({ ...current, code: event.target.value }))} placeholder="e.g. FIA-CAP10" className="min-h-10 rounded-lg border border-[#d8e0e6] px-3 text-sm text-[#101d3a]" /></label>
      <label className="grid gap-1 text-xs font-semibold text-[#46556a]">Product name<input required maxLength={255} value={productForm.name} onChange={event => setProductForm(current => ({ ...current, name: event.target.value }))} placeholder="e.g. FIA 10% Cap" className="min-h-10 rounded-lg border border-[#d8e0e6] px-3 text-sm text-[#101d3a]" /></label>
      <label className="grid gap-1 text-xs font-semibold text-[#46556a]">Product type<select value={productForm.product_type} onChange={event => setProductForm(current => ({ ...current, product_type: event.target.value }))} className="min-h-10 rounded-lg border border-[#d8e0e6] bg-white px-3 text-sm text-[#101d3a]">{['SPIA', 'MYGA', 'FIA', 'RILA'].map(type => <option key={type}>{type}</option>)}</select></label>
      <label className="grid gap-1 text-xs font-semibold text-[#46556a]">Description <span className="font-normal text-[#8290a0]">Optional</span><input value={productForm.description} onChange={event => setProductForm(current => ({ ...current, description: event.target.value }))} className="min-h-10 rounded-lg border border-[#d8e0e6] px-3 text-sm text-[#101d3a]" /></label>
      {productError && <p role="alert" className="text-sm text-red-700 md:col-span-2">{productError}</p>}
      <div className="md:col-span-2"><button type="submit" disabled={!canWrite || productBusy} className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-[#12213d] px-4 text-sm font-bold text-white disabled:opacity-50">{productBusy ? 'Creating…' : 'Create product'}<ArrowRight size={15} /></button></div>
    </form>}

    <div className="grid items-start gap-5 xl:grid-cols-[minmax(280px,.8fr)_minmax(0,1.7fr)]">
      <section className="rounded-2xl border border-[#d8e0e6] bg-white p-4 shadow-sm">
        <div className="mb-3 flex items-center justify-between gap-2"><div><h3 className="font-bold text-[#101d3a]">Products</h3><p className="text-xs text-[#687789]">{productsQuery.data?.total ?? products.length} in this workspace</p></div><button type="button" aria-label="Refresh products" onClick={productsQuery.refetch} className="grid h-9 w-9 place-items-center rounded-lg border border-[#d8e0e6] text-[#43546a]"><RefreshCw size={15} /></button></div>
        {productsQuery.loading && <p role="status" className="py-5 text-sm text-[#687789]">Loading products…</p>}
        {!productsQuery.loading && !productsQuery.error && products.length === 0 && <p className="rounded-lg bg-[#f6f8fa] p-4 text-sm text-[#687789]">No products have been registered in this workspace yet.</p>}
        <div className="space-y-2">{scopedProducts.map(product => <button key={product.id} type="button" aria-pressed={selectedProductId === product.id} onClick={() => { setSelection({ projectId, productId: product.id }); setMappingError(''); setDeleteError('') }} className={`w-full rounded-xl border p-3 text-left transition ${selectedProductId === product.id ? 'border-[#a4f000] bg-[#f7fce9] shadow-sm' : 'border-[#e1e6eb] bg-white hover:bg-[#f8fafb]'}`}>
          <span className="flex items-center justify-between gap-2"><b className="text-sm text-[#101d3a]">{product.name}</b><span className="rounded-full bg-[#eef2f5] px-2 py-1 text-[10px] font-bold uppercase text-[#526174]">{product.status}</span></span>
          <span className="mt-1 block text-xs text-[#687789]">{product.code} · {product.product_type}</span>
        </button>)}</div>
      </section>

      <section className="space-y-4 rounded-2xl border border-[#d8e0e6] bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#e6eaee] pb-4">
          <div><p className="text-xs font-bold uppercase tracking-[.12em] text-[#718096]">Source plan crosswalk</p><h3 className="mt-1 text-lg font-bold text-[#101d3a]">{selectedProduct ? selectedProduct.name : 'Select a product'}</h3>{selectedProduct && <p className="mt-1 text-xs text-[#687789]">{selectedProduct.code} · {selectedProduct.product_type} · {selectedProduct.status}</p>}</div>
          {selectedProduct && <button type="button" aria-label="Refresh mappings" onClick={mappingsQuery.refetch} className="grid h-9 w-9 place-items-center rounded-lg border border-[#d8e0e6] text-[#43546a]"><RefreshCw size={15} /></button>}
        </div>
        {selectedProduct && <>
          {mappingsQuery.loading && <p role="status" className="text-sm text-[#687789]">Loading mappings…</p>}
          {mappingsQuery.error && <p role="alert" className="text-sm text-red-700">Could not load mappings: {mappingsQuery.error.message}</p>}
          {deleteError && <p role="alert" className="text-sm text-red-700">{deleteError}</p>}
          {!mappingsQuery.loading && !mappingsQuery.error && mappings.length === 0 && <p className="rounded-lg bg-[#f6f8fa] p-4 text-sm text-[#687789]">No external product mappings are configured.</p>}
          {mappings.length > 0 && <div className="overflow-x-auto"><table className="w-full min-w-[620px] border-collapse text-left text-xs"><thead><tr className="border-b border-[#e2e7ec] text-[10px] uppercase tracking-wide text-[#718096]"><th className="px-2 py-2">Source system</th><th className="px-2 py-2">Source code</th><th className="px-2 py-2">Effective dates</th><th className="px-2 py-2">Mapping data</th><th className="px-2 py-2">Action</th></tr></thead><tbody>{mappings.map(mapping => <tr key={mapping.id} className="border-b border-[#eef1f4] align-top"><td className="px-2 py-3 font-semibold text-[#26374e]">{mapping.source_system}</td><td className="px-2 py-3 text-[#26374e]">{mapping.source_product_code}</td><td className="px-2 py-3 text-[#526174]">{mapping.effective_from}{mapping.effective_to ? ` – ${mapping.effective_to}` : ' – open'}</td><td className="max-w-[240px] px-2 py-3"><code className="block overflow-hidden text-ellipsis text-[#526174]" title={JSON.stringify(mapping.mapping_data)}>{JSON.stringify(mapping.mapping_data)}</code></td><td className="px-2 py-3"><button type="button" disabled={!canWrite || deleteBusyId === mapping.id} aria-label={`Delete ${mapping.source_system} mapping ${mapping.source_product_code}`} onClick={() => void deleteMapping(mapping)} className="inline-flex items-center gap-1 rounded-md border border-[#ead4d2] px-2 py-1.5 font-semibold text-[#9a3730] disabled:opacity-50"><Trash2 size={13} />{deleteBusyId === mapping.id ? 'Deleting…' : 'Delete'}</button></td></tr>)}</tbody></table></div>}
          {!canWrite && <p className="rounded-lg border border-[#e1e6eb] bg-[#f6f8fa] p-3 text-xs text-[#687789]">Your role is read-only. Product and mapping changes require `registries:write`.</p>}
          {canWrite && <form onSubmit={createMapping} className="grid gap-3 rounded-xl bg-[#f7f9fa] p-4 md:grid-cols-2">
            <div className="md:col-span-2"><h4 className="text-sm font-bold text-[#101d3a]">Add a source mapping</h4><p className="mt-1 text-xs text-[#687789]">Use an effective date range to control which external code maps to this product.</p></div>
            <label className="grid gap-1 text-xs font-semibold text-[#46556a]">Source system<input required maxLength={100} value={mappingForm.source_system} onChange={event => setMappingForm(current => ({ ...current, source_system: event.target.value }))} className="min-h-9 rounded-lg border border-[#d8e0e6] px-2.5 text-sm" /></label>
            <label className="grid gap-1 text-xs font-semibold text-[#46556a]">Source product code<input required maxLength={255} value={mappingForm.source_product_code} onChange={event => setMappingForm(current => ({ ...current, source_product_code: event.target.value }))} className="min-h-9 rounded-lg border border-[#d8e0e6] px-2.5 text-sm" /></label>
            <label className="grid gap-1 text-xs font-semibold text-[#46556a]">Effective from<input required type="date" value={mappingForm.effective_from} onChange={event => setMappingForm(current => ({ ...current, effective_from: event.target.value }))} className="min-h-9 rounded-lg border border-[#d8e0e6] px-2.5 text-sm" /></label>
            <label className="grid gap-1 text-xs font-semibold text-[#46556a]">Effective to <span className="font-normal text-[#8290a0]">Optional</span><input type="date" min={mappingForm.effective_from || undefined} value={mappingForm.effective_to} onChange={event => setMappingForm(current => ({ ...current, effective_to: event.target.value }))} className="min-h-9 rounded-lg border border-[#d8e0e6] px-2.5 text-sm" /></label>
            <label className="grid gap-1 text-xs font-semibold text-[#46556a] md:col-span-2">Mapping data (JSON object)<textarea rows={3} spellCheck={false} value={mappingForm.mapping_data} onChange={event => setMappingForm(current => ({ ...current, mapping_data: event.target.value }))} className="rounded-lg border border-[#d8e0e6] p-2.5 font-mono text-xs" /></label>
            {mappingError && <p role="alert" className="text-sm text-red-700 md:col-span-2">{mappingError}</p>}
            <div className="md:col-span-2"><button type="submit" disabled={mappingBusy} className="inline-flex min-h-9 items-center gap-2 rounded-lg bg-[#12213d] px-3 text-xs font-bold text-white disabled:opacity-50">{mappingBusy ? 'Saving…' : 'Create mapping'}<ArrowRight size={14} /></button></div>
          </form>}
        </>}
      </section>
    </div>
  </section>
}
