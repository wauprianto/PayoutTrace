// Optional tools, all executed locally. Input/export never use network or automatic storage.
// Functions are declared independently of the core view so the same single-file bundle works offline.
let finResult = null, finCurrent = null;
const finText = value => esc(value === null || value === undefined ? '—' : String(value));
const finCurrency = value => value === null || value === undefined ? '—' : money(value);
function finLabel(key){const id={matched:'Cocok',candidates:'Kandidat',ambiguous:'Ambigu',missingBank:'Belum ditemukan di bank',unmatchedBank:'Mutasi belum cocok',amountMismatch:'Nominal berbeda',dateMismatch:'Tanggal berbeda',coveredOrders:'Pesanan dengan biaya lengkap',blockedOrders:'Pesanan belum lengkap',estimatedContribution:'Estimasi kontribusi',contributionMargin:'Margin kontribusi',coverageRate:'Cakupan biaya',scheduledBalance:'Saldo terjadwal',estimatedBalance:'Estimasi saldo',overdueBalance:'Saldo lewat jatuh tempo',unscheduledBalance:'Saldo tanpa jadwal',outstandingNet:'Saldo tertunda',totalPlannedFees:'Total biaya acuan',receivedNet:'Neto diterima',orders:'Pesanan',gross:'Bruto',expected:'Dana seharusnya',actual:'Dana diterima',delta:'Selisih neto',unexplained:'Residual belum terjelaskan',outstanding:'Belum cair',refunded:'Refund',cost:'Harga pokok',calculated:'Berhasil dihitung',missingRule:'Aturan belum lengkap',feeExceedsGross:'Biaya melebihi bruto',meanAbsoluteErrorDays:'MAE model (hari)',baselineMeanAbsoluteErrorDays:'MAE baseline (hari)'};return (lang==='id'?id[key]:null)||key.replace(/([a-z])([A-Z])/g,'$1 $2').replaceAll('_',' ').replace(/^./,c=>c.toUpperCase());}
function finMetric(key,value){if(value===null)return '—';if(typeof value!=='number')return value;if(finCurrent!=='currencies'&&/^(gross|actual|expected|delta|cost|refunded|outstanding|unexplained|netExpected|netReceived|estimatedContribution|coveredNetExpected|coveredNetReceived|coveredCost|coveredEstimatedContribution|.+Balance|.+Net|.+Amount|.+Variance|totalPlannedFees|totalNetBeforeRefund)$/.test(key))return finCurrency(value);return value.toLocaleString(lang==='id'?'id-ID':'en-US',{maximumFractionDigits:6});}
const finJSON = value => JSON.stringify(value,null,2);
function finScope(){
  const stores = [...new Set(report.rows.map(row=>row.market+' / '+row.shop))];
  return '<p class="info"><strong>'+t('Cakupan aktif','Active scope')+'</strong> · '+n(report.rows.length)+' '+t('pesanan','orders')+' · '+n(stores.length)+' '+t('toko/kanal','stores/channels')+' · '+(simulated?t('Demo sintetis','Synthetic demo'):t('Data yang kamu impor','Your imported data'))+'. '+t('Hasil alat mengikuti cakupan ini jika alat menggunakan laporan aktif.','Tools that use the active report follow this scope.')+'</p>';
}
function finTemplate(key,reportInput=report){
  const r=simulated?reportInput.rows[0]:null;
  const scope=r?{market:r.market,shop:r.shop,order_id:r.order_id}:{market:'Demo',shop:'Toko contoh',order_id:'PT-001'};
  const date=r?.date||'2026-12-01';
  switch(key){
    case 'profit':return {items:simulated?reportInput.rows.map((row,i)=>({market:row.market,shop:row.shop,order_id:row.order_id,sku:'SKU-DEMO-'+(i%8+1),quantity:1,gross:row.gross,unit_cost:Math.floor(row.gross*0.6),returned_quantity:0})):[]};
    case 'forecast':return {dueDates:[],horizonDays:30,fallbackDelayDays:null,minHistory:3,baselineDelayDays:7};
    case 'currencies':if(!simulated)return {currencyScales:{IDR:0},orders:[],events:[],asOf:null,toleranceByCurrency:{},feeToleranceByCurrency:{},fx:null};return {currencyScales:{IDR:0,USD:2},orders:[{...scope,date,gross:100000,currency:'IDR'},{market:'Demo',shop:'International',order_id:'USD-001',date,gross:10000,currency:'USD'}],events:[],asOf:date,toleranceByCurrency:{IDR:0,USD:0},feeToleranceByCurrency:{IDR:0,USD:0},fx:null};
    case 'erp':return {market:'Marketplace',shop:'Toko contoh',map:{order_id:'reference',date:'date',gross:'amount',currency:'currency',status:'status'},confirmedStatus:'posted',delimiter:',',dateMode:'iso',money:'integer'};
    default:return typeof financeTemplate==='function'?financeTemplate(key,reportInput):{};
  }
}
const finFields = {
  bank:{transfers:['market','shop','bank_account','transfer_id','date','amount','reference','settlement_id','currency'],bankRecords:['market','shop','bank_account','bank_id','date','amount','reference','currency']},
  fee:{rules:['market','shop','rule_id','component','valid_from','valid_to','rate_bps','fixed_amount','min_fee','max_fee','currency']},
  settlement:{schedules:['market','shop','bank_account','settlement_id','expected_date','expected_amount','currency'],transfers:['market','shop','bank_account','transfer_id','date','amount','reference','settlement_id','currency']},
  profit:{items:['market','shop','order_id','sku','quantity','gross','unit_cost','returned_quantity']},
  forecast:{dueDates:['market','shop','order_id','due_date']},
  currencies:{orders:[...orderFields,'currency'],events:[...eventFields,'currency']}
};
const finFieldTitles={transfers:'Pencairan / Transfers',bankRecords:'Mutasi bank / Bank statement',rules:'Aturan tarif / Fee rules',schedules:'Jadwal / Schedules',items:'Item & biaya / Items & cost',dueDates:'Jadwal jatuh tempo / Due-date schedule',orders:'Pesanan / Orders',events:'Mutasi / Events'};
const finNumeric=new Set(['amount','gross','rate_bps','fixed_amount','min_fee','max_fee','expected_amount','quantity','unit_cost','returned_quantity',...components]);
function finCSVInputs(key){
  return Object.entries(finFields[key]||{}).map(([field,fields])=>'<div class="fin-csv-row"><label>'+esc(finFieldTitles[field])+' CSV<input type="file" id="fin-csv-'+field+'" accept=".csv,text/csv"></label>'+btn('fin:csv-template:'+field,icon('download',15)+t('Templat CSV','CSV template'),'link')+'</div>').join('');
}
async function finReadCSV(file,fields){
  if(file.size>8*1024*1024)throw new Error(t('CSV maksimal 8 MB.','CSV max 8 MB.'));
  const parsed=parseCSV(await fileText(file));
  if(parsed.records.length>100000||parsed.headers.some(h=>!fields.includes(h)))throw new Error(t('Periksa kolom dan batas 100.000 baris sesuai templat.','Check template columns and 100,000 row limit.'));
  return parsed.records.map(record=>{
    const row={};for(const [name,value] of Object.entries(record)){
      if(value==='')continue;
      if(finNumeric.has(name)){if(!/^-?\d+$/.test(value)||!Number.isSafeInteger(Number(value)))throw new Error('Invalid integer field: '+name);row[name]=Number(value);}
      else row[name]=value;
    }return row;
  });
}
function finDefinitions(){
  return {
    bank:{title:t('Rekonsiliasi bank','Bank reconciliation'),desc:t('Cocokkan bukti pencairan marketplace dengan mutasi rekening. Bukti ganda atau ambigu tidak ditandai cocok.','Match marketplace disbursements to bank statements. Duplicate and ambiguous evidence is not marked matched.'),input:t('Mutasi rekening dan referensi pencairan','Bank records and payout references')},
    fee:{title:t('Konfigurasi tarif','Fee configuration'),desc:t('Tinjau tarif dan masa berlaku untuk setiap toko. Isi tarif dari perjanjian yang sah; templat bukan tarif resmi. Simulasi terpisah dari nilai asli.','Review effective-date fee rules for each store. Simulation leaves original values unchanged.'),input:t('Aturan tarif JSON','JSON fee rules')},
    settlement:{title:t('Pelacakan pencairan','Settlement tracking'),desc:t('Pantau jatuh tempo, pencairan, saldo tertunda, dan jadwal yang belum tersedia.','Track due dates, payouts, pending balances and missing schedules.'),input:t('Jadwal pencairan JSON','JSON settlement schedule')},
    profit:{title:t('Analisis profitabilitas','Profitability analysis'),desc:t('Estimasi kontribusi per SKU dengan harga pokok. Biaya atau alokasi yang belum lengkap tidak dianggap nol.','Estimate contribution per SKU with cost data. Incomplete costs or allocation are not treated as zero.'),input:t('Item pesanan dan biaya per unit','Order items and unit costs')},
    forecast:{title:t('Proyeksi arus kas','Cash flow forecasting'),desc:t('Proyeksi penerimaan dari saldo yang masih tertunda serta evaluasi historis tanpa memakai informasi masa depan. Bukan jaminan pemasukan.','Project pending receipts and evaluate historical forecasts without future information. Not a guarantee of receipts.'),input:t('Jadwal opsional dan asumsi yang disetujui','Optional schedules and explicit assumptions')},
    currencies:{title:t('Multi-mata uang','Multi-currency'),desc:t('Ledger terpisah untuk setiap mata uang; nilai dalam satuan minor. Tidak ada penjumlahan nominal lintas mata uang.','Separate ledgers per currency; values in minor units. No nominal cross-currency sums.'),input:t('Ledger multi-mata uang JSON','Multi-currency JSON ledger')},
    erp:{title:t('Integrasi ERP & akuntansi','ERP and accounting integration'),desc:t('Petakan ekspor penjualan yang sudah dikonfirmasi dari ERP ke templat pesanan. Odoo tetap didukung; tidak menulis data kembali ke ERP.','Map confirmed ERP sales exports to the order template. Odoo remains supported; no ERP write-back.'),input:t('Pemetaan kolom JSON','JSON column mapping')},
    adapters:{title:t('Validasi adapter marketplace','Marketplace adapter validation'),desc:t('Bukti pengujian pemetaan sintetis dan pemeriksaan format. Kompatibilitas berkas asli belum diverifikasi.','Synthetic mapping evidence and format checks. Real-export compatibility remains unverified.')}
  };
}
function finModal(title,content){openModal(title,content);dialog.classList.add('fin-dialog');}
function clearFinancialTools(){finResult=null;finCurrent=null;}
function openFinancialTools(){
  finResult=null;finCurrent=null;
  const defs=finDefinitions();
  finModal(t('Pusat alat finansial','Financial tools'),finScope()+`<div class="fin-hub">${Object.entries(defs).map(([key,def])=>`<button class="fin-tile" type="button" data-act="fin:open:${key}"><strong>${def.title}</strong><span>${def.desc}</span><small>${t('Buka alat','Open tool')} ${icon('right',15)}</small></button>`).join('')}</div><p class="micro">${t('Tidak ada unggahan internet. File contoh harus diisi ulang menggunakan data yang sah. Jangan unggah data rekening ke issue publik.','No internet uploads. Replace template values with authorized data. Never upload bank data to public issues.')}</p>`);
}
function finOpen(key){
  const def=finDefinitions()[key];if(!def)return;
  finCurrent=key;finResult=null;
  if(key==='adapters'){
    const rows=marketplaceAdapterEvidence().map(x=>[x.vendor+' · '+x.profile,t('Hanya sintetis · data riil belum terverifikasi','Synthetic only · real data not verified')]);
    finModal(def.title,finScope()+`<p class="info">${def.desc}</p><p>${t('Harness kandidat: 510 dari 510 pemeriksaan sintetis pada tiga profil (Shopee, TikTok Shop, Tokopedia). Laporan merchant yang nyata tetap belum tersedia.','Candidate harness: 510 of 510 synthetic checks across three profiles (Shopee, TikTok Shop, Tokopedia). Real merchant reports are not yet available.')}</p>`+finTable(['Profil','Status'],rows)+btn('fin:home',t('Kembali','Back'))+btn('import',t('Buka pemeriksaan impor','Open import'),'btn primary'));
    return;
  }
  const cutoff=report.asOf!=='9999-12-31'?report.asOf:'';
  finModal(def.title,(['bank','settlement','currencies','erp'].includes(key)?'<p class="info">'+t('Pemeriksaan mandiri: cakupan mengikuti berkas dan referensi yang dimasukkan, bukan laporan utama.','Independent analysis: scope follows supplied files and references, not the main report.')+'</p>':finScope())+`<p>${def.desc}</p><div class="fin-form">
  ${['bank','forecast','settlement'].includes(key)?`<label>${t('Tanggal acuan','As-of date')} <input id="fin-cutoff" type="date" value="${esc(cutoff)}" required></label>`:''}
  ${finCSVInputs(key)}<details><summary>${t("Opsi lanjutan / JSON","Advanced options / JSON")}</summary><label>${def.input}<textarea id="fin-input" rows="9" spellcheck="false" placeholder="${t('Pilih berkas JSON atau isi secara manual','Choose a JSON file or enter manually')}"></textarea></label>
  <div class="flex">${btn('fin:template',icon('download',15)+t('Unduh templat JSON','Download JSON template'))}${simulated?btn('fin:example',t('Isi contoh sintetis','Fill synthetic example')):''}</div>
  <label>${t('Buka berkas JSON lokal','Open local JSON file')}<input type="file" id="fin-file" accept=".json,application/json"></label></details>
  ${key==='erp'?`<label>${t('Ekspor penjualan ERP CSV','ERP sales CSV export')}<input type="file" id="fin-erp" accept=".csv,text/csv"></label>${btn('fin:erp-template',t('Unduh templat ERP CSV','Download ERP CSV template'),'link')}`:''}
  <p class="micro">${t('Batas berkas JSON 8 MB. Data hanya berada dalam memori sampai diekspor dengan sengaja. Hasil tidak mengganti data utama.','JSON limit 8 MB. Data remains in memory until explicitly exported. Results do not replace primary data.')}</p><div id="fin-error" class="error" role="alert"></div>
  <div class="flex">${btn('fin:home',t('Kembali','Back'))}${btn('fin:run',t('Jalankan pemeriksaan','Run check'),'btn primary')}</div>
  </div><section id="fin-result" aria-live="polite"></section>`);
}
function finTable(headers,rows){
  return '<div class="scroll"><table class="fin-table"><thead><tr>'+headers.map(h=>'<th scope="col">'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+rows.slice(0,50).map(row=>'<tr>'+row.map(v=>'<td>'+finText(v)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'+(rows.length>50?'<p class="micro">'+t('Menampilkan 50 baris pertama. Ekspor untuk seluruh hasil.','Showing first 50 rows. Export for all results.')+'</p>':'');
}
// Use only scalar, descriptive output fields in built-in tabular summaries.
// Full structured machine-readable result remains available through explicit download.
function finObjectTable(data){
  if(!data||typeof data!=='object')return '';
  const labels=Object.keys(data);
  return finTable([t('Indikator','Indicator'),t('Nilai','Value')],labels.filter(k=>['string','number','boolean'].includes(typeof data[k])||data[k]===null).map(k=>[finLabel(k),finMetric(k,data[k])]));
}
function finArrayTable(title,data){
  if(!Array.isArray(data)||!data.length)return '';
  const fields=[...new Set(data.slice(0,50).filter(x=>x&&typeof x==='object').flatMap(row=>Object.keys(row).filter(k=>row[k]===null||['string','number','boolean'].includes(typeof row[k]))))].slice(0,16);
  if(!fields.length)return '';
  return '<h3>'+esc(title)+' · '+n(data.length)+'</h3>'+finTable(fields.map(finLabel),data.slice(0,50).map(row=>fields.map(k=>finMetric(k,row[k]))))+(data.length>50?'<p class="micro">'+t('50 baris pertama; unduh hasil lengkap untuk detail.','First 50 rows; download full results for details.')+'</p>':'');
}
function finRenderResult(result){
  let html='<h3>'+t('Hasil pemeriksaan','Check results')+'</h3>';
  if(finCurrent==='forecast'&&Array.isArray(result.days)&&result.days.length){
    const max=Math.max(1,...result.days.map(d=>Number(d.total)||0));
    html+='<div class="fin-chart"><strong>'+t('Proyeksi penerimaan harian','Daily expected receipts')+'</strong>'+result.days.slice(0,31).map(d=>'<div class="fin-bar"><span>'+esc(d.date)+'</span><div class="fin-bar-track"><div style="width:'+Math.max(0,Math.min(100,(d.total||0)/max*100))+'%"></div></div><b>'+finCurrency(d.total)+'</b></div>').join('')+'</div>';
  }
  if(Array.isArray(result))html+=finArrayTable(t('Baris hasil','Result rows'),result);
  else{
    if(result.summary)html+=finObjectTable(result.summary);
    html+=finObjectTable(result);
    if(Array.isArray(result.ledgers))for(const ledger of result.ledgers)html+='<h3>'+esc(ledger.currency)+' · '+t('Satuan minor','Minor units')+'</h3>'+finObjectTable(ledger.report?.summary);
    for(const [key,value] of Object.entries(result)){
      if(key==='ledgers')continue;
      if(Array.isArray(value))html+=finArrayTable(key,value.map(row=>row&&typeof row==='object'?{...row.transfer,...row.schedule,...row.order,...row.bankRecord,...row,...(row.bankRecord?{bank_id:row.bankRecord.bank_id}:{}),...(row.planned?row.planned:{})}:row));
      else if(value&&typeof value==='object'&&key!=='summary')html+='<h3>'+esc(key)+'</h3>'+finObjectTable(value);
    }
  }
  return html+`<div class="flex">${btn('fin:download',icon('download',15)+t('Ekspor hasil JSON','Export JSON results'),'btn primary')}${finCurrent==='erp'?btn('fin:erp-csv',t('Ekspor pesanan CSV','Export orders CSV')):''}${finCurrent==='fee'&&result.scenario?.orders?btn('fin:fee-csv',t('Ekspor skenario tarif CSV','Export fee scenario CSV')):''}</div>`;
}
async function finRun(){
  const trigger=$('[data-act="fin:run"]'), error=$('#fin-error'), target=$('#fin-result'), key=finCurrent;
  if(!trigger||!target)return;
  trigger.disabled=true;error.textContent='';target.textContent=t('Memeriksa…','Checking…');finResult=null;
  const alive=()=>dialog.open&&trigger.isConnected&&key===finCurrent;
  try{
    const file=$('#fin-file').files[0];
    if(file&&file.size>8*1024*1024)throw new Error(t('JSON maksimal 8 MB.','JSON max 8 MB.'));
    const raw=file?await fileText(file):$('#fin-input').value;
    if(!alive())return;
    if(raw.length>8*1024*1024)throw new Error(t('JSON maksimal 8 MB.','JSON max 8 MB.'));
    const inputs=Object.entries(finFields[key]||{}).filter(([field])=>$('#fin-csv-'+field)?.files[0]);
    if(!raw.trim()&&!inputs.length&&key!=='forecast')throw new Error(t('Isi data atau unduh templat terlebih dahulu.','Enter data or download a template first.'));
    const input=raw.trim()?parseFinanceJSON(raw):{};
    if(!input||typeof input!=='object'||Array.isArray(input))throw new Error(t('Masukan harus objek JSON.','Input must be a JSON object.'));
    for(const [field,fields] of inputs){input[field]=await finReadCSV($('#fin-csv-'+field).files[0],fields);if(!alive())return;}
    if(key==='forecast'&&input.dueDates===undefined)input.dueDates=[];
    if(key==='currencies'&&!input.currencyScales)throw new Error(t('Tentukan skala tiap mata uang pada opsi JSON.','Set each currency scale in JSON options.'));
    if(!input||typeof input!=='object'||Array.isArray(input))throw new Error(t('Masukan harus objek JSON.','Input must be a JSON object.'));
    let result;
    const cutoff=$('#fin-cutoff')?.value;
    if(['bank','forecast','settlement'].includes(key)&&!cutoff)throw new Error(t('Pilih tanggal acuan laporan.','Choose a report as-of date.'));
    if(key==='forecast'&&cutoff>report.asOf)throw new Error(t('Tanggal proyeksi tidak boleh melampaui batas data laporan aktif.','Forecast date cannot exceed the active report cutoff.'));
    if(key==='profit')result=estimateProfitability({report,items:input.items});
    else if(key==='forecast'){
      const cutReport=reconcile({orders:report.rows,events:[...report.rows.flatMap(r=>r.events),...report.orphans],asOf:cutoff,tolerance:report.tolerance,feeTolerance:report.feeTolerance});
      result=forecastCashFlow({...input,report:cutReport});
      result={...result,backtest:evaluateCashFlowForecast({...input,report:cutReport})};
    }else if(key==='currencies')result=reconcileCurrencies(input);
    else if(key==='erp'){
      const ledger=$('#fin-erp').files[0];
      if(!ledger||ledger.size>8*1024*1024)throw new Error(t('Pilih CSV ERP maksimal 8 MB.','Choose an ERP CSV, max 8 MB.'));
      result=mapERPJournal(await fileText(ledger),input,ledger.name);
    }else{
      if(typeof runFinanceCore!=='function')throw new Error(t('Alat belum tersedia.','Tool not available.'));
      result=runFinanceCore(key,input,report,cutoff);
    }
    if(!alive())return;
    finResult=result;target.innerHTML=finRenderResult(result);
  }catch(err){if(alive()){target.textContent='';error.textContent=err.message||t('Masukan tidak valid.','Invalid input.');}}
  finally{if(alive())trigger.disabled=false;}
}
function financialToolAction(actionKey){
  const [,act,key]=actionKey.split(':');
  if(act==='open')return finOpen(key);
  if(act==='home')return openFinancialTools();
  if(act==='run')return finRun();
  if(act==='csv-template'&&finFields[finCurrent]?.[key]){
    const rows=finTemplate(finCurrent)?.[key];
    return saveCSV('payouttrace-'+key+'-template.csv',csv(Array.isArray(rows)?rows:[],finFields[finCurrent][key]));
  }
  if(act==='template')return saveFile('payouttrace-'+finCurrent+'-template.json',finJSON(finTemplate(finCurrent)));
  if(act==='example'&&simulated){const sample=finTemplate(finCurrent);$('#fin-input').closest('details').open=true;$('#fin-input').value=finJSON(sample);$('#fin-file').value='';for(const field of Object.keys(finFields[finCurrent]||{}))$('#fin-csv-'+field).value='';if($('#fin-cutoff')){$('#fin-cutoff').value=(sample.asOf&&sample.asOf!=='9999-12-31'?sample.asOf:report.asOf!=='9999-12-31'?report.asOf:report.rows.reduce((latest,row)=>[row.date,...row.events.map(e=>e.date)].reduce((a,b)=>a>b?a:b,latest),'2026-01-01'));}return;}
  if(act==='fee-csv'&&finResult?.scenario?.orders)return saveCSV('fee-scenario-orders.csv',csv(finResult.scenario.orders,orderFields));
  if(act==='download'&&finResult!==null)return saveFile('payouttrace-'+finCurrent+'-result.json',finJSON(finResult));
  if(act==='erp-template')return saveCSV('erp-sales-template.csv',csv(simulated?[{reference:'ERP-DEMO',date:'2026-12-01',amount:100000,currency:'IDR',status:'posted'}]:[],['reference','date','amount','currency','status']));
  if(act==='erp-csv'&&finCurrent==='erp'&&Array.isArray(finResult))return saveCSV('erp-orders.csv',csv(finResult,orderFields));
}
function financeTemplate(key,active){
  const samples=financeDemoData();
  if(key==='bank')return simulated?samples.bank:{transfers:[],bankRecords:[],amountTolerance:0,maxLagDays:7,maxEarlyDays:0};
  if(key==='settlement')return simulated?samples.settlements:{schedules:[],transfers:[],tolerance:0};
  if(key==='fee'){
    const r=active.rows[0];
    if(!r)return samples.fees;
    // Zero tariffs are an example, not a default assumption: user must edit before real use.
    const scopes=new Map();for(const row of active.rows){const k=JSON.stringify([row.market,row.shop]);if(!scopes.has(k)||scopes.get(k).date>row.date)scopes.set(k,row);}
    return {rules:[...scopes.values()].flatMap((row,j)=>components.map((component,i)=>({market:row.market,shop:row.shop,rule_id:'SAMPLE-'+j+'-'+(i+1),component,valid_from:row.date,rate_bps:simulated?0:null,fixed_amount:simulated?row[component]:null,currency:'IDR'}))),asOf:active.asOf};
  }
  return {};
}
function runFinanceCore(key,input,active,cutoff){
  if(key==='bank'){if(!input.transfers?.length&&!input.bankRecords?.length)throw new Error(t('Tambahkan data pencairan atau mutasi bank.','Add transfers or bank records.'));return bankReconcile({...input,asOf:cutoff});}
  if(key==='settlement'){if(!input.schedules?.length&&!input.transfers?.length)throw new Error(t('Tambahkan jadwal atau pencairan.','Add schedules or transfers.'));return trackSettlement({...input,asOf:cutoff});}
  if(key==='fee'){
    const calculated=computeFeeSchedule({...input,orders:active.rows,asOf:active.asOf});
    // Provide a reproducible scenario only when EVERY active order has a complete fee rule.
    // Do not replace primary orders or infer missing costs/rules as zero.
    if(calculated.rows.every(r=>r.status==='calculated'&&r.planned)){
      const plans=new Map(calculated.rows.map(r=>[JSON.stringify([r.order.market,r.order.shop,r.order.order_id]),r.planned]));
      const orders=active.rows.map(r=>{const result={};for(const f of orderFields)result[f]=r[f];return {...result,...plans.get(JSON.stringify([r.market,r.shop,r.order_id]))};});
      const scenario=reconcile({orders,events:[...active.rows.flatMap(r=>r.events),...active.orphans],asOf:active.asOf,tolerance:active.tolerance,feeTolerance:active.feeTolerance});
      return {...calculated,scenario:{summary:scenario.summary,orders}};
    }
    return calculated;
  }
  throw new Error('Unknown financial tool');
}
