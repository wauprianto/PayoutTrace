export type Component = 'admin' | 'service' | 'shipping' | 'other';
export type Kind = 'payout' | 'refund' | 'debit';
export type Finding = 'double_payout' | 'excess_refund' | 'early_event' | 'excess_fee' | 'unpaid' |
  'fee_review' | 'short' | 'over' | 'net_review';
type Amount = number | string;
type Role = 'orders' | 'events';
type Key = { market: string; shop: string; order_id: string; date: string; source?: string; currency?: 'IDR' };
type Fees = Partial<Record<Component, Amount>>;
export type Order = Key & Fees & { gross: Amount };
export type LedgerEvent = Key & Fees & { event_id: string; kind: Kind; amount: Amount };
type Normalized = Omit<Key, 'currency'> & Record<Component, number> & { source: string };
export type Posted = Normalized & { event_id: string; kind: Kind; amount: number };
export type ResultRow = Normalized & {
  gross: number; flags: Finding[]; status: Finding | 'matched'; events: Posted[];
  fees: Array<{ name: Component; expected: number; charged: number; delta: number }>;
  crossPeriod: boolean; credits: number; debits: number; refunded: number; plannedFees: number;
  chargedFees: number; expected: number; actual: number; delta: number; residual: number;
};
export interface Input {
  orders: Order[]; events: LedgerEvent[]; asOf?: string; tolerance?: Amount; feeTolerance?: Amount;
}
export interface Report {
  version: 1; currency: 'IDR'; asOf: string; tolerance: number; feeTolerance: number;
  rows: ResultRow[]; orphans: Posted[];
  summary: Record<'orders' | 'matched' | 'unpaid' | 'feeReview' | 'doublePayout' | 'refunds' |
    'crossPeriod' | 'replayedRows' | 'orphanEvents' | 'gross' | 'expected' | 'actual' | 'delta' |
    'refunded' | 'outstanding' | 'unexplained', number>;
  audit: { futureOrders: number; futureEvents: number; replays: Array<{
    type: 'order' | 'event'; market: string; shop: string; order_id: string; event_id: string | null;
    original: string; repeated: string;
  }> };
}
interface Mapping {
  delimiter?: ',' | ';' | '\t' | '|'; date?: 'iso' | 'datetime' | 'dmy'; money?: 'integer' | 'id' | 'fixed';
  map?: Record<string,string>; defaults?: Record<string,string|number>; kinds?: Record<string,Kind>;
}
export interface Profile extends Mapping { orders?: Mapping; events?: Mapping }
export interface Registry {
  register(name: string, parse: (text: string, type: Role, file: string) => (Order | LedgerEvent)[]): this;
  read(name: string, text: string, type: 'orders', file?: string): Order[];
  read(name: string, text: string, type: 'events', file?: string): LedgerEvent[];
}
export const components: readonly Component[];
export const kinds: readonly Kind[];
export const orderFields: readonly string[];
export const eventFields: readonly string[];
export const profiles: Record<string,Profile>;
export function validDate(value: unknown): boolean;
export function amount(value: Amount, signed?: boolean): number;
export function reconcile(input: Input): Report;
export function readReport(text: string, type: 'orders', profile?: string|Profile, file?: string): Order[];
export function readReport(text: string, type: 'events', profile?: string|Profile, file?: string): LedgerEvent[];
export function parseCSV(text: string, delimiter?: string): { headers: string[]; records: Record<string,string>[] };
export function csv(records: object[], fields: readonly string[]): string;
export function resultsCSV(rows: ResultRow[]): string;
export function demoData(): Input;
export function createRegistry(): Registry;
