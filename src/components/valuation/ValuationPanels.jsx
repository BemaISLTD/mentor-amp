// Valuation Detail + Rollforward Attribution panels (handoff §2B / §4.2).
//
// CONV-05 rule implemented here: `stored_continuity_verified` is never trusted on
// its own. The authoritative continuity status is the independently recomputed
// verification, surfaced through the shared <ContinuityStatusBanner>; a forged or
// tampered rollforward raises a high-severity alert.
import { Check, ShieldAlert, X } from 'lucide-react'
import { useApiQuery } from '../../api/useApiQuery'
import { ContinuityStatusBanner } from '../ui/GovernanceBadges'
import './valuation-panels.css'

const amountFormat = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const integerFormat = new Intl.NumberFormat('en-US')

function formatAmount(value) {
  if (value === null || value === undefined || value === '') return '—'
  const num = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(num)) return String(value)
  return amountFormat.format(num)
}

function formatSigned(value) {
  if (value === null || value === undefined) return '—'
  const num = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(num)) return String(value)
  return `${num > 0 ? '+' : ''}${amountFormat.format(num)}`
}

function formatDateTime(value) {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString()
}

function truncateId(value, size = 14) {
  if (!value) return '—'
  const text = String(value)
  return text.length > size ? `${text.slice(0, size)}…` : text
}

function humanizeKey(key) {
  return String(key).replace(/[_-]+/g, ' ')
}

function TitleCase({ text }) {
  return <>{String(text).replace(/\b\w/g, (char) => char.toUpperCase())}</>
}

function isMetricObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value) && typeof value.value === 'number'
}

function isFilled(value) {
  if (value === null || value === undefined || value === '') return false
  if (Array.isArray(value)) return value.length > 0
  if (typeof value === 'object') return Object.keys(value).length > 0
  return true
}

// --- shared building blocks -------------------------------------------------

function PanelFrame({ title, subtitle, runId, endpoint, children }) {
  return (
    <section className="vp-panel">
      <header className="vp-head">
        <div>
          <h3 className="vp-title">{title}</h3>
          <p className="vp-sub">{subtitle}</p>
        </div>
        {runId && <code className="vp-endpoint" title={`GET ${endpoint}`}>GET {endpoint}</code>}
      </header>
      {children}
    </section>
  )
}

function PanelState({ children, role = 'status', tone = 'muted' }) {
  return <p className={`vp-state vp-state-${tone}`} role={role}>{children}</p>
}

function MetricCard({ label, metric }) {
  const nested = isMetricObject(metric)
  const value = nested ? metric.value : metric
  const text = typeof value === 'number' ? formatAmount(value) : String(value ?? '—')
  return (
    <div className="vp-metric">
      <span className="vp-metric-label">{(nested && metric.label) || humanizeKey(label)}</span>
      <strong className="vp-metric-value">{text}{nested && metric.unit ? <small> {metric.unit}</small> : null}</strong>
      {nested && metric.as_of ? <small className="vp-metric-note">as of {metric.as_of}</small> : null}
      {nested && metric.metric ? <small className="vp-metric-note">{metric.metric}</small> : null}
    </div>
  )
}

function ValueNode({ value, depth = 0 }) {
  if (!isFilled(value)) return <span className="vp-null">—</span>
  if (typeof value === 'number') {
    return <span className="vp-num">{Number.isInteger(value) ? integerFormat.format(value) : formatAmount(value)}</span>
  }
  if (typeof value === 'boolean') return <span className="vp-bool">{value ? 'true' : 'false'}</span>
  if (typeof value === 'string') {
    return /^[a-f0-9]{24,}$/i.test(value)
      ? <code className="vp-hash" title={value}>{truncateId(value, 18)}</code>
      : <span className="vp-text">{value}</span>
  }
  if (Array.isArray(value)) {
    return (
      <div className="vp-list">
        {value.map((entry, index) => (
          isMetricObject(entry)
            ? <span className="vp-list-item" key={`${index}-${entry.label ?? ''}`}><b>{entry.label ? humanizeKey(entry.label) : `#${index + 1}`}</b> {formatAmount(entry.value)}{entry.unit ? ` ${entry.unit}` : ''}</span>
            : <span className="vp-list-item" key={index}><b>{`#${index + 1}`}</b> <ValueNode value={entry} depth={depth + 1} /></span>
        ))}
      </div>
    )
  }
  if (typeof value === 'object') return <KeyValueGrid entries={Object.entries(value)} depth={depth + 1} />
  return <span className="vp-text">{String(value)}</span>
}

function KeyValueGrid({ entries, depth = 0 }) {
  if (!entries.length) return <PanelState>No entries were recorded.</PanelState>
  return (
    <dl className={depth > 0 ? 'vp-kv vp-kv-nested' : 'vp-kv'}>
      {entries.map(([key, value]) => (
        <div className="vp-kv-row" key={key}>
          <dt><TitleCase text={humanizeKey(key)} /></dt>
          <dd><ValueNode value={value} depth={depth} /></dd>
        </div>
      ))}
    </dl>
  )
}

// --- Valuation Detail -------------------------------------------------------

/**
 * GET /v1/runs/{run_id}/valuation-detail (handoff §2B).
 * Two shapes: a subordinate valuation record when
 * `is_valuation_run && has_valuation_detail`, otherwise the graceful projection
 * fallback carrying `notice`, `headline` and `totals`.
 */
export function ValuationDetailPanel({ runId }) {
  const endpoint = runId ? `/v1/runs/${encodeURIComponent(runId)}/valuation-detail` : null
  const { data, error, loading } = useApiQuery(endpoint, 0)
  const isValuation = Boolean(data) && data.is_valuation_run === true && data.has_valuation_detail === true

  return (
    <PanelFrame
      endpoint={endpoint ?? '/v1/runs/{run_id}/valuation-detail'}
      runId={runId}
      subtitle="Subordinate valuation records for the selected run, with the projection fallback from §2B."
      title="Valuation detail"
    >
      {!runId && <PanelState>Select a run to load its valuation detail.</PanelState>}
      {runId && loading && !data && <PanelState>Loading valuation detail…</PanelState>}
      {runId && error && <PanelState role="alert" tone="error">Could not load valuation detail: {error.message}</PanelState>}
      {data && (
        <>
          <div className="vp-meta">
            <span><b>Status</b>{data.status || '—'}</span>
            <span><b>Execution type</b>{isValuation ? 'Valuation run' : 'Projection run'}</span>
            <span><b>Valuation date</b>{data.valuation_date || '—'}</span>
            <span><b>Project</b><code title={data.project_id || ''}>{truncateId(data.project_id, 12)}</code></span>
          </div>
          {isValuation ? (
            <>
              <div className="vp-grid">
                <div className="vp-field"><b>Methodology</b><span>{data.methodology || 'Not recorded'}</span></div>
                <div className="vp-field"><b>Basis</b><span>{data.basis || 'Not recorded'}</span></div>
                <div className="vp-field"><b>Created</b><span>{formatDateTime(data.created_at)}</span></div>
                <div className="vp-field"><b>Completed</b><span>{formatDateTime(data.completed_at)}</span></div>
                <div className="vp-field vp-field-wide">
                  <b>Discount curve fingerprint</b>
                  <span>
                    {data.discount_curve_fingerprint
                      ? <code className="vp-hash vp-hash-wide" title={data.discount_curve_fingerprint}>{truncateId(data.discount_curve_fingerprint, 40)}</code>
                      : 'Not recorded'}
                  </span>
                </div>
              </div>
              <div className="vp-block">
                <h4>Configuration</h4>
                {isFilled(data.configuration)
                  ? <KeyValueGrid entries={Object.entries(data.configuration)} />
                  : <PanelState>No configuration recorded on the valuation detail.</PanelState>}
              </div>
              <div className="vp-block">
                <h4>Summary results</h4>
                {isFilled(data.summary_results)
                  ? <KeyValueGrid entries={Object.entries(data.summary_results)} />
                  : <PanelState>No summary results recorded on the valuation detail.</PanelState>}
              </div>
            </>
          ) : (
            <>
              {data.notice && <PanelState tone="notice">{data.notice}</PanelState>}
              {isFilled(data.headline) && (
                <div className="vp-block">
                  <h4>Headline</h4>
                  <div className="vp-metrics">
                    {isMetricObject(data.headline)
                      ? <MetricCard label="headline" metric={data.headline} />
                      : Object.entries(data.headline).map(([key, value]) => <MetricCard key={key} label={key} metric={value} />)}
                  </div>
                </div>
              )}
              {isFilled(data.totals) && (
                <div className="vp-block">
                  <h4>Totals</h4>
                  <div className="vp-metrics">
                    {Object.entries(data.totals).map(([key, value]) => <MetricCard key={key} label={key} metric={value} />)}
                  </div>
                </div>
              )}
              {(isFilled(data.methodology) || isFilled(data.basis) || isFilled(data.configuration) || isFilled(data.summary_results)) && (
                <div className="vp-block">
                  <h4>Additional detail</h4>
                  <KeyValueGrid entries={Object.entries({
                    methodology: data.methodology,
                    basis: data.basis,
                    configuration: data.configuration,
                    summary_results: data.summary_results,
                  }).filter(([, value]) => isFilled(value))} />
                </div>
              )}
            </>
          )}
        </>
      )}
    </PanelFrame>
  )
}

// --- Rollforward Attribution (CONV-05) --------------------------------------

function FlagCell({ ok, label, unknown }) {
  if (unknown) return <span className="vp-flag vp-flag-unknown" title="No continuity flag reported by the backend">— {label}</span>
  return (
    <span className={ok ? 'vp-flag vp-flag-ok' : 'vp-flag vp-flag-bad'} title={ok ? 'Independently recomputed arithmetic is continuous' : 'Independent recomputation disagrees with the stored figures'}>
      {ok ? <Check size={12} /> : <X size={12} />} {label}
    </span>
  )
}

/**
 * GET /v1/runs/{run_id}/rollforward (handoff §2B / §4.2).
 * CONV-05 UI rule: `stored_continuity_verified` is never shown as the status on
 * its own. <ContinuityStatusBanner> renders `recomputed_continuity_verified` as
 * authoritative and raises the alert when the stored flag diverges; a forged
 * record adds an explicit high-severity banner.
 */
export function RollforwardPanel({ runId }) {
  const endpoint = runId ? `/v1/runs/${encodeURIComponent(runId)}/rollforward` : null
  const { data, error, loading } = useApiQuery(endpoint, 0)

  const cohortEntries = data ? Object.entries(data.cohort_evaluations ?? {}) : []
  const items = data?.items ?? []
  const itemsCount = data?.count ?? items.length
  const tolerance = data?.tolerance ?? 0
  const maxDifference = data?.max_continuity_difference ?? 0
  const hasVerdict = Boolean(data) && (
    data.recomputed_continuity_verified !== null
    || data.stored_continuity_verified !== null
    || items.length > 0
    || cohortEntries.length > 0
  )
  const cohortTampered = cohortEntries.some(([, cohort]) => cohort?.is_tampered === true)

  // Attribution schedule: group by cohort, then order by component_order.
  const groups = new Map()
  for (const item of items) {
    const key = item.cohort_id ?? '—'
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(item)
  }
  for (const list of groups.values()) {
    list.sort((a, b) => ((a.component_order ?? 0) - (b.component_order ?? 0))
      || String(a.component_name ?? '').localeCompare(String(b.component_name ?? '')))
  }

  return (
    <PanelFrame
      endpoint={endpoint ?? '/v1/runs/{run_id}/rollforward'}
      runId={runId}
      subtitle="Attribution schedule with independently recomputed arithmetic continuity (CONV-05)."
      title="Rollforward attribution"
    >
      {!runId && <PanelState>Select a run to load its rollforward attribution schedule.</PanelState>}
      {runId && loading && !data && <PanelState>Loading rollforward attribution…</PanelState>}
      {runId && error && <PanelState role="alert" tone="error">Could not load rollforward data: {error.message}</PanelState>}
      {data && (
        <>
          {data.is_tampered_or_forged && (
            <div className="vp-forged" role="alert">
              <ShieldAlert size={18} />
              <span>
                <b>CONV-05 — rollforward flagged as tampered or forged.</b>{' '}
                The stored continuity record does not survive independent arithmetic verification
                {cohortTampered ? ' and at least one cohort is flagged as tampered' : ''}. Treat this rollforward
                as unverified and escalate to model governance.
              </span>
            </div>
          )}
          {hasVerdict ? (
            <ContinuityStatusBanner
              maxDifference={maxDifference}
              recomputed={data.recomputed_continuity_verified ?? null}
              stored={data.stored_continuity_verified ?? null}
              tolerance={tolerance}
            />
          ) : (
            <PanelState tone="notice">No continuity verification is possible: the backend returned neither a stored nor a recomputed continuity flag for this run.</PanelState>
          )}

          <div className="vp-strip">
            <span><b>{integerFormat.format(cohortEntries.length)}</b>cohorts evaluated</span>
            <span><b>{integerFormat.format(itemsCount)}</b>attribution items</span>
            <span><b>{formatAmount(tolerance)}</b>tolerance</span>
            <span><b>{formatAmount(maxDifference)}</b>max difference</span>
          </div>

          <div className="vp-block">
            <h4>Cohort continuity evaluation</h4>
            <p className="vp-hint">Recomputed arithmetic (<code>opening + Σ movements</code> against the actual closing balance) is authoritative. The stored flag is displayed only to expose divergence.</p>
            {cohortEntries.length ? (
              <div className="vp-table-wrap">
                <table className="vp-table">
                  <thead>
                    <tr>
                      <th>Cohort</th>
                      <th className="vp-num-cell">Opening balance</th>
                      <th className="vp-num-cell">Σ movements</th>
                      <th className="vp-num-cell">Expected closing</th>
                      <th className="vp-num-cell">Actual closing</th>
                      <th className="vp-num-cell">Arithmetic difference</th>
                      <th>Recomputed</th>
                      <th>Stored flag</th>
                    </tr>
                  </thead>
                  <tbody>
                    {cohortEntries.map(([key, cohort]) => {
                      const tampered = cohort?.is_tampered === true
                      const verified = cohort?.recomputed_continuity_verified
                      const stored = cohort?.stored_continuity_flag
                      const overTolerance = Math.abs(cohort?.arithmetic_difference ?? 0) > (cohort?.tolerance ?? tolerance)
                      return (
                        <tr className={tampered ? 'vp-row-tampered' : undefined} key={key}>
                          <td>
                            <span className="vp-cohort" title={cohort?.cohort_id ?? key}>{cohort?.cohort_id ?? key}</span>
                            {tampered && <span className="vp-tag-tampered"><ShieldAlert size={11} />Tampered</span>}
                          </td>
                          <td className="vp-num-cell">{formatAmount(cohort?.opening_balance)}</td>
                          <td className="vp-num-cell">{formatSigned(cohort?.sum_movements)}</td>
                          <td className="vp-num-cell">{formatAmount(cohort?.expected_closing_balance)}</td>
                          <td className="vp-num-cell">{formatAmount(cohort?.actual_closing_balance)}</td>
                          <td className={`vp-num-cell ${overTolerance ? 'vp-diff-bad' : 'vp-diff-ok'}`}>{formatAmount(cohort?.arithmetic_difference)}</td>
                          <td><FlagCell label={verified === false ? 'Failed' : 'Verified'} ok={verified === true} unknown={verified === null || verified === undefined} /></td>
                          <td>
                            {stored === null || stored === undefined
                              ? <span className="vp-null">—</span>
                              : <span className={stored ? 'vp-stored' : 'vp-stored vp-stored-false'}>{stored ? 'true' : 'false'}</span>}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <PanelState tone="notice">No cohort evaluations were recorded for this run.</PanelState>
            )}
          </div>

          <div className="vp-block">
            <h4>Attribution schedule</h4>
            <p className="vp-hint">Grouped by cohort and ordered by <code>component_order</code>. Movement rows report a signed <code>movement_amount</code>; balance rows report opening and closing.</p>
            {items.length ? (
              [...groups.entries()].map(([cohortKey, list]) => {
                const cohort = (data.cohort_evaluations ?? {})[cohortKey]
                const tampered = cohort?.is_tampered === true
                return (
                  <div className="vp-group" key={cohortKey}>
                    <div className="vp-group-head">
                      <span className="vp-cohort" title={cohort?.cohort_id ?? cohortKey}>{cohort?.cohort_id ?? cohortKey}</span>
                      <small>{list.length} components</small>
                      {tampered && <span className="vp-tag-tampered"><ShieldAlert size={11} />Tampered</span>}
                    </div>
                    <div className="vp-table-wrap">
                      <table className="vp-table">
                        <thead>
                          <tr>
                            <th className="vp-order">#</th>
                            <th>Component</th>
                            <th>Type</th>
                            <th className="vp-num-cell">Opening</th>
                            <th className="vp-num-cell">Movement</th>
                            <th className="vp-num-cell">Closing</th>
                            <th>Currency</th>
                            <th>Trace ID</th>
                          </tr>
                        </thead>
                        <tbody>
                          {list.map((item, index) => {
                            const movement = Number(item.movement_amount)
                            const movementClass = !Number.isFinite(movement) || movement === 0
                              ? 'vp-movement-zero'
                              : movement > 0 ? 'vp-movement-up' : 'vp-movement-down'
                            return (
                              <tr className={tampered ? 'vp-row-tampered' : undefined} key={item.id ?? `${cohortKey}-${item.component_order}-${index}`}>
                                <td className="vp-order">{item.component_order ?? '—'}</td>
                                <td><span title={`${item.methodology ?? 'no methodology'} · ${item.basis ?? 'no basis'}`}>{item.component_name || '—'}</span></td>
                                <td>{item.is_movement ? <span className="vp-tag vp-tag-move">Movement</span> : <span className="vp-tag vp-tag-balance">Balance</span>}</td>
                                <td className="vp-num-cell">{item.is_movement ? '—' : formatAmount(item.opening_balance)}</td>
                                <td className={`vp-num-cell ${item.is_movement ? movementClass : ''}`}>{item.is_movement ? formatSigned(item.movement_amount) : '—'}</td>
                                <td className="vp-num-cell">{item.is_movement ? '—' : formatAmount(item.closing_balance)}</td>
                                <td>{item.currency || '—'}</td>
                                <td>{item.trace_identifier
                                  ? <code className="vp-hash" title={item.trace_identifier}>{truncateId(item.trace_identifier, 12)}</code>
                                  : <span className="vp-null">—</span>}</td>
                              </tr>
                            )
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )
              })
            ) : (
              <PanelState tone="notice">This run recorded no rollforward attribution items, so no cohort-level movement schedule is available.</PanelState>
            )}
          </div>
        </>
      )}
    </PanelFrame>
  )
}
