import { Fragment, useState } from 'react'
import { Archive, ArrowLeft, Box, CalendarDays, Check, ChevronRight, CircleAlert, GitCompare, LockKeyhole, Pencil, Plus, RefreshCw, RotateCcw, Save, ShieldCheck, Trash2, Workflow, X } from 'lucide-react'
import { useApi } from '../../api/ApiProvider'
import { useApiQuery } from '../../api/useApiQuery'
import { canApproveModels, hasPermission } from '../../api/permissions'
import { IllustrativeBadge } from '../../components/ui/IllustrativeBadge'
import './model-workspace.css'

const statusLabel = status => (status ?? 'unknown').replaceAll('_', ' ')
const reviewStatus = version => version?.status ?? (version?.is_current || version?.published_at ? 'published' : 'unknown')
// Mirrors require_mutable_model_version on the backend: approved, published, superseded and current published versions refuse definition edits.
const immutableVersionStates = ['approved', 'published', 'superseded']
const defaultValueToText = value => value == null ? '' : typeof value === 'string' ? value : JSON.stringify(value)
const textToDefaultValue = text => {
  const trimmed = text.trim()
  if (!trimmed) return null
  if (trimmed === 'true') return true
  if (trimmed === 'false') return false
  const numeric = Number(trimmed)
  return Number.isFinite(numeric) ? numeric : trimmed
}
const variableFormFields = [
  { key: 'display_name', label: 'Display name', hint: 'Blank clears', maxLength: 255 },
  { key: 'unit', label: 'Unit', hint: 'Optional', maxLength: 50 },
  { key: 'default_value', label: 'Default value', hint: 'Number, true/false or text', maxLength: 200 },
  { key: 'source', label: 'Source', hint: 'JSON · must keep the variable kind', maxLength: 400 },
  { key: 'description', label: 'Description', type: 'textarea', wide: true },
  { key: 'required', label: 'Required', type: 'checkbox' },
  { key: 'allow_scenario_override', label: 'Allow scenario override', type: 'checkbox' },
]
const outputFormFields = [
  { key: 'display_name', label: 'Display name', hint: 'Required', maxLength: 255 },
  { key: 'unit', label: 'Unit', hint: 'Optional', maxLength: 50 },
  { key: 'dimension', label: 'Dimension', hint: 'Optional', maxLength: 255 },
  { key: 'aggregation', label: 'Aggregation', hint: 'e.g. sum · end_of_period', maxLength: 20 },
  { key: 'sort_order', label: 'Sort order', type: 'number', hint: 'Whole number' },
  { key: 'description', label: 'Description', type: 'textarea', wide: true },
]
export function ModelWorkspace({ model, onNotify, onCreateProjection, onBack, onOpenFormulaStudio }) {
  const { request, user } = useApi()
  const canEdit = hasPermission(user?.roles ?? [], 'registries:write')
  const canReview = canApproveModels(user?.roles ?? [])
  const modelId = model?.id
  const detailQuery = useApiQuery(modelId ? `/v1/models/${encodeURIComponent(modelId)}` : null)
  const versionsQuery = useApiQuery(modelId ? `/v1/models/${encodeURIComponent(modelId)}/versions` : null)
  const detail = detailQuery.data
  const versions = versionsQuery.data?.versions ?? detail?.versions ?? []
  const [selectedVersionId, setSelectedVersionId] = useState('')
  const selectedVersion = versions.find(version => version.id === selectedVersionId)
    ?? versions.find(version => version.is_current)
    ?? detail?.current_version
    ?? null
  const versionId = selectedVersion?.id
  const structureQuery = useApiQuery(versionId ? `/v1/model-versions/${encodeURIComponent(versionId)}/structure` : null)
  const variablesQuery = useApiQuery(versionId ? `/v1/model-versions/${encodeURIComponent(versionId)}/variables` : null)
  const outputsQuery = useApiQuery(versionId ? `/v1/model-versions/${encodeURIComponent(versionId)}/published-outputs` : null)
  const [versionLabel, setVersionLabel] = useState('')
  const [changeSummary, setChangeSummary] = useState('')
  const [basis, setBasis] = useState('')
  const [createBusy, setCreateBusy] = useState(false)
  const [createError, setCreateError] = useState('')
  const [editingNotes, setEditingNotes] = useState(false)
  const [notesByVersion, setNotesByVersion] = useState({})
  const [saveBusy, setSaveBusy] = useState(false)
  const [actionError, setActionError] = useState('')
  const [rejectOpen, setRejectOpen] = useState(false)
  const [rejectReason, setRejectReason] = useState('')
  const [validationResult, setValidationResult] = useState(null)
  const [compareVersionId, setCompareVersionId] = useState('')
  const [compareOpen, setCompareOpen] = useState(false)
  const [variableDraft, setVariableDraft] = useState(null)
  const [outputDraft, setOutputDraft] = useState(null)
  const [definitionBusy, setDefinitionBusy] = useState('')
  const [variableError, setVariableError] = useState('')
  const [outputError, setOutputError] = useState('')
  const notes = selectedVersion
    ? notesByVersion[selectedVersion.id] ?? selectedVersion.notes ?? ''
    : ''
  const compareQuery = useApiQuery(
    compareOpen && versionId && compareVersionId
      ? `/v1/model-versions/${encodeURIComponent(versionId)}/compare/${encodeURIComponent(compareVersionId)}`
      : null,
  )

  const createDraftVersion = async () => {
    if (!canEdit || !modelId || createBusy) return
    setCreateBusy(true)
    setCreateError('')
    try {
      const created = await request(`/v1/models/${encodeURIComponent(modelId)}/versions`, {
        method: 'POST',
        body: JSON.stringify({
          ...(versionLabel.trim() ? { version_label: versionLabel.trim() } : {}),
          ...(selectedVersion?.id ? { parent_version_id: selectedVersion.id } : {}),
          ...((selectedVersion?.basis ?? basis.trim()) ? { basis: selectedVersion?.basis ?? basis.trim() } : {}),
          change_summary: changeSummary.trim() || null,
        }),
      })
      setVersionLabel('')
      setChangeSummary('')
      setSelectedVersionId(created.id)
      versionsQuery.refetch()
      detailQuery.refetch()
      onNotify(`Draft ${created.version_label} created.`)
    } catch (error) {
      setCreateError(error instanceof Error ? error.message : 'Could not create a model draft.')
    } finally {
      setCreateBusy(false)
    }
  }

  const saveNotes = async () => {
    if (!canEdit || !selectedVersion || selectedVersion.status !== 'draft' || saveBusy) return
    setSaveBusy(true)
    setActionError('')
    try {
      await request(`/v1/model-versions/${encodeURIComponent(selectedVersion.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ notes }),
      })
      setNotesByVersion(current => ({ ...current, [selectedVersion.id]: notes }))
      versionsQuery.refetch()
      detailQuery.refetch()
      setEditingNotes(false)
      onNotify('Draft version notes saved.')
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Could not save the draft notes.')
    } finally {
      setSaveBusy(false)
    }
  }

  const archiveVersion = async () => {
    if (!archiveAllowed || saveBusy) return
    if (!window.confirm(`Archive ${selectedVersion.version_label}? This version will be removed from the active version list.`)) return
    setSaveBusy(true)
    setActionError('')
    try {
      await request(`/v1/model-versions/${encodeURIComponent(selectedVersion.id)}`, { method: 'DELETE' })
      setSelectedVersionId('')
      setValidationResult(null)
      versionsQuery.refetch()
      detailQuery.refetch()
      onNotify(`Version ${selectedVersion.version_label} archived.`)
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Could not archive the version.')
    } finally {
      setSaveBusy(false)
    }
  }

  const runVersionAction = async (action, body = undefined) => {
    if (!selectedVersion || saveBusy) return
    setSaveBusy(true)
    setActionError('')
    try {
      const result = await request(`/v1/model-versions/${encodeURIComponent(selectedVersion.id)}/${action}`, {
        method: 'POST',
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      })
      if (action === 'validate') setValidationResult(result)
      versionsQuery.refetch()
      detailQuery.refetch()
      structureQuery.refetch()
      variablesQuery.refetch()
      onNotify(action === 'validate'
        ? `Model validation ${result.status ?? 'completed'}.`
        : action === 'approve' ? 'Model version approved.'
          : action === 'publish' ? 'Model version published and locked.'
            : action === 'rollback' ? 'Model version activated.'
              : 'Model version rejected.')
      if (action === 'reject') {
        setRejectOpen(false)
        setRejectReason('')
      }
    } catch (error) {
      setActionError(error instanceof Error ? error.message : `Could not ${action} this model version.`)
    } finally {
      setSaveBusy(false)
    }
  }

  const startOutputEdit = output => {
    setOutputError('')
    setOutputDraft(current => current?.name === output.variable_name ? null : ({
      name: output.variable_name,
      display_name: output.display_name ?? '',
      unit: output.unit ?? '',
      dimension: output.dimension ?? '',
      aggregation: output.aggregation ?? '',
      sort_order: String(output.sort_order ?? 0),
      description: output.description ?? '',
    }))
  }

  const saveOutputEdit = async () => {
    if (!definitionMutable || !versionId || !outputDraft || definitionBusy) return
    const original = (outputsQuery.data?.outputs ?? []).find(item => item.variable_name === outputDraft.name)
    if (!original) { setOutputError(`Published output ${outputDraft.name} is no longer listed for this version.`); return }
    const displayName = outputDraft.display_name.trim()
    const aggregation = outputDraft.aggregation.trim()
    const unit = outputDraft.unit.trim()
    const dimension = outputDraft.dimension.trim()
    const description = outputDraft.description.trim()
    if (!displayName) { setOutputError('Display name is required for a published output.'); return }
    if (!aggregation) { setOutputError('Aggregation is required, for example sum or end_of_period.'); return }
    const sortOrder = Number(outputDraft.sort_order.trim() || '0')
    if (!Number.isInteger(sortOrder)) { setOutputError('Sort order must be a whole number.'); return }
    const changes = {}
    if (displayName !== (original.display_name ?? '')) changes.display_name = displayName
    if (aggregation !== (original.aggregation ?? '')) changes.aggregation = aggregation
    if (unit !== (original.unit ?? '')) changes.unit = unit || null
    if (dimension !== (original.dimension ?? '')) changes.dimension = dimension || null
    if (description !== (original.description ?? '')) changes.description = description || null
    if (sortOrder !== (original.sort_order ?? 0)) changes.sort_order = sortOrder
    if (!Object.keys(changes).length) { setOutputDraft(null); setOutputError(''); return }
    setDefinitionBusy(`output:${outputDraft.name}`)
    setOutputError('')
    try {
      await request(`/v1/model-versions/${encodeURIComponent(versionId)}/published-outputs/${encodeURIComponent(outputDraft.name)}`, {
        method: 'PATCH',
        body: JSON.stringify(changes),
      })
      onNotify(`Published output ${outputDraft.name} updated.`)
      setOutputDraft(null)
      refreshVersionDependents()
    } catch (error) {
      setOutputError(error instanceof Error ? error.message : `Could not update published output ${outputDraft.name}.`)
    } finally {
      setDefinitionBusy('')
    }
  }

  const removeOutput = async output => {
    if (!definitionMutable || !versionId || definitionBusy) return
    if (!window.confirm(`Remove ${output.variable_name} from the published output contract of ${selectedVersion.version_label}? Results and reports that expect it will lose the column.`)) return
    setDefinitionBusy(`remove-output:${output.variable_name}`)
    setOutputError('')
    try {
      await request(`/v1/model-versions/${encodeURIComponent(versionId)}/published-outputs/${encodeURIComponent(output.variable_name)}`, { method: 'DELETE' })
      if (outputDraft?.name === output.variable_name) setOutputDraft(null)
      onNotify(`Published output ${output.variable_name} removed.`)
      refreshVersionDependents()
    } catch (error) {
      setOutputError(error instanceof Error ? error.message : `Could not remove published output ${output.variable_name}.`)
    } finally {
      setDefinitionBusy('')
    }
  }

  const definitionMutable = Boolean(canEdit && selectedVersion
    && !immutableVersionStates.includes(selectedVersion.status)
    && !(selectedVersion.is_current && selectedVersion.published_at))
  const definitionHint = !canEdit
    ? 'Your role is read-only for model registries: editing variables and published outputs requires `registries:write` permission.'
    : `This version is ${statusLabel(selectedVersion?.status)} and its definition contract is locked. Create a new draft version to edit variables or published outputs.`

  const refreshVersionDependents = () => {
    versionsQuery.refetch()
    detailQuery.refetch()
    structureQuery.refetch()
    variablesQuery.refetch()
    outputsQuery.refetch()
  }

  const startVariableEdit = variable => {
    setVariableError('')
    setVariableDraft(current => current?.name === variable.variable_name ? null : ({
      name: variable.variable_name,
      display_name: variable.display_name ?? '',
      unit: variable.unit ?? '',
      default_value: defaultValueToText(variable.default_value),
      source: JSON.stringify(variable.source ?? {}),
      description: variable.description ?? '',
      required: Boolean(variable.required),
      allow_scenario_override: Boolean(variable.allow_scenario_override),
    }))
  }

  const saveVariableEdit = async () => {
    if (!definitionMutable || !versionId || !variableDraft || definitionBusy) return
    const original = (variablesQuery.data?.variables ?? []).find(item => item.variable_name === variableDraft.name)
    if (!original) { setVariableError(`Variable ${variableDraft.name} is no longer listed for this version.`); return }
    const changes = {}
    const display = variableDraft.display_name.trim()
    const unit = variableDraft.unit.trim()
    const description = variableDraft.description.trim()
    const defaultText = variableDraft.default_value.trim()
    if (display !== (original.display_name ?? '')) changes.display_name = display || null
    if (unit !== (original.unit ?? '')) changes.unit = unit || null
    if (description !== (original.description ?? '')) changes.description = description || null
    if (defaultText !== defaultValueToText(original.default_value)) changes.default_value = textToDefaultValue(variableDraft.default_value)
    if (variableDraft.required !== Boolean(original.required)) changes.required = variableDraft.required
    if (variableDraft.allow_scenario_override !== Boolean(original.allow_scenario_override)) changes.allow_scenario_override = variableDraft.allow_scenario_override
    let sourceValue = null
    try {
      sourceValue = JSON.parse(variableDraft.source || '{}')
    } catch (parseError) {
      setVariableError('Source must be valid JSON, for example {"type":"input","column":"premium"}.')
      return
    }
    if (JSON.stringify(sourceValue) !== JSON.stringify(original.source ?? {})) {
      if (!sourceValue || typeof sourceValue !== 'object' || Array.isArray(sourceValue)) {
        setVariableError('Source must be a JSON object that keeps the variable kind.')
        return
      }
      changes.source = sourceValue
    }
    if (!Object.keys(changes).length) { setVariableDraft(null); setVariableError(''); return }
    setDefinitionBusy(`variable:${variableDraft.name}`)
    setVariableError('')
    try {
      await request(`/v1/model-versions/${encodeURIComponent(versionId)}/variables/${encodeURIComponent(variableDraft.name)}`, {
        method: 'PATCH',
        body: JSON.stringify(changes),
      })
      onNotify(`Variable ${variableDraft.name} updated.`)
      setVariableDraft(null)
      refreshVersionDependents()
    } catch (error) {
      setVariableError(error instanceof Error ? error.message : `Could not update variable ${variableDraft.name}.`)
    } finally {
      setDefinitionBusy('')
    }
  }

  const removeVariable = async variable => {
    if (!definitionMutable || !versionId || definitionBusy) return
    if (!window.confirm(`Remove ${variable.variable_name} from ${selectedVersion.version_label}? Formulas that reference it will fail validation.`)) return
    setDefinitionBusy(`remove:${variable.variable_name}`)
    setVariableError('')
    try {
      await request(`/v1/model-versions/${encodeURIComponent(versionId)}/variables/${encodeURIComponent(variable.variable_name)}`, { method: 'DELETE' })
      if (variableDraft?.name === variable.variable_name) setVariableDraft(null)
      onNotify(`Variable ${variable.variable_name} removed.`)
      refreshVersionDependents()
    } catch (error) {
      setVariableError(error instanceof Error ? error.message : `Could not remove variable ${variable.variable_name}.`)
    } finally {
      setDefinitionBusy('')
    }
  }

  const published = Boolean(selectedVersion?.is_current || selectedVersion?.status === 'published')
  const selfApprovalForbidden = Boolean(user?.id && (
    (selectedVersion?.created_by && selectedVersion.created_by === user.id)
    || (selectedVersion?.last_material_modified_by && selectedVersion.last_material_modified_by === user.id)
  ))
  const approvalAllowed = canReview && !published && !selfApprovalForbidden && ['validated', 'needs_review'].includes(selectedVersion?.status)
  const rollbackAllowed = canReview && selectedVersion && !selectedVersion.is_current && ['approved', 'published', 'superseded'].includes(selectedVersion.status)
  const archiveAllowed = canEdit && selectedVersion && !published && !['approved', 'published'].includes(selectedVersion.status)
  const lifecycleSteps = ['draft', 'validated', 'approved', 'published']
  const lifecycleStatus = reviewStatus(selectedVersion)
  const lifecycleIndex = lifecycleSteps.indexOf(lifecycleStatus)
  const lifecycleProgress = lifecycleStatus === 'needs_review' ? 1 : lifecycleStatus === 'superseded' ? 3 : lifecycleIndex

  const structure = structureQuery.data
  const variables = variablesQuery.data?.variables ?? []
  const outputs = outputsQuery.data?.outputs ?? []
  const formulaGroups = structure?.formula_groups ?? []

  return (
    <div className="model-workspace">
      <header className="mw-model-hero">
        <div className="mw-model-hero-main">
          <span className="mw-model-hero-icon"><Box size={25} /></span>
          <div className="mw-model-hero-copy">
            <div className="mw-model-hero-tags">
              <span className="mw-product-chip">{detail?.product_code ?? model?.product ?? 'Product unavailable'}</span>
              <span className={`mw-model-state mw-model-state-${(detail?.status ?? model?.status ?? 'unknown').toLowerCase().replaceAll('_', '-')}`}>{statusLabel(detail?.status ?? model?.status)}</span>
              {(detail?.product_code ?? model?.product) === 'MYGA' && <IllustrativeBadge />}
            </div>
            <p>{detail?.description || 'No description has been added for this model.'}</p>
            <div className="mw-model-id"><span>MODEL ID</span><code>{detail?.id ?? modelId}</code></div>
          </div>
        </div>
        <div className="mw-model-hero-actions">
          {onBack && <button className="mw-action-button" onClick={onBack}><ArrowLeft size={15} />Back to models</button>}
          {selectedVersion && <button className="mw-action-button" disabled={!canEdit || selectedVersion.status !== 'draft' || published || saveBusy} onClick={() => void runVersionAction('validate')}><ShieldCheck size={15} />{saveBusy ? 'Working…' : 'Validate model'}</button>}
          {selectedVersion && <button className="mw-action-button" onClick={() => onOpenFormulaStudio?.(modelId, selectedVersion.id)}><Workflow size={15} />Formula Studio</button>}
          <button className="mw-action-button" onClick={() => { detailQuery.refetch(); versionsQuery.refetch(); if (versionId) { structureQuery.refetch(); variablesQuery.refetch(); outputsQuery.refetch() } }}><RefreshCw size={15} />Refresh</button>
          <button className="mw-action-button mw-action-primary" onClick={onCreateProjection}>Create Projection Set<ChevronRight size={16} /></button>
        </div>
      </header>
      {detailQuery.error && <p role="alert">Could not load model detail: {detailQuery.error.message}</p>}
      {actionError && !rejectOpen && <p role="alert" className="mw-inline-error">{actionError}</p>}
      <div className="mw-workspace-layout">
        <div className="mw-main-column">
          <section className="mw-card mw-versions-card">
            <div className="mw-section-heading">
              <div><span className="mw-section-eyebrow">VERSION CONTROL</span><h2>Versions</h2><p>Review model history and select a version to inspect its structure.</p></div>
              <div className="mw-version-tools">
                <span className="mw-count-pill">{versions.length} {versions.length === 1 ? 'version' : 'versions'}</span>
                <label className="mw-compare-select">Compare with
                  <select aria-label="Compare selected version with" value={compareVersionId} onChange={event => setCompareVersionId(event.target.value)} disabled={!selectedVersion || versions.length < 2}>
                    <option value="">Choose version</option>
                    {versions.filter(version => version.id !== selectedVersion?.id).map(version => <option key={version.id} value={version.id}>{version.version_label} · {statusLabel(version.status)}</option>)}
                  </select>
                </label>
                <button type="button" className="mw-action-button" disabled={!compareVersionId || !selectedVersion} onClick={() => setCompareOpen(true)}><GitCompare size={15} />Compare</button>
              </div>
            </div>
            {versionsQuery.loading && <p role="status">Loading model versions…</p>}
            {versionsQuery.error && <p role="alert">Could not load versions: {versionsQuery.error.message}</p>}
            <div className="mw-version-list">{versions.map(version => {
              const versionPublished = Boolean(version.published_at || version.is_current)
              return <button key={version.id} aria-pressed={selectedVersion?.id === version.id} className={`mw-version-item ${selectedVersion?.id === version.id ? 'is-selected' : ''}`} onClick={() => { setSelectedVersionId(version.id); setEditingNotes(false); setValidationResult(null) }}>
                <span className="mw-version-icon"><Box size={17} /></span>
                <span className="mw-version-copy"><b>{version.version_label}</b><small>{version.basis ?? 'No basis'} <i>·</i> {version.created_at ? new Date(version.created_at).toLocaleDateString() : 'Date unavailable'}</small></span>
                <span className={`mw-version-status ${versionPublished ? 'is-published' : version.status === 'draft' ? 'is-draft' : ''}`}>{statusLabel(reviewStatus(version))}{versionPublished ? ' · locked' : ''}{version.status === 'draft' ? ' · not runnable' : ''}</span>
                <ChevronRight className="mw-version-chevron" size={17} />
              </button>
            })}{!versionsQuery.loading && !versionsQuery.error && !versions.length && <p className="mw-empty-state">No versions are listed for this model yet. Create a draft to start building its structure.</p>}</div>
          </section>

          <section className="mw-card mw-structure-card">
            <div className="mw-section-heading">
              <div><span className="mw-section-eyebrow">MODEL ARCHITECTURE</span><h2>Version structure</h2><p>{selectedVersion ? `${selectedVersion.version_label} · ${statusLabel(selectedVersion.status)}` : 'Select a model version to inspect its architecture.'}</p></div>
            </div>
            {structureQuery.loading && <p role="status">Loading model structure…</p>}
            {structureQuery.error && <p role="alert">Could not load structure: {structureQuery.error.message}</p>}
            {structure && <div className="mw-structure-content">
              {selectedVersion?.status === 'draft' && <p className="mw-governance-notice"><CircleAlert size={16} />This draft must be validated and independently approved before publication.</p>}
              {selectedVersion && <div className="mw-governance-actions">
                <button className="mw-action-button mw-action-primary" disabled={!canEdit || selectedVersion.status !== 'draft' || published || saveBusy} onClick={() => void runVersionAction('validate')}><ShieldCheck size={15} />{saveBusy ? 'Working…' : 'Validate model'}</button>
                <button className="mw-action-button" disabled={!approvalAllowed || saveBusy} title={selfApprovalForbidden ? 'Segregation of duties: you created or materially modified this version and cannot approve it.' : !canReview ? 'Model approval permission required.' : undefined} onClick={() => void runVersionAction('approve', {})}><Check size={15} />Approve</button>
                <button className="mw-action-button" disabled={!canReview || published || ['approved', 'rejected', 'superseded'].includes(selectedVersion.status) || saveBusy} onClick={() => { setRejectReason(''); setRejectOpen(true) }}>Reject</button>
                <button className="mw-action-button" disabled={!canEdit || selectedVersion.status !== 'approved' || published || selfApprovalForbidden || saveBusy} title={selfApprovalForbidden ? 'Segregation of duties: the version creator or material editor cannot publish this version.' : selectedVersion.status !== 'approved' ? 'Only independently approved versions can be published.' : undefined} onClick={() => void runVersionAction('publish')}><LockKeyhole size={15} />Publish</button>
                <button className="mw-action-button" disabled={!rollbackAllowed || saveBusy} title={!canReview ? 'Model approval permission required.' : undefined} onClick={() => { if (window.confirm(`Activate ${selectedVersion.version_label} as the current model version?`)) void runVersionAction('rollback') }}><RotateCcw size={15} />Rollback to this version</button>
                <button className="mw-action-button mw-action-danger" disabled={!archiveAllowed || saveBusy} title={published ? 'The current published version cannot be archived.' : undefined} onClick={() => void archiveVersion()}><Archive size={15} />Archive version</button>
              </div>}
              {selectedVersion && <ol className="mw-lifecycle-stepper" aria-label={`Version lifecycle: ${statusLabel(lifecycleStatus)}`}>
                {lifecycleSteps.map((step, index) => <li key={step} className={`${index < lifecycleProgress ? 'is-complete' : ''} ${index === lifecycleProgress ? 'is-current' : ''}`} aria-current={index === lifecycleProgress ? 'step' : undefined}><span>{index < lifecycleProgress ? <Check size={13} /> : index + 1}</span><b>{statusLabel(step)}</b></li>)}
                {['rejected', 'archived'].includes(lifecycleStatus) && <li className={`mw-lifecycle-terminal is-${lifecycleStatus}`} aria-current="step"><span>!</span><b>{statusLabel(lifecycleStatus)}</b></li>}
                {lifecycleStatus === 'superseded' && <li className="mw-lifecycle-terminal"><span>✓</span><b>superseded</b></li>}
              </ol>}
              {validationResult && <details className="mw-validation-result" open><summary>Latest validation: {validationResult.status ?? 'unknown'} · {validationResult.validation?.checks?.length ?? 0} checks</summary><ul>{(validationResult.validation?.checks ?? []).map((check, index) => <li key={`${check.code ?? check.name ?? 'check'}-${index}`} className={check.status === 'pass' ? 'is-pass' : 'is-warning'}><b>{check.status ?? 'unknown'}</b> · {check.label ?? check.code ?? check.name ?? 'Validation check'}{check.message ? ` — ${check.message}` : ''}</li>)}</ul>{validationResult.fingerprint && <small>Fingerprint: {validationResult.fingerprint}</small>}</details>}
              {selectedVersion && !canReview && <p className="mw-permission-note">Approval and rejection require `models:approve` permission.</p>}
              {selectedVersion && selfApprovalForbidden && <p className="mw-governance-notice"><CircleAlert size={16} />Four-Eyes control: you created or materially modified this version, so you cannot approve or publish it.</p>}
              {published && <p className="mw-published-notice"><LockKeyhole size={15} />Write-once published version. It cannot be edited or unpublished.</p>}
              <div className="mw-facts-grid">{Object.entries(structure.facts ?? {}).map(([label, value]) => <div className="mw-fact-tile" key={label}><small>{label.replaceAll('_', ' ')}</small><b>{value}</b></div>)}</div>
              <div className="mw-structure-section"><h3>Hierarchy</h3><div className="mw-hierarchy-list">{(structure.hierarchy ?? []).map((item, index) => <div className="mw-hierarchy-row" key={`${item.id ?? item.label}-${index}`} style={{ paddingLeft: `${Math.min(item.depth ?? 0, 8) * 14}px` }}><span>{item.label}</span><small>{item.level} · {item.meta}</small></div>)}</div></div>
              <div className="mw-structure-section"><h3>Formula groups</h3><div className="mw-formula-groups">{formulaGroups.map(group => <article key={group.id}><b>{group.name}</b><p>{group.formula_count} formulas <i>·</i> {group.version_label} <i>·</i> {group.lineage_state}</p>{group.description && <small>{group.description}</small>}</article>)}{!formulaGroups.length && <p className="mw-empty-inline">No formula groups reported.</p>}</div></div>
              {structure.validation && <details className="mw-validation-result"><summary>Validation · {structure.validation.status}</summary><pre>{JSON.stringify(structure.validation, null, 2)}</pre></details>}
            </div>}
          </section>

          <section className="mw-card mw-variables-card">
            <div className="mw-section-heading"><div><span className="mw-section-eyebrow">MODEL CATALOG</span><h2>Variables</h2><p>Definitions used by this model version.</p></div><span className="mw-count-pill">{variablesQuery.data?.total ?? variables.length} variables</span></div>
            {variablesQuery.loading && <p role="status">Loading variables…</p>}
            {variablesQuery.error && <p role="alert">Could not load variables: {variablesQuery.error.message}</p>}
            {(detail?.product_code ?? model?.product) === 'MYGA' && variables.some(variable => variable.variable_name === 'death_benefit') && <aside className="my-3 rounded-md border border-[#f0d9a0] bg-[#fff9e9] p-3 text-xs text-[#694b11]" role="note"><b>STATUS: NEEDS ACTUARIAL PRODUCT OWNER DECISION</b><p className="mt-1">Implemented baseline, Option B: <code>max(account_value_close, surrender_benefit)</code>. This formula is not a final approved actuarial rule.</p><p className="mt-1">Option A (account value) and the product-owner-specified Option C remain alternatives pending formal confirmation.</p></aside>}
            {selectedVersion && !definitionMutable && <p className="mw-permission-note">{definitionHint}</p>}
            {definitionMutable && <p className="mw-permission-note">Editing a variable definition or published output is recorded in the audit trail and resets validation for {selectedVersion?.version_label} back to draft.</p>}
            {variableError && <p role="alert" className="mw-inline-error">{variableError}</p>}
            <div className="mw-variable-table-wrap"><table className="mw-variable-table"><thead><tr><th>Variable</th><th>Kind / type</th><th>Unit</th><th>Required</th><th>Source</th>{selectedVersion && <th>Actions</th>}</tr></thead><tbody>{variables.map(variable => {
              const editingVariable = variableDraft?.name === variable.variable_name
              return <Fragment key={variable.id}>
                <tr>
                  <td><b>{variable.display_name ?? variable.variable_name}</b><small>{variable.variable_name} · {variable.description}</small></td>
                  <td>{variable.kind} / {variable.data_type}</td>
                  <td>{variable.unit ?? '—'}</td>
                  <td>{variable.required ? 'Yes' : 'No'}{variable.default_value != null && variable.default_value !== '' ? <small>default {defaultValueToText(variable.default_value)}</small> : null}</td>
                  <td>{variable.source?.type ?? '—'}{variable.allow_scenario_override ? <small>scenario override allowed</small> : null}</td>
                  {selectedVersion && <td><div className="flex flex-wrap items-center gap-1">
                    {definitionMutable ? <>
                      <button type="button" className="mw-action-button" disabled={Boolean(definitionBusy)} aria-expanded={editingVariable} onClick={() => startVariableEdit(variable)}><Pencil size={14} />{editingVariable ? 'Close' : 'Edit'}</button>
                      <button type="button" className="mw-action-button mw-action-danger" disabled={Boolean(definitionBusy)} onClick={() => void removeVariable(variable)}><Trash2 size={14} />{definitionBusy === `remove:${variable.variable_name}` ? 'Removing…' : 'Remove'}</button>
                    </> : <small className="text-[10px] text-[#71809f]">Locked in {statusLabel(selectedVersion.status)}</small>}
                  </div></td>}
                </tr>
                {editingVariable && <tr><td colSpan={6}><DefinitionForm title={`Edit variable ${variable.variable_name} · definition ${variable.version ?? 'v1'}`} fields={variableFormFields} draft={variableDraft} busy={definitionBusy === `variable:${variableDraft.name}`} onChange={patch => setVariableDraft(current => ({ ...current, ...patch }))} onSave={() => void saveVariableEdit()} onCancel={() => { setVariableDraft(null); setVariableError('') }} /></td></tr>}
              </Fragment>
            })}</tbody></table></div>
          </section>

          <section className="mw-card mw-outputs-card">
            <div className="mw-section-heading"><div><span className="mw-section-eyebrow">RESULT CONTRACT</span><h2>Published outputs</h2><p>Variables this version publishes to results, reports and downstream models.</p></div><span className="mw-count-pill">{outputs.length} {outputs.length === 1 ? 'output' : 'outputs'}</span></div>
            {outputsQuery.loading && <p role="status">Loading published outputs…</p>}
            {outputsQuery.error && <p role="alert">Could not load published outputs: {outputsQuery.error.message}</p>}
            {outputError && <p role="alert" className="mw-inline-error">{outputError}</p>}
            {!outputsQuery.loading && !outputsQuery.error && !outputs.length && <p className="mw-empty-inline">No published outputs are registered for the selected model version.</p>}
            {outputs.length > 0 && <div className="mw-variable-table-wrap"><table className="mw-variable-table"><thead><tr><th>Output</th><th>Unit</th><th>Dimension</th><th>Aggregation</th><th>Consumers</th>{selectedVersion && <th>Actions</th>}</tr></thead><tbody>{outputs.map(output => {
              const editingOutput = outputDraft?.name === output.variable_name
              return <Fragment key={output.variable_name}>
                <tr>
                  <td><b>{output.display_name}</b><small>{output.variable_name}{output.description ? ` · ${output.description}` : ''}</small></td>
                  <td>{output.unit ?? '—'}</td>
                  <td>{output.dimension ?? '—'}</td>
                  <td>{output.aggregation ?? '—'}</td>
                  <td>{output.consumer_count ?? 0}</td>
                  {selectedVersion && <td><div className="flex flex-wrap items-center gap-1">
                    {definitionMutable ? <>
                      <button type="button" className="mw-action-button" disabled={Boolean(definitionBusy)} aria-expanded={editingOutput} onClick={() => startOutputEdit(output)}><Pencil size={14} />{editingOutput ? 'Close' : 'Edit'}</button>
                      <button type="button" className="mw-action-button mw-action-danger" disabled={Boolean(definitionBusy)} onClick={() => void removeOutput(output)}><Trash2 size={14} />{definitionBusy === `remove-output:${output.variable_name}` ? 'Removing…' : 'Remove'}</button>
                    </> : <small className="text-[10px] text-[#71809f]">Locked in {statusLabel(selectedVersion.status)}</small>}
                  </div></td>}
                </tr>
                {editingOutput && <tr><td colSpan={6}><DefinitionForm title={`Edit published output ${output.variable_name}`} fields={outputFormFields} draft={outputDraft} busy={definitionBusy === `output:${outputDraft.name}`} onChange={patch => setOutputDraft(current => ({ ...current, ...patch }))} onSave={() => void saveOutputEdit()} onCancel={() => { setOutputDraft(null); setOutputError('') }} /></td></tr>}
              </Fragment>
            })}</tbody></table></div>}
          </section>
        </div>

        <aside className="mw-side-column">
          <section className="mw-card mw-details-card">
            <div className="mw-section-heading"><div><span className="mw-section-eyebrow">AT A GLANCE</span><h2>Model details</h2></div></div>
            <dl className="mw-detail-list"><dt>Status</dt><dd><span className="mw-detail-status">{statusLabel(detail?.status ?? model?.status)}</span></dd><dt>Owner</dt><dd>{detail?.owner?.full_name ?? model?.owner ?? 'Unavailable'}</dd><dt>Runs</dt><dd>{detail?.run_count ?? model?.runs ?? 0}</dd><dt>Updated</dt><dd><CalendarDays size={14} />{detail?.updated_at ? new Date(detail.updated_at).toLocaleDateString() : model?.updated ?? 'Unavailable'}</dd></dl>
            {detail?.access?.length > 0 && <div className="mt-3 border-t pt-3"><h3 className="font-bold">Access</h3>{detail.access.map(item => <p className="mt-1 text-xs" key={item.user.id}>{item.user.full_name} · {item.role}</p>)}</div>}
          </section>
          <section className="mw-card mw-create-version-card">
            <div className="mw-section-heading"><div><span className="mw-section-eyebrow">MODEL LIFECYCLE</span><h2>Create a draft</h2><p>Start a new version while preserving existing history.</p></div></div>
            {!canEdit && <p className="mw-permission-note">Your role is read-only for model registries.</p>}
            <label className="mw-form-field">Version label <span>Optional</span><input maxLength={30} value={versionLabel} onChange={event => setVersionLabel(event.target.value)} placeholder="e.g. v0.2" /></label>
            {!selectedVersion && <label className="mw-form-field">Basis <span>Required</span><input required value={basis} onChange={event => setBasis(event.target.value)} placeholder="e.g. 2026 year-end" /></label>}
            <label className="mw-form-field">Change summary <span>Optional</span><input value={changeSummary} onChange={event => setChangeSummary(event.target.value)} placeholder="Describe what this draft changes" /></label>
            {createError && <p role="alert" className="mw-inline-error">{createError}</p>}
            <button className="mw-action-button mw-action-primary mw-create-version-submit" disabled={!canEdit || createBusy || (!selectedVersion && !basis.trim())} onClick={() => void createDraftVersion()}><Plus size={16} />{createBusy ? 'Creating…' : 'Create draft version'}</button>
          </section>
          {selectedVersion && <section className="mw-card mw-notes-card">
            <div className="mw-section-heading"><div><span className="mw-section-eyebrow">VERSION NOTES</span><h2>Draft notes</h2><p>Notes are editable only while the selected version is a draft.</p></div></div>
            {selectedVersion.status === 'draft' ? <>
              <label className="mw-form-field">Notes<textarea className="mw-notes-input" disabled={!editingNotes} value={notes} onChange={event => setNotesByVersion(current => ({ ...current, [selectedVersion.id]: event.target.value }))} placeholder="Add context for reviewers and future maintainers." /></label>
              {canEdit && <div className="mw-notes-actions">{editingNotes ? <button className="mw-action-button mw-action-primary" disabled={saveBusy} onClick={() => void saveNotes()}><Save size={15} />Save notes</button> : <button className="mw-action-button" onClick={() => setEditingNotes(true)}>Edit notes</button>}</div>}
            </> : <p className="text-xs text-[#71809f]">This version is {statusLabel(selectedVersion.status)}; edit and archive actions are unavailable.</p>}
          </section>}
        </aside>
      </div>
      {rejectOpen && <div className="fixed inset-0 z-[100] grid place-items-center bg-black/40 p-4" onClick={() => setRejectOpen(false)}>
        <section aria-labelledby="model-reject-title" aria-modal="true" className="w-full max-w-lg rounded-xl bg-white p-5 shadow-xl" onClick={event => event.stopPropagation()} role="dialog">
          <header className="flex items-center justify-between gap-3"><h2 className="text-lg font-bold" id="model-reject-title">Reject model version</h2><button aria-label="Close rejection dialog" onClick={() => setRejectOpen(false)}><X size={18} /></button></header>
          <p className="my-3 text-sm text-[#71809f]">Provide a reason (at least 3 characters). This decision is recorded in the audit trail.</p>
          <label className="grid gap-1 text-sm">Reason<textarea autoFocus className="min-h-24 rounded border p-2" maxLength={2000} value={rejectReason} onChange={event => setRejectReason(event.target.value)} /></label>
          {actionError && <p role="alert" className="mt-2 text-sm text-red-700">{actionError}</p>}
          <div className="mt-4 flex justify-end gap-2"><button className="model-open-button" onClick={() => setRejectOpen(false)}>Cancel</button><button className="model-open-button" disabled={rejectReason.trim().length < 3 || saveBusy} onClick={() => void runVersionAction('reject', { reason: rejectReason.trim() })}>{saveBusy ? 'Rejecting…' : 'Reject version'}</button></div>
        </section>
      </div>}
      {compareOpen && <div className="fixed inset-0 z-[100] grid place-items-center bg-black/40 p-4" onClick={event => { if (event.target === event.currentTarget) setCompareOpen(false) }}>
        <section aria-labelledby="model-compare-title" aria-modal="true" className="max-h-[85vh] w-full max-w-3xl overflow-y-auto rounded-xl bg-white p-5 shadow-xl" onClick={event => event.stopPropagation()} role="dialog">
          <header className="flex items-start justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-wider text-[#71809f]">Version diff</p><h2 className="mt-1 text-lg font-bold text-[#101d3a]" id="model-compare-title">Compare {selectedVersion?.version_label} with {versions.find(version => version.id === compareVersionId)?.version_label}</h2></div><button aria-label="Close version comparison" onClick={() => setCompareOpen(false)}><X size={18} /></button></header>
          {compareQuery.loading && <p role="status" className="mt-4 text-sm text-[#687789]">Loading version comparison…</p>}
          {compareQuery.error && <div className="mt-4 flex items-center justify-between gap-3 text-sm text-red-700" role="alert"><span>Could not compare versions: {compareQuery.error.message}</span><button type="button" className="mw-action-button" onClick={compareQuery.refetch}><RefreshCw size={14} />Retry</button></div>}
          {compareQuery.data && <div className="mt-4 space-y-4">
            <ComparisonSection title="Formulas" value={compareQuery.data.formula_changes} />
            <ComparisonSection title="Variables" value={compareQuery.data.variable_changes} />
            <ComparisonSection title="Published outputs" value={compareQuery.data.published_output_changes} />
            <ComparisonSection title="Version metadata" value={compareQuery.data.metadata_changes} />
          </div>}
          <div className="mt-5 flex justify-end"><button className="mw-action-button" onClick={() => setCompareOpen(false)}>Close comparison</button></div>
        </section>
      </div>}
    </div>
  )
}

function ComparisonSection({ title, value }) {
  if (!value) return null
  const entries = [
    ...(value.added ?? []).map(item => ({ kind: 'Added', key: typeof item === 'string' ? item : item.key, detail: item })),
    ...(value.removed ?? []).map(item => ({ kind: 'Removed', key: typeof item === 'string' ? item : item.key, detail: item })),
    ...(value.modified ?? []).map(item => ({ kind: 'Modified', key: item.key, detail: item.changes ?? item })),
    ...Object.entries(value).filter(([key]) => !['added', 'removed', 'modified'].includes(key)).map(([key, detail]) => ({ kind: 'Changed', key, detail })),
  ]
  return <section className="rounded-lg border border-[#e1e6eb] p-3">
    <h3 className="font-bold text-[#14213d]">{title}</h3>
    {!entries.length && <p className="mt-1 text-xs text-[#687789]">No changes.</p>}
    {entries.length > 0 && <ul className="mt-2 space-y-2">{entries.map((entry, index) => <li key={`${entry.kind}-${entry.key}-${index}`} className="rounded-md bg-[#f7f9fa] p-2 text-xs"><b className={entry.kind === 'Removed' ? 'text-[#9a3730]' : entry.kind === 'Added' ? 'text-[#387800]' : 'text-[#345477]'}>{entry.kind}</b><code className="ml-2 font-semibold">{entry.key}</code><pre className="mt-1 overflow-x-auto whitespace-pre-wrap text-[11px] text-[#526174]">{JSON.stringify(entry.detail, null, 2)}</pre></li>)}</ul>}
  </section>
}

function DefinitionForm({ title, fields, draft, busy, onChange, onSave, onCancel }) {
  if (!draft) return null
  return <div className="rounded-lg border border-[#dfe7ea] bg-[#f7f9fa] p-3">
    <h4 className="text-xs font-bold uppercase tracking-[.08em] text-[#627186]">{title}</h4>
    <div className="mt-3 grid gap-3 md:grid-cols-2">
      {fields.map(field => {
        const value = draft[field.key]
        if (field.type === 'checkbox') return <label className="flex items-center gap-2 text-[11px] font-semibold text-[#2b3a50]" key={field.key}><input className="h-4 w-4" type="checkbox" checked={Boolean(value)} disabled={busy} onChange={event => onChange({ [field.key]: event.target.checked })} />{field.label}</label>
        return <label className={`mw-form-field ${field.wide ? 'md:col-span-2' : ''}`} key={field.key}>{field.label} {field.hint && <span>{field.hint}</span>}{field.type === 'textarea'
          ? <textarea rows={2} value={value} disabled={busy} onChange={event => onChange({ [field.key]: event.target.value })} />
          : <input type={field.type === 'number' ? 'number' : 'text'} value={value} maxLength={field.maxLength} disabled={busy} onChange={event => onChange({ [field.key]: event.target.value })} />}</label>
      })}
    </div>
    <div className="mt-3 flex flex-wrap justify-end gap-2">
      <button type="button" className="mw-action-button" disabled={busy} onClick={onCancel}>Cancel</button>
      <button type="button" className="mw-action-button mw-action-primary" disabled={busy} onClick={onSave}><Save size={15} />{busy ? 'Saving…' : 'Save changes'}</button>
    </div>
  </div>
}
