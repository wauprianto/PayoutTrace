import { components, orderFields, eventFields, reconcile, readReport, resultsCSV, demoData, csv } from '../src/index.js';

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
const money = x => (x < 0 ? '−' : '') + 'Rp' + n(Math.abs(x));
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
  refund:'M3 5v6h6M3 11a9 9 0 1 1 2 7'
};
const icon = (name, size = 18) => `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[name]}"/></svg>`;
const logo = '<svg width="34" height="34" viewBox="0 0 36 36" fill="none"><rect width="36" height="36" rx="11" fill="#007965"/><path d="M10 26V10h12a5 5 0 0 1 0 10h-6" stroke="white" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/><path d="m15 24 3 3 9-10" stroke="#84F3CB" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const waves = '<svg class="waves" viewBox="0 0 250 170" preserveAspectRatio="none" fill="none" aria-hidden="true">' +
  Array.from({length: 27}, (_,i) => `<path d="M-20 ${180 + i} C 105 ${89+i*4} 124 ${239-i*6} 180 ${95+i*3} S 250 ${67-i*4} 280 ${11+i*2}" stroke="#7ceec1" stroke-width=".75" opacity="${.26 + i/46}"/>`).join('') + '</svg>';
const status = code => `<span class="status ${code}">${label(code)}</span>`;
const line = (key, value, cls = '') => `<div class="spread line ${cls}"><span class="muted">${key}</span><b>${value}</b></div>`;
const btn = (act, content, cls = 'btn') => `<button type="button" class="${cls}" data-act="${act}">${content}</button>`;
const fmtSelect = (id, title, values, chosen) => `<span class="select"><select id="${id}" aria-label="${title}">${values.map(([k,v])=>`<option value="${esc(k)}" ${chosen===k?'selected':''}>${esc(v)}</option>`).join('')}</select>${icon('down',15)}</span>`;

let data = demoData(), report, simulated = true, view = 'orders', filtered = [], page = 0;
let tab = 'review', query = '', market = '', flag = '', sortField = 'date', descending = true;
const pageSize = 10;
function resetFilters(next = 'all') {
  tab = next; query = ''; market = ''; flag = ''; page = 0; sortField = 'date'; descending = true;
}
function navigate(next) {
  view = next;
  resetFilters(view === 'orders' && report.summary.orders !== report.summary.matched ? 'review' : 'all');
  render();
}
function notice() {
  const s = report.summary, a = report.audit;
  return (s.orphanEvents || s.replayedRows || a.futureEvents || a.futureOrders) && view !== 'audit'
    ? `<div class="info notice spread"><span>${t('Mutasi tanpa pesanan','Orphan events')} · ${n(s.orphanEvents)} &nbsp; / &nbsp; ${t('Baris berulang','Replayed rows')} · ${n(s.replayedRows)} &nbsp; / &nbsp; ${t('Setelah batas tanggal','Past cutoff')} · ${n(a.futureEvents+a.futureOrders)}</span>${btn('audit',t('Lihat audit','View audit'),'link')}</div>` : '';
}
function cards() {
  const s = report.summary;
  const count = report.rows.filter(r => Math.abs(r.residual)>report.tolerance).length;
  const card = (key, title, value, caption, symbol, tone, dark = false) =>
    `<button data-act="card:${key}" class="card ${dark?'dark':''} ${flag===key?'selected':''}">
    ${dark?waves:''}<span class="flex caption"><span class="square ${tone}">${icon(symbol,19)}</span>${title}<span class="arrow">${icon('arrow',16)}</span></span>
    <strong>${value}</strong><small>${caption}</small></button>`;
  const orderCount = v => n(v) + t(' pesanan',' orders');
  return `<section class="cards">${view === 'refunds' ? [
    card('refunded',t('Total refund','Total refunds'),money(s.refunded),orderCount(s.refunds),'refund','',true),
    card('cross',t('Lintas bulan','Cross-month'),n(s.crossPeriod),t('Bulan refund berbeda','Different refund month'),'calendar','blue'),
    card('same',t('Bulan sama','Same month'),n(s.refunds-s.crossPeriod),t('Sesuai bulan pesanan','Within order month'),'time','green'),
    card('refundReview',t('Perlu diperiksa','Needs review'),n(report.rows.filter(r=>r.refunded && r.flags.length).length),t('Pesanan dengan refund','Orders with refunds'),'fee','gold')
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
    const total = key => sum(settled.map(r=>r.fees[i][key]));
    return `<tr><td>${label(name)}</td><td class="num">${money(total('expected'))}</td><td class="num">${money(total('charged'))}</td><td class="num">${money(total('delta'))}</td></tr>`;
  }).join('');
  function auditTable(title, values, columns) {
    return `<section class="panel tile"><h2>${title} <span class="counter">${n(values.length)}</span></h2>
      ${values.length ? `<div class="scroll"><table><thead><tr>${columns.map(k=>'<th>'+k+'</th>').join('')}</tr></thead><tbody>
      ${values.slice(0,100).map(row=>'<tr>'+columns.map(k=>'<td>'+esc(row[k])+'</td>').join('')+'</tr>').join('')}
      </tbody></table></div>${values.length>100?t('100 pertama. Ekspor JSON untuk semua baris.','First 100. Export JSON for all rows.'):''}` : '<span class="muted">'+t('Tidak ada temuan.','No findings.')+'</span>'}</section>`;
  }
  return `<div class="auditgrid"><section class="panel tile"><h2>${t('Saldo pesanan','Order totals')}</h2>
    ${line(t('Nilai bruto','Gross'), money(s.gross))}${line('Refund',money(s.refunded))}
    ${line(t('Neto diharapkan','Expected net'),money(s.expected))}
    ${line(t('Neto diterima','Received net'),money(s.actual))}
    ${line(t('Selisih neto termasuk yang belum cair','Net variance including unpaid orders'),money(s.delta),'total')}</section>
    <section class="panel tile"><h2>${t('Cakupan laporan','Report scope')}</h2>
    ${line(t('Pesanan unik','Unique orders'),n(s.orders))}${line(t('Pesanan setelah batas tanggal','Later orders'),n(a.futureOrders))}
    ${line(t('Mutasi setelah batas tanggal','Later events'),n(a.futureEvents))}
    ${line(t('Toleransi selisih','Variance tolerance'),money(report.tolerance))}
    ${line(t('Toleransi per komponen biaya','Tolerance per fee'),money(report.feeTolerance))}
    ${btn('settings',t('Ubah pengaturan','Edit settings'),'link')}</section></div>
    <section class="panel tile"><h2>${t('Biaya pesanan dengan pencairan','Fees for orders with payouts')}</h2>
    <div class="scroll"><table><thead><tr><th>${t('Komponen','Component')}</th><th class="num">${t('Acuan','Expected')}</th><th class="num">${t('Aktual','Actual')}</th><th class="num">${t('Selisih','Variance')}</th></tr></thead><tbody>${fees}</tbody></table></div></section>
    ${auditTable(t('Mutasi tanpa pesanan · di luar total','Unlinked events · excluded from totals'),orphans,['market','shop','order_id','date','event_id','kind','amount','source'])}
    ${auditTable(t('Impor berulang · dihitung sekali','Replayed records · counted once'),a.replays,['type','market','shop','order_id','event_id','original','repeated'])}`;
}

function render() {
  document.documentElement.lang = lang;
  const orderView = view === 'orders', refunds = view === 'refunds';
  const title = orderView ? t('Rekonsiliasi dana','Payout reconciliation') : refunds ? t('Pelacakan refund','Refund tracking') : t('Audit data','Data audit');
  document.title = 'PayoutTrace · ' + title;
  $('#header').innerHTML = `<div class="wrap">${btn('orders',logo+'PayoutTrace','brand')}
    <nav>${[['orders',t('Rekonsiliasi','Reconciliation')],['refunds','Refund'],['audit',t('Audit data','Data audit')]].map(([k,v]) => btn(k,v,k===view?'on':'')).join('')}</nav>
    <div class="group"><span class="indicator">${icon('shield',17)}<span>${t('Mode offline','Offline mode')}</span></span>
    ${btn('language',icon('globe',16)+lang.toUpperCase(),'link')}
    <button data-act="help" class="icon" aria-label="${t('Panduan','Help')}" title="${t('Panduan','Help')}">${icon('help',21)}</button></div></div>`;
  const base = report.rows.filter(r=>!refunds || r.refunded);
  const matches = base.filter(r=>!r.flags.length).length;
  const markets = [...new Set(base.map(r=>r.market))].sort();
  const tabs = [['all',t('Semua','All'),base.length],['review',t('Perlu diperiksa','Needs review'),base.length-matches],['matched',t('Sesuai','Matched'),matches]];
  const cutoff = report.asOf === '9999-12-31' ? t('Semua tanggal','All dates') : t('Hingga ','Through ')+day(report.asOf);
  $('#app').innerHTML = `<section class="hero spread"><div>
    <div class="flex"><h1>${title}</h1><span class="badge">${simulated?t('Simulasi','Demo'):t('Data lokal','Local data')}</span></div>
    <div class="sub flex">${n(base.length)} ${t('pesanan','orders')} <span class="market-count">· &nbsp; ${n(markets.length)} marketplace</span> <span>·</span>
    ${btn('settings',cutoff+icon('down',14),'link')}</div></div>
    <div class="flex actions">${btn('import',icon('upload')+t('Impor data','Import data'))}${btn('export',icon('download')+t('Ekspor','Export')+icon('down',15),'btn primary')}</div></section>
    ${notice()}${view==='audit'?auditView():cards()+`<section class="panel"><div class="toolbar spread">
      <div class="tabs">${tabs.map(([k,v,c])=>btn('tab:'+k,v+' <span>'+n(c)+'</span>',tab===k&&!flag?'on':'')).join('')}</div>
      <div class="tools flex"><label class="search">${icon('search',17)}<input type="search" id="search" placeholder="${t('Cari ID atau toko','Find ID or store')}" value="${esc(query)}" aria-label="${t('Cari pesanan','Search orders')}"></label>
      ${fmtSelect('market','Marketplace',[['',t('Semua kanal','All channels')],...markets.map(m=>[m,m])],market)}
      ${btn('filter',icon('filter',17)+t('Filter','Filters')+(flag?' • 1':''),'btn '+(flag?'active':''))}</div>
    </div><div id="results"></div></section>`}
    <footer class="spread bottom"><span class="flex">${icon('shield',15)}${t('Data diproses di perangkat ini.','Processed on this device.')}</span>${btn('help',t('Panduan rekonsiliasi','Reconciliation guide')+' '+icon('help',15),'link')}</footer>`;
  if (view !== 'audit') refresh();
}
function filterOptions() {
  const codes = [...new Set(report.rows.flatMap(r=>r.flags))];
  const options = [['',t('Semua status','All statuses')],['gap',t('Selisih belum terjelaskan','Unexplained difference')]];
  if (view==='refunds') options.push(['refunded',t('Semua refund','All refunds')],['cross',label('period')],['same',label('same')],['refundReview',t('Refund perlu diperiksa','Review refunds')]);
  return options.concat(codes.map(k=>[k,label(k)]));
}
function accepts(row) {
  if (view==='refunds' && !row.refunded) return false;
  if (market && row.market!==market) return false;
  if (query && ![row.order_id,row.shop,...row.events.map(e=>e.event_id)].some(v=>v.toLowerCase().includes(query.trim().toLowerCase()))) return false;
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
  const refunds = view==='refunds';
  filtered = report.rows.filter(accepts);
  const dir = descending ? -1 : 1;
  filtered.sort((a,b)=>dir*compare(a[sortField],b[sortField]) || compare(a.order_id,b.order_id));
  const start = page * pageSize, count = filtered.length, end = Math.min(start+pageSize,count);
  const selectedLabel = filterOptions().find(([k])=>k===flag)?.[1] || label(flag);
  const filteredInfo = !flag ? '' : `<div class="flex" style="padding:12px 18px">${btn('reset',esc(selectedLabel)+' · '+n(count)+icon('close',14),'chip green')}</div>`;
  const head = (k,v,cls='')=>`<th class="${cls}" ${sortField===k?'aria-sort="'+(descending?'descending':'ascending')+'"':''}>${btn('sort:'+k,v+icon(sortField===k?'down':'sort',13),'sort-label')}</th>`;
  const variance = t('Selisih','Variance');
  const table = `<div class="scroll"><table class="list"><thead><tr>
    ${head('order_id',t('ID pesanan','Order ID'))}${head('market','Marketplace')}${head('date',t('Tanggal','Date'))}
    ${head('expected',t('Diharapkan','Expected'),'num')}${head('actual',t('Diterima','Received'),'num')}
    ${refunds?head('refunded','Refund','num'):head('delta',variance,'num')}
    ${refunds?head('crossPeriod',t('Periode','Period')):head('status','Status')}<th></th></tr></thead>
    <tbody>${filtered.slice(start,end).map((r,i)=>{
      const color = ({'Shopee':'#ef542b','Tokopedia':'#23a462','TikTok Shop':'#192333'})[r.market];
      const brand = typeof color==='string' ? color : '#577493';
      return `<tr tabindex="0" data-row="${start+i}" aria-label="${esc(r.order_id)}">
        <td><b>${esc(r.order_id)}</b></td>
        <td class="seller"><span class="flex"><span class="channel" style="background:${brand}">${esc(r.market==='TikTok Shop'?'♪':r.market.slice(0,1).toUpperCase())}</span>${esc(r.market)}</span></td>
        <td class="mobile-hide muted">${day(r.date)}</td><td class="num mobile-hide">${money(r.expected)}</td><td class="num mobile-hide">${money(r.actual)}</td>
        ${refunds?`<td class="num show" data-label="Refund">${money(r.refunded)}</td>`:`<td class="num show ${r.delta? r.delta<0?'negative':'positive':'zero'}" data-label="${variance}">${r.delta>0?'+':''}${money(r.delta)}</td>`}
        <td class="statusbox">${status(refunds?r.crossPeriod?'period':'same':r.status)}</td>
        <td class="mobile-hide">${icon('right',16)}</td></tr>`;
    }).join('')}</tbody></table></div>
    <div class="pages spread"><span class="muted">${n(start+1)}–${n(end)} ${t('dari','of')} ${n(count)} ${t('pesanan','orders')}</span>
      <span class="flex"><button class="btn" data-act="prev" aria-label="${t('Sebelumnya','Previous')}" ${page?'':'disabled'}>${icon('left',15)}</button>
      ${page+1} / ${n(Math.ceil(count/pageSize))}<button class="btn" data-act="next" aria-label="${t('Berikutnya','Next')}" ${end>=count?'disabled':''}>${icon('right',15)}</button></span></div>`;
  $('#results').innerHTML = filteredInfo + (count ? table : `<div class="empty"><h3>${t('Tidak ada pesanan yang cocok','No matching orders')}</h3><p class="muted">${t('Periksa filter, pencarian, atau batas tanggal.','Check filters, search, or the cutoff date.')}</p>${btn('reset',t('Hapus filter','Clear filters'))}</div>`);
}
function openModal(title, content, drawer=false) {
  dialog.className = drawer ? 'drawer' : '';
  dialog.innerHTML = `<div class="dialog-head spread"><h2 id="title">${esc(title)}</h2>
    <button class="icon" data-act="close" aria-label="${t('Tutup','Close')}">${icon('close',20)}</button></div>
    <div class="dialog-body">${content}</div>`;
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
}
function detail(r) {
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
    ${line(t('Neto diterima','Net received'),money(r.actual))}${line(t('Selisih neto','Net variance'),money(r.delta))}
    ${line(t('Sisa setelah koreksi biaya dan saldo tertunda','Residual after fees and pending amounts'),money(r.residual),'total')}
    <h3>${t('Komponen biaya','Fee breakdown')}</h3>
    <div class="scroll"><table><thead><tr><th>${t('Biaya','Fee')}</th><th class="num">${t('Acuan','Expected')}</th><th class="num">${t('Aktual','Actual')}</th><th class="num">${t('Selisih','Variance')}</th></tr></thead>
    <tbody>${r.fees.map(f=>`<tr><td>${label(f.name)}</td><td class="num">${money(f.expected)}</td><td class="num">${settled?money(f.charged):'—'}</td><td class="num ${settled&&Math.abs(f.delta)>report.feeTolerance?'negative':''}">${settled?money(f.delta):'—'}</td></tr>`).join('')}</tbody></table></div>
    <h3>${t('Jejak transaksi','Transaction trail')}</h3>
    <div class="muted">${t('Pesanan','Order')} · ${esc(r.source)}</div>
    ${r.events.map(e=>`<div class="event"><span class="dot"></span><div><b>${label(e.kind)}</b> · ${day(e.date)}<br><small>${esc(e.event_id)} · ${esc(e.source)}</small></div><b>${money(e.amount)}</b></div>`).join('') || '<p>—</p>'}
    ${btn('single',icon('download')+t('Unduh detail JSON','Download detail JSON'))}`,true);
}
function saveFile(name, text, mime='application/json') {
  const url=URL.createObjectURL(new Blob([text],{type:mime+';charset=utf-8'}));
  const a=document.createElement('a'); a.href=url; a.download=name; a.click();
  setTimeout(()=>URL.revokeObjectURL(url),5000);
}
const saveCSV = (name,text)=>saveFile(name,'\uFEFF'+text,'text/csv');
function importDialog() {
  openModal(t('Impor laporan','Import reports'),`
    <p class="muted">${t('Pilih CSV UTF-8 atau JSON. Pilih beberapa berkas sekaligus untuk menyertakan periode sebelumnya.','Select UTF-8 CSV or JSON. Choose multiple files to include earlier periods.')}</p>
    <label>${t('Format laporan','Report format')}${fmtSelect('profile','Format',[
       ['standard',t('Standar · CSV atau JSON','Standard · CSV or JSON')],['indonesia','Indonesia · CSV (;)'],
       ['odoo','Odoo · sale.order + events'],['custom',t('Plugin JSON sendiri','Custom JSON plugin')]],'standard')}</label>
    <div id="custom" hidden><label>Plugin JSON<input type="file" id="plugin" accept=".json"></label></div>
    <label>1. ${t('Pesanan','Orders')}<input type="file" id="orders" multiple accept=".csv,.json,.txt,.tsv"></label>
    <label>2. ${t('Mutasi pencairan, refund, dan debit','Payout, refund and debit events')}<input type="file" id="events" multiple accept=".csv,.json,.txt,.tsv"></label>
    <div class="flex templates">${btn('templateOrders',icon('download',15)+' orders.csv','link')}${btn('templateEvents',icon('download',15)+' events.csv','link')}</div>
    ${simulated?'':`<label class="check"><input type="checkbox" id="append">${t('Tambahkan ke data lokal saat ini','Append to current local data')}</label>`}
    <p class="muted">${t('Templat memakai format standar. Data hilang saat halaman ditutup. Simpan laporan asli untuk periode berikutnya.','Templates use standard format. Data clears when the page closes. Keep source files for the next period.')}</p>
    <div id="error" class="error" role="alert"></div>${btn('run',t('Jalankan rekonsiliasi','Run reconciliation'),'btn primary')}
    ${simulated?'':btn('demo',t('Hapus data lokal dan buka simulasi','Clear local data and load demo'))}`);
}
const fileText = async f=>new TextDecoder('utf-8',{fatal:true}).decode(await f.arrayBuffer());
async function importFiles() {
  const trigger = $('[data-act="run"]');
  const message = $('#error');
  trigger.disabled=true;
  try {
    const append=$('#append')?.checked;
    const files={orders:[...$('#orders').files],events:[...$('#events').files]};
    if ((!append&&!files.orders.length)||(!files.orders.length&&!files.events.length)) throw new Error(t('Pilih berkas pesanan atau tambahkan mutasi ke data yang ada.','Choose an orders file or append events to existing orders.'));
    let profile=$('#profile').value;
    if(profile==='custom') {
      const file=$('#plugin').files[0];
      if (!file) throw new Error(t('Pilih konfigurasi JSON.','Select JSON configuration.'));
      profile=JSON.parse(await fileText(file));
    }
    const next=append?{...data}:{};
    for(const type of ['orders','events']) {
      next[type]=append?[...data[type]]:[];
      for(const file of files[type]) {
        const parsed=readReport(await fileText(file),type,profile,file.name);
        next[type]=next[type].concat(parsed);
      }
    }
    if(!next.orders.length) throw new Error(t('Tidak ada baris pesanan.','No order rows.'));
    const checked=reconcile(next);
    if(!dialog.open||!trigger.isConnected) return;
    data=next; report=checked; simulated=false; dialog.close(); navigate('orders');
  } catch(error) {message.textContent=error.message;}
  finally {trigger.disabled=false;}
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
    <p class="muted">PayoutTrace 0.1.0 · MIT · IDR</p>`);
}

let selected;
function action(key) {
  const [cmd,arg]=key.split(':');
  switch(cmd){
    case 'language': lang=lang==='id'?'en':'id';render();break;
    case 'orders': case 'refunds': case 'audit': navigate(cmd);break;
    case 'tab': resetFilters(arg);render();break;
    case 'card': {
      const next=arg===flag?'':arg;
      resetFilters();flag=next;render();break;
    }
    case 'reset':resetFilters();render();break;
    case 'prev':case 'next':page+=cmd==='next'?1:-1;refresh();break;
    case 'sort':descending=sortField===arg?!descending:false;sortField=arg;page=0;refresh();break;
    case 'close':dialog.close();break;
    case 'help':helpDialog();break;
    case 'filter':openModal(t('Filter pesanan','Filter orders'),`
      <label>Status ${fmtSelect('flag','Status',filterOptions(),flag)}</label>
      <p class="muted">${t('Filter status mencari di semua pesanan, termasuk temuan tambahan.','Search all orders including secondary flags.')}</p>
      ${btn('apply',t('Terapkan filter','Apply filters'),'btn primary')}
      ${btn('settings',t('Batas tanggal dan toleransi','Cutoff and tolerances'))}`);break;
    case 'apply':flag=$('#flag').value;tab='all';page=0;dialog.close();render();break;
    case 'settings':openModal(t('Pengaturan rekonsiliasi','Reconciliation settings'),`
      <label>${t('Hingga tanggal (kosong untuk semua)','Through date (blank for all)')}<input type="date" id="cut" value="${report.asOf==='9999-12-31'?'':report.asOf}"></label>
      <label>${t('Toleransi selisih per pesanan','Variance tolerance per order')} (Rp)<input id="tol" type="number" min="0" value="${report.tolerance}"></label>
      <label>${t('Toleransi setiap komponen biaya','Tolerance per fee component')} (Rp)<input id="ftol" type="number" min="0" value="${report.feeTolerance}"></label>
      <div id="error" class="error" role="alert"></div>
      ${btn('change',t('Hitung ulang','Recalculate'),'btn primary')}`);break;
    case 'change':{
      try {
        const next={...data,asOf:$('#cut').value||undefined,tolerance:$('#tol').value,feeTolerance:$('#ftol').value};
        report=reconcile(next);data=next;dialog.close();navigate(view);
      } catch(err){$('#error').textContent=err.message;}
      break;
    }
    case 'export':openModal(t('Ekspor laporan','Export report'),`
      <p class="muted">${t('CSV mengikuti hasil filter. JSON lengkap mencakup semua pesanan hingga batas tanggal, rincian mutasi, dan audit.','CSV uses current filters. Full JSON includes orders through the cutoff, events and audit details.')}</p>
      ${view!=='audit'?btn('csv',icon('download')+' CSV · '+n(filtered.length)+t(' pesanan',' orders')):''}
      ${btn('json',icon('download')+t('JSON lengkap','Full JSON'),'btn primary')}
      ${btn('summary',t('Ringkasan JSON','JSON summary'))}
      ${report.orphans.length?btn('orphans',t('CSV mutasi tanpa pesanan','Unlinked events CSV')):''}`);break;
    case 'csv':saveCSV('payouttrace.csv',resultsCSV(filtered));dialog.close();break;
    case 'orphans':saveCSV('orphans.csv',csv(report.orphans,[...eventFields,'source']));dialog.close();break;
    case 'json':saveFile('payouttrace.json',JSON.stringify(report));dialog.close();break;
    case 'summary':saveFile('summary.json',JSON.stringify(report.summary,null,2));dialog.close();break;
    case 'single':saveFile('payouttrace-order.json',JSON.stringify(selected,null,2));break;
    case 'import':importDialog();break;
    case 'templateOrders':saveCSV('orders.csv',csv([{market:'Pasar',shop:'Nusa',order_id:'N-001',date:'2026-11-25',gross:105000,admin:3000,service:2000,shipping:0,other:0}],orderFields));break;
    case 'templateEvents':saveCSV('events.csv',csv([{market:'Pasar',shop:'Nusa',order_id:'N-001',date:'2026-11-29',event_id:'P-01',kind:'payout',amount:100000,admin:3000,service:2000,shipping:0,other:0}],eventFields));break;
    case 'run':importFiles();break;
    case 'demo':data=demoData();report=reconcile(data);simulated=true;dialog.close();navigate('orders');break;
  }
}
document.addEventListener('click',event=>{
  const control=event.target.closest('[data-act]');
  if(control) return action(control.dataset.act);
  const row=event.target.closest('[data-row]');
  if(row){selected=filtered[Number(row.dataset.row)];detail(selected);}
});
document.addEventListener('keydown',event=>{
  if(event.target.matches('[data-row]')&&['Enter',' '].includes(event.key)){
    event.preventDefault();event.target.click();
  }
});
dialog.addEventListener('close',()=>{if(!dialog.open){selected=undefined;dialog.innerHTML='';}});
document.addEventListener('input',event=>{
  if(event.target.id==='search'){query=event.target.value;page=0;refresh();}
});
document.addEventListener('change',event=>{
  if(event.target.id==='market'){market=event.target.value;page=0;refresh();}
  if(event.target.id==='profile')$('#custom').hidden=event.target.value!=='custom';
});
report=reconcile(data);
render();
