/** Additional offline whole-IDR finance tools. No bank API or marketplace access. */
export type FinanceAmount = number | string;
export type FinanceComponent = 'admin' | 'service' | 'shipping' | 'other';
export type FinanceScope = {market:string;shop:string;currency?:'IDR'};
export type FinanceBankScope = FinanceScope & {bank_account:string};
export type FinanceTransfer = FinanceBankScope & {
  transfer_id:string;date:string;amount:FinanceAmount;reference?:string|null;settlement_id?:string|null
};
export type FinanceBankRecord = FinanceBankScope & {
  bank_id:string;date:string;amount:FinanceAmount;reference?:string|null
};
export type FinanceNormalizedTransfer = Omit<FinanceTransfer,'currency'|'amount'|'reference'|'settlement_id'> & {
  amount:number;reference:string|null;settlement_id:string|null
};
export type FinanceNormalizedBankRecord = Omit<FinanceBankRecord,'currency'|'amount'|'reference'> & {
  amount:number;reference:string|null
};
export interface BankReconcileOptions {
  transfers: FinanceTransfer[];
  bankRecords: FinanceBankRecord[];
  asOf: string;
  amountTolerance?: FinanceAmount;
  maxLagDays?: FinanceAmount;
  maxEarlyDays?: FinanceAmount;
}
export type BankMatchStatus = 'matched'|'matched_with_tolerance'|'candidate'|'ambiguous'|'amount_mismatch'|'date_mismatch'|'missing_bank';
export type UnmatchedBankStatus = 'candidate'|'ambiguous'|'amount_mismatch'|'date_mismatch'|'unmatched';
export interface BankReconcileReport {
  version:1;currency:'IDR';asOf:string;amountTolerance:number;maxLagDays:number;maxEarlyDays:number;
  rows:Array<{
    transfer:FinanceNormalizedTransfer;status:BankMatchStatus;bankRecord:FinanceNormalizedBankRecord|null;
    candidateCount:number;amountDelta:number|null;lagDays:number|null
  }>;
  unmatchedBank:Array<{bankRecord:FinanceNormalizedBankRecord;status:UnmatchedBankStatus}>;
  summary:{transfers:number;bankRecords:number;matched:number;matchedWithTolerance:number;candidates:number;
    ambiguous:number;amountMismatch:number;dateMismatch:number;missingBank:number;unmatchedBank:number;
    transferNet:number;bankNet:number;matchedTransferNet:number;matchedBankNet:number;matchedVariance:number;
    unmatchedTransferNet:number;unallocatedBankNet:number};
  audit:{replayedTransfers:number;replayedBankRecords:number;futureTransfers:number;futureBankRecords:number};
}
export function bankReconcile(options:BankReconcileOptions):BankReconcileReport;

export type FinanceFeeOrder = FinanceScope & {order_id:string;date:string;gross:FinanceAmount};
export type FinanceFeeRule = FinanceScope & {
  rule_id:string;component:FinanceComponent;valid_from:string;valid_to?:string|null;
  rate_bps:FinanceAmount;fixed_amount:FinanceAmount;min_fee?:FinanceAmount|null;max_fee?:FinanceAmount|null
};
export interface FeeScheduleOptions {orders:FinanceFeeOrder[];rules:FinanceFeeRule[];asOf?:string}
export type FeeScheduleStatus='calculated'|'missing_rule'|'fee_exceeds_gross';
export interface FeeScheduleReport {
  version:1;currency:'IDR';asOf:string;
  rows:Array<{
    order:Omit<FinanceFeeOrder,'currency'|'gross'> & {gross:number};status:FeeScheduleStatus;
    components:Array<{component:FinanceComponent;rule_id:string;rate_bps:number;fixed_amount:number;fee:number}>;
    missingComponents:FinanceComponent[];planned:Record<FinanceComponent,number>|null;
    plannedFees:number|null;netBeforeRefund:number|null
  }>;
  summary:{orders:number;calculated:number;missingRule:number;feeExceedsGross:number;totalPlannedFees:number;totalNetBeforeRefund:number};
  audit:{replayedOrders:number;futureOrders:number;rules:number};
}
export function computeFeeSchedule(options:FeeScheduleOptions):FeeScheduleReport;
export type FinanceSettlement=FinanceBankScope & {settlement_id:string;expected_date:string;expected_amount:FinanceAmount};
export type SettlementStatus='upcoming'|'due'|'overdue'|'partial'|'partial_overdue'|'settled'|'overpaid'|'direction_mismatch';
export interface SettlementOptions {schedules:FinanceSettlement[];transfers:FinanceTransfer[];asOf:string;tolerance?:FinanceAmount}
export interface SettlementReport {
  version:1;currency:'IDR';asOf:string;tolerance:number;
  rows:Array<{
    schedule:Omit<FinanceSettlement,'currency'|'expected_amount'> & {expected_amount:number};status:SettlementStatus;
    transfers:FinanceNormalizedTransfer[];receivedAmount:number;outstandingAmount:number|null;
    lastTransferDate:string|null;timing:'early'|'on_time'|'late'|null;settledWithTolerance:boolean
  }>;
  unassignedTransfers:Array<{transfer:FinanceNormalizedTransfer;status:'unknown_schedule'|'unlinked'}>;
  summary:{schedules:number;upcoming:number;due:number;overdue:number;partial:number;partialOverdue:number;
    settled:number;settledWithTolerance:number;overpaid:number;directionMismatch:number;unassignedTransfers:number;
    expectedNet:number;receivedNet:number;outstandingNet:number;unassignedNet:number};
  audit:{replayedSchedules:number;replayedTransfers:number;futureTransfers:number};
}
export function trackSettlement(options:SettlementOptions):SettlementReport;
export function parseFinanceJSON(text:string):unknown;
export function marketplaceAdapterEvidence():Array<{
  vendor:'shopee'|'tiktok-shop'|'tokopedia';profile:string;status:'synthetic_only';actualVerified:false
}>;
export function financeDemoData():{bank:BankReconcileOptions;fees:FeeScheduleOptions;settlements:SettlementOptions};
