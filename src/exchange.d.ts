import type { Order, LedgerEvent, Profile, ResultRow, Component } from './index.js';
export interface ExcelOptions { sheet?: string }
export interface ExcelRows { sheet: string; headers: string[]; records: Record<string,string|number>[]; rowNumbers: number[] }
export function readXLSXRows(bytes: Uint8Array|ArrayBuffer,options?:ExcelOptions):Promise<ExcelRows>;
export function readExcelReport(bytes:Uint8Array|ArrayBuffer,type:'orders',profile?:string|Profile,filename?:string,options?:ExcelOptions):Promise<Order[]>;
export function readExcelReport(bytes:Uint8Array|ArrayBuffer,type:'events',profile?:string|Profile,filename?:string,options?:ExcelOptions):Promise<LedgerEvent[]>;
export function writeExcelReport(records:object[],fields:readonly string[],options?:ExcelOptions):Uint8Array;
export function resultsXLSX(rows:ResultRow[]):Uint8Array;
export interface ERPJournalConfig {
  market:string; shop:string; confirmedStatus:string;
  map: Record<'order_id'|'date'|'gross'|'currency'|'status',string> & Partial<Record<Component,string>>;
  delimiter?:','|';'|'\t'|'|'; dateMode?:'iso'|'dmy'|'datetime'; money?:'integer'|'id'|'fixed';
}
export function mapERPJournal(text:string,config:ERPJournalConfig,filename?:string):Order[];
