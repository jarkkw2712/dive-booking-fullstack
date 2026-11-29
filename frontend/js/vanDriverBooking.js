/* Draft integration: load only with the van assignment migration and API. */
let vanAssignmentRevision=0,vanDrivers=[],vanDriversLoaded=false,vanDriversLoading=null;
window.vanDriverDraftSnapshot=()=>({revision:vanAssignmentRevision});
window.vanDriverRestoreDraft=draft=>{if(draft&&Number.isSafeInteger(draft.revision))vanAssignmentRevision=draft.revision};
for(const method of ['saveBooking','updateBooking']){const original=API[method];API[method]=async function(...args){const result=await original(...args);if(Number.isInteger(result?.vanAssignmentRevision))vanAssignmentRevision=result.vanAssignmentRevision;return result}}
async function loadVanDrivers(){
  if(vanDriversLoaded)return vanDrivers;
  if(!vanDriversLoading)vanDriversLoading=API.mdp('van_drivers').then(rows=>{vanDrivers=rows||[];vanDriversLoaded=true;return vanDrivers}).finally(()=>{vanDriversLoading=null});
  return vanDriversLoading;
}
function renderVanDriverSelectors(){
  if(!vanDriversLoaded)return;
  document.querySelectorAll('#passengerList .passenger-card').forEach((card,index)=>{
    const person=passengers[index];if(!person)return;
    for(const [direction,key,label] of [['outbound','_vanOutboundDriverId','คนขับรถตู้ขาไป'],['return','_vanReturnDriverId','คนขับรถตู้ขากลับ']]){
      const section=card.querySelector(`.passenger-travel-${direction} .travel-leg-footer`);if(!section)continue;
      let box=section.querySelector('.van-driver-field');if(!box){box=document.createElement('div');box.className='van-driver-field';section.appendChild(box)}
      box.innerHTML=`<label>${label}</label><select onchange="passengers[${index}].${key}=this.value"><option value="">ยังไม่ระบุคนขับ</option>${vanDrivers.filter(row=>row.active_flag!==false||row.driver_id===person[key]).map(row=>`<option value="${escapeHtml(row.driver_id)}" ${row.driver_id===person[key]?'selected':''}>${escapeHtml(row.driver_name)}</option>`).join('')}</select>`;
    }
  });
}
const applyGroupBookingUiBeforeVanDrivers=applyGroupBookingUiV2;
applyGroupBookingUiV2=function(){applyGroupBookingUiBeforeVanDrivers();renderVanDriverSelectors()};
const loadBookingBeforeVanDrivers=loadBookingToForm;
loadBookingToForm=function(booking){
  const result=loadBookingBeforeVanDrivers(booking);if(result===false)return false;
  vanAssignmentRevision=Number(booking.vanAssignmentRevision||0);
  for(const row of booking.vanAssignments||[]){const person=passengers[Number(row.passengerNo)-1];if(person&&['outbound','return'].includes(row.direction))person[row.direction==='outbound'?'_vanOutboundDriverId':'_vanReturnDriverId']=row.driverId}
  loadVanDrivers().then(()=>renderVanDriverSelectors()).catch(error=>alert(`โหลดรายชื่อคนขับไม่สำเร็จ: ${error.message}`));return result;
};
const startNewBookingBeforeVanDrivers=startNewBooking;
startNewBooking=function(){vanAssignmentRevision=0;startNewBookingBeforeVanDrivers();loadVanDrivers().then(()=>renderVanDriverSelectors()).catch(error=>alert(`โหลดรายชื่อคนขับไม่สำเร็จ: ${error.message}`))};
const buildBookingBeforeVanDrivers=buildBooking;
buildBooking=function(){const booking=buildBookingBeforeVanDrivers();booking.vanAssignmentRevision=vanAssignmentRevision;booking.vanAssignments=(booking.passengers||[]).flatMap((person,index)=>[['outbound',person._vanOutboundDriverId],['return',person._vanReturnDriverId]].filter(([,id])=>id).map(([direction,driverId])=>({passengerNo:index+1,direction,driverId})));return booking};

let vanDispatchBookings=[],vanDispatchDirty=new Set(),vanDispatchSaving=false;
function vanDispatchLegs(booking,isVan,from,to){return(booking.passengers||[]).flatMap((person,index)=>{
  const name=[person.title,person.firstName,person.lastName].filter(Boolean).join(' ')||'ยังไม่ระบุชื่อ';
  const candidates=[['outbound',person.transportationMethod||booking.transportationMethod,person.passengerTravelDate||booking.travelDate,'ขาไป'],['return',person.returnTransportationMethod,person.passengerReturnDate||booking.returnDate,'ขากลับ'],...(person.extraTransportStops||[]).map((stop,i)=>[booking.returnDate&&stop.date>=booking.returnDate?'return':'outbound',stop.method,stop.date,`จุดแวะ ${i+1}`])];
  return candidates.filter(([,method,date])=>isVan(method)&&date&&date>=from&&date<=to).map(([direction,method,date,label])=>({index,direction,method,date,name,label}));
})}
const showPageBeforeVanDispatch=showPage;
showPage=function(id){showPageBeforeVanDispatch(id);if(id==='vanAssignmentPage'&&hasPermission('editBooking')){const from=document.getElementById('vanAssignFrom'),to=document.getElementById('vanAssignTo');if(!from.value)from.value=dashboardLocalToday();if(!to.value)to.value=from.value;loadVanAssignmentPage()}};
async function loadVanAssignmentPage(){
  if(vanDispatchSaving)return;
  if(vanDispatchDirty.size&&!confirm('มีการแจกงานที่ยังไม่บันทึก ต้องการละทิ้งหรือไม่?'))return;
  const from=val('vanAssignFrom'),to=val('vanAssignTo');if(!from||!to||to<from)return alert('กรุณาเลือกช่วงวันที่ให้ถูกต้อง');
  const status=document.getElementById('vanAssignmentStatus');status.textContent='กำลังโหลดข้อมูล...';
  try{
    const [all,drivers,methods]=await Promise.all([API.bookings(),loadVanDrivers(),API.mdp('transportation_methods')]);
    const isVan=value=>{const method=(methods||[]).find(row=>row.method_id===value||row.method_name===value);return /รถตู้|\bvan\b/i.test(`${value||''} ${method?.method_id||''} ${method?.method_name||''}`)||/^(pv|van)/i.test(method?.method_id||'')};
    vanDispatchBookings=all.filter(booking=>booking.status!=='cancelled').map(booking=>({...booking,vanAssignments:(booking.vanAssignments||[]).map(row=>({...row})),_legs:vanDispatchLegs(booking,isVan,from,to)})).filter(booking=>booking._legs.length);
    vanDispatchDirty=new Set();renderVanAssignmentPage();status.textContent=`พบ ${vanDispatchBookings.length} Booking`;
  }catch(error){status.textContent=`โหลดข้อมูลไม่สำเร็จ: ${error.message}`}
}
function renderVanAssignmentPage(){
  const rows=vanDispatchBookings.flatMap((booking,bi)=>booking._legs.map(leg=>{const assignment=booking.vanAssignments.find(row=>Number(row.passengerNo)===leg.index+1&&row.direction===leg.direction),selected=assignment?.driverId||'';return `<tr><td>${escapeHtml(leg.date)}</td><td>${escapeHtml([booking.leaderTitle,booking.leaderFirstName,booking.leaderLastName].filter(Boolean).join(' '))}<br><small>${escapeHtml(booking.bookingCode)}</small></td><td>${escapeHtml(leg.name)}</td><td>${escapeHtml(leg.label)}</td><td>${escapeHtml(leg.method||'')}</td><td><select onchange="changeVanDispatch(${bi},${leg.index+1},'${leg.direction}',this.value)"><option value="">ยังไม่ระบุ</option>${vanDrivers.filter(row=>row.active_flag!==false||row.driver_id===selected).map(row=>`<option value="${escapeHtml(row.driver_id)}" ${row.driver_id===selected?'selected':''}>${escapeHtml(row.driver_name)}</option>`).join('')}</select></td></tr>`})).join('');
  document.getElementById('vanAssignmentRows').innerHTML=`<table class="data-table"><thead><tr><th>วันที่</th><th>หัวหน้าทริป</th><th>ผู้เดินทาง</th><th>ขา</th><th>การเดินทาง</th><th>คนขับ</th></tr></thead><tbody>${rows||'<tr><td colspan="6">ไม่มีงานรถตู้ในช่วงวันที่เลือก</td></tr>'}</tbody></table>`;
}
function changeVanDispatch(index,passengerNo,direction,driverId){if(vanDispatchSaving){renderVanAssignmentPage();return}const booking=vanDispatchBookings[index];booking.vanAssignments=booking.vanAssignments.filter(row=>Number(row.passengerNo)!==passengerNo||row.direction!==direction);if(driverId)booking.vanAssignments.push({passengerNo,direction,driverId});vanDispatchDirty.add(index);renderVanAssignmentPage()}
async function saveVanAssignmentPage(){
  if(vanDispatchSaving)return;
  const status=document.getElementById('vanAssignmentStatus');if(!vanDispatchDirty.size){status.textContent='ไม่มีรายการที่เปลี่ยนแปลง';return}status.textContent='กำลังบันทึก...';
  vanDispatchSaving=true;
  try{for(const index of [...vanDispatchDirty]){const booking=vanDispatchBookings[index];try{const result=await apiFetch(`/bookings/${encodeURIComponent(booking.bookingCode)}/van-assignments`,{method:'PUT',body:JSON.stringify({revision:booking.vanAssignmentRevision,assignments:booking.vanAssignments})});booking.vanAssignmentRevision=result.revision;vanDispatchDirty.delete(index)}catch(error){status.textContent=`บันทึก ${booking.bookingCode} ไม่สำเร็จ: ${error.message} (รายการอื่นที่บันทึกแล้วคงไว้)`;return}}
    status.textContent='บันทึกการแจกงานแล้ว';
  }finally{vanDispatchSaving=false}
}
