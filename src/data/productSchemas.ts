export type ProductCode = 'SPIA' | 'MYGA' | 'FIA' | 'RILA'

export type ProductSchema = {
  columns: readonly string[]
  requiredColumns: readonly string[]
  guidance: string
  allowedStrategies?: readonly string[]
  indexCodes?: readonly string[]
}

export type FactorTableSchema = {
  tableType: string
  keyColumns: readonly string[]
  valueColumn: string
}

export const inforceSchemas: Record<ProductCode, ProductSchema> = {
  SPIA: {
    columns: ['policy_id', 'product_type', 'issue_date', 'issue_age', 'gender', 'premium', 'annual_payout', 'payout_freq'],
    requiredColumns: ['policy_id', 'product_type', 'issue_date', 'issue_age', 'gender', 'premium', 'annual_payout'],
    guidance: 'Issue age must be 0–120, gender M or F, premium must be non-negative, and annual payout must be positive.',
  },
  MYGA: {
    columns: ['policy_id', 'product_type', 'issue_date', 'issue_age', 'gender', 'premium', 'account_value', 'credited_rate', 'guarantee_period_years', 'mva_factor', 'minimum_guaranteed_surrender_value'],
    requiredColumns: ['policy_id', 'product_type', 'issue_date', 'issue_age', 'gender', 'premium', 'account_value', 'credited_rate', 'guarantee_period_years'],
    guidance: 'Issue age must be 0–120. Include account_value (or av), credited_rate, and guarantee_period_years.',
  },
  FIA: {
    columns: ['policy_id', 'product_type', 'issue_date', 'issue_age', 'gender', 'premium', 'account_value', 'fixed_av', 'segment_1_base', 'segment_1_initial_value', 'segment_1_strategy', 'segment_1_index_code', 'segment_1_term_months', 'segment_1_cap', 'segment_1_downside_rate', 'segment_1_start_index', 'segment_2_base', 'segment_2_initial_value', 'segment_2_strategy', 'segment_2_index_code', 'segment_2_term_months', 'segment_2_cap', 'segment_2_downside_rate', 'segment_2_start_index', 'fixed_rate', 'gross_withdrawal', 'fee', 'mva_amount', 'minimum_guarantee', 'path_id', 'withdrawal_mode', 'interim_method', 'rollover_rule', 'death_benefit_rule', 'segment_1_elapsed', 'segment_1_participation_rate', 'segment_1_spread', 'segment_1_external_interim', 'segment_2_elapsed', 'segment_2_participation_rate', 'segment_2_spread', 'segment_2_external_interim'],
    requiredColumns: ['policy_id', 'product_type', 'issue_date', 'issue_age', 'gender', 'premium', 'account_value', 'fixed_av', 'segment_1_base', 'segment_1_initial_value', 'segment_1_strategy', 'segment_1_index_code', 'segment_1_term_months', 'segment_1_cap', 'segment_1_downside_rate', 'segment_1_start_index', 'segment_2_base', 'segment_2_initial_value', 'segment_2_strategy', 'segment_2_index_code', 'segment_2_term_months', 'segment_2_cap', 'segment_2_downside_rate', 'segment_2_start_index'],
    guidance: 'FIA strategies are ptp or spread; index codes are SP500 or RUSSELL2000; segment terms must be positive and start indices greater than zero. Allocation must conserve: fixed_av + both segment initial values = account_value (within 1e-6).',
    allowedStrategies: ['ptp', 'spread'],
    indexCodes: ['SP500', 'RUSSELL2000'],
  },
  RILA: {
    columns: ['policy_id', 'product_type', 'issue_date', 'issue_age', 'gender', 'premium', 'account_value', 'fixed_av', 'segment_1_base', 'segment_1_initial_value', 'segment_1_strategy', 'segment_1_index_code', 'segment_1_term_months', 'segment_1_cap', 'segment_1_downside_rate', 'segment_1_start_index', 'segment_2_base', 'segment_2_initial_value', 'segment_2_strategy', 'segment_2_index_code', 'segment_2_term_months', 'segment_2_cap', 'segment_2_downside_rate', 'segment_2_start_index', 'fixed_rate', 'gross_withdrawal', 'fee', 'mva_amount', 'minimum_guarantee', 'path_id', 'withdrawal_mode', 'interim_method', 'rollover_rule', 'death_benefit_rule', 'segment_1_elapsed', 'segment_1_participation_rate', 'segment_1_spread', 'segment_1_external_interim', 'segment_2_elapsed', 'segment_2_participation_rate', 'segment_2_spread', 'segment_2_external_interim'],
    requiredColumns: ['policy_id', 'product_type', 'issue_date', 'issue_age', 'gender', 'premium', 'account_value', 'fixed_av', 'segment_1_base', 'segment_1_initial_value', 'segment_1_strategy', 'segment_1_index_code', 'segment_1_term_months', 'segment_1_cap', 'segment_1_downside_rate', 'segment_1_start_index', 'segment_2_base', 'segment_2_initial_value', 'segment_2_strategy', 'segment_2_index_code', 'segment_2_term_months', 'segment_2_cap', 'segment_2_downside_rate', 'segment_2_start_index'],
    guidance: 'RILA strategies are buffer or floor; index codes are SP500 or RUSSELL2000; segment terms must be positive and start indices greater than zero. Allocation must conserve: fixed_av + both segment initial values = account_value (within 1e-6).',
    allowedStrategies: ['buffer', 'floor'],
    indexCodes: ['SP500', 'RUSSELL2000'],
  },
}

export const factorTableSchemas: Record<ProductCode, readonly FactorTableSchema[]> = {
  SPIA: [],
  MYGA: [
    { tableType: 'MYGA_SURRENDER', keyColumns: ['policy_year'], valueColumn: 'charge_rate' },
    { tableType: 'MYGA_LAPSE_BASE', keyColumns: ['policy_year'], valueColumn: 'base_lapse_rate' },
  ],
  FIA: [
    { tableType: 'FIA_INDEX_PATHS', keyColumns: ['path_id', 'month', 'index_code'], valueColumn: 'level' },
    { tableType: 'FIA_SURRENDER', keyColumns: ['policy_year'], valueColumn: 'rate' },
    { tableType: 'FIA_OPTION_BUDGET', keyColumns: ['policy_year'], valueColumn: 'budget' },
  ],
  RILA: [
    { tableType: 'RILA_INDEX_PATHS', keyColumns: ['path_id', 'month', 'index_code'], valueColumn: 'level' },
    { tableType: 'RILA_SURRENDER', keyColumns: ['policy_year'], valueColumn: 'rate' },
    { tableType: 'RILA_OPTION_BUDGET', keyColumns: ['policy_year'], valueColumn: 'budget' },
  ],
}
