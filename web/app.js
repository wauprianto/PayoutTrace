import { components, orderFields, eventFields, reconcile, readReport, resultsCSV, demoData, csv, profiles } from '../src/index.js';

const $ = s => document.querySelector(s);
const dialog = $('#modal');
const esc = value => String(value ?? '').replace(/[&<>"']/g, ch =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
let lang = 'id';
const t = (id, en) => lang === 'id' ? id : en;
const label = code => ({
  unpaid: t('Belum cair','Unpaid'), matched: t('Sesuai','Matched'), fee_review: t('Cek potongan','Check fees'),
  short: t('Kurang bayar','Underpaid'), over: t('Lebih bayar','Overpaid'), double_payout: t('Indikasi ganda','Possible duplicate'),
  excess_fee: t('Biaya berlebih','Excess fees'), early_event: t('Periksa tanggal','Check date'),
  excess_refund: t('Refund berlebih','Excess refund'), net_review: t('Cek neto','Check net'),
  admin: t('Administrasi','Admin'), service: t('Layanan','Service'), shipping: t('Ongkir','Shipping'),
  other: t('Lainnya','Other'), payout: t('Pencairan','Payout'), refund: 'Refund', debit: 'Debit',
  period: t('Lintas bulan','Cross-month'), same: t('Bulan sama','Same month')
})[code] || code;
const n = x => x.toLocaleString(t('id-ID','en-US'));
const money = x => (x < 0 ? '−' : '') + 'Rp' + n(x < 0 ? -x : x === 0 ? 0 : x);
const signedMoney = x => (x > 0 ? '+' : '') + money(x);
const totalMoney = (values, field) => values.reduce((acc, value) => acc + BigInt(value[field]), 0n);
const activeReportMeta = new WeakMap();
const narrowScreen = matchMedia('(max-width:760px)');
function syncMobileSortTargets(){
  for(const button of document.querySelectorAll('.list thead button'))button.tabIndex=narrowScreen.matches?-1:0;
}
narrowScreen.addEventListener('change',syncMobileSortTargets);
function metadata() {
  if (activeReportMeta.has(report)) return activeReportMeta.get(report);
  const groups = new Map(), codes = new Set();
  let gaps=0, refundReview=0;
  for (const row of report.rows) {
    for (const code of row.flags) codes.add(code);
    if (Math.abs(row.residual)>report.tolerance) gaps++;
    if(row.refunded && row.flags.length) refundReview++;
    if (!groups.has(row.market)) groups.set(row.market,{market:row.market,orders:0,review:0,gap:0n,pending:0n});
    const group=groups.get(row.market);
    group.orders++; group.review+=Number(row.flags.length>0);
    if(Math.abs(row.residual)>report.tolerance) group.gap+=BigInt(Math.abs(row.residual));
    if(row.flags.includes('unpaid')) group.pending+=BigInt(row.expected);
  }
  const result={gaps,refundReview,codes:[...codes].sort(),groups:[...groups.values()].sort((a,b)=>b.orders-a.orders||compare(a.market,b.market))};
  activeReportMeta.set(report,result); return result;
}
const day = date => new Intl.DateTimeFormat(t('id-ID','en-GB'), { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(date));
const icons = {
  shield:'M12 2 4 5v6q0 7 8 11 8-4 8-11V5Z M8 12l3 3 5-6',
  help:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M9 9a3 3 0 1 1 5 2.2Q12 12.2 12 14M12 17h.01',
  globe:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0 M2 12h20M12 2q-8 10 0 20 8-10 0-20',
  down:'m6 9 6 6 6-6', right:'m9 6 6 6-6 6', left:'m15 6-6 6 6 6', arrow:'M5 19 19 5M6 5h13v13',
  upload:'M4 15v4q0 2 2 2h12q2 0 2-2v-4M12 16V3m-5 5 5-5 5 5',
  download:'M4 15v4q0 2 2 2h12q2 0 2-2v-4M12 3v13m-5-5 5 5 5-5',
  time:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M12 6v6l4 2',
  fee:'M3 4h18v17l-3-2-3 2-3-2-3 2-3-2-3 2ZM9 15l6-7M9 8h.01M15 15h.01',
  copy:'M10 9h9q2 0 2 2v8q0 2-2 2h-9q-2 0-2-2v-8q0-2 2-2ZM5 15q-2 0-2-2V5q0-2 2-2h9q2 0 2 2v1',
  balance:'M12 3v18m-5 0h10M3 7l18-2M6 7l-4 8q4 4 8 0L6 7m12-1-4 8q4 4 8 0l-4-8',
  search:'M17.5 10.5a7 7 0 1 1-14 0 7 7 0 1 1 14 0M16 16l5 5',
  close:'M6 6l12 12M6 18 18 6', sort:'M8 20V4L4 8M16 4v16l4-4',
  filter:'M3 7h4m4 0h10M3 17h10m4 0h4M11 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0M17 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  calendar:'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2ZM7 3v4m10-4v4M3 10h18',
  info:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 11v6M12 7v.2',
  sun:'M12 4V2M12 22v-2M4 12H2m20 0h-2M6.34 6.34 4.9 4.9m14.2 14.2-1.44-1.44M6.34 17.66 4.9 19.1m14.2-14.2-1.44 1.44M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0',moon:'M21 13a9 9 0 1 1-10-10 7 7 0 0 0 10 10Z',
  refund:'M3 5v6h6M3 11a9 9 0 1 1 2 7'
};
const icon = (name, size = 18) => `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[name]}"/></svg>`;
const logo='<svg width="38" height="38" viewBox="0 0 40 40" fill="none" aria-hidden="true"><path d="M7 3h22v29l-4-3-4 3-4-3-4 3-3-3-3 3Z" fill="currentColor"/><path d="M15 6h19v31l-4-3-4 3-4-3-4 3-3-3" fill="currentColor" opacity=".35"/><path d="M12 11h12M12 16h12M12 21h8" stroke="var(--brand-stroke,#fff)" stroke-width="2.2" stroke-linecap="round"/></svg>';
const waves = '<svg class="waves" viewBox="0 0 250 170" preserveAspectRatio="none" fill="none" aria-hidden="true">' +
  Array.from({length: 27}, (_,i) => `<path d="M-20 ${180 + i} C 105 ${89+i*4} 124 ${239-i*6} 180 ${95+i*3} S 250 ${67-i*4} 280 ${11+i*2}" stroke="#7ceec1" stroke-width=".75" opacity="${.26 + i/46}"/>`).join('') + '</svg>';
const status = code => `<span class="status ${esc(code)}">${esc(label(code))}</span>`;
const line = (key, value, cls = '') => `<div class="spread line ${cls}"><span class="muted">${key}</span><b>${value}</b></div>`;
const btn = (act, content, cls = 'btn', attrs='') => `<button type="button" class="${cls}" data-act="${esc(act)}" ${attrs}>${content}</button>`;
const fmtSelect = (id, title, values, chosen) => `<span class="select"><select id="${esc(id)}" aria-label="${esc(title)}">${values.map(([k,v])=>`<option value="${esc(k)}" ${chosen===k?'selected':''}>${esc(v)}</option>`).join('')}</select>${icon('down',15)}</span>`;

let data = demoData(), report, simulated = true, view = 'transactions', filtered = [], page = 0, dataBytes=0;
let theme='light', storeScope='', disputes=new Map(), receiptKey='';
const storeKey=r=>JSON.stringify([r.market.trim(),r.shop.trim()]);
const disputeKey=r=>JSON.stringify([r.market.trim(),r.shop.trim(),r.order_id.trim()]);
function storeOptions(){const items=new Map();for(const rows of [data.orders,data.events])for(const r of rows)items.set(storeKey(r),r.market+' · '+r.shop);return [...items.entries()].sort((a,b)=>compare(a[1],b[1]));}
function scopedReport(next=data, scope=storeScope) {
  return reconcile(scope?{...next,orders:next.orders.filter(r=>storeKey(r)===scope),events:next.events.filter(r=>storeKey(r)===scope)}:next);
}
let tab = 'review', query = '', market = '', flag = '', sortField = 'date', descending = true;
const pageSize = 10;
function resetFilters(next = 'all') {
  tab = next; query = ''; market = ''; flag = ''; page = 0; sortField = 'date'; descending = true;
}
function navigate(next, anchor=false) {
  const sameStudio=['orders','transactions'].includes(view)&&['orders','transactions'].includes(next);
  view = next;
  if(!anchor||!sameStudio)resetFilters(['orders','transactions'].includes(view) && report.summary.orders !== report.summary.matched ? 'review' : 'all');
  render();
  if(anchor&&next==='transactions')$('#reconciliation-ledger')?.scrollIntoView({behavior:'instant',block:'start'});
  if(anchor&&next==='orders')window.scrollTo({top:0,behavior:'instant'});
}
function notice() {
  const s = report.summary, a = report.audit;
  return (s.orphanEvents || s.replayedRows || a.futureEvents || a.futureOrders) && view !== 'audit'
    ? `<div class="info notice spread"><span>${t('Mutasi tanpa pesanan','Orphan events')} · ${n(s.orphanEvents)} &nbsp; / &nbsp; ${t('Baris berulang','Replayed rows')} · ${n(s.replayedRows)} &nbsp; / &nbsp; ${t('Setelah batas tanggal','Past cutoff')} · ${n(a.futureEvents+a.futureOrders)}</span>${btn('audit',t('Lihat audit','View audit'),'link')}</div>` : '';
}
function cards() {
  const s = report.summary;
  const count = metadata().gaps;
  const card = (key, title, value, caption, symbol, tone, dark = false) =>
    `<button type="button" aria-pressed="${flag===key}" data-act="card:${key}" class="card ${dark?'dark':''} ${flag===key?'selected':''}">
    ${dark?waves:''}<span class="flex caption"><span class="square ${tone}">${icon(symbol,19)}</span>${title}<span class="arrow">${icon('arrow',16)}</span></span>
    <strong>${value}</strong><small>${caption}</small></button>`;
  const orderCount = v => n(v) + t(' pesanan',' orders');
  return `<section class="cards">${view === 'refunds' ? [
    card('refunded',t('Total refund','Total refunds'),money(s.refunded),orderCount(s.refunds),'refund','',true),
    card('cross',t('Lintas bulan','Cross-month'),n(s.crossPeriod),t('Bulan refund berbeda','Different refund month'),'calendar','blue'),
    card('same',t('Bulan sama','Same month'),n(s.refunds-s.crossPeriod),t('Sesuai bulan pesanan','Within order month'),'time','green'),
    card('refundReview',t('Perlu diperiksa','Needs review'),n(metadata().refundReview),t('Pesanan dengan refund','Orders with refunds'),'fee','gold')
  ].join('') : [
    card('gap',t('Selisih belum terjelaskan','Unexplained difference'),money(s.unexplained),orderCount(count)+t(' berselisih',' with a gap'),'balance','',true),
    card('unpaid',t('Belum cair','Unpaid'),n(s.unpaid),money(s.outstanding)+t(' tertunda',' pending'),'time','gold'),
    card('fee_review',t('Cek potongan','Review fees'),n(s.feeReview),t('Biaya di luar toleransi','Fees outside tolerance'),'fee','purple'),
    card('double_payout',t('Indikasi ganda','Possible duplicate'),n(s.doublePayout),t('Pencairan perlu diperiksa','Payouts to review'),'copy','red')
  ].join('')}</section>`;
}
function auditView() {
  const { summary:s, audit:a, orphans, rows } = report;
  const fees = components.map((name,i) => {
    const settled = rows.filter(r => r.events.some(e=>e.kind==='payout'));
    const total = key => totalMoney(settled.map(r=>r.fees[i]),key);
    return `<tr><td>${label(name)}</td><td class="num">${money(total('expected'))}</td><td class="num">${money(total('charged'))}</td><td class="num">${money(total('delta'))}</td></tr>`;
  }).join('');
  function auditTable(title, values, columns) {
    const labels={market:t('Marketplace','Marketplace'),shop:t('Toko','Store'),order_id:t('ID pesanan','Order ID'),date:t('Tanggal','Date'),event_id:t('ID mutasi','Event ID'),kind:t('Jenis','Type'),amount:t('Nominal IDR','Amount IDR'),source:t('Sumber','Source'),type:t('Jenis','Type'),original:t('Sumber asli','Original source'),repeated:t('Sumber ulang','Repeated source')};
    return `<section class="panel tile"><h2>${title} <span class="counter">${n(values.length)}</span></h2>
      ${values.length ? `<div class="scroll"><table><thead><tr>${columns.map(k=>'<th scope="col">'+esc(labels[k]||k)+'</th>').join('')}</tr></thead><tbody>
      ${values.slice(0,100).map(row=>'<tr>'+columns.map(k=>'<td>'+esc(row[k])+'</td>').join('')+'</tr>').join('')}
      </tbody></table></div>${values.length>100?t('100 pertama. Ekspor JSON untuk semua baris.','First 100. Export JSON for all rows.'):''}` : '<span class="muted">'+t('Tidak ada temuan.','No findings.')+'</span>'}</section>`;
  }
  return `<div class="auditgrid"><section class="panel tile"><h2>${t('Saldo pesanan','Order totals')}</h2>
    ${line(t('Nilai bruto','Gross'), money(s.gross))}${line('Refund',money(s.refunded))}
    ${line(t('Neto diharapkan','Expected net'),money(s.expected))}
    ${line(t('Neto diterima','Received net'),money(s.actual))}
    ${line(t('Selisih neto termasuk yang belum cair','Net variance including unpaid orders'),signedMoney(s.delta),'total')}
    ${line(t('Belum cair (saldo tertunda)','Unpaid (outstanding)'),money(s.outstanding))}${line(t('Sisa belum terjelaskan (absolut)','Unexplained residual (absolute)'),money(s.unexplained))}</section>
    <section class="panel tile"><h2>${t('Cakupan laporan','Report scope')}</h2>
    ${line(t('Pesanan unik','Unique orders'),n(s.orders))}${line(t('Pesanan setelah batas tanggal','Later orders'),n(a.futureOrders))}
    ${line(t('Mutasi setelah batas tanggal','Later events'),n(a.futureEvents))}
    ${line(t('Toleransi selisih','Variance tolerance'),money(report.tolerance))}
    ${line(t('Toleransi per komponen biaya','Tolerance per fee'),money(report.feeTolerance))}
    ${line(t('Baris berulang','Replayed rows'),n(s.replayedRows))}${line(t('Mutasi tanpa pesanan','Unlinked events'),n(s.orphanEvents))}
    ${btn('settings',t('Ubah pengaturan','Edit settings'),'link')}</section></div>
    <section class="panel tile"><h2>${t('Biaya pesanan dengan pencairan','Fees for orders with payouts')}</h2>
    <div class="scroll"><table><thead><tr><th>${t('Komponen','Component')}</th><th class="num">${t('Acuan','Expected')}</th><th class="num">${t('Aktual','Actual')}</th><th class="num">${t('Selisih','Variance')}</th></tr></thead><tbody>${fees}</tbody></table></div></section>
    ${auditTable(t('Mutasi tanpa pesanan · di luar total','Unlinked events · excluded from totals'),orphans,['market','shop','order_id','date','event_id','kind','amount','source'])}
    ${auditTable(t('Impor berulang · dihitung sekali','Replayed records · counted once'),a.replays,['type','market','shop','order_id','event_id','original','repeated'])}`;
}

function compactMoney(value) {
  const abs=Math.abs(value), sign=value<0?'−':'', units=[ [1e12,t('triliun','trillion')], [1e9,t('miliar','billion')], [1e6,t('juta','million')] ];
  const scaled=units.find(([unit])=>abs>=unit);
  return scaled?`${sign}Rp${(abs/scaled[0]).toLocaleString(t('id-ID','en-US'),{maximumFractionDigits:3})} ${scaled[1]}`:money(value);
}
function fundsFlow(part='both'){
  const s=report.summary, planned=totalMoney(report.rows,'plannedFees'), m=metadata();
  // Expected entitlement and deductions partition gross. Actual cash is shown
  // in a separate KPI; residual is not an accounting flow component.
  const items=[['expected',t('Neto diharapkan','Expected net'),s.expected,'mint','fee'],['fees',t('Potongan acuan','Planned fees'),planned,'amber','balance'],['refund','Refund',s.refunded,'violet','refund']];
  const valid=s.gross>0&&items.every(x=>x[2]>=0);
  const widths=items.map(x=>valid?100*Number(x[2])/s.gross:0);
  let y=25;
  const endY=[23,62,89];
  const branches=valid?`<svg class="studio-branches" viewBox="0 0 400 112" preserveAspectRatio="none" role="img" aria-label="${esc(items.map(x=>x[1]+': '+money(x[2])).join('; '))}"><defs>
  <linearGradient id="branch-mint" x1="0" x2="1"><stop stop-color="#5cc8ae"/><stop offset="1" stop-color="#85eac2"/></linearGradient>
  <linearGradient id="branch-amber" x1="0" x2="1"><stop stop-color="#b68b3b"/><stop offset="1" stop-color="#e8c577"/></linearGradient>
  <linearGradient id="branch-violet" x1="0" x2="1"><stop stop-color="#8175bf"/><stop offset="1" stop-color="#b7a7ed"/></linearGradient></defs>
  ${items.map((x,i)=>{const weight=widths[i]*.6,origin=y+weight/2;y+=weight;return `<path d="M 0 ${origin} C 135 ${origin}, 230 ${endY[i]}, 400 ${endY[i]}" stroke="url(#branch-${x[3]})" stroke-width="${weight}" fill="none"/>`;}).join('')}</svg>`:'<span class="studio-unavailable">'+t('Komposisi tidak dapat digambarkan proporsional untuk nilai negatif atau bruto nol.','Proportional composition unavailable for negative values or zero gross.')+'</span>';
  const kpi=(key,title,value,caption,symbol)=>`<button type="button" class="flow-step studio-kpi ${key}" data-act="flow:${key}" aria-haspopup="dialog" aria-label="${esc(title+' · '+money(value)+' · '+t('Lihat bukti','View evidence'))}"><span class="kpi-icon">${icon(symbol,24)}</span><span class="kpi-copy"><span>${title}</span><strong>${money(value)}</strong><small>${caption}</small></span>${icon('arrow',15)}</button>`;
  const summary=`<section id="studio-summary" class="studio-kpis" aria-label="${t('Ringkasan rekonsiliasi','Reconciliation summary')}">
  ${kpi('expected',t('Dana seharusnya','Expected net'),s.expected,t('Setelah biaya acuan & refund','After planned fees & refunds'),'fee')}
  ${kpi('actual',t('Dana diterima','Received net'),s.actual,t('Pencairan dikurangi debit','Payouts less debits'),'download')}
  ${kpi('residual',t('Residual absolut','Absolute residual'),s.unexplained,n(m.gaps)+' '+t('pesanan berselisih','orders with a gap'),'balance')}</section>`;
  const flow=`<section class="flow-panel studio-flow" aria-label="${t('Alur jejak dana','Funds reconciliation flow')}"><div class="flow-head spread"><div><h2>${t('Alur dana','Fund flow')}</h2><p>${t('Jejak dana','Funds trail')} · ${n(s.orders)} ${t('pesanan','orders')}</p></div><span>${t('Komposisi bruto · IDR','Gross composition · IDR')}</span></div>
  <div class="studio-bridge">
    <button type="button" class="flow-step studio-source" data-act="flow:gross" aria-haspopup="dialog" aria-label="${esc(t('Penjualan bruto','Gross sales')+' · '+money(s.gross))}"><span>${icon('fee',24)} ${t('Penjualan bruto','Gross sales')}</span><strong>${money(s.gross)}</strong><small>${t('Lihat bukti pesanan','View order evidence')} ${icon('arrow',12)}</small></button>
    <div class="studio-stream">${branches}</div>
    <div class="studio-endpoints">${items.map(x=>`<div class="studio-endpoint ${x[3]}">${icon(x[4],19)}<div><span>${x[1]}</span><strong>${money(x[2])}</strong></div></div>`).join('')}</div>
  </div>
  <div class="studio-flow-caption"><span>${t('Bruto = neto diharapkan + biaya acuan + refund. Kas aktual dibandingkan terpisah.','Gross = expected net + planned fees + refund. Actual cash is compared separately.')}</span><span>${t('Selisih neto','Net variance')} <b>${signedMoney(s.delta)}</b> · ${t('Belum cair','Outstanding')} <b>${money(s.outstanding)}</b></span></div></section>`;
  return part==='summary'?summary:part==='flow'?flow:summary+flow;
}
function flowDetail(which){
  const s=report.summary, m=metadata(), rows=report.rows;
  const terms=(key,val,cls='')=>line(key,money(val),cls);
  const go=(flag,labelText)=>btn('flowOrders:'+flag,labelText+' '+icon('arrow',15),'btn primary');
  const badge=`<span class="scope-badge">${n(s.orders)} ${t('pesanan dalam cakupan','orders in scope')} · IDR</span>`;
  const titles={gross:t('01 · Nilai pesanan','01 · Order value'),expected:t('02 · Neto diharapkan','02 · Expected net'),actual:t('03 · Pencairan diterima','03 · Received payouts'),residual:t('04 · Investigasi residual','04 · Residual investigation')};
  let body='';
  if(which==='gross'){
    const groups=new Map();
    for(const row of rows)groups.set(row.market,(groups.get(row.market)||0n)+BigInt(row.gross));
    body=`${badge}<div class="flow-detail-amount">${money(s.gross)}<small>${t('Total bruto','Total gross')}</small></div><p class="info">${t('Menjumlahkan nilai bruto pesanan unik yang berada dalam batas tanggal laporan. Pesanan di luar cakupan dan baris yang terulang tidak dihitung ulang.','Sum of gross values of unique orders within the report cutoff. Later orders and repeated rows are not counted twice.')}</p>${line(t('Pesanan setelah batas tanggal','Later orders'),n(report.audit.futureOrders))}<h3>${t('Bruto per marketplace','Gross by marketplace')}</h3>${[...groups.entries()].sort((a,b)=>compare(a[0],b[0])).slice(0,100).map(([name,val])=>terms(esc(name),val)).join('')}${groups.size>100?`<p class="micro">${t('100 kanal pertama. Ekspor JSON untuk semua pesanan.','First 100 channels. Export JSON for all orders.')}</p>`:''}${go('all',t('Lihat semua pesanan','View all orders'))}`;
  } else if(which==='expected'){
    body=`${badge}<div class="flow-detail-amount">${money(s.expected)}<small>${t('Neto yang diharapkan','Expected net')}</small></div><p class="info">${t('Neto diharapkan = bruto − potongan acuan − refund. Refund mengurangi hak penjual; debit kas aktual dihitung terpisah.','Expected net = gross − planned fees − refunds. Refunds reduce seller entitlement; actual cash debits are counted separately.')}</p>${terms(t('Nilai bruto','Gross'),s.gross)}${terms(t('Potongan acuan','Planned fees'),totalMoney(rows,'plannedFees'))}${terms('Refund',s.refunded)}${terms(t('Neto diharapkan','Expected net'),s.expected,'total')}${go('fee_review',t('Tinjau perbedaan biaya','Review fee discrepancies'))}${btn('audit',t('Lihat audit data','View data audit'))}`;
  } else if(which==='actual'){
    body=`${badge}<div class="flow-detail-amount">${money(s.actual)}<small>${t('Neto aktual diterima','Actual net received')}</small></div><p class="info">${t('Neto aktual = pencairan masuk − debit keluar. Refund yang dicatat sebagai kewajiban tidak otomatis menjadi debit kas. Mutasi tanpa pesanan dikeluarkan dari total ini.','Actual net = payout credits − cash debits. A refund recorded as an entitlement adjustment is not automatically a cash debit. Unlinked events are excluded.')}</p>${terms(t('Pencairan masuk','Payout credits'),totalMoney(rows,'credits'))}${terms(t('Debit keluar','Cash debits'),totalMoney(rows,'debits'))}${terms(t('Neto aktual','Actual net'),s.actual,'total')}${terms(t('Belum cair (saldo tertunda)','Unpaid (outstanding)'),s.outstanding)}${line(t('Mutasi tanpa pesanan','Unlinked events'),n(s.orphanEvents))}${go('unpaid',t('Lihat pesanan belum cair','View unpaid orders'))}${btn('audit',t('Lihat audit data','View data audit'))}`;
  } else if(which==='residual'){
    body=`${badge}<div class="flow-detail-amount alert-amount">${money(s.unexplained)}<small>${t('Residual absolut di luar toleransi','Absolute residual outside tolerance')}</small></div><p class="info">${t('Ini bukan selisih neto langsung atau estimasi kerugian. Residual menjumlahkan besaran absolut per pesanan setelah koreksi perbedaan biaya yang tercatat dan pengecualian saldo yang masih tertunda. Periksa bukti transaksi sebelum menyimpulkan.','This is not a simple net variance or an estimate of losses. Residual sums absolute order-level differences after accounting for recorded fee differences and excluding outstanding balances. Review evidence before concluding.')}</p>${terms(t('Selisih neto aktual − ekspektasi','Net variance actual − expected'),s.delta)}${terms(t('Saldo tertunda yang dikecualikan','Outstanding balances excluded'),s.outstanding)}${terms(t('Toleransi residual per pesanan','Residual tolerance per order'),report.tolerance)}${line(t('Pesanan di luar toleransi','Orders outside tolerance'),n(m.gaps))}${terms(t('Residual absolut','Absolute residual'),s.unexplained,'total')}${go('gap',t('Investigasi pesanan berselisih','Investigate orders with a gap'))}${btn('audit',t('Lihat audit data','View data audit'))}`;
  } else return;
  openModal(titles[which],body,true);
}
function overview() {
  const s=report.summary, m=metadata(), groups=m.groups.slice(0,6), divisor=s.orders||1;
  const maxGap=groups.reduce((max,g)=>g.gap>max?g.gap:max,0n);
  const percentage=number=>{
    const value=100*number/divisor,fmt=v=>v.toLocaleString(t('id-ID','en-US'),{maximumFractionDigits:1})+'%';
    return value>0&&value<.1?'<'+fmt(.1):value>99.9&&value<100?'>'+fmt(99.9):fmt(value);
  };
  const coverage=s.orders-m.groups.reduce((acc,g)=>acc+g.review,0);
  const priority=(key,title,val,description)=>`<button type="button" class="priority-item ${flag===key?'selected':''}" data-act="card:${key}" aria-pressed="${flag===key}" title="${esc(description)}"><span>${title}</span><strong>${n(val)}</strong><small>${description}</small></button>`;
  return `<section class="command-overview" aria-label="${t('Ringkasan cakupan','Coverage overview')}">
    <div class="panel overview-summary"><h2>${t('Prioritas investigasi','Investigation priorities')}</h2>
    <div class="priority-grid">${priority('unpaid',t('Belum cair','Unpaid'),s.unpaid,money(s.outstanding))}${priority('fee_review',t('Cek potongan','Review fees'),s.feeReview,t('Di luar toleransi','Outside tolerance'))}${priority('double_payout',t('Indikasi ganda','Possible duplicate'),s.doublePayout,t('Periksa bukti','Review evidence'))}</div>
    <div class="coverage-track" aria-hidden="true"><span style="width:${100*coverage/divisor}%"></span></div>
    <div class="coverage-caption"><span><b>${s.orders?esc(percentage(coverage)):'—'}</b> ${t('pesanan sesuai','orders matched')}</span><span><b>${n(s.orders-coverage)}</b> ${t('perlu diperiksa','needs review')}</span></div>
    <small>${t('Temuan dapat tumpang tindih. Residual mengecualikan saldo tertunda.','Findings may overlap. Residual excludes outstanding balances.')}</small></div>
    <div class="panel overview-channels"><div class="spread channel-title"><h2>${t('Residual absolut per kanal','Absolute residual by channel')}</h2>${btn('audit',t('Lihat audit','View audit'),'link')}</div>
    ${groups.length?`<div class="channel-grid">${groups.map(g=>`<div class="channel-summary"><div class="channel-name"><strong>${esc(g.market)}</strong><small>${n(g.review)} ${t('pesanan perlu diperiksa','orders to review')}</small></div><div class="channel-track" aria-hidden="true"><span style="width:${maxGap?100*Number(g.gap)/Number(maxGap):0}%"></span></div><b class="channel-value">${money(g.gap)}</b></div>`).join('')}</div>`:`<p class="muted">${t('Belum ada data dalam cakupan.','No data in scope.')}</p>`}
    <small>${t('Batang relatif terhadap kanal dengan residual absolut terbesar.','Bars are relative to the channel with the largest absolute residual.')}${m.groups.length>6?' '+t('6 kanal terbesar berdasarkan jumlah pesanan.','Top six channels by order count.'):''}</small></div></section>`;
}
function mobileSortOptions(refunds){
  const asc=t('naik','ascending'), desc=t('turun','descending');
  const fields=[['date',t('Tanggal','Date')],['order_id',t('ID pesanan','Order ID')],['market','Marketplace'],['expected',t('Neto diharapkan','Expected net')],['actual',t('Neto diterima','Received net')],...(refunds?[['refunded','Refund'],['crossPeriod',t('Periode','Period')]]:[['delta',t('Selisih neto','Net variance')],['residual',t('Sisa selisih','Residual')],['status','Status']])];
  return fields.flatMap(([key,name])=>[ [key+':desc',`${name} · ${desc}`],[key+':asc',`${name} · ${asc}`] ]);
}

// TraceFlow is navigational guidance over the existing reconciliation engine.
// Successful import/mapping is not proof of financial correctness or review.
function traceflowSteps(){
  const s=report.summary, review=s.orders-s.matched, m=metadata();
  const step=(action,num,title,caption,complete=false,current=false)=>`<button type="button" data-act="${action}" class="tf-step ${complete?'tf-complete':''} ${current?'tf-current':''}" ${current?'aria-current="step"':''}><span class="tf-step-index">${complete?'✓':num}</span><span class="tf-step-copy"><b>${title}</b><small>${caption}</small></span></button>`;
  return `<section class="tf-workflow" aria-label="${t('Tahapan kerja rekonsiliasi','Reconciliation workflow')}">${step('import','01',t('Impor','Import'),s.orders?t('Data tersedia','Data available'):t('Cakupan kosong','Empty scope'),s.orders>0)}${step('tf-mapping','02',t('Pemetaan','Mapping'),simulated?t('Format demo valid','Demo format valid'):t('Format diterima','Format accepted'),s.orders>0)}${step('tf-review','03',t('Rekonsiliasi','Reconcile'),t('Tinjau selisih','Review differences'),false,true)}${step('export','04',t('Laporan','Report'),t('Ekspor bukti','Export evidence'))}</section>
  <section class="tf-focus" aria-label="${t('Fokus pemeriksaan','Investigation focus')}"><div><span class="tf-kicker">${t('Fokus pemeriksaan','Investigation focus')}</span><h2><strong>${n(review)}</strong> ${t('pesanan perlu ditinjau','orders need review')}</h2><p>${n(m.gaps)} ${t('pesanan memiliki residual','orders have a residual')} · ${t('belum cair','outstanding')} ${money(s.outstanding)}.</p></div>${btn('tf-review',(review?t('Mulai pemeriksaan','Start reviewing'):t('Lihat daftar pesanan','View order list'))+' '+icon('right',16),'btn primary','aria-controls="reconciliation-ledger"')}</section>`;
}
let traceflowObserver;
function observeTraceflow(){
  traceflowObserver?.disconnect();
  const stream=$('.studio-branches');if(!stream||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  if(!('IntersectionObserver' in window)){stream.classList.add('tf-stream-visible');return;}
  traceflowObserver=new IntersectionObserver(entries=>{
    for(const entry of entries)if(entry.isIntersecting){entry.target.classList.add('tf-stream-visible');traceflowObserver?.unobserve(entry.target);}
  },{threshold:.1});
  traceflowObserver.observe(stream);
}
function traceflowReview(){
  view='transactions';resetFilters(report.summary.orders===report.summary.matched?'all':'review');render();
  const ledger=$('#reconciliation-ledger');ledger?.setAttribute('tabindex','-1');ledger?.focus({preventScroll:true});
  ledger?.classList.add('tf-arrival');ledger?.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth',block:'start'});
}

function render() {
  const activeAct=document.activeElement?.dataset?.act;
  const activeInDialog=dialog.contains(document.activeElement);
  const activeNav=document.activeElement?.closest('nav');
  document.documentElement.lang = lang;
  document.documentElement.dataset.theme=theme;
  document.querySelector('meta[name=color-scheme]').content=theme;
  const orderView = view === 'orders', transactions=view==='transactions', refunds = view === 'refunds';
  const studio=orderView||transactions;
  $('#app').classList.toggle('tf-studio',studio);
  const title = studio ? t('Rekonsiliasi · ruang kerja','Reconciliation workspace') : refunds ? t('Pelacakan refund','Refund tracking') : t('Audit data','Data audit');
  document.title = 'PayoutTrace · ' + title;
  $('#header').innerHTML = `<a class="skip-link" href="#app">${t('Langsung ke konten','Skip to content')}</a><div class="wrap">${btn('orders',logo+'<span class="brand-type"><strong>PayoutTrace</strong><small>STUDIO</small></span>','brand','aria-label="PayoutTrace"')}
    <nav aria-label="${t('Navigasi utama','Main navigation')}">${[['orders',t('Ringkasan','Summary')],['transactions',t('Rekonsiliasi','Reconciliation')],['refunds','Refund'],['audit',t('Audit data','Data audit')],['history',t('Riwayat','History')],['tools',t('Keuangan','Financial tools')]].map(([k,v]) => btn(k,'<span class="nav-icon">'+icon(({orders:'balance',transactions:'search',refunds:'refund',audit:'fee',history:'time',tools:'filter'})[k],18)+'</span>'+v,k===view?'on':'',k===view?'aria-current="page"':'')).join('')}</nav>
    <div class="group"><span class="indicator" title="${t('Diproses lokal, tanpa pengiriman data','Processed locally, no data transmitted')}">${icon('shield',17)}<span>${simulated?t('Data contoh','Sample data'):t('Data lokal','Local data')}</span></span>
    ${btn('theme',icon(theme==='dark'?'sun':'moon',18),'icon','aria-label="'+t('Ubah tema','Switch theme')+'" aria-pressed="'+(theme==='dark')+'"')}${btn('language',icon('globe',16)+lang.toUpperCase(),'link',`aria-label="${t('Switch to English','Beralih ke Bahasa Indonesia')}"`)}
    <button data-act="help" class="icon" aria-label="${t('Panduan','Help')}" title="${t('Panduan','Help')}">${icon('help',21)}</button></div></div>`;
  const base = report.rows.filter(r=>!refunds || r.refunded);
  const matches = base.filter(r=>!r.flags.length).length;
  const markets = [...new Set(base.map(r=>r.market))].sort();
  const tabs = [['all',t('Semua','All'),base.length],['review',t('Perlu diperiksa','Needs review'),base.length-matches],['matched',t('Sesuai','Matched'),matches]];
  const cutoff = report.asOf === '9999-12-31' ? t('Semua tanggal','All dates') : day(report.asOf);
  $('#app').innerHTML = `<section class="hero spread"><div class="hero-copy">
    <div class="studio-kicker"><span class="studio-marker"></span>${simulated?t('DEMO SINTETIS','SYNTHETIC DEMO'):t('DATA LOKAL','LOCAL DATA')} · ${n(base.length)} ${t('pesanan','orders')} <span class="market-count">· ${n(markets.length)} marketplace</span></div>
    <h1>${title}</h1>
    <p class="hero-description">${studio?t('Selesaikan peninjauan data dalam alur yang terarah.','Review your reconciliation in a clear workflow.'):refunds?t('Telusuri refund dari periode asal hingga mutasi terkait.','Trace refunds from their original period to related settlements.'):t('Periksa cakupan data, potongan, dan mutasi yang tidak dapat dicocokkan.','Inspect data coverage, fees, and events that cannot be matched.')}</p></div>
    <div class="flex actions">${btn('import',icon('upload')+t('Impor data','Import data'))}${btn('export',t('Ekspor laporan','Export report')+icon('arrow',15),'btn primary')}</div></section>
    <div class="scope-bar"><label for="store-scope">${t('Cakupan toko','Store scope')}</label>${fmtSelect('store-scope',t('Cakupan toko','Store scope'),[['',t('Semua toko · agregat','All stores · aggregate')],...storeOptions()],storeScope)}${btn('settings',cutoff+icon('down',14),'btn','aria-label="'+t('Atur batas tanggal dan toleransi','Set cutoff and tolerances')+'"')}<small>${t('Ringkasan, audit, dan ekspor mengikuti cakupan toko ini.','Summary, audit and exports follow this store scope.')}</small></div>
    ${notice()}${view==='audit'?auditView():(studio?traceflowSteps()+fundsFlow('summary'):cards())+`<section class="panel ledger ${studio?'receipt-layout':''}" id="reconciliation-ledger"><div class="ledger-main"><div class="ledger-heading spread"><div><h2>${refunds?t('Jejak refund','Refund ledger'):t('Daftar kasus rekonsiliasi','Reconciliation cases')}</h2><p class="muted">${t('Pilih pesanan untuk memeriksa rincian dan bukti transaksi.','Select an order to inspect receipt and evidence.')}</p></div><span class="ledger-unit">IDR <span>·</span> ${t('rupiah bulat','whole rupiah')}</span>${studio?btn('receipt-jump',t('Rincian','Receipt')+' '+icon('down',13),'btn receipt-jump','aria-controls="receipt-preview"'):''}</div><div class="toolbar spread">
      <div class="tabs">${tabs.map(([k,v,c])=>btn('tab:'+k,v+' <span>'+n(c)+'</span>',tab===k&&!flag?'on':'',`aria-pressed="${tab===k&&!flag}"`)).join('')}</div>
      <div class="tools flex"><label class="search">${icon('search',17)}<input type="search" id="search" placeholder="${t('Cari ID, tanggal, nominal atau toko','Find ID, date, amount or store')}" value="${esc(query)}" aria-label="${t('Cari pesanan','Search orders')}"></label>
      ${fmtSelect('market','Marketplace',[['',t('Semua kanal','All channels')],...markets.map(m=>[m,m])],market)}
      ${btn('filter',icon('filter',17)+t('Filter','Filters')+(flag?' • 1':''),'btn '+(flag?'active':''))}
      <span class="mobile-sort">${fmtSelect('mobile-sort',t('Urutkan pesanan','Sort orders'),mobileSortOptions(refunds),sortField+':'+(descending?'desc':'asc'))}</span></div>
    </div><div id="result-status" class="sr-only" role="status"></div><div id="results"></div></div>${studio?'<aside id="receipt-preview" class="receipt-preview" tabindex="-1" aria-label="'+t('Rincian pesanan','Order receipt')+'"></aside>':''}</section>`}
    ${studio?fundsFlow('flow')+overview():''}
    <footer class="spread bottom"><span class="flex">${icon('shield',15)}<span>${t('Data diproses di perangkat ini.','Processed on this device.')} <span class="footer-divider">·</span> PayoutTrace ${esc(APP_VERSION)}</span></span><div class="flex footer-actions">${simulated?'':btn('demo',t('Hapus data lokal','Clear local data'),'link')}${btn('help',t('Panduan rekonsiliasi','Reconciliation guide')+' '+icon('help',15),'link')}</div></footer>`;
  if (view !== 'audit') refresh();
  observeTraceflow();
  if (activeAct && !activeInDialog && !dialog.open) restoreAction(activeAct,activeNav?'nav':'');
}
function restoreAction(act, container='') {
  const target=[...document.querySelectorAll((container?container+' ':'')+'[data-act]')].find(el=>el.dataset.act===act&&!el.disabled&&el.getClientRects().length);
  if(target){target.focus({preventScroll:true});return true;}
  return false;
}
function filterOptions() {
  const codes = metadata().codes;
  const options = [['',t('Semua status','All statuses')],['gap',t('Selisih belum terjelaskan','Unexplained difference')]];
  if (view==='refunds') options.push(['refunded',t('Semua refund','All refunds')],['cross',label('period')],['same',label('same')],['refundReview',t('Refund perlu diperiksa','Review refunds')]);
  return options.concat(codes.map(k=>[k,label(k)]));
}
function accepts(row) {
  if (view==='refunds' && !row.refunded) return false;
  if (market && row.market!==market) return false;
  if (query && ![row.order_id,row.shop,row.market,row.date,String(row.expected),String(row.actual),money(row.expected),...row.events.map(e=>e.event_id)].some(v=>v.toLowerCase().includes(query.trim().toLowerCase()))) return false;
  if (tab==='review' && !row.flags.length || tab==='matched' && row.flags.length) return false;
  switch(flag) {
    case '': case 'refunded': return true;
    case 'refundReview': return row.flags.length>0;
    case 'cross': return row.crossPeriod;
    case 'same': return !row.crossPeriod;
    case 'gap': return Math.abs(row.residual)>report.tolerance;
    default: return row.flags.includes(flag);
  }
}
function refresh() {
  const activeAct=document.activeElement?.dataset?.act;
  const refunds = view==='refunds';
  filtered = report.rows.filter(accepts);
  const dir = descending ? -1 : 1;
  filtered.sort((a,b)=>dir*compare(a[sortField],b[sortField]) || compare(a.order_id,b.order_id));
  const count=filtered.length;
  page=Math.max(0,Math.min(page,Math.ceil(count/pageSize)-1));
  const start = page * pageSize,end = Math.min(start+pageSize,count);
  const selectedLabel = filterOptions().find(([k])=>k===flag)?.[1] || label(flag);
  const filteredInfo = !flag ? '' : `<div class="flex" style="padding:12px 18px">${btn('reset',esc(selectedLabel)+' · '+n(count)+icon('close',14),'chip green')}</div>`;
  const head = (k,v,cls='')=>`<th scope="col" class="${cls}" ${sortField===k?'aria-sort="'+(descending?'descending':'ascending')+'"':''}>${btn('sort:'+k,v+icon(sortField===k?'down':'sort',13),'sort-label')}</th>`;
  const variance = t('Selisih neto','Net variance');
  const table = `<div class="scroll"><table class="list" aria-label="${refunds?t('Daftar refund','Refund records'):t('Daftar pesanan','Order records')}"><thead><tr>
    ${head('order_id',t('ID pesanan','Order ID'))}${head('market','Marketplace')}${head('date',t('Tanggal','Date'))}
    ${head('expected',t('Diharapkan','Expected'),'num')}${head('actual',t('Diterima','Received'),'num')}
    ${refunds?head('refunded','Refund','num'):head('delta',variance,'num')+head('residual',t('Sisa selisih','Residual'),'num')}
    ${refunds?head('crossPeriod',t('Periode','Period')):head('status','Status')}<th></th></tr></thead>
    <tbody>${filtered.slice(start,end).map((r,i)=>{
      const color = ({'Shopee':'#ef542b','Tokopedia':'#23a462','TikTok Shop':'#192333'})[r.market];
      const brand = typeof color==='string' ? color : '#577493';
      return `<tr data-row="${start+i}" class="${disputeKey(r)===receiptKey?'receipt-selected':''}">
        <td><button type="button" class="order-link" data-act="detail:${start+i}" aria-label="${esc(t('Lihat pesanan','View order')+' '+r.order_id+' · '+r.market+' · '+r.shop)}">${esc(r.order_id)}</button><small class="order-date-compact">${day(r.date)}</small></td>
        <td class="seller"><span class="flex"><span class="channel" style="background:${brand}">${esc(r.market==='TikTok Shop'?'♪':r.market.slice(0,1).toUpperCase())}</span>${esc(r.market)}</span></td>
        <td class="mobile-date muted">${day(r.date)}</td><td class="num mobile-hide">${money(r.expected)}</td><td class="num mobile-hide">${money(r.actual)}</td>
        ${refunds?`<td class="num show" data-label="Refund">${money(r.refunded)}</td>`:`<td class="num show ${r.delta? r.delta<0?'negative':'positive':'zero'}" data-label="${variance}">${signedMoney(r.delta)}</td><td class="num residual ${r.residual?'negative':'zero'}" data-label="${t('Sisa selisih','Residual')}">${signedMoney(r.residual)}</td>`}
        <td class="statusbox">${status(refunds?r.crossPeriod?'period':'same':r.status)}${disputes.has(disputeKey(r))?'<span class="dispute-tag">'+esc(disputeLabel(disputes.get(disputeKey(r)).status))+'</span>':''}</td>
        <td class="mobile-hide">${icon('right',16)}</td></tr>`;
    }).join('')}</tbody></table></div>
    <div class="pages spread"><span class="muted">${n(start+1)}–${n(end)} ${t('dari','of')} ${n(count)} ${t('pesanan','orders')}</span>
      <span class="flex"><button class="btn" data-act="prev" aria-label="${t('Sebelumnya','Previous')}" ${page?'':'disabled'}>${icon('left',15)}</button>
      ${page+1} / ${n(Math.ceil(count/pageSize))}<button class="btn" data-act="next" aria-label="${t('Berikutnya','Next')}" ${end>=count?'disabled':''}>${icon('right',15)}</button></span></div>`;
  if($('#mobile-sort'))$('#mobile-sort').value=sortField+':'+(descending?'desc':'asc');
  $('#result-status').textContent=n(count)+' '+t('pesanan sesuai filter','orders match filters');
  $('#results').innerHTML = filteredInfo + (count ? table : `<div class="empty"><h3>${t('Tidak ada pesanan yang cocok','No matching orders')}</h3><p class="muted">${t('Periksa filter, pencarian, atau batas tanggal.','Check filters, search, or the cutoff date.')}</p>${btn('reset',t('Hapus filter','Clear filters'))}</div>`);
  renderReceipt();
  syncMobileSortTargets();
  if(activeAct&&!dialog.open&&!restoreAction(activeAct)&&['prev','next'].includes(activeAct)) restoreAction(activeAct==='prev'?'next':'prev');
}
let modalOpener;
function openModal(title, content, drawer=false) {
  if(!dialog.open) modalOpener=document.activeElement;
  dialog.removeAttribute('aria-busy');
  dialog.className = drawer ? 'drawer' : '';
  dialog.innerHTML = `<div class="dialog-head spread"><h2 id="title">${esc(title)}</h2>
    <button type="button" class="icon" data-act="close" aria-label="${t('Tutup','Close')}">${icon('close',20)}</button></div>
    <div class="dialog-body">${content}</div>`;
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
  dialog.querySelector('[data-act="close"]')?.focus({preventScroll:true});
}
function disputeLabel(value){return ({open:t('Dibuka','Open'),submitted:t('Diajukan','Submitted'),resolved:t('Selesai','Resolved')})[value]||t('Belum ditandai','Not tracked');}
function receipt(r){
  return `<div class="receipt-paper"><div class="receipt-head"><span>${t('Pesanan terpilih','Selected order')}</span><b>#${esc(r.order_id)}</b></div><div class="receipt-body"><p class="muted">${esc(r.market)} · ${esc(r.shop)} · ${day(r.date)}</p>
  ${line(t('Penjualan bruto','Gross sales'),money(r.gross))}
  ${r.fees.filter(f=>f.expected!==0).map(f=>line(label(f.name),signedMoney(-f.expected))).join('')}
  ${line('Refund',signedMoney(r.refunded?-r.refunded:0))}
  ${line(t('Dana seharusnya','Expected net'),money(r.expected),'receipt-total')}
  ${line(t('Dana diterima','Received net'),money(r.actual))}
  <div class="receipt-difference">${line(t('Selisih neto','Net variance'),signedMoney(r.delta))}${line(t('Residual setelah koreksi','Adjusted residual'),signedMoney(r.residual))}${status(r.status)}${r.flags.includes('unpaid')?'<small>'+t('Saldo belum cair bukan kerugian.','Outstanding balance is not a loss.')+'</small>':''}</div></div></div>`;
}
function renderReceipt(){
  const panel=$('#receipt-preview');if(!panel)return;
  const current=filtered.slice(page*pageSize,(page+1)*pageSize).find(r=>disputeKey(r)===receiptKey)||filtered[page*pageSize];
  if(!current){panel.innerHTML='<p class="muted">'+t('Tidak ada transaksi dalam filter.','No matching transactions.')+'</p>';return;}
  receiptKey=disputeKey(current);
  const prior=panel.dataset.selectedKey;
  const key=disputeKey(current);
  panel.dataset.selectedKey=key;
  panel.innerHTML=`<div class="tf-evidence-title">${icon('fee',16)} <b>${t('Bukti transaksi','Transaction evidence')}</b></div>`+receipt(current)+btn('receipt-detail',icon('search')+t('Periksa transaksi','Inspect transaction'),'btn primary');
  if(prior!==key){panel.classList.remove('tf-case-enter');void panel.offsetWidth;panel.classList.add('tf-case-enter');}
  for(const el of document.querySelectorAll('[data-row]'))el.classList.toggle('receipt-selected',disputeKey(filtered[Number(el.dataset.row)])===receiptKey);
}
function detail(r) {
  receiptKey=disputeKey(r);if($('#receipt-preview')?.dataset.selectedKey!==receiptKey)renderReceipt();
  const explanation = r.flags.includes('unpaid') ?
    t('Belum ada pencairan. Saldo tertunda dipisahkan dari selisih belum terjelaskan.','No payout. Outstanding amounts are separate from unexplained differences.') :
    r.flags.includes('double_payout') ?
      t('Beberapa ID pencairan menghasilkan pembayaran berlebih. Cocokkan ID mutasi dengan rekening sebelum mengambil tindakan.','Several payout IDs produced an overpayment. Check bank statements before acting.') :
      r.flags.includes('fee_review') ? t('Bandingkan setiap komponen dengan perjanjian biaya toko.','Compare each fee against the store agreement.') :
        r.flags.length ? t('Cek tanggal, potongan, refund, dan mutasi yang belum masuk.','Check dates, fees, refunds and missing entries.') :
          t('Neto dan biaya sesuai toleransi.','Net and fees are within tolerance.');
  const settled = r.events.some(e=>e.kind==='payout');
  openModal(r.order_id, `<div class="muted">${esc(r.market)} · ${esc(r.shop)} · ${day(r.date)}</div>
    ${(r.flags.length?r.flags:['matched']).map(status).join('')}${r.crossPeriod?status('period'):''}
    <p class="info">${explanation}</p>
    ${line(t('Nilai bruto','Gross'),money(r.gross))}${line(t('Potongan acuan','Expected fees'),money(r.plannedFees))}
    ${line('Refund',money(r.refunded))}${line(t('Neto diharapkan','Expected net'),money(r.expected),'total')}
    ${line(t('Pencairan masuk','Payout credits'),money(r.credits))}${line(t('Debit keluar','Debits'),money(r.debits))}
    ${line(t('Neto diterima','Net received'),money(r.actual))}${line(t('Selisih neto','Net variance'),signedMoney(r.delta))}
    ${line(t('Sisa setelah koreksi biaya dan saldo tertunda','Residual after fees and pending amounts'),signedMoney(r.residual),'total')}
    <h3>${t('Komponen biaya','Fee breakdown')}</h3>
    <div class="scroll"><table><thead><tr><th>${t('Biaya','Fee')}</th><th class="num">${t('Acuan','Expected')}</th><th class="num">${t('Aktual','Actual')}</th><th class="num">${t('Selisih','Variance')}</th></tr></thead>
    <tbody>${r.fees.map(f=>`<tr><td>${label(f.name)}</td><td class="num">${money(f.expected)}</td><td class="num">${settled?money(f.charged):'—'}</td><td class="num ${settled&&Math.abs(f.delta)>report.feeTolerance?'negative':''}">${settled?money(f.delta):'—'}</td></tr>`).join('')}</tbody></table></div>
    <h3>${t('Jejak transaksi','Transaction trail')}</h3>
    <div class="muted">${t('Pesanan','Order')} · ${esc(r.source)}</div>
    ${r.events.map(e=>`<div class="event"><span class="dot"></span><div><b>${label(e.kind)}</b> · ${day(e.date)}<br><small>${esc(e.event_id)} · ${esc(e.source)}</small>${e.kind==='payout'?`<div class="event-fees">${components.filter(c=>e[c]).map(c=>`${esc(label(c))}: ${money(e[c])}`).join(' · ')||t('Tanpa potongan tercatat','No recorded fees')}</div>`:''}</div><b>${money(e.amount)}</b></div>`).join('') || '<p>—</p>'}
    <h3>${t('Pelacakan sengketa lokal','Local dispute tracking')}</h3>
    ${simulated?'<p class="muted">'+t('Pelacakan hanya tersedia untuk data impor; demo tidak menyimpan sengketa.','Tracking is available for imported data only; demo never saves disputes.')+'</p>':`<label>${t('Status sengketa','Dispute status')}${fmtSelect('dispute-status',t('Status sengketa','Dispute status'),[['',t('Tidak dilacak','Not tracked')],['open',disputeLabel('open')],['submitted',disputeLabel('submitted')],['resolved',disputeLabel('resolved')]],disputes.get(disputeKey(r))?.status||'')}</label><label>${t('Catatan bukti (lokal, opsional)','Evidence note (local, optional)')}<textarea id="dispute-note" maxlength="2000" rows="3">${esc(disputes.get(disputeKey(r))?.note||'')}</textarea></label>${btn('save-dispute',t('Simpan status sesi','Save session status'),'btn primary')}<p class="muted">${t('Tidak dikirim ke marketplace. Simpan snapshot Riwayat untuk membuka kembali.','Not sent to marketplace. Save a History snapshot to restore later.')}</p>`}
    ${btn('single',icon('download')+t('Unduh detail JSON','Download detail JSON'))}`,true);
}
function saveFile(name, text, mime='application/json') {
  const url=URL.createObjectURL(new Blob([text],{type:mime+';charset=utf-8'}));
  const a=document.createElement('a'); a.href=url; a.download=name; a.click();
  setTimeout(()=>URL.revokeObjectURL(url),5000);
}
const saveCSV = (name,text)=>saveFile(name,'\uFEFF'+text,'text/csv');
const profileOptions = () => Object.keys(profiles).map(key=>[key,({standard:t('Standar · CSV atau JSON','Standard · CSV or JSON'),indonesia:'Indonesia · CSV (;)',odoo:'Odoo · sale.order + events'})[key]||key]).concat([['custom',t('Plugin JSON sendiri','Custom JSON plugin')]]);
const sizeLabel = bytes=>bytes<1024?`${n(bytes)} B`:bytes<1024*1024?`${n(Math.ceil(bytes/1024))} KB`:`${(bytes/1024/1024).toFixed(1)} MB`;
const maxImportBytes=64*1024*1024, maxSessionBytes=128*1024*1024, maxImportRows=250000, maxFiles=100;
function importDialog() {
  openModal(t('Impor laporan','Import reports'),`
    <p class="muted">${t('Pilih CSV UTF-8, XLSX, atau JSON (array). Kamu dapat menggabungkan berkas berbeda format dan beberapa periode tanpa mengirim data ke internet.','Choose UTF-8 CSV, XLSX, or JSON (array). Combine file formats and periods without sending data to the internet.')}</p>
    <label>${t('Format default laporan','Default report format')}${fmtSelect('profile',t('Format default laporan','Default report format'),profileOptions(),'standard')}</label>
    <p class="micro">${t('Templat bawaan merupakan pemetaan contoh, bukan jaminan kompatibilitas ekspor vendor terbaru. Tinjau nama kolom sebelum impor.','Built-in templates are example mappings, not a guarantee of compatibility with current vendor exports. Review the column names before importing.')}</p>
    <div id="custom" hidden><label>Plugin JSON<input type="file" id="plugin" accept=".json"></label></div>
    <label>1. ${t('Pesanan','Orders')}<input type="file" id="orders" multiple accept=".csv,.json,.txt,.tsv,.xlsx"></label><div id="orders-profiles" class="file-profiles"></div>
    <label>2. ${t('Mutasi pencairan, refund, dan debit','Payout, refund and debit events')}<input type="file" id="events" multiple accept=".csv,.json,.txt,.tsv,.xlsx"></label><div id="events-profiles" class="file-profiles"></div>
    <div class="flex templates">${btn('templateOrders',icon('download',15)+' orders.csv','link')}${btn('templateEvents',icon('download',15)+' events.csv','link')}</div>
    ${simulated?'':`<label class="check"><input type="checkbox" id="append">${t('Tambahkan ke data lokal saat ini','Append to current local data')}</label>`}
    <div class="privacy-note"><b>${t('Privasi & batas impor','Privacy & import limits')}</b><p>${t('Tanpa penyimpanan permanen. Templat memakai format standar. Data hilang saat halaman ditutup atau dimuat ulang; simpan laporan asli. Maks. 100 berkas / 64 MB per impor, total 128 MB per sesi dan 250.000 baris mentah.','No persistent storage. Templates use the standard format. Data clears when the page closes or reloads; keep original exports. Max 100 files / 64 MB per import, 128 MB per session and 250,000 raw rows.')}</p></div>
    <div id="progress" class="progress" role="status" aria-live="polite"></div><div id="error" class="error" role="alert"></div>${btn('run',t('Jalankan rekonsiliasi','Run reconciliation'),'btn primary')}
    ${simulated?'':btn('demo',t('Hapus data lokal dan buka simulasi','Clear local data and load demo'))}`);
}
function renderFileProfiles(type) {
  const target=$('#'+type+'-profiles');
  const files=[...$('#'+type).files];
  if(files.length>maxFiles){target.textContent=t('Batas jumlah berkas terlampaui.','File count limit exceeded.');syncCustom();return;}
  target.innerHTML=files.length?`<p class="micro">${t('Format setiap berkas (opsional)','Per-file format (optional)')}</p>${files.map((file,index)=>`<label class="file-profile"><span><strong title="${esc(file.name)}">${esc(file.name)}</strong><small>${sizeLabel(file.size)}</small></span>${fmtSelect(`${type}-profile-${index}`,t('Format untuk','Format for')+' '+file.name,[['',t('Gunakan default','Use default')],...profileOptions()],'')}</label>`).join('')}`:'';
  syncCustom();
}
function syncCustom(){
  const custom=$('#custom');if(!custom)return;
  custom.hidden=$('#profile').value!=='custom'&&![...dialog.querySelectorAll('.file-profile select')].some(select=>select.value==='custom');
}
const fileText = async f=>new TextDecoder('utf-8',{fatal:true}).decode(await f.arrayBuffer());
const yieldUI=()=>new Promise(resolve=>setTimeout(resolve,0));
async function importFiles() {
  const trigger = $('[data-act="run"]');
  const message = $('#error'), progress=$('#progress');
  trigger.disabled=true; message.textContent='';
  const controls=[...dialog.querySelectorAll('input,select,[data-act="demo"]')];
  for(const control of controls)control.disabled=true;
  dialog.setAttribute('aria-busy','true');
  const alive=()=>dialog.open&&trigger.isConnected;
  try {
    const append=$('#append')?.checked;
    const files={orders:[...$('#orders').files],events:[...$('#events').files]};
    const fileCount=files.orders.length+files.events.length;
    const bytes=[...files.orders,...files.events].reduce((acc,f)=>acc+f.size,0);
    if ((!append&&!files.orders.length)||!fileCount) throw new Error(t('Pilih berkas pesanan atau tambahkan mutasi ke data yang ada.','Choose an orders file or append events to existing orders.'));
    if(fileCount>maxFiles||bytes>maxImportBytes||(append?dataBytes:0)+bytes>maxSessionBytes) throw new Error(t('Batas impor berkas terlampaui. Kurangi jumlah atau ukuran berkas.','Import file limit exceeded. Reduce the number or size of files.'));
    const selections=Object.fromEntries(['orders','events'].map(type=>[type,files[type].map((file,index)=>$('#'+type+'-profile-'+index)?.value||$('#profile').value)]));
    let custom;
    if([...selections.orders,...selections.events].includes('custom')) {
      const file=$('#plugin').files[0];
      if (!file) throw new Error(t('Pilih konfigurasi JSON.','Select JSON configuration.'));
      if(file.size>1024*1024) throw new Error(t('Plugin JSON maksimal 1 MB.','JSON plugin max 1 MB.'));
      custom=JSON.parse(await fileText(file));
    }
    const next=append?{...data}:{};
    next.orders=append?[...data.orders]:[]; next.events=append?[...data.events]:[];
    let rawCount=next.orders.length+next.events.length, done=0;
    for(const type of ['orders','events']) {
      for(const [index,file] of files[type].entries()) {
        progress.textContent=t('Membaca','Reading')+` ${done+1}/${fileCount}: ${file.name}`;
        await yieldUI(); if(!alive())return;
        const selected=selections[type][index];
        const profile=selected==='custom'?custom:selected;
        const isXLSX=/\.xlsx$/i.test(file.name);
        if(isXLSX&&typeof readExcelReport!=='function')throw Error(t('Pembaca XLSX belum tersedia pada build ini.','XLSX reader unavailable in this build.'));
        const parsed=isXLSX?await readExcelReport(await file.arrayBuffer(),type,profile,file.name):readReport(await fileText(file),type,profile,file.name);
        rawCount+=parsed.length;
        if(rawCount>maxImportRows) throw new Error(t('Batas 250.000 baris terlampaui. Kurangi data dan coba lagi.','250,000 row limit exceeded. Reduce the data and try again.'));
        // Avoid spread into function arguments for large input arrays.
        for(const row of parsed) next[type].push(row);
        done++;
      }
    }
    if(!next.orders.length) throw new Error(t('Tidak ada baris pesanan.','No order rows.'));
    progress.textContent=t('Memeriksa dan merekonsiliasi data…','Checking and reconciling data…');
    await yieldUI(); if(!alive())return;
    const checked=reconcile(next);
    if(!alive())return;
    dataBytes=(append?dataBytes:0)+bytes; data=next; storeScope=''; receiptKey=''; if(!append)disputes.clear(); report=checked; simulated=false; closeModal(()=>navigate('orders'));
  } catch(error) {if(alive()){message.textContent=error.message;progress.textContent='';}}
  finally {trigger.disabled=false;for(const control of controls)control.disabled=false;if(trigger.isConnected)dialog.removeAttribute('aria-busy');}
}

function historyDialog(){
  openModal(t('Riwayat ruang kerja','Workspace history'),`<p class="info">${t('Data hanya di memori sesi. Unduh snapshot JSON untuk menyimpan riwayat dan membukanya kembali di perangkat ini. Tidak ada penyimpanan browser otomatis.','Data stays in session memory. Download a JSON snapshot to keep history and reopen it on your device. No automatic browser storage.')}</p>
  <p>${t('Snapshot memuat semua toko dari dataset impor, termasuk sumber, batas tanggal, dan catatan sengketa. Simpan file secara privat.','Snapshot contains all stores in the imported dataset, including sources, cutoff and dispute notes. Store it privately.')}</p>
  ${simulated?'<p class="muted">'+t('Mode demo: snapshot data sintetis tidak dibuat.','Demo mode: synthetic snapshots are not saved.')+'</p>':btn('snapshot-save',icon('download')+t('Unduh snapshot','Download snapshot'),'btn primary')}
  <label>${t('Buka snapshot PayoutTrace','Open PayoutTrace snapshot')}<input type="file" id="snapshot-file" accept=".json,application/json"></label>
  <label class="checkbox"><input type="checkbox" id="snapshot-confirm"> ${t('Saya setuju mengganti dataset sesi ini (file asli tetap aman).','I agree to replace this session data (original files remain unchanged).')}</label>
  <p id="snapshot-error" role="alert" class="error"></p>${btn('snapshot-load',t('Pulihkan snapshot','Restore snapshot'),'btn primary')}`);
}
function saveSnapshot(){
  if(simulated)return;
  const content=JSON.stringify({format:'payouttrace-workspace',version:1,savedAt:new Date().toISOString(),data,disputes:[...disputes.entries()]});
  if(new Blob([content]).size>maxSessionBytes){$('#snapshot-error').textContent=t('Snapshot melebihi 128 MiB. Pisahkan data sebelum menyimpan.','Snapshot exceeds 128 MiB. Split the source data before saving.');return;}
  saveFile('payouttrace-workspace-'+new Date().toISOString().slice(0,10)+'.json',content);
}
async function loadSnapshot(){
  const file=$('#snapshot-file').files[0], error=$('#snapshot-error'), trigger=$('[data-act="snapshot-load"]');
  if(!file||!$('#snapshot-confirm').checked){error.textContent=t('Pilih file dan konfirmasi penggantian sesi.','Choose a file and confirm session replacement.');return;}
  trigger.disabled=true;
  try{
    if(file.size>maxSessionBytes)throw Error(t('File snapshot terlalu besar (maks. 128 MiB).','Snapshot too large (max. 128 MiB).'));
    const raw=await fileText(file),snap=JSON.parse(raw);if(!dialog.open||!trigger.isConnected)return;
    validateJsonTokens(raw,new Set());
    // Snapshot v1 only emits whole JSON numbers, never fractional/exponent literals.
    for(const part of raw.matchAll(/"(?:[^"\\]|\\[\s\S])*"|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/g)){
      const value=part[0];if(value[0]!=='"'&&(!/^-?\d+$/.test(value)||!Number.isSafeInteger(Number(value))))throw Error(t('Nominal snapshot tidak valid.','Invalid snapshot number.'));
    }
    if(!snap||snap.format!=='payouttrace-workspace'||snap.version!==1||!snap.data||!Array.isArray(snap.data.orders)||!Array.isArray(snap.data.events)||snap.data.orders.length===0||snap.data.orders.length+snap.data.events.length>maxImportRows||!Array.isArray(snap.disputes)||snap.disputes.length>maxImportRows)throw Error(t('Format snapshot tidak valid.','Invalid snapshot format.'));
    const next={orders:snap.data.orders,events:snap.data.events,asOf:snap.data.asOf,tolerance:snap.data.tolerance,feeTolerance:snap.data.feeTolerance};
    const checked=reconcile(next),allowed=new Set(next.orders.map(disputeKey)),tracks=new Map();
    for(const item of snap.disputes){
      if(!Array.isArray(item)||item.length!==2||!allowed.has(item[0])||tracks.has(item[0])||!item[1]||!['open','submitted','resolved'].includes(item[1].status)||typeof item[1].note!=='string'||item[1].note.length>2000)throw Error(t('Catatan sengketa tidak valid.','Invalid dispute record.'));
      tracks.set(item[0],{status:item[1].status,note:item[1].note});
    }
    data=next;report=checked;disputes=tracks;storeScope='';receiptKey='';dataBytes=file.size;simulated=false;closeModal(()=>navigate('orders'));
  }catch(e){if(trigger.isConnected)error.textContent=e.message;}finally{trigger.disabled=false;}
}

function helpDialog() {
  openModal(t('Panduan rekonsiliasi','Reconciliation guide'),`
    <h3>01 · ${t('Siapkan laporan','Prepare reports')}</h3>
    <p>${t('Unduh templat dari Impor data. Gunakan satu baris per pesanan. Cocokkan kanal, toko, dan ID pesanan persis. Tanggal standar YYYY-MM-DD, nominal rupiah bulat. Isi biaya yang tidak berlaku dengan 0.','Download templates under Import data. Use one row per order. Match market, shop and order ID exactly. Use YYYY-MM-DD dates, whole IDR and zeros for absent fees.')}</p>
    <h3>02 · ${t('Pisahkan refund dan arus kas','Separate refunds and cash flow')}</h3>
    <p>${t('payout adalah dana bersih masuk, refund mengurangi hak penjual, dan debit adalah uang yang ditarik kembali. Semuanya bernominal positif. Jika refund sudah memotong payout, jangan masukkan debit terpisah. Sertakan laporan bulan asal.','payout is net cash in, refund reduces the entitlement, debit is an actual clawback. Enter positive amounts. If the payout is already net of a refund, omit a separate debit. Include the original month.')}</p>
    <h3>03 · ${t('Baca selisih','Read the differences')}</h3>
    <p>${t('Neto diharapkan = bruto − biaya acuan − refund. Diterima = payout − debit. Selisih tabel = diterima − diharapkan. Kartu selisih menjumlahkan nilai absolut sisa di luar toleransi setelah koreksi beda biaya, tanpa saldo belum cair dan mutasi tanpa pesanan.','Expected = gross − planned fees − refunds. Received = payouts − debits. Table variance = received − expected. The difference card sums absolute residuals beyond tolerance after fee correction, excluding unpaid orders and unlinked events.')}</p>
    <p>${t('Klik satu pesanan untuk melihat seluruh temuan. Indikasi ganda perlu diverifikasi. Impor berulang hanya dihitung sekali. Lihat Audit data untuk rincian.','Open an order for all flags. Verify potential double payouts. Identical repeated rows count once. See Data audit for details.')}</p>
    ${btn('settings',icon('filter')+t('Batas tanggal dan toleransi','Cutoff and tolerances'))}
    <p class="muted">PayoutTrace ${esc(APP_VERSION)} · MIT · IDR</p>`);
}

let selected;
function action(key) {
  if(key.startsWith('fin:')&&typeof financialToolAction==='function'){financialToolAction(key);return;}
  const [cmd,arg]=key.split(':');
  switch(cmd){
    case 'theme':theme=theme==='light'?'dark':'light';document.documentElement.dataset.theme=theme;document.querySelector('meta[name=color-scheme]').content=theme;{const toggle=$('[data-act="theme"]');toggle.setAttribute('aria-pressed',theme==='dark');toggle.innerHTML=icon(theme==='dark'?'sun':'moon',18);}break;
    case 'history':historyDialog();break;
    case 'snapshot-save':saveSnapshot();break;
    case 'snapshot-load':loadSnapshot();break;
    case 'tools':if(typeof openFinancialTools==='function')openFinancialTools();else openModal(t('Keuangan lanjutan','Financial tools'),'<p>'+t('Alat pengembangan belum tersedia.','Tools are not available in this build.')+'</p>');break;
    case 'tf-review':traceflowReview();break;
    case 'tf-mapping':importDialog();$('#profile')?.focus({preventScroll:true});break;
    case 'receipt-jump':{const receiptPanel=$('#receipt-preview');if(receiptPanel){receiptPanel.focus({preventScroll:true});receiptPanel.scrollIntoView({behavior:'instant',block:'start'});}break;}
    case 'receipt-detail':{selected=filtered.find(r=>disputeKey(r)===receiptKey);if(selected)detail(selected);break;}
    case 'save-dispute':if(selected&&!simulated){const value=$('#dispute-status').value;const note=$('#dispute-note').value;
      if(value)disputes.set(disputeKey(selected),{status:value,note});else disputes.delete(disputeKey(selected));closeModal(refresh);}break;
    case 'language': lang=lang==='id'?'en':'id';render();break;
    case 'orders': case 'transactions': case 'refunds': case 'audit': if(dialog.open)closeModal(()=>navigate(cmd,true));else navigate(cmd,true);break;
    case 'flow':case 'bridge':flowDetail(arg);break;
    case 'flowOrders':closeModal(()=>{view='transactions';resetFilters();if(arg!=='all')flag=arg;render();$('#app').focus({preventScroll:true});$('#reconciliation-ledger')?.scrollIntoView({behavior:'instant',block:'start'});});break;
    case 'tab': resetFilters(arg);render();break;
    case 'card': {
      const next=arg===flag?'':arg;
      resetFilters();flag=next;render();if(['orders','transactions'].includes(view))$('#reconciliation-ledger')?.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth',block:'start'});break;
    }
    case 'reset':resetFilters();render();break;
    case 'prev':case 'next':page+=cmd==='next'?1:-1;refresh();break;
    case 'sort':descending=sortField===arg?!descending:false;sortField=arg;page=0;refresh();break;
    case 'detail':{selected=filtered[Number(arg)];if(selected)detail(selected);break;}
    case 'close':closeModal();break;
    case 'help':helpDialog();break;
    case 'filter':openModal(t('Filter pesanan','Filter orders'),`
      <label>Status ${fmtSelect('flag','Status',filterOptions(),flag)}</label>
      <p class="muted">${t('Filter status mencari di semua pesanan, termasuk temuan tambahan.','Search all orders including secondary flags.')}</p>
      ${btn('apply',t('Terapkan filter','Apply filters'),'btn primary')}
      ${btn('settings',t('Batas tanggal dan toleransi','Cutoff and tolerances'))}`);break;
    case 'apply':flag=$('#flag').value;tab='all';page=0;closeModal(render);break;
    case 'settings':openModal(t('Pengaturan rekonsiliasi','Reconciliation settings'),`
      <label>${t('Hingga tanggal (kosong untuk semua)','Through date (blank for all)')}<input type="date" id="cut" value="${report.asOf==='9999-12-31'?'':report.asOf}"></label>
      <label>${t('Toleransi selisih per pesanan','Variance tolerance per order')} (Rp)<input id="tol" type="number" min="0" value="${report.tolerance}"></label>
      <label>${t('Toleransi setiap komponen biaya','Tolerance per fee component')} (Rp)<input id="ftol" type="number" min="0" value="${report.feeTolerance}"></label>
      <div id="error" class="error" role="alert"></div>
      ${btn('change',t('Hitung ulang','Recalculate'),'btn primary')}`);break;
    case 'change':{
      try {
        const next={...data,asOf:$('#cut').value||undefined,tolerance:$('#tol').value,feeTolerance:$('#ftol').value};
        report=scopedReport(next);data=next;closeModal(()=>navigate(view));
      } catch(err){$('#error').textContent=err.message;}
      break;
    }
    case 'export':openModal(t('Ekspor laporan','Export report'),`
      <p class="muted">${t('CSV/XLSX mengikuti filter tabel. JSON mencakup seluruh pesanan dalam cakupan toko dan batas tanggal, termasuk audit.','CSV/XLSX use table filters. JSON includes all orders in the selected store scope through the cutoff, including audit.')}</p>
      ${view!=='audit'?btn('csv',icon('download')+' CSV · '+n(filtered.length)+t(' pesanan',' orders')):''}
      ${view!=='audit'&&typeof resultsXLSX==='function'?btn('xlsx',icon('download')+' Excel · '+n(filtered.length)+t(' pesanan',' orders')):''}
      ${btn('json',icon('download')+t('JSON lengkap','Full JSON'),'btn primary')}
      ${btn('summary',t('Ringkasan JSON','JSON summary'))}
      ${btn('channels',t('Ringkasan marketplace CSV','Marketplace summary CSV'))}
      <p class="micro">${t('Ekspor berisi data toko lokal. Jangan bagikan ID pesanan atau data nyata ke issue publik.','Exports contain local store data. Do not share real order IDs or data in public issues.')}</p>
      ${report.orphans.length?btn('orphans',t('CSV mutasi tanpa pesanan','Unlinked events CSV')):''}`);break;
    case 'xlsx':if(typeof resultsXLSX==='function'){saveFile('payouttrace.xlsx',resultsXLSX(filtered),'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');closeModal();}break;
    case 'csv':saveCSV('payouttrace.csv',resultsCSV(filtered));closeModal();break;
    case 'orphans':saveCSV('orphans.csv',csv(report.orphans,[...eventFields,'source']));closeModal();break;
    case 'json':saveFile('payouttrace.json',JSON.stringify(report));closeModal();break;
    case 'channels':saveCSV('payouttrace-marketplaces.csv',csv(metadata().groups.map(g=>({...g,as_of:report.asOf,tolerance_idr:report.tolerance,fee_tolerance_idr:report.feeTolerance,unexplained_absolute_idr:g.gap,pending_idr:g.pending})),['market','orders','review','unexplained_absolute_idr','pending_idr','as_of','tolerance_idr','fee_tolerance_idr']));closeModal();break;
    case 'summary':saveFile('summary.json',JSON.stringify(report.summary,null,2));closeModal();break;
    case 'single':saveFile('payouttrace-order.json',JSON.stringify(selected,null,2));break;
    case 'import':importDialog();break;
    case 'templateOrders':saveCSV('orders.csv',csv([{market:'Pasar',shop:'Nusa',order_id:'N-001',date:'2026-11-25',gross:105000,admin:3000,service:2000,shipping:0,other:0}],orderFields));break;
    case 'templateEvents':saveCSV('events.csv',csv([{market:'Pasar',shop:'Nusa',order_id:'N-001',date:'2026-11-29',event_id:'P-01',kind:'payout',amount:100000,admin:3000,service:2000,shipping:0,other:0}],eventFields));break;
    case 'run':importFiles();break;
    case 'demo':openModal(t('Hapus data pada sesi ini?','Clear data for this session?'),`<p class="info">${t('Data impor dan hasil rekonsiliasi di memori akan diganti dengan contoh sintetis. Berkas asli tidak dihapus. Ekspor hasil dahulu bila perlu.','Imported data and results in memory will be replaced by the synthetic demo. Source files are not deleted. Export first if needed.')}</p>${btn('close',t('Batal','Cancel'))}${btn('confirm-demo',t('Hapus data lokal dan buka simulasi','Clear local data and load demo'),'btn primary')}`);break;
    case 'confirm-demo':data=demoData();storeScope='';receiptKey='';disputes.clear();dataBytes=0;report=reconcile(data);simulated=true;closeModal(()=>navigate('orders'));break;
  }
}
// Optional restrained 3D depth on fine-pointer controls; touch and keyboard
// use the same flat controls, and reduced-motion preferences disable tilt.
const traceflowMotion=matchMedia('(prefers-reduced-motion: reduce)');
const traceflowFine=matchMedia('(hover: hover) and (pointer: fine)');
document.addEventListener('pointermove',event=>{
  if(traceflowMotion.matches||!traceflowFine.matches)return;
  const card=event.target.closest('.tf-step,.studio-kpi');if(!card)return;
  const r=card.getBoundingClientRect();
  if(!r.width||!r.height)return;
  const x=Math.max(-1,Math.min(1,2*(event.clientX-r.left)/r.width-1));
  const y=Math.max(-1,Math.min(1,2*(event.clientY-r.top)/r.height-1));
  card.style.setProperty('--tf-rx',(-y*3).toFixed(2)+'deg');
  card.style.setProperty('--tf-ry',(x*4).toFixed(2)+'deg');
});
document.addEventListener('pointerout',event=>{
  const card=event.target.closest('.tf-step,.studio-kpi');
  if(!card||card.contains(event.relatedTarget))return;
  card.style.removeProperty('--tf-rx');card.style.removeProperty('--tf-ry');
});
document.addEventListener('click',event=>{
  const control=event.target.closest('[data-act]');
  if(control){
    // Touch/click does not focus buttons consistently across browser engines.
    // Record the actual opener, rather than a previously focused control.
    if(!dialog.open&&['flow','bridge','detail','filter','help','import','export','demo','settings','history','tools','receipt-detail','tf-mapping'].includes(control.dataset.act.split(':')[0]))
      control.focus({preventScroll:true});
    return action(control.dataset.act);
  }
  const row=event.target.closest('[data-row]');
  if(row){row.querySelector('.order-link')?.focus({preventScroll:true});selected=filtered[Number(row.dataset.row)];if(['orders','transactions'].includes(view)&&matchMedia('(min-width:1080px)').matches){receiptKey=disputeKey(selected);renderReceipt();}else detail(selected);}
});
// Native close events are queued. Complete each app dismissal synchronously so
// a stale event cannot clear a newer dialog or steal subsequent intentional focus.
function closeModal(afterClose) {
  if(!dialog.open)return;
  if(typeof clearFinancialTools==='function')clearFinancialTools();
  const opener=modalOpener;
  const openerNav=opener?.closest('nav');
  modalOpener=undefined;
  dialog.close();
  selected=undefined;dialog.innerHTML='';dialog.removeAttribute('aria-busy');
  if(afterClose)afterClose();
  const active=document.activeElement;
  // Native close and render may already have focused a valid control.
  if(active?.isConnected&&active!==document.body&&active!==document.documentElement&&
     active!==dialog&&!dialog.contains(active))return;
  if(opener?.isConnected)opener.focus({preventScroll:true});
  else if(!opener?.dataset?.act||!restoreAction(opener.dataset.act,openerNav?'nav':''))$('#app').focus({preventScroll:true});
}
dialog.addEventListener('cancel',event=>{
  event.preventDefault();
  closeModal();
});
document.addEventListener('input',event=>{
  if(event.target.id==='search'){query=event.target.value;page=0;refresh();}
});
document.addEventListener('change',event=>{
  if(event.target.id==='store-scope'){const scope=event.target.value;try{const next=scopedReport(data,scope);storeScope=scope;report=next;receiptKey='';resetFilters();render();$('#store-scope').focus({preventScroll:true});}catch(err){event.target.value=storeScope;$('#toast').textContent=err.message;}}
  if(event.target.id==='market'){market=event.target.value;page=0;refresh();}
  if(event.target.id==='profile'||event.target.matches('.file-profile select'))syncCustom();
  if(['orders','events'].includes(event.target.id))renderFileProfiles(event.target.id);
  if(event.target.id==='mobile-sort'){[sortField]=event.target.value.split(':');descending=event.target.value.endsWith(':desc');page=0;refresh();}
});
report=reconcile(data);
render();
