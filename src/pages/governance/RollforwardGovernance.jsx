import { useEffect, useMemo, useState } from 'react'
import {
  AlertCircle,
  Archive,
  CheckCircle2,
  ChevronDown,
  Copy,
  Eye,
  GitBranch,
  Pencil,
  Plus,
  Rocket,
  Trash2,
  X,
} from 'lucide-react'
import './governance.css'
import { useApi } from '../../api/ApiProvider'
import { useApiQuery } from '../../api/useApiQuery'
import { useWorkspace } from '../../api/WorkspaceContext'
import { canWriteRegistries } from '../../api/permissions'

const IMMUTABLE_MSG = 'Published versions are immutable — use New version instead.'

const GOV_TABS = [
  { id: 'templates', label: 'Rollforward templates' },
  { id: 'jobs', label: 'Rollforward jobs' },
  { id: 'reports', label: 'Governance reports' },
  { id: 'datasets', label: 'Derived datasets' },
]

const JOB_STATUSES = ['draft', 'queued', 'running', 'completed', 'failed', 'cancelled']
const STEP_TYPES = ['snapshot', 'movement', 'calculation', 'allocation']

const formatDateTime = (value) => (value ? new Date(value).toLocaleString() : '—')
const shortId = (value) => {
  if (!value) return '—'
  return value.length > 14 ? `${value.slice(0, 8)}…${value.slice(-4)}` : value
}

function parseJsonObject(text, label, { required = false, allowEmptyObject = true } = {}) {
  const trimmed = String(text ?? '').trim()
  if (!trimmed) {
    if (required) return { error: `${label} is required.` }
    return { value: allowEmptyObject ? {} : undefined }
  }
  try {
    const parsed = JSON.parse(trimmed)
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { error: `${label} must be a JSON object.` }
    }
    return { value: parsed }
  } catch {
    return { error: `${label} is not valid JSON.` }
  }
}

function StatusPill({ status }) {
  const normalized = String(status ?? '').toLowerCase()
  return <span className={`gov-pill gov-pill-${normalized}`}>{status ?? 'unknown'}</span>
}

function NoticeBanner({ notice, onDismiss }) {
  if (!notice) return null
  const kind = notice.kind === 'success' ? 'gov-notice-success' : notice.kind === 'error' ? 'gov-notice-error' : 'gov-notice-warning'
  const Icon = notice.kind === 'success' ? CheckCircle2 : AlertCircle
  return (
    <div className={`gov-notice ${kind}`} role={notice.kind === 'error' ? 'alert' : 'status'}>
      <Icon size={15} />
      <span>{notice.text}</span>
      {onDismiss && <button aria-label="Dismiss message" onClick={onDismiss}><X size={14} /></button>}
    </div>
  )
}

function useGovernanceNotice() {
  const [notice, setNotice] = useState(null)
  const success = (text) => setNotice({ kind: 'success', text })
  const failure = (error, fallback = 'The request failed.', preserveServerMessage = false) => {
    // Job status transitions also return 409, but with a meaningful transition message;
    // only registry immutability conflicts get the generic guidance.
    const text = error?.status === 409 && !preserveServerMessage ? IMMUTABLE_MSG : (error?.message || fallback)
    setNotice({ kind: 'error', text })
  }
  return { notice, setNotice, success, failure }
}

export function RollforwardGovernance() {
  const { projectId } = useWorkspace()
  const { request, user } = useApi()
  const canWrite = canWriteRegistries(user?.roles ?? [])
  const [subTab, setSubTab] = useState('templates')

  const templatesQuery = useApiQuery(projectId ? `/v1/projects/${projectId}/rollforward-templates` : null)
  const jobsQuery = useApiQuery(projectId ? `/v1/projects/${projectId}/rollforward-jobs` : null)
  const reportsQuery = useApiQuery(projectId ? `/v1/projects/${projectId}/reports` : null)
  const datasetsQuery = useApiQuery(projectId ? `/v1/projects/${projectId}/derived-datasets` : null)
  const runsQuery = useApiQuery(projectId ? `/v1/runs?project_id=${encodeURIComponent(projectId)}&limit=10` : null)

  if (!projectId) return <div className="gov-page"><p className="gov-empty">Select a project to view governance objects.</p></div>

  const tabProps = { projectId, request, canWrite }
  return (
    <div className="gov-page flex flex-col gap-3.5">
      {!canWrite && (
        <div className="gov-notice gov-notice-readonly" role="note">
          <AlertCircle size={15} />
          <span>Read-only access — your role does not include registry write permission. You can browse governance objects but cannot create, edit, version, publish or archive them.</span>
        </div>
      )}
      <nav className="gov-tabs flex items-center gap-7 overflow-x-auto" aria-label="Governance sections">
        {GOV_TABS.map((tab) => (
          <button key={tab.id} className={subTab === tab.id ? 'gov-tab-active' : ''} onClick={() => setSubTab(tab.id)}>{tab.label}</button>
        ))}
      </nav>
      {subTab === 'templates' && <TemplatesTab query={templatesQuery} {...tabProps} />}
      {subTab === 'jobs' && <JobsTab query={jobsQuery} templatesQuery={templatesQuery} {...tabProps} />}
      {subTab === 'reports' && <ReportsTab query={reportsQuery} {...tabProps} />}
      {subTab === 'datasets' && <DatasetsTab query={datasetsQuery} runsQuery={runsQuery} {...tabProps} />}
    </div>
  )
}

/* ------------------------------------------------------------------ A. Templates */

function TemplatesTab({ projectId, request, canWrite, query }) {
  const { notice, setNotice, success, failure } = useGovernanceNotice()
  const [details, setDetails] = useState({})
  const [openId, setOpenId] = useState(null)
  const [mode, setMode] = useState(null) // 'create' | { edit: template }
  const [busy, setBusy] = useState(null)

  const templates = query.data?.templates ?? []

  useEffect(() => {
    if (!templates.length) return
    let cancelled = false
    Promise.all(templates.map((t) => request(`/v1/rollforward-templates/${t.id}`)
      .then((detail) => (detail ? [t.id, detail] : null))
      .catch(() => null)))
      .then((pairs) => { if (!cancelled) setDetails(Object.fromEntries(pairs.filter(Boolean))) })
    return () => { cancelled = true }
  }, [templates, request])

  const runAction = async (key, fn, successText) => {
    setBusy(key)
    setNotice(null)
    try {
      await fn()
      success(successText)
      query.refetch()
    } catch (error) {
      failure(error)
    } finally {
      setBusy(null)
    }
  }

  const archive = (template) => {
    if (!window.confirm(`Archive template "${template.name}" (v${template.version_number})? This is a soft archive.`)) return
    void runAction(`archive-${template.id}`, () => request(`/v1/rollforward-templates/${template.id}`, { method: 'DELETE' }), `Template "${template.name}" archived.`)
  }

  return (
    <section className="gov-panel">
      <header className="gov-panel-head flex items-center justify-between gap-3">
        <div><h2>Rollforward templates</h2><p>Versioned step definitions for rollforward executions in this project.</p></div>
        <div className="flex items-center gap-2">
          <button className="gov-button-ghost" onClick={query.refetch}><ChevronDown size={14} />Refresh</button>
          {mode !== 'create' && <button className="gov-button-primary" disabled={!canWrite} title={canWrite ? undefined : 'Requires registry write permission'} onClick={() => { setMode('create'); setNotice(null) }}><Plus size={15} />New template</button>}
        </div>
      </header>
      <NoticeBanner notice={notice} onDismiss={() => setNotice(null)} />
      {query.error && <NoticeBanner notice={{ kind: 'error', text: `Could not load templates: ${query.error.message}` }} />}
      {mode === 'create' && (
        <TemplateForm
          projectId={projectId} request={request} mode="create"
          onDone={(message) => { setMode(null); success(message); query.refetch() }}
          onError={(error) => failure(error)} onCancel={() => { setMode(null); setNotice(null) }}
        />
      )}
      {mode && typeof mode === 'object' && mode.edit && (
        <TemplateForm
          projectId={projectId} request={request} mode="edit" template={mode.edit}
          onDone={(message) => { setMode(null); success(message); query.refetch() }}
          onError={(error) => failure(error, IMMUTABLE_MSG)} onCancel={() => { setMode(null); setNotice(null) }}
        />
      )}
      <div className="gov-table gov-table-templates">
        <div className="gov-table-head gov-cols-templates"><span>Name</span><span>Version</span><span>Status</span><span>Model version</span><span>Steps</span><span>Updated</span><span>Actions</span></div>
        {query.loading && <p className="gov-empty">Loading templates…</p>}
        {!query.loading && !templates.length && <p className="gov-empty">No rollforward templates exist for this project yet.</p>}
        {!query.loading && templates.map((template) => {
          const detail = details[template.id]
          const stepCount = detail?.steps?.length ?? template.steps?.length
          const archived = template.status === 'archived'
          const draft = template.status === 'draft'
          return (
            <div key={template.id} className="gov-rowgroup">
              <div className="gov-row gov-cols-templates">
                <button className="gov-cell-name" onClick={() => setOpenId(openId === template.id ? null : template.id)} title={template.id}><b>{template.name}</b>{template.description && <small>{template.description}</small>}</button>
                <span className="gov-cell-meta">v{template.version_number}</span>
                <span><StatusPill status={template.status} /></span>
                <span className="gov-cell-mono" title={template.model_version_id}>{shortId(template.model_version_id)}</span>
                <span className="gov-cell-meta">{stepCount == null ? '—' : stepCount}</span>
                <span className="gov-cell-meta">{formatDateTime(template.updated_at)}</span>
                <div className="gov-actions">
                  <button className="gov-icon-button" title={openId === template.id ? 'Hide steps' : 'Show steps'} onClick={() => setOpenId(openId === template.id ? null : template.id)}><Eye size={14} /></button>
                  {draft && <button className="gov-icon-button" disabled={!canWrite} title={canWrite ? 'Edit draft' : 'Requires registry write permission'} onClick={() => { setMode({ edit: template }); setNotice(null) }}><Pencil size={14} /></button>}
                  {!archived && <button className="gov-icon-button" disabled={busy != null || !canWrite} title={canWrite ? 'Create new draft version' : 'Requires registry write permission'} onClick={() => void runAction(`ver-${template.id}`, () => request(`/v1/rollforward-templates/${template.id}/versions`, { method: 'POST' }), `New draft version created from "${template.name}".`)}><Copy size={14} /></button>}
                  {draft && <button className="gov-icon-button" disabled={busy != null || !canWrite} title={canWrite ? 'Publish' : 'Requires registry write permission'} onClick={() => void runAction(`pub-${template.id}`, () => request(`/v1/rollforward-templates/${template.id}/publish`, { method: 'POST' }), `Template "${template.name}" v${template.version_number} published.`)}><Rocket size={14} /></button>}
                  {!archived && <button className="gov-icon-button gov-icon-danger" disabled={busy != null || !canWrite} title={canWrite ? 'Archive' : 'Requires registry write permission'} onClick={() => archive(template)}><Archive size={14} /></button>}
                </div>
              </div>
              {openId === template.id && (
                <div className="gov-detail">
                  {detail == null && <p className="gov-empty">Loading steps…</p>}
                  {detail && (
                    <div className="gov-steps">
                      <h3>Steps — {detail.name} v{detail.version_number}</h3>
                      {(detail.steps ?? []).length === 0 && <p className="gov-empty">No steps defined.</p>}
                      {(detail.steps ?? []).map((step) => (
                        <div className="gov-step-row" key={step.id}>
                          <span className="gov-step-seq">{step.sequence}</span>
                          <span className="gov-cell-mono" title={step.id}>{step.step_key}</span>
                          <b>{step.name}</b>
                          <span className="gov-step-type">{step.step_type}</span>
                          <span><StatusPill status={step.status ?? detail.status} /></span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </section>
  )
}

function TemplateForm({ projectId, request, mode, template, onDone, onError, onCancel }) {
  const isCreate = mode === 'create'
  const [name, setName] = useState(template?.name ?? '')
  const [description, setDescription] = useState(template?.description ?? '')
  const [modelVersionId, setModelVersionId] = useState(template?.model_version_id ?? '')
  const [configuration, setConfiguration] = useState(template && Object.keys(template.configuration ?? {}).length ? JSON.stringify(template.configuration, null, 2) : '')
  const [steps, setSteps] = useState([{ step_key: '', name: '', step_type: 'movement' }])
  const [modelOptions, setModelOptions] = useState([])
  const [loadingModels, setLoadingModels] = useState(false)
  const [formError, setFormError] = useState(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!isCreate) return
    let cancelled = false
    setLoadingModels(true)
    request(`/v1/projects/${projectId}/models`)
      .then(async (response) => {
        const models = response?.models ?? []
        const groups = await Promise.all(models.map(async (model) => {
          try {
            const versions = await request(`/v1/models/${model.id}/versions`)
            return (versions?.versions ?? []).map((version) => ({
              value: version.id,
              label: `${model.name} · ${version.version_label} (${version.status})`,
            }))
          } catch { return [] }
        }))
        if (!cancelled) setModelOptions(groups.flat())
      })
      .catch((error) => { if (!cancelled) setFormError(error?.message ?? 'Could not load model versions.') })
      .finally(() => { if (!cancelled) setLoadingModels(false) })
    return () => { cancelled = true }
  }, [isCreate, projectId, request])

  const submit = async (event) => {
    event.preventDefault()
    setFormError(null)
    const configResult = parseJsonObject(configuration, 'Configuration')
    if (configResult.error) { setFormError(configResult.error); return }
    if (isCreate && !name.trim()) { setFormError('Template name is required.'); return }
    if (isCreate && !modelVersionId) { setFormError('A model version is required.'); return }
    setBusy(true)
    try {
      if (isCreate) {
        const cleanSteps = steps
          .filter((step) => step.step_key.trim() && step.name.trim())
          .map((step, index) => ({
            step_key: step.step_key.trim(),
            name: step.name.trim(),
            step_type: step.step_type.trim() || 'calculation',
            sequence: index + 1,
          }))
        const body = {
          name: name.trim(),
          description: description.trim() || null,
          model_version_id: modelVersionId,
          configuration: configResult.value,
        }
        if (cleanSteps.length) body.steps = cleanSteps
        await request(`/v1/projects/${projectId}/rollforward-templates`, { method: 'POST', body: JSON.stringify(body) })
        onDone(`Template "${name.trim()}" created as draft.`)
      } else {
        const body = { name: name.trim() || template.name, description: description.trim() || null }
        if (configuration.trim()) body.configuration = configResult.value
        await request(`/v1/rollforward-templates/${template.id}`, { method: 'PATCH', body: JSON.stringify(body) })
        onDone(`Draft template "${body.name}" updated.`)
      }
    } catch (error) {
      if (error?.status === 409) setFormError(IMMUTABLE_MSG)
      else onError(error)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="gov-form" onSubmit={submit}>
      <div className="gov-form-title">{isCreate ? 'New rollforward template' : `Edit draft — ${template?.name} v${template?.version_number}`}</div>
      {formError && <div className="gov-notice gov-notice-error" role="alert"><AlertCircle size={15} /><span>{formError}</span></div>}
      <div className="gov-form-grid">
        <label className="gov-field">Name<input required={isCreate} value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. MYGA cohort rollforward" maxLength={255} /></label>
        <label className="gov-field">Description<input value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Optional" /></label>
        {isCreate && (
          <label className="gov-field">Model version
            <select required value={modelVersionId} onChange={(event) => setModelVersionId(event.target.value)}>
              <option value="">{loadingModels ? 'Loading model versions…' : 'Select a model version'}</option>
              {modelOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
            {!loadingModels && !modelOptions.length && <small className="gov-field-hint">No model versions were found for this project.</small>}
          </label>
        )}
        <label className="gov-field gov-field-wide">Configuration (JSON, optional)<textarea rows={3} value={configuration} onChange={(event) => setConfiguration(event.target.value)} placeholder='{"tolerance": 0.01}' /></label>
      </div>
      {isCreate && (
        <div className="gov-step-editor">
          <div className="gov-form-subtitle">Steps</div>
          {steps.map((step, index) => (
            <div className="gov-step-edit-row" key={index}>
              <input value={step.step_key} onChange={(event) => setSteps((rows) => rows.map((row, i) => (i === index ? { ...row, step_key: event.target.value } : row)))} placeholder="step_key" />
              <input value={step.name} onChange={(event) => setSteps((rows) => rows.map((row, i) => (i === index ? { ...row, name: event.target.value } : row)))} placeholder="Step name" />
              <input list="gov-step-types" value={step.step_type} onChange={(event) => setSteps((rows) => rows.map((row, i) => (i === index ? { ...row, step_type: event.target.value } : row)))} placeholder="step_type" />
              <button type="button" className="gov-icon-button gov-icon-danger" aria-label={`Remove step ${index + 1}`} disabled={steps.length === 1} onClick={() => setSteps((rows) => rows.filter((_, i) => i !== index))}><Trash2 size={13} /></button>
            </div>
          ))}
          <datalist id="gov-step-types">{STEP_TYPES.map((type) => <option key={type} value={type} />)}</datalist>
          <button type="button" className="gov-button-ghost" onClick={() => setSteps((rows) => [...rows, { step_key: '', name: '', step_type: 'movement' }])}><Plus size={13} />Add step</button>
        </div>
      )}
      <div className="gov-form-actions">
        <button className="gov-button-primary" type="submit" disabled={busy}>{busy ? 'Saving…' : isCreate ? 'Create template' : 'Save changes'}</button>
        <button className="gov-button-ghost" type="button" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  )
}

/* ------------------------------------------------------------------ B. Jobs */

function JobsTab({ projectId, request, canWrite, query, templatesQuery }) {
  const { notice, setNotice, success, failure } = useGovernanceNotice()
  const [creating, setCreating] = useState(false)
  const [openId, setOpenId] = useState(null)
  const [jobDetails, setJobDetails] = useState({})
  const [busy, setBusy] = useState(null)

  const jobs = query.data?.jobs ?? []
  const templates = useMemo(() => (templatesQuery.data?.templates ?? []).filter((t) => t.status !== 'archived'), [templatesQuery.data])

  const openJob = (job) => {
    const next = openId === job.id ? null : job.id
    setOpenId(next)
    if (next && !jobDetails[next]) {
      request(`/v1/rollforward-jobs/${next}`)
        .then((detail) => { if (detail) setJobDetails((cache) => ({ ...cache, [next]: detail })) })
        .catch((error) => failure(error, 'Could not load job steps.'))
    }
  }

  const updateJob = (job, patch, successText, key) => {
    setBusy(key)
    setNotice(null)
    request(`/v1/rollforward-jobs/${job.id}`, { method: 'PATCH', body: JSON.stringify(patch) })
      .then(() => { success(successText); query.refetch() })
      .catch((error) => failure(error, 'Could not update the job.', true))
      .finally(() => setBusy(null))
  }

  return (
    <section className="gov-panel">
      <header className="gov-panel-head flex items-center justify-between gap-3">
        <div><h2>Rollforward jobs</h2><p>Scheduled executions of a rollforward template over a date window.</p></div>
        <div className="flex items-center gap-2">
          <button className="gov-button-ghost" onClick={query.refetch}><ChevronDown size={14} />Refresh</button>
          {!creating && <button className="gov-button-primary" disabled={!canWrite} title={canWrite ? undefined : 'Requires registry write permission'} onClick={() => { setCreating(true); setNotice(null) }}><Plus size={15} />New job</button>}
        </div>
      </header>
      <NoticeBanner notice={notice} onDismiss={() => setNotice(null)} />
      {query.error && <NoticeBanner notice={{ kind: 'error', text: `Could not load jobs: ${query.error.message}` }} />}
      {creating && (
        <JobForm
          projectId={projectId} request={request} templates={templates}
          onDone={(message) => { setCreating(false); success(message); query.refetch() }}
          onError={failure} onCancel={() => { setCreating(false); setNotice(null) }}
        />
      )}
      <div className="gov-table gov-table-jobs">
        <div className="gov-table-head gov-cols-jobs"><span>Name</span><span>Window</span><span>Status</span><span>Template</span><span>Run set</span><span>Actions</span></div>
        {query.loading && <p className="gov-empty">Loading jobs…</p>}
        {!query.loading && !jobs.length && <p className="gov-empty">No rollforward jobs exist for this project yet.</p>}
        {!query.loading && jobs.map((job) => {
          const detail = jobDetails[job.id] ?? job
          return (
            <div className="gov-rowgroup" key={job.id}>
              <div className="gov-row gov-cols-jobs">
                <button className="gov-cell-name" onClick={() => openJob(job)} title={job.id}><b>{job.name}</b><small>{shortId(job.id)}</small></button>
                <span className="gov-cell-meta">{job.from_date} → {job.to_date}</span>
                <span><StatusPill status={job.status} /></span>
                <span className="gov-cell-mono" title={job.template_id}>{shortId(job.template_id)}</span>
                <span className="gov-cell-mono" title={job.run_set_id ?? ''}>{job.run_set_id ? shortId(job.run_set_id) : '—'}</span>
                <div className="gov-actions">
                  <button className="gov-icon-button" title={openId === job.id ? 'Hide steps' : 'Show steps'} onClick={() => openJob(job)}><Eye size={14} /></button>
                  {canWrite && <JobStatusControl job={job} busy={busy} onApply={(patch, text) => updateJob(job, patch, text, `patch-${job.id}`)} />}
                </div>
              </div>
              {openId === job.id && (
                <div className="gov-detail">
                  {!jobDetails[job.id] && <p className="gov-empty">Loading job steps…</p>}
                  {jobDetails[job.id] && (
                    <div className="gov-steps">
                      <h3>Execution steps — {job.name}</h3>
                      {(detail.steps ?? []).length === 0 && <p className="gov-empty">No steps recorded for this job.</p>}
                      {(detail.steps ?? []).map((step) => (
                        <div className="gov-step-row" key={step.id}>
                          <span className="gov-step-seq">{step.sequence}</span>
                          <span className="gov-cell-mono" title={step.id}>{step.step_key}</span>
                          <b>{step.name}</b>
                          <span className="gov-step-type">{step.step_type}</span>
                          <span><StatusPill status={step.status ?? 'pending'} /></span>
                          <span className="gov-step-result" title={step.result ? JSON.stringify(step.result) : undefined}>{step.result ? JSON.stringify(step.result) : '—'}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </section>
  )
}

function JobStatusControl({ job, busy, onApply }) {
  const [open, setOpen] = useState(false)
  const [status, setStatus] = useState(job.status)
  const [runSetId, setRunSetId] = useState(job.run_set_id ?? '')
  useEffect(() => { setStatus(job.status); setRunSetId(job.run_set_id ?? '') }, [job.status, job.run_set_id])
  if (!open) {
    return <button className="gov-icon-button" title="Update status / run set" onClick={() => setOpen(true)}><Pencil size={14} /></button>
  }
  const save = () => {
    const patch = {}
    if (status && status !== job.status) patch.status = status
    const trimmed = runSetId.trim()
    if (trimmed && trimmed !== (job.run_set_id ?? '')) patch.run_set_id = trimmed
    if (!Object.keys(patch).length) { setOpen(false); return }
    onApply(patch, `Job "${job.name}" updated.`)
    setOpen(false)
  }
  return (
    <span className="gov-inline-edit flex items-center gap-1.5">
      <select value={status} onChange={(event) => setStatus(event.target.value)} aria-label={`Status for ${job.name}`}>
        {JOB_STATUSES.map((value) => <option key={value} value={value}>{value}</option>)}
      </select>
      <input value={runSetId} onChange={(event) => setRunSetId(event.target.value)} placeholder="run_set_id" aria-label={`Run set id for ${job.name}`} />
      <button className="gov-button-ghost" type="button" disabled={busy != null} onClick={save}>Save</button>
      <button className="gov-icon-button" type="button" aria-label="Cancel update" onClick={() => setOpen(false)}><X size={13} /></button>
    </span>
  )
}

function JobForm({ projectId, request, templates, onDone, onError, onCancel }) {
  const [templateId, setTemplateId] = useState('')
  const [name, setName] = useState('')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [parameters, setParameters] = useState('')
  const [formError, setFormError] = useState(null)
  const [busy, setBusy] = useState(false)

  const submit = async (event) => {
    event.preventDefault()
    setFormError(null)
    if (!templateId) { setFormError('Select a rollforward template.'); return }
    if (!name.trim()) { setFormError('Job name is required.'); return }
    if (!fromDate || !toDate) { setFormError('From date and to date are required.'); return }
    const parsed = parseJsonObject(parameters, 'Parameters')
    if (parsed.error) { setFormError(parsed.error); return }
    setBusy(true)
    try {
      await request(`/v1/projects/${projectId}/rollforward-jobs`, {
        method: 'POST',
        body: JSON.stringify({
          template_id: templateId,
          name: name.trim(),
          from_date: fromDate,
          to_date: toDate,
          ...(parameters.trim() ? { parameters: parsed.value } : {}),
        }),
      })
      onDone(`Job "${name.trim()}" created as draft.`)
    } catch (error) {
      onError(error, 'Could not create the job.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="gov-form" onSubmit={submit}>
      <div className="gov-form-title">New rollforward job</div>
      {formError && <div className="gov-notice gov-notice-error" role="alert"><AlertCircle size={15} /><span>{formError}</span></div>}
      <div className="gov-form-grid">
        <label className="gov-field">Template
          <select required value={templateId} onChange={(event) => setTemplateId(event.target.value)}>
            <option value="">{templates.length ? 'Select a template' : 'No templates available — create one first'}</option>
            {templates.map((template) => <option key={template.id} value={template.id}>{template.name} · v{template.version_number} ({template.status})</option>)}
          </select>
        </label>
        <label className="gov-field">Job name<input required value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. H1 2026 rollforward" maxLength={255} /></label>
        <label className="gov-field">From date<input required type="date" value={fromDate} onChange={(event) => setFromDate(event.target.value)} /></label>
        <label className="gov-field">To date<input required type="date" value={toDate} onChange={(event) => setToDate(event.target.value)} /></label>
        <label className="gov-field gov-field-wide">Parameters (JSON, optional)<textarea rows={3} value={parameters} onChange={(event) => setParameters(event.target.value)} placeholder='{"currency": "USD"}' /></label>
      </div>
      <div className="gov-form-actions">
        <button className="gov-button-primary" type="submit" disabled={busy}>{busy ? 'Creating…' : 'Create job'}</button>
        <button className="gov-button-ghost" type="button" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  )
}

/* ------------------------------------------------------------------ C. Governance reports */

function ReportsTab({ projectId, request, canWrite, query }) {
  const { notice, setNotice, success, failure } = useGovernanceNotice()
  const [mode, setMode] = useState(null)
  const [busy, setBusy] = useState(null)
  const reports = query.data?.reports ?? []

  const runAction = async (key, fn, successText) => {
    setBusy(key)
    setNotice(null)
    try {
      await fn()
      success(successText)
      query.refetch()
    } catch (error) {
      failure(error)
    } finally {
      setBusy(null)
    }
  }

  const archive = (report) => {
    if (!window.confirm(`Archive report "${report.name}" (v${report.version_number})? This is a soft archive.`)) return
    void runAction(`archive-${report.id}`, () => request(`/v1/reports/${report.id}`, { method: 'DELETE' }), `Report "${report.name}" archived.`)
  }

  return (
    <section className="gov-panel">
      <header className="gov-panel-head flex items-center justify-between gap-3">
        <div><h2>Governance reports</h2><p>Versioned report definitions and artifact fingerprints (M5 governance — not run-result exports).</p></div>
        <div className="flex items-center gap-2">
          <button className="gov-button-ghost" onClick={query.refetch}><ChevronDown size={14} />Refresh</button>
          {canWrite && mode !== 'create' && <button className="gov-button-primary" onClick={() => { setMode('create'); setNotice(null) }}><Plus size={15} />New report</button>}
        </div>
      </header>
      <NoticeBanner notice={notice} onDismiss={() => setNotice(null)} />
      {query.error && <NoticeBanner notice={{ kind: 'error', text: `Could not load reports: ${query.error.message}` }} />}
      {mode && (
        <ReportForm
          projectId={projectId} request={request} mode={mode === 'create' ? 'create' : 'edit'} report={mode === 'create' ? null : mode.report}
          onDone={(message) => { setMode(null); success(message); query.refetch() }}
          onError={failure} onCancel={() => { setMode(null); setNotice(null) }}
        />
      )}
      <div className="gov-table gov-table-reports">
        <div className="gov-table-head gov-cols-reports"><span>Name</span><span>Type</span><span>Version</span><span>Status</span><span>Artifact fingerprint</span><span>Actions</span></div>
        {query.loading && <p className="gov-empty">Loading reports…</p>}
        {!query.loading && !reports.length && <p className="gov-empty">No governance reports exist for this project yet.</p>}
        {!query.loading && reports.map((report) => {
          const archived = report.status === 'archived'
          const draft = report.status === 'draft'
          return (
            <div className="gov-row gov-cols-reports" key={report.id}>
              <div className="gov-cell-name"><b>{report.name}</b>{report.description && <small>{report.description}</small>}</div>
              <span className="gov-step-type">{report.report_type}</span>
              <span className="gov-cell-meta">v{report.version_number}</span>
              <span><StatusPill status={report.status} /></span>
              <span className="gov-cell-mono" title={report.artifact_fingerprint ?? ''}>{report.artifact_fingerprint || '—'}</span>
              <div className="gov-actions">
                {canWrite && draft && <button className="gov-icon-button" title="Edit draft" onClick={() => { setMode({ report }); setNotice(null) }}><Pencil size={14} /></button>}
                {canWrite && !archived && <button className="gov-icon-button" disabled={busy != null} title="Create new draft version" onClick={() => void runAction(`ver-${report.id}`, () => request(`/v1/reports/${report.id}/versions`, { method: 'POST' }), `New draft version created from "${report.name}".`)}><Copy size={14} /></button>}
                {canWrite && draft && <button className="gov-icon-button" disabled={busy != null} title="Publish" onClick={() => void runAction(`pub-${report.id}`, () => request(`/v1/reports/${report.id}/publish`, { method: 'POST' }), `Report "${report.name}" v${report.version_number} published.`)}><Rocket size={14} /></button>}
                {canWrite && !archived && <button className="gov-icon-button gov-icon-danger" disabled={busy != null} title="Archive" onClick={() => archive(report)}><Archive size={14} /></button>}
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )
}

function ReportForm({ projectId, request, mode, report, onDone, onError, onCancel }) {
  const isCreate = mode === 'create'
  const [name, setName] = useState(report?.name ?? '')
  const [reportType, setReportType] = useState(report?.report_type ?? 'rollforward_summary')
  const [description, setDescription] = useState(report?.description ?? '')
  const [definition, setDefinition] = useState(report && Object.keys(report.definition ?? {}).length ? JSON.stringify(report.definition, null, 2) : '')
  const [artifactUri, setArtifactUri] = useState(report?.artifact_uri ?? '')
  const [artifactFingerprint, setArtifactFingerprint] = useState(report?.artifact_fingerprint ?? '')
  const [formError, setFormError] = useState(null)
  const [busy, setBusy] = useState(false)

  const submit = async (event) => {
    event.preventDefault()
    setFormError(null)
    if (!name.trim()) { setFormError('Report name is required.'); return }
    if (!reportType.trim()) { setFormError('Report type is required.'); return }
    const definitionResult = parseJsonObject(definition, 'Definition')
    if (definitionResult.error) { setFormError(definitionResult.error); return }
    setBusy(true)
    try {
      if (isCreate) {
        await request(`/v1/projects/${projectId}/reports`, {
          method: 'POST',
          body: JSON.stringify({
            name: name.trim(),
            report_type: reportType.trim(),
            description: description.trim() || null,
            definition: definitionResult.value,
          }),
        })
        onDone(`Report "${name.trim()}" created as draft.`)
      } else {
        const body = { name: name.trim(), report_type: reportType.trim(), description: description.trim() || null }
        if (definition.trim()) body.definition = definitionResult.value
        if (artifactUri.trim() !== (report.artifact_uri ?? '')) body.artifact_uri = artifactUri.trim() || null
        if (artifactFingerprint.trim() !== (report.artifact_fingerprint ?? '')) body.artifact_fingerprint = artifactFingerprint.trim() || null
        await request(`/v1/reports/${report.id}`, { method: 'PATCH', body: JSON.stringify(body) })
        onDone(`Draft report "${body.name}" updated.`)
      }
    } catch (error) {
      if (error?.status === 409) setFormError(IMMUTABLE_MSG)
      else onError(error)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="gov-form" onSubmit={submit}>
      <div className="gov-form-title">{isCreate ? 'New governance report' : `Edit draft — ${report?.name} v${report?.version_number}`}</div>
      {formError && <div className="gov-notice gov-notice-error" role="alert"><AlertCircle size={15} /><span>{formError}</span></div>}
      <div className="gov-form-grid">
        <label className="gov-field">Name<input required value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. Q2 cohort rollforward report" maxLength={255} /></label>
        <label className="gov-field">Report type<input required list="gov-report-types" value={reportType} onChange={(event) => setReportType(event.target.value)} /></label>
        <datalist id="gov-report-types">
          {['rollforward_summary', 'reserve_statement', 'assumption_review', 'governance_audit'].map((type) => <option key={type} value={type} />)}
        </datalist>
        <label className="gov-field">Description<input value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Optional" /></label>
        <label className="gov-field gov-field-wide">Definition (JSON)<textarea rows={3} value={definition} onChange={(event) => setDefinition(event.target.value)} placeholder='{"sections": ["cohort"]}' /></label>
        {!isCreate && (
          <>
            <label className="gov-field">Artifact URI<input value={artifactUri} onChange={(event) => setArtifactUri(event.target.value)} placeholder="s3://bucket/key or https://…" /></label>
            <label className="gov-field">Artifact fingerprint<input value={artifactFingerprint} onChange={(event) => setArtifactFingerprint(event.target.value)} placeholder="sha256…" /></label>
          </>
        )}
      </div>
      <div className="gov-form-actions">
        <button className="gov-button-primary" type="submit" disabled={busy}>{busy ? 'Saving…' : isCreate ? 'Create report' : 'Save changes'}</button>
        <button className="gov-button-ghost" type="button" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  )
}

/* ------------------------------------------------------------------ D. Derived datasets */

function DatasetsTab({ projectId, request, canWrite, query, runsQuery }) {
  const { notice, setNotice, success, failure } = useGovernanceNotice()
  const [mode, setMode] = useState(null)
  const [busy, setBusy] = useState(null)
  const datasets = query.data?.derived_datasets ?? []

  const runAction = async (key, fn, successText) => {
    setBusy(key)
    setNotice(null)
    try {
      await fn()
      success(successText)
      query.refetch()
    } catch (error) {
      failure(error)
    } finally {
      setBusy(null)
    }
  }

  const archive = (dataset) => {
    if (!window.confirm(`Archive derived dataset "${dataset.name}" (v${dataset.version_number})? This is a soft archive.`)) return
    void runAction(`archive-${dataset.id}`, () => request(`/v1/derived-datasets/${dataset.id}`, { method: 'DELETE' }), `Derived dataset "${dataset.name}" archived.`)
  }

  return (
    <section className="gov-panel">
      <header className="gov-panel-head flex items-center justify-between gap-3">
        <div><h2>Derived datasets</h2><p>Governed datasets derived from recorded runs, with schema and storage lineage.</p></div>
        <div className="flex items-center gap-2">
          <button className="gov-button-ghost" onClick={query.refetch}><ChevronDown size={14} />Refresh</button>
          {canWrite && mode !== 'create' && <button className="gov-button-primary" onClick={() => { setMode('create'); setNotice(null) }}><Plus size={15} />New dataset</button>}
        </div>
      </header>
      <NoticeBanner notice={notice} onDismiss={() => setNotice(null)} />
      {query.error && <NoticeBanner notice={{ kind: 'error', text: `Could not load derived datasets: ${query.error.message}` }} />}
      {mode && (
        <DatasetForm
          projectId={projectId} request={request} runs={runsQuery.data?.runs ?? []}
          mode={mode === 'create' ? 'create' : 'edit'} dataset={mode === 'create' ? null : mode.dataset}
          onDone={(message) => { setMode(null); success(message); query.refetch() }}
          onError={failure} onCancel={() => { setMode(null); setNotice(null) }}
        />
      )}
      <div className="gov-table gov-table-datasets">
        <div className="gov-table-head gov-cols-datasets"><span>Name</span><span>Type</span><span>Version</span><span>Status</span><span>Rows</span><span>Format</span><span>Fingerprint</span><span>Actions</span></div>
        {query.loading && <p className="gov-empty">Loading derived datasets…</p>}
        {!query.loading && !datasets.length && <p className="gov-empty">No derived datasets exist for this project yet.</p>}
        {!query.loading && datasets.map((dataset) => {
          const archived = dataset.status === 'archived'
          const draft = dataset.status === 'draft'
          return (
            <div className="gov-rowgroup" key={dataset.id}>
              <div className="gov-row gov-cols-datasets">
                <div className="gov-cell-name"><b>{dataset.name}</b><small>{dataset.description || `Sources: ${(dataset.source_run_ids ?? []).length} run(s)`}</small></div>
                <span className="gov-step-type">{dataset.dataset_type}</span>
                <span className="gov-cell-meta">v{dataset.version_number}</span>
                <span><StatusPill status={dataset.status} /></span>
                <span className="gov-cell-meta">{dataset.row_count ?? '—'}</span>
                <span className="gov-cell-meta">{dataset.file_format || '—'}</span>
                <span className="gov-cell-mono" title={dataset.fingerprint ?? ''}>{shortId(dataset.fingerprint)}</span>
                <div className="gov-actions">
                  {canWrite && draft && <button className="gov-icon-button" title="Edit draft" onClick={() => { setMode({ dataset }); setNotice(null) }}><Pencil size={14} /></button>}
                  {canWrite && !archived && <button className="gov-icon-button" disabled={busy != null} title="Create new draft version" onClick={() => void runAction(`ver-${dataset.id}`, () => request(`/v1/derived-datasets/${dataset.id}/versions`, { method: 'POST' }), `New draft version created from "${dataset.name}".`)}><Copy size={14} /></button>}
                  {canWrite && draft && <button className="gov-icon-button" disabled={busy != null} title="Publish" onClick={() => void runAction(`pub-${dataset.id}`, () => request(`/v1/derived-datasets/${dataset.id}/publish`, { method: 'POST' }), `Derived dataset "${dataset.name}" v${dataset.version_number} published.`)}><Rocket size={14} /></button>}
                  {canWrite && !archived && <button className="gov-icon-button gov-icon-danger" disabled={busy != null} title="Archive" onClick={() => archive(dataset)}><Archive size={14} /></button>}
                </div>
              </div>
              {(dataset.source_run_ids ?? []).length > 0 && (
                <div className="gov-detail gov-lineage">
                  <span className="gov-lineage-label"><GitBranch size={12} /> source runs</span>
                  {dataset.source_run_ids.map((runId) => <span className="gov-cell-mono" key={runId} title={runId}>{shortId(runId)}</span>)}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </section>
  )
}

function DatasetForm({ projectId, request, runs, mode, dataset, onDone, onError, onCancel }) {
  const isCreate = mode === 'create'
  const [name, setName] = useState(dataset?.name ?? '')
  const [datasetType, setDatasetType] = useState(dataset?.dataset_type ?? 'policy_experience')
  const [description, setDescription] = useState(dataset?.description ?? '')
  const [sourceRunIds, setSourceRunIds] = useState((dataset?.source_run_ids ?? []).join(', '))
  const [schema, setSchema] = useState(dataset && Object.keys(dataset.schema ?? {}).length ? JSON.stringify(dataset.schema, null, 2) : '')
  const [storageUri, setStorageUri] = useState(dataset?.storage_uri ?? '')
  const [storageBackend, setStorageBackend] = useState(dataset?.storage_backend ?? '')
  const [fileFormat, setFileFormat] = useState(dataset?.file_format ?? '')
  const [rowCount, setRowCount] = useState(dataset?.row_count != null ? String(dataset.row_count) : '')
  const [fingerprint, setFingerprint] = useState(dataset?.fingerprint ?? '')
  const [formError, setFormError] = useState(null)
  const [busy, setBusy] = useState(false)

  const submit = async (event) => {
    event.preventDefault()
    setFormError(null)
    if (!name.trim()) { setFormError('Dataset name is required.'); return }
    if (!datasetType.trim()) { setFormError('Dataset type is required.'); return }
    const schemaResult = parseJsonObject(schema, 'Schema')
    if (schemaResult.error) { setFormError(schemaResult.error); return }
    const runIdList = sourceRunIds.split(',').map((part) => part.trim()).filter(Boolean)
    let parsedCount = null
    if (rowCount.trim()) {
      parsedCount = Number(rowCount.trim())
      if (!Number.isInteger(parsedCount) || parsedCount < 0) { setFormError('Row count must be a non-negative integer.'); return }
    }
    setBusy(true)
    const buildBody = () => {
      const body = {
        name: name.trim(),
        dataset_type: datasetType.trim(),
        description: description.trim() || null,
        source_run_ids: runIdList,
        schema: schema.trim() ? schemaResult.value : {},
        storage_uri: storageUri.trim() || null,
        storage_backend: storageBackend.trim() || null,
        file_format: fileFormat.trim() || null,
        row_count: parsedCount,
        fingerprint: fingerprint.trim() || null,
      }
      return body
    }
    try {
      if (isCreate) {
        await request(`/v1/projects/${projectId}/derived-datasets`, { method: 'POST', body: JSON.stringify(buildBody()) })
        onDone(`Derived dataset "${name.trim()}" created as draft.`)
      } else {
        await request(`/v1/derived-datasets/${dataset.id}`, { method: 'PATCH', body: JSON.stringify(buildBody()) })
        onDone(`Draft dataset "${name.trim()}" updated.`)
      }
    } catch (error) {
      if (error?.status === 409) setFormError(IMMUTABLE_MSG)
      else onError(error)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="gov-form" onSubmit={submit}>
      <div className="gov-form-title">{isCreate ? 'New derived dataset' : `Edit draft — ${dataset?.name} v${dataset?.version_number}`}</div>
      {formError && <div className="gov-notice gov-notice-error" role="alert"><AlertCircle size={15} /><span>{formError}</span></div>}
      <div className="gov-form-grid">
        <label className="gov-field">Name<input required value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. Lapse experience extract" maxLength={255} /></label>
        <label className="gov-field">Dataset type<input required list="gov-dataset-types" value={datasetType} onChange={(event) => setDatasetType(event.target.value)} /></label>
        <datalist id="gov-dataset-types">
          {['policy_experience', 'movement_detail', 'cohort_summary', 'valuation_extract'].map((type) => <option key={type} value={type} />)}
        </datalist>
        <label className="gov-field">Description<input value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Optional" /></label>
        <label className="gov-field gov-field-wide">Source run IDs (comma-separated)
          <textarea rows={2} value={sourceRunIds} onChange={(event) => setSourceRunIds(event.target.value)} placeholder="run-id-1, run-id-2" />
          {runs.length > 0 && (
            <span className="gov-suggestions">
              <small>Recent runs:</small>
              {runs.slice(0, 6).map((run) => (
                <button type="button" key={run.id} title={`${run.name} — click to add`} onClick={() => setSourceRunIds((current) => {
                  const parts = current.split(',').map((part) => part.trim()).filter(Boolean)
                  if (parts.includes(run.id)) return current
                  return [...parts, run.id].join(', ')
                })}>{shortId(run.id)}</button>
              ))}
            </span>
          )}
        </label>
        <label className="gov-field gov-field-wide">Schema (JSON)<textarea rows={3} value={schema} onChange={(event) => setSchema(event.target.value)} placeholder='{"columns": ["policy_id", "duration"]}' /></label>
        <label className="gov-field">Storage URI<input value={storageUri} onChange={(event) => setStorageUri(event.target.value)} placeholder="s3://bucket/key" /></label>
        <label className="gov-field">Storage backend<input value={storageBackend} onChange={(event) => setStorageBackend(event.target.value)} placeholder="s3 | local | azure" /></label>
        <label className="gov-field">File format<input list="gov-file-formats" value={fileFormat} onChange={(event) => setFileFormat(event.target.value)} placeholder="parquet" /></label>
        <datalist id="gov-file-formats">{['parquet', 'csv', 'json', 'avro'].map((format) => <option key={format} value={format} />)}</datalist>
        <label className="gov-field">Row count<input type="number" min="0" step="1" value={rowCount} onChange={(event) => setRowCount(event.target.value)} placeholder="0" /></label>
        <label className="gov-field">Fingerprint<input value={fingerprint} onChange={(event) => setFingerprint(event.target.value)} placeholder="sha256…" /></label>
      </div>
      <div className="gov-form-actions">
        <button className="gov-button-primary" type="submit" disabled={busy}>{busy ? 'Saving…' : isCreate ? 'Create dataset' : 'Save changes'}</button>
        <button className="gov-button-ghost" type="button" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  )
}
