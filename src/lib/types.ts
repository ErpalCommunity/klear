export type VerdictLevel = "safe" | "caution" | "danger";

export type CheckStatus = "pass" | "warn" | "fail" | "info";

export type FiatCurrency = "usd" | "eur" | "gbp";

export interface FiatRates {
  solUsd: number;
  solEur: number;
  solGbp: number;
  eurPerUsd: number;
  gbpPerUsd: number;
  updatedAt: string;
}

export interface RoundTripSimulation {
  testedSol: number;
  testedUsd: number;
  estimatedReturnUsd: number;
  lossPct: number;
  canSell: boolean;
  buyRoute: string;
  sellRoute: string;
  verdict: "clean" | "slippage" | "blocked";
  summary: string;
}

export interface SafetyCheckItem {
  id: string;
  question: string;
  status: CheckStatus;
  headline: string;
  explanation: string;
  metricLabel: string;
  metricValue: string;
  source: "CoinGecko Onchain API" | "Solana Onchain RPC" | "CoinGecko + Solana RPC";
}

export interface PoolSummary {
  address: string;
  name: string;
  dex: string;
  liquidityUsd: number;
  volume24hUsd: number;
  priceChange24h: number | null;
  createdAt: string | null;
  ageDays: number | null;
  buys24h: number;
  sells24h: number;
}

export interface TradeActivitySummary {
  sampleSize: number;
  buyCount: number;
  sellCount: number;
  buyVolumeUsd: number;
  sellVolumeUsd: number;
  sellPressurePct: number;
}

export interface SolanaSecurityData {
  isValidMint: boolean;
  mintAuthority: string | null;
  freezeAuthority: string | null;
  isMintRevoked: boolean;
  isFreezeRevoked: boolean;
  isToken2022: boolean;
  decimals: number | null;
  top10HolderPct: number | null;
  top1HolderPct: number | null;
  rpcVerified: boolean;
}

export interface OhlcvPoint {
  timestamp: number;
  close: number;
}

export interface TokenSafetyReport {
  address: string;
  name: string;
  symbol: string;
  decimals: number;
  imageUrl: string | null;
  coingeckoCoinId: string | null;
  coingeckoUrl: string;
  priceUsd: number | null;
  priceChange24h: number | null;
  marketCapUsd: number | null;
  fdvUsd: number | null;
  volume24hUsd: number | null;
  totalLiquidityUsd: number;
  gtScore: number | null;
  holderCount: number | null;
  websites: string[];
  twitterHandle: string | null;
  telegramHandle: string | null;
  score: number;
  verdict: VerdictLevel;
  headline: string;
  plainEnglishSummary: string;
  checks: SafetyCheckItem[];
  topPool: PoolSummary | null;
  tradeActivity: TradeActivitySummary | null;
  solanaSecurity: SolanaSecurityData;
  ohlcv24h: OhlcvPoint[];
  roundTrip: RoundTripSimulation | null;
  apiTier: "analyst_pro" | "demo" | "public_geckoterminal";
  checkedAt: string;
}

export interface SearchResultToken {
  address: string;
  name: string;
  symbol: string;
  imageUrl: string | null;
  priceUsd: number | null;
  priceChange24h: number | null;
  liquidityUsd: number;
  volume24hUsd: number;
  dex: string;
}

export interface SwapQuoteResponse {
  inputMint: string;
  outputMint: string;
  inAmount: string;
  outAmount: string;
  outAmountFormatted: string;
  priceImpactPct: number;
  routeLabel: string;
  rawQuote: Record<string, unknown>;
}

export interface WalletTokenHolding {
  address: string;
  name: string;
  symbol: string;
  imageUrl: string | null;
  balance: number;
  priceUsd: number | null;
  valueUsd: number | null;
  liquidityUsd: number;
  coingeckoCoinId: string | null;
  status: "safe" | "caution" | "risky";
  statusReason: string;
}

export interface WalletDelegatedApproval {
  mint: string;
  symbol: string;
  delegate: string;
  delegatedAmount: number;
}

export interface WalletSecurityAudit {
  score: number;
  verdict: "clean" | "attention" | "at_risk";
  delegatedApprovals: WalletDelegatedApproval[];
  frozenAccountsCount: number;
  emptyAccountsCount: number;
  reclaimableRentSol: number;
  reclaimableRentUsd: number;
  hasOnchainActivity: boolean;
  postQuantumStatus: "active_ed25519" | "unused_ed25519";
  postQuantumHeadline: string;
  postQuantumAdvice: string;
}

export interface WalletScanReport {
  walletAddress: string;
  solBalance: number;
  solValueUsd: number;
  totalValueUsd: number;
  totalTokenAccounts: number;
  scannedTokensCount: number;
  safeCount: number;
  cautionCount: number;
  riskyCount: number;
  securityAudit: WalletSecurityAudit;
  holdings: WalletTokenHolding[];
  scannedAt: string;
}
