import { expect, test, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import type { ExpectedResultSet } from '../src/pages/m3/types'

const user = {
  id: 'reviewer-1',
  email: 'reviewer@example.test',
  full_name: 'M3 Reviewer',
  roles: ['admin', 'reviewer', 'actuary'],
}
const project = {
  id: 'project-m3',
  name: 'M3 Test Project',
  description: 'M3 workflow e2e project',
  created_at: '2026-10-01T00:00:00Z',
  updated_at: '2026-10-01T00:00:00Z',
}
const formula = {
  id: 'formula-1',
  name: 'Reserve Roll-forward',
  output_variable: 'reserve',
  function_ref: 'dsl',
  expression_text: 'prior(balance) * 1.05 + deposit',
  dependencies: ['deposit', 'balance'],
  group_id: 'group-1',
  status: 'draft',
  unit: 'USD',
  explanation: 'Calculate closing reserve.',
  test_cases: [{
    name: 'Base deposit',
    inputs: { deposit: 100 },
    prior_inputs: { balance: 1000 },
    expected_output: 1150,
    abs_tol: 0.01,
  }],
}
const benchmark = {
  id: 'benchmark-1',
  project_id: project.id,
  name: 'Reference MYGA',
  product_code: 'MYGA',
  version_label: 'v1.0',
  timing_convention: 'eom',
  granularity: 'policy_month',
  row_count: 1,
  columns_detected: ['policy_id', 'projection_month', 'reserve'],
  fingerprint: 'a'.repeat(64),
  status: 'validated',
  created_by: 'creator-1',
  created_at: '2026-10-28T14:30:00Z',
  rows: [{ policy_id: 'POL-1', projection_month: 1, scenario_id: 'scenario-1', reserve: 1150 }],
}

const successorBenchmark = {
  ...benchmark,
  id: 'benchmark-2',
  name: 'Reference MYGA successor',
  version_label: 'v2.0',
  fingerprint: 'b'.repeat(64),
  created_by: 'creator-2',
}

type ReconciliationStatus = 'PASS' | 'FAIL' | 'NOT_VERIFIABLE'

async function expectNoAccessibilityViolations(page: Page, selector: string) {
  const results = await new AxeBuilder({ page })
    .include(selector)
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa'])
    .analyze()
  const violations = results.violations.map(({ id, impact, nodes }) => ({
    id,
    impact,
    targets: nodes.map(node => ({ selector: node.target, details: node.failureSummary })),
  }))
  expect(violations, JSON.stringify(violations, null, 2)).toEqual([])
}

function reconciliationReport(status: ReconciliationStatus, sourceStatus: 'PASS' | 'FAIL' | 'NOT_VERIFIABLE') {
  const failure = {
    level: 'policy_month',
    policy_id: 'POL-1',
    projection_month: 1,
    variable: 'reserve',
    scenario_id: 'scenario-1',
    actual: 1200,
    expected: 1150,
    abs_diff: 50,
    rel_diff: 0.0434,
    abs_tol: 0.01,
    rel_tol: 0.0001,
  }
  return {
    id: 'report-1',
    project_id: project.id,
    run_id: 'run-1',
    expected_result_set_id: benchmark.id,
    status,
    level: 'policy_month',
    variables_requested: ['reserve'],
    expected_result_fingerprint: benchmark.fingerprint,
    expected_result_version: 'v1.0',
    timing_convention_snapshot: 'eom',
    granularity_snapshot: 'policy_month',
    scenario_id: 'scenario-1',
    abs_tol: 0.01,
    rel_tol: 0.0001,
    disposition_status: 'pending',
    disposition_notes: null,
    disposition_by: null,
    disposition_at: null,
    disposition_history: [],
    summary: {
      status,
      total_cells_checked: 1,
      cells_failed: status === 'FAIL' ? 1 : 0,
      max_abs_diff: status === 'FAIL' ? failure.abs_diff : 0,
      max_rel_diff: status === 'FAIL' ? failure.rel_diff : 0,
      per_variable_summary: { reserve: { cells_checked: 1, cells_passed: status === 'PASS' ? 1 : 0, cells_failed: status === 'FAIL' ? 1 : 0, max_abs_diff: status === 'FAIL' ? failure.abs_diff : 0 } },
      source_to_output_check: {
        status: sourceStatus,
        passed: sourceStatus === 'PASS',
        not_verifiable: sourceStatus === 'NOT_VERIFIABLE',
        inforce_source_matched: sourceStatus === 'NOT_VERIFIABLE' ? null : sourceStatus === 'PASS',
        inforce_rows_checked: sourceStatus === 'NOT_VERIFIABLE' ? null : 1,
        opening_balances_matched: sourceStatus === 'NOT_VERIFIABLE' ? null : sourceStatus === 'PASS',
        source_policy_count: 1,
        actual_policy_count: 1,
        opening_account_value: { available: sourceStatus !== 'NOT_VERIFIABLE', policies_checked: 1, max_abs_diff: 0, passed: sourceStatus === 'PASS' },
      },
      total_failures_count: status === 'FAIL' ? 1 : 0,
      failures_truncated: false,
    },
    failures: status === 'FAIL' ? [failure] : [],
    created_at: '2026-10-28T14:35:00Z',
  }
}

async function mockBackend(
  page: Page,
  reportStatus: ReconciliationStatus = 'FAIL',
  sourceStatus: 'PASS' | 'FAIL' | 'NOT_VERIFIABLE' = 'NOT_VERIFIABLE',
  options: { roles?: string[]; userId?: string; runProjectId?: string; products?: string[]; governanceError?: { code: string; message: string } } = {},
) {
  let dispositionReport: ReturnType<typeof reconciliationReport> | null = null
  const activeUser = { ...user, id: options.userId ?? user.id, roles: options.roles ?? user.roles }
  const benchmarks: ExpectedResultSet[] = [{ ...benchmark }, { ...successorBenchmark }]
  await page.route('**/v1/**', async route => {
    const url = new URL(route.request().url())
    const path = url.pathname
    const method = route.request().method()

    if (path.endsWith('/auth/me')) return route.fulfill({ json: activeUser })
    if (path.endsWith('/system/status')) return route.fulfill({ json: { status: 'ok', app: 'MentorAmp', version: 'm3-test', app_env: 'test', database: { status: 'ok', latency_ms: 1 }, engine: { registered_functions: 1, products: options.products ?? ['MYGA'], execution_backend: 'cpu', engine_version: 'test' }, time: new Date().toISOString() } })
    if (path.endsWith('/projects/')) return route.fulfill({ json: { projects: [project], total: 1 } })
    if (path === `/v1/projects/${project.id}/models`) return route.fulfill({ json: { models: [{ id: 'model-1', name: 'MYGA Model', product_code: 'MYGA', current_version: { id: 'version-1', version_label: 'v1.0', status: 'draft', is_current: true } }] } })
    if (path === '/v1/models/model-1') return route.fulfill({ json: { id: 'model-1', name: 'MYGA Model', product_code: 'MYGA', status: 'draft', description: 'A review model for guaranteed accumulation products.', owner: { full_name: 'M3 Reviewer' }, run_count: 3, current_version: { id: 'version-1', version_label: 'v1.0', status: 'draft', is_current: true } } })
    if (path === '/v1/models/model-1/versions') return route.fulfill({ json: { versions: [{ id: 'version-1', version_label: 'v1.0', status: 'draft', is_current: true, basis: '2026 year-end', created_at: '2026-10-28T14:30:00Z' }] } })
    if (path === '/v1/model-versions/version-1/structure') return route.fulfill({ json: { facts: { formula_groups: 2, variables: 4 }, hierarchy: [{ id: 'model-1', label: 'MYGA Model', level: 'model', meta: 'v1.0', depth: 0 }], formula_groups: [{ id: 'group-1', name: 'Reserves', formula_count: 3, version_label: 'v1.0', lineage_state: 'current', description: 'Reserve calculations.' }] } })
    if (path === '/v1/model-versions/version-1/variables') return route.fulfill({ json: { variables: [], total: 0 } })
    if (path === '/v1/model-versions/version-1/published-outputs') return route.fulfill({ json: { outputs: [] } })
    if (path === '/v1/model-versions/version-1/formula-groups') return route.fulfill({ json: { groups: [{ id: 'group-1', name: 'Reserves', formulas: [formula] }] } })
    if (path === `/v1/formulas/${formula.id}/detail`) return route.fulfill({ json: formula })
    if (path === '/v1/model-versions/version-1/formulas' && method === 'POST') {
      const body = route.request().postDataJSON() as Record<string, unknown>
      return route.fulfill({ status: 201, json: { ...body, id: 'formula-new', status: 'draft' } })
    }
    if (path === '/v1/formulas/formula-new/detail') return route.fulfill({ json: { ...formula, id: 'formula-new', name: 'Visual check formula', output_variable: 'reserve', expression_text: '2 + 3', test_cases: [{ name: 'constant check', inputs: {}, prior_inputs: {}, expected_output: 5, abs_tol: 0 }] } })
    if (path === '/v1/formulas/validate-expression' && method === 'POST') return route.fulfill({ json: { valid: true, dependencies: ['deposit'], prior_dependencies: ['balance'], functions_used: ['prior'], unknown_variables: [], errors: [] } })
    if (path === '/v1/formulas/preview' && method === 'POST') return route.fulfill({ json: { valid: true, result: 1150, dependencies: ['deposit'], inputs_used: { deposit: 100 }, errors: [] } })
    if (path === `/v1/formulas/${formula.id}/dependencies`) return route.fulfill({ json: { nodes: [{ id: 'deposit', label: 'deposit', kind: 'input', status: 'valid' }, { id: 'reserve', label: 'reserve', kind: 'formula', status: 'valid' }], edges: [{ id: 'edge-1', source: 'deposit', target: 'reserve' }, { id: 'edge-2', source: 'balance', target: 'reserve' }] } })
    if (path === `/v1/formulas/${formula.id}/run-tests` && method === 'POST') return route.fulfill({ json: { formula_id: formula.id, all_passed: true, total: 1, passed: 1, failed: 0, results: [{ name: 'Base deposit', expected_output: 1150, actual_output: 1150, abs_diff: 0, abs_tol: 0.01, passed: true, error: null }] } })
    if (path === '/v1/formulas/formula-new/run-tests' && method === 'POST') return route.fulfill({ json: { formula_id: 'formula-new', all_passed: true, total: 1, passed: 1, failed: 0, results: [{ name: 'constant check', expected_output: 5, actual_output: 5, abs_diff: 0, abs_tol: 0, passed: true, error: null }] } })
    if (path === '/v1/model-versions/version-1/dependency-analysis') return route.fulfill({ json: { model_version_id: 'version-1', variable: 'reserve', execution_order: ['deposit', 'reserve'], same_step_dependencies: ['deposit'], prior_dependencies: ['balance'], upstream_dependencies: ['deposit', 'balance'], downstream_impacted: [] } })
    if (path === `/v1/projects/${project.id}/expected-results` && method === 'GET') return route.fulfill({ json: { expected_result_sets: benchmarks } })
    if (path === `/v1/projects/${project.id}/expected-results` && method === 'POST') {
      const created = { ...benchmark, id: 'benchmark-uploaded', name: 'Uploaded Reference MYGA', created_by: activeUser.id }
      benchmarks.push(created)
      return route.fulfill({ status: 201, json: created })
    }
    const approvalMatch = path.match(/^\/v1\/expected-results\/([^/]+)\/approve$/)
    if (approvalMatch && method === 'POST') {
      const selected = benchmarks.find(item => item.id === approvalMatch[1])
      if (!selected) return route.fulfill({ status: 404, json: { error: { code: 'NOT_FOUND', message: 'Expected result set not found.' } } })
      if (options.governanceError) return route.fulfill({ status: 403, json: { error: options.governanceError } })
      if (selected.created_by === activeUser.id) return route.fulfill({ status: 403, json: { error: { code: 'EXPECTED_RESULTS_SELF_APPROVAL_FORBIDDEN', message: 'Expected result set cannot be approved by its creator (four-eyes principle required).' } } })
      selected.status = 'approved'
      selected.approved_by = activeUser.id
      selected.approved_at = '2026-10-30T12:00:00Z'
      return route.fulfill({ json: selected })
    }
    const supersedeMatch = path.match(/^\/v1\/expected-results\/([^/]+)\/supersede$/)
    if (supersedeMatch && method === 'POST') {
      const selected = benchmarks.find(item => item.id === supersedeMatch[1])
      const body = route.request().postDataJSON() as { superseded_by_id: string }
      const successor = benchmarks.find(item => item.id === body.superseded_by_id)
      if (!selected || !successor || selected.project_id !== successor.project_id || selected.product_code !== successor.product_code) {
        return route.fulfill({ status: 404, json: { error: { code: 'NOT_FOUND', message: 'Superseding expected result set not found.' } } })
      }
      selected.status = 'superseded'
      selected.superseded_by_id = successor.id
      return route.fulfill({ json: selected })
    }
    const expectedResultMatch = path.match(/^\/v1\/expected-results\/([^/]+)$/)
    if (expectedResultMatch) return route.fulfill({ json: benchmarks.find(item => item.id === expectedResultMatch[1]) ?? benchmark })
    if (path === `/v1/runs/run-1`) return route.fulfill({ json: { id: 'run-1', name: 'Completed MYGA run', project_id: options.runProjectId ?? project.id, status: 'success', scenario: { id: 'scenario-1', name: 'Base scenario' }, model_version: { product_code: 'MYGA', model_name: 'MYGA Model', version_label: 'v1.0' } } })
    if (path === `/v1/runs/run-1/reconciliations`) return route.fulfill({ json: { reconciliations: [] } })
    if (path === `/v1/runs/run-1/reconcile` && method === 'POST') return route.fulfill({ status: 201, json: reconciliationReport(reportStatus, sourceStatus) })
    if (path === '/v1/reconciliations/report-1' && method === 'GET') return route.fulfill({ json: dispositionReport ?? reconciliationReport(reportStatus, sourceStatus) })
    if (path === '/v1/reconciliations/report-1/disposition' && method === 'POST') {
      const body = route.request().postDataJSON() as { disposition_status: string; disposition_notes?: string }
      const updated = reconciliationReport(reportStatus, sourceStatus)
      updated.disposition_status = body.disposition_status
      updated.disposition_notes = body.disposition_notes ?? null
      updated.disposition_history = [{ from_status: 'pending', to_status: body.disposition_status, notes: body.disposition_notes ?? null, by: activeUser.id, at: '2026-10-30T12:00:00Z' }]
      dispositionReport = updated
      return route.fulfill({ json: updated })
    }
    if (path === `/v1/projects/${project.id}/run-sets`) return route.fulfill({ json: { run_sets: [{ id: 'run-set-1', name: 'Recent MYGA runs', status: 'success', submitted_at: '2026-10-28T14:30:00Z' }] } })
    if (path === `/v1/projects/${project.id}/scenario-sets`) return route.fulfill({ json: { scenario_sets: [] } })
    if (path === '/v1/run-sets/run-set-1') return route.fulfill({ json: { id: 'run-set-1', name: 'Recent MYGA runs', status: 'success', submitted_at: '2026-10-28T14:30:00Z', runs: [{ id: 'run-1', name: 'Completed MYGA run', status: 'success' }] } })
    return route.fulfill({ status: 404, json: { error: { code: 'NOT_FOUND', message: `Unmocked M3 test request: ${method} ${path}` } } })
  })
  await page.addInitScript(() => window.sessionStorage.setItem('mentor-amp-access-token', 'm3-test-token'))
}

test.describe('M3 governance workflows', () => {
  test('product selectors fall back to all supported products when discovery is empty', async ({ page }) => {
    await mockBackend(page, 'FAIL', 'NOT_VERIFIABLE', { products: [] })
    await page.goto('/')

    await expect(page.locator('#global-product-filter')).toHaveCount(0)
    await page.getByRole('button', { name: 'Models', exact: true }).click()
    const globalFilter = page.locator('#global-product-filter')
    await expect(globalFilter.locator('option')).toHaveText(['All products', 'SPIA', 'MYGA', 'FIA', 'RILA'])
    await globalFilter.selectOption('RILA')
    await expect(page.locator('#model-product option')).toHaveText(['All products', 'SPIA', 'MYGA', 'FIA', 'RILA'])
    await expect(page.locator('#global-product-filter')).toHaveValue('RILA')
  })

  test('product selectors retain indexed products when backend discovery is partial', async ({ page }) => {
    await mockBackend(page, 'FAIL', 'NOT_VERIFIABLE', { products: ['SPIA', 'MYGA'] })
    await page.goto('/')

    await expect(page.locator('#global-product-filter')).toHaveCount(0)
    await page.getByRole('button', { name: 'Models', exact: true }).click()
    await expect(page.locator('#global-product-filter option')).toHaveText(['All products', 'SPIA', 'MYGA', 'FIA', 'RILA'])
    await expect(page.locator('#model-product option')).toHaveText(['All products', 'SPIA', 'MYGA', 'FIA', 'RILA'])
  })

  test('context bar follows the active workflow and only shows relevant product filters', async ({ page }) => {
    const secondProject = {
      ...project,
      id: 'project-m4',
      name: 'M4 Indexed Review',
    }
    await mockBackend(page, 'FAIL', 'NOT_VERIFIABLE', { products: ['SPIA', 'MYGA', 'FIA', 'RILA'] })
    await page.route('**/v1/projects/', route => route.fulfill({
      json: { projects: [project, secondProject], total: 2 },
    }))
    await page.goto('/')

    const contextBar = page.locator('.topbar-context-pill')
    const workspacePicker = contextBar.getByRole('button', { name: 'Select workspace' })
    await expect(workspacePicker).toBeVisible()
    await expect(contextBar).toContainText('Dashboard · M3 Test Project')
    await expect(contextBar.getByRole('combobox', { name: 'Filter by product' })).toHaveCount(0)
    await expect(contextBar).not.toContainText('Live project data')

    await workspacePicker.press('Enter')
    await expect(contextBar.getByRole('group', { name: 'Workspaces' })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(contextBar.getByRole('group', { name: 'Workspaces' })).toHaveCount(0)
    await expect(workspacePicker).toBeFocused()

    await workspacePicker.click()
    await contextBar.getByRole('button', { name: secondProject.name }).click()
    await expect.poll(() => page.evaluate(() => sessionStorage.getItem('mentor-amp-active-project'))).toBe(secondProject.id)

    await page.getByRole('button', { name: 'Models', exact: true }).click()
    await expect(contextBar).toContainText('Model Library')
    const productSelect = contextBar.getByRole('combobox', { name: 'Filter by product' })
    await expect(productSelect).toBeVisible()
    await expect(productSelect.locator('option')).toHaveText(['All products', 'SPIA', 'MYGA', 'FIA', 'RILA'])
    await productSelect.selectOption('FIA')
    await expect(productSelect).toHaveValue('FIA')
    await expect.poll(() => page.evaluate(() => sessionStorage.getItem('mentor-amp-active-product'))).toBe('FIA')

    await page.getByRole('button', { name: 'Data Manager', exact: true }).click()
    await expect(contextBar).toContainText('Inforce data')
    await expect(contextBar.getByRole('combobox', { name: 'Filter by product' })).toHaveCount(0)

    await workspacePicker.click()
    await contextBar.getByRole('button', { name: project.name }).click()
    await page.getByRole('button', { name: 'Models', exact: true }).click()
    await expect(contextBar).toContainText('Model Library')
    await productSelect.selectOption('All')
    await page.getByRole('button', { name: 'Open model' }).click()
    await expect(contextBar).toContainText('Model workspace · MYGA Model v1.0')
    await expect(contextBar.getByRole('combobox', { name: 'Filter by product' })).toHaveCount(0)

    await page.getByRole('button', { name: 'Models / Model workspace' }).click()
    await page.getByRole('button', { name: 'Results', exact: true }).click()
    await expect(contextBar).toContainText('Results')
    await expect(contextBar.getByRole('combobox', { name: 'Filter by product' })).toBeVisible()
    await page.getByRole('button', { name: 'Projections', exact: true }).click()
    await expect(contextBar).toContainText('Projections')
    await expect(contextBar.getByRole('combobox', { name: 'Filter by product' })).toBeVisible()
    await page.getByRole('button', { name: 'Runs', exact: true }).click()
    await expect(contextBar).toContainText('Run Set library')
    await expect(contextBar.getByRole('combobox', { name: 'Filter by product' })).toHaveCount(0)
    await page.getByRole('button', { name: 'Scenarios', exact: true }).click()
    await expect(contextBar).toContainText('Scenario Analysis')
    await page.getByRole('button', { name: 'Inputs', exact: true }).click()
    await expect(contextBar).toContainText('Input Library')
  })

  test('Create model opens an accessible guided form and submits the selected product', async ({ page }) => {
    let createPayload: Record<string, unknown> | null = null
    await mockBackend(page, 'FAIL', 'NOT_VERIFIABLE', { products: ['SPIA', 'MYGA', 'FIA', 'RILA'] })
    await page.route(`**/v1/projects/${project.id}/models`, async route => {
      if (route.request().method() !== 'POST') return route.fallback()
      createPayload = route.request().postDataJSON() as Record<string, unknown>
      return route.fulfill({
        status: 201,
        json: { id: 'model-created', name: 'FIA Accumulation Model', product_code: 'FIA', status: 'draft' },
      })
    })
    await page.goto('/')
    await page.getByRole('button', { name: 'Models', exact: true }).click()
    const createButton = page.getByRole('button', { name: 'Create model', exact: true })
    await createButton.click()

    const dialog = page.getByRole('dialog', { name: 'Create a model' })
    await expect(dialog).toBeVisible()
    await expectNoAccessibilityViolations(page, '.model-create-dialog')
    await expect(dialog.locator('#create-model-name')).toBeFocused()
    await expect(dialog.getByRole('button', { name: 'Create model', exact: true })).toBeDisabled()
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
    await expect(createButton).toBeFocused()

    await createButton.click()
    const openDialog = page.getByRole('dialog', { name: 'Create a model' })
    await openDialog.locator('#create-model-name').fill('FIA Accumulation Model')
    await openDialog.locator('#create-model-product').selectOption('FIA')
    await openDialog.locator('#create-model-description').fill('Illustrative FIA model')
    await openDialog.getByRole('button', { name: 'Create model', exact: true }).click()
    await expect.poll(() => createPayload).toMatchObject({
      name: 'FIA Accumulation Model',
      product_code: 'FIA',
      description: 'Illustrative FIA model',
    })
  })

  test('Model workspace presents a clear model overview and adapts to mobile width', async ({ page }) => {
    await mockBackend(page)
    await page.goto('/')
    await page.getByRole('button', { name: 'Models', exact: true }).click()
    await page.getByRole('button', { name: 'Open model' }).click()

    await expect(page.getByRole('heading', { name: 'MYGA Model', level: 1 })).toBeVisible()
    await expect(page.locator('.mw-model-hero')).toBeVisible()
    await expect(page.locator('.mw-model-hero')).toContainText('A review model for guaranteed accumulation products.')
    await expect(page.getByRole('button', { name: 'Create Projection Set' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Versions', exact: true })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Version structure', exact: true })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Model details', exact: true })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Create a draft', exact: true })).toBeVisible()
    await expectNoAccessibilityViolations(page, '.mw-model-hero')

    await page.setViewportSize({ width: 390, height: 844 })
    await expect(page.locator('.mw-model-hero')).toBeVisible()
    const workspaceWidth = await page.locator('.model-workspace').evaluate(element => ({
      scroll: element.scrollWidth,
      client: element.clientWidth,
    }))
    expect(workspaceWidth.scroll).toBeLessThanOrEqual(workspaceWidth.client + 1)

    await page.getByRole('button', { name: 'Back to models' }).click()
    await expect(page.getByRole('heading', { name: 'Model Library', exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Open model' }).first()).toBeVisible()
  })

  test('Model version comparison and rollback use the public lifecycle contracts', async ({ page }) => {
    const versions = [
      { id: 'version-1', version_label: 'v1.0', status: 'published', is_current: true, published_at: '2026-10-28T14:30:00Z' },
      { id: 'version-2', version_label: 'v2.0', status: 'superseded', is_current: false },
    ]
    let rollbackBody: unknown
    await mockBackend(page)
    await page.route('**/v1/models/model-1/versions', route => route.fulfill({ json: { versions } }))
    await page.route('**/v1/model-versions/version-1/compare/version-2', route => route.fulfill({ json: {
      model_version_id: 'version-1',
      other_version_id: 'version-2',
      formula_changes: { added: ['account_value_close'], removed: [], modified: [{ key: 'death_benefit', changes: { expression_text: { before: 'account_value', after: 'max(account_value, surrender_benefit)' } } }] },
      variable_changes: { added: ['segment_1_interim_val'], removed: [], modified: [] },
      published_output_changes: { added: [], removed: [], modified: [] },
      metadata_changes: {},
    } }))
    await page.route('**/v1/model-versions/version-2/rollback', async route => {
      rollbackBody = route.request().postData()
      versions[0] = { ...versions[0], is_current: false, status: 'superseded' }
      versions[1] = { ...versions[1], is_current: true, status: 'published', published_at: '2026-11-06T00:00:00Z' }
      await route.fulfill({ json: versions[1] })
    })
    page.on('dialog', dialog => dialog.accept())
    await page.goto('/')
    await page.getByRole('button', { name: 'Models', exact: true }).click()
    await page.getByRole('button', { name: 'Open model' }).click()
    await page.getByLabel('Compare selected version with').selectOption('version-2')
    await page.getByRole('button', { name: 'Compare', exact: true }).click()
    const comparison = page.getByRole('dialog', { name: /Compare v1.0 with v2.0/ })
    await expect(comparison).toContainText('account_value_close')
    await expect(comparison).toContainText('segment_1_interim_val')
    await comparison.getByRole('button', { name: 'Close comparison' }).click()

    await page.locator('.mw-version-item').filter({ hasText: 'v2.0' }).click()
    await expect(page.getByRole('list', { name: 'Version lifecycle: superseded' })).toBeVisible()
    await page.getByRole('button', { name: 'Rollback to this version' }).click()
    await expect.poll(() => rollbackBody).toBeNull()
  })

  test('Model Workspace archives eligible non-current versions through the public delete action', async ({ page }) => {
    const versions = [
      { id: 'version-1', version_label: 'v1.0', status: 'published', is_current: true, published_at: '2026-10-28T14:30:00Z' },
      { id: 'version-2', version_label: 'v2.0 draft', status: 'draft', is_current: false },
    ]
    let archivedPath = ''
    await mockBackend(page)
    await page.route('**/v1/models/model-1/versions', route => route.fulfill({ json: { versions: versions.filter(version => version.id !== 'version-2' || !archivedPath) } }))
    await page.route('**/v1/model-versions/version-2', async route => {
      if (route.request().method() === 'DELETE') {
        archivedPath = new URL(route.request().url()).pathname
        return route.fulfill({ status: 204 })
      }
      return route.fallback()
    })
    page.on('dialog', dialog => dialog.accept())
    await page.goto('/')
    await page.getByRole('button', { name: 'Models', exact: true }).click()
    await page.getByRole('button', { name: 'Open model' }).click()
    await page.locator('.mw-version-item').filter({ hasText: 'v2.0 draft' }).click()
    await page.getByRole('button', { name: 'Archive version' }).click()
    await expect.poll(() => archivedPath).toBe('/v1/model-versions/version-2')
    await expect(page.locator('.mw-version-item').filter({ hasText: 'v2.0 draft' })).toHaveCount(0)
    await expect(page.getByRole('list', { name: 'Version lifecycle: published' })).toBeVisible()
  })

  test('Model Workspace enforces the Four-Eyes guard for version creator actions', async ({ page }) => {
    const version = { id: 'version-1', version_label: 'v1.0', status: 'validated', is_current: false, created_by: user.id, last_material_modified_by: 'another-user' }
    await mockBackend(page)
    await page.route('**/v1/models/model-1/versions', route => route.fulfill({ json: { versions: [version] } }))
    await page.route('**/v1/models/model-1', route => route.fulfill({ json: {
      id: 'model-1',
      name: 'MYGA Model',
      product_code: 'MYGA',
      status: 'draft',
      description: 'A review model for guaranteed accumulation products.',
      owner: { full_name: 'M3 Reviewer' },
      current_version: version,
    } }))
    await page.goto('/')
    await page.getByRole('button', { name: 'Models', exact: true }).click()
    await page.getByRole('button', { name: 'Open model' }).click()
    await expect(page.getByRole('button', { name: 'Approve' })).toBeDisabled()
    await expect(page.getByRole('button', { name: 'Approve' })).toHaveAttribute('title', /Segregation of duties/)
    await expect(page.getByRole('button', { name: 'Publish' })).toBeDisabled()
    await expect(page.getByRole('button', { name: 'Publish' })).toHaveAttribute('title', /Segregation of duties/)
    await expect(page.getByText(/Four-Eyes control:/)).toBeVisible()
  })

  test('Product Catalog creates products and supports mapping list, create, and delete', async ({ page }) => {
    const products = [{ id: 'product-1', project_id: project.id, code: 'FIA-CAP10', name: 'FIA 10% Cap', product_type: 'FIA', status: 'active', configuration: {}, created_at: '2026-11-01T00:00:00Z', updated_at: '2026-11-01T00:00:00Z' }]
    const mappings = [{ id: 'mapping-1', product_id: 'product-1', source_system: 'Policy Admin', source_product_code: 'PLAN-A', effective_from: '2026-01-01', effective_to: null, mapping_data: { plan: 'FIA-CAP10' }, created_at: '2026-11-01T00:00:00Z' }]
    let createdProduct: Record<string, unknown> | null = null
    let createdMapping: Record<string, unknown> | null = null
    await mockBackend(page)
    await page.route('**/v1/products/**', async route => {
      const { pathname } = new URL(route.request().url())
      const method = route.request().method()
      if (pathname === '/v1/products/' && method === 'GET') return route.fulfill({ json: { products, total: products.length, limit: 500, offset: 0 } })
      if (pathname === '/v1/products/' && method === 'POST') {
        createdProduct = route.request().postDataJSON() as Record<string, unknown>
        const product = { id: 'product-2', project_id: project.id, ...createdProduct, created_at: '2026-11-06T00:00:00Z', updated_at: '2026-11-06T00:00:00Z' }
        products.push(product as typeof products[number])
        return route.fulfill({ status: 201, json: product })
      }
      if (pathname === '/v1/products/product-1/mappings' && method === 'GET') return route.fulfill({ json: mappings })
      if (pathname === '/v1/products/product-1/mappings' && method === 'POST') {
        createdMapping = route.request().postDataJSON() as Record<string, unknown>
        const mapping = { id: 'mapping-2', product_id: 'product-1', ...createdMapping }
        mappings.push(mapping as typeof mappings[number])
        return route.fulfill({ status: 201, json: mapping })
      }
      if (pathname === '/v1/products/product-1/mappings/mapping-1' && method === 'DELETE') {
        mappings.splice(0, 1)
        return route.fulfill({ status: 204 })
      }
      if (/^\/v1\/products\/product-[^/]+\/mappings$/.test(pathname) && method === 'GET') return route.fulfill({ json: [] })
      return route.fallback()
    })
    page.on('dialog', dialog => dialog.accept())
    await page.goto('/')
    await page.getByRole('button', { name: 'Models', exact: true }).click()
    await page.getByRole('button', { name: 'Product catalog' }).click()
    await expect(page.getByRole('heading', { name: 'Product Catalog & Mappings' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'FIA 10% Cap', exact: true })).toBeVisible()
    await expect(page.getByText('PLAN-A', { exact: true })).toBeVisible()

    await page.getByRole('button', { name: 'Delete Policy Admin mapping PLAN-A' }).click()
    await expect(page.getByText('PLAN-A', { exact: true })).toHaveCount(0)
    await page.getByLabel('Source system').fill('Policy Admin')
    await page.getByLabel('Source product code').fill('PLAN-B')
    await page.getByLabel('Effective from').fill('2026-01-01')
    await page.getByLabel('Mapping data (JSON object)').fill('{"plan":"FIA-CAP10"}')
    await page.getByRole('button', { name: 'Create mapping' }).click()
    await expect(page.getByText('PLAN-B', { exact: true })).toBeVisible()
    expect(createdMapping).toMatchObject({ source_system: 'Policy Admin', source_product_code: 'PLAN-B', effective_from: '2026-01-01', mapping_data: { plan: 'FIA-CAP10' } })

    await page.getByRole('button', { name: 'Add product' }).click()
    await page.getByRole('textbox', { name: 'Product code', exact: true }).fill('RILA-BUF10')
    await page.getByLabel('Product name').fill('RILA 10% Buffer')
    await page.getByLabel('Product type').selectOption('RILA')
    await page.getByRole('button', { name: 'Create product', exact: true }).click()
    await expect(page.getByRole('button', { name: /RILA 10% Buffer active RILA-BUF10 · RILA/ })).toHaveAttribute('aria-pressed', 'true')
    expect(createdProduct).toMatchObject({ project_id: project.id, code: 'RILA-BUF10', name: 'RILA 10% Buffer', product_type: 'RILA', status: 'active', configuration: {} })
  })

  test('scenario generator controls disclose unavailable backend authoring', async ({ page }) => {
    await mockBackend(page, 'FAIL', 'NOT_VERIFIABLE', { products: ['SPIA', 'MYGA', 'FIA', 'RILA'] })
    await page.goto('/')
    await page.getByRole('button', { name: 'Scenarios', exact: true }).click()
    await expect(page.getByRole('button', { name: 'Generation unavailable' })).toBeDisabled()
    await expect(page.getByText('The reviewed public API supports listing and comparing saved scenarios', { exact: false })).toBeVisible()

    await page.getByRole('button', { name: 'Browse illustrative generator references' }).click()
    await expect(page.getByText('Illustrative UI references only.', { exact: false })).toBeVisible()
    await expect(page.getByText('Backend-managed generators')).toBeVisible()
    await expect(page.getByText('Validated generators')).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'New generator unavailable' })).toBeDisabled()
    await expect(page.getByRole('button', { name: 'Economic base Standard assumptions' })).toBeDisabled()
  })

  test('Reports screen distinguishes run CSV exports from blocked M5 workflows', async ({ page }) => {
    await mockBackend(page)
    await page.goto('/')
    await page.getByRole('button', { name: 'Reports', exact: true }).click()
    await expect(page.getByRole('note')).toContainText('Governed report publication, rollforwards, derived datasets, and valuation runs require public backend workflows')
    await expect(page.getByRole('button', { name: 'Report definition unavailable' })).toBeDisabled()
  })

  test('Input Library loads, searches, and status-filters backend project mappings', async ({ page }) => {
    await mockBackend(page)
    await page.route('**/v1/projects/**', async route => {
      const path = new URL(route.request().url()).pathname
      if (path === `/v1/projects/${project.id}/inputs`) {
        return route.fulfill({ json: { inputs: [{ id: 'inforce-1', name: 'MYGA inforce', category: 'liability_inforce', status: 'validated', record_count: 2 }], total: 1, summary: { total: 1, validated: 1, needs_review: 0, mapping_count: 2 }, categories: [] } })
      }
      if (path === `/v1/projects/${project.id}/input-mappings`) {
        return route.fulfill({
          json: {
            mappings: [
              { source_field: 'issue_age', target_variable: 'attained_age', transformation: 'issue_age + completed policy years', status: 'validated', inforce_file_id: 'inforce-1' },
              { source_field: 'policy_number', target_variable: 'policy_id', transformation: 'Direct (text)', status: 'needs_review', inforce_file_id: 'inforce-1' },
            ],
            total: 2,
          },
        })
      }
      if (path === `/v1/projects/${project.id}/validation-issues`) return route.fulfill({ json: { issues: [], total: 0 } })
      return route.fallback()
    })
    await page.goto('/')
    await page.getByRole('button', { name: 'Inputs', exact: true }).click()
    await page.getByRole('button', { name: 'Mappings', exact: true }).click()

    const mappingRegion = page.getByRole('region', { name: 'Project input mappings' })
    await expect(mappingRegion.getByRole('row')).toHaveCount(3)
    await expect(mappingRegion.getByRole('cell', { name: 'attained_age' })).toBeVisible()
    await page.getByLabel('Search inputs').fill('policy_number')
    await expect(mappingRegion.getByRole('row')).toHaveCount(2)
    await expect(mappingRegion.getByRole('cell', { name: 'policy_number' })).toBeVisible()
    await expect(mappingRegion.getByRole('cell', { name: 'issue_age' })).toHaveCount(0)

    await page.getByLabel('Search inputs').fill('')
    await page.getByRole('button', { name: /Filters/ }).click()
    await page.getByLabel('Status').selectOption('needs_review')
    await expect(mappingRegion.getByRole('row')).toHaveCount(2)
    await expect(mappingRegion.getByRole('cell', { name: 'policy_number' })).toBeVisible()
    await expect(mappingRegion.getByRole('cell', { name: 'issue_age' })).toHaveCount(0)
  })

  test('Data Manager exposes FIA/RILA inforce and factor templates', async ({ page }) => {
    await mockBackend(page, 'FAIL', 'NOT_VERIFIABLE', { products: ['SPIA', 'MYGA', 'FIA', 'RILA'] })
    await page.goto('/')
    await page.locator('button.nav-item').filter({ hasText: 'Data Manager' }).click()
    await expect(page.getByRole('heading', { name: 'Data Manager', exact: true })).toBeVisible()

    await page.getByLabel('Product context').selectOption('FIA')
    await expect(page.getByText('FIA strategies are ptp or spread', { exact: false })).toBeVisible()
    const inforceDownload = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Download FIA CSV template' }).click()
    expect((await inforceDownload).suggestedFilename()).toBe('fia-inforce-template.csv')

    await page.getByRole('option', { name: /Factor table/ }).click()
    await page.getByLabel('Product context').selectOption('RILA')
    await expect(page.getByText('RILA_INDEX_PATHS columns')).toBeVisible()
    const factorDownload = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Download factor CSV template' }).click()
    expect((await factorDownload).suggestedFilename()).toBe('rila_index_paths-template.csv')
  })

  test('read-only roles do not receive data-import controls', async ({ page }) => {
    await mockBackend(page, 'FAIL', 'NOT_VERIFIABLE', { roles: ['read_only'] })
    await page.goto('/')
    await page.getByRole('button', { name: 'Data Manager', exact: true }).click()
    await expect(page.getByText('Upload and commit actions require admin, actuary, or model_developer access.')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Start import session' })).toHaveCount(0)
  })

  test('Run Set dialog has an accessible name, traps keyboard focus, and closes with Escape', async ({ page }) => {
    await mockBackend(page)
    await page.route(`**/v1/projects/${project.id}/projection-sets`, route => route.fulfill({
      json: {
        projection_sets: [{
          id: 'projection-set-1',
          project_id: project.id,
          name: 'Accessible projection set',
          status: 'validated',
          version_label: 'v1',
          valuation_date: '2026-01-01',
          horizon_months: 12,
          model_version: { product_code: 'MYGA', model_name: 'MYGA Model', version_label: 'v1.0' },
          scenarios: [{ id: 'scenario-1', name: 'Base', status: 'validated' }],
          validation: { status: 'validated', checks: [] },
          counts: { input_count: 1, formula_count: 1, policy_count: 1 },
        }],
      },
    }))
    await page.goto('/')
    await page.getByRole('button', { name: 'Projections', exact: true }).click()
    await expectNoAccessibilityViolations(page, 'body')
    const openDialog = page.getByRole('button', { name: /Create Run Set/ })
    await openDialog.click()

    const dialog = page.getByRole('dialog', { name: 'Create Run Set' })
    await expect(dialog).toBeVisible()
    await expectNoAccessibilityViolations(page, '.run-set-dialog')
    const closeButton = dialog.getByRole('button', { name: 'Close Run Set dialog' })
    await expect(closeButton).toBeFocused()
    await page.keyboard.press('Shift+Tab')
    await expect(dialog.getByRole('button', { name: 'Run preflight' })).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(closeButton).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
    await expect(openDialog).toBeFocused()
  })

  test('Admin audit filters are labelled and send their filter parameters to the API', async ({ page }) => {
    const auditRequests: string[] = []
    await mockBackend(page)
    await page.route('**/v1/projects/project-m3', route => route.fulfill({ json: project }))
    await page.route('**/v1/projects/project-m3/members', route => route.fulfill({ json: { members: [], total: 0 } }))
    await page.route('**/v1/users/', route => route.fulfill({ json: { users: [user], total: 1 } }))
    await page.route('**/v1/audit-logs/**', async route => {
      const url = new URL(route.request().url())
      auditRequests.push(url.search)
      const entityType = url.searchParams.get('entity_type')
      const actorId = url.searchParams.get('actor_user_id')
      const entries = [{
        id: 1,
        actor_user_id: user.id,
        action: 'model_version.approved',
        entity_type: 'model_version',
        entity_id: 'version-1',
        before_state: null,
        after_state: { status: 'approved' },
        context: null,
        created_at: '2026-11-06T12:00:00Z',
      }].filter(entry => (!entityType || entry.entity_type === entityType) && (!actorId || entry.actor_user_id === actorId))
      return route.fulfill({ json: { entries, total: entries.length, limit: 10, offset: Number(url.searchParams.get('offset') ?? 0) } })
    })
    await page.goto('/')
    await page.getByRole('button', { name: 'Admin / Settings', exact: true }).click()
    await page.getByRole('button', { name: 'View audit history' }).first().click()
    await expect(page.getByRole('heading', { name: 'Audit history', exact: true })).toBeVisible()
    await expect(page.getByLabel('Entity type')).toBeVisible()
    await expect(page.getByLabel('Actor user ID')).toBeVisible()
    await expectNoAccessibilityViolations(page, '.admin-audit-detail')

    await page.getByLabel('Entity type').fill('model_version')
    await expect.poll(() => auditRequests.some(query => query.includes('entity_type=model_version'))).toBe(true)
    await page.getByLabel('Actor user ID').fill(user.id)
    await expect.poll(() => auditRequests.some(query => query.includes(`actor_user_id=${user.id}`))).toBe(true)
    await expect(page.getByText('model_version.approved').first()).toBeVisible()
  })

  test('an expired session on the Admin members request returns to sign in with an explanation', async ({ page }) => {
    await mockBackend(page)
    await page.route('**/v1/projects/project-m3/members', route => route.fulfill({
      status: 401,
      json: { error: { code: 'UNAUTHORIZED', message: 'Could not validate credentials.' } },
    }))
    await page.goto('/')
    await page.getByRole('button', { name: 'Admin / Settings', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'Sign in to MentorAMP' })).toBeVisible()
    await expect(page.getByText('Your session expired or is no longer valid. Sign in again to continue.')).toBeVisible()
    await expect(page.getByText(/Could not load members/)).toHaveCount(0)
    await expect.poll(() => page.evaluate(() => sessionStorage.getItem('mentor-amp-access-token'))).toBeNull()
  })

  test('Data Manager flags FIA preview conservation and strategy issues without replacing backend validation', async ({ page }) => {
    await mockBackend(page, 'FAIL', 'NOT_VERIFIABLE', { products: ['SPIA', 'MYGA', 'FIA', 'RILA'] })
    const previewColumns = [
      'policy_id', 'product_type', 'issue_date', 'issue_age', 'gender', 'premium', 'account_value', 'fixed_av',
      'segment_1_base', 'segment_1_initial_value', 'segment_1_strategy', 'segment_1_index_code', 'segment_1_term_months',
      'segment_1_cap', 'segment_1_downside_rate', 'segment_1_start_index',
      'segment_2_base', 'segment_2_initial_value', 'segment_2_strategy', 'segment_2_index_code', 'segment_2_term_months',
      'segment_2_cap', 'segment_2_downside_rate', 'segment_2_start_index',
    ]
    const previewRow: Record<string, string | number> = Object.fromEntries(previewColumns.map(column => [column, '1']))
    Object.assign(previewRow, {
      product_type: 'FIA',
      account_value: 100,
      fixed_av: 10,
      segment_1_initial_value: 45,
      segment_1_strategy: 'ptp',
      segment_1_index_code: 'SP500',
      segment_1_term_months: 12,
      segment_1_start_index: 100,
      segment_2_initial_value: 40,
      segment_2_strategy: 'buffer',
      segment_2_index_code: 'UNKNOWN',
      segment_2_term_months: 0,
      segment_2_start_index: 100,
    })
    const conservedPreviewRow = {
      ...previewRow,
      account_value: 100.0000005,
      segment_2_initial_value: 45.0000005,
      segment_2_strategy: 'spread',
      segment_2_index_code: 'RUSSELL2000',
      segment_2_term_months: 12,
    }
    await page.route('**/v1/import-sessions**', async route => {
      const request = route.request()
      const url = new URL(request.url())
      if (request.method() === 'POST' && url.pathname === '/v1/import-sessions') {
        return route.fulfill({ status: 201, json: { id: 'fia-preview-session', category: 'liability_inforce', name: 'FIA Preview Check', status: 'created', file_name: 'fia.csv', original_filename: 'fia.csv' } })
      }
      if (request.method() === 'GET' && url.pathname === '/v1/import-sessions/fia-preview-session/preview') {
        return route.fulfill({ json: { columns: previewColumns, rows: [previewRow, conservedPreviewRow], total_rows: 2, mapping: Object.fromEntries(previewColumns.map(column => [column, column])) } })
      }
      return route.fallback()
    })
    await page.goto('/')
    await page.locator('button.nav-item').filter({ hasText: 'Data Manager' }).click()
    await page.getByLabel('Dataset name').fill('FIA Preview Check')
    await page.getByLabel('Product context').selectOption('FIA')
    await page.getByRole('button', { name: 'Start import session' }).click()

    const checks = page.getByRole('region', { name: 'FIA preview checks' })
    await expect(checks).toBeVisible()
    await expect(checks).toContainText('Preview row 1 · account_value')
    await expect(checks).toContainText('Allocation does not conserve')
    await expect(checks).toContainText('segment_2_strategy')
    await expect(checks).toContainText('Allowed FIA strategies: ptp, spread')
    await expect(checks).toContainText('segment_2_index_code')
    await expect(checks).toContainText('Allowed index codes: SP500, RUSSELL2000')
    await expect(checks).toContainText('segment_2_term_months')
    await expect(checks).not.toContainText('Preview row 2 · account_value')
    await expect(checks).toContainText('backend validation remains authoritative')
  })

  test('Data Manager applies RILA-specific strategy rules to preview rows', async ({ page }) => {
    await mockBackend(page, 'FAIL', 'NOT_VERIFIABLE', { products: ['SPIA', 'MYGA', 'FIA', 'RILA'] })
    await page.route('**/v1/import-sessions**', async route => {
      const request = route.request()
      const url = new URL(request.url())
      if (request.method() === 'POST' && url.pathname === '/v1/import-sessions') {
        return route.fulfill({ status: 201, json: { id: 'rila-preview-session', category: 'liability_inforce', name: 'RILA Preview Check', status: 'created', file_name: 'rila.csv', original_filename: 'rila.csv' } })
      }
      if (request.method() === 'GET' && url.pathname === '/v1/import-sessions/rila-preview-session/preview') {
        return route.fulfill({ json: { columns: ['segment_1_strategy'], rows: [{ segment_1_strategy: 'ptp' }], total_rows: 1, mapping: { segment_1_strategy: 'segment_1_strategy' } } })
      }
      return route.fallback()
    })
    await page.goto('/')
    await page.locator('button.nav-item').filter({ hasText: 'Data Manager' }).click()
    await page.getByLabel('Dataset name').fill('RILA Preview Check')
    await page.getByLabel('Product context').selectOption('RILA')
    await page.getByRole('button', { name: 'Start import session' }).click()

    const checks = page.getByRole('region', { name: 'RILA preview checks' })
    await expect(checks).toContainText('Preview row 1 · segment_1_strategy')
    await expect(checks).toContainText('Allowed RILA strategies: buffer, floor')
  })

  test('Data Manager checks SPIA required values and payout fields in preview rows', async ({ page }) => {
    await mockBackend(page, 'FAIL', 'NOT_VERIFIABLE', { products: ['SPIA', 'MYGA', 'FIA', 'RILA'] })
    await page.route('**/v1/import-sessions**', async route => {
      const request = route.request()
      const url = new URL(request.url())
      if (request.method() === 'POST' && url.pathname === '/v1/import-sessions') {
        return route.fulfill({ status: 201, json: { id: 'spia-preview-session', category: 'liability_inforce', name: 'SPIA Preview Check', status: 'created' } })
      }
      if (request.method() === 'GET' && url.pathname === '/v1/import-sessions/spia-preview-session/preview') {
        return route.fulfill({
          json: {
            columns: ['policy_id', 'product_type', 'issue_date', 'issue_age', 'gender', 'premium', 'annual_payout', 'payout_freq'],
            rows: [{ policy_id: 'P1', product_type: 'MYGA', issue_date: '2026-02-30', issue_age: 121, gender: 'X', premium: -1, annual_payout: 0, payout_freq: 0 }],
            total_rows: 1,
          },
        })
      }
      return route.fallback()
    })
    await page.goto('/')
    await page.locator('button.nav-item').filter({ hasText: 'Data Manager' }).click()
    await page.getByLabel('Dataset name').fill('SPIA Preview Check')
    await page.getByLabel('Product context').selectOption('SPIA')
    await page.getByRole('button', { name: 'Start import session' }).click()

    const checks = page.getByRole('region', { name: 'SPIA preview checks' })
    await expect(checks).toContainText('product_type')
    await expect(checks).toContainText('Product type must be SPIA')
    await expect(checks).toContainText('Issue date must be a valid date in YYYY-MM-DD format')
    await expect(checks).toContainText('Issue age must be a whole number from 0 to 120')
    await expect(checks).toContainText('Gender must be M or F')
    await expect(checks).toContainText('Premium must be non-negative')
    await expect(checks).toContainText('Annual payout must be positive')
    await expect(checks).toContainText('Payout frequency must be a positive whole number')
  })

  test('Data Manager checks MYGA account value and guarantee fields with credited-rate alias', async ({ page }) => {
    await mockBackend(page, 'FAIL', 'NOT_VERIFIABLE', { products: ['SPIA', 'MYGA', 'FIA', 'RILA'] })
    await page.route('**/v1/import-sessions**', async route => {
      const request = route.request()
      const url = new URL(request.url())
      if (request.method() === 'POST' && url.pathname === '/v1/import-sessions') {
        return route.fulfill({ status: 201, json: { id: 'myga-preview-session', category: 'liability_inforce', name: 'MYGA Preview Check', status: 'created' } })
      }
      if (request.method() === 'GET' && url.pathname === '/v1/import-sessions/myga-preview-session/preview') {
        return route.fulfill({
          json: {
            columns: ['policy_id', 'product_type', 'issue_date', 'issue_age', 'gender', 'premium', 'account_value', 'credited_rate', 'guarantee_period_years'],
            rows: [{ policy_id: 'M1', product_type: 'MYGA', issue_date: '2026-01-15', issue_age: 65, gender: 'F', premium: 10000, account_value: 0, credited_rate: 'not-a-rate', guarantee_period_years: 2.5 }],
            total_rows: 1,
            mapping: { credited_rate: 'declared_rate' },
          },
        })
      }
      return route.fallback()
    })
    await page.goto('/')
    await page.locator('button.nav-item').filter({ hasText: 'Data Manager' }).click()
    await page.getByLabel('Dataset name').fill('MYGA Preview Check')
    await page.getByLabel('Product context').selectOption('MYGA')
    await page.getByRole('button', { name: 'Start import session' }).click()

    const checks = page.getByRole('region', { name: 'MYGA preview checks' })
    await expect(checks).toContainText('Account value must be a number greater than zero')
    await expect(checks).toContainText('Credited rate must be a number')
    await expect(checks).toContainText('Guarantee period must be a positive whole number of years')
    await expect(checks).not.toContainText('Required destination columns are not mapped: credited_rate')
  })

  test('Formula Studio validates, previews, runs governed tests, and visualizes feedback dependencies', async ({ page }) => {
    const requests: { path: string; body: Record<string, unknown> }[] = []
    await mockBackend(page)
    page.on('request', request => {
      if (request.method() === 'POST' && request.url().includes('/formulas/')) {
        try { requests.push({ path: new URL(request.url()).pathname, body: request.postDataJSON() as Record<string, unknown> }) } catch { /* multipart or empty request */ }
      }
    })
    await page.goto('/models/model-1/versions/version-1/formulas')
    await expect(page.getByRole('heading', { name: 'Formula Studio', level: 2 })).toBeVisible()
    await page.getByRole('button', { name: /Reserve Roll-forward/ }).click()
    await expect(page.getByRole('heading', { name: 'Formula tests' })).toBeVisible()
    await expect(page.getByRole('cell', { name: 'Not run' })).toBeVisible()
    await page.getByRole('button', { name: 'Run all tests' }).click()
    await expect(page.getByText('All tests passed')).toBeVisible()
    await page.getByRole('button', { name: 'Edit formula' }).click()
    await expect(page.getByText('Expression valid')).toBeVisible()
    await expect(page.getByText('Result: 1150')).toBeVisible()
    await expect(page.getByText('balance · t−1')).toBeVisible()
    await page.getByRole('button', { name: 'Cancel' }).click()
    await page.getByRole('button', { name: 'Dependency graph' }).click()
    await expect(page.getByRole('dialog', { name: 'Model version dependency graph' })).toBeVisible()
    await expect(page.getByText('t−1 → t')).toBeVisible()
    await expect(page.getByText('Same-step dependency (t)')).toBeVisible()
    expect(requests.some(item => item.path === '/v1/formulas/validate-expression' && item.body.model_version_id === 'version-1')).toBeTruthy()
    expect(requests.some(item => item.path === '/v1/formulas/validate-expression' && item.body.expression_text === formula.expression_text && item.body.output_variable === formula.output_variable)).toBeTruthy()
    expect(requests.some(item => item.path === '/v1/formulas/preview')).toBeTruthy()
  })

  test('Formula Studio retains and selects a newly created formula after refreshing groups', async ({ page }) => {
    const requests: { path: string; body: Record<string, unknown> }[] = []
    await mockBackend(page)
    page.on('request', request => {
      if (request.method() === 'POST' && request.url().endsWith('/v1/model-versions/version-1/formulas')) {
        requests.push({ path: new URL(request.url()).pathname, body: request.postDataJSON() as Record<string, unknown> })
      }
    })
    await page.goto('/models/model-1/versions/version-1/formulas')
    await page.getByRole('button', { name: 'Create formula' }).click()
    await page.getByLabel('Formula name').fill('Visual check formula')
    await page.getByLabel('Output variable').fill('reserve')
    await page.getByLabel('Formula expression').fill('2 + 3')
    await page.getByLabel('Governed test cases (JSON)').fill('[{"name":"constant check","inputs":{},"prior_inputs":{},"expected_output":5,"abs_tol":0}]')
    await expect(page.getByText('Expression valid')).toBeVisible()
    await page.getByRole('button', { name: 'Create formula', exact: true }).last().click()
    await expect(page.getByRole('heading', { name: 'Visual check formula' })).toBeVisible()
    await page.getByRole('button', { name: 'Run all tests' }).click()
    await expect(page.getByText('All tests passed')).toBeVisible()
    expect(requests).toHaveLength(1)
    expect(requests[0].body).toMatchObject({ name: 'Visual check formula', output_variable: 'reserve', expression_text: '2 + 3' })
  })

  test('Formula Studio groups the live FIA catalog and shows formula lineage with DSL function helpers', async ({ page }) => {
    const portfolioNames = ['account_value_open', 'account_value_close', 'total_account_value_close', 'fixed_av_close', 'cash_surrender_value', 'death_benefit', 'gross_withdrawal', 'fee', 'interest_credited', 'net_cash_flow', 'option_budget']
    const segmentFields = ['base_close', 'interim_val', 'elapsed_close', 'start_close', 'matured_close', 'sweep', 'credited_rate']
    const catalogVariables = [
      ...portfolioNames.map(variable_name => ({ variable_name, display_name: variable_name.replaceAll('_', ' '), kind: 'output', data_type: 'number' })),
      ...['segment_1', 'segment_2'].flatMap(segment => segmentFields.map(field => ({ variable_name: `${segment}_${field}`, display_name: `${segment} ${field}`, kind: 'output', data_type: 'number' }))),
    ]
    await mockBackend(page, 'FAIL', 'NOT_VERIFIABLE', { products: ['SPIA', 'MYGA', 'FIA', 'RILA'] })
    await page.route('**/v1/projects/project-m3/models', route => route.fulfill({ json: { models: [{ id: 'model-1', name: 'FIA Model', product_code: 'FIA', current_version: { id: 'version-1', version_label: 'v1.0', status: 'draft' } }] } }))
    await page.route('**/v1/model-versions/version-1/variables', route => route.fulfill({ json: { model_version_id: 'version-1', variables: catalogVariables, total: catalogVariables.length } }))
    await page.route('**/v1/model-versions/version-1/published-outputs', route => route.fulfill({ json: { outputs: catalogVariables.map(variable => ({ variable_name: variable.variable_name, display_name: variable.display_name })) } }))
    await page.route('**/v1/model-versions/version-1/dependency-analysis**', route => route.fulfill({ json: { model_version_id: 'version-1', variable: 'reserve', execution_order: ['deposit', 'reserve', 'total_reserve'], same_step_dependencies: ['deposit'], prior_dependencies: ['balance'], upstream_dependencies: ['deposit', 'balance'], downstream_impacted: ['total_reserve'] } }))
    await page.goto('/models/model-1/versions/version-1/formulas')
    const catalog = page.getByRole('region', { name: 'Model version variable catalog' })
    await expect(catalog.getByRole('heading', { name: 'FIA variable catalog' })).toBeVisible()
    await expect(catalog.getByRole('heading', { name: 'Portfolio variables' }).locator('..')).toContainText('11')
    await expect(catalog.getByRole('heading', { name: 'Indexed segment variables' }).locator('..')).toContainText('14')

    await page.getByRole('button', { name: /Reserve Roll-forward/ }).click()
    const lineage = page.getByRole('region', { name: 'Formula dependency lineage' })
    await expect(lineage).toContainText('Upstream variables: deposit, balance')
    await expect(lineage).toContainText('Downstream formulas: total_reserve')
    await expect(lineage).toContainText('Execution position: 2 of 3')

    await page.getByRole('button', { name: 'Create formula' }).click()
    await page.getByText('Insert allowed function').click()
    await page.getByRole('button', { name: 'clamp()' }).click()
    await expect(page.getByLabel('Formula expression')).toHaveValue('clamp(')
  })

  test('benchmark upload enforces the row limit and lists uploaded data', async ({ page }) => {
    await mockBackend(page)
    await page.goto(`/projects/${project.id}/benchmarks`)
    await expect(page.getByRole('heading', { name: 'Expected Results Benchmarks', level: 2 })).toBeVisible()
    await page.getByRole('button', { name: 'Upload benchmark' }).click()
    const csvRows = `policy_id,projection_month,reserve\n${Array.from({ length: 50_001 }, (_, index) => `P-${index},1,100`).join('\n')}`
    await page.getByLabel('Benchmark CSV or JSON file').setInputFiles({ name: 'too-many.csv', mimeType: 'text/csv', buffer: Buffer.from(csvRows) })
    await expect(page.getByRole('alert')).toContainText('maximum is 50,000')
    const overLimit = Buffer.alloc(10 * 1024 * 1024 + 1, 32)
    Buffer.from('policy_id,projection_month,reserve\n').copy(overLimit)
    await page.getByLabel('Benchmark CSV or JSON file').setInputFiles({ name: 'too-large.csv', mimeType: 'text/csv', buffer: overLimit })
    await expect(page.getByRole('alert')).toContainText('exceeds the 10 MB')
    const atLimit = Buffer.alloc(10 * 1024 * 1024, 32)
    Buffer.from('policy_id,projection_month,reserve\n').copy(atLimit)
    await page.getByLabel('Benchmark CSV or JSON file').setInputFiles({ name: 'at-limit.csv', mimeType: 'text/csv', buffer: atLimit })
    await expect(page.getByText('at-limit.csv')).toBeVisible()
    await page.getByLabel('Benchmark CSV or JSON file').setInputFiles({ name: 'reference.csv', mimeType: 'text/csv', buffer: Buffer.from('policy_id,projection_month,reserve\nPOL-1,1,1150\n') })
    await page.getByLabel('Benchmark name').fill('MYGA Reference')
    const uploadRequest = page.waitForRequest(request => request.method() === 'POST' && request.url().endsWith(`/v1/projects/${project.id}/expected-results`))
    await page.getByRole('button', { name: 'Upload benchmark', exact: true }).last().click()
    const upload = await uploadRequest
    expect(upload.postData()).toContain('MYGA Reference')
    expect(upload.postData()).toContain('timing_convention')
    await expect(page.getByRole('status')).toContainText('Uploaded Reference MYGA')
    await expect(page.locator('.m3-table tbody tr').filter({ hasText: 'Uploaded Reference MYGA' })).toBeVisible()
    await page.getByRole('button', { name: 'View data' }).last().click()
    await expect(page.getByRole('dialog', { name: 'Uploaded Reference MYGA' })).toBeVisible()
    await expect(page.getByRole('cell', { name: 'POL-1' })).toBeVisible()
  })

  test('benchmark approval updates lifecycle status for an independent reviewer', async ({ page }) => {
    const approvalRequest = page.waitForRequest(request => request.method() === 'POST' && request.url().endsWith(`/v1/expected-results/${benchmark.id}/approve`))
    await mockBackend(page)
    await page.goto(`/projects/${project.id}/benchmarks`)
    const targetRow = page.locator('.m3-table tbody tr').filter({ has: page.getByText('Reference MYGA', { exact: true }) }).first()
    await targetRow.getByRole('button', { name: 'Approve Reference MYGA' }).click()
    await approvalRequest
    await expect(targetRow.locator('.m3-status-pill')).toHaveText('approved')
    await expect(page.getByRole('status')).toContainText('Approved Reference MYGA')
  })

  test('model developers can approve expected results through registry-write permission', async ({ page }) => {
    await mockBackend(page, 'FAIL', 'NOT_VERIFIABLE', { roles: ['model_developer'] })
    await page.goto(`/projects/${project.id}/benchmarks`)
    const targetRow = page.locator('.m3-table tbody tr').filter({ has: page.getByText('Reference MYGA', { exact: true }) }).first()
    await targetRow.getByRole('button', { name: 'Approve Reference MYGA' }).click()
    await expect(targetRow.locator('.m3-status-pill')).toHaveText('approved')
  })

  test('benchmark creator cannot self-approve under the four-eyes rule', async ({ page }) => {
    let approvalRequests = 0
    await mockBackend(page, 'FAIL', 'NOT_VERIFIABLE', { userId: 'creator-1' })
    page.on('request', request => {
      if (request.method() === 'POST' && request.url().endsWith(`/v1/expected-results/${benchmark.id}/approve`)) approvalRequests += 1
    })
    await page.goto(`/projects/${project.id}/benchmarks`)
    const targetRow = page.locator('.m3-table tbody tr').filter({ has: page.getByText('Reference MYGA', { exact: true }) }).first()
    await expect(targetRow.getByRole('button', { name: 'Approve Reference MYGA' })).toBeDisabled()
    await expect(targetRow.getByText('Creator cannot self-approve')).toBeVisible()
    expect(approvalRequests).toBe(0)
  })

  test('benchmark governance errors preserve the backend message', async ({ page }) => {
    await mockBackend(page, 'FAIL', 'NOT_VERIFIABLE', {
      governanceError: { code: 'EXPECTED_RESULTS_APPROVE_FORBIDDEN', message: 'Approval permission is required for this benchmark.' },
    })
    await page.goto(`/projects/${project.id}/benchmarks`)
    await page.getByRole('button', { name: 'Approve Reference MYGA', exact: true }).click()
    await expect(page.getByRole('alert')).toContainText('Approval permission is required for this benchmark.')
    await expect(page.getByRole('alert')).not.toContainText('You do not have permission')
  })

  test('benchmark can be superseded by a same-project, same-product successor', async ({ page }) => {
    const supersedeRequest = page.waitForRequest(request => request.method() === 'POST' && request.url().endsWith(`/v1/expected-results/${benchmark.id}/supersede`))
    await mockBackend(page)
    await page.goto(`/projects/${project.id}/benchmarks`)
    await page.getByRole('button', { name: 'Supersede Reference MYGA' }).first().click()
    await expect(page.getByRole('dialog', { name: 'Supersede Reference MYGA' })).toBeVisible()
    await page.getByLabel('Replacement benchmark').selectOption(successorBenchmark.id)
    await page.getByRole('button', { name: 'Confirm supersede' }).click()
    const request = await supersedeRequest
    expect(request.postDataJSON()).toEqual({ superseded_by_id: successorBenchmark.id })
    const targetRow = page.locator('.m3-table tbody tr').filter({ has: page.getByText('Reference MYGA', { exact: true }) }).first()
    await expect(targetRow.locator('.m3-status-pill')).toHaveText('superseded')
    await expect(page.getByRole('status')).toContainText('Superseded Reference MYGA')
  })

  test('benchmark routes surface project-scoped backend errors', async ({ page }) => {
    await mockBackend(page)
    await page.goto('/projects/project-outside-workspace/benchmarks')
    await expect(page.getByRole('alert')).toContainText('Unmocked M3 test request')
    await expect(page.getByRole('alert')).toContainText('/v1/projects/project-outside-workspace/expected-results')
  })

  test('failed reconciliation displays differences and enforces exception disposition', async ({ page }) => {
    await mockBackend(page, 'FAIL', 'NOT_VERIFIABLE')
    await page.goto('/runs/run-1/reconciliation')
    await expect(page.getByRole('heading', { name: 'Run Reconciliation', level: 2 })).toBeVisible()
    await expect(page.getByText('Completed MYGA run')).toBeVisible()
    const reconciliationRequest = page.waitForRequest(request => request.method() === 'POST' && request.url().endsWith('/v1/runs/run-1/reconcile'))
    await page.getByRole('button', { name: 'Run reconciliation' }).click()
    const reconcile = await reconciliationRequest
    expect(reconcile.postDataJSON()).toMatchObject({ expected_result_set_id: benchmark.id, level: 'both', abs_tol: 0.01, rel_tol: 0.0001 })
    await expect(page.getByRole('heading', { name: 'FAIL', exact: true })).toBeVisible()
    await expect(page.locator('.m3-source-pill')).toHaveText('SOURCE NOT VERIFIABLE')
    await expect(page.getByRole('cell', { name: 'POL-1' })).toBeVisible()
    await expect(page.getByRole('cell', { name: 'scenario-1' })).toBeVisible()
    await expect(page.getByText('Base scenario (scenario-1)')).toBeVisible()
    await expect(page.getByText('Reference MYGA', { exact: true }).last()).toBeVisible()
    await expect(page.getByText('Failure count')).toBeVisible()
    await page.getByRole('button', { name: 'Review & sign off' }).first().click()
    const approve = page.locator('input[type="radio"][value="approved"]')
    await expect(approve).toBeDisabled()
    await expect(page.getByLabel('Approve with Exception')).toBeChecked()
    await page.getByLabel('Approve with Exception').check()
    await page.getByLabel(/Reviewer notes/).fill('Accepted timing variance for the reviewed benchmark.')
    await page.getByRole('button', { name: 'Submit disposition' }).click()
    await expect(page.getByText('Disposition saved to the audit history.')).toBeVisible()
    await expect(page.getByText('accepted timing variance', { exact: false })).toBeVisible()
  })

  test('PASS report renders successful source verification', async ({ page }) => {
    await mockBackend(page, 'PASS', 'PASS')
    await page.goto('/runs/run-1/reconciliation')
    await page.getByRole('button', { name: 'Run reconciliation' }).click()
    await expect(page.getByRole('heading', { name: 'PASS', exact: true })).toBeVisible()
    await expect(page.locator('.m3-source-pill')).toHaveText('SOURCE VERIFIED')
    await expect(page.locator('.m3-metric-card').filter({ hasText: 'Cells checked' })).toContainText('1')
    await expect(page.getByRole('row', { name: 'policy_month 1 0' })).toBeVisible()
    await expect(page.getByText('Base scenario (scenario-1)')).toBeVisible()
    await expect(page.getByText('Expected-result version')).toBeVisible()
    await expect(page.getByText('Relative tolerance', { exact: true }).last()).toBeVisible()
    await page.getByRole('button', { name: 'Review & sign off' }).first().click()
    await expect(page.locator('input[type="radio"][value="approved"]')).toBeEnabled()
    await page.getByRole('button', { name: 'Submit disposition' }).click()
    await expect(page.getByText('Disposition saved to the audit history.')).toBeVisible()
  })

  test('FAIL source verification is distinct and rejected dispositions are audited', async ({ page }) => {
    await mockBackend(page, 'FAIL', 'FAIL')
    await page.goto('/runs/run-1/reconciliation')
    await page.getByRole('button', { name: 'Run reconciliation' }).click()
    await expect(page.getByRole('heading', { name: 'FAIL', exact: true })).toBeVisible()
    await expect(page.locator('.m3-source-pill')).toHaveText('SOURCE MISMATCH')
    await page.getByRole('button', { name: 'Review & sign off' }).first().click()
    await page.getByLabel('Reject').check()
    await page.getByRole('button', { name: 'Submit disposition' }).click()
    await expect(page.getByText('Disposition saved to the audit history.')).toBeVisible()
    await expect(page.getByRole('listitem').getByText('rejected')).toBeVisible()
  })

  test('NOT_VERIFIABLE is distinct and requires an exception disposition', async ({ page }) => {
    await mockBackend(page, 'NOT_VERIFIABLE', 'NOT_VERIFIABLE')
    await page.goto('/runs/run-1/reconciliation')
    await page.getByRole('button', { name: 'Run reconciliation' }).click()
    await expect(page.getByRole('heading', { name: 'NOT_VERIFIABLE', exact: true })).toBeVisible()
    await expect(page.locator('.m3-report-banner')).toHaveClass(/is-not-verifiable/)
    await expect(page.locator('.m3-report-banner')).not.toHaveClass(/is-fail/)
    await expect(page.locator('.m3-source-pill')).toHaveText('SOURCE NOT VERIFIABLE')
    await expect(page.getByText('Reconciliation status')).toBeVisible()
    await page.getByRole('button', { name: 'Review & sign off' }).first().click()
    await expect(page.locator('input[type="radio"][value="approved"]')).toBeDisabled()
    await expect(page.getByLabel('Approve with Exception')).toBeChecked()
    await page.getByLabel(/Reviewer notes/).fill('Evidence not verifiable; exception reviewed.')
    await page.getByRole('button', { name: 'Submit disposition' }).click()
    await expect(page.getByText('Disposition saved to the audit history.')).toBeVisible()
    await expect(page.getByRole('listitem').getByText('approved_with_exception')).toBeVisible()
  })

  test('review actions are hidden from users without review roles', async ({ page }) => {
    await mockBackend(page, 'PASS', 'PASS', { roles: ['model_developer'] })
    await page.goto('/runs/run-1/reconciliation')
    await page.getByRole('button', { name: 'Run reconciliation' }).click()
    await expect(page.getByRole('heading', { name: 'PASS', exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Review & sign off' })).toHaveCount(0)
  })

  test('reconciliation blocks a run from a different active project', async ({ page }) => {
    await mockBackend(page, 'PASS', 'PASS', { runProjectId: 'project-other' })
    await page.goto('/runs/run-1/reconciliation')
    await expect(page.getByRole('alert')).toContainText('different project')
    await expect(page.getByRole('button', { name: 'Run reconciliation' })).toHaveCount(0)
  })
})
