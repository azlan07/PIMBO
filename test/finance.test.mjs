import {test} from 'node:test';
import assert from 'node:assert/strict';
import {emptyState,validateState,balances,summary,monthSummary,csv,validDate,budgetSpent,position,debtRemaining,occurrenceDate,materializeRecurring,dueOccurrences,processOccurrence,parseCSV,importDraft,cycleRange,parseMoney,currentCycleMonth,resumeSchedule} from '../dist/finance.mjs';
import * as XLSX from '../dist/vendor/xlsx.mjs';
const tx=(id,type,amount,extra={})=>({id,bookId:'personal',type,amount,note:'Catatan',date:'2026-11-24',wallet:'cash',category:type==='income'?'Gaji':'Lainnya',fee:0,...extra});
const old={version:1,wallets:[{id:'cash',name:'Tunai',initial:100000,icon:'👛'}],transactions:[{id:'a',type:'income',amount:500000,note:'Gaji',date:'2026-11-24',wallet:'cash',category:'Gaji'}],budgets:{'2026-11':{Lainnya:200000}},theme:'light'};
test('legacy migration preserves balances, transactions and monthly budgets',()=>{
  const s=validateState(old);assert.equal(s.version,2);assert.equal(balances(s).cash,600000);assert.equal(monthSummary(s,'2026-11').income,500000);assert.equal(s.budgets[0].amount,200000);assert.equal(s.budgets[0].end,'2026-11-30');assert.deepEqual(validateState(JSON.parse(JSON.stringify(s))),s);
});
test('transfer preserves principal, recognizes fee, and filters other months/books',()=>{
  const s=emptyState();s.wallets.push({id:'bank',bookId:'personal',name:'Bank',initial:100000,icon:'🏦',type:'bank',limit:0});
  s.transactions=[tx('a','income',500000),tx('b','expense',25000),tx('c','transfer',100000,{category:null,toWallet:'bank',fee:2500}),tx('d','expense',10000,{date:'2026-10-01'})];
  s.books.push({id:'work',name:'Usaha',type:'business',payday:25});s.wallets.push({id:'work-cash',bookId:'work',name:'Kas',initial:0,icon:'👛',type:'cash',limit:0});s.transactions.push(tx('work-t','income',200000,{wallet:'work-cash',bookId:'work'}));
  validateState(s);assert.equal(balances(s).cash,362500);assert.equal(balances(s).bank,200000);
  const r=monthSummary(s,'2026-11');assert.equal(r.income,500000);assert.equal(r.expense,27500);assert.equal(r.byCategory['Biaya transfer'],2500);assert.equal(monthSummary(s,'2026-11','all').income,700000);
});
test('validation rejects bad money, duplicate ids, invalid dates and cross-book transfers',()=>{
  for(const bad of [tx('a','expense',-1),tx('a','expense',1.25),tx('a','expense',Infinity),tx('a','expense',2e12),tx('a','transfer',1,{toWallet:'missing'}),tx('a','transfer',1,{toWallet:'cash'}),tx('a','expense',1,{date:'2026-02-30'}),tx('a','expense',1,{category:'__proto__'}),tx('a','income',1,{category:'Lainnya'})]){const s=emptyState();s.transactions=[bad];assert.throws(()=>validateState(s));}
  const s=emptyState();s.transactions=[tx('same','expense',1),tx('same','income',1)];assert.throws(()=>validateState(s));assert.equal(validDate('2024-02-29'),true);assert.equal(validDate('2025-02-29'),false);
  s.transactions=[];s.categories.push({id:'child',name:'Anak',type:'expense',parentId:'Lainnya',icon:'📌',color:'#123456'});s.categories.find(c=>c.id==='Lainnya').parentId='child';assert.throws(()=>validateState(s));
});
test('budget includes subcategories and honors custom dates; report retains every category',()=>{
  const s=emptyState();s.categories.push({id:'coffee',name:'Kopi',type:'expense',parentId:'Makan & minum',icon:'☕',color:'#123456'});
  s.transactions=[tx('a','expense',25000,{category:'coffee'}),tx('b','expense',20000,{category:'Makan & minum',date:'2026-12-02'}),tx('c','expense',1000,{date:'2026-11-01'})];
  assert.equal(budgetSpent(s,{bookId:'personal',category:'Makan & minum',start:'2026-11-25',end:'2026-12-24'}),20000);
  assert.equal(budgetSpent(s,{bookId:'personal',category:'Makan & minum',start:'2026-11-01',end:'2026-12-24'}),45000);
  assert.equal(Object.values(summary(s).byCategory).reduce((a,v)=>a+v,0),summary(s).expense);
  assert.deepEqual(cycleRange('2026-01',31),{start:'2026-01-31',end:'2026-02-27'});assert.deepEqual(cycleRange('2026-02',31),{start:'2026-02-28',end:'2026-03-30'});
});
function debtFixture(direction){const s=emptyState();s.wallets[0].initial=1000000;s.debts.push({id:'debt',bookId:'personal',name:'Pihak A',direction,principal:300000,date:'2026-11-01',due:'2026-12-01',note:'',recordOpening:true});s.transactions=[tx('open','debt',300000,{date:'2026-11-01',category:null,debtId:'debt',debtEvent:'opening',principal:300000,interest:0}),tx('pay','debt',105000,{category:null,debtId:'debt',debtEvent:'payment',principal:100000,interest:5000})];return s;}
test('debt principal changes cash and outstanding balance; only interest reaches income/expense',()=>{
  const s=validateState(debtFixture('receivable'));assert.equal(balances(s).cash,805000);assert.equal(debtRemaining(s,s.debts[0]),200000);assert.equal(position(s).net,1005000);assert.equal(summary(s).income,5000);assert.equal(summary(s).expense,0);
  const p=validateState(debtFixture('payable'));assert.equal(balances(p).cash,1195000);assert.equal(position(p).net,995000);assert.equal(summary(p).expense,5000);assert.equal(summary(p).income,0);
  const interestOnly=debtFixture('payable');interestOnly.transactions.push(tx('interest-only','debt',7000,{category:null,debtId:'debt',debtEvent:'payment',principal:0,interest:7000}));validateState(interestOnly);assert.equal(debtRemaining(interestOnly,interestOnly.debts[0]),200000);assert.equal(summary(interestOnly).expense,12000);
  p.transactions.push(tx('too-much','debt',250000,{category:null,debtId:'debt',debtEvent:'payment',principal:250000,interest:0}));assert.throws(()=>validateState(p));
});
const schedule={id:'routine',bookId:'personal',type:'expense',amount:10000,note:'Tagihan',wallet:'cash',category:'Tagihan',frequency:'daily',startDate:'2026-11-22',endDate:'',mode:'auto',active:true,nextIndex:0};
test('recurring schedules catch up once, preserve month-end anchors and skip confirmations',()=>{
  const s=emptyState();s.recurring=[{...schedule}];assert.equal(materializeRecurring(s,'2026-11-24'),3);assert.equal(materializeRecurring(s,'2026-11-24'),0);assert.equal(s.transactions.length,3);validateState(s);
  s.transactions.pop();assert.equal(materializeRecurring(s,'2026-11-24'),0);
  const monthly={...schedule,frequency:'monthly',startDate:'2026-01-31'};assert.equal(occurrenceDate(monthly,1),'2026-02-28');assert.equal(occurrenceDate(monthly,2),'2026-03-31');
  const yearly={...schedule,frequency:'yearly',startDate:'2024-02-29'};assert.equal(occurrenceDate(yearly,1),'2025-02-28');assert.equal(occurrenceDate(yearly,4),'2028-02-29');
  const c=emptyState();c.recurring=[{...schedule,mode:'confirm'}];assert.equal(materializeRecurring(c,'2026-11-24'),0);assert.equal(dueOccurrences(c,'2026-11-24').length,3);processOccurrence(c,c.recurring[0],0,{skip:true});processOccurrence(c,c.recurring[0],1);assert.equal(c.transactions.length,1);assert.throws(()=>processOccurrence(c,c.recurring[0],1));
});
test('CSV preserves quoted newlines; export neutralizes formulas; import detects duplicates and errors',()=>{
  const s=emptyState();s.transactions=[tx('a','expense',35000,{note:'=HYPERLINK("bad")',category:'Makan & minum'})];const exported=csv(s);assert.match(exported,/"'=HYPERLINK\(""bad""\)"/);
  const rows=parseCSV('Tanggal,Jenis,Catatan,Kategori,Dompet,Nominal\n2026-11-24,Pengeluaran,"Makan,\nsiang",Makan & minum,Tunai,35000\n2026-11-24,Pengeluaran,"Makan,\nsiang",Makan & minum,Tunai,35000\n2026-02-30,Pengeluaran,Salah,Makan & minum,Tunai,35000');
  const draft=importDraft(s,rows,{date:'0',type:'1',note:'2',category:'3',wallet:'4',amount:'5'},{defaultWallet:'cash'});assert.equal(draft.valid.length,2);assert.equal(draft.duplicates.length,0);assert.equal(draft.invalid.length,1);assert.equal(draft.valid[0].note,'Makan,\nsiang');assert.throws(()=>parseCSV('a,b\n"unterminated'));
});
test('Excel round trip preserves dates, numbers and literal text without evaluating formulas',()=>{
  const rows=[['Tanggal','Jenis','Catatan','Kategori','Nominal'],['2026-11-24','Pengeluaran','=2+2','Makan & minum',35000]],wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(rows),'Transaksi');
  const read=XLSX.read(XLSX.write(wb,{type:'array',bookType:'xlsx'}),{type:'array'});assert.equal(read.Sheets.Transaksi.C2.t,'s');assert.equal(read.Sheets.Transaksi.C2.f,undefined);assert.deepEqual(XLSX.utils.sheet_to_json(read.Sheets.Transaksi,{header:1}),rows);
});
test('money input accepts Indonesian grouping and rejects decimals',()=>{
  assert.equal(parseMoney('50.000'),50000);assert.equal(parseMoney('Rp 1.500.000'),1500000);assert.equal(parseMoney('-25.000'),-25000);
  for(const bad of ['','50,5','35000.00','1.50','abc','1e3'])assert.ok(Number.isNaN(parseMoney(bad)),bad);
});
test('current pay cycle starts in the previous month before payday',()=>{
  assert.equal(currentCycleMonth(25,'2026-12-19'),'2026-11');assert.equal(currentCycleMonth(25,'2026-12-25'),'2026-12');assert.equal(currentCycleMonth(1,'2026-01-01'),'2026-01');
});
test('resuming a paused schedule does not book the paused period',()=>{
  const s=emptyState();s.recurring=[{...schedule,frequency:'monthly',startDate:'2027-01-01'}];resumeSchedule(s.recurring[0],'2027-06-15');assert.equal(materializeRecurring(s,'2027-06-15'),0);assert.equal(occurrenceDate(s.recurring[0]),'2027-07-01');
});
test('import keeps identical rows, rejects ambiguous decimals, skips debt rows and restores guarded notes',()=>{
  const map={date:'0',type:'1',note:'2',category:'3',amount:'4'},opts={defaultWallet:'cash'},head='Tanggal,Jenis,Catatan,Kategori,Nominal\n';
  const rows=parseCSV(head+"2026-12-01,Pengeluaran,'-diskon,Lainnya,5.000\n2026-12-01,Pengeluaran,'-diskon,Lainnya,5.000\n2026-12-01,Pengeluaran,Desimal,Lainnya,35000.00\n2026-12-01,Pembayaran utang/piutang,Cicil,,1000");
  const s=emptyState(),draft=importDraft(s,rows,map,opts);assert.equal(draft.valid.length,2);assert.equal(draft.valid[0].note,'-diskon');assert.equal(draft.invalid.length,1);assert.equal(draft.skipped.length,1);
  s.transactions=[draft.valid[0]];const again=importDraft(s,rows,map,opts);assert.equal(again.valid.length,1);assert.equal(again.duplicates.length,1);
});
