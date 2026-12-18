import {emptyState,validateState,localDate,validDate,monthRange,shiftMonth,cycleRange,balances,summary,monthSummary,budgetSpent,position,debtRemaining,transactionFlow,occurrenceDate,dueOccurrences,processOccurrence,materializeRecurring,walletTypes,frequencies,pinnedCategories,parseMoney,currentCycleMonth,resumeSchedule,csv,transactionRows,parseCSV,importDraft} from './finance.mjs';
import {icon} from './icons.mjs';

// Keep the storage key so existing books and backups survive the rename.
const KEY='catatu-mandiri-v1', SNAPSHOT=KEY+'-recovery';
const $=s=>document.querySelector(s);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=n=>new Intl.NumberFormat('id-ID',{style:'currency',currency:'IDR',maximumFractionDigits:0}).format(n);
const short=n=>new Intl.NumberFormat('id-ID',{notation:'compact',maximumFractionDigits:1}).format(n);
const uuid=()=>crypto.randomUUID();
const formatDate=d=>new Intl.DateTimeFormat('id-ID',{day:'numeric',month:'short',year:'numeric'}).format(new Date(d+'T12:00:00'));
const formatMonth=m=>new Intl.DateTimeFormat('id-ID',{month:'long',year:'numeric'}).format(new Date(m+'-01T12:00:00'));
const menu=[['ringkasan','Ringkasan','grid'],['catatan','Catatan','book'],['kalender','Kalender','calendar'],['amplop','Anggaran','mail'],['statistik','Laporan','chart'],['dompet','Rekening','wallet'],['buku','Buku kas','ledger'],['kategori','Kategori','tag'],['berulang','Berulang','repeat'],['utang','Utang / piutang','people'],['impor','Impor & ekspor','download'],['pengaturan','Pengaturan','settings']];
let state=emptyState(),locked=false,storageError='',edit=null,undo=null,toastTimer,importData=null,restoreData=null;
const mobileLayout = matchMedia('(max-width: 640px)');
const ui={month:localDate().slice(0,7),rangeMode:'month',custom:monthRange(localDate().slice(0,7)),page:'ringkasan',search:'',type:'all',wallet:'all',category:'all',reportBook:'active',selectedDay:localDate(),listLimit:100};
try{
  const raw=localStorage.getItem(KEY);
  if(raw){const parsed=JSON.parse(raw);state=validateState(parsed);if(parsed.version!==2){localStorage.setItem(SNAPSHOT,raw);localStorage.setItem(KEY,JSON.stringify(state));}}
}catch{locked=true;storageError='Data tersimpan belum dapat dibaca. Data asli dipertahankan. Unduh data pemulihan melalui Pengaturan sebelum memulihkan cadangan.';}
const book=()=>state.books.find(b=>b.id===state.activeBookId);
const wallets=()=>state.wallets.filter(w=>w.bookId===state.activeBookId);
const category=id=>state.categories.find(c=>c.id===id);
const walletName=id=>state.wallets.find(w=>w.id===id)?.name||'—';
const categoryName=id=>{const c=category(id);return c?`${c.parentId?category(c.parentId)?.name+' / ':''}${c.name}`:'—';};
const typeName=t=>({income:'Pemasukan',expense:'Pengeluaran',transfer:'Transfer',debt:t.debtEvent==='opening'?'Pencairan pokok':'Pembayaran pokok/bunga'}[t.type]);
const range=()=>ui.rangeMode==='year'?{start:ui.month.slice(0,4)+'-01-01',end:ui.month.slice(0,4)+'-12-31'}:ui.rangeMode==='cycle'?cycleRange(ui.month,book().payday):ui.rangeMode==='custom'?ui.custom:monthRange(ui.month);
const scope=()=>({...range(),bookId:ui.page==='statistik'&&ui.reportBook==='all'?'all':state.activeBookId});
function notify(message,canUndo=false){
  if(settingsDialog.open&&!$('#form-dialog').open){
    $('#settings-feedback').textContent=message;
    return;
  }
  clearTimeout(toastTimer);$('#toast').innerHTML=esc(message)+(canUndo?'<button data-action="undo">Urungkan</button>':'');$('#toast').classList.add('visible');toastTimer=setTimeout(()=>$('#toast').classList.remove('visible'),canUndo?12000:6000);}
function persist(next,{snapshot=false}={}){
  if(locked)throw Error('Pulihkan data yang valid melalui Pengaturan terlebih dahulu.');
  const valid=validateState(next);
  writeStore(JSON.stringify(valid),snapshot);
  state=valid;
}
// The recovery copy doubles storage use; when it no longer fits, trade it for a downloaded file.
function writeStore(json,snapshot){
  const old=localStorage.getItem(KEY);
  try{if(snapshot&&old)localStorage.setItem(SNAPSHOT,old);localStorage.setItem(KEY,json);}
  catch{
    const full='Penyimpanan browser tidak tersedia atau penuh. Unduh cadangan terlebih dahulu.';
    if(!confirm('Penyimpanan browser penuh. Lanjutkan tanpa salinan pemulihan? Data sebelum perubahan akan diunduh sebagai berkas, dan salinan pemulihan lama di browser dihapus.'))throw Error(full);
    if(old)download(old,`pimbo-sebelum-perubahan-${localDate()}.json`,'application/json');
    try{localStorage.removeItem(SNAPSHOT);localStorage.setItem(KEY,json);}catch{throw Error(full);}
  }
}
function change(fn,message='',recover=false){const next=structuredClone(state);fn(next);persist(next,{snapshot:recover});render();if(message)notify(message);}
function download(data,name,type){const url=URL.createObjectURL(new Blob([data],{type}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function backup(){download(locked?localStorage.getItem(KEY)||'':JSON.stringify(state,null,2),`pimbo-${locked?'pemulihan':'cadangan'}-${localDate()}.json`,'application/json');}
function runSchedules(){if(locked||$('#form-dialog').open)return;try{const next=structuredClone(state),count=materializeRecurring(next);if(count){persist(next);render();notify(`${count} transaksi rutin dicatat. Periksa di Catatan.`);}}catch(e){notify(e.message);}}
function option(value,label,selected){return `<option value="${esc(value)}" ${value===selected?'selected':''}>${esc(label)}</option>`;}
function input(label,name,value='',type='text',attrs='',full=false){return `<label class="${full?'full':''}">${label}<input name="${name}" type="${type}" value="${esc(value)}" ${attrs}></label>`;}
function select(label,name,items,value='',full=false){return `<label class="${full?'full':''}">${label}<select name="${name}">${items.map(([v,l])=>option(v,l,value)).join('')}</select></label>`;}
const grouped=v=>typeof v==='number'?new Intl.NumberFormat('id-ID').format(v):v??'';
const preview=v=>{const n=parseMoney(v);return String(v).trim()===''?'':Number.isNaN(n)?'Gunakan angka bulat, contoh 50.000':money(n);};
const amountInput=(label,name,value='',full=false,signed=false)=>{const v=grouped(value);return `<label class="${full?'full':''}">${label}<input name="${name}" type="text" value="${esc(v)}" required maxlength="24" data-money inputmode="${signed?'text':'numeric'}" autocomplete="off"><small class="money-preview" aria-hidden="true">${esc(preview(v))}</small></label>`;};
const dateInput=(label,name,value,required=true)=>input(label,name,value,'date',`${required?'required':''} min="1900-01-01" max="2200-12-31"`);
const noteInput=(value='')=>input('Catatan','note',value,'text','required maxlength="160"',true);
const walletSelect=(name='wallet',value=wallets()[0]?.id,label='Rekening')=>select(label,name,wallets().map(w=>[w.id,w.name]),value);
const categorySelect=(type='expense',value='',name='category',allowTotal=false)=>select(allowTotal?'Kategori / total':'Kategori',name,[...(allowTotal?[['','Total pengeluaran']]:[]),...state.categories.filter(c=>c.type===type).map(c=>[c.id,categoryName(c.id)])],value);
const action=(label,name='new-transaction',symbol='plus',secondary=false)=>`<button class="button ${secondary?'secondary':'primary'}" data-action="${name}">${icon(symbol)}${label}</button>`;
const panel=(name,body,extra='')=>`<section class="panel"><div class="panel-head"><h2>${name}</h2>${extra}</div>${body}</section>`;
function empty(name,description,button='Catat transaksi',act='new-transaction'){return `<div class="empty"><div class="empty-icon">${icon('book')}</div><h3>${name}</h3><p>${description}</p>${button?action(button,act,'plus',true):''}</div>`;}
function period(){return `<div class="period"><button class="icon-button" data-action="prev" aria-label="Periode sebelumnya">${icon('left')}</button><button class="period-label" data-action="period">${ui.page==='kalender'||ui.rangeMode==='month'?formatMonth(ui.month):ui.rangeMode==='year'?ui.month.slice(0,4):`${formatDate(range().start)} – ${formatDate(range().end)}`}</button><button class="icon-button" data-action="next" aria-label="Periode berikutnya">${icon('right')}</button></div>`;}
function head(name,description,actions=action('Catat transaksi'),withPeriod=true){return `<div class="page-head"><div><h1>${name}</h1><p>${description}</p></div><div class="head-actions">${withPeriod?period():''}${actions}</div></div>`;}
function txRow(t,editable=true){const f=transactionFlow(state,t),isTransfer=t.type==='transfer';const badge=t.type==='debt'?'Pokok terpisah dari pendapatan':t.scheduleId?'Dari jadwal rutin':typeName(t);return `<div class="row"><span class="category-icon">${esc(isTransfer?'↔':t.type==='debt'?'🤝':category(t.category)?.icon||'📌')}</span><div class="row-info"><strong>${esc(t.note)}</strong><small>${esc(walletName(t.wallet))}${isTransfer?' → '+esc(walletName(t.toWallet)):''} · ${formatDate(t.date)}</small><small>${esc(t.category?categoryName(t.category):badge)}${t.fee?' · biaya '+money(t.fee):''}</small></div><div class="row-amount ${f.cash>0?'positive':f.cash<0?'negative':''}">${!isTransfer?(f.cash>0?'+':'−'):''}${money(t.amount)}<small>${esc(typeName(t))}</small></div>${editable?`<div class="list-actions">${t.type!=='debt'?`<button class="icon-button" data-action="edit-transaction" data-id="${esc(t.id)}" aria-label="Edit ${esc(t.note)}">${icon('edit')}</button>`:''}<button class="icon-button" data-action="delete-transaction" data-id="${esc(t.id)}" aria-label="Hapus ${esc(t.note)}">${icon('trash')}</button></div>`:''}</div>`;}
const bigAmount=n=>{const t=money(n);return `<div class="amount${t.length>15?' long':''}">${t}</div>`;};
function summaryCards(s,bookId=state.activeBookId){const p=position(state,bookId);return `<div class="summary-grid"><article class="summary total"><div class="summary-label">Saldo rekening ${icon('wallet')}</div>${bigAmount(p.walletBalance)}<div class="hint">Posisi bersih ${money(p.net)}</div></article><article class="summary"><div class="summary-label">Pendapatan ${icon('down')}</div>${bigAmount(s.income)}<div class="hint">Pokok pinjaman tidak dihitung</div></article><article class="summary"><div class="summary-label">Pengeluaran ${icon('up')}</div>${bigAmount(s.expense)}<div class="hint">Termasuk biaya dan bunga</div></article></div>`;}
function chart(s){const dates=Object.keys(s.daily).sort(),max=Math.max(1,...Object.values(s.daily).flatMap(x=>[x.income,x.expense]));return `<div class="chart-scroll"><div class="overview-chart" role="img" aria-label="Pendapatan ${money(s.income)}, pengeluaran ${money(s.expense)}">${(dates.length?dates:['_','__','___','____','_____','______']).map(d=>{const x=s.daily[d]||{income:0,expense:0};return `<div class="chart-column"><div class="bar-pair" title="${s.daily[d]?formatDate(d)+': masuk '+money(x.income)+', keluar '+money(x.expense):'Belum ada transaksi'}"><i style="height:${x.income/max*100}%"></i><i class="expense" style="height:${x.expense/max*100}%"></i></div><small>${s.daily[d]?d.slice(8)+'/'+d.slice(5,7):'—'}</small></div>`;}).join('')}</div></div>`;}
function progress(b){const spent=budgetSpent(state,b),percentage=b.amount?spent/b.amount*100:spent?100:0;return `<div class="budget-line"><span>Terpakai ${money(spent)}</span><span>${Math.round(percentage)}%</span></div><div class="progress" role="progressbar" aria-label="Pemakaian anggaran ${esc(categoryName(b.category))}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.min(100,Math.round(percentage))}"><i class="${spent>b.amount?'over':''}" style="width:${Math.min(100,percentage)}%"></i></div>`;}
function overview(){const s=summary(state,scope()),p=position(state),recent=s.transactions.slice().reverse().sort((a,b)=>b.date.localeCompare(a.date)).slice(0,5),active=state.budgets.filter(b=>b.bookId===state.activeBookId&&b.start<=range().end&&b.end>=range().start),pending=dueOccurrences(state).filter(x=>x.schedule.bookId===state.activeBookId);return head('Keuanganmu, tercatat.',`${book().name} · ${formatDate(range().start)} sampai ${formatDate(range().end)}`)+summaryCards(s)+`${pending.length?`<div class="notice"><strong>${pending.length} transaksi rutin menunggu konfirmasi.</strong> <a href="#berulang">Periksa jadwal</a></div>`:''}<div class="two-col"><div>${panel('Pendapatan & pengeluaran',`<div class="panel-body"><div class="chart-key"><div><small>Selisih periode</small><strong>${money(s.net)}</strong></div><div class="chart-legend"><span>Masuk</span><span>Keluar</span></div></div>${chart(s)}</div>`)}<div class="below">${panel('Catatan terbaru',recent.length?recent.map(t=>txRow(t)).join(''):empty('Mulai dari satu catatan','Tambahkan transaksi pertama untuk menghitung saldo.'),'<a class="text-button" href="#catatan">Lihat semua</a>')}</div></div><div>${panel('Anggaran berjalan',active.length?`<div class="mini-budget">${active.slice(0,4).map(b=>`<div class="budget-item"><div class="budget-line"><strong>${b.category?esc(categoryName(b.category)):'Total pengeluaran'}</strong><span>${money(b.amount)}</span></div>${progress(b)}</div>`).join('')}</div>`:empty('Siapkan anggaranmu','Pilih batas total atau kategori untuk periode yang kamu tentukan.','Buat anggaran','new-budget'),'<a class="text-button" href="#amplop">Kelola</a>')}<div class="below">${panel('Utang & piutang',`<div class="panel-body"><div class="stat-row"><span>Sisa utang</span><strong>${money(p.payable)}</strong></div><div class="stat-row"><span>Sisa piutang</span><strong>${money(p.receivable)}</strong></div><p class="form-help">Posisi bersih = saldo rekening + piutang − utang. Seluruh waktu.</p></div>`,'<a class="text-button" href="#utang">Kelola</a>')}</div></div></div>`;}
function filteredTransactions(){return summary(state,scope()).transactions.slice().reverse().filter(t=>(ui.type==='all'||t.type===ui.type)&&(ui.wallet==='all'||t.wallet===ui.wallet||t.toWallet===ui.wallet)&&(ui.category==='all'||t.category===ui.category||category(t.category)?.parentId===ui.category)&&`${t.note} ${categoryName(t.category)} ${walletName(t.wallet)}`.toLowerCase().includes(ui.search.toLowerCase())).sort((a,b)=>b.date.localeCompare(a.date));}
function transactionList(){const rows=filteredTransactions();return (rows.length?rows.slice(0,ui.listLimit).map(t=>txRow(t)).join(''):empty('Tidak ada catatan','Coba ubah periode atau filter, atau tambahkan transaksi.'))+`<div class="filter-count">${Math.min(rows.length,ui.listLimit)} dari ${rows.length} catatan · ${formatDate(range().start)} – ${formatDate(range().end)}${rows.length>ui.listLimit?'<button class="button secondary" data-action="more-transactions">Tampilkan 100 lagi</button>':''}</div>`;}
function notes(){return head('Catatan transaksi','Pendapatan, pengeluaran, transfer, dan pokok utang terpisah.')+panel('Riwayat',`<div class="toolbar"><label class="search">Cari catatan<input id="search" type="search" value="${esc(ui.search)}" placeholder="Catatan, kategori, rekening"></label><label>Jenis<select id="filter-type">${[['all','Semua'],['income','Pemasukan'],['expense','Pengeluaran'],['transfer','Transfer'],['debt','Utang/piutang']].map(([v,l])=>option(v,l,ui.type)).join('')}</select></label><label>Rekening<select id="filter-wallet">${[['all','Semua'],...wallets().map(w=>[w.id,w.name])].map(([v,l])=>option(v,l,ui.wallet)).join('')}</select></label><label>Kategori<select id="filter-category">${[['all','Semua'],...state.categories.map(c=>[c.id,categoryName(c.id)])].map(([v,l])=>option(v,l,ui.category)).join('')}</select></label></div><div id="transaction-list">${transactionList()}</div>`,'<button class="text-button" data-action="export-csv">Ekspor periode CSV</button>');}
function budgets(){const list=state.budgets.filter(b=>b.bookId===state.activeBookId&&b.start<=range().end&&b.end>=range().start);return head('Anggaran fleksibel','Batas total dan kategori, dengan tanggal awal dan akhir pilihanmu.',action('Buat anggaran','new-budget'))+`<div class="notice">Anggaran total dan kategori saling melengkapi. Keduanya tidak dijumlahkan sebagai alokasi baru. Perhitungan tiap kartu memakai tanggal pada kartu tersebut.</div><div class="card-grid">${list.map(b=>{const spent=budgetSpent(state,b),left=b.amount-spent;const days=Math.max(1,Math.round((new Date(b.end+'T12:00:00')-new Date(b.start+'T12:00:00'))/864e5)+1);const elapsed=Math.min(days,Math.max(1,Math.floor((new Date(localDate()+'T12:00:00')-new Date(b.start+'T12:00:00'))/864e5)+1));return `<article class="budget-card"><div class="card-top"><span class="category-icon">${esc(category(b.category)?.icon||'🎯')}</span><button class="icon-button" data-action="edit-budget" data-id="${esc(b.id)}" aria-label="Edit anggaran ${esc(categoryName(b.category))}">${icon('edit')}</button></div><h2>${b.category?esc(categoryName(b.category)):'Total pengeluaran'}</h2><small>${formatDate(b.start)} – ${formatDate(b.end)}</small><div class="amount ${left<0?'negative':''}">${money(Math.abs(left))}</div><small>${left<0?'Melebihi batas':'Sisa anggaran'} · batas ${money(b.amount)}</small><div class="below">${progress(b)}</div>${localDate()>=b.start&&localDate()<=b.end?`<p class="form-help">Proyeksi akhir periode ${money(Math.round(spent/elapsed*days))}, berdasarkan rata-rata pemakaian.</p>`:''}</article>`;}).join('')}<button class="wallet-add" data-action="new-budget">${icon('plus')}<span>Buat anggaran</span><small>Total atau per kategori</small></button></div>`;}
function walletPage(){const totals=balances(state);return head('Rekening & saldo','Tunai, bank, dompet digital, kartu, atau pinjaman.',action('Tambah rekening','new-wallet'),false)+`<div class="card-grid">${wallets().map(w=>`<article class="wallet-card"><div class="card-top"><span class="category-icon">${esc(w.icon)}</span><button class="icon-button" data-action="edit-wallet" data-id="${esc(w.id)}" aria-label="Edit rekening ${esc(w.name)}">${icon('edit')}</button></div><h2>${esc(w.name)}</h2><small>${walletTypes[w.type]}</small><div class="amount">${money(totals[w.id])}</div><p>Saldo awal ${money(w.initial)}</p>${w.type==='card'?`<p class="${w.limit&&Math.max(0,-totals[w.id])>w.limit?'negative':''}">Pemakaian ${money(Math.max(0,-totals[w.id]))} · limit ${money(w.limit)}</p>`:''}</article>`).join('')}</div><div class="tip"><span class="tip-icon">${icon('transfer')}</span><div><strong>Transfer tetap di dalam buku kas.</strong><p>Pokok tidak masuk laporan pendapatan/pengeluaran. Biaya transfer dicatat sebagai pengeluaran.</p></div><button class="text-button" data-action="new-transfer">Catat transfer</button></div><p class="form-help below">Saldo negatif kartu/pinjaman sudah mengurangi posisi bersih. Hindari mencatat kewajiban yang sama lagi pada modul Utang.</p>`;}
function booksPage(){return head('Buku kas','Pisahkan catatan pribadi, usaha, dan proyek.',action('Buat buku kas','new-book'),false)+`<div class="card-grid">${state.books.map(b=>`<article class="wallet-card"><div class="card-top"><span class="category-icon">📒</span><button class="icon-button" data-action="edit-book" data-id="${esc(b.id)}" aria-label="Edit buku ${esc(b.name)}">${icon('edit')}</button></div><h2>${esc(b.name)}</h2><small>${{personal:'Pribadi',business:'Usaha',project:'Proyek',other:'Lainnya'}[b.type]} · awal siklus tanggal ${b.payday}</small><div class="amount">${money(position(state,b.id).walletBalance)}</div><button class="button ${b.id===state.activeBookId?'secondary':'primary'}" data-action="switch-book" data-id="${esc(b.id)}">${b.id===state.activeBookId?'Buku aktif':'Buka buku'}</button></article>`).join('')}</div><p class="form-help below">Kategori dipakai bersama antar buku. Rekening, transaksi, anggaran, jadwal, dan utang tetap terpisah.</p>`;}
function categoriesPage(){return head('Kategori & subkategori','Susun kategori dua tingkat untuk laporan dan anggaran.',action('Tambah kategori','new-category'),false)+`<div class="two-col">${['expense','income'].map(type=>panel(type==='expense'?'Pengeluaran':'Pemasukan',state.categories.filter(c=>c.type===type&&!c.parentId).map(c=>[c,...state.categories.filter(x=>x.parentId===c.id)].map(x=>`<div class="row ${x.parentId?'child-category':''}"><span class="category-icon" style="background:${esc(x.color)}22">${esc(x.icon)}</span><div class="row-info"><strong>${esc(x.name)}</strong><small>${x.parentId?'Subkategori':pinnedCategories.includes(x.id)?'Kategori sistem':'Kategori utama'}</small></div><button class="icon-button" data-action="edit-category" data-id="${esc(x.id)}" aria-label="Edit kategori ${esc(x.name)}">${icon('edit')}</button></div>`).join('')).join(''))).join('')}</div>`;}
function recurringPage(){
  const list=state.recurring.filter(r=>r.bookId===state.activeBookId),due=dueOccurrences(state).filter(x=>x.schedule.bookId===state.activeBookId);
  return head('Transaksi berulang','Jadwalkan pencatatan otomatis atau periksa sebelum menyimpan.',action('Buat jadwal','new-recurring'),false)+`<div class="notice">Jadwal diproses saat aplikasi terbuka. Tidak ada proses atau notifikasi ketika browser ditutup. Jadwal otomatis yang terlewat dikejar saat dibuka kembali, maksimum 500 per putaran.</div>${due.length?panel('Menunggu konfirmasi',list.filter(r=>due.some(x=>x.schedule.id===r.id)).map(r=>`<div class="row"><div class="row-info"><strong>${esc(r.note)}</strong><small>${formatDate(occurrenceDate(r))} · ${due.filter(x=>x.schedule.id===r.id).length} jatuh tempo</small></div><strong>${money(r.amount)}</strong><button class="button secondary" data-action="skip-occurrence" data-id="${esc(r.id)}">Lewati</button><button class="button primary" data-action="confirm-occurrence" data-id="${esc(r.id)}">Catat</button></div>`).join('')):''}<div class="card-grid below">${list.map(r=>{const next=occurrenceDate(r),ended=!validDate(next)||(r.endDate&&next>r.endDate);return `<article class="wallet-card"><div class="card-top"><span class="category-icon">🔁</span><button class="icon-button" data-action="edit-recurring" data-id="${esc(r.id)}" aria-label="Edit jadwal ${esc(r.note)}">${icon('edit')}</button></div><h2>${esc(r.note)}</h2><div class="amount">${money(r.amount)}</div><small>${frequencies[r.frequency]} · ${r.type==='income'?'Pemasukan':'Pengeluaran'}</small><p>${!r.active?'Dijeda':ended?'Jadwal selesai':'Berikutnya '+formatDate(next)} · ${r.mode==='auto'?'Otomatis':'Perlu konfirmasi'}</p><button class="button secondary" data-action="toggle-recurring" data-id="${esc(r.id)}">${r.active?'Jeda jadwal':'Aktifkan jadwal'}</button></article>`;}).join('')||empty('Belum ada jadwal','Atur gaji, tagihan, atau kebutuhan rutin.','Buat jadwal','new-recurring')}</div>`;
}
function calendarPage(){
  const {start,end}=monthRange(ui.month),s=summary(state,{start,end}),d=new Date(start+'T12:00:00'),offset=(d.getDay()+6)%7,days=Number(end.slice(8)),planned={};
  for(const r of state.recurring.filter(r=>r.bookId===state.activeBookId&&r.active)){for(let i=r.nextIndex,guard=0;guard<500;guard++,i++){const date=occurrenceDate(r,i);if(date>end||(r.endDate&&date>r.endDate)||!validDate(date))break;if(date>=start)(planned[date]||=[]).push(r);}}
  const debtDue=state.debts.filter(d=>d.bookId===state.activeBookId&&d.due&&debtRemaining(state,d)>0);
  const rows=state.transactions.filter(t=>t.bookId===state.activeBookId&&t.date===ui.selectedDay);
  const cells=Array.from({length:42},(_,i)=>{const day=i-offset+1;if(day<1||day>days)return '<div class="calendar-blank"></div>';const date=ui.month+'-'+String(day).padStart(2,'0'),dayTotal=s.daily[date],count=(planned[date]?.length||0)+debtDue.filter(d=>d.due===date).length;return `<button class="calendar-day ${date===ui.selectedDay?'selected':''} ${date===localDate()?'today':''}" data-action="select-day" data-id="${date}" aria-label="${formatDate(date)}${dayTotal?', masuk '+money(dayTotal.income)+', keluar '+money(dayTotal.expense):''}${count?', '+count+' jadwal':''}"><strong>${day}</strong>${dayTotal?.income?`<small class="positive">+${short(dayTotal.income)}</small>`:''}${dayTotal?.expense?`<small class="negative">−${short(dayTotal.expense)}</small>`:''}${count?`<small>${count} jadwal</small>`:''}</button>`;}).join('');
  return head('Kalender keuangan','Pilih tanggal untuk melihat catatan dan rencana.',action('Catat di tanggal ini'),true)+`<div class="two-col"><section class="panel"><div class="panel-head"><h2>${formatMonth(ui.month)}</h2></div><div class="calendar-grid">${['Sen','Sel','Rab','Kam','Jum','Sab','Min'].map(x=>`<div class="calendar-weekday">${x}</div>`).join('')}${cells}</div></section>${panel(formatDate(ui.selectedDay),`${rows.length?rows.slice().reverse().map(t=>txRow(t)).join(''):empty('Belum ada transaksi','Catat transaksi pada tanggal yang dipilih.')}<div class="panel-body">${(planned[ui.selectedDay]||[]).map(r=>`<div class="notice">🔁 ${esc(r.note)} · ${money(r.amount)}<br><small>Rencana, belum menjadi transaksi.</small></div>`).join('')}${debtDue.filter(d=>d.due===ui.selectedDay).map(d=>`<div class="notice">Jatuh tempo ${d.direction==='payable'?'utang':'piutang'} ${esc(d.name)}: ${money(debtRemaining(state,d))}. <a href="#utang">Kelola</a></div>`).join('')}</div>`)}</div>`;
}
function debtPage(){const list=state.debts.filter(d=>d.bookId===state.activeBookId),p=position(state);return head('Utang & piutang','Pisahkan pokok, bunga, dan pembayaran sebagian.',action('Tambah utang / piutang','new-debt'),false)+`<div class="summary-grid"><article class="summary"><small>Sisa utang</small>${bigAmount(p.payable)}</article><article class="summary"><small>Sisa piutang</small>${bigAmount(p.receivable)}</article><article class="summary total"><small>Posisi bersih</small>${bigAmount(p.net)}</article></div><div class="card-grid">${list.map(d=>{const left=debtRemaining(state,d),overdue=left>0&&d.due&&d.due<localDate();return `<article class="wallet-card"><div class="card-top"><span class="category-icon">${d.direction==='payable'?'🤝':'💵'}</span><button class="icon-button" data-action="edit-debt" data-id="${esc(d.id)}" aria-label="Edit utang ${esc(d.name)}">${icon('edit')}</button></div><h2>${esc(d.name)}</h2><small>${d.direction==='payable'?'Saya berutang':'Orang lain berutang kepada saya'}</small><div class="amount">${money(left)}</div><small>${left===0?'Lunas':overdue?'Lewat jatuh tempo':d.due?'Jatuh tempo '+formatDate(d.due):'Tanpa jatuh tempo'}</small><p>Pokok awal ${money(d.principal)}</p><div class="card-actions">${left>0?`<button class="button primary" data-action="pay-debt" data-id="${esc(d.id)}">Catat pembayaran</button>`:''}<button class="button secondary" data-action="debt-detail" data-id="${esc(d.id)}">Riwayat</button></div></article>`;}).join('')||empty('Belum ada utang/piutang','Tambahkan pokok, pihak terkait, dan jatuh tempo.','Tambah catatan','new-debt')}</div><div class="notice below">Pencairan dan pembayaran pokok memengaruhi saldo rekening serta sisa utang/piutang, bukan pendapatan/pengeluaran. Hanya bunga dibukukan sebagai biaya atau pendapatan.</div>`;}
function reportPage(){
  const opts=scope(),s=summary(state,opts),previousEnd=new Date(opts.start+'T12:00:00'),days=Math.round((new Date(opts.end+'T12:00:00')-previousEnd)/864e5)+1;previousEnd.setDate(previousEnd.getDate()-1);const previousStart=new Date(previousEnd);previousStart.setDate(previousStart.getDate()-days+1);const prev=summary(state,{start:localDate(previousStart),end:localDate(previousEnd),bookId:opts.bookId});
  const grouped={};for(const [id,value]of Object.entries(s.byCategory)){const parent=category(id)?.parentId||id;grouped[parent]=(grouped[parent]||0)+value;}const sorted=Object.entries(grouped).sort((a,b)=>b[1]-a[1]);let at=0;const gradient=sorted.map(([id,v])=>{const from=at;at+=v/(s.expense||1)*100;return `${category(id)?.color||'#7f8783'} ${from}% ${at}%`;}).join(',');
  const months=Array.from({length:6},(_,i)=>shiftMonth(opts.end.slice(0,7),i-5)),monthly=months.map(m=>monthSummary(state,m,opts.bookId)),max=Math.max(1,...monthly.flatMap(m=>[m.income,m.expense]));
  return head('Laporan keuangan','Lihat seluruh kategori, arus kas, dan perbandingan periode.',`${action('CSV','export-csv','download',true)}${action('Excel','export-xlsx','download',true)}`)+`<div class="toolbar report-toolbar"><label>Buku kas<select id="report-scope">${option('active','Buku aktif',ui.reportBook)}${option('all','Semua buku',ui.reportBook)}</select></label><p class="form-help">${formatDate(opts.start)} – ${formatDate(opts.end)}</p></div>`+summaryCards(s,opts.bookId)+`<div class="notice">Selisih pengeluaran dari periode sebelumnya: <strong>${money(s.expense-prev.expense)}</strong>. Pembanding ${formatDate(localDate(previousStart))} – ${formatDate(localDate(previousEnd))} (${days} hari).</div><div class="two-col">${panel('Seluruh kategori pengeluaran',sorted.length?`<div class="donut" style="background:conic-gradient(${gradient})" role="img" aria-label="Seluruh pengeluaran ${money(s.expense)}"><div><small>Total</small><strong>${short(s.expense)}</strong></div></div><div class="stats-list">${sorted.map(([id,v])=>`<div class="stat-row"><div class="budget-line"><strong>${esc(categoryName(id))}</strong><span>${money(v)} · ${(v/s.expense*100).toFixed(1)}%</span></div><div class="progress"><i style="width:${v/s.expense*100}%;background:${category(id)?.color||'#7f8783'}"></i></div></div>`).join('')}</div>`:empty('Belum ada pengeluaran','Pilih periode lain atau tambahkan catatan.','',''))}${panel('Enam bulan terakhir',`<div class="panel-body"><div class="overview-chart" role="img" aria-label="Grafik pendapatan dan pengeluaran enam bulan">${monthly.map((m,i)=>`<div class="chart-column"><div class="bar-pair" title="${formatMonth(months[i])}: ${money(m.income)} masuk, ${money(m.expense)} keluar"><i style="height:${m.income/max*100}%"></i><i class="expense" style="height:${m.expense/max*100}%"></i></div><small>${months[i].slice(5)}/${months[i].slice(2,4)}</small></div>`).join('')}</div><div class="chart-legend below"><span>Pendapatan</span><span>Pengeluaran</span></div><div class="stat-row"><span>Arus kas eksternal masuk</span><strong>${money(s.cashIn)}</strong></div><div class="stat-row"><span>Arus kas eksternal keluar</span><strong>${money(s.cashOut)}</strong></div><p class="form-help">Arus kas mencakup pokok utang/piutang. Transfer antar rekening sendiri saling mengimbangi; biayanya tetap keluar.</p></div>`)}</div><div class="below">${panel('Rincian harian',Object.keys(s.daily).length?`<div class="table-wrap"><table class="daily-table"><thead><tr><th>Tanggal</th><th>Pendapatan</th><th>Pengeluaran</th><th>Perubahan kas</th></tr></thead><tbody>${Object.entries(s.daily).sort(([a],[b])=>b.localeCompare(a)).map(([d,v])=>`<tr><td>${formatDate(d)}</td><td>${money(v.income)}</td><td>${money(v.expense)}</td><td>${money(v.cash)}</td></tr>`).join('')}</tbody></table></div>`:empty('Belum ada data','Tidak ada transaksi dalam periode ini.','',''))}</div>`;
}
const importFields=[['date','Tanggal'],['type','Jenis'],['amount','Nominal'],['note','Catatan'],['category','Kategori'],['wallet','Rekening sumber'],['toWallet','Rekening tujuan'],['fee','Biaya transfer']];
function importPage(){
  let body='';if(importData){const rows=importData.sheets[importData.sheet],draft=importDraft(state,rows,importData.mapping,{defaultWallet:importData.wallet,numberFormat:importData.numberFormat});importData.draft=draft;body=`<div class="notice"><strong>${esc(importData.name)}</strong> · ${rows.length-1} baris. Tujuan: ${esc(book().name)}. Data masih berupa pratinjau.</div><div class="toolbar"><label>Sheet<select id="import-sheet">${Object.keys(importData.sheets).map(n=>option(n,n,importData.sheet)).join('')}</select></label><label>Rekening default<select id="import-wallet">${wallets().map(w=>option(w.id,w.name,importData.wallet)).join('')}</select></label><label>Format angka<select id="import-number">${option('id','Indonesia: 1.234,00',importData.numberFormat)}${option('en','Internasional: 1,234.00',importData.numberFormat)}</select></label></div><div class="mapping-grid">${importFields.map(([key,label])=>`<label>${label}<select data-map="${key}">${option('','Tidak dipetakan',importData.mapping[key])}${rows[0].map((h,i)=>option(String(i),String(h||'Kolom '+(i+1)),importData.mapping[key])).join('')}</select></label>`).join('')}</div><div class="notice"><strong>${draft.valid.length} valid</strong> · ${draft.duplicates.length} duplikat dilewati${draft.duplicates.length?` (baris ${draft.duplicates.slice(0,30).map(x=>x.row).join(', ')}${draft.duplicates.length>30?', …':''})`:''} · ${draft.invalid.length} perlu diperbaiki.${draft.skipped.length?` ${draft.skipped.length} baris utang/piutang dilewati, pindahkan lewat cadangan JSON.`:''} Nominal diproses sebagai Rupiah bulat. Kategori/rekening harus sudah tersedia.</div>${draft.invalid.length?`<div class="import-errors" role="status">${draft.invalid.slice(0,30).map(x=>`<p>Baris ${x.row}: ${esc(x.error)}</p>`).join('')}</div>`:''}<div class="table-wrap"><table class="daily-table"><thead><tr><th>Tanggal</th><th>Jenis</th><th>Catatan</th><th>Nominal</th></tr></thead><tbody>${draft.valid.slice(0,30).map(t=>`<tr><td>${formatDate(t.date)}</td><td>${typeName(t)}</td><td>${esc(t.note)}</td><td>${money(t.amount)}</td></tr>`).join('')}</tbody></table></div><p class="form-help">Pratinjau menampilkan maksimum 30 baris. Semua baris valid ikut diimpor.</p><div class="card-actions below"><button class="button primary" data-action="commit-import" ${!draft.valid.length||draft.invalid.length?'disabled':''}>Impor ${draft.valid.length} transaksi</button><button class="button secondary" data-action="cancel-import">Batalkan impor</button></div>`;}
  return head('Impor & ekspor','Pindahkan catatan melalui CSV atau Excel, seluruhnya di perangkat ini.','',false)+panel('Impor transaksi',`<div class="panel-body"><p class="settings-intro">Baris pertama berisi nama kolom. Petakan tanggal, jenis, nominal, kategori, dan rekening. Cadangan JSON dipulihkan melalui Pengaturan. File gambar/PDF tidak diproses.</p><div class="card-actions"><label class="button primary file-label">Pilih CSV / Excel<input id="ledger-file" type="file" accept=".csv,.xlsx,.xls" aria-label="Pilih file transaksi CSV atau Excel"></label><button class="button secondary" data-action="import-template">Unduh template CSV</button></div><div class="below">${body}</div></div>`)+`<div class="below">${panel('Ekspor transaksi',`<div class="panel-body"><p class="settings-intro">Ekspor buku aktif atau semua buku. JSON mencakup seluruh data; CSV/Excel adalah tabel transaksi, bukan pengganti backup lengkap.</p><div class="card-actions">${action('CSV buku aktif','export-all-csv','download',true)}${action('Excel semua buku','export-all-xlsx','download',true)}${action('Cadangan JSON','backup','download',true)}</div></div>`)}</div>`;
}
function settingsContent(){return `<div class="settings"><p class="settings-intro">Data hanya berada di browser ini. Cadangkan secara berkala. Setiap perubahan besar seperti impor dan pemulihan menyimpan satu salinan pemulihan lokal sebelumnya.</p>${panel('Tampilan',`<div class="setting-row"><div><h3>Mode tampilan</h3><p>Atur tampilan terang atau gelap.</p></div><button class="button secondary" data-action="theme">${state.theme==='dark'?'Gunakan mode terang':'Gunakan mode gelap'}</button></div>`)}${panel('Data dan cadangan',`<div class="setting-row"><div><h3>Cadangan lengkap JSON</h3><p>Semua buku, rekening, kategori, transaksi, anggaran, jadwal, dan utang/piutang.</p></div>${action('Unduh JSON','backup','download',true)}</div><div class="setting-row"><div><h3>Pulihkan cadangan</h3><p>Format lama versi mandiri juga dapat dipulihkan. Data saat ini akan diganti setelah konfirmasi.</p></div><label class="button secondary file-label">Impor JSON<input id="backup-file" type="file" accept=".json,application/json" aria-label="Pilih cadangan JSON"></label></div><div class="setting-row"><div><h3>Salinan pemulihan sebelumnya</h3><p>Satu salinan lokal terakhir sebelum migrasi, impor, penghapusan, atau pemulihan. Unduh untuk diperiksa atau dipulihkan.</p></div><button class="button secondary" data-action="recovery">Unduh salinan</button></div>`)}${panel('Penggunaan offline',`<div class="setting-row"><div><h3>Tetap mencatat di perangkat ini</h3><p>Aplikasi yang selesai dimuat disimpan untuk dibuka offline. Tidak ada akun maupun sinkronisasi. Gunakan berkas JSON untuk memindahkan data lengkap.</p><p>Impor dan ekspor Excel menggunakan SheetJS CE 0.20.3 yang disertakan secara lokal.</p></div></div>`)}</div>`;}
function settingsPage(){
  return head('Pengaturan','Cadangan, pemulihan, dan tampilan aplikasi lokal.','',false)+settingsContent();
}
function morePage(){
  const tools = menu.slice(4).map(([id,label,symbol]) =>
    `<a class="wallet-add" href="#${id}">${icon(symbol)}<span>${label}</span></a>`);
  return head('Alat keuangan','Pilih fitur untuk mengelola catatanmu.','',false)
    + `<div class="card-grid tools-grid">${tools.join('')}</div>`;
}
const settingsDialog = $('#settings-dialog');
function openSettings(){
  if(settingsDialog.open)return;
  $('#settings-dialog-body').innerHTML=settingsContent();
  $('#settings-feedback').textContent='';
  settingsDialog.showModal();
}
settingsDialog.addEventListener('click', event => {
  if(event.target===settingsDialog)settingsDialog.close();
});
settingsDialog.addEventListener('close', () => {
  if(!settingsDialog.open)$('#settings-dialog-body').replaceChildren();
});
function syncSelectedDay(){if(ui.selectedDay.slice(0,7)!==ui.month)ui.selectedDay=ui.month===localDate().slice(0,7)?localDate():ui.month+'-01';}
let shownPage='';
function render(){
  let page=location.hash.slice(1);
  const showSettings=page==='pengaturan'&&mobileLayout.matches;
  if(showSettings){
    page=ui.page==='pengaturan'?'ringkasan':ui.page;
    history.replaceState(null,'','#'+page);
  }
  ui.page=menu.some(m=>m[0]===page)||page==='lainnya'?page:'ringkasan';
  const label=menu.find(m=>m[0]===ui.page)?.[1]||'Lainnya';
  document.documentElement.dataset.theme=state.theme;
  const chromeColor=getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
  $('meta[name="theme-color"]').content=chromeColor;
  document.title=`${label} · PIMBO`;
  $('#main-nav').innerHTML=menu.map(([id,name,symbol])=>`<a href="#${id}" data-page="${id}" aria-label="${name}" title="${name}" ${id===ui.page?'aria-current="page" class="active"':''}>${icon(symbol)}<span class="nav-text">${name}</span></a>`).join('')
    + `<a class="mobile-more ${!['ringkasan','catatan','kalender','amplop'].includes(ui.page)?'active':''}" href="#lainnya" ${ui.page==='lainnya'?'aria-current="page"':''}>${icon('more')}<span class="nav-text">Lainnya</span></a>`;
  $('#book-crumb').textContent=book().name;
  $('#breadcrumb').textContent=label;
  const pages={ringkasan:overview,catatan:notes,amplop:budgets,dompet:walletPage,buku:booksPage,kategori:categoriesPage,kalender:calendarPage,berulang:recurringPage,utang:debtPage,statistik:reportPage,impor:importPage,pengaturan:settingsPage,lainnya:morePage};
  const main=$('#main'),active=document.activeElement,samePage=shownPage===ui.page;let keep='';
  if(samePage&&main.contains(active)&&active!==main)keep=active.id?'#'+CSS.escape(active.id):active.dataset.map?`[data-map="${active.dataset.map}"]`:active.dataset.action?`[data-action="${active.dataset.action}"]`+(active.dataset.id?`[data-id="${CSS.escape(active.dataset.id)}"]`:''):'';
  // Animate only on navigation so data updates do not flicker.
  main.classList.toggle('enter',!samePage);shownPage=ui.page;
  main.innerHTML=(storageError?`<div class="alert-banner" role="alert">${esc(storageError)} <a href="#pengaturan">Buka Pengaturan</a></div>`:'')+pages[ui.page]();
  if(keep)main.querySelector(keep)?.focus({preventScroll:true});
  if(showSettings)openSettings();
}
function dialog(title,fields,label='Simpan'){$('#dialog-title').textContent=title;$('#form-fields').innerHTML=fields;$('#save-button').textContent=label;$('#form-error').textContent='';$('#form-dialog').showModal();}
function deleteButton(kind,id,label){return id?`<button class="text-button negative below" type="button" data-action="delete-${kind}" data-id="${esc(id)}">Hapus ${label}</button>`:'';}
function transactionFields(t){return `<div class="type-tabs" role="group" aria-label="Jenis transaksi">${[['expense','Pengeluaran'],['income','Pemasukan'],['transfer','Transfer']].map(([type,label])=>`<button type="button" data-action="tx-type" data-id="${type}" aria-pressed="${t.type===type}">${label}</button>`).join('')}</div><div class="form-grid">${amountInput('Nominal (Rp)','amount',t.amount||'',true)}${noteInput(t.note)}${walletSelect('wallet',t.wallet,t.type==='transfer'?'Rekening asal':'Rekening')}${t.type==='transfer'?walletSelect('toWallet',t.toWallet,'Rekening tujuan'):categorySelect(t.type,t.category)}${dateInput('Tanggal','date',t.date)}${t.type==='transfer'?amountInput('Biaya transfer (Rp)','fee',t.fee||0):''}</div>`;}
function openEditor(kind,id=null,type='expense'){
  edit={kind,id};const startDate=ui.page==='kalender'?ui.selectedDay:localDate();let fields='',title='';
  if(kind==='transaction'){const t=id?state.transactions.find(t=>t.id===id):{type,amount:'',note:'',wallet:wallets()[0].id,toWallet:wallets()[1]?.id,category:state.categories.find(c=>c.type===type)?.id,date:startDate,fee:0};edit.type=t.type;title=id?'Edit transaksi':'Catat transaksi';fields=transactionFields(t);}
  if(kind==='wallet'){const w=id?state.wallets.find(w=>w.id===id):{name:'',type:'cash',initial:0,icon:'👛',limit:0};title=id?'Edit rekening':'Tambah rekening';fields=`<div class="form-grid">${input('Nama rekening','name',w.name,'text','required maxlength="60"',true)}${select('Jenis','type',Object.entries(walletTypes),w.type)}${select('Ikon','icon',['👛','🏦','💳','💵','📱','🐷'].map(i=>[i,i]),w.icon)}${amountInput('Saldo awal (Rp)','initial',w.initial,false,true)}${amountInput('Limit kartu (Rp, opsional)','limit',w.limit)}<p class="form-help full">Saldo awal dipakai sebelum transaksi pertama. Limit hanya ditampilkan untuk rekening kartu. Saldo negatif diperbolehkan.</p></div>${deleteButton('wallet',id,'rekening')}`;}
  if(kind==='book'){const b=id?state.books.find(b=>b.id===id):{name:'',type:'personal',payday:1};title=id?'Edit buku kas':'Buat buku kas';fields=`<div class="form-grid">${input('Nama buku kas','name',b.name,'text','required maxlength="60"',true)}${select('Jenis buku','type',[['personal','Pribadi'],['business','Usaha'],['project','Proyek'],['other','Lainnya']],b.type)}${input('Tanggal awal siklus','payday',b.payday,'number','required min="1" max="31" step="1"')}<p class="form-help full">Siklus dapat dimulai pada tanggal gajian. Tanggal 29–31 menyesuaikan hari terakhir bulan pendek. Buku baru mendapat satu rekening Tunai kosong.</p></div>${deleteButton('book',id,'buku kas')}`;}
  if(kind==='category'){const c=id?category(id):{name:'',type:'expense',parentId:null,icon:'📌',color:'#398e89'};title=id?'Edit kategori':'Tambah kategori';fields=`<div class="form-grid">${input('Nama kategori','name',c.name,'text','required maxlength="60"',true)}${select('Jenis','type',[['expense','Pengeluaran'],['income','Pemasukan']],c.type)}${select('Induk kategori','parentId',[['','Kategori utama'],...state.categories.filter(x=>!x.parentId&&x.id!==id).map(x=>[x.id,`${x.name} (${x.type==='income'?'masuk':'keluar'})`])],c.parentId||'')}${input('Ikon','icon',c.icon,'text','required maxlength="20"')}${input('Warna','color',c.color,'color','required')}<p class="form-help full">Induk dan subkategori harus mempunyai jenis yang sama. Maksimum dua tingkat. Nama jenis yang sama harus unik untuk impor.</p></div>${!pinnedCategories.includes(id)?deleteButton('category',id,'kategori'):''}`;}
  if(kind==='budget'){const b=id?state.budgets.find(b=>b.id===id):{category:null,amount:'',...cycleRange(ui.rangeMode!=='cycle'&&ui.month===localDate().slice(0,7)?currentCycleMonth(book().payday):ui.month,book().payday)};title=id?'Edit anggaran':'Buat anggaran';fields=`<div class="form-grid">${categorySelect('expense',b.category||'','category',true)}${amountInput('Batas pengeluaran (Rp)','amount',b.amount)}${dateInput('Mulai','start',b.start)}${dateInput('Selesai','end',b.end)}<p class="form-help full">Subkategori ikut dihitung dalam anggaran induknya. Batas total dan kategori tidak dijumlahkan. Tanggal awal mengikuti siklus buku dan dapat diubah.</p></div>${deleteButton('budget',id,'anggaran')}`;}
  if(kind==='recurring'){const r=id?state.recurring.find(r=>r.id===id):{note:'',type:'expense',amount:'',wallet:wallets()[0].id,category:state.categories.find(c=>c.type==='expense').id,frequency:'monthly',startDate:localDate(),endDate:'',mode:'confirm',active:true};title=id?'Edit jadwal':'Buat jadwal rutin';fields=`<div class="form-grid">${noteInput(r.note)}${select('Jenis','type',[['expense','Pengeluaran'],['income','Pemasukan']],r.type)}${amountInput('Nominal (Rp)','amount',r.amount)}${walletSelect('wallet',r.wallet)}${categorySelect(r.type,r.category)}${select('Frekuensi','frequency',Object.entries(frequencies),r.frequency)}${select('Saat jatuh tempo','mode',[['confirm','Minta konfirmasi'],['auto','Catat otomatis saat aplikasi terbuka']],r.mode)}${dateInput('Tanggal awal','startDate',r.startDate)}${dateInput('Tanggal akhir, opsional','endDate',r.endDate,false)}<label class="check-label full"><input name="active" type="checkbox" ${r.active?'checked':''}> Jadwal aktif</label><p class="form-help full">Tanggal awal dan frekuensi jadwal yang sudah dibuat dikunci agar tidak mencatat ulang. Buat jadwal baru jika ingin mengganti polanya.</p></div>${deleteButton('recurring',id,'jadwal')}`;}
  if(kind==='debt'){const d=id?state.debts.find(d=>d.id===id):{name:'',direction:'payable',principal:'',date:localDate(),due:'',note:'',recordOpening:true};title=id?'Edit utang / piutang':'Tambah utang / piutang';fields=`<div class="form-grid">${input('Nama pihak / judul','name',d.name,'text','required maxlength="100"',true)}${select('Jenis catatan','direction',[['payable','Saya berutang'],['receivable','Saya memberi pinjaman']],d.direction)}${amountInput('Pokok awal (Rp)','principal',d.principal)}${dateInput('Tanggal awal','date',d.date)}${dateInput('Jatuh tempo, opsional','due',d.due,false)}${input('Keterangan, opsional','note',d.note,'text','maxlength="500"',true)}${!id?`${walletSelect()}<label class="check-label"><input name="recordOpening" type="checkbox" checked> Catat dana awal pada rekening</label><p class="form-help full">Utang: dana masuk. Piutang: dana keluar. Matikan jika saldo awal rekening sudah mencakup dana ini. Pokok tidak masuk pendapatan/pengeluaran.</p>`:'<p class="form-help full">Pokok, jenis, dan tanggal awal dikunci agar pembayaran lama tetap konsisten. Nama, keterangan, dan jatuh tempo dapat diubah.</p>'}</div>${deleteButton('debt',id,'utang/piutang')}`;}
  if(kind==='payment'){const d=state.debts.find(d=>d.id===id);title=d.direction==='payable'?'Bayar utang':'Terima pembayaran piutang';fields=`<div class="notice">${esc(d.name)} · sisa pokok ${money(debtRemaining(state,d))}</div><div class="form-grid">${amountInput('Pokok dibayar (Rp)','principal',debtRemaining(state,d))}${amountInput('Bunga (Rp)','interest',0)}${walletSelect('wallet',wallets()[0].id,d.direction==='payable'?'Dari rekening':'Ke rekening')}${dateInput('Tanggal pembayaran','date',localDate())}${noteInput(`Pembayaran ${d.name}`)}</div><p class="form-help">Pokok mengurangi kewajiban/piutang. Bunga ${d.direction==='payable'?'menjadi pengeluaran':'menjadi pendapatan'}.</p>`;}
  if(kind==='period'){title='Pilih periode laporan';fields=`<div class="form-grid">${select('Jenis periode','rangeMode',[['month','Bulan kalender'],['cycle','Siklus gajian'],['year','Tahun'],['custom','Rentang tanggal']],ui.rangeMode,true)}${input('Bulan / awal siklus','month',ui.month,'month','required',true)}${dateInput('Tanggal awal khusus','start',ui.custom.start)}${dateInput('Tanggal akhir khusus','end',ui.custom.end)}</div><p class="form-help">Rentang khusus dipakai ketika jenis periode Rentang tanggal dipilih. Kalender tetap menampilkan bulan yang dipilih.</p>`;}
  dialog(title,fields);
  if(kind==='recurring'&&id)for(const name of ['startDate','frequency'])$(`[name="${name}"]`).disabled=true;
  if(kind==='debt'&&id)for(const name of ['direction','principal','date'])$(`[name="${name}"]`).disabled=true;
}
function removeRecord(kind,id){
  const before=structuredClone(state),next=structuredClone(state);
  if(kind==='transaction'){const t=next.transactions.find(t=>t.id===id);if(t?.type==='debt'&&t.debtEvent==='opening')throw Error('Hapus catatan utang/piutang melalui modul Utang, bukan pencairan awalnya.');next.transactions=next.transactions.filter(t=>t.id!==id);}
  if(kind==='wallet'){
    const w=next.wallets.find(w=>w.id===id);if(next.wallets.filter(x=>x.bookId===w.bookId).length===1)throw Error('Minimal satu rekening per buku harus tetap ada.');
    if(next.transactions.some(t=>t.wallet===id||t.toWallet===id)||next.recurring.some(r=>r.wallet===id))throw Error('Rekening masih dipakai transaksi atau jadwal.');if(w.initial!==0)throw Error('Kosongkan saldo awal sebelum menghapus rekening.');next.wallets=next.wallets.filter(w=>w.id!==id);
  }
  if(kind==='category'){
    if(pinnedCategories.includes(id)||next.categories.some(c=>c.parentId===id)||next.transactions.some(t=>t.category===id)||next.budgets.some(b=>b.category===id)||next.recurring.some(r=>r.category===id))throw Error('Kategori sistem, kategori terpakai, atau induk dengan subkategori tidak dapat dihapus.');next.categories=next.categories.filter(c=>c.id!==id);
  }
  if(kind==='book'){
    if(next.books.length===1)throw Error('Buku terakhir tidak dapat dihapus.');
    if(['transactions','budgets','recurring','debts'].some(k=>next[k].some(x=>x.bookId===id))||next.wallets.some(w=>w.bookId===id&&w.initial!==0))throw Error('Buku masih berisi data. Kosongkan sebelum menghapus.');
    next.wallets=next.wallets.filter(w=>w.bookId!==id);next.books=next.books.filter(b=>b.id!==id);if(next.activeBookId===id)next.activeBookId=next.books[0].id;
  }
  if(kind==='budget')next.budgets=next.budgets.filter(b=>b.id!==id);
  if(kind==='recurring')next.recurring=next.recurring.filter(r=>r.id!==id);
  if(kind==='debt'){if(next.transactions.some(t=>t.debtId===id&&t.debtEvent==='payment'))throw Error('Hapus pembayaran dari Riwayat terlebih dahulu.');next.transactions=next.transactions.filter(t=>t.debtId!==id);next.debts=next.debts.filter(d=>d.id!==id);}
  persist(next,{snapshot:true});undo=before;$('#form-dialog').close();edit=null;render();notify('Data dihapus. Salinan pemulihan disimpan.',true);
}
function submitEditor(event){
  event.preventDefault();if(!edit)return;
  try{
    if(edit.kind==='detail'){$('#form-dialog').close();edit=null;return;}
    if(edit.kind==='restore'){
      if(!$('[name="confirmRestore"]').checked)throw Error('Centang konfirmasi penggantian data.');
      const next=validateState(restoreData);writeStore(JSON.stringify(next),true);state=next;locked=false;storageError='';restoreData=null;edit=null;$('#form-dialog').close();render();notify('Cadangan dipulihkan.');return;
    }
    const f=Object.fromEntries(new FormData($('#editor'))),next=structuredClone(state),id=edit.id||uuid(),bookId=state.activeBookId;
    for(const el of $('#editor').querySelectorAll('[data-money]')){const n=parseMoney(el.value);if(Number.isNaN(n))throw Error('Nominal harus Rupiah bulat, contoh 50.000.');f[el.name]=n;}
    const lists={transaction:'transactions',wallet:'wallets',book:'books',category:'categories',budget:'budgets',recurring:'recurring',debt:'debts',payment:'debts'};
    if(edit.id&&lists[edit.kind]&&!next[lists[edit.kind]].some(x=>x.id===edit.id))throw Error('Data ini sudah dihapus, mungkin dari tab lain. Tutup formulir lalu periksa kembali.');
    if(edit.kind==='period'){
      if(!validDate(f.start)||!validDate(f.end)||f.start>f.end)throw Error('Rentang tanggal tidak valid.');monthRange(f.month);
      const now=localDate().slice(0,7),cycle=currentCycleMonth(book().payday);let month=f.month;
      if(f.rangeMode==='cycle'&&ui.rangeMode!=='cycle'&&month===now)month=cycle;else if(f.rangeMode!=='cycle'&&ui.rangeMode==='cycle'&&month===cycle)month=now;
      ui.month=month;ui.rangeMode=f.rangeMode;ui.custom={start:f.start,end:f.end};syncSelectedDay();
    }
    if(edit.kind==='transaction'){
      const old=edit.id?next.transactions.find(t=>t.id===id):{};
      const t={...old,id,bookId,type:edit.type,amount:Number(f.amount),note:f.note.trim(),date:f.date,wallet:f.wallet,category:edit.type==='transfer'?null:f.category,fee:edit.type==='transfer'?Number(f.fee):0,...(edit.type==='transfer'?{toWallet:f.toWallet}:{})};
      if(edit.id)next.transactions=next.transactions.map(x=>x.id===id?t:x);else next.transactions.push(t);
    }
    if(edit.kind==='wallet'){
      if(next.wallets.some(w=>w.id!==id&&w.bookId===bookId&&w.name.toLowerCase()===f.name.trim().toLowerCase()))throw Error('Nama rekening sudah dipakai di buku ini.');
      const w={id,bookId,name:f.name.trim(),type:f.type,icon:f.icon,initial:Number(f.initial),limit:Number(f.limit)};if(edit.id)next.wallets=next.wallets.map(x=>x.id===id?w:x);else next.wallets.push(w);
    }
    if(edit.kind==='book'){
      if(next.books.some(b=>b.id!==id&&b.name.toLowerCase()===f.name.trim().toLowerCase()))throw Error('Nama buku sudah dipakai.');const b={id,name:f.name.trim(),type:f.type,payday:Number(f.payday)};
      if(edit.id)next.books=next.books.map(x=>x.id===id?b:x);else{next.books.push(b);next.wallets.push({id:uuid(),bookId:id,name:'Tunai',initial:0,icon:'👛',type:'cash',limit:0});next.activeBookId=id;}
    }
    if(edit.kind==='category'){
      if(next.categories.some(c=>c.id!==id&&c.type===f.type&&c.name.toLowerCase()===f.name.trim().toLowerCase()))throw Error('Nama kategori dengan jenis yang sama sudah dipakai.');
      const c={id,name:f.name.trim(),type:f.type,parentId:f.parentId||null,icon:f.icon.trim(),color:f.color};if(pinnedCategories.includes(id)&&(c.parentId||c.type!==category(id).type))throw Error('Jenis/induk kategori sistem tidak dapat diubah.');if(edit.id)next.categories=next.categories.map(x=>x.id===id?c:x);else next.categories.push(c);
    }
    if(edit.kind==='budget'){
      if(next.budgets.some(b=>b.id!==id&&b.bookId===bookId&&(b.category||'')===f.category&&b.start<=f.end&&b.end>=f.start))throw Error('Sudah ada anggaran kategori/total ini pada periode yang bertumpuk.');
      const b={id,bookId,category:f.category||null,amount:Number(f.amount),start:f.start,end:f.end};if(edit.id)next.budgets=next.budgets.map(x=>x.id===id?b:x);else next.budgets.push(b);
    }
    if(edit.kind==='recurring'){
      const old=edit.id?next.recurring.find(r=>r.id===id):null;
      const r={id,bookId,note:f.note.trim(),type:f.type,amount:Number(f.amount),wallet:f.wallet,category:f.category,frequency:old?.frequency||f.frequency,startDate:old?.startDate||f.startDate,endDate:f.endDate,mode:f.mode,active:Boolean(f.active),nextIndex:old?.nextIndex||0};if(old&&!old.active&&r.active)resumeSchedule(r);if(edit.id)next.recurring=next.recurring.map(x=>x.id===id?r:x);else next.recurring.push(r);
    }
    if(edit.kind==='debt'){
      const old=edit.id?next.debts.find(d=>d.id===id):null;
      const d={id,bookId,name:f.name.trim(),direction:old?.direction||f.direction,principal:old?.principal||Number(f.principal),date:old?.date||f.date,due:f.due,note:f.note,recordOpening:old?.recordOpening??Boolean(f.recordOpening)};
      if(edit.id)next.debts=next.debts.map(x=>x.id===id?d:x);else{next.debts.push(d);if(d.recordOpening)next.transactions.push({id:uuid(),bookId,type:'debt',amount:d.principal,principal:d.principal,interest:0,debtId:id,debtEvent:'opening',date:d.date,wallet:f.wallet,note:`Pokok awal ${d.name}`.slice(0,160),category:null,fee:0});}
    }
    if(edit.kind==='payment'){
      const d=next.debts.find(d=>d.id===edit.id);next.transactions.push({id:uuid(),bookId:d.bookId,type:'debt',amount:Number(f.principal)+Number(f.interest),principal:Number(f.principal),interest:Number(f.interest),debtId:d.id,debtEvent:'payment',date:f.date,wallet:f.wallet,note:f.note.trim(),category:null,fee:0});
    }
    if(edit.kind!=='period')persist(next);
    if(edit.kind==='transaction'){ui.month=f.date.slice(0,7);ui.rangeMode='month';}
    $('#form-dialog').close();edit=null;render();notify('Data berhasil disimpan.');runSchedules();
  }catch(e){$('#form-error').textContent=e.message;}
}
function detectMapping(rows){
  const aliases={date:['tanggal','date'],type:['jenis','type'],amount:['nominal idr','nominal','amount','jumlah'],note:['catatan','note','keterangan'],category:['kategori','category'],wallet:['dompet','rekening','account'],toWallet:['dompet tujuan','rekening tujuan'],fee:['biaya transfer','biaya','fee']};const headers=rows[0].map(x=>String(x??'').trim().toLowerCase());
  return Object.fromEntries(Object.entries(aliases).map(([k,names])=>[k,String(headers.findIndex(h=>names.includes(h)))=== '-1'?'':String(headers.findIndex(h=>names.includes(h)))]));
}
async function prepareLedger(file){
  if(!file)return;if(file.size>15e6)throw Error('Maksimum ukuran file 15 MB.');let sheets={};
  if(/\.csv$/i.test(file.name))sheets.CSV=parseCSV(await file.text());
  else if(/\.xlsx?$/i.test(file.name)){
    const XLSX=await import('./vendor/xlsx.mjs');const wb=XLSX.read(await file.arrayBuffer(),{type:'array',cellDates:true,sheetRows:10002});
    for(const name of wb.SheetNames.slice(0,30)){const sheet=wb.Sheets[name];if(sheet['!ref']){const r=XLSX.utils.decode_range(sheet['!ref']);if(r.e.c>99)throw Error('Maksimum 100 kolom per sheet.');}sheets[name]=XLSX.utils.sheet_to_json(sheet,{header:1,defval:'',raw:true,blankrows:false});}
  }else throw Error('Gunakan file CSV, XLS, atau XLSX.');
  for(const rows of Object.values(sheets))if(!rows.length||rows.length>10001||rows[0].length>100)throw Error('File memerlukan header dan maksimum 10.000 baris / 100 kolom.');
  const sheet=Object.keys(sheets)[0];if(!sheet)throw Error('Tidak ada sheet yang dapat dibaca.');
  importData={name:file.name,sheets,sheet,mapping:detectMapping(sheets[sheet]),wallet:wallets()[0].id,numberFormat:'id',bookId:state.activeBookId};render();
}
async function exportExcel(all=false){
  notify('Menyiapkan Excel…');const XLSX=await import('./vendor/xlsx.mjs'),options=all?{bookId:'all'}:scope(),rows=transactionRows(state,options),wb=XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(rows),'Transaksi');
  const s=summary(state,options);XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet([['Ringkasan','Rupiah'],['Pendapatan',s.income],['Pengeluaran',s.expense],['Selisih',s.net],['Arus kas masuk',s.cashIn],['Arus kas keluar',s.cashOut]]),'Ringkasan');
  download(XLSX.write(wb,{bookType:'xlsx',type:'array'}),`pimbo-laporan-${localDate()}.xlsx`,'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');notify('Excel siap diunduh.');
}
function selectBook(id){if(importData&&id!==state.activeBookId)importData=null;ui.wallet='all';ui.category='all';change(s=>s.activeBookId=id);}
function showDebtDetail(id){const d=state.debts.find(d=>d.id===id);edit={kind:'detail'};dialog(`Riwayat ${d.name}`,`<div class="notice">Pokok awal ${money(d.principal)} · tersisa ${money(debtRemaining(state,d))}</div><div class="debt-history">${state.transactions.filter(t=>t.debtId===id).slice().reverse().map(t=>txRow(t)).join('')||'<p class="form-help">Pokok awal dicatat tanpa perpindahan dana.</p>'}</div>`,'Tutup');}
document.addEventListener('click',async e=>{
  const settingsLink=e.target.closest('a[href="#pengaturan"]');
  if(settingsLink&&mobileLayout.matches&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!e.shiftKey){
    e.preventDefault();
    openSettings();
    return;
  }
  const button=e.target.closest('[data-action]');if(!button)return;const {action:act,id}=button.dataset;
  try{
    if(act.startsWith('delete-')){removeRecord(act.slice(7),id);return;}
    if(act.startsWith('edit-')){openEditor(act.slice(5),id);return;}
    if(act.startsWith('new-')){if(act==='new-transfer')openEditor('transaction',null,'transfer');else openEditor(act.slice(4));return;}
    switch(act){
      case 'more-transactions':ui.listLimit+=100;$('#transaction-list').innerHTML=transactionList();break;
      case 'undo':if(undo){persist(undo,{snapshot:true});undo=null;render();notify('Data dipulihkan.');}break;
      case 'switch-book':selectBook(id);break;
      case 'open-settings':openSettings();break;
      case 'close-dialog':$('#form-dialog').close();edit=null;break;
      case 'tx-type':{const f=Object.fromEntries(new FormData($('#editor')));edit.type=id;$('#form-fields').innerHTML=transactionFields({...f,type:id,category:state.categories.find(c=>c.type===id)?.id,toWallet:f.toWallet||wallets()[1]?.id});$(`#form-fields [data-action="tx-type"][data-id="${id}"]`).focus();break;}
      case 'prev':case 'next':{
        const delta=act==='prev'?-1:1;
        if(ui.rangeMode==='custom'&&ui.page!=='kalender'){
          const start=new Date(ui.custom.start+'T12:00:00'),end=new Date(ui.custom.end+'T12:00:00'),days=Math.round((end-start)/864e5)+1;
          start.setDate(start.getDate()+delta*days);end.setDate(end.getDate()+delta*days);
          if(validDate(localDate(start))&&validDate(localDate(end)))ui.custom={start:localDate(start),end:localDate(end)};
        }else{const candidate=shiftMonth(ui.month,delta*(ui.rangeMode==='year'&&ui.page!=='kalender'?12:1));if(candidate>='1901-01'&&candidate<='2199-12')ui.month=candidate;syncSelectedDay();}
        render();break;
      }
      case 'period':openEditor('period');break;
      case 'select-day':ui.selectedDay=id;render();break;
      case 'theme':
        change(s=>s.theme=s.theme==='dark'?'light':'dark');
        if(settingsDialog.open)button.textContent=state.theme==='dark'?'Gunakan mode terang':'Gunakan mode gelap';
        break;
      case 'backup':backup();break;
      case 'recovery':{const raw=localStorage.getItem(SNAPSHOT);if(!raw)throw Error('Belum ada salinan pemulihan.');download(raw,`pimbo-pemulihan-${localDate()}.json`,'application/json');break;}
      case 'export-csv':download(csv(state,scope()),`pimbo-periode-${localDate()}.csv`,'text/csv;charset=utf-8');break;
      case 'export-all-csv':download(csv(state),`pimbo-buku-${localDate()}.csv`,'text/csv;charset=utf-8');break;
      case 'export-xlsx':await exportExcel();break;
      case 'export-all-xlsx':await exportExcel(true);break;
      case 'pay-debt':openEditor('payment',id);break;
      case 'debt-detail':showDebtDetail(id);break;
      case 'toggle-recurring':change(s=>{const r=s.recurring.find(r=>r.id===id);r.active=!r.active;if(r.active)resumeSchedule(r);},'Status jadwal diperbarui.');runSchedules();break;
      case 'confirm-occurrence':case 'skip-occurrence':change(s=>{const r=s.recurring.find(r=>r.id===id);if(occurrenceDate(r)>localDate())throw Error('Jadwal belum jatuh tempo.');processOccurrence(s,r,r.nextIndex,{skip:act==='skip-occurrence'});},act==='skip-occurrence'?'Satu jadwal dilewati.':'Transaksi rutin dicatat.');break;
      case 'cancel-import':importData=null;render();break;
      case 'commit-import':{
        if(!importData||importData.bookId!==state.activeBookId)throw Error('Buku tujuan sudah berubah. Pilih file kembali.');
        const draft=importDraft(state,importData.sheets[importData.sheet],importData.mapping,{defaultWallet:importData.wallet,numberFormat:importData.numberFormat});if(draft.invalid.length||!draft.valid.length)throw Error('Perbaiki semua baris bermasalah sebelum impor.');
        change(s=>s.transactions.push(...draft.valid.map(t=>({...t,id:uuid()}))),`${draft.valid.length} transaksi diimpor. Duplikat dilewati.`,true);importData=null;render();break;
      }
      case 'import-template':download('\uFEFFTanggal,Jenis,Catatan,Kategori,Dompet,Dompet tujuan,Nominal IDR,Biaya transfer\r\n'+localDate()+',Pengeluaran,Makan siang,Makan & minum,"'+wallets()[0].name.replaceAll('"','""')+'",,35000,0', 'pimbo-template.csv','text/csv;charset=utf-8');break;
    }
  }catch(error){if($('#form-dialog').open)$('#form-error').textContent=error.message;else notify(error.message);}
});
$('#editor').addEventListener('submit',submitEditor);
document.addEventListener('input',e=>{if(e.target.matches('[data-money]'))e.target.nextElementSibling.textContent=preview(e.target.value);if(e.target.id==='search'){ui.search=e.target.value;ui.listLimit=100;$('#transaction-list').innerHTML=transactionList();}});
document.addEventListener('change',async e=>{
  const el=e.target;
  try{
    if(el.name==='type'&&edit?.kind==='recurring')$('#editor [name="category"]').innerHTML=state.categories.filter(c=>c.type===el.value).map(c=>option(c.id,categoryName(c.id))).join('');
    if(el.id.startsWith('filter-')){ui.listLimit=100;ui[{ 'filter-type':'type','filter-wallet':'wallet','filter-category':'category'}[el.id]]=el.value;$('#transaction-list').innerHTML=transactionList();}
    if(el.id==='report-scope'){ui.reportBook=el.value;render();}
    if(el.id==='ledger-file'){const file=el.files[0];await prepareLedger(file);el.value='';}
    if(el.id==='import-sheet'){importData.sheet=el.value;importData.mapping=detectMapping(importData.sheets[el.value]);render();}
    if(el.id==='import-wallet'){importData.wallet=el.value;render();}
    if(el.id==='import-number'){importData.numberFormat=el.value;render();}
    if(el.dataset.map){importData.mapping[el.dataset.map]=el.value;render();}
    if(el.id==='backup-file'){
      const file=el.files[0];el.value='';if(!file)return;if(file.size>30e6)throw Error('Cadangan maksimal 30 MB.');restoreData=validateState(JSON.parse(await file.text()));edit={kind:'restore'};
      dialog('Pulihkan cadangan?',`<div class="notice">File berisi ${restoreData.books.length} buku kas, ${restoreData.wallets.length} rekening, dan ${restoreData.transactions.length} transaksi. Data saat ini akan diganti; salinannya disimpan otomatis.</div><button class="button secondary" type="button" data-action="backup">Unduh cadangan saat ini</button><label class="check-label below"><input name="confirmRestore" type="checkbox" required> Saya setuju mengganti data saat ini.</label>`,'Ganti dengan cadangan');
    }
  }catch(error){notify(error.message||'File tidak dapat diproses.');}
});
$('.skip').addEventListener('click',e=>{e.preventDefault();$('#main').focus();});
window.addEventListener('hashchange',()=>{
  if(settingsDialog.open)settingsDialog.close();
  render();
  window.scrollTo({top:0});
});
mobileLayout.addEventListener('change', () => {
  if(!mobileLayout.matches&&settingsDialog.open){
    settingsDialog.close();
    location.hash='pengaturan';
  }
  render();
});
window.addEventListener('storage',e=>{if(e.key!==KEY)return;try{state=e.newValue?validateState(JSON.parse(e.newValue)):emptyState();render();notify('Data berubah dari tab lain. Periksa formulir sebelum menyimpan.');}catch{locked=true;storageError='Perubahan data dari tab lain tidak dapat dibaca. Unduh pemulihan di Pengaturan.';render();}});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)runSchedules();});
document.querySelectorAll('[data-icon]').forEach(el=>el.innerHTML=icon(el.dataset.icon));
navigator.storage?.persist?.().catch(()=>{});
render();runSchedules();setInterval(runSchedules,60000);
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').then(reg=>reg.update()).catch(()=>{});
