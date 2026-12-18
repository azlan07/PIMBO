export const MAX_MONEY = 1e12;
export const walletTypes = {cash:'Tunai',bank:'Bank',ewallet:'Dompet digital',card:'Kartu',loan:'Pinjaman',other:'Lainnya'};
export const frequencies = {daily:'Harian',weekly:'Mingguan',biweekly:'Dua mingguan',monthly:'Bulanan',yearly:'Tahunan'};
const seeds = [
  ['Makan & minum','expense','🍜','#e99b34'],['Transportasi','expense','🛵','#398e89'],
  ['Belanja','expense','🛍️','#d96a65'],['Tagihan','expense','🧾','#6287b1'],
  ['Hiburan','expense','🎧','#ae8a48'],['Kesehatan','expense','🌱','#6f9662'],
  ['Sedekah','expense','🤲','#b87c69'],['Lainnya','expense','📌','#7f8783'],
  ['Gaji','income','💼','#398e89'],['Usaha','income','🏪','#6287b1'],
  ['Pendapatan lain','income','💵','#6f9662'],['Biaya transfer','expense','↔','#7f8783'],
  ['Bunga utang','expense','🧾','#ad4c3c'],['Bunga piutang','income','💵','#398e89']
];
export const pinnedCategories = ['Biaya transfer','Bunga utang','Bunga piutang'];
export function localDate(d = new Date()) {
  return `${String(d.getFullYear()).padStart(4,'0')}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}
export function validDate(v) {
  if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v)||v<'1900-01-01'||v>'2200-12-31')return false;
  const d=new Date(v+'T12:00:00');return Number.isFinite(d.getTime())&&localDate(d)===v;
}
export function parseMoney(v){const raw=String(v??'').replace(/^\s*(-?)\s*Rp\s*/i,'$1').trim();return /^-?(\d+|\d{1,3}(\.\d{3})+)$/.test(raw)?Number(raw.replaceAll('.','')):NaN;}
export function monthRange(month) {
  if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month))throw Error('Bulan tidak valid.');
  const d=new Date(month+'-01T12:00:00');return {start:month+'-01',end:localDate(new Date(d.getFullYear(),d.getMonth()+1,0,12))};
}
export function shiftMonth(month,delta) {const d=new Date(month+'-01T12:00:00');d.setMonth(d.getMonth()+delta);return localDate(d).slice(0,7);}
export function cycleRange(month,payday=1) {
  const at=m=>m+'-'+String(Math.min(payday,Number(monthRange(m).end.slice(8)))).padStart(2,'0');
  const start=at(month),d=new Date(at(shiftMonth(month,1))+'T12:00:00');d.setDate(d.getDate()-1);return {start,end:localDate(d)};
}
export function currentCycleMonth(payday,today=localDate()){const month=today.slice(0,7);return today<cycleRange(month,payday).start?shiftMonth(month,-1):month;}
export function emptyState() {
  return {version:2,books:[{id:'personal',name:'Pribadi',type:'personal',payday:1}],activeBookId:'personal',
    wallets:[{id:'cash',bookId:'personal',name:'Tunai',initial:0,icon:'👛',type:'cash',limit:0}],
    categories:seeds.map(([id,type,icon,color])=>({id,name:id,type,icon,color,parentId:null})),
    transactions:[],budgets:[],recurring:[],debts:[],theme:'light'};
}
function assert(ok,message){if(!ok)throw Error(message);}
const text=(v,max=160)=>typeof v==='string'&&v.trim().length>0&&v.length<=max;
const optionalText=(v,max=500)=>typeof v==='string'&&v.length<=max;
const money=(v,negative=false)=>Number.isSafeInteger(v)&&Math.abs(v)<=MAX_MONEY&&(negative||v>=0);
const idOK=v=>text(v,100)&&!['__proto__','constructor','prototype'].includes(v);
function collection(rows,label,max){
  assert(Array.isArray(rows)&&rows.length<=max,`Daftar ${label} tidak valid.`);
  const ids=new Set();for(const r of rows){assert(r&&idOK(r.id)&&!ids.has(r.id),`ID ${label} tidak valid atau berulang.`);ids.add(r.id);}return ids;
}
function migrateV1(old) {
  const next=emptyState();collection(old.wallets,'dompet',100);collection(old.transactions,'transaksi',100000);
  assert(old.wallets.length>0&&old.budgets&&typeof old.budgets==='object'&&!Array.isArray(old.budgets),'Cadangan lama tidak valid.');
  next.wallets=old.wallets.map(w=>({...w,bookId:'personal',type:'cash',limit:0}));
  next.transactions=old.transactions.map(t=>{
    assert(['income','expense','transfer'].includes(t.type)&&(t.type==='transfer'||seeds.slice(0,10).some(c=>c[0]===t.category)),'Kategori cadangan lama tidak valid.');
    return {...t,bookId:'personal',category:t.type==='transfer'?null:t.type==='income'&&!['Gaji','Usaha'].includes(t.category)?'Pendapatan lain':t.category,fee:0};
  });
  for(const [month,values]of Object.entries(old.budgets)){
    const {start,end}=monthRange(month);assert(values&&typeof values==='object'&&!Array.isArray(values),'Amplop lama tidak valid.');
    for(const [category,amount]of Object.entries(values))next.budgets.push({id:`legacy-${month}-${category}`,bookId:'personal',category,amount,start,end});
  }
  next.theme=old.theme==='dark'?'dark':'light';return next;
}
export function validateState(input) {
  const s=input?.version===1?migrateV1(input):input;
  assert(s&&s.version===2,'Format cadangan tidak didukung.');
  const books=collection(s.books,'buku kas',200),wallets=collection(s.wallets,'dompet',2000),cats=collection(s.categories,'kategori',2000);
  collection(s.transactions,'transaksi',100000);collection(s.budgets,'anggaran',20000);collection(s.recurring,'jadwal',20000);
  const debts=collection(s.debts,'utang/piutang',20000);
  assert(books.size>0&&books.has(s.activeBookId),'Buku kas aktif tidak ditemukan.');
  const cm=new Map(s.categories.map(c=>[c.id,c])),wm=new Map(s.wallets.map(w=>[w.id,w])),dm=new Map(s.debts.map(d=>[d.id,d]));
  for(const b of s.books)assert(text(b.name,60)&&['personal','business','project','other'].includes(b.type)&&Number.isInteger(b.payday)&&b.payday>=1&&b.payday<=31,'Detail buku kas tidak valid.');
  for(const b of s.books)assert(s.wallets.some(w=>w.bookId===b.id),'Setiap buku kas memerlukan minimal satu dompet.');
  for(const w of s.wallets)assert(books.has(w.bookId)&&text(w.name,60)&&text(w.icon,20)&&Object.hasOwn(walletTypes,w.type)&&money(w.initial,true)&&money(w.limit),'Data dompet tidak valid.');
  for(const c of s.categories){
    assert(text(c.name,60)&&['income','expense'].includes(c.type)&&text(c.icon,20)&&/^#[0-9a-f]{6}$/i.test(c.color),'Data kategori tidak valid.');
    if(c.parentId)assert(cats.has(c.parentId)&&c.parentId!==c.id&&!cm.get(c.parentId).parentId&&cm.get(c.parentId).type===c.type,'Subkategori harus memiliki induk utama dengan jenis yang sama.');
  }
  for(const id of pinnedCategories)assert(cm.get(id)?.type===(id==='Bunga piutang'?'income':'expense'),'Kategori biaya/bunga bawaan harus tetap tersedia.');
  for(const type of ['income','expense'])assert(s.categories.some(c=>c.type===type),'Minimal satu kategori untuk setiap jenis transaksi.');
  for(const d of s.debts)assert(books.has(d.bookId)&&text(d.name,100)&&['payable','receivable'].includes(d.direction)&&money(d.principal)&&d.principal>0&&validDate(d.date)&&(!d.due||(validDate(d.due)&&d.due>=d.date))&&optionalText(d.note)&&typeof d.recordOpening==='boolean','Data utang/piutang tidak valid.');
  const occurrences=new Set(),payments=new Map(),openings=new Set();
  for(const t of s.transactions){
    assert(books.has(t.bookId)&&['income','expense','transfer','debt'].includes(t.type)&&money(t.amount)&&t.amount>0&&validDate(t.date)&&text(t.note)&&wallets.has(t.wallet)&&wm.get(t.wallet).bookId===t.bookId,'Data transaksi tidak valid.');
    if(t.type==='transfer')assert(wallets.has(t.toWallet)&&t.toWallet!==t.wallet&&wm.get(t.toWallet).bookId===t.bookId&&money(t.fee||0),'Transfer harus di antara dompet berbeda pada buku kas yang sama.');
    if(['income','expense'].includes(t.type))assert(cats.has(t.category)&&cm.get(t.category).type===t.type,'Kategori transaksi tidak sesuai jenisnya.');
    if(t.type==='debt'){
      const d=dm.get(t.debtId);assert(debts.has(t.debtId)&&d.bookId===t.bookId&&t.date>=d.date&&['opening','payment'].includes(t.debtEvent)&&money(t.principal)&&money(t.interest)&&t.amount===t.principal+t.interest,'Pencatatan pokok/bunga tidak valid.');
      if(t.debtEvent==='opening'){assert(d.recordOpening&&!openings.has(d.id)&&t.principal===d.principal&&t.interest===0,'Pencairan awal utang/piutang tidak valid.');openings.add(d.id);}
      else payments.set(d.id,(payments.get(d.id)||0)+t.principal);
    }
    if(t.scheduleId){assert(idOK(t.scheduleId)&&validDate(t.occurrence),'Referensi jadwal tidak valid.');const k=t.scheduleId+':'+t.occurrence;assert(!occurrences.has(k),'Transaksi jadwal berulang terduplikasi.');occurrences.add(k);}
  }
  for(const d of s.debts){assert((payments.get(d.id)||0)<=d.principal,'Pembayaran pokok melebihi sisa utang/piutang.');assert(!d.recordOpening||openings.has(d.id),'Transaksi pencairan utang/piutang tidak ditemukan.');}
  for(const b of s.budgets)assert(books.has(b.bookId)&&money(b.amount)&&validDate(b.start)&&validDate(b.end)&&b.start<=b.end&&(!b.category||(cats.has(b.category)&&cm.get(b.category).type==='expense')),'Anggaran atau periode tidak valid.');
  for(const r of s.recurring)assert(books.has(r.bookId)&&['income','expense'].includes(r.type)&&money(r.amount)&&r.amount>0&&text(r.note)&&wallets.has(r.wallet)&&wm.get(r.wallet).bookId===r.bookId&&cats.has(r.category)&&cm.get(r.category).type===r.type&&Object.hasOwn(frequencies,r.frequency)&&validDate(r.startDate)&&(!r.endDate||(validDate(r.endDate)&&r.endDate>=r.startDate))&&['auto','confirm'].includes(r.mode)&&typeof r.active==='boolean'&&Number.isInteger(r.nextIndex)&&r.nextIndex>=0&&r.nextIndex<=200000,'Jadwal berulang tidak valid.');
  const clean={version:2,books:s.books.map(b=>({id:b.id,name:b.name,type:b.type,payday:b.payday})),activeBookId:s.activeBookId,
    wallets:s.wallets.map(w=>({id:w.id,bookId:w.bookId,name:w.name,type:w.type,initial:w.initial,icon:w.icon,limit:w.limit})),
    categories:s.categories.map(c=>({id:c.id,name:c.name,type:c.type,parentId:c.parentId||null,icon:c.icon,color:c.color})),
    transactions:s.transactions.map(t=>({id:t.id,bookId:t.bookId,type:t.type,amount:t.amount,note:t.note,date:t.date,wallet:t.wallet,category:t.category||null,fee:t.type==='transfer'?t.fee||0:0,...(t.type==='transfer'?{toWallet:t.toWallet}:{}),...(t.type==='debt'?{debtId:t.debtId,debtEvent:t.debtEvent,principal:t.principal,interest:t.interest}:{}),...(t.scheduleId?{scheduleId:t.scheduleId,occurrence:t.occurrence}:{})})),
    budgets:s.budgets.map(b=>({id:b.id,bookId:b.bookId,category:b.category||null,amount:b.amount,start:b.start,end:b.end})),
    recurring:s.recurring.map(r=>({id:r.id,bookId:r.bookId,type:r.type,amount:r.amount,note:r.note,wallet:r.wallet,category:r.category,frequency:r.frequency,startDate:r.startDate,endDate:r.endDate||'',mode:r.mode,active:r.active,nextIndex:r.nextIndex})),
    debts:s.debts.map(d=>({id:d.id,bookId:d.bookId,name:d.name,direction:d.direction,principal:d.principal,date:d.date,due:d.due||'',note:d.note,recordOpening:d.recordOpening})),theme:s.theme==='dark'?'dark':'light'};
  balances(clean);return clean;
}
export function transactionFlow(s,t) {
  if(t.type==='income')return {income:t.amount,expense:0,cash:t.amount,category:t.category};
  if(t.type==='expense')return {income:0,expense:t.amount,cash:-t.amount,category:t.category};
  if(t.type==='transfer')return {income:0,expense:t.fee||0,cash:-(t.fee||0),category:'Biaya transfer'};
  const d=s.debts.find(d=>d.id===t.debtId);const payable=d.direction==='payable';
  if(t.debtEvent==='opening')return {income:0,expense:0,cash:(payable?1:-1)*t.amount,category:null};
  return {income:payable?0:t.interest,expense:payable?t.interest:0,cash:(payable?-1:1)*t.amount,category:payable?'Bunga utang':'Bunga piutang'};
}
export function balances(s) {
  const result=Object.fromEntries(s.wallets.map(w=>[w.id,w.initial]));
  for(const t of s.transactions){const f=transactionFlow(s,t);if(t.type==='transfer'){result[t.wallet]-=t.amount+(t.fee||0);result[t.toWallet]+=t.amount;}else result[t.wallet]+=f.cash;}
  for(const v of Object.values(result))assert(Number.isSafeInteger(v),'Saldo melampaui batas angka yang didukung.');return result;
}
export function summary(s,{start='1900-01-01',end='2200-12-31',bookId=s.activeBookId}={}) {
  const transactions=s.transactions.filter(t=>(bookId==='all'||t.bookId===bookId)&&t.date>=start&&t.date<=end);
  let income=0,expense=0,cashIn=0,cashOut=0;const byCategory={},daily={};
  for(const t of transactions){const f=transactionFlow(s,t);income+=f.income;expense+=f.expense;if(f.cash>0)cashIn+=f.cash;else cashOut-=f.cash;
    if(f.expense)byCategory[f.category]=(byCategory[f.category]||0)+f.expense;
    daily[t.date]||={income:0,expense:0,cash:0};daily[t.date].income+=f.income;daily[t.date].expense+=f.expense;daily[t.date].cash+=f.cash;
  }
  assert([income,expense,cashIn,cashOut].every(Number.isSafeInteger),'Total laporan melampaui batas angka.');
  return {income,expense,net:income-expense,cashIn,cashOut,cashNet:cashIn-cashOut,byCategory,daily,transactions};
}
export const monthSummary=(s,month,bookId=s.activeBookId)=>summary(s,{...monthRange(month),bookId});
export function budgetSpent(s,b){const r=summary(s,{start:b.start,end:b.end,bookId:b.bookId});return b.category?Object.entries(r.byCategory).filter(([id])=>id===b.category||s.categories.find(c=>c.id===id)?.parentId===b.category).reduce((n,[,v])=>n+v,0):r.expense;}
export function debtRemaining(s,d){return d.principal-s.transactions.filter(t=>t.debtId===d.id&&t.debtEvent==='payment').reduce((n,t)=>n+t.principal,0);}
export function position(s,bookId=s.activeBookId){const b=balances(s),walletBalance=s.wallets.filter(w=>bookId==='all'||w.bookId===bookId).reduce((n,w)=>n+b[w.id],0);let payable=0,receivable=0;for(const d of s.debts.filter(d=>bookId==='all'||d.bookId===bookId)){if(d.direction==='payable')payable+=debtRemaining(s,d);else receivable+=debtRemaining(s,d);}return {walletBalance,payable,receivable,net:walletBalance+receivable-payable};}
export function occurrenceDate(r,index=r.nextIndex){
  const d=new Date(r.startDate+'T12:00:00');const day=d.getDate();
  if(['daily','weekly','biweekly'].includes(r.frequency))d.setDate(day+index*({daily:1,weekly:7,biweekly:14}[r.frequency]));
  else{d.setDate(1);if(r.frequency==='monthly')d.setMonth(d.getMonth()+index);else d.setFullYear(d.getFullYear()+index);d.setDate(Math.min(day,new Date(d.getFullYear(),d.getMonth()+1,0,12).getDate()));}
  return localDate(d);
}
export function dueOccurrences(s,today=localDate(),mode='confirm',limit=500){const out=[];for(const r of s.recurring.filter(r=>r.active&&r.mode===mode)){let i=r.nextIndex;while(out.length<limit){const date=occurrenceDate(r,i);if(date>today||(r.endDate&&date>r.endDate)||!validDate(date))break;out.push({schedule:r,date,index:i++});}}return out;}
export function processOccurrence(s,r,index,{skip=false}={}){
  assert(index===r.nextIndex,'Jadwal telah berubah. Muat ulang daftar.');const date=occurrenceDate(r,index);
  assert(validDate(date)&&(!r.endDate||date<=r.endDate),'Jadwal sudah berakhir.');
  if(!skip&&!s.transactions.some(t=>t.scheduleId===r.id&&t.occurrence===date))s.transactions.push({id:`recur-${r.id}-${date}`,bookId:r.bookId,type:r.type,amount:r.amount,note:r.note,date,wallet:r.wallet,category:r.category,fee:0,scheduleId:r.id,occurrence:date});
  r.nextIndex++;return s;
}
// Reactivating a paused schedule must not book the paused period.
export function resumeSchedule(r,today=localDate()){for(let d=occurrenceDate(r);validDate(d)&&d<today&&(!r.endDate||d<=r.endDate);d=occurrenceDate(r))r.nextIndex++;}
export function materializeRecurring(s,today=localDate()) {let count=0;for(const item of dueOccurrences(s,today,'auto')){processOccurrence(s,item.schedule,item.index);count++;}return count;}
export function transactionRows(s,options={}){
  return [['Tanggal','Jenis','Catatan','Kategori','Dompet','Dompet tujuan','Nominal IDR','Biaya transfer','Buku kas','Pokok','Bunga'],...summary(s,options).transactions.slice().sort((a,b)=>a.date.localeCompare(b.date)).map(t=>[t.date,{income:'Pemasukan',expense:'Pengeluaran',transfer:'Transfer',debt:t.debtEvent==='opening'?'Pencairan utang/piutang':'Pembayaran utang/piutang'}[t.type],t.note,s.categories.find(c=>c.id===t.category)?.name||'',s.wallets.find(w=>w.id===t.wallet)?.name||'',s.wallets.find(w=>w.id===t.toWallet)?.name||'',t.amount,t.fee||0,s.books.find(b=>b.id===t.bookId)?.name||'',t.principal||0,t.interest||0])];
}
export function csv(s,options={}){const cell=v=>'"'+String(v??'').replace(/^(?:\s*[=+@-]|[\t\r\n])/ ,"'$&").replaceAll('"','""')+'"';return '\uFEFF'+transactionRows(s,options).map(r=>r.map(cell).join(',')).join('\r\n');}
export function parseCSV(text){
  assert(typeof text==='string'&&text.length<15e6,'CSV terlalu besar.');text=text.replace(/^\uFEFF/,'');
  const first=text.split(/\r?\n/,1)[0],delimiter=(first.match(/;/g)||[]).length>(first.match(/,/g)||[]).length?';':',';
  const rows=[];let row=[],value='',quoted=false;
  for(let i=0;i<text.length;i++){const c=text[i];if(c==='"'){if(quoted&&text[i+1]==='"'){value+='"';i++;}else quoted=!quoted;}else if(c===delimiter&&!quoted){row.push(value);value='';}else if((c==='\n'||c==='\r')&&!quoted){if(c==='\r'&&text[i+1]==='\n')i++;row.push(value);if(row.some(x=>x.trim()))rows.push(row);row=[];value='';}else value+=c;}
  assert(!quoted,'Tanda kutip CSV tidak lengkap.');row.push(value);if(row.some(x=>x.trim()))rows.push(row);assert(rows.length<=10001&&rows.every(r=>r.length<=100),'Maksimum 10.000 baris dan 100 kolom.');return rows;
}
const normalize=v=>String(v??'').trim().toLocaleLowerCase('id-ID');
export function importDraft(s,rows,mapping,{bookId=s.activeBookId,defaultWallet,numberFormat='id'}={}){
  const result={valid:[],invalid:[],duplicates:[],skipped:[]},seen=new Map();
  const signature=t=>JSON.stringify([t.bookId,t.date,t.type,t.amount,normalize(t.note),t.wallet,t.toWallet||'',t.category||'',t.fee||0]);
  s.transactions.forEach(t=>{const k=signature(t);seen.set(k,(seen.get(k)||0)+1);});
  function amount(v){if(typeof v==='number')return v;const raw=String(v??'').replace(/Rp\s*/gi,'').trim(),id=numberFormat==='id';if(!(id?/^(\d+|\d{1,3}(\.\d{3})+)(,0+)?$/:/^(\d+|\d{1,3}(,\d{3})+)(\.0+)?$/).test(raw))return NaN;return Number(id?raw.replaceAll('.','').replace(',','.'):raw.replaceAll(',',''));}
  for(let i=1;i<rows.length;i++){const row=rows[i];if(!row.some(v=>String(v??'').trim()))continue;
    try{
      const get=k=>{const v=mapping[k]===undefined||mapping[k]===null||mapping[k]===''?'':row[Number(mapping[k])]??'';return typeof v==='string'?v.replace(/^'(?=\s*[=+@-]|[\t\r\n])/,''):v;};
      if(/^(pencairan|pembayaran) utang\/piutang$/.test(normalize(get('type')))){result.skipped.push({row:i+1});continue;}
      let date=get('date');if(date instanceof Date)date=localDate(date);else date=String(date).trim();if(/^\d{2}[/-]\d{2}[/-]\d{4}$/.test(date)){const[d,m,y]=date.split(/[/-]/);date=`${y}-${m}-${d}`;}
      assert(validDate(date),'Tanggal harus YYYY-MM-DD atau DD/MM/YYYY.');
      const type=({pemasukan:'income',income:'income',masuk:'income',pengeluaran:'expense',expense:'expense',keluar:'expense',transfer:'transfer'})[normalize(get('type'))];
      assert(type,'Jenis harus pemasukan, pengeluaran, atau transfer; transaksi utang tidak diimpor dari tabel.');
      const wallets=s.wallets.filter(w=>w.bookId===bookId),walletName=normalize(get('wallet'));
      const wallet=walletName?wallets.find(w=>normalize(w.name)===walletName)?.id:defaultWallet;
      assert(wallet&&wallets.some(w=>w.id===wallet),'Dompet tidak ditemukan pada buku kas tujuan.');
      const t={id:`import-${i}`,bookId,type,date,amount:amount(get('amount')),note:String(get('note')||'Transaksi impor').trim(),wallet,category:null,fee:0};
      assert(money(t.amount)&&t.amount>0,'Nominal harus Rupiah bulat positif.');assert(text(t.note),'Catatan maksimal 160 karakter.');
      if(type==='transfer'){t.toWallet=wallets.find(w=>normalize(w.name)===normalize(get('toWallet')))?.id;t.fee=get('fee')===''?0:amount(get('fee'));assert(t.toWallet&&t.toWallet!==wallet&&money(t.fee),'Dompet tujuan atau biaya transfer tidak valid.');}
      else{const candidates=s.categories.filter(c=>c.type===type&&normalize(c.name)===normalize(get('category')));assert(candidates.length===1,'Kategori tidak ditemukan atau ambigu; buat kategori lebih dahulu.');t.category=candidates[0].id;}
      const key=signature(t);if(seen.get(key)){seen.set(key,seen.get(key)-1);result.duplicates.push({row:i+1,note:t.note});}else result.valid.push(t);
    }catch(e){result.invalid.push({row:i+1,error:e.message});}
  }
  return result;
}
