export type ModelOption = {
  id: string
  name: string
  product_code?: string
  current_version?: { id: string; version_label?: string; status?: string } | null
}

export type ModelVersionOption = {
  id: string
  version_label?: string
  version?: string
  status?: string
  is_current?: boolean
}

export type FormulaTestCase = {
  name: string
  inputs: Record<string, number>
  prior_inputs: Record<string, number>
  expected_output: number
  abs_tol: number
}

export type FormulaItem = {
  id: string
  name: string
  output_variable: string
  expression_text: string | null
  version?: string
  status?: string
  dependencies?: string[]
  function_ref?: string
  explanation?: string | null
  unit?: string | null
  group_id?: string | null
  test_cases?: FormulaTestCase[]
}

export type FormulaGroup = {
  id: string
  name: string
  description?: string | null
  lineage_state?: string
  version_label?: string
  formulas: FormulaItem[]
}

export type FormulaValidation = {
  valid: boolean
  dependencies: string[]
  prior_dependencies: string[]
  functions_used: string[]
  unknown_variables: string[]
  errors: string[]
}

export type FormulaPreview = {
  valid: boolean
  result: number
  dependencies: string[]
  inputs_used: Record<string, number>
  errors: string[]
}

export type FormulaTestResult = {
  name: string
  expected_output: number
  actual_output: number | null
  abs_diff: number | null
  abs_tol: number
  passed: boolean
  error: string | null
}

export type FormulaTestRun = {
  formula_id: string
  all_passed: boolean
  total: number
  passed: number
  failed: number
  results: FormulaTestResult[]
}

export type DependencyAnalysis = {
  version_id?: string
  model_version_id?: string
  status?: string
  is_current?: boolean
  execution_order?: string[]
  variable?: string | null
  same_step_dependencies: Record<string, string[]> | string[]
  prior_dependencies: Record<string, string[]> | string[]
  upstream?: string[]
  upstream_dependencies?: string[]
  downstream?: string[]
  downstream_impacted?: string[]
  circular?: boolean
  target_variable?: string | null
}

export type {
  ExpectedResultSet,
  ReconciliationFailure,
  ReconciliationReport,
  SourceVerification as SourceCheck,
} from '../../types/mentoramp-api'
