const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");
const root=path.resolve(__dirname,"..");

test("active HTML loads scripts in dependency order",()=>{
  const html=fs.readFileSync(path.join(root,"index.html"),"utf8");
  const order=["js/api.js","js/smartPaste.js","js/csvImport.js","js/bookingListFilters.js","js/app.js","js/financial.js","js/travelStops.js"].map(file=>html.indexOf(file));
  assert.ok(order.every(index=>index>=0));assert.deepEqual(order,[...order].sort((a,b)=>a-b));
});
test("Booking List, Print Center and Financial markup is connected",()=>{
  const html=fs.readFileSync(path.join(root,"index.html"),"utf8");
  for(const id of ["bookingListPage","bookingList","bookingDetail","timelineRoot","blDate","blStatus","blSearch","printCenterPage","pcDate","pcType","pcPrintReports","pcExcelReports","printCenterOutput","financialPage","financialWorkspace"])assert.match(html,new RegExp(`id=["']${id}["']`));
});
test("booking captures credit payment, passenger logistics and ranged management reports",()=>{
  const html=fs.readFileSync(path.join(root,"index.html"),"utf8"),app=fs.readFileSync(path.join(root,"js","app.js"),"utf8");
  for(const id of ["depositPaymentMethod","creditAmount","creditPaymentMethod","pcPeriod","pcToDate"])assert.match(html,new RegExp(`id=["']${id}["']`));
  for(const field of ["nationalityType","pickupLocation","transportationMethod","transportationAmount"])assert.match(app,new RegExp(field));
  assert.match(app,/function managementIncomeMatrix/);
  assert.match(app,/ค่าอุปกรณ์- /);
  assert.doesNotMatch(app,/name:`\$\{idx\+1\}/);
});
test("large groups support apply-all and CSV preview import",()=>{
  const html=fs.readFileSync(path.join(root,"index.html"),"utf8"),app=fs.readFileSync(path.join(root,"js","app.js"),"utf8");
  for(const id of ["csvImportModal","csvPassengerFile","csvImportSummary","csvImportPreview","csvImportMode","confirmCsvImportBtn"])assert.match(html,new RegExp(`id=["']${id}["']`));
  for(const name of ["copyLeaderPackageToAll","previewPassengerCsv","confirmPassengerCsvImport","downloadPassengerCsvTemplate"])assert.match(app,new RegExp(`function ${name}`));
  assert.match(app,/function applyLeaderPackageToPassenger/);assert.match(app,/person\.program\.price=Number\(leader\.program\?\.price/);assert.doesNotMatch(app,/person\.preAddOns=structuredClone\(leader\.preAddOns/);assert.match(app,/Apply Program\/ราคา\/การเดินทางให้ผู้โดยสารทุกคน/);assert.match(app,/แทนที่รายชื่อเดิม|csvImportMode/);
});
test("Program copy and Apply all also copy leader travel prices as entered",()=>{
  const app=fs.readFileSync(path.join(root,"js","app.js"),"utf8"),travel=fs.readFileSync(path.join(root,"js","travelStops.js"),"utf8");
  const programCode=app.slice(app.indexOf("function applyLeaderPackageToPassenger"),app.indexOf("function addLeaderApplyAllButton"));
  const travelCode=travel.slice(travel.indexOf("function copyLeaderTravelValues"),travel.indexOf("if(typeof window"));
  const leader={firstName:"หัวหน้า",program:{programId:"tour",price:1500,qty:1},transportationMethod:"รถตู้",transportationAmount:800,transportationQuantity:2,_vanOutboundDriverId:"driver-a",_vanReturnDriverId:"driver-b",passengerTravelDate:"2026-11-03",outboundDestination:"สนามบิน",outboundTo:"ซาบีน่า",returnTransportationMethod:"รถตู้",returnTransportationAmount:900,returnTransportationQuantity:2,passengerReturnDate:"2026-11-05",returnDestination:"ซาบีน่า",returnTo:"สนามบิน",extraTransportStops:[{date:"2026-11-04",from:"ซาบีน่า",to:"ท่าเรือ",method:"รถตู้",amount:300,quantity:1}]};
  const guests=[{firstName:"แขกหนึ่ง",program:{programId:"old",price:1700,qty:1},preAddOns:[{id:"fin"}]},{firstName:"แขกสอง",program:{programId:"old",price:1700,qty:1},preAddOns:[]}];
  const context={passengers:[leader,...guests],travelDetailFields:["transportationMethod","transportationAmount","transportationQuantity","passengerTravelDate","outboundDestination","returnTransportationMethod","returnTransportationAmount","returnTransportationQuantity","passengerReturnDate","returnDestination"],bookingIsVanMethod:value=>value==="รถตู้",travelLegQuantity:value=>Number(value||1),val:()=>"",structuredClone,renderPassengers:()=>{},refreshSummary:()=>{},confirm:()=>true,alert:()=>{}};
  vm.runInNewContext(`${travelCode}\n${programCode}\ncopyLeaderPackageToAll()`,context);
  for(const guest of guests){assert.equal(guest.program.price,1500);assert.equal(guest.passengerReturnDate,"2026-11-05");assert.equal(guest.outboundDestination,"สนามบิน");assert.equal(guest.returnTo,"สนามบิน");assert.equal(guest.transportationAmount,800);assert.equal(guest.transportationQuantity,2);assert.equal(guest.returnTransportationAmount,900);assert.equal(guest.returnTransportationQuantity,2);assert.equal(guest.extraTransportStops[0].amount,300);assert.equal(guest.firstName.startsWith("แขก"),true)}
  for(const guest of guests){assert.equal(guest._vanOutboundDriverId,'driver-a');assert.equal(guest._vanReturnDriverId,'driver-b')}
  assert.deepEqual(guests[0].preAddOns,[{id:"fin"}]);
  guests[0].passengerReturnDate="2026-12-01";vm.runInNewContext("copyLeaderPackage(1)",context);assert.equal(guests[0].passengerReturnDate,"2026-11-05");
});
test("Excel export uses immutable creator User and a separate Agent column",()=>{
  const app=fs.readFileSync(path.join(root,"js","app.js"),"utf8");
  assert.match(app,/row\[0\]=booking\.createdBy/);assert.match(app,/row\.splice\(1,0,booking\.agentName/);assert.match(app,/headers=\["User","Agent"/);
});
test("boat ticket book and serial remain separate from receipt references",()=>{
  const html=fs.readFileSync(path.join(root,"index.html"),"utf8"),api=fs.readFileSync(path.join(root,"js","api.js"),"utf8"),app=fs.readFileSync(path.join(root,"js","app.js"),"utf8");
  for(const id of ["receiptBookNo","manualReceiptNo","boatTicketBookNo","boatTicketNo"])assert.match(html,new RegExp(`id=["']${id}["']`));
  assert.match(api,/boatTicketBookNo/);assert.match(api,/boatTicketNo/);assert.match(app,/เล่มที่ \(ตั๋วเรือ\)/);assert.match(app,/bookingSearchTextBase/);
});
test("print center exports the requested Excel-compatible booking columns",()=>{
  const html=fs.readFileSync(path.join(root,"index.html"),"utf8"),app=fs.readFileSync(path.join(root,"js","app.js"),"utf8");
  assert.match(html,/onclick="exportBookingExcel\(\)"/);
  for(const heading of ["ต้นฉบับ","จองในงาน","วันที่จอง","เลขตั๋วเรือ","ชื่อลูกค้า","เดินทางกลับ","ช่องทางติดต่อ"])assert.match(app,new RegExp(heading));
  assert.match(app,/text\/csv;charset=utf-8/);assert.match(app,/หัวหน้าทริป:/);assert.match(app,/booking\.createdAt/);
});
test("frontend assets are cache-busted and expose a visible deployment version",()=>{
  const html=fs.readFileSync(path.join(root,"index.html"),"utf8");
  assert.match(html,/id="appVersion"/);
  assert.match(html,/Version 2026\.12\.07-01/);
  for(const asset of ["css/style.css","js/api.js","js/smartPaste.js","js/csvImport.js","js/bookingListFilters.js","js/app.js","js/bookingOriginal.js","js/islandAddonMaster.js","js/financial.js","js/travelStops.js","js/creditSettlements.js","js/otherServices.js","js/deploymentGuard.js","js/vanDriverBooking.js","js/bookingDrafts.js"]){const version=["js/app.js","css/style.css","js/bookingDrafts.js"].includes(asset)?"20261207-01":asset==="js/travelStops.js"?"20261201-01":asset==="js/vanDriverBooking.js"?"20261129-03":asset==="js/deploymentGuard.js"?"20261129-02":asset==="js/otherServices.js"?"20261112-01":asset==="js/financial.js"?"20261108-01":asset==="js/api.js"?"20261107-05":asset==="js/creditSettlements.js"?"20261107-03":asset==="js/islandAddonMaster.js"?"20261030-03":asset==="js/bookingOriginal.js"?"20261021-03":"20261019-01";assert.match(html,new RegExp(`${asset.replace(/[/.]/g,"\\$&")}\\?v=${version}`))}
});
test("booking CSV protects text cells from spreadsheet formulas while preserving numeric values",()=>{
  const app=fs.readFileSync(path.join(root,"js","app.js"),"utf8"),source=app.slice(app.indexOf("function excelCell"),app.indexOf("function bookingExcelRow")),context={};
  vm.runInNewContext(`${source}\nresult=[excelCell('=1+1'),excelCell(' @line'),excelCell(-50),excelCell('ปกติ')]`,context);
  assert.deepEqual([...context.result],['"\'=1+1"','"\' @line"','"-50"','"ปกติ"']);
});
test("receipt summary displays unspecified payment separately from cash and transfer",()=>{
  const app=fs.readFileSync(path.join(root,"js","app.js"),"utf8"),source=app.slice(app.indexOf("function dailySummaryReportHtml"),app.indexOf("function frontChargeReportHtml"));
  const context={escapeHtml:value=>String(value??""),getCompanySettings:()=>({company_name:"Sabina"}),money:value=>String(Number(value||0))};
  vm.runInNewContext(`${source}\nresult=dailySummaryReportHtml({type:'receipt_summary',title:'รายงาน',date:'2026-10-30',rows:[{no:1,agent:'',leader:'A',program:'',totalUnknown:1000,grandTotal:1000}],receiptTotals:{totalUnknown:1000,grandTotal:1000}})`,context);
  assert.match(context.result,/ยังไม่ระบุช่องทาง/);assert.match(context.result,/<td class="num">1000<\/td>/);
});
test("booking form uses the available desktop width without stretching other pages",()=>{
  const css=fs.readFileSync(path.join(root,"css","style.css"),"utf8");
  assert.match(css,/\.content\{padding:24px;max-width:1400px\}/);
  assert.match(css,/\.content:has\(#bookingPage\.active\)\{max-width:none\}/);
  assert.match(css,/\.booking-grid\{display:grid;grid-template-columns:minmax\(390px,1\.15fr\) minmax\(550px,1\.3fr\)/);
  assert.match(css,/@media\(max-width:1280px\)\{\.booking-grid\{grid-template-columns:minmax\(0,1\.1fr\) minmax\(0,\.9fr\)\}/);
});
test("booking summary and print actions stay visible while the long form scrolls",()=>{
  const css=fs.readFileSync(path.join(root,"css","style.css"),"utf8");
  assert.match(css,/\.booking-side-panels\{position:sticky;top:16px;align-self:start;max-height:calc\(100vh - 32px\)\}/);
  assert.match(css,/\.booking-side-panels \.sticky\{position:static\}/);
  assert.match(css,/\.booking-side-panels>\.card\{max-height:calc\(100vh - 48px\);overflow-y:auto\}/);
  assert.match(css,/@media\(max-width:850px\)\{\.booking-side-panels\{position:static;max-height:none;overflow:visible\}/);
});
test("package PDF keeps mixed adult and child prices in one row and warns on unassigned tent stays",()=>{
  const app=fs.readFileSync(path.join(root,"js","app.js"),"utf8");
  const source=app.slice(app.indexOf("function packageCostReferenceHtml"),app.indexOf("function boatTentReferenceHtml"));
  const context={money:value=>Number(value||0).toLocaleString("en-US"),escapeHtml:value=>String(value??""),referenceReportDate:value=>value,referenceReportHeader:()=>"",referenceReportNotes:()=>""};
  vm.runInNewContext(`${source}\nrender=packageCostReferenceHtml`,context);
  const html=context.render({date:"2026-10-23",rows:[{no:1,leader:"เทียนทิพย์ บุญศรีวงษ์",program:"One Day Trip",qty:3,price:null,priceBreakdown:[{price:2500,qty:2},{price:1500,qty:1}],amount:6500,parkFee:300,parkTent:0}],tentAllocationWarnings:["คณะผสม (BK1)"],totals:{qty:3,amount:6500,parkFee:300,parkTent:0}});
  assert.match(html,/2,500×2<br>1,500×1/);
  assert.equal((html.match(/เทียนทิพย์ บุญศรีวงษ์/g)||[]).length,1);
  assert.match(html,/คณะผสม \(BK1\)/);
});
test("dashboard charts monthly bookings and revenue with daily detail",()=>{
  const html=fs.readFileSync(path.join(root,"index.html"),"utf8"),app=fs.readFileSync(path.join(root,"js","app.js"),"utf8"),css=fs.readFileSync(path.join(root,"css","style.css"),"utf8");
  for(const id of ["dashboardMonth","dashboardMonthSummary","dashboardChart"])assert.match(html,new RegExp(`id=["']${id}["']`));
  for(const name of ["renderMonthlyDashboardChart","dashboardChartTooltip","hideDashboardChartTooltip"])assert.match(app,new RegExp(`function ${name}`));
  assert.match(app,/booking\.status!=="cancelled"&&booking\.travelDate===date/);assert.match(app,/barHeight=\(day\.pax\/maxPax\)/);assert.match(app,/ผู้ใหญ่ \$\{day\.adult\}/);assert.match(app,/ค่าใช้จ่ายรวม \$\{money\(day\.expenses\)\}/);assert.match(app,/รายได้สุทธิ \$\{money\(day\.netRevenue\)\}/);assert.match(app,/dashboard-today/);assert.match(css,/dashboard-revenue-line/);
});
test("CEO report is paginated into structured A4 portrait sections",()=>{
  const app=fs.readFileSync(path.join(root,"js","app.js"),"utf8"),css=fs.readFileSync(path.join(root,"css","style.css"),"utf8");
  for(const name of ["managementReportHtml","managementPageHeader","managementForecastTable"])assert.match(app,new RegExp(`function ${name}`));
  for(const section of ["ภาพรวมสำหรับผู้บริหาร","แนวโน้มการเดินทางและรายได้","รายได้และภาพรวมการดำเนินงาน","รายได้แยกตามหมวดและรายวัน"])assert.match(app,new RegExp(section));
  assert.match(app,/managementCombinedMatrix/);assert.match(app,/managementOperationsHtml/);assert.match(app,/ceo-first-page-operations/);assert.match(app,/firstPage\}\$\{secondPage/);assert.match(app,/if\(type==="management"\)/);assert.match(css,/\.ceo-report-page/);assert.match(css,/page:report-portrait/);assert.match(css,/break-after:page/);
  assert.match(app,/function ceoShortDate/);assert.match(app,/weekdays=\["อา","จ","อ","พ","พฤ","ศ","ส"\]/);assert.match(app,/ceoShortDate\(date(?:,matrixDates\.length<=7)?\)/);
  for(const field of ["row.adult","row.child","row.infant","row.foreign","row.foc"])assert.match(app,new RegExp(field.replace(".","\\.")));
  assert.match(app,/category:row\.category/);assert.doesNotMatch(app,/category:`รายจ่าย:/);assert.match(app,/\.\.\.expenses,expenseTotal,net/);assert.match(app,/matrixDates\.length<=7/);
});
test("CEO expenses are revisioned and Island purchase order is permission controlled",()=>{
  const html=fs.readFileSync(path.join(root,"index.html"),"utf8"),app=fs.readFileSync(path.join(root,"js","app.js"),"utf8"),api=fs.readFileSync(path.join(root,"js","api.js"),"utf8"),route=fs.readFileSync(path.resolve(root,"../backend/src/routes/operatingExpenses.js"),"utf8"),sql=fs.readFileSync(path.resolve(root,"../database/migrations/20260904_030_ceo_expenses_and_island_purchase_order.sql"),"utf8");
  for(const id of ["expensePage","expenseDate","ceoExpenseRows","ceoExpenseNote","mdpShowIslandPurchaseOrder"])assert.match(html,new RegExp(`id=["']${id}["']`));
  for(const fn of ["defaultDailyExpenses","loadDailyExpenses","saveDailyExpenses","managementCombinedMatrix","renderIslandPurchaseOrder"])assert.match(app,new RegExp(`function ${fn}`));
  assert.match(html,/onchange="handleReportDateChange\(\)"/);assert.doesNotMatch(html,/>โหลดค่าเดิม</);
  for(const field of ["show_island_purchase_order","save_daily_operating_expenses","daily_expense_batches","daily_expense_items","upsert_booking_v15","list_bookings_json_v15","manageOperatingExpenses","printIslandPurchaseOrder"])assert.match(sql,new RegExp(field));
  assert.match(api,/saveOperatingExpenses/);assert.match(route,/router\.get\("\/",requirePermission\("viewOperatingExpenses"\)/);assert.match(route,/router\.post\("\/:date",requirePermission\("editOperatingExpenses"\)/);assert.match(sql,/on delete restrict/);assert.doesNotMatch(sql,/delete from|truncate/i);
  for(const label of ["ค่าธรรมเนียมอุทยาน","แทรก</button>","ค่าใช้จ่ายเพิ่มเติม","เลือกประเภท","เลือกรายการย่อย","รายละเอียดค่าใช้จ่าย","จำนวนเงิน"])assert.match(app,new RegExp(label));
  assert.match(api,/expenseCategories/);
  assert.match(app,/expenseTaxonomy\.find/);assert.match(app,/itemCode==="other"/);
});
test("booking draft fields allow minimum leader contact without travel dates",()=>{
  const html=fs.readFileSync(path.join(root,"index.html"),"utf8");
  const app=fs.readFileSync(path.join(root,"js","app.js"),"utf8");
  for(const id of ["contactEmail","depositAmount","receiptBookNo","manualReceiptNo"])assert.match(html,new RegExp(`id=["']${id}["']`));
  assert.match(html,/<label>ติดต่อได้จาก<\/label><input id="contactEmail"/);
  assert.match(html,/id="contactEmail" type="text"/);
  assert.match(html,/LINE ID, Facebook, อีเมล/);
  assert.doesNotMatch(app,/รูปแบบ Email ไม่ถูกต้อง/);
  assert.equal(html.includes("(ประมาณการและแก้ภายหลังได้)"),false);
  assert.doesNotMatch(app,/if\s*\(\s*!b\.travelDate\s*\)\s*return/);
  assert.match(app,/if\(b\.travelDate&&b\.returnDate/);
  assert.match(app,/กรุณาระบุชื่อหัวหน้าทริป/);
  assert.match(app,/กรุณาระบุเบอร์โทรหัวหน้าทริป/);
});
test("booking dropdowns are master-driven and new booking fully resets edit state",()=>{
  const html=fs.readFileSync(path.join(root,"index.html"),"utf8");
  const app=fs.readFileSync(path.join(root,"js","app.js"),"utf8");
  const css=fs.readFileSync(path.join(root,"css","style.css"),"utf8");
  const masterRoute=fs.readFileSync(path.join(root,"..","backend","src","routes","masterData.js"),"utf8");
  for(const id of ["source","paymentMethod"])assert.match(html,new RegExp(`id=["']${id}["']`));
  assert.doesNotMatch(html,/id=["']transportationMethod["']/);
  for(const heading of ["กำหนดการและสถานะ","ข้อมูลผู้จอง","จำนวนผู้เดินทาง","ที่มาของ Booking","การชำระเงิน","เลขอ้างอิงเอกสาร"])assert.match(html,new RegExp(heading));
  assert.match(css,/\.booking-form-section\{[^}]*border-top:2px solid/);
  assert.match(html,/loadMasterDataPro\('customer_sources'\)/);
  assert.match(html,/loadMasterDataPro\('transportation_methods'\)/);
  assert.match(html,/onclick=["']openNewBooking\(\)/);
  assert.match(html,/onclick=["']backToBookingEditor\(\)/);
  assert.match(app,/function populateBookingMasterSelects/);
  assert.match(app,/master\.customerSources/);
  assert.match(app,/master\.transportationMethods/);
  assert.match(app,/master\.paymentMethods/);
  assert.match(app,/async function openNewBooking\(\)\{try\{await loadMaster\(\)/);
  assert.match(app,/function startNewBooking\(\)\{editingCode=null;pendingNewBookingCode=null;selectedBooking=null/);
  for(const field of ["travelDate","returnDate","leaderFirstName","phone","contactEmail","receiptBookNo","manualReceiptNo","bookingNote","passengerText"])assert.match(app,new RegExp(field));
  for(const table of ["master_customer_sources","master_transportation_methods","master_payment_methods"])assert.match(masterRoute,new RegExp(table));
});
test("booking edit gives reliable feedback and respects edit permission",()=>{
  const html=fs.readFileSync(path.join(root,"index.html"),"utf8"),app=fs.readFileSync(path.join(root,"js","app.js"),"utf8");
  assert.match(html,/id="saveEditBtn"[^>]*data-permission="editBooking"/);
  assert.match(html,/data-permission="editBooking" onclick="editSelectedBooking\(\)"/);
  assert.match(app,/async function updateBooking\(\).*hasPermission\("editBooking"\).*button\.disabled=true.*try\{.*API\.updateBooking.*bookings=await API\.bookings\(\).*catch\(error\).*บันทึกการแก้ไขไม่สำเร็จ.*finally/s);
});
test("passenger composition auto-builds adult child infant and FOC placeholders",()=>{
  const html=fs.readFileSync(path.join(root,"index.html"),"utf8");
  const app=fs.readFileSync(path.join(root,"js","app.js"),"utf8");
  for(const id of ["adultCount","childCount","infantCount","focCount","paxCount"])assert.match(html,new RegExp(`id=["']${id}["']`));
  assert.match(html,/id="paxCount"[^>]*readonly/);
  assert.doesNotMatch(html,/onclick=["']syncPassengerCount\(/);
  assert.match(app,/function syncPassengerComposition/);
  assert.match(app,/function changePassengerType\(index,type\)/);
  assert.match(app,/onchange="changePassengerType\(\$\{passengerIndex\},this\.value\)"/);
  assert.match(html,/id="adultCount"[^>]*min="0"/);
  assert.match(app,/passengers\.filter\(\(_,index\)=>!removedIndexes\.has\(index\)\)/);
  assert.match(app,/passengerTypeLabels=\{adult:"ผู้ใหญ่",child:"เด็ก",infant:"ทารก",foc:"FOC"\}/);
  assert.match(app,/ผู้โดยสารคนที่/);
  assert.match(app,/if\(passengerType==="foc"\)return 0/);
  assert.match(app,/passengers=b\.passengers\?\.length\?b\.passengers\.map/);
});
test("program master prices adult child and infant separately and applies category defaults",()=>{
  const html=fs.readFileSync(path.join(root,"index.html"),"utf8");
  const app=fs.readFileSync(path.join(root,"js","app.js"),"utf8");
  const route=fs.readFileSync(path.join(root,"..","backend","src","routes","masterDataPro.js"),"utf8");
  for(const id of ["mdpPrice","mdpChildPrice","mdpInfantPrice"])assert.match(html,new RegExp(`id=["']${id}["']`));
  assert.match(app,/function programPriceForType/);
  assert.match(app,/program\.child_price\?\?program\.default_price/);
  assert.match(app,/program\.infant_price\?\?program\.default_price/);
  assert.match(app,/passengerType==="foc"\)return 0/);
  assert.match(app,/tiered:true/);
  assert.match(route,/payload\.child_price=body\.child_price/);
  assert.match(route,/payload\.infant_price=body\.infant_price/);
});
test("login and forced password-change markup is connected without self-service recovery",()=>{
  const html=fs.readFileSync(path.join(root,"index.html"),"utf8");for(const id of ["loginPassword","changePasswordModal","currentPassword","newPassword","userEmail","userTemporaryPassword","saveUserBtn","userSaveMessage"])assert.match(html,new RegExp(`id=["']${id}["']`));for(const id of ["forgotPasswordModal","forgotEmail","resetPasswordModal","resetPassword"])assert.doesNotMatch(html,new RegExp(`id=["']${id}["']`));assert.equal(html.includes('id="loginPassword" type="password" value="1234"'),false);
});
test("self-service password recovery API is disabled",()=>{
  const auth=fs.readFileSync(path.join(root,"..","backend","src","routes","auth.js"),"utf8");
  assert.match(auth,/router\.all\(\["\/forgot-password","\/reset-password"\]/);
});
test("inactivity logout and global mutation progress are connected",()=>{
  const html=fs.readFileSync(path.join(root,"index.html"),"utf8");
  const api=fs.readFileSync(path.join(root,"js","api.js"),"utf8");
  const app=fs.readFileSync(path.join(root,"js","app.js"),"utf8");
  assert.match(html,/id=["']globalSavingIndicator["']/);
  assert.match(api,/setMutationPending\(true\)/);
  assert.match(api,/finally/);
  assert.match(app,/INACTIVITY_LIMIT_MS=30\*60\*1000/);
  assert.match(app,/startInactivityMonitor\(\)/);
});
test("master data exposes existing prices and edit actions",()=>{
  const app=fs.readFileSync(path.join(root,"js","app.js"),"utf8");
  assert.match(app,/masterDataConfig=/);
  assert.match(app,/ราคา Default/);
  assert.match(app,/function editMasterDataProItem/);
  assert.match(app,/API\.updateMdp\(mdCat,editingId,item\)/);
});
test("print center exposes role-specific reports and seven-day management output",()=>{
  const html=fs.readFileSync(path.join(root,"index.html"),"utf8");
  const app=fs.readFileSync(path.join(root,"js","app.js"),"utf8");
  for(const type of ["insurance","management"])assert.match(html,new RegExp(`value=["']${type}["']`));
  for(const type of ["counter","boat","island","driver"])assert.doesNotMatch(html,new RegExp(`value=["']${type}["']`));
  assert.match(html,/สรุปวันนี้และ 7 วัน/);
  assert.match(app,/คาดการณ์รวม 7 วัน/);
  assert.match(app,/function configureReportOptions/);
  const css=fs.readFileSync(path.join(root,"css","style.css"),"utf8");
  assert.match(css,/@page report\{size:A4 landscape/);
  assert.match(css,/#printCenterPage>h1/);
  assert.match(app,/ยอดอุปกรณ์ที่ต้องเบิก/);
  assert.match(app,/ลูกค้าจองเองแสดงจำนวนเพื่อการปฏิบัติงาน แต่ไม่รวมเป็นรายได้/);
});
test("equipment sheet prints booking rows and one column per master item on A4",()=>{
  const html=fs.readFileSync(path.join(root,"index.html"),"utf8"),app=fs.readFileSync(path.join(root,"js","app.js"),"utf8"),css=fs.readFileSync(path.join(root,"css","style.css"),"utf8"),route=fs.readFileSync(path.resolve(root,"../backend/src/routes/reports.js"),"utf8");
  assert.match(html,/value="equipment_summary"[^>]*>ใบรายงานอุปกรณ์ \(รายวัน\)/);
  assert.match(app,/function equipmentReportHtml\(report\)/);
  for(const text of ["ชื่อลูกค้า (หัวหน้าทริป)","จำนวนคน","เงินสด","เงินโอน","ยังไม่ระบุ","รวมเงิน"])assert.match(app,new RegExp(text.replace(/[()]/g,"\\$&")));
  assert.match(app,/equipment\.map\(item=>`<th>\$\{escapeHtml\(item\.name\)\}/);
  assert.match(app,/chunks\.push\(columns\)/);
  assert.match(css,/\.equipment-report-page\{page:report/);
  assert.match(css,/\.equipment-report-table thead\{display:table-header-group/);
  assert.match(route,/"equipment_summary","equipment_summary_range"\]\.includes\(type\)\?await supabaseAdmin\.from\("master_addons"\)/);
});
test("booking list owns flexible document search while print center remains date-based",()=>{
  const html=fs.readFileSync(path.join(root,"index.html"),"utf8");
  const app=fs.readFileSync(path.join(root,"js","app.js"),"utf8");
  for(const id of ["blDate","blDateMode","blStatus","blSearch","bookingList"])assert.match(html,new RegExp(`id=["']${id}["']`));
  for(const id of ["pcDocumentTab","pcDocumentPanel","pcSearchDate","pcSearchText","pcDocumentResults"])assert.doesNotMatch(html,new RegExp(`id=["']${id}["']`));
  assert.match(app,/function bookingSearchText/);
  assert.match(app,/function clearBookingListFilters/);
  assert.match(app,/b\.travelDate===d\|\|b\.returnDate===d/);
  for(const field of ["bookingCode","receiptBookNo","manualReceiptNo","leaderFirstName","leaderLastName","phone","contactEmail"])assert.match(app,new RegExp(field));
  assert.match(app,/if\(!date\)return alert/);
  assert.match(html,/ใบยืนยันการจอง/);
  assert.doesNotMatch(html,/Voucher/i);
});
test("five document profiles follow the receipt visibility matrix",()=>{
  const html=fs.readFileSync(path.join(root,"index.html"),"utf8"),app=fs.readFileSync(path.join(root,"js","app.js"),"utf8");
  for(const type of ["REGISTER","MONEY_RECEIPT","EQUIPMENT_SLIP","VAN_RECEIPT","BOAT_TICKET"]){assert.match(html,new RegExp(`printSelectedReceipt\\('${type}'\\)`));assert.match(app,new RegExp(`${type}:\\{`))}
  assert.match(app,/REGISTER:\{[^}]*contact:true[^}]*source:true[^}]*agent:true[^}]*transport:true[^}]*van:false[^}]*notes:true[^}]*allergy:true/);assert.match(app,/MONEY_RECEIPT:\{[^}]*notes:false[^}]*allergy:false/);assert.match(app,/EQUIPMENT_SLIP:\{[^}]*equipment:true/);assert.match(app,/VAN_RECEIPT:\{[^}]*van:true/);assert.match(app,/BOAT_TICKET:\{[^}]*program:true/);assert.match(app,/จัดทำโดย/);assert.match(app,/ข้อมูลแพ้อาหาร/);
  assert.match(app,/function documentPaxMatrix/);for(const label of ["ผู้ใหญ่ (ไทย)","ผู้ใหญ่ (ต่างชาติ)","เด็ก (ไทย)","เด็ก (ต่างชาติ)","ทารก (ไทย)","FOC (ไทย)"])assert.equal(app.includes(label),true);assert.match(app,/<th>รวม<\/th>/);
  assert.match(html,/พิมพ์ใบยืนยันการจอง/);assert.match(app,/printCurrentReceipt=function\(\).*renderReceipt\(booking,"REGISTER"\)/);
  assert.match(html,/id="editBookingPrintActions"/);for(const type of ["REGISTER","MONEY_RECEIPT","EQUIPMENT_SLIP","VAN_RECEIPT","BOAT_TICKET"])assert.match(html,new RegExp(`printCurrentDocument\\('${type}'\\)`));assert.match(app,/function toggleEditBookingPrintActions/);
  assert.match(html,/class="booking-side-panels"[\s\S]*class="card sticky booking-summary-card"[\s\S]*class="card sticky booking-print-card"/);
  assert.match(html,/class="card sticky booking-print-card"[\s\S]*<h2>พิมพ์เอกสาร Booking นี้<\/h2>[\s\S]*id="editBookingPrintActions"/);
  assert.equal((html.match(/id="editBookingPrintActions"/g)||[]).length,1);
  assert.match(app,/profile\.title==="ใบเสร็จรถตู้"/);assert.match(app,/รถตู้ - \$\{type\} \(\$\{nationality\}\)/);assert.match(app,/const rank=name=>/);
  const css=fs.readFileSync(path.join(root,"css","style.css"),"utf8");assert.match(css,/@page\{size:A4 portrait;margin:8mm\}/);for(const name of ["money_receipt","van_receipt","boat_ticket"])assert.match(css,new RegExp(`document-${name} \\.document-pax-table`));
});
test("print document headers keep company and title in balanced A4 columns",()=>{
  const css=fs.readFileSync(path.join(root,"css","style.css"),"utf8");
  assert.match(css,/grid-template-columns:minmax\(0,1fr\) minmax\(0,1\.12fr\)/);
  assert.match(css,/\.document-company>div\{[^}]*min-width:0[^}]*line-height:1\.42/s);
  assert.match(css,/\.document-title h1\{[^}]*white-space:nowrap/s);
  assert.match(css,/\.document-register \.document-title h1\{font-size:30px\}/);
  assert.match(css,/@media print\{[\s\S]*\.document-register \.document-title h1\{font-size:25px\}/);
});
test("every printable booking document has an immediate cached Sabina company header",()=>{
  const app=fs.readFileSync(path.join(root,"js","app.js"),"utf8");
  for(const value of ["Sabina Tour Surin Islands","369 ม.3 ต.คุระ อ.คุระบุรี จ.พังงา 82150","081 737 2625","เลขประจำตัวผู้เสียภาษี","เล่มที่ (ตั๋วเรือ)","เลขที่ (ตั๋วเรือ)"])assert.equal(app.includes(value),true);
  assert.match(app,/function refreshCompanySettings/);assert.match(app,/function cacheCompanyLogo/);assert.match(app,/company_logo_cache/);
  assert.match(app,/function clearSessionPreservingCompany/);
  assert.match(app,/Promise\.all\(\[loadMaster\(\),refreshCompanySettings\(\)\]\)/);
  assert.match(app,/function standardDocumentHeader/);assert.match(app,/renderReceiptWithStandardHeader/);
  assert.match(app,/document\.fonts.*document\.images/s);
});
test("Add-on master data controls visibility across all five documents",()=>{
  const html=fs.readFileSync(path.join(root,"index.html"),"utf8"),app=fs.readFileSync(path.join(root,"js","app.js"),"utf8"),route=fs.readFileSync(path.resolve(root,"../backend/src/routes/masterDataPro.js"),"utf8"),sql=fs.readFileSync(path.resolve(root,"../database/migrations/20260818_020_addon_document_visibility.sql"),"utf8");
  for(const id of ["mdpShowRegister","mdpShowMoneyReceipt","mdpShowEquipmentSlip","mdpShowVanReceipt","mdpShowBoatTicket"])assert.match(html,new RegExp(`id=["']${id}["']`));
  for(const field of ["show_register","show_money_receipt","show_equipment_slip","show_van_receipt","show_boat_ticket"]){assert.match(app,new RegExp(field));assert.match(route,new RegExp(field));assert.match(sql,new RegExp(`add column if not exists ${field}`))}
  assert.match(app,/function addonVisibleOnDocument/);assert.match(app,/show_money_receipt:true,show_equipment_slip:true/);assert.doesNotMatch(app,/if\(profile\.title\.includes\("Register"\)\)\{const groups/);
});
test("group purchases stay on the leader and passenger travel remains per person",()=>{
  const app=fs.readFileSync(path.join(root,"js","app.js"),"utf8"),route=fs.readFileSync(path.resolve(root,"../backend/src/routes/bookings.js"),"utf8");
  for(const field of ["passengerTravelDate","passengerReturnDate","transportationDestination"])assert.match(app,new RegExp(field));
  assert.match(app,/function centralizeGroupPurchases/);assert.match(app,/function applyGroupBookingUi/);assert.match(app,/function removeIslandAddon/);assert.match(app,/leader\.islandAddOns\.splice/);
  assert.match(app,/section\.classList\.toggle\("hidden",title!=="Program"\)/);assert.match(app,/const targets=\[passengers\[pi\]\]/);assert.match(app,/copy-leader-package-all.*remove\("hidden"\)/);
  assert.doesNotMatch(app,/title\.includes\("Register"\).*ค่าอุปกรณ์\|ค่ารถตู้\|ค่าเดินทาง/);assert.match(route,/upsert_booking_v23/);assert.match(route,/list_bookings_json_v23/);
  for(const fn of ["copyLeaderTravelDetails","applyLeaderTravelDetailsToAll","addIslandAddonRow","updateIslandAddon","islandAddonEditor"])assert.match(app,new RegExp(`function ${fn}`));for(const field of ["outboundDestination","returnDestination","documentVisibility"])assert.match(app,new RegExp(field));
  const visibilityFunction=app.slice(app.indexOf("function addonConfiguration"),app.indexOf("function transportationConfiguration"));assert.ok(visibilityFunction.indexOf("master.addOns")<visibilityFunction.indexOf("item.documentVisibility"));
});
test("passenger travel has outbound and return methods, prices, dates and destinations",()=>{
  const app=fs.readFileSync(path.join(root,"js","app.js"),"utf8"),css=fs.readFileSync(path.join(root,"css","style.css"),"utf8"),route=fs.readFileSync(path.resolve(root,"../backend/src/routes/bookings.js"),"utf8"),sql=fs.readFileSync(path.resolve(root,"../database/migrations/20260921_031_passenger_return_transportation.sql"),"utf8");
  for(const label of ["วันไป","วิธีการเดินทางไป","ราคาขาไป","สถานที่ให้ไปรับ","วันกลับ","วิธีการเดินทางกลับ","ราคาขากลับ"])assert.ok(app.includes(label));assert.ok(app.includes("สถานที่ให้ไปรับ (ขากลับ)"));
  assert.match(app,/returnTransportationMethod/);assert.match(app,/travelDetailFields=\[[^\]]*returnTransportationMethod/);
  assert.match(app,/สถานที่ให้ไปรับ<\/label><input type="text"/);assert.match(app,/สถานที่ให้ไปรับ \(ขากลับ\)<\/label><input type="text"/);
  assert.match(app,/passenger-travel-outbound/);assert.match(app,/passenger-travel-return/);assert.match(css,/passenger-travel-section\+\.passenger-travel-section/);
  assert.match(sql,/add column if not exists return_transportation_method text/);assert.match(sql,/update passengers[\s\S]*return_transportation_method=transportation_method/);
  assert.match(sql,/upsert_booking_v16/);assert.match(sql,/list_bookings_json_v16/);assert.match(route,/upsert_booking_v23/);assert.match(route,/list_bookings_json_v23/);
});
test("outbound and return transportation prices persist and contribute to every financial view",()=>{
  const app=fs.readFileSync(path.join(root,"js","app.js"),"utf8"),financial=fs.readFileSync(path.join(root,"js","financial.js"),"utf8"),route=fs.readFileSync(path.resolve(root,"../backend/src/routes/bookings.js"),"utf8"),sql=fs.readFileSync(path.resolve(root,"../database/migrations/20260921_032_passenger_return_transportation_amount.sql"),"utf8");
  for(const label of ["ราคาขาไป","ราคาขากลับ","ค่าเดินทางไป","ค่าเดินทางกลับ"])assert.match(app,new RegExp(label));
  assert.match(app,/personTotal\(p\)[^{]*\{[^}]*returnTransportationAmount/);assert.match(app,/documentGroupedItemsWithReturnTravel/);
  assert.match(financial,/sourceType:"transport_outbound"/);assert.match(financial,/sourceType:"transport_return"/);
  assert.match(sql,/return_transportation_amount numeric\(14,2\)/);assert.match(sql,/upsert_booking_v17/);assert.match(sql,/list_bookings_json_v17/);
  assert.match(route,/upsert_booking_v23/);assert.match(route,/list_bookings_json_v23/);
});
test("booking original master persists and Excel separates passenger counts, boat references and deposit type",()=>{
  const html=fs.readFileSync(path.join(root,"index.html"),"utf8"),app=fs.readFileSync(path.join(root,"js","app.js"),"utf8"),feature=fs.readFileSync(path.join(root,"js","bookingOriginal.js"),"utf8"),masterRoute=fs.readFileSync(path.resolve(root,"../backend/src/routes/masterDataPro.js"),"utf8"),sql=fs.readFileSync(path.resolve(root,"../database/migrations/20260921_033_booking_original_master.sql"),"utf8");
  assert.match(html,/id="bookingOriginal"/);assert.match(html,/loadMasterDataPro\('booking_originals'\)/);assert.match(app,/master\.bookingOriginals/);assert.match(masterRoute,/master_booking_originals/);
  for(const heading of ["ต้นฉบับ","ผู้ใหญ่","เด็ก","ทารก","FOC","มัดจำเงินสด","มัดจำโอน","สถานที่รับ","สถานที่กลับ","ผู้จองที่พัก","จำนวนที่พัก","ราคาที่พัก","รวมค่าที่พัก"])assert.ok(feature.includes(heading));assert.ok(feature.includes("เล่มที่ (ตั๋วเรือ)"));assert.ok(feature.includes("เลขที่ (ตั๋วเรือ)"));
  assert.match(feature,/counts\.adult,counts\.child,counts\.infant,counts\.foc/);assert.match(feature,/payment_type===type/);assert.match(sql,/upsert_booking_v18/);assert.match(sql,/list_bookings_json_v18/);
});
test("Island Add-on uses dedicated master data and prints an isolated dive receipt",()=>{
  const html=fs.readFileSync(path.join(root,"index.html"),"utf8"),app=fs.readFileSync(path.join(root,"js","app.js"),"utf8"),feature=fs.readFileSync(path.join(root,"js","islandAddonMaster.js"),"utf8"),financial=fs.readFileSync(path.join(root,"js","financial.js"),"utf8"),reportService=fs.readFileSync(path.resolve(root,"../backend/src/services/reportService.js"),"utf8"),masterRoute=fs.readFileSync(path.resolve(root,"../backend/src/routes/masterDataPro.js"),"utf8"),bookingRoute=fs.readFileSync(path.resolve(root,"../backend/src/routes/bookings.js"),"utf8"),sql=fs.readFileSync(path.resolve(root,"../database/migrations/20260921_034_island_addon_master_and_dive_receipt.sql"),"utf8");
  assert.match(html,/loadMasterDataPro\('island_addons'\)/);assert.match(html,/printCurrentDocument\('DIVE_RECEIPT'\)/);assert.match(html,/printSelectedReceipt\('DIVE_RECEIPT'\)/);assert.match(html,/ใบเสร็จอุปกรณ์/);
  assert.match(feature,/master\.islandAddOns/);assert.match(feature,/DIVE_RECEIPT/);assert.match(feature,/diveOnly/);assert.match(feature,/show_dive_receipt/);assert.match(feature,/รายการจาก Master Data/);assert.match(feature,/\?islandDocumentVisibility\(item\):addonConfigurationBeforeIslandMaster\(item\)/);
  assert.match(feature,/function islandAddonRowsForEditor/);assert.match(feature,/function toggleIslandAddonSelection/);assert.match(feature,/ติ๊กรายการที่ลูกค้าซื้อ/);assert.doesNotMatch(feature,/>\+ เพิ่ม Island Add-on จาก Master Data/);
  const bookingEditor=feature.slice(feature.indexOf("islandAddonEditor=function"),feature.indexOf("const groupedItemsBeforeDiveReceipt"));assert.doesNotMatch(bookingEditor,/document-visibility-options/);assert.match(bookingEditor,/type="checkbox"/);
  assert.match(app,/islandAddOns\|\|\[\]\)rows\.push\(\{name:`\$\{item\.name\|\|"Island Add-on"\}/);
  assert.match(app,/\(p\.islandAddOns\|\|\[\]\)\.reduce/);assert.match(financial,/sourceType:"island_addon"/);assert.match(reportService,/p\.islandAddOns\|\|\[\]/);
  assert.match(masterRoute,/master_island_addons/);assert.match(sql,/create table if not exists master_island_addons/);assert.match(sql,/printDiveReceipt/);assert.match(sql,/upsert_booking_v19/);assert.match(sql,/list_bookings_json_v19/);assert.match(bookingRoute,/upsert_booking_v23/);
  assert.match(sql,/numeric\(14,2\)/);assert.match(sql,/update booking_addons set show_dive_receipt=true where addon_source='island'/);assert.doesNotMatch(sql,/delete from/i);
});
test("credit is hidden on Register and transportation visibility is master-driven",()=>{
  const app=fs.readFileSync(path.join(root,"js","app.js"),"utf8"),css=fs.readFileSync(path.join(root,"css","style.css"),"utf8"),route=fs.readFileSync(path.resolve(root,"../backend/src/routes/masterDataPro.js"),"utf8"),sql=fs.readFileSync(path.resolve(root,"../database/migrations/20260818_021_transport_document_visibility.sql"),"utf8");
  assert.match(css,/document-register>\.document-total:not\(\.document-financial-summary\)/);
  assert.match(app,/function transportationVisibleOnDocument/);assert.match(app,/master\.transportationMethods/);assert.match(app,/transportationVisibleOnDocument\(person,booking,profile\)/);
  assert.match(route,/\["addons","island_addons","transportation_methods","accommodations"\]\.includes\(category\)/);assert.match(sql,/alter table if exists master_transportation_methods/);assert.match(sql,/show_van_receipt boolean not null default true/);
});
test("selected items and printed lines use Master Data document visibility as the source of truth",()=>{
  const app=fs.readFileSync(path.join(root,"js","app.js"),"utf8");
  assert.match(app,/function selectedBookingItemsSummaryHtml/);assert.match(app,/แสดงใน:/);
  assert.match(app,/function documentVisibilityField/);assert.match(app,/function visibilityLabels/);
  assert.match(app,/if\(\(person\.transportationMethod\|\|Number\(person\.transportationAmount\|\|0\)\)\&\&transportationVisibleOnDocument/);
  assert.doesNotMatch(app,/if\(profile\.van\&\&\(person\.transportationMethod/);
  assert.doesNotMatch(app,/else if\(title==="ใบอุปกรณ์"\)rows=rows\.filter/);
  assert.match(app,/function renderIslandPurchaseOrder\(booking\).*items=documentGroupedItems\(booking,profile\)/);
});
test("saved equipment follows Master Data when its old document flags disagree",()=>{
  const app=fs.readFileSync(path.join(root,"js","app.js"),"utf8");
  const definitions=app.slice(app.indexOf("const documentProfiles="),app.indexOf("function selectedBookingItemsSummaryHtml"));
  const grouped=app.slice(app.indexOf("function documentGroupedItems(booking,profile)"),app.indexOf("function documentInfoLine"));
  const context={master:{addOns:[{addon_id:"fin",show_money_receipt:false,show_equipment_slip:true}],islandAddOns:[]},passengerTypeLabels:{adult:"ผู้ใหญ่"},equipmentNights:item=>item.nights??1,equipmentBillableQty:item=>(item.qty??1)*(item.nights??1)};
  vm.runInNewContext(`${definitions}\n${grouped}\nresult={equipment:documentGroupedItems({passengers:[{preAddOns:[{id:"fin",name:"Fin",selected:true,qty:2,price:400,documentVisibility:{show_money_receipt:true,show_equipment_slip:false}}]}]},documentProfiles.EQUIPMENT_SLIP),receipt:documentGroupedItems({passengers:[{preAddOns:[{id:"fin",name:"Fin",selected:true,qty:2,price:400,documentVisibility:{show_money_receipt:true,show_equipment_slip:false}}]}]},documentProfiles.MONEY_RECEIPT)};`,context);
  assert.equal(context.result.equipment.length,1);
  assert.equal(context.result.equipment[0].total,800);
  assert.equal(context.result.receipt.length,0);
});
test("Island Add-on uses its own Master Data even when codes overlap with equipment",()=>{
  const app=fs.readFileSync(path.join(root,"js","app.js"),"utf8"),island=fs.readFileSync(path.join(root,"js","islandAddonMaster.js"),"utf8");
  const base=app.slice(app.indexOf("function addonConfiguration(item)"),app.indexOf("function transportationConfiguration"));
  const islandConfiguration=island.slice(island.indexOf("function islandMasterConfiguration(item)"),island.indexOf("function islandAddonRowsForEditor"));
  const context={master:{addOns:[{addon_id:"shared",show_equipment_slip:true,show_money_receipt:false}],islandAddOns:[{island_addon_id:"shared",show_dive_receipt:true,show_equipment_slip:false,show_money_receipt:true}]},islandDocumentVisibility:()=>({})};
  vm.runInNewContext(`${base}\n${islandConfiguration}\nresult={equipment:addonConfiguration({id:"shared",documentVisibility:{show_equipment_slip:false}}),island:addonConfiguration({id:"shared",source:"island",documentVisibility:{show_dive_receipt:false}})};`,context);
  assert.equal(context.result.equipment.show_equipment_slip,true);
  assert.equal(context.result.island.show_dive_receipt,true);
  assert.equal(context.result.island.show_equipment_slip,false);
});
test("accommodation master controls price, totals, and document visibility",()=>{
  const app=fs.readFileSync(path.join(root,"js","app.js"),"utf8"),route=fs.readFileSync(path.resolve(root,"../backend/src/routes/masterDataPro.js"),"utf8"),visibilitySql=fs.readFileSync(path.resolve(root,"../database/migrations/20260818_022_accommodation_document_visibility.sql"),"utf8"),priceSql=fs.readFileSync(path.resolve(root,"../database/migrations/20260922_039_accommodation_quantity_price.sql"),"utf8");
  assert.match(app,/\["addons","transportation_methods","accommodations"\]\.includes\(mdCat\)/);assert.match(app,/function accommodationVisibleOnDocument/);assert.match(app,/function accommodationCharge/);assert.match(app,/accommodations:\{id:"accommodation_id",name:"accommodation_name",price:"default_price"\}/);
  assert.match(route,/\["addons","island_addons","transportation_methods","accommodations"\]\.includes\(category\)/);assert.match(visibilitySql,/show_register boolean not null default true/);for(const field of ["default_price","accommodation_qty","accommodation_unit_price","upsert_booking_v21","list_bookings_json_v21"])assert.match(priceSql,new RegExp(field));assert.doesNotMatch(priceSql,/delete from|truncate/i);
});
test("a booking supports multiple accommodation rows while preserving legacy accommodation history",()=>{
  const app=fs.readFileSync(path.join(root,"js","app.js"),"utf8"),financial=fs.readFileSync(path.join(root,"js","financial.js"),"utf8"),sql=fs.readFileSync(path.resolve(root,"../database/migrations/20261010_043_multiple_booking_accommodations.sql"),"utf8"),css=fs.readFileSync(path.join(root,"css","style.css"),"utf8");
  for(const fn of ["addBookingAccommodation","updateBookingAccommodation","removeBookingAccommodation","bookingAccommodationEditor","normalizeBookingAccommodations","bookingAccommodationCharge"])assert.match(app,new RegExp(`function ${fn}`));
  for(const label of ["+ เพิ่มที่พัก","ผู้จองที่พัก","ลูกค้าจองเอง","เราจองให้","จำนวน","ราคา"])assert.ok(app.includes(label));
  assert.match(app,/booking\.accommodations=bookingAccommodations/);assert.match(app,/bookingAccommodationCharge\(booking\.accommodations\)/);assert.match(financial,/normalizeBookingAccommodations\(booking\)/);assert.match(css,/booking-accommodation-row/);
  assert.match(app,/oninput="updateBookingAccommodation\(\$\{index\},'accommodationQty'/);assert.match(app,/oninput="updateBookingAccommodation\(\$\{index\},'accommodationPrice'/);
  assert.match(app,/bookingAccommodations=\[createBookingAccommodation\(\)\]/);assert.match(app,/filter\(row=>row\.accommodationId\)/);assert.doesNotMatch(app,/ยังไม่ได้เพิ่มที่พัก กด/);assert.doesNotMatch(app,/ลูกค้าจองเอง: เก็บเป็นข้อมูล/);
  assert.match(sql,/add column if not exists accommodations jsonb/);assert.match(sql,/upsert_booking_v23/);assert.match(sql,/list_bookings_json_v23/);assert.doesNotMatch(sql,/delete from|truncate/i);
});
test("tent accommodation uses staff-entered nights across booking, financial documents and Excel",()=>{
  const app=fs.readFileSync(path.join(root,"js","app.js"),"utf8"),financial=fs.readFileSync(path.join(root,"js","financial.js"),"utf8"),bookingOriginal=fs.readFileSync(path.join(root,"js","bookingOriginal.js"),"utf8");
  const helpers=app.slice(app.indexOf("function createBookingAccommodation"),app.indexOf("function clearLegacyPassengerAccommodations"));
  const charge=app.slice(app.indexOf("function bookingAccommodationCharge"),app.indexOf("function bookingAccommodationOptions"));
  const context={};
  require("node:vm").runInNewContext(`${helpers}\n${charge}\nresult={total:bookingAccommodationCharge([{accommodationId:'SB tent',accommodationName:'เต็นท์เล็ก',accommodationBookedBy:'company',accommodationQty:2,accommodationNights:3,accommodationPrice:450},{accommodationId:'house',accommodationName:'บ้านพัก',accommodationBookedBy:'company',accommodationQty:2,accommodationNights:9,accommodationPrice:600},{accommodationId:'SB Tent',accommodationName:'เต็นท์ใหญ่',accommodationBookedBy:'customer',accommodationQty:1,accommodationNights:4,accommodationPrice:650}]),old:bookingAccommodationCharge([{accommodationId:'SB tent',accommodationName:'เต็นท์เล็ก',accommodationBookedBy:'company',accommodationQty:2,accommodationPrice:450}])};`,context);
  assert.equal(context.result.total,3900);assert.equal(context.result.old,900);
  assert.match(app,/onchange="updateBookingAccommodation\(\$\{index\},'accommodationNights'/);
  assert.match(app,/qty=accommodationBillableQty\(row\)/);
  assert.match(financial,/qty:accommodationBillableQty\(row\)/);
  assert.match(bookingOriginal,/row\[27\]=bookingAccommodationCharge\(accommodations\)/);
});
test("insurance submission has a dedicated permission and receipt references follow document rules",()=>{
  const html=fs.readFileSync(path.join(root,"index.html"),"utf8"),app=fs.readFileSync(path.join(root,"js","app.js"),"utf8"),css=fs.readFileSync(path.join(root,"css","style.css"),"utf8"),routes=fs.readFileSync(path.resolve(root,"../backend/src/routes/reports.js"),"utf8"),service=fs.readFileSync(path.resolve(root,"../backend/src/services/reportService.js"),"utf8"),sql=fs.readFileSync(path.resolve(root,"../database/migrations/20260818_023_insurance_report_permission.sql"),"utf8");
  assert.match(html,/value="insurance" data-any-permission="printInsuranceReport">ใบส่งประกัน/);assert.match(routes,/insurance:\["printInsuranceReport"\]/);assert.match(sql,/'printInsuranceReport'/);assert.match(sql,/from app_roles/);
  assert.match(service,/title="ใบส่งประกัน"/);assert.match(service,/leader:index===0\?leaderName\(booking\):""/);assert.match(app,/type==="MONEY_RECEIPT"\?`<div>เล่มที่ \(ตั๋วเรือ\)/);assert.match(app,/report-\$\{escapeHtml\(type\)\}/);
  assert.match(service,/\["เด็กชาย","เด็กหญิง"\]\.includes/);assert.match(app,/\[\["ผู้ใหญ่",insurance\.adult\|\|0\],\["เด็ก",insurance\.child\|\|0\],\["รวม",insurance\.total\|\|0\]\]/);assert.doesNotMatch(app,/\["ทารก",insurance\.infant/);assert.match(css,/@page report\{size:A4 landscape/);assert.match(css,/@page report-portrait\{size:A4 portrait/);
});
test("passenger editor records non-revenue park accommodation",()=>{
  const app=fs.readFileSync(path.join(root,"js","app.js"),"utf8");
  for(const field of ["parkAccommodationType","parkAccommodationBookedBy","parkAccommodationReference","parkAccommodationNote"])assert.match(app,new RegExp(field));
  assert.match(app,/บ้านพักอุทยาน/);
  assert.match(app,/เต็นท์อุทยาน/);
});
test("simple accommodation fields follow Program Tour and use editable master data",()=>{
  const html=fs.readFileSync(path.join(root,"index.html"),"utf8");
  const app=fs.readFileSync(path.join(root,"js","app.js"),"utf8");
  const financial=fs.readFileSync(path.join(root,"js","financial.js"),"utf8");
  assert.match(html,/loadMasterDataPro\('accommodations'\)/);
  assert.doesNotMatch(html,/id=["']mdpAccommodationPolicy["']/);
  assert.match(app,/function setPassengerAccommodation/);
  assert.match(app,/accommodationBookedBy/);
  assert.match(app,/>ลูกค้าจองเอง</);
  assert.match(app,/>เราจองให้</);
  for(const field of ["accommodationQty","accommodationPrice","accommodationDefaultPrice"])assert.match(app,new RegExp(field));
  assert.match(app,/function bookingAccommodationCharge/);
  assert.match(financial,/sourceType:"accommodation"/);
  assert.match(app,/ข้อมูลการแพ้อาหาร/);
  assert.match(financial,/discountAmount:0,description:""/);
  assert.doesNotMatch(financial,/requestTentCreditRefund/);
});
test("changing accommodation owner does not hide the active owner field",()=>{
  const app=fs.readFileSync(path.join(root,"js","app.js"),"utf8");
  assert.match(app,/card\.querySelectorAll\(":scope > \.form-grid > div"\)/);
  assert.doesNotMatch(app,/card\.querySelectorAll\("\.form-grid>div"\)/);
  assert.match(app,/setPassengerAccommodation\(\$\{index\},'accommodationBookedBy',this\.value\)/);
});

test("reference reports and category payment defaults are wired end to end",()=>{
  const html=fs.readFileSync(path.join(root,"index.html"),"utf8"),app=fs.readFileSync(path.join(root,"js","app.js"),"utf8"),feature=fs.readFileSync(path.join(root,"js","islandAddonMaster.js"),"utf8"),css=fs.readFileSync(path.join(root,"css","style.css"),"utf8"),route=fs.readFileSync(path.resolve(root,"../backend/src/routes/reports.js"),"utf8"),service=fs.readFileSync(path.resolve(root,"../backend/src/services/reportService.js"),"utf8"),masterRoute=fs.readFileSync(path.resolve(root,"../backend/src/routes/masterDataPro.js"),"utf8"),bookingRoute=fs.readFileSync(path.resolve(root,"../backend/src/routes/bookings.js"),"utf8"),sql=fs.readFileSync(path.resolve(root,"../database/migrations/20260921_035_payment_defaults_transport_methods.sql"),"utf8");
  for(const type of ["tour_expense_reference","tent_fee_reference","van_daily_reference","van_work_order_reference","songthaew_work_order_reference","agent_reference","customer_travel_daily_reference"]){assert.ok(html.includes(type)||app.includes(type));assert.ok(route.includes(type));assert.ok(service.includes(type))}for(const type of ["tour_monthly_reference","van_monthly_reference"]){assert.ok(route.includes(type));assert.ok(service.includes(type));assert.equal(html.includes(type),false)}
  assert.match(html,/>รายงานรถตู้<\/option>/);assert.doesNotMatch(html,/รายงานรถตู้ \(เฉพาะรถตู้\)/);assert.match(app,/ยังไม่ระบุราคา/);
  assert.match(app,/function bookingIsVanMethod\(value\).*master\.transportationMethods/);
  for(const id of ["mdpDefaultGeneral","mdpDefaultEquipment","mdpDefaultIsland","mdpDefaultTransport"])assert.match(html,new RegExp(`id=["']${id}["']`));
  for(const field of ["default_general","default_equipment","default_island","default_transport"]){assert.ok(app.includes(field));assert.ok(masterRoute.includes(field));assert.ok(sql.includes(field))}
  for(const name of ["นฤมล","เรืองโรจน์","รุ่งฤดี","ลัดดาวรรณ์","รุจิโรจน์"])assert.ok(sql.includes(name));
  assert.match(app,/function referencePrintReportHtml/);assert.match(app,/function appendReferenceReportTableTotals/);assert.match(app,/คืนละ \(บาท\)/);for(const heading of ["รายงานสรุปรายการทัวร์ (รายเดือน)","รายงานสรุปรายการรถตู้ (รายเดือน)"])assert.ok(app.includes(heading));assert.doesNotMatch(html,/exportReferenceExcelReport\('(tour|van)_monthly_reference'\)/);
  assert.match(app,/function agentReferenceReportHtml/);assert.match(app,/function customerTravelDailyReferenceReportHtml/);assert.match(app,/วันที่จ่าย/);assert.match(app,/วันกลับ/);assert.doesNotMatch(html,/รายงานสรุปรายรับ-รายจ่าย/);
  assert.match(app,/singleDate=dailySummary\|\|\["front_charge","customer_travel_daily_reference","package_cost_reference","boat_tent_reference"\]\.includes\(type\)/);assert.match(app,/if\(dailySummary\).*dailySummaryReportHtml/);
  assert.doesNotMatch(app,/แหล่งข้อมูลและวิธีคำนวณ/);assert.match(css,/reference-tour-table\{font-size:9px/);
  assert.match(app,/transportationPaymentMethod/);assert.match(app,/returnTransportationPaymentMethod/);assert.match(app,/function setEquipmentPaymentMethod/);assert.match(feature,/setIslandPaymentMethod/);assert.match(feature,/groupPaymentHeader/);assert.doesNotMatch(feature.slice(feature.indexOf("islandAddonEditor=function"),feature.indexOf("const groupedItemsBeforeDiveReceipt")),/updateIslandAddon\([^)]*'paymentMethod'/);
  assert.match(css,/passenger-travel-grid\{grid-template-columns:repeat\(5/);assert.match(css,/\.reference-report-portrait\{page:report-portrait/);assert.match(css,/\.reference-report-landscape\{page:report/);
  assert.match(bookingRoute,/upsert_booking_v23/);assert.match(bookingRoute,/list_bookings_json_v23/);assert.match(sql,/numeric|payment_method/);assert.doesNotMatch(sql,/delete from|truncate/i);
});

test("van work order prints a large-font A4 landscape driver slip without vehicle or cost columns",()=>{
  const app=fs.readFileSync(path.join(root,"js","app.js"),"utf8"),css=fs.readFileSync(path.join(root,"css","style.css"),"utf8");
  const source=app.slice(app.indexOf("function vanWorkOrderReferenceHtml"),app.indexOf("const referencePrintReportHtmlBeforeTemplateReports"));
  const context={referenceReportHeader:report=>`<header>${report.title}</header>`,referenceReportNotes:()=>"",referenceReportDate:value=>value,escapeHtml:value=>String(value),money:value=>Number(value||0).toFixed(2)};
  require("node:vm").runInNewContext(`${source}\nhtml=vanWorkOrderReferenceHtml({type:'van_work_order_reference',date:'2026-10-20',rows:[{no:1,date:'2026-10-20',direction:'จุดแวะ 1',leader:'มาลี',phone:'081',pax:2,method:'รถตู้',from:'สนามบิน',to:'ซาบีน่า',amount:850}],summary:{jobs:1,pax:2,amount:850}});`,context);
  assert.match(context.html,/reference-report-landscape reference-van-work-report reference-van-driver-slip/);
  assert.match(context.html,/สนามบิน<\/span> <b aria-hidden="true">→<\/b> <span>ซาบีน่า/);
  for(const label of ["วันที่","ชื่อคนขับ","คันที่","รอบที่","ประเภทรถ","ทะเบียนรถ","ผู้โดยสาร","จาก → ไป"])assert.ok(context.html.includes(label));
  assert.doesNotMatch(context.html,/จำนวนรถ|ค่ารถรวม|วิธีเดินทาง|850\.00/);
  assert.match(context.html,/ชื่อคนขับ<\/b><span class="reference-van-handwrite-dots">\.{10,}/);
  assert.equal((context.html.match(/<thead><tr>(.*?)<\/tr><\/thead>/)||[])[1]?.match(/<th>/g)?.length,8);
  assert.match(css,/\.reference-van-driver-slip \.reference-report-header\{display:grid;grid-template-columns:minmax\(0,1fr\) minmax\(0,100mm\)/);
  assert.match(css,/\.reference-van-driver-slip \.reference-van-work-table\{font-size:13pt\}/);
  assert.match(context.html,/ใบรับ/);assert.match(context.html,/ใบกลับ/);
  assert.equal((context.html.match(/class="reference-total-row"/g)||[]).length,2);
});
test("Register travel lines honor Master Data visibility, including historical method names",()=>{
  const app=fs.readFileSync(path.join(root,"js","app.js"),"utf8"),source=app.slice(app.indexOf("function transportationConfiguration"),app.indexOf("function accommodationConfiguration"));
  const context={master:{transportationMethods:[{method_id:"bus",method_name:"รถบัส",show_register:false,show_van_receipt:true},{method_id:"van",method_name:"รถตู้",show_register:false,show_van_receipt:true}]},documentVisibilityField:profile=>profile.field};
  require("node:vm").runInNewContext(`${source}\nresult=[transportationVisibleOnDocument({transportationMethod:" รถบัส "},{},{field:"show_register"}),transportationVisibleOnDocument({transportationMethod:"van"},{},{field:"show_register"}),transportationVisibleOnDocument({transportationMethod:"รถตู้เก่า"},{},{field:"show_register"}),transportationVisibleOnDocument({transportationMethod:"รถบัส"},{},{field:"show_van_receipt"})]`,context);
  assert.deepEqual([...context.result],[false,false,false,true]);
});
test("printable reports keep the company in the top-right and repeat table headings across pages",()=>{
  const css=fs.readFileSync(path.join(root,"css","style.css"),"utf8");
  const app=fs.readFileSync(path.join(root,"js","app.js"),"utf8");
  assert.match(css,/@page report\{size:A4 landscape/);
  assert.match(css,/@page report-portrait\{size:A4 portrait/);
  assert.match(css,/\.reference-report-portrait\{page:report-portrait/);
  assert.match(css,/\.report-insurance\{page:report-portrait/);
  assert.match(css,/\.report-paper \.report-header\{display:grid;grid-template-columns:minmax\(0,1fr\) minmax\(0,90mm\)/);
  assert.match(css,/\.reference-report \.reference-report-header\{display:grid;grid-template-columns:minmax\(0,1fr\) minmax\(0,95mm\)/);
  assert.match(css,/\.reference-report \.reference-report-company\{align-items:flex-end;text-align:right/);
  assert.match(css,/\.report-paper \.reference-table[^\n]*\{break-inside:auto!important/);
  assert.match(css,/\.report-paper \.reference-table thead[^\n]*\{display:table-header-group\}/);
  assert.match(css,/\.report-paper \.reference-table tr[^\n]*\{break-inside:avoid/);
  assert.match(css,/\.report-paper \.table-scroll\{overflow:visible\}/);
  assert.match(app,/report\.type==="tent_fee_reference"\?html\.replace\("reference-report-portrait","reference-report-landscape reference-tent-fee-report"\)/);
});
test("songthaew report prints BKS and Lignite routes separately on landscape A4",()=>{
  const app=fs.readFileSync(path.join(root,"js","app.js"),"utf8");
  const source=app.slice(app.indexOf("function vanWorkOrderReferenceHtml"),app.indexOf("const referencePrintReportHtmlBeforeTemplateReports"));
  const context={referenceReportHeader:report=>`<header>${report.title}</header>`,referenceReportNotes:()=>"",referenceReportDate:value=>value,escapeHtml:value=>String(value),money:value=>Number(value||0).toFixed(2)};
  require("node:vm").runInNewContext(`${source}\nhtml=vanWorkOrderReferenceHtml({type:'songthaew_work_order_reference',rows:[{no:1,date:'2026-10-20',direction:'ขาไป',leader:'มาลี',phone:'081',pax:2,vehicles:1,method:'รับลิกไนท์',from:'บขส.',to:'ซาบีน่า',amount:300}],summary:{jobs:1,pax:2,vehicles:1,amount:300}});`,context);
  assert.match(context.html,/reference-report-landscape reference-van-work-report/);
  assert.match(context.html,/บขส\.<\/span> <b aria-hidden="true">→<\/b> <span>ซาบีน่า/);
  for(const label of ["ใบรับ","ใบกลับ","ชื่อคนขับ","คันที่","รอบที่","ประเภทรถ","ทะเบียนรถ"])assert.ok(context.html.includes(label));
  assert.doesNotMatch(context.html,/จำนวนรถ|ค่ารถรวม|วิธีเดินทาง|300\.00/);
  assert.equal((context.html.match(/class="reference-total-row"/g)||[]).length,2);
});
test("front charge print report keeps template columns and handwritten crew fields on A4",()=>{
  const app=fs.readFileSync(path.join(root,"js","app.js"),"utf8"),css=fs.readFileSync(path.join(root,"css","style.css"),"utf8"),route=fs.readFileSync(path.resolve(root,"../backend/src/routes/reports.js"),"utf8");
  const source=app.slice(app.indexOf("function frontChargeReportHtml"),app.indexOf("function equipmentReportHtml"));
  const context={getCompanySettings:()=>({company_name:"Sabina Tour"}),referenceReportDate:value=>value,escapeHtml:value=>String(value)};
  require("node:vm").runInNewContext(`${source}\nhtml=frontChargeReportHtml({date:'2026-10-20',title:'ใบหน้าชาร์จ',rows:[{bookingNo:1,bookingPeople:3,isFirstGroup:true,travelDate:'2026-10-20',returnDate:'2026-10-22',leader:'มาลี',phone:'081',people:2,adult:1,child:1,infant:0,foc:0,program:'3D2N',island:'อ่าวไม้งาม',accommodation:'เต็นท์ใหญ่',transportation:'รถยนต์ส่วนตัว',agent:'Agent',note:''},{bookingNo:1,bookingPeople:3,isFirstGroup:false,travelDate:'2026-10-20',returnDate:'2026-10-23',leader:'มาลี',phone:'081',people:1,adult:1,child:0,infant:0,foc:0,program:'3D2N',island:'อ่าวไม้งาม',accommodation:'เต็นท์ใหญ่',transportation:'สนามบินภูเก็ต',agent:'Agent',note:''}],totals:{people:3,adult:2,child:1,infant:0,foc:0},summary:{bookings:1}});`,context);
  for(const label of ["พนักงานหน้าท่า","กัปตัน","เด็กเรือ","ไกด์/พนักงานประจำเรือ","ชื่อเรือ","ลำดับ","วันไป","วันกลับ","เด็กทารก","เกาะ","ที่พัก","การเดินทาง","Agent"] )assert.ok(context.html.includes(label));
  assert.equal((context.html.match(/<col>/g)||[]).length,16);assert.match(context.html,/front-charge-info-row/);assert.match(context.html,/front-charge-write-line/);
  assert.equal((context.html.match(/rowspan="2"/g)||[]).length,9);assert.equal((context.html.match(/มาลี/g)||[]).length,1);assert.equal((context.html.match(/อ่าวไม้งาม/g)||[]).length,1);
  assert.match(context.html,/รถยนต์ส่วนตัว<small>2 คน<\/small>/);assert.match(context.html,/สนามบินภูเก็ต<small>1 คน<\/small>/);
  assert.match(context.html,/front-charge-total-pax">3<\/td>/);assert.match(context.html,/รวม 1 Booking/);
  assert.match(context.html,/report-daily-landscape front-charge-report/);assert.match(css,/@page report\{size:A4 landscape/);
  assert.match(context.html,/รถยนต์ส่วนตัว/);assert.doesNotMatch(context.html,/สถานที่พัก|ประเภทที่พัก/);assert.match(context.html,/front-charge-total-row/);
  assert.match(css,/\.front-charge-table \.front-charge-booking-cell\{[^}]*background:#fff/);assert.doesNotMatch(css,/\.front-charge-table tbody tr:nth-child\(even\)/);
  const tableBody=context.html.slice(context.html.indexOf('<tbody class="front-charge-booking-group">'));
  assert.doesNotMatch(tableBody,/front-charge-missing|\.{8,}/);
  assert.match(app,/singleDate=dailySummary\|\|\["front_charge"/);assert.match(app,/if\(type==="front_charge"\).*frontChargeReportHtml/);assert.match(app,/option\[value="front_charge"\]/);assert.match(route,/front_charge:dailyPermissions/);
});
test("tour expense report replaces accommodation columns with program breakdowns on landscape A4",()=>{
  const app=fs.readFileSync(path.join(root,"js","app.js"),"utf8"),css=fs.readFileSync(path.join(root,"css","style.css"),"utf8"),source=app.split("\n").find(line=>line.startsWith("function referencePrintReportHtml"));
  const context={referenceReportHeader:()=>"<header>Sabina</header>",referenceReportNotes:()=>"",referenceReportDate:value=>value,money:value=>Number(value||0).toFixed(2)};
  require("node:vm").runInNewContext(`${source}\nhtml=referencePrintReportHtml({type:'tour_expense_reference',rows:[{date:'2026-10-20',oneDayCash:1200,dayTripOvernightTransfer:2400,totalRevenue:3600}],totals:{oneDayCash:1200,dayTripOvernightTransfer:2400,totalRevenue:3600},accountNames:[]});`,context);
  assert.match(context.html,/reference-report-landscape reference-tour-report/);
  for(const label of ["One Day Trip สด","One Day Trip โอน","Day Trip Overnight สด","Day Trip Overnight โอน"])assert.ok(context.html.includes(label));
  assert.doesNotMatch(context.html,/ที่พัก สด|ที่พัก โอน/);
  assert.match(context.html,/1,200\.00|1200\.00/);assert.match(context.html,/2,400\.00|2400\.00/);
  assert.match(css,/@page report\{size:A4 landscape/);assert.match(css,/reference-tour-report \.reference-tour-table\{break-inside:auto/);
});
test("payment account choices persist and equipment is available for every program",()=>{
  const app=fs.readFileSync(path.join(root,"js","app.js"),"utf8");
  assert.doesNotMatch(app,/programId!==["']boat_ticket["']/);
  assert.doesNotMatch(app,/id!==["']boat_ticket["'][^;]+selected=false/);
  assert.match(app,/function ensurePaymentMethod\(id\).*bookingDefaultPaymentMethod\(["']general["']\)/);
  assert.match(app,/find\(item=>item\.selected&&item\.paymentMethod\)/);
  assert.match(app,/bookingGroupPaymentSelection\.equipment\|\|bookingDefaultPaymentMethod\(["']equipment["']\)/);
  assert.match(app,/\["transportationPaymentMethod","returnTransportationPaymentMethod"\]\.includes\(field\).*return/);
  assert.match(app,/else if\(!person\[paymentField\]\)person\[paymentField\]=bookingDefaultPaymentMethod/);
  assert.match(app,/\(บัญชีเดิม\)/);
});
test("equipment additions follow the latest selected group channel and require normal Booking save",()=>{
  const app=fs.readFileSync(path.join(root,"js","app.js"),"utf8"),source=app.slice(app.indexOf("function setEquipmentPaymentMethod"),app.indexOf("function setIslandPaymentMethod"));
  const context={passengers:[{preAddOns:[{selected:true,paymentMethod:"เงินสด"},{selected:false,paymentMethod:"ลัดดาวรรณ์"}]}],bookingGroupPaymentSelection:{equipment:"เงินสด"},bookingDefaultPaymentMethod:()=>"ลัดดาวรรณ์",refreshSummary:()=>{},alert:()=>{throw Error("unexpected alert")}};
  require("node:vm").runInNewContext(`${source}\nsetEquipmentSelected(0,1,true,{checked:true});`,context);
  assert.equal(context.passengers[0].preAddOns[1].paymentMethod,"เงินสด");
  assert.equal(context.passengers[0].preAddOns[1].selected,true);
  assert.match(app,/setEquipmentSelected\(\$\{pi\},\$\{ai\},this\.checked,this\)/);
  assert.doesNotMatch(source,/API\.|fetch\(/);
});
test("equipment with mixed historical channels does not silently overwrite without a choice",()=>{
  const app=fs.readFileSync(path.join(root,"js","app.js"),"utf8"),source=app.slice(app.indexOf("function setEquipmentPaymentMethod"),app.indexOf("function setIslandPaymentMethod")),presentation=app.slice(app.indexOf("function equipmentPaymentPresentation"),app.indexOf("function ensurePaymentMethod"));
  const context={passengers:[{preAddOns:[{selected:true,paymentMethod:"เงินสด"},{selected:true,paymentMethod:"ลัดดาวรรณ์"},{selected:false,paymentMethod:"นฤมล"}]}],bookingGroupPaymentSelection:{equipment:"เงินสด"},checkbox:{checked:true},bookingDefaultPaymentMethod:()=>"ลัดดาวรรณ์",bookingPaymentOptions:v=>`[${v}]`,escapeHtml:v=>v,refreshSummary:()=>{},alert:m=>{context.message=m}};
  require("node:vm").runInNewContext(`${source}\n${presentation}\nheader=groupPaymentHeader('อุปกรณ์','equipment','เงินสด','setEquipmentPaymentMethod');setEquipmentSelected(0,2,true,checkbox);`,context);
  assert.match(context.header,/หลายช่องทาง/);assert.equal(context.checkbox.checked,false);assert.equal(context.passengers[0].preAddOns[2].selected,false);
  assert.deepEqual(context.passengers[0].preAddOns.map(row=>row.paymentMethod),["เงินสด","ลัดดาวรรณ์","นฤมล"]);
  require("node:vm").runInNewContext(`setEquipmentPaymentMethod('เงินสด');`,context);
  assert.deepEqual(context.passengers[0].preAddOns.map(row=>row.paymentMethod),["เงินสด","เงินสด","เงินสด"]);
});
test("payment masters drive receipt accounts and booking totals use one source",()=>{
  const html=fs.readFileSync(path.join(root,"index.html"),"utf8"),app=fs.readFileSync(path.join(root,"js","app.js"),"utf8"),route=fs.readFileSync(path.resolve(root,"../backend/src/routes/masterDataPro.js"),"utf8"),sql=fs.readFileSync(path.resolve(root,"../database/migrations/20260818_024_payment_method_receipt_settings.sql"),"utf8");
  for(const id of ["mdpPaymentSettings","mdpPaymentType","mdpShowOnMoneyReceipt"])assert.match(html,new RegExp(`id=["']${id}["']`));assert.match(route,/payload\.payment_type/);assert.match(route,/payload\.show_on_money_receipt/);assert.match(sql,/payment_type text not null default 'transfer'/);assert.match(sql,/show_on_money_receipt boolean not null default true/);
  assert.match(app,/function documentFinancialSummary/);assert.match(app,/<span>ยอดรวม<\/span>/);assert.doesNotMatch(app,/รายการในเอกสาร/);assert.match(app,/ยอดสุทธิ/);assert.match(app,/documentGroupedItems\(booking,profile\)\.reduce/);assert.match(app,/function moneyReceiptAllocationTable\(booking,documentTotal\)/);assert.match(app,/paymentTypeLabel/);assert.match(app,/documentGroupedItemsWithoutTentRefund/);
  assert.match(html,/id="paymentBreakdownEditor"/);assert.match(app,/paymentBreakdown=structuredClone/);assert.match(app,/paymentBreakdownSum/);assert.match(app,/ยอดแบ่งบัญชีแถว/);
});
test('van work order creates inbound and return sheets for each driver and unassigned',()=>{
  const app=fs.readFileSync(path.join(root,'js','app.js'),'utf8'),source=app.slice(app.indexOf('function vanWorkOrderReferenceHtml'),app.indexOf('const referencePrintReportHtmlBeforeTemplateReports'));
  const context={escapeHtml:String,referenceReportDate:String,referenceReportHeader:r=>`<h1>${r.title}</h1>`,money:String};
  vm.runInNewContext(`${source};html=vanWorkOrderReferenceHtml({type:'van_work_order_reference',date:'2026-12-01',rows:[{driver:'เอ',phase:'outbound',leader:'หนึ่ง'},{driver:'บี',phase:'return',leader:'สอง'},{driver:'',phase:'outbound',leader:'สาม'}]})`,context);
  assert.equal((context.html.match(/reference-van-driver-slip/g)||[]).length,6);
  assert.match(context.html,/ยังไม่ระบุคนขับ/);assert.match(context.html,/>เอ</);assert.match(context.html,/>บี</);
});
test("booking summary stores primary and secondary notes without changing legacy accounting",()=>{
  const html=fs.readFileSync(path.join(root,"index.html"),"utf8"),app=fs.readFileSync(path.join(root,"js","app.js"),"utf8");
  const summary=html.indexOf('id="summary"'),payment=html.indexOf('class="booking-payment-panel"'),save=html.indexOf('id="saveNewBtn"');
  assert.ok(summary<payment&&payment<save);
  for(const id of ["paymentMethod","primaryPaymentAmount","secondaryPaymentMethod","secondaryPaymentAmount","depositAmount","depositPaymentMethod","creditAmount","creditPaymentMethod"])assert.match(html,new RegExp(`id="${id}"`));
  assert.doesNotMatch(html,/id="paymentOutstandingAmount"/);
  const helper=app.slice(app.indexOf("function bookingPaymentAmount"),app.indexOf("const refreshSummaryBeforePaymentSplit"));
  const wrapper=app.slice(app.indexOf("const buildBookingBeforePaymentSplit"),app.indexOf("const validateBookingBeforePaymentSplit"));
  const values={paymentMethod:"โอนนฤมล",primaryPaymentAmount:"2000",secondaryPaymentMethod:"เงินสด",secondaryPaymentAmount:"2000"},original={deposit:{"โอนนฤมล":1000},credit:{},remaining:{"โอนนฤมล":4000}},context={document:{getElementById:()=>null},editingCode:'BK-TEST',val:id=>values[id]||"",structuredClone,booking:{paymentMethod:values.paymentMethod,depositAmount:1000,depositPaymentMethod:"โอนนฤมล",creditAmount:0,creditPaymentMethod:"",totalAmount:5000,passengers:[{program:{qty:1,price:5000}}],paymentBreakdown:original},result:null};
  vm.runInNewContext(`let paymentBreakdown={};function buildBooking(){return booking};${helper}${wrapper};result=buildBooking()`,context);
  assert.equal(context.result.paymentBreakdown.version,2);
  assert.equal(context.result.paymentBreakdown.deposit["โอนนฤมล"],1000);
  assert.equal(context.result.paymentBreakdown.remaining["โอนนฤมล"],4000);
  assert.equal(context.result.paymentBreakdown.primary.amount,2000);
  assert.equal(context.result.paymentBreakdown.secondary.method,"เงินสด");
  assert.equal(context.result.paymentBreakdown.secondary.amount,2000);
  assert.equal("unpaid" in context.result.paymentBreakdown,false);
  const withCredit={...context.booking,creditAmount:500,creditPaymentMethod:"เงินสด",paymentBreakdown:{deposit:{"โอนนฤมล":1000},credit:{"เงินสด":500},remaining:{"โอนนฤมล":3500}}};
  const creditContext={document:{getElementById:()=>null},editingCode:'BK-TEST',val:id=>values[id]||"",structuredClone,booking:withCredit,result:null};
  vm.runInNewContext(`let paymentBreakdown={};function buildBooking(){return booking};${helper}${wrapper};result=buildBooking()`,creditContext);
  assert.equal(creditContext.result.depositPaymentMethod,"โอนนฤมล");assert.equal(creditContext.result.creditPaymentMethod,"เงินสด");
  assert.equal(creditContext.result.paymentBreakdown.deposit["โอนนฤมล"],1000);assert.equal(creditContext.result.paymentBreakdown.credit["เงินสด"],500);
  const loader=app.slice(app.indexOf("const loadBookingToFormBeforePaymentSplit"),app.indexOf("const buildBookingBeforePaymentSplit"));
  const fields=Object.fromEntries(["legacyPaymentNotice","primaryPaymentAmount","secondaryPaymentMethod","secondaryPaymentAmount","paymentMethod","depositPaymentMethod","creditPaymentMethod"].map(id=>[id,{value:"",classList:{toggle(){}}}]));
  const loadContext={structuredClone,document:{getElementById:id=>fields[id]},setSelectValueWithHistory:(id,value)=>{fields[id].value=value},refreshSummary(){},booking:context.result};
  vm.runInNewContext(`let paymentBreakdown={};${helper}function loadBookingToForm(){}${loader};loadBookingToForm(booking)`,loadContext);
  assert.equal(fields.primaryPaymentAmount.value,2000);
  assert.equal(fields.secondaryPaymentMethod.value,"เงินสด");
  assert.equal(fields.secondaryPaymentAmount.value,2000);
  const oldBooking={...context.booking,paymentMethod:"โอนนฤมล",paymentBreakdown:{deposit:{},credit:{},remaining:{"โอนรุ่งฤดี":4000}}};
  const oldFields=Object.fromEntries(["legacyPaymentNotice","primaryPaymentAmount","secondaryPaymentMethod","secondaryPaymentAmount","paymentMethod","depositPaymentMethod","creditPaymentMethod"].map(id=>[id,{value:"",classList:{toggle(){}}}]));
  const oldLoadContext={structuredClone,document:{getElementById:id=>oldFields[id]},setSelectValueWithHistory:(id,value)=>{oldFields[id].value=value},refreshSummary(){},booking:oldBooking};
  vm.runInNewContext(`let paymentBreakdown={};${helper}function loadBookingToForm(){}${loader};loadBookingToForm(booking)`,oldLoadContext);
  assert.equal(oldFields.paymentMethod.value,"โอนนฤมล");
  assert.equal(oldFields.primaryPaymentAmount.value,0);
  assert.equal(oldFields.secondaryPaymentMethod.value,"");
  const historic={...oldBooking,depositPaymentMethod:"",creditAmount:500,creditPaymentMethod:"",paymentBreakdown:{deposit:{"โอนนฤมล":1000},credit:{"โอนรุ่งฤดี":500},remaining:{"โอนนฤมล":3500}}};
  const historicFields=Object.fromEntries(["legacyPaymentNotice","primaryPaymentAmount","secondaryPaymentMethod","secondaryPaymentAmount","paymentMethod","depositPaymentMethod","creditPaymentMethod"].map(id=>[id,{value:"",classList:{toggle(){}}}]));
  vm.runInNewContext(`let paymentBreakdown={};${helper}function loadBookingToForm(){}${loader};loadBookingToForm(booking)`,{structuredClone,document:{getElementById:id=>historicFields[id]},setSelectValueWithHistory:(id,value)=>{historicFields[id].value=value},refreshSummary(){},booking:historic});
  assert.equal(historicFields.depositPaymentMethod.value,"โอนนฤมล");assert.equal(historicFields.creditPaymentMethod.value,"โอนรุ่งฤดี");
  const paidBooking={...context.booking,depositAmount:0,depositPaymentMethod:"",totalAmount:3000,passengers:[{program:{qty:1,price:3000}}],paymentBreakdown:{deposit:{},credit:{},remaining:{"โอนนฤมล":3000}}};
  const paidFields=Object.fromEntries(["legacyPaymentNotice","primaryPaymentAmount","secondaryPaymentMethod","secondaryPaymentAmount","paymentMethod","depositPaymentMethod","creditPaymentMethod"].map(id=>[id,{value:"",classList:{toggle(){}}}]));
  const paidLoadContext={structuredClone,document:{getElementById:id=>paidFields[id]},setSelectValueWithHistory:(id,value)=>{paidFields[id].value=value},refreshSummary(){},booking:paidBooking};
  vm.runInNewContext(`let paymentBreakdown={};${helper}function loadBookingToForm(){}${loader};loadBookingToForm(booking)`,paidLoadContext);
  assert.equal(paidFields.paymentMethod.value,"โอนนฤมล");
  assert.equal(paidFields.primaryPaymentAmount.value,3000);
  const mixedBooking={...paidBooking,totalAmount:6000,depositAmount:1000,passengers:[{program:{qty:1,price:4000}}],paymentBreakdown:{remaining:{"โอนนฤมล":5000}}};
  const mixedContext={booking:mixedBooking,result:null};
  vm.runInNewContext(`${helper};result=bookingLegacyPrimaryAmount(booking,"โอนนฤมล")`,mixedContext);
  assert.equal(mixedContext.result,3000);
  const noBreakdownContext={booking:{...paidBooking,paymentBreakdown:{}},result:null};
  vm.runInNewContext(`${helper};result=bookingLegacyPrimaryAmount(booking,"โอนนฤมล")`,noBreakdownContext);
  assert.equal(noBreakdownContext.result,3000);
  const legacyValues={...values,primaryPaymentAmount:"4000",secondaryPaymentAmount:"0",secondaryPaymentMethod:""},legacyBooking={...context.booking,paymentBreakdown:structuredClone(original)},legacyContext={editingCode:'BK-TEST',val:id=>legacyValues[id]||"",structuredClone,booking:legacyBooking,result:null};
  vm.runInNewContext(`let paymentBreakdown={};function buildBooking(){return booking};${helper}${wrapper};bookingPaymentLegacyMode=true;bookingPaymentLegacySnapshot={paymentMethod:booking.paymentMethod,depositAmount:1000,depositPaymentMethod:booking.depositPaymentMethod,creditAmount:0,creditPaymentMethod:"",totalAmount:5000,programTotal:5000,primaryAmount:4000,paymentBreakdown:structuredClone(booking.paymentBreakdown)};result=buildBooking()`,legacyContext);
  assert.equal(legacyContext.result.paymentBreakdown.version,undefined);
  assert.equal(legacyContext.result.paymentBreakdown.remaining["โอนนฤมล"],4000);
  legacyValues.primaryPaymentAmount="2500";
  const editedContext={...legacyContext,result:null};
  vm.runInNewContext(`let paymentBreakdown={};function buildBooking(){return booking};${helper}${wrapper};bookingPaymentLegacyMode=true;bookingPaymentLegacySnapshot={paymentMethod:booking.paymentMethod,depositAmount:1000,depositPaymentMethod:booking.depositPaymentMethod,creditAmount:0,creditPaymentMethod:"",totalAmount:5000,programTotal:5000,primaryAmount:4000,paymentBreakdown:structuredClone(booking.paymentBreakdown)};result=buildBooking()`,editedContext);
  assert.equal(editedContext.result.paymentBreakdown.version,2);
  assert.equal(editedContext.result.paymentBreakdown.primary.amount,2500);
  assert.doesNotMatch(app,/bookingPaymentUnallocated|unallocatedRemaining|ยอดยังไม่รับจริง/);
});
test("payment summary keeps legacy deposit and credit rows with their channels",()=>{
  const app=fs.readFileSync(path.join(root,"js","app.js"),"utf8"),html=fs.readFileSync(path.join(root,"index.html"),"utf8"),wrapper=app.slice(app.indexOf("const refreshSummaryBeforePaymentSplit"),app.indexOf("const startNewBookingBeforePaymentSplit"));
  assert.match(html,/id="depositPaymentMethod" onchange="refreshSummary\(\)"/);assert.match(html,/id="creditPaymentMethod" onchange="refreshSummary\(\)"/);
  const lines=["มัดจำ","ขายเชื่อ","คงเหลือหลังมัดจำ/ขายเชื่อ"].map(label=>({span:{textContent:label},removed:false,querySelector(){return this.span},remove(){this.removed=true}}));
  const context={refreshSummary(){},document:{getElementById:()=>({querySelectorAll:()=>lines})},val:id=>({depositPaymentMethod:"โอนนฤมล",creditPaymentMethod:"เงินสด"})[id]||""};
  vm.runInNewContext(`${wrapper};refreshSummary()`,context);
  assert.equal(lines[0].span.textContent,"มัดจำ (โอนนฤมล)");assert.equal(lines[1].span.textContent,"ขายเชื่อ (เงินสด)");
  assert.equal(lines[0].removed,false);assert.equal(lines[1].removed,false);assert.equal(lines[2].removed,true);
});

test("combined payment validation includes company accommodation and deducts deposit and credit",()=>{
  const app=fs.readFileSync(path.join(root,"js","app.js"),"utf8"),validation=app.slice(app.indexOf("const validateBookingBeforePaymentSplit"),app.indexOf("const validateBookingBeforeEquipmentPaymentConsistency"));
  const context={document:{getElementById:()=>({value:"0"})},bookingPaymentUnsupportedSplit:false,bookingProgramTotal:()=>4600,bookingAccommodationCharge:rows=>rows.filter(x=>x.accommodationBookedBy==='company').reduce((s,x)=>s+x.amount,0),bookingPaymentMoney:n=>Math.round(n*100)/100,money:n=>String(n),result:null};
  const booking={accommodations:[{accommodationBookedBy:'company',amount:3900},{accommodationBookedBy:'customer',amount:9000}],depositAmount:1000,creditAmount:0,paymentBreakdown:{version:2,allocationScope:'program_and_accommodation',primary:{method:'cash',amount:3000},secondary:{method:'bank',amount:4500}}};
  context.booking=booking;
  vm.runInNewContext(`function validateBooking(){return ''};${validation};result=validateBooking(booking)`,context);
  assert.equal(context.result,'');
  booking.paymentBreakdown.secondary.amount=5500;
  const overContext={...context,result:null};
  vm.runInNewContext(`function validateBooking(){return ''};${validation};result=validateBooking(booking)`,overContext);
  assert.match(overContext.result,/7500/);
});
test("refreshing Master Data does not erase an inactive historical payment selection",()=>{
  const app=fs.readFileSync(path.join(root,"js","app.js"),"utf8"),code=app.slice(app.indexOf("function fillMasterSelect"),app.indexOf("function populateBookingMasterSelects"));
  const select={value:"Old Cash",options:[],add(option){this.options.push(option)}};
  Object.defineProperty(select,"innerHTML",{set(value){this.options=[...value.matchAll(/<option value="([^"]*)"/g)].map(match=>({value:match[1]}));this.value=this.options[0]?.value||""}});
  const context={document:{getElementById:()=>select},Option:function(label,value){return{label,value}},escapeHtml:value=>value};
  vm.runInNewContext(`${code};fillMasterSelect("depositPaymentMethod",[{method_name:"Current"}],"method_id","method_name",{blank:true})`,context);
  assert.equal(select.value,"Old Cash");assert.ok(select.options.some(option=>option.value==="Old Cash"));
});
test("Booking List detail shows saved deposit and credit channels only with money permission",()=>{
  const app=fs.readFileSync(path.join(root,"js","app.js"),"utf8"),wrapper=app.slice(app.indexOf("selectBooking=function(booking){selectBookingBase(booking)"),app.indexOf("function syncBookingMainToLeader")),booking={boatTicketBookNo:"",boatTicketNo:"",depositAmount:1000,creditAmount:500,depositPaymentMethod:"Naruemon",creditPaymentMethod:"Cash",paymentBreakdown:{version:2,secondary:{method:"Rungreudee",amount:200}}};
  const html=[],context={selectBookingBase(){},document:{getElementById:()=>({insertAdjacentHTML(_place,text){html.push(text)}})},hasPermission:()=>true,money:value=>String(value),escapeHtml:value=>String(value),bookingSavedPaymentMethod:(row,kind)=>row[kind==="deposit"?"depositPaymentMethod":"creditPaymentMethod"]};
  vm.runInNewContext(`${wrapper};selectBooking(booking)`,{...context,booking});
  assert.match(html.join(""),/ช่องทางมัดจำ: Naruemon/);assert.match(html.join(""),/ช่องทางขายเชื่อ: Cash/);assert.match(html.join(""),/ช่องทางสำรอง: Rungreudee 200/);
  html.length=0;vm.runInNewContext(`${wrapper};selectBooking(booking)`,{...context,booking,hasPermission:()=>false});
  assert.doesNotMatch(html.join(""),/ช่องทางมัดจำ|ช่องทางขายเชื่อ|ช่องทางสำรอง/);
});
test("money receipt account table is capped to the items printed on that receipt",()=>{
  const app=fs.readFileSync(path.join(root,"js","app.js"),"utf8"),start=app.indexOf("function documentPaymentAmounts"),end=app.indexOf("function moneyReceiptAllocationTable"),context={result:null};
  vm.runInNewContext(`${app.slice(start,end)};result={amounts:documentPaymentAmounts({depositAmount:1000,creditAmount:0},5000),allocated:allocateReceiptRow([{method_name:"เงินสด"}],{"เงินสด":9500},4000,"เงินสด")}`,context);
  assert.equal(context.result.amounts.deposit,1000);assert.equal(context.result.amounts.remaining,4000);assert.equal(context.result.allocated["เงินสด"],4000);
  const table=app.slice(end,app.indexOf("function documentFinancialSummary"));assert.match(table,/amounts=documentPaymentAmounts\(booking,documentTotal\)/);assert.match(table,/allocateReceiptRow\(methods,breakdown\[key\]\|\|\{\},amount,selected\)/);assert.doesNotMatch(table,/Number\(breakdown\[key\]/);
});

test("money receipt uses primary, secondary and item accounts for new Bookings",()=>{
  const app=fs.readFileSync(path.join(root,"js","app.js"),"utf8"),start=app.indexOf("function receiptV2RemainingByMethod"),end=app.indexOf("function moneyReceiptAllocationTable"),context={result:null,documentProfiles:{MONEY_RECEIPT:{}},normalizeBookingAccommodations:()=>[],transportationVisibleOnDocument:()=>false,addonVisibleOnDocument:()=>true,equipmentBillableQty:item=>Number(item.qty||1)*Number(item.nights||1)};
  const booking={paymentMethod:"Naruemon",depositPaymentMethod:"Naruemon",depositAmount:1000,creditAmount:0,paymentBreakdown:{version:2,primary:{method:"Naruemon",amount:100},secondary:{method:"Cash",amount:1000}},passengers:[{program:{qty:1,price:4000},preAddOns:[{selected:true,qty:1,nights:1,price:200,paymentMethod:"Laddawan"}]}]};
  context.booking=booking;vm.runInNewContext(`${app.slice(start,end)};result=receiptV2RemainingByMethod(booking,{deposit:1000,credit:0})`,context);
  assert.equal(context.result.Cash,1000);assert.equal(context.result.Naruemon,2000);assert.equal(context.result.Laddawan,200);
  assert.equal(Object.values(context.result).reduce((sum,value)=>sum+value,0),3200);
  const view={...context,master:{paymentMethods:[{method_name:"Cash",payment_type:"cash"},{method_name:"Naruemon",payment_type:"transfer"},{method_name:"Laddawan",payment_type:"transfer"}]},bookingDefaultPaymentMethod:()=>"",bookingIsVanMethod:()=>false,bookingSavedPaymentMethod:(row,kind)=>row[kind==="deposit"?"depositPaymentMethod":"creditPaymentMethod"]||"",money:value=>String(value),escapeHtml:value=>String(value)};
  const from=app.indexOf("function paymentMethodMeta"),to=app.indexOf("function documentFinancialSummary");
  vm.runInNewContext(`${app.slice(from,to)};result=moneyReceiptAllocationTable(booking,4200)`,view);
  assert.match(view.result,/<tr><td>ยอดที่เหลือ<\/td><td class="num">1000<\/td><td class="num">2000<\/td><td class="num">200<\/td><\/tr>/);
  assert.match(view.result,/<tr><td>มัดจำ<\/td><td class="num"><\/td><td class="num">1000<\/td>/);
});

test("island order prints each selected island account without borrowing the main Booking account",()=>{
  const app=fs.readFileSync(path.join(root,"js","app.js"),"utf8"),from=app.indexOf("const renderIslandPurchaseOrderBeforeAccountFix"),to=app.indexOf("const renderReceiptBeforeIslandPurchaseOrder"),context={renderIslandPurchaseOrder:()=>'<table><tbody>old</tbody></table><span>รวมยอดสั่งซื้อ</span><b>old</b>',documentProfiles:{ISLAND_PURCHASE_ORDER:{}},addonVisibleOnDocument:item=>item.source==="island"&&item.name!=="hidden",bookingDefaultPaymentMethod:()=>"Island Default",escapeHtml:value=>String(value),money:value=>String(value),islandAddonDays:item=>Number(item.days??1),islandAddonBillableQty:item=>Number(item.days??1)*Number(item.qty??1),result:null};
  const booking={paymentMethod:"Main",passengers:[{islandAddOns:[{name:"Dive",days:3,qty:1,price:100,paymentMethod:"Island A"},{name:"Dive",qty:2,price:100,paymentMethod:"Island B"},{name:"hidden",qty:1,price:500,paymentMethod:"Island C"}]}]};
  context.booking=booking;vm.runInNewContext(`${app.slice(from,to)};result=renderIslandPurchaseOrder(booking)`,context);
  assert.match(context.result,/Island A/);assert.match(context.result,/Island B/);assert.doesNotMatch(context.result,/Island C|Main|hidden/);assert.match(context.result,/รวมยอดสั่งซื้อ<\/span><b>500 บาท/);
});

test("Register never prints a deposit larger than the items visible on that document",()=>{
  const app=fs.readFileSync(path.join(root,"js","app.js"),"utf8"),amounts=app.slice(app.indexOf("function documentPaymentAmounts"),app.indexOf("function allocateReceiptRow")),summary=app.slice(app.indexOf("function documentFinancialSummary"),app.indexOf("const renderReceiptWithFinancialSummary"));
  const context={documentProfiles:{REGISTER:{}},documentGroupedItems:()=>[{total:100}],money:value=>String(value),paymentTypeLabel:()=>"โอนธนาคาร",bookingSavedPaymentMethod:(row,kind)=>row[kind==="deposit"?"depositPaymentMethod":"creditPaymentMethod"]||"",escapeHtml:value=>String(value),booking:{depositAmount:500,creditAmount:0,depositPaymentMethod:"Bank"},result:null};
  vm.runInNewContext(`${amounts}${summary};result=documentFinancialSummary(booking,"REGISTER")`,context);
  assert.match(context.result,/ยอดรวม<\/span><b>100 บาท/);assert.match(context.result,/มัดจำ \(โอนธนาคาร\)<\/span><b>100 บาท/);assert.match(context.result,/ยอดสุทธิ<\/span><b>0 บาท/);
});

test("Register and money receipt replace the old total block instead of printing it twice",()=>{
  const app=fs.readFileSync(path.join(root,"js","app.js"),"utf8"),wrapper=app.slice(app.indexOf("const renderReceiptWithFinancialSummary"),app.indexOf("function renderIslandPurchaseOrder"));
  const original='<div class="document-total"><div class="document-total-row">old total</div></div><div class="document-note">note</div>';
  const context={renderReceipt:()=>original,documentFinancialSummary:()=>'<div class="document-total document-financial-summary">new total</div>'};
  vm.runInNewContext(`${wrapper};result=[renderReceipt({},"REGISTER"),renderReceipt({},"MONEY_RECEIPT"),renderReceipt({},"EQUIPMENT_RECEIPT")]`,context);
  for(const rendered of context.result.slice(0,2)){assert.doesNotMatch(rendered,/old total/);assert.equal((rendered.match(/new total/g)||[]).length,1);assert.match(rendered,/document-note/)}
  assert.equal(context.result[2],original);
});

test("package, boat-tent, expense and island-boat workflows are wired end to end",()=>{
  const html=fs.readFileSync(path.join(root,"index.html"),"utf8"),app=fs.readFileSync(path.join(root,"js","app.js"),"utf8"),api=fs.readFileSync(path.join(root,"js","api.js"),"utf8"),css=fs.readFileSync(path.join(root,"css","style.css"),"utf8"),reportRoute=fs.readFileSync(path.resolve(root,"../backend/src/routes/reports.js"),"utf8"),boatRoute=fs.readFileSync(path.resolve(root,"../backend/src/routes/islandBoatOperations.js"),"utf8"),masterRoute=fs.readFileSync(path.resolve(root,"../backend/src/routes/masterDataPro.js"),"utf8"),sql=fs.readFileSync(path.resolve(root,"../database/migrations/20260923_040_package_reports_and_island_boats.sql"),"utf8");
  for(const id of ["expensePage","expenseDate","islandBoatPage","islandBoatDate","islandBoatGroups","mdpPackageCostSettings"])assert.match(html,new RegExp(`id=["']${id}["']`));
  for(const type of ["package_cost_reference","boat_tent_reference"]){assert.ok(html.includes(type));assert.ok(app.includes(type));assert.ok(reportRoute.includes(type))}
  assert.match(html,/loadMasterDataPro\('package_cost_rates'\)/);assert.match(html,/loadMasterDataPro\('island_boat_duties'\)/);assert.match(app,/function packageCostReferenceHtml/);assert.match(app,/function boatTentReferenceHtml/);assert.match(app,/function loadIslandBoatOperations/);assert.match(api,/island-boat-operations/);assert.match(boatRoute,/manageIslandBoatOperations/);assert.match(masterRoute,/master_package_cost_rates/);assert.match(masterRoute,/master_island_boat_duties/);assert.match(css,/package-cost-table/);assert.match(css,/island-boat-group/);
  for(const field of ["master_package_cost_rates","master_island_boat_duties","island_boat_operation_batches","save_island_boat_operations","manageIslandBoatOperations"])assert.ok(sql.includes(field));
  assert.doesNotMatch(sql,/delete from|truncate/i);
  const printSection=html.slice(html.indexOf('id="printCenterPage"'),html.indexOf('id="expensePage"'));assert.doesNotMatch(printSection,/id="ceoExpenseEditor"/);
});
test("booking validation never checks stale hidden payment breakdown state",()=>{
  const app=fs.readFileSync(path.join(root,"js","app.js"),"utf8");
  assert.match(app,/paymentBreakdown=structuredClone\(booking\.paymentBreakdown\)/);
  const validator=app.slice(app.indexOf("const validateBookingBeforeBreakdown"),app.indexOf("const documentGroupedItemsWithoutTentRefund"));
  assert.match(validator,/Object\.values\(booking\.paymentBreakdown\?\.\[row\]/);
  assert.doesNotMatch(validator,/paymentBreakdownSum\(row\)/);
  assert.doesNotMatch(validator,/paymentBreakdownExpected\(row/);
});
test("active HTML does not contain known Thai mojibake markers",()=>{
  const html=fs.readFileSync(path.join(root,"index.html"),"utf8");
  for(const marker of ["เน€เธ","โฐ","เธเธฑ"])assert.equal(html.includes(marker),false);
});
test("service-role key is not present in frontend",()=>{
  const files=["index.html","js/api.js","js/app.js","js/financial.js","js/travelStops.js"].map(file=>fs.readFileSync(path.join(root,file),"utf8")).join("\n");
  assert.equal(files.includes("SUPABASE_SERVICE_ROLE_KEY"),false);
});
test("every HTML click handler has a loaded implementation",()=>{
  const html=fs.readFileSync(path.join(root,"index.html"),"utf8");
  const scripts=["js/api.js","js/smartPaste.js","js/csvImport.js","js/bookingListFilters.js","js/app.js","js/financial.js","js/travelStops.js","js/otherServices.js","js/vanDriverBooking.js"].map(file=>fs.readFileSync(path.join(root,file),"utf8")).join("\n");
  const handlers=[...html.matchAll(/onclick=["']([A-Za-z_$][\w$]*)\s*\(/g)].map(match=>match[1]);
  for(const name of new Set(handlers))assert.match(scripts,new RegExp(`(?:function\\s+${name}\\s*\\(|(?:const|let|var)\\s+${name}\\s*=|window\\.${name}\\s*=)`),`missing click handler ${name}`);
});
test("active scripts do not declare duplicate global functions or constants",()=>{
  const sources=["js/api.js","js/smartPaste.js","js/csvImport.js","js/bookingListFilters.js","js/app.js","js/financial.js","js/travelStops.js","js/vanDriverBooking.js"].map(file=>fs.readFileSync(path.join(root,file),"utf8"));
  const names=sources.flatMap(source=>[...source.matchAll(/^(?:async\s+)?function\s+([A-Za-z_$][\w$]*)|^(?:const|let|var)\s+([A-Za-z_$][\w$]*)/gm)].map(match=>match[1]||match[2]));
  const duplicates=names.filter((name,index)=>names.indexOf(name)!==index);
  assert.deepEqual([...new Set(duplicates)],[]);
});
test("authorized users have a searchable unified audit page",()=>{
  const html=fs.readFileSync(path.join(root,"index.html"),"utf8");
  const api=fs.readFileSync(path.join(root,"js","api.js"),"utf8");
  const app=fs.readFileSync(path.join(root,"js","app.js"),"utf8");
  for(const id of ["auditPage","auditFrom","auditTo","auditActor","auditAction","auditSource","auditSuccess","auditBookingCode","auditLogRoot"])assert.match(html,new RegExp(`id=["']${id}["']`));
  assert.match(html,/data-permission="viewAudit"/);
  assert.match(api,/audit-logs\/unified/);
  assert.match(app,/function loadAuditLogs/);
});
test("booking main contact and dates autofill the trip leader while individual dates remain editable",()=>{
  const app=fs.readFileSync(path.join(root,"js","app.js"),"utf8");
  assert.match(app,/function syncBookingMainToLeader/);
  for(const field of ["leaderTitle","leaderFirstName","leaderLastName","phone","travelDate","returnDate"])assert.match(app,new RegExp(`\\[?\\"${field}\\"`));
  assert.match(app,/syncBookingMainToLeader\(\{render:false,dates:false\}\)/);
});
test("booking search filters cached rows with debounce instead of fetching on every keystroke",()=>{
  const html=fs.readFileSync(path.join(root,"index.html"),"utf8"),app=fs.readFileSync(path.join(root,"js","app.js"),"utf8");
  assert.match(html,/id="blSearch" oninput="queueBookingListSearch\(\)"/);
  assert.doesNotMatch(html,/id="blSearch"[^>]+loadBookingList/);
  assert.match(html,/onclick="loadBookingList\(true\)"/);
  assert.match(app,/function queueBookingListSearch/);
  assert.match(app,/setTimeout\(renderBookingList,220\)/);
  assert.match(app,/async function ensureBookings/);
  assert.match(app,/Date\.now\(\)-bookingsLoadedAt<30_000/);
  assert.match(app,/rows\.slice\(0,200\)/);
  assert.match(app,/selectBookingByCode/);
});
test("print center shows determinate progress while a report is being generated",()=>{
  const html=fs.readFileSync(path.join(root,"index.html"),"utf8"),app=fs.readFileSync(path.join(root,"js","app.js"),"utf8"),css=fs.readFileSync(path.join(root,"css","style.css"),"utf8");
  for(const id of ["pcGenerateButton","pcProgress","pcProgressLabel","pcProgressPercent","pcProgressTrack","pcProgressBar"])assert.match(html,new RegExp(`id=["']${id}["']`));
  assert.match(html,/role="progressbar"/);
  for(const name of ["setPrintCenterProgress","beginPrintCenterProgress","finishPrintCenterProgress"])assert.match(app,new RegExp(`function ${name}`));
  assert.match(app,/button\.disabled=true/);
  assert.match(app,/finally\{await finishPrintCenterProgress\(reportCreated\)\}/);
  assert.match(css,/\.report-progress-track/);
});
