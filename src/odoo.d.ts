import type { Order } from './index.js';
export interface OdooOptions {
  /** Trusted HTTPS Odoo 19 origin, without path/credentials. */
  origin: string;
  database?: string;
  /** Dedicated least-privilege user's key. Keep in server/CLI secrets only. */
  apiKey: string;
  market: string;
  shop: string;
  /** Inclusive UTC calendar-day bounds, independent of reporting timeZone. */
  from: string;
  until: string;
  company: number;
  prefix: string;
  timeZone?: string;
  pageSize?: number;
  /** Hard record cap; defaults to 100,000. */
  maxRecords?: number;
  /** Hard request cap; defaults to 1,000. */
  maxPages?: number;
}
export function fetchOdooOrders(options: OdooOptions, request?: typeof fetch): Promise<Order[]>;
