import type { Input, LedgerEvent, Order, Report } from './index.js';

type Amount = number | string;
type Identity = { market:string; shop:string; order_id:string };
export type ProductCostItem = Identity & {
  sku:string; quantity:Amount; gross:Amount;
  /** Explicit missing values block whole-order contribution. */
  unit_cost?:Amount|null;
  /** Resalable returned units only; explicitly required on refunded orders. */
  returned_quantity?:Amount|null;
};
export type ProfitabilityBlockReason = 'missing_items'|'gross_mismatch'|'missing_cost'|'missing_refund_returns'|'zero_gross_allocation';
export interface ContributionProduct {
  market:string; shop:string; sku:string; quantity:number; returnedQuantity:number;
  gross:number; netExpected:number; netReceived:number; cost:number;
  estimatedContribution:number; contributionMargin:number|null;
}
export interface ProfitabilityResult {
  version:1; currency:'IDR'; asOf:string; complete:boolean; productScope:'covered-orders-only';
  summary:{
    orders:number; coveredOrders:number; blockedOrders:number; coverageRate:number; flaggedCoveredOrders:number;
    netExpected:number|null; netReceived:number|null; cost:number|null; estimatedContribution:number|null;
    contributionMargin:number|null; coveredNetExpected:number; coveredNetReceived:number;
    coveredCost:number; coveredEstimatedContribution:number; coveredContributionMargin:number|null;
  };
  products:ContributionProduct[];
  blocked:Array<Identity & {reason:ProfitabilityBlockReason}>;
  unlinkedItems:Array<Identity & {sku:string}>;
}
export function estimateProfitability(input:{report:Report;items:ProductCostItem[]}):ProfitabilityResult;
export const analyzeProfitability:typeof estimateProfitability;

export type DueDate = Identity & {due_date:string};
export type ForecastStatus = 'scheduled'|'estimated'|'overdue'|'unscheduled'|'beyond_horizon'|'excluded';
export type ForecastMethod = 'explicit'|'historical_median'|'fallback_assumption'|null;
export interface CashFlowForecast {
  version:1; currency:'IDR'; asOf:string; horizonEnd:string; horizonDays:number;
  minHistory:number; fallbackDelayDays:number|null; historicalOrders:number;
  days:Array<{date:string;scheduled:number;estimated:number;total:number;orders:number}>;
  summary:Record<'eligibleOrders'|'scheduledOrders'|'estimatedOrders'|'overdueOrders'|
    'unscheduledOrders'|'beyondHorizonOrders'|'excludedOrders'|'eligibleBalance'|
    'scheduledBalance'|'estimatedBalance'|'overdueBalance'|'unscheduledBalance'|
    'beyondHorizonBalance'|'excludedBalance',number>;
  details:Array<Identity & {amount:number;date:string|null;method:ForecastMethod;status:ForecastStatus;historicalCount:number}>;
  unusedDueDates:number;
}
export function forecastCashFlow(input:{report:Report;dueDates?:DueDate[];horizonDays?:number;
  fallbackDelayDays?:number|null;minHistory?:number}):CashFlowForecast;
export interface SettlementForecastEvaluation {
  version:1; asOf:string; eligibleHistory:number; evaluatedOrders:number; skippedInsufficientHistory:number;
  baselineDelayDays:number; minHistory:number;
  metrics:{
    meanAbsoluteErrorDays:number|null;baselineMeanAbsoluteErrorDays:number|null;
    meanErrorDays:number|null;baselineMeanErrorDays:number|null;
    modelWins:number;baselineWins:number;ties:number;
  };
  predictions:Array<Identity & {orderDate:string;actualDelayDays:number;trainingCount:number;predictedDelayDays:number;baselineDelayDays:number}>;
  scope:'completed-orders-only; past-settled-data-only';
}
export function evaluateCashFlowForecast(input:{report:Report;baselineDelayDays?:number;minHistory?:number}):SettlementForecastEvaluation;

type CurrencyOrder = Omit<Order,'currency'> & {currency:string};
type CurrencyEvent = Omit<LedgerEvent,'currency'> & {currency:string};
type CurrencyReport = Omit<Report,'currency'> & {currency:string};
export interface FxRate {
  /** Target major units per source major unit: numerator / denominator. */
  numerator:Amount; denominator:Amount; date:string; source:string;
}
export interface FxAssumptions {
  baseCurrency:string; baseScale:number; rates:Record<string,FxRate>;
}
export interface CurrencyReconciliationInput {
  orders:CurrencyOrder[]; events:CurrencyEvent[]; asOf?:Input['asOf'];
  currencyScales?:Record<string,number>; toleranceByCurrency?:Record<string,Amount>; feeToleranceByCurrency?:Record<string,Amount>;
  fx?:FxAssumptions|null;
}
export interface CurrencyReconciliation {
  version:1;asOf:string;units:'explicit-minor-units';
  ledgers:Array<{currency:string;scale:number;report:CurrencyReport}>;
  currencyConflicts:Array<Identity & {event_id:string;eventCurrency:string;orderCurrencies:string[]}>;
  fxView:null|{baseCurrency:string;baseScale:number;rounding:'half-away-from-zero; each ledger total separately';
    rows:Array<{currency:string;scale:number;rate:{numerator:number;denominator:number};date:string|null;source:string;
      converted:Record<'gross'|'expected'|'actual'|'delta'|'refunded'|'outstanding'|'unexplained',number>}>};
}
export function reconcileCurrencies(input:CurrencyReconciliationInput):CurrencyReconciliation;
