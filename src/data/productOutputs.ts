import type { ApiProductCode, PublishedOutputAggregation } from '../types/mentoramp-api'

export type ProductOutputGroup = 'portfolio' | 'segment'

export type ProductOutput = {
  variable_name: string
  display_name: string
  unit: 'USD' | 'rate' | 'month' | 'index' | 'indicator'
  dimension: 'policy_month'
  aggregation: PublishedOutputAggregation
  group: ProductOutputGroup
  attribution_dimensions?: readonly ['segment_id', 'strategy_type', 'index_code']
}

const portfolioOutputDefinitions = [
  ['account_value_open', 'Account Value Open', 'USD', 'end_of_period'],
  ['account_value_close', 'Account Value Close', 'USD', 'end_of_period'],
  ['total_account_value_close', 'Total Account Value Close', 'USD', 'end_of_period'],
  ['fixed_av_close', 'Fixed Av Close', 'USD', 'end_of_period'],
  ['cash_surrender_value', 'Cash Surrender Value', 'USD', 'end_of_period'],
  ['death_benefit', 'Death Benefit', 'USD', 'end_of_period'],
  ['gross_withdrawal', 'Gross Withdrawal', 'USD', 'sum'],
  ['fee', 'Fee', 'USD', 'sum'],
  ['interest_credited', 'Interest Credited', 'USD', 'sum'],
  ['net_cash_flow', 'Net Cash Flow', 'USD', 'sum'],
  ['option_budget', 'Option Budget', 'rate', 'end_of_period'],
] as const

const segmentOutputDefinitions = [
  ['base_close', 'Base Close', 'USD'],
  ['interim_val', 'Interim Val', 'USD'],
  ['elapsed_close', 'Elapsed Close', 'month'],
  ['start_close', 'Start Close', 'index'],
  ['matured_close', 'Matured Close', 'indicator'],
  ['sweep', 'Sweep', 'USD'],
  ['credited_rate', 'Credited Rate', 'rate'],
] as const

const portfolioOutputs: ProductOutput[] = portfolioOutputDefinitions.map(([variable_name, display_name, unit, aggregation]) => ({
  variable_name,
  display_name,
  unit,
  dimension: 'policy_month',
  aggregation,
  group: 'portfolio',
}))

const segmentOutputs: ProductOutput[] = (['segment_1', 'segment_2'] as const).flatMap(segment =>
  segmentOutputDefinitions.map(([field, label, unit]) => ({
    variable_name: `${segment}_${field}`,
    display_name: `${segment === 'segment_1' ? 'Segment 1' : 'Segment 2'} ${label}`,
    unit,
    dimension: 'policy_month' as const,
    aggregation: 'end_of_period' as const,
    group: 'segment' as const,
    attribution_dimensions: ['segment_id', 'strategy_type', 'index_code'] as const,
  })),
)

const outputs = [...portfolioOutputs, ...segmentOutputs]

export const indexedProductOutputs: Record<'FIA' | 'RILA', readonly ProductOutput[]> = {
  FIA: outputs,
  RILA: outputs,
}

export function getProductOutputs(product: ApiProductCode): readonly ProductOutput[] {
  return product === 'FIA' || product === 'RILA' ? indexedProductOutputs[product] : []
}
