import type { Order } from './index.js';
export interface OdooOptions {
  origin: string; database?: string; apiKey: string; market: string; shop: string;
  from: string; until: string; company: number; prefix: string; timeZone?: string; pageSize?: number;
}
export function fetchOdooOrders(options: OdooOptions, request?: typeof fetch): Promise<Order[]>;
