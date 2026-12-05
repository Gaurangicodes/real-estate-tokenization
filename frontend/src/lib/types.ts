export interface WalletSummary {
  id: string
  address: string
  checksum_address: string
  chain_id: number
  verified_at: string | null
}

export interface AuthUser {
  id: string
  email: string
  full_name: string
  role: 'INVESTOR' | 'ADMIN' | string
  kyc_status: 'PENDING' | 'VERIFIED' | 'REJECTED' | string
  wallets: WalletSummary[]
}

export interface AuthTokenResponse {
  access_token: string
  refresh_token: string
  token_type: string
  user: AuthUser
}

export interface UnitItem {
  id: string
  floor_id: string
  floor_number: number
  unit_code: string
  name: string
  area_sqft: number
  occupancy: number
  valuation_paise: number
  valuation_display: string
  token_price_paise: number
  token_price_display: string
  total_supply: number
  available_supply: number
  illustrative_monthly_rent_paise: number
  illustrative_monthly_rent_display: string
  status: 'AVAILABLE' | 'RESERVED' | 'SOLD OUT' | 'PAUSED' | string
}

export interface FloorItem {
  id: string
  property_id: string
  floor_number: number
  label: string
  display_order: number
  units: UnitItem[]
}

export interface PropertyItem {
  id: string
  slug: string
  name: string
  city: string
  address_label: string
  description: string
  valuation_paise: number
  valuation_display: string
  token_id: string
  total_supply: number
  available_supply: number
  token_price_paise: number
  token_price_display: string
  chain_id: number
  contract_address: string
  image_url: string | null
  status: string
  floors_count: number
}

export interface InvestmentIntentItem {
  id: string
  property_id: string
  property_name: string
  unit_id: string | null
  wallet_address: string
  token_id: string
  quantity: number
  unit_price_paise: number
  amount_paise: number
  amount_display: string
  ownership_percent: number
  chain_id: number
  contract_address: string
  status: string
  payment_reference: string | null
  tx_hash: string | null
  created_at: string
}

export interface PortfolioHolding {
  property_id: string
  property_slug: string
  property_name: string
  token_id: string
  wallet_address: string
  token_balance: number
  total_property_supply: number
  ownership_percent: number
  cost_basis_paise: number
  cost_basis_display: string
  illustrative_value_paise: number
  illustrative_value_display: string
  unrealized_gain_paise: number
  last_synced_block: number
}

export interface PortfolioSummary {
  total_invested_paise: number
  total_invested_display: string
  illustrative_current_value_paise: number
  illustrative_current_value_display: string
  unrealized_gain_paise: number
  realized_income_paise: number
  realized_income_display: string
  total_tokens_held: number
  valuation_timestamp: string
  valuation_source: string
  holdings: PortfolioHolding[]
}

export interface TransactionItem {
  id: string
  property_id: string | null
  tx_hash: string | null
  tx_type: string
  status: string
  chain_id: number
  amount_paise: number | null
  amount_display: string | null
  token_quantity: number | null
  explorer_url: string | null
  created_at: string
}

export interface DistributionItem {
  id: string
  onchain_distribution_id: number
  property_id: string
  property_name: string
  title: string
  snapshot_block: number
  total_amount_paise: number
  total_amount_display: string
  merkle_root: string
  status: string
  eligible_amount_paise: number | null
  claim_status: string | null
  claim_tx_hash: string | null
  created_at: string
}

export interface DistributionProof {
  distribution_id: string
  onchain_distribution_id: number
  wallet_address: string
  eligible_units: number
  amount_paise: number
  amount_display: string
  merkle_root: string
  proof: string[]
  contract_address: string
  claim_status: string
}

export interface ListingItem {
  id: string
  onchain_listing_id: number | null
  seller_id: string
  seller_wallet: string
  property_id: string
  property_name: string
  token_id: string
  quantity: number
  remaining_quantity: number
  price_per_token_paise: number
  price_per_token_display: string
  total_remaining_paise: number
  total_remaining_display: string
  status: string
  escrow_tx_hash: string | null
  expires_at: string | null
  created_at: string
}

export interface CapTableResponse {
  property_id: string
  property_name: string
  token_id: string
  total_supply: number
  total_eligible_balance: number
  treasury_unminted_supply: number
  denominator_definition: string
  rows: Array<{
    user_id: string
    email: string
    wallet_address: string
    token_balance: number
    ownership_percent: number
  }>
  analytics: {
    token_supply_used_pct: number
    available_supply: number
    occupancy_pct: number
    demo_gross_rent_paise: number
    distribution_paid_paise: number
    marketplace_volume_paise: number
    active_listings: number
  }
}

export interface KycRecordItem {
  id: string
  user_id: string
  user_email: string
  user_name: string
  status: string
  mock_risk_level: string
  notes: string | null
  updated_at: string
}
