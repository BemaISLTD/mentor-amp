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

// =============================================================================
// Central Assumption & Factor Table Engine (handoff §2A / §3)
// =============================================================================

export type TableDimension = {
  name: string
  dimension_type: 'NUMERIC' | 'CATEGORICAL' | string
  values: (number | string)[]
  count: number
  min: number | string | null
  max: number | string | null
}

export type AssumptionClassification =
  | 'SYNTHETIC_NON_PRODUCTION'
  | 'GOVERNED_PRODUCTION'
  | 'DRAFT'

export type AssumptionTableSummary = {
  table_id: string
  version_label: string
  status: string
  fixture_registration_status: string
  source_reference: string
  effective_date: string
  created_by: string
  approved_by: string | null
  approved_at: string | null
  fingerprint_sha256: string
  interpolation: string
  boundary_policy: string
  dimensions: TableDimension[]
  shape: number[]
  total_cells: number
  is_synthetic: boolean
  is_production_approved: boolean
  production_catalog_eligible: boolean
  production_governed_authorized: boolean
  classification: AssumptionClassification | string
  approval_authority: string | null
  governance_notice: string
  scope: string
  project_id: string | null
}

export type AssumptionTablesResponse = { tables: AssumptionTableSummary[] }

export type AssumptionTableDetail = AssumptionTableSummary & {
  sample_preview: { coordinates: Record<string, number | string>; value: number }[]
}

export type ProjectAssumptionTablesResponse = {
  project_id: string
  scope: 'project'
  project_tables: AssumptionTableSummary[]
  global_reference_tables: AssumptionTableSummary[]
  notice: string
}

export type TableLookupRequest = {
  coordinates: Record<string, number | string>
  interpolation?: 'STEP_FLOOR' | 'STEP_NEAREST' | 'LINEAR' | 'BILINEAR' | 'MULTILINEAR'
  boundary_policy?: 'FAIL_CLOSED' | 'CLAMP_TO_BOUNDS' | 'EXTRAPOLATE_FLAT'
}

export type TableLookupResponse = {
  table_id: string
  coordinates: Record<string, number | string>
  value: number
  interpolation_used: string
  boundary_policy_used: string
  fingerprint_verified: boolean
  is_synthetic: boolean
  classification: string
}

export type MortalityTablesResponse = { mortality_tables: AssumptionTableSummary[] }

export type MortalityProjectionRequest = {
  table_id: string
  attained_age: number
  sex: string
  base_year: number
  projection_year: number
  improvement_table_id?: string | null
  base_qx?: number | null
  mode?: 'FIXED_ATTAINED_AGE' | 'GENERATIONAL'
  terminal_age?: number | null
}

export type MortalityProjectionResponse = {
  base_qx: number
  projected_qx: number
  attained_age: number
  sex: string
  base_year: number
  projection_year: number
  mode: string
  method: 'MP_MATRIX' | 'SCALE_G2' | 'UNADJUSTED_BASE' | string
  terminal_age: number | null
  is_synthetic: boolean
  governance_notice: string
}

export type MonthlyDecrementRequest = {
  annual_qx: number
  method?: 'constant_force' | 'udd' | string
  month_index?: number
}

export type MonthlyDecrementResponse = {
  annual_qx: number
  method: string
  month_index: number
  monthly_decrement: number
}

export type YieldCurveSummary = {
  curve_id: string
  curve_type: string
  compounding: string
  source_reference: string
  effective_date: string
  min_tenor: number
  max_tenor: number
  point_count: number
  tenors: number[]
  rates: number[]
  is_synthetic: boolean
  is_production_approved: boolean
  classification: string
  approval_authority: string | null
  governance_notice: string
}

export type YieldCurvesResponse = { curves: YieldCurveSummary[] }

export type YieldCurveDetail = Omit<YieldCurveSummary, 'min_tenor' | 'max_tenor' | 'point_count' | 'tenors' | 'rates'> & {
  methodology: string
  points: { tenor_years: number; rate: number; discount_factor: number | null }[]
}

export type DiscountFactorRequest = { tenor_years: number }

export type DiscountFactorResponse = {
  curve_id: string
  tenor_years: number
  interpolated_rate: number
  discount_factor: number
  curve_type: string
  compounding: string
  is_synthetic: boolean
}

export type BaselineLapseRequest = {
  duration: number
  early_duration_rates?: number[]
  expiration_shock_rate?: number
  post_shock_rate?: number
  ultimate_rate?: number
  grading_years?: number
}

export type BaselineLapseResponse = {
  duration: number
  baseline_lapse_rate: number
  surrender_period_years: number
  shock_duration: number
  is_synthetic: boolean
  governance_notice: string
}

export type DynamicLapseRequest = {
  base_lapse: number
  market_rate: number
  contract_rate: number
  buffer?: number
  threshold?: number
  alpha?: number
  beta?: number
  max_lapse_rate?: number
}

export type DynamicLapseResponse = {
  base_lapse: number
  market_rate: number
  contract_rate: number
  spread: number
  dynamic_multiplier: number
  effective_lapse_rate: number
  max_lapse_rate: number
  is_synthetic: boolean
  governance_notice: string
}

export type InputTableRecordsResponse = {
  table_id: string
  total: number
  limit: number
  offset: number
  columns: string[]
  records: Record<string, number | string | null>[]
}

// =============================================================================
// Valuation Detail & Rollforward Summary — CONV-05 (handoff §2B / §3)
// =============================================================================

export type ValuationDetailResponse = {
  run_id: string
  project_id: string
  status: string
  is_valuation_run: boolean
  has_valuation_detail: boolean
  methodology: string | null
  basis: string | null
  valuation_date: string | null
  discount_curve_fingerprint?: string | null
  configuration?: Record<string, unknown>
  summary_results?: Record<string, unknown>
  headline?: Record<string, unknown>
  totals?: Record<string, unknown>
  notice?: string
  created_at?: string
  completed_at?: string | null
}

export type RollforwardCohortEvaluation = {
  cohort_id: string
  opening_balance: number
  sum_movements: number
  expected_closing_balance: number
  actual_closing_balance: number
  arithmetic_difference: number
  tolerance: number
  recomputed_continuity_verified: boolean
  stored_continuity_flag: boolean
  is_tampered: boolean
}

export type RollforwardSummaryItem = {
  id: string
  run_id: string
  project_id: string
  cohort_id: string
  methodology: string | null
  basis: string | null
  currency: string
  component_name: string
  component_order: number
  is_movement: boolean
  opening_balance: number
  movement_amount: number
  closing_balance: number
  stored_continuity_flag: boolean
  continuity_difference: number
  trace_identifier: string | null
  created_at: string
}

export type RollforwardSummaryResponse = {
  run_id: string
  project_id: string
  count: number
  stored_continuity_verified: boolean | null
  recomputed_continuity_verified: boolean | null
  is_tampered_or_forged: boolean
  max_continuity_difference: number
  tolerance: number
  cohort_evaluations: Record<string, RollforwardCohortEvaluation>
  items: RollforwardSummaryItem[]
}

// =============================================================================
// M5 Governance entities — rollforward templates/jobs, reports, derived data
// (handoff §2C)
// =============================================================================

export type RollforwardStep = {
  id: string
  template_id?: string
  job_id?: string | null
  template_step_id?: string | null
  step_key: string
  name: string
  step_type: string
  sequence: number
  status?: string
  configuration: Record<string, unknown>
  result?: Record<string, unknown> | null
  started_at?: string | null
  completed_at?: string | null
  created_at?: string
  updated_at?: string
}

export type RollforwardTemplate = {
  id: string
  project_id: string
  name: string
  description?: string | null
  version_number: number
  parent_template_id?: string | null
  model_version_id: string
  status: 'draft' | 'published' | 'archived' | string
  configuration: Record<string, unknown>
  created_by?: string | null
  updated_by?: string | null
  published_by?: string | null
  published_at?: string | null
  created_at?: string
  updated_at?: string
  steps?: RollforwardStep[]
}

export type RollforwardTemplatesResponse = { templates: RollforwardTemplate[] }

export type RollforwardTemplateCreateRequest = {
  name: string
  description?: string | null
  model_version_id: string
  configuration?: Record<string, unknown>
  steps?: { step_key: string; name: string; step_type: string; sequence?: number; configuration?: Record<string, unknown> }[]
}

export type RollforwardJob = {
  id: string
  project_id: string
  template_id: string
  name: string
  status: 'draft' | 'queued' | 'running' | 'completed' | 'failed' | 'cancelled' | string
  from_date: string
  to_date: string
  run_set_id?: string | null
  parameters: Record<string, unknown>
  created_by?: string | null
  updated_by?: string | null
  started_at?: string | null
  completed_at?: string | null
  created_at?: string
  updated_at?: string
  steps?: RollforwardStep[]
}

export type RollforwardJobsResponse = { jobs: RollforwardJob[] }

export type RollforwardJobCreateRequest = {
  template_id: string
  name: string
  from_date: string
  to_date: string
  parameters?: Record<string, unknown>
}

export type GovernanceReport = {
  id: string
  project_id: string
  name: string
  report_type: string
  description?: string | null
  version_number: number
  parent_report_id?: string | null
  status: 'draft' | 'published' | 'archived' | string
  definition: Record<string, unknown>
  artifact_uri?: string | null
  artifact_fingerprint?: string | null
  created_by?: string | null
  updated_by?: string | null
  published_by?: string | null
  published_at?: string | null
  created_at?: string
  updated_at?: string
}

export type ReportsListResponse = { reports: GovernanceReport[] }

export type ReportCreateRequest = {
  name: string
  report_type: string
  description?: string | null
  definition?: Record<string, unknown>
}

export type DerivedDataset = {
  id: string
  project_id: string
  name: string
  dataset_type: string
  description?: string | null
  version_number: number
  parent_dataset_id?: string | null
  status: 'draft' | 'published' | 'archived' | string
  source_run_ids: string[]
  schema: Record<string, unknown>
  storage_uri?: string | null
  storage_backend?: string | null
  file_format?: string | null
  row_count?: number | null
  fingerprint?: string | null
  created_by?: string | null
  updated_by?: string | null
  published_by?: string | null
  published_at?: string | null
  created_at?: string
  updated_at?: string
}

export type DerivedDatasetsResponse = { derived_datasets: DerivedDataset[] }

export type DerivedDatasetCreateRequest = {
  name: string
  dataset_type: string
  description?: string | null
  source_run_ids?: string[]
  schema?: Record<string, unknown>
  storage_uri?: string | null
  storage_backend?: string | null
  file_format?: string | null
  row_count?: number | null
  fingerprint?: string | null
}

// =============================================================================
// Run cancel/retry, model lifecycle, project archive (handoff §2D / §2E)
// =============================================================================

export type RunActionResponse = ApiRun

export type ModelReviewRequest = { reason?: string | null }

export type ModelVersionVariableUpdate = {
  display_name?: string | null
  description?: string | null
  unit?: string | null
  required?: boolean | null
  default_value?: unknown
  source?: Record<string, unknown> | null
  allow_scenario_override?: boolean | null
}

export type PublishedOutputUpdateRequest = {
  display_name?: string | null
  unit?: string | null
  dimension?: string | null
  aggregation?: string | null
  description?: string | null
  sort_order?: number | null
}

export type ProjectArchiveRequest = { reason: string }

// =============================================================================
// Import session log, asset positions, global variable catalog (handoff §2E)
// =============================================================================

export type ImportSessionLogResponse = {
  session_id?: string
  events: {
    id?: number | string
    event?: string
    action?: string
    level?: string
    message?: string
    detail?: Record<string, unknown> | null
    actor?: string | null
    created_at?: string
    timestamp?: string
  }[]
}

export type AssetPosition = {
  id: string
  project_id: string
  product_id: string
  as_of_date: string
  asset_class: string
  security_id: string | null
  market_value: string | number
  currency: string
  attributes: Record<string, unknown>
  created_by?: string | null
  updated_by?: string | null
  created_at: string
  updated_at: string
}

export type AssetPositionListResponse = {
  positions: AssetPosition[]
  total: number
  limit: number
  offset: number
}

export type AssetPositionCreateRequest = {
  product_id: string
  as_of_date: string
  asset_class: string
  security_id?: string | null
  market_value: number | string
  currency?: string
  attributes?: Record<string, unknown>
}

export type AssetPositionUpdateRequest = Partial<Omit<AssetPositionCreateRequest, 'product_id'> & { product_id: string | null }>

export type GlobalVariableDefinition = {
  id: string
  name: string
  label?: string | null
  kind: 'input' | 'assumption' | 'factor' | 'formula' | 'output' | 'lookup' | 'manual' | 'prior_output' | 'scenario' | 'context' | 'valuation' | string
  data_type: 'number' | 'string' | 'boolean' | 'date' | 'vector' | 'table' | string
  source?: Record<string, unknown> | null
  dependencies?: string[]
  required?: boolean
  default_value?: unknown
  product_applicability?: string[]
  basis_applicability?: string[]
  description?: string | null
  status?: 'valid' | 'invalid' | 'missing_dependency' | 'circular_reference' | string
}
