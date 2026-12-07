// Local recovery is deliberately separate from the authoritative Booking API.
(()=>{
  const prefix='sabinaBookingDraft:v1:',tabKey='sabinaBookingDraftTab:v1';
  let tab=sessionStorage.getItem(tabKey);
  if(!tab){tab=crypto.randomUUID();sessionStorage.setItem(tabKey,tab)}
  let baseline=null,baseBooking=null,activeKey=null,dirty=false,saving=false,restoring=false,noticeTimer=null;
  const page=()=>document.getElementById('bookingPage');
  const keyFor=code=>prefix+encodeURIComponent(currentUser.username)+':'+tab+':'+encodeURIComponent(code||'new');
  const signature=()=>deploymentBookingSignature();
  function setStatus(message,kind='pending'){
    const node=document.getElementById('bookingSaveStatus');if(!node)return;
    node.textContent=message;node.className='booking-save-status '+kind;
    clearTimeout(noticeTimer);if(kind==='success')noticeTimer=setTimeout(()=>node.classList.add('hidden'),7000);
  }
  function currentControl(){
    const el=document.activeElement,root=page();
    if(!root?.contains(el)||!el.matches('input,textarea,select')||el.type==='file'||el.type==='password')return null;
    const controls=[...root.querySelectorAll('input,textarea,select')];
    return {index:controls.indexOf(el),tag:el.tagName,type:el.type,id:el.id||'',change:el.getAttribute('onchange')||'',input:el.getAttribute('oninput')||'',value:el.value,checked:el.checked};
  }
  function restoreControl(control){
    if(!control)return;
    const el=control.id?document.getElementById(control.id):page()?.querySelectorAll('input,textarea,select')[control.index];
    if(!el||el.tagName!==control.tag||el.type!==control.type||el.type==='file'||(el.getAttribute('onchange')||'')!==control.change||(el.getAttribute('oninput')||'')!==control.input)return;
    if(el.value===control.value&&(!['checkbox','radio'].includes(el.type)||el.checked===control.checked))return;
    el.value=control.value;if(['checkbox','radio'].includes(el.type))el.checked=control.checked;
    el.dispatchEvent(new Event('change',{bubbles:true}));
  }
  function listDrafts(){
    if(!currentUser?.username)return [];
    const own=prefix+encodeURIComponent(currentUser.username)+':',items=[];
    for(let i=0;i<localStorage.length;i++){
      const key=localStorage.key(i);if(!key?.startsWith(own))continue;
      try{const draft=JSON.parse(localStorage.getItem(key));if(draft?.username===currentUser.username&&draft.state)items.push({key,draft})}catch{}
    }
    return items.sort((a,b)=>b.draft.savedAt-a.draft.savedAt);
  }
  function renderDrafts(){
    const node=document.getElementById('bookingDraftList');if(!node)return;
    const drafts=listDrafts();node.classList.toggle('hidden',!drafts.length);
    node.replaceChildren();if(!drafts.length)return;
    const heading=document.createElement('strong');heading.textContent='ฉบับร่างในเบราว์เซอร์นี้ (ยังไม่ใช่ข้อมูลที่บันทึกจริง)';node.append(heading);
    drafts.forEach(({key,draft})=>{
      const row=document.createElement('div');row.className='booking-draft-row';
      const label=document.createElement('span');const fields=draft.state.fields||{};
      label.textContent=`${draft.editingCode||'Booking ใหม่'} · ${[fields.leaderFirstName,fields.leaderLastName].filter(Boolean).join(' ')||'ยังไม่ระบุชื่อ'} · ${new Date(draft.savedAt).toLocaleString('th-TH')}`;
      const restore=document.createElement('button');restore.type='button';restore.className='btn soft';restore.textContent='เปิดฉบับร่าง';restore.onclick=()=>restoreDraft(key);
      const discard=document.createElement('button');discard.type='button';discard.className='btn soft';discard.textContent='ลบฉบับร่าง';discard.onclick=()=>{if(confirm('ลบฉบับร่างนี้ออกจากเบราว์เซอร์หรือไม่? ข้อมูล Booking ที่บันทึกจริงจะไม่ถูกลบ')){localStorage.removeItem(key);if(key===activeKey){activeKey=null;dirty=false;baseline=signature();document.getElementById('bookingDraftStatus').textContent='';}renderDrafts()}};
      row.append(label,restore,discard);node.append(row);
    });
  }
  function persist(){
    if(!currentUser?.username||baseline===null||restoring||saving)return false;
    let state;try{state=structuredClone(deploymentBookingState())}catch(error){console.error('Draft snapshot failed',error);return false}
    if(!dirty&&JSON.stringify(state)===baseline)return false;
    const key=activeKey||keyFor(editingCode||pendingNewBookingCode);
    const draft={username:currentUser.username,editingCode,pendingNewBookingCode,state,baseBooking,bookingPaymentLegacyMode,bookingPaymentLegacySnapshot:structuredClone(bookingPaymentLegacySnapshot),control:currentControl(),savedAt:Date.now()};
    try{
      localStorage.setItem(key,JSON.stringify(draft));activeKey=key;dirty=true;
      const status=document.getElementById('bookingDraftStatus');if(status)status.textContent='เก็บฉบับร่างในเบราว์เซอร์แล้ว · ยังไม่ได้บันทึก Booking จริง';
      renderDrafts();return true;
    }catch(error){console.error('Draft storage failed',error);const status=document.getElementById('bookingDraftStatus');if(status)status.textContent='ไม่สามารถเก็บฉบับร่างในเบราว์เซอร์ได้ กรุณาบันทึก Booking ก่อนออกจากหน้า';return false}
  }
  function resetBaseline(booking=null){baseline=signature();baseBooking=booking?JSON.stringify(booking):null;activeKey=null;dirty=false;const status=document.getElementById('bookingDraftStatus');if(status)status.textContent='';renderDrafts()}
  async function restoreDraft(key){
    if(saving)return alert('กรุณารอ Booking ที่กำลังบันทึกให้เสร็จก่อนเปิดฉบับร่าง');
    let draft;try{draft=JSON.parse(localStorage.getItem(key)||'null')}catch{return}
    if(!draft||draft.username!==currentUser?.username)return;
    persist();
    if(!confirm('เปิดฉบับร่างนี้หรือไม่? ฉบับร่างยังไม่ใช่ข้อมูลที่บันทึกจริง'))return;
    restoring=true;
    try{
      let saved=null;
      if(draft.editingCode){
        const rows=await API.bookings();saved=rows.find(row=>row.bookingCode===draft.editingCode);
        if(!saved)throw new Error('ไม่พบ Booking เดิม กรุณาติดต่อผู้ดูแล');
        if(!draft.baseBooking||JSON.stringify(saved)!==draft.baseBooking)throw new Error('Booking ในระบบอาจเปลี่ยนหลังจากสร้างฉบับร่าง เพื่อป้องกันข้อมูลทับกัน กรุณาติดต่อผู้ดูแลก่อนกู้คืน');
        if(loadBookingToForm(saved)===false)return;
      }else{
        if(draft.pendingNewBookingCode){const rows=await API.bookings();if(rows.some(row=>row.bookingCode===draft.pendingNewBookingCode))throw new Error(`อาจบันทึก Booking ${draft.pendingNewBookingCode} สำเร็จแล้ว กรุณาค้นหาใน Booking List และตรวจสอบก่อน ไม่ควรสร้างรายการซ้ำ`)}
        if(startNewBooking()===false)return;
      }
      const state=draft.state;
      for(const [id,value] of Object.entries(state.fields||{})){const el=document.getElementById(id);if(!el)continue;if(el.tagName==='SELECT'&&value&&![...el.options].some(option=>option.value===value))el.add(new Option(`${value} (รายการเดิม)`,value));el.value=value}
      passengers=structuredClone(state.passengers||[]);bookingAccommodations=structuredClone(state.bookingAccommodations||[]);paymentBreakdown=structuredClone(state.paymentBreakdown||{});bookingGroupPaymentSelection=structuredClone(state.bookingGroupPaymentSelection||{equipment:'',island:''});
      bookingPaymentLegacyMode=Boolean(draft.bookingPaymentLegacyMode);bookingPaymentLegacySnapshot=structuredClone(draft.bookingPaymentLegacySnapshot||null);pendingNewBookingCode=draft.pendingNewBookingCode||null;
      bookingPaymentScopeEdited=Boolean(state.paymentScopeEdited);bookingPaymentScopeAtLoad=state.paymentScopeAtLoad||'';
      window.vanDriverRestoreDraft?.(state.vanDriverDraft);window.creditSettlementRestoreDraft?.(state.creditSettlementDrafts||[]);window.otherServiceRestoreDraft?.(state.otherServiceDraft);
      updatePassengerCountInputs();renderPassengers();refreshSummary();renderPaymentBreakdownEditor();restoreControl(draft.control);
      activeKey=key;baseBooking=draft.baseBooking||null;dirty=true;showPage('bookingPage');
      document.getElementById('bookingDraftStatus').textContent='เปิดฉบับร่างแล้ว กรุณาตรวจข้อมูลและกดบันทึก Booking';
    }catch(error){alert('เปิดฉบับร่างไม่ได้: '+(error.message||'กรุณาลองใหม่'))}finally{restoring=false;renderDrafts()}
  }
  const previousNew=startNewBooking;
  startNewBooking=function(...args){if(saving){alert('Booking ก่อนหน้ากำลังบันทึก กรุณารอสักครู่ก่อนเปิด Booking ใหม่');return false}if(!restoring)persist();const result=previousNew(...args);if(result!==false&&!restoring)resetBaseline();return result};
  const previousLoad=loadBookingToForm;
  loadBookingToForm=function(booking,...args){if(saving){alert('Booking ก่อนหน้ากำลังบันทึก กรุณารอสักครู่ก่อนเปิด Booking อื่น');return false}if(!restoring)persist();const result=previousLoad(booking,...args);if(result!==false&&!restoring)resetBaseline(booking);return result};
  async function saveWithStatus(original,args){
    if(saving)return false;
    document.activeElement?.blur?.();if(!editingCode)pendingNewBookingCode??='BK'+Date.now();dirty=true;persist();const savedKey=activeKey;
    saving=true;page().inert=true;setStatus('กำลังตรวจสอบและบันทึก Booking… สามารถไปหน้าอื่นได้');
    let result=false;
    try{
      result=await original(...args);
      if(result){if(savedKey)localStorage.removeItem(savedKey);resetBaseline(selectedBooking);setStatus('บันทึก Booking '+(editingCode||'')+' สำเร็จแล้ว','success')}
      else setStatus('ยังบันทึก Booking ไม่สำเร็จ กรุณากลับไปตรวจข้อมูล ฉบับร่างยังอยู่','error');
      return result;
    }catch(error){setStatus('บันทึก Booking ไม่สำเร็จ ฉบับร่างยังอยู่ กรุณากลับไปตรวจข้อมูล','error');throw error}
    finally{saving=false;page().inert=false;renderDrafts()}
  }
  const previousSave=saveBooking;saveBooking=function(...args){return saveWithStatus(previousSave,args)};
  const previousUpdate=updateBooking;updateBooking=function(...args){return saveWithStatus(previousUpdate,args)};
  page()?.addEventListener('input',()=>{if(!restoring&&!saving){dirty=true;setTimeout(persist,0)}});
  page()?.addEventListener('change',()=>{if(!restoring&&!saving){dirty=true;setTimeout(persist,0)}});
  page()?.addEventListener('click',()=>{if(!restoring&&!saving)setTimeout(persist,0)});
  window.addEventListener('pagehide',persist);
  window.addEventListener('beforeunload',event=>{persist();if(saving){event.preventDefault();event.returnValue=''}});
  window.addEventListener('storage',event=>{if(event.key?.startsWith(prefix))renderDrafts()});
  setInterval(()=>{if(currentUser&&!saving&&!restoring)persist()},2000);
  const previousInit=initData;initData=async function(...args){const result=await previousInit(...args);renderDrafts();return result};
  renderDrafts();
})();
