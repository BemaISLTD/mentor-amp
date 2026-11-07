export type ApiErrorEnvelope = {
  error?: {
    code?: string
    message?: string
    details?: unknown
  }
  code?: string
  detail?: string | {
    code?: string
    message?: string
    details?: unknown
  }
  message?: string
}

export type ApiPermission =
  | 'projects:read'
  | 'projects:write'
  | 'registries:read'
  | 'registries:write'
  | 'imports:read'
  | 'imports:write'
  | 'imports:approve'
  | 'models:approve'
  | 'runs:read'
  | 'runs:execute'

export type ApiRole = 'admin' | 'actuary' | 'model_developer' | 'reviewer' | 'read_only'

export type ApiUser = {
  id: string
  email: string
  full_name: string
  roles: string[]
  is_active?: boolean
  created_at?: string
}

export type ApiProject = {
  id: string
  name: string
  description: string | null
  created_at: string
  updated_at: string
}

export type ProjectListResponse = {
  projects: ApiProject[]
  total: number
}

export type DashboardNamedCount = { name: string; count: number }
export type DashboardNamedValue = { name: string; value: number }
export type DashboardCurrencyValue = DashboardNamedValue & { currency: string }

export type DashboardStatsResponse = {
  project_id: string
  product_count: number
  active_product_count: number
  products_by_type?: DashboardNamedCount[]
  products_by_status?: DashboardNamedCount[]
  asset_as_of_date?: string | null
  assets_by_class?: DashboardCurrencyValue[]
  product_mix?: DashboardNamedValue[]
  currency_totals?: DashboardNamedValue[]
  run_count: number
  runs_by_status?: DashboardNamedCount[]
  recent_runs?: { id: string; status: string; created_at: string; completed_at: string | null }[]
  inforce_file_count: number
  policy_record_count: number
}

export type ApiAuditLogEntry = {
  id: number
  actor_user_id: string | null
  action: string
  entity_type: string
  entity_id: string
  before_state: Record<string, unknown> | null
  after_state: Record<string, unknown> | null
  context: Record<string, unknown> | null
  created_at: string
}

export type AuditLogListResponse = {
  entries: ApiAuditLogEntry[]
  total: number
  limit: number
  offset: number
}

export type ApiProductCode = 'SPIA' | 'MYGA' | 'FIA' | 'RILA'

export type ModelLifecycleStatus =
  | 'draft'
  | 'validated'
  | 'needs_review'
  | 'approved'
  | 'rejected'
  | 'published'
  | 'superseded'
  | 'archived'

export type ModelVersionSummary = {
  id: string
  version_label: string
  status: ModelLifecycleStatus | string
  is_current?: boolean
  created_by?: string | null
  created_at?: string
  approved_by?: string | null
  approved_at?: string | null
  published_at?: string | null
}

export type ApiModelSummary = {
  id: string
  name: string
  product_code: ApiProductCode | string
  status: ModelLifecycleStatus | string
  current_version?: ModelVersionSummary | null
  owner?: { id?: string; full_name?: string; is_current_user?: boolean } | null
  run_count?: number
  updated_at?: string
}

export type ModelListResponse = {
  models: ApiModelSummary[]
  total?: number
  counts?: { all: number; owned: number; shared: number }
  products?: { code: string; name?: string }[]
}

export type PublishedOutputAggregation = 'sum' | 'end_of_period'

export type ApiPublishedOutput = {
  variable_name: string
  display_name: string
  unit: string
  dimension: string
  aggregation: PublishedOutputAggregation | string
  description?: string | null
}

export type PublishedOutputsResponse = {
  outputs: ApiPublishedOutput[]
}

export type ImportCategory = 'liability_inforce' | 'assumption_table' | 'factor_table' | 'scenario'
export type DatasetKind = 'inforce' | 'assumption' | 'factor' | 'scenario'
export type DatasetLifecycleStatus = 'draft' | 'validated' | 'needs_review' | 'approved' | 'rejected' | 'superseded'

export type ImportSessionCreateRequest = {
  project_id: string
  category: ImportCategory
  name: string
  version_label?: string | null
  replaces_dataset_id?: string | null
  options?: Record<string, unknown>
}

export type ApiImportSession = {
  id: string
  project_id: string
  category: ImportCategory
  name: string
  version_label?: string | null
  options?: Record<string, unknown>
  status?: string
  file_name?: string
  original_filename?: string | null
  dataset_id?: string | null
  dataset_kind?: DatasetKind | null
  datasets?: { id: string; kind: DatasetKind }[]
  dataset_ids?: string[]
  mapping_fields?: { source_column: string; target_field: string }[]
  mapping_profile_id?: string | null
  validation_run_id?: string | null
  created_at?: string
  updated_at?: string
  record_count?: number
  error_count?: number
  warning_count?: number
}

export type ApiDataset = {
  id: string
  kind: DatasetKind
  status: DatasetLifecycleStatus | string
  name: string
  version_label?: string | null
  version_number?: number
  committed_by?: string | null
  approved_by?: string | null
  rejected_by?: string | null
  review_reason?: string | null
  row_count?: number
  committed_at?: string | null
}

export type ApiMappingField = {
  source_column: string
  target_field: string
}

export type ApiMappingProfile = {
  id: string
  name: string
  category: ImportCategory
  fields: ApiMappingField[]
}

export type ImportMappingRequest = {
  profile_id?: string
  fields?: { source_column: string; target_field: string; transform?: string | null }[]
}

export type MappingProfileCreateRequest = {
  project_id: string
  category: ImportCategory
  name: string
  fields: ApiMappingField[]
}

export type ImportValidationResponse = {
  id: string
  status: 'passed' | 'invalid' | string
  error_count: number
  warning_count: number
  accepted_count: number
  rejected_count: number
}

export type DatasetReviewRequest = { reason: string }

export type ImportSessionActionResponse = ApiImportSession & {
  dataset?: ApiDataset
  dataset_id?: string
  dataset_ids?: string[]
}

export type ProjectInput = {
  id: string
  name: string
  category: ImportCategory
  status: DatasetLifecycleStatus | string
  record_count?: number
  row_count?: number
}

export type ProjectInputsResponse = {
  inputs: ProjectInput[]
  total: number
  summary?: Record<string, number>
  categories?: { category: string; count: number }[]
}

export type ProjectInputMapping = {
  source_field: string
  target_variable: string
  transformation?: string | null
  status: string
  inforce_file_id?: string | null
}

export type ProjectInputMappingsResponse = {
  mappings: ProjectInputMapping[]
  total: number
}

export type ApiProduct = {
  id: string
  project_id: string
  code: string
  name: string
  description?: string | null
  product_type: string
  status: string
  configuration: Record<string, unknown>
  created_at: string
  updated_at: string
}

export type ProductMappingCreateRequest = {
  source_system: string
  source_product_code: string
  effective_from: string
  effective_to?: string | null
  mapping_data?: Record<string, unknown>
}

export type ApiProductMapping = ProductMappingCreateRequest & {
  id: string
  product_id: string
  created_at?: string
}

export type ProductListResponse = {
  products: ApiProduct[]
  total: number
  limit: number
  offset: number
}

export type ApiScenario = {
  id: string
  name: string
  status?: string
  overrides?: { target_variable: string; operation: 'set' | 'add' | 'multiply'; value: number; start_step?: number; end_step?: number }[]
  path_id?: number
}

export type ApiScenarioSet = {
  id: string
  name: string
  scenarios: ApiScenario[]
}

export type ScenarioSetListResponse = {
  scenario_sets: ApiScenarioSet[]
  total?: number
}

export type ApiProjectionSet = {
  id: string
  project_id?: string
  name: string
  status: string
  model_version_id?: string
  inforce_file_ids?: string[]
  assumption_table_ids?: string[]
  factor_table_ids?: string[]
  scenarios?: ApiScenario[]
  valuation_date?: string
  horizon_months?: number
  time_step?: 'monthly' | string
  output_variables?: string[]
  validation?: { checks?: { code: string; status: string; message?: string }[] }
}

export type ProjectionSetListResponse = {
  projection_sets: ApiProjectionSet[]
  total?: number
}

export type RunSetSubmissionRequest = {
  project_id: string
  projection_set_ids: string[]
  scenario_ids?: string[]
  name?: string | null
  notes?: string | null
}

export type RunPreflightCheck = {
  code: string
  label: string
  status: 'pass' | 'fail' | 'warning' | 'deferred' | string
  message: string
}

export type RunPreflightResponse = {
  ok: boolean
  checks: RunPreflightCheck[]
  planned_runs: {
    projection_set_id: string
    scenario_id: string
    name: string
    ok: boolean
    problems: string[]
  }[]
  problems: string[]
}

export type RunSetSubmissionResponse = {
  run_set: {
    id: string
    name: string
    status: RunLifecycleStatus | string
    run_count: number
    submitted_at: string
  }
  runs: ApiRun[]
}

export type RunAttempt = {
  id: string
  run_id: string
  attempt_number: number
  status: RunLifecycleStatus | string
  started_at?: string | null
  completed_at?: string | null
  error_code?: string | null
  error_message?: string | null
}

export type RunPackageResponse = {
  run_id: string
  package_id?: string
  fingerprint?: string
  package?: Record<string, unknown>
  [key: string]: unknown
}

export type RunManifestResponse = {
  run_id?: string
  manifest?: Record<string, unknown>
  fingerprint?: string
  [key: string]: unknown
}

export type RunLifecycleStatus =
  | 'pending'
  | 'queued'
  | 'validating'
  | 'running'
  | 'aggregating'
  | 'success'
  | 'partial_success'
  | 'failed'
  | 'cancelled'

export type RunStep = {
  id: string
  sequence: number
  name: string
  status: RunLifecycleStatus | string
  progress_done?: number | null
  progress_total?: number | null
  started_at?: string | null
  completed_at?: string | null
  error_code?: string | null
  error_message?: string | null
  metrics?: Record<string, unknown> | null
}

export type RunStepsResponse = {
  steps: RunStep[]
}

export type ApiRun = {
  id: string
  name?: string
  project_id?: string
  run_set_id?: string | null
  status: RunLifecycleStatus | string
  projection_set_id?: string
  projection_set_name?: string
  scenario_id?: string
  scenario_name?: string
  created_at?: string
  started_at?: string | null
  completed_at?: string | null
  illustrative?: boolean
  run_package_fingerprint?: string | null
  final_manifest_fingerprint?: string | null
  progress?: {
    done?: number
    total?: number
    percent?: number
    unit?: string
    eta_seconds?: number
  }
  can_cancel?: boolean
  can_retry?: boolean
  retried_from_run_id?: string | null
  results_available?: boolean
}

export type RunSummaryResponse = {
  run_id: string
  status: RunLifecycleStatus | string
  complete: boolean
  results_available?: boolean
  illustrative?: boolean
  policy_count?: number
  failed_policy_count?: number
  period_count?: number
  output_variable_count?: number
  output_row_count?: number
  error_count?: number
  warning_count?: number
  headline?: { label?: string; value?: number | null; unit?: string | null }
  totals?: Record<string, number | null>
  trace?: { captured?: boolean; mode?: string | null; captured_policy_count?: number; policy_ids?: string[] }
}

export type ApiRunSet = {
  id: string
  project_id?: string
  name: string
  notes?: string | null
  submitted_at: string
  status: RunLifecycleStatus | string
  projection_sets?: (string | { id: string })[]
  scenario_ids?: string[]
  runs?: ApiRun[]
  run_count?: number
  report_count?: number
  runs_by_status?: Record<string, number>
}

export type RunSetListResponse = {
  run_sets: ApiRunSet[]
  stats?: {
    run_set_count: number
    active_run_count: number
    needs_recovery_run_count: number
  }
}

export type RunSetDetailResponse = ApiRunSet

export type RunEvent = {
  id: number
  timestamp?: string
  created_at?: string
  level?: 'info' | 'warning' | 'error' | string
  step?: string
  type?: string
  message?: string
}

export type RunEventsResponse = {
  events: RunEvent[]
}

export type ApiTraceNode = {
  variable: string
  display_name?: string
  kind?: string
  month?: number
  period_end_date?: string | null
  value?: number | string | null
  unit?: string | null
  formula?: {
    id?: string | null
    name?: string | null
    function_ref?: string | null
    expression_text?: string | null
    version?: string | null
    content_fingerprint?: string | null
    illustrative?: boolean
  } | null
  source?: Record<string, unknown> | null
  scenario_override?: Record<string, unknown> | null
  was_defaulted?: boolean
  children?: ApiTraceNode[]
  truncated?: boolean
}

export type ApiTraceResponse = {
  run_id: string
  attempt_number?: number
  complete?: boolean
  run_package_fingerprint?: string
  policy_id: string
  scenario?: { id: string; name: string } | null
  month: number
  period_end_date?: string | null
  illustrative?: boolean
  root: ApiTraceNode
}

export type TracePoliciesResponse = {
  run_id: string
  mode: string
  policy_ids: string[]
  months: number
  complete: boolean
}

export type TraceDependentsResponse = {
  variable: string
  month: number
  dependents: { variable: string; kind: string; month: number; value: number | string | null; formula_id?: string | null }[]
}

export type ReconciliationStatus = 'PASS' | 'FAIL' | 'NOT_VERIFIABLE'
export type ReconciliationDisposition = 'approved' | 'approved_with_exception' | 'exception_noted' | 'rejected'

export type ReconcileRequest = {
  expected_result_set_id: string
  policy_id?: string | null
  level?: 'policy_month' | 'aggregate_year' | 'both'
  abs_tol?: number
  rel_tol?: number
  variables?: string[]
}

export type ReconciliationDispositionRequest = {
  disposition_status: ReconciliationDisposition
  disposition_notes?: string | null
}

export type ExpectedResultSet = {
  id: string
  project_id: string
  name: string
  product_code: string
  version_label: string
  timing_convention?: string | null
  granularity: 'policy_month' | 'aggregate_year'
  row_count: number
  columns_detected: string[]
  fingerprint: string
  status: string
  created_by?: string | null
  approved_by?: string | null
  approved_at?: string | null
  superseded_by_id?: string | null
  created_at: string
  scenario_id?: string | null
  rows?: Record<string, unknown>[]
}

export type ReconciliationFailure = {
  level: string
  policy_id?: string | null
  projection_month?: number | null
  scenario_id?: string | null
  variable: string
  actual?: number | null
  expected?: number | null
  abs_diff?: number | null
  rel_diff?: number | null
  abs_tol?: number | null
  rel_tol?: number | null
}

export type SourceVerification = {
  status: ReconciliationStatus | string
  passed?: boolean
  not_verifiable?: boolean
  inforce_source_matched?: boolean | null
  inforce_rows_checked?: number | null
  opening_balances_matched?: boolean | null
  source_policy_count?: number
  actual_policy_count?: number
  opening_account_value?: {
    available?: boolean
    policies_checked?: number
    max_abs_diff?: number
    passed?: boolean
    source_fields?: string[]
  }
  detail?: string | null
}

export type ReconciliationReport = {
  id: string
  project_id: string
  run_id: string
  expected_result_set_id: string
  status: ReconciliationStatus
  level: 'policy_month' | 'aggregate_year' | 'both' | string
  failures: ReconciliationFailure[]
  disposition_status: string
  disposition_notes?: string | null
  disposition_by?: string | null
  disposition_at?: string | null
  disposition_history: {
    timestamp?: string
    at?: string
    user?: string
    actor?: string
    by?: string
    action?: string
    from_status?: string
    to_status?: string
    disposition_status?: string
    notes?: string | null
  }[]
  variables_requested: string[]
  expected_result_fingerprint?: string | null
  expected_result_version?: string | null
  timing_convention_snapshot?: string | null
  granularity_snapshot?: string | null
  abs_tol: number
  rel_tol: number
  summary: {
    status?: string
    cells_checked?: number
    total_cells_checked?: number
    cells_failed?: number
    max_abs_diff?: number
    max_rel_diff?: number
    by_level?: Record<string, { cells_checked?: number; cells_failed?: number }>
    by_variable?: Record<string, { cells_checked?: number; cells_passed?: number; cells_failed?: number; max_abs_diff?: number; max_rel_diff?: number }>
    per_level_summary?: Record<string, { cells_checked?: number; cells_passed?: number; cells_failed?: number }>
    per_variable_summary?: Record<string, { cells_checked?: number; cells_passed?: number; cells_failed?: number; max_abs_diff?: number; max_rel_diff?: number }>
    source_to_output_check?: SourceVerification
    total_failures_count?: number
    failures_truncated?: boolean
  }
  calculated_at?: string
  created_at?: string
}

export type ApiResultRow = {
  policy_id: string
  scenario_id?: string | null
  month: number
  projection_year?: number | null
  period_end_date?: string | null
  variable: string
  value: number | null
  unit?: string | null
  segment_id?: string | null
  strategy_type?: string | null
  index_code?: string | null
}

export type RunResultsResponse = {
  run_id: string
  attempt_number?: number
  rows: ApiResultRow[]
  total: number
  limit: number
  offset: number
  complete: boolean
  illustrative?: boolean
}

export type RunSetStatusResponse = {
  id: string
  status: RunLifecycleStatus | string
  runs?: {
    id: string
    status: RunLifecycleStatus | string
  }[]
}
