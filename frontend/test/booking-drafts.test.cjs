const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const source=fs.readFileSync(path.resolve(__dirname,'../js/bookingDrafts.js'),'utf8');

function setup(save){
  const data=new Map(),session=new Map(),events={},pageEvents={},alerts=[];
  const storage=map=>({get length(){return map.size},key:i=>[...map.keys()][i]??null,getItem:key=>map.get(key)??null,setItem:(key,value)=>map.set(key,String(value)),removeItem:key=>map.delete(key)});
  const element=()=>({className:'',textContent:'',children:[],classList:{toggle(){},add(){}},replaceChildren(){this.children=[]},append(...items){this.children.push(...items)},addEventListener(){},contains(){return false},querySelectorAll(){return []}});
  const page=element();page.addEventListener=(name,fn)=>{pageEvents[name]=fn};
  const nodes={bookingPage:page,bookingDraftList:element(),bookingDraftStatus:element(),bookingSaveStatus:element()};
  const state={fields:{leaderFirstName:'A'},passengers:[{firstName:'A'}],bookingAccommodations:[],paymentBreakdown:{},bookingGroupPaymentSelection:{},paymentScopeEdited:false,paymentScopeAtLoad:''};
  const context={document:{getElementById:id=>nodes[id]||null,createElement:element,activeElement:null},window:{addEventListener:(name,fn)=>{events[name]=fn}},localStorage:storage(data),sessionStorage:storage(session),crypto:{randomUUID:()=>'tab-1'},currentUser:{username:'staff'},editingCode:'BK1',pendingNewBookingCode:null,selectedBooking:{bookingCode:'BK1'},bookingPaymentLegacyMode:false,bookingPaymentLegacySnapshot:null,bookingPaymentScopeEdited:false,bookingPaymentScopeAtLoad:'',passengers:[],bookingAccommodations:[],paymentBreakdown:{},bookingGroupPaymentSelection:{},deploymentBookingState:()=>state,deploymentBookingSignature:()=>JSON.stringify(state),structuredClone,console,Date,Event,confirm:()=>true,alert:value=>alerts.push(value),setInterval:()=>{},setTimeout:()=>0,clearTimeout:()=>{},startNewBooking:()=>{},loadBookingToForm:()=>{},saveBooking:save||(()=>Promise.resolve(true)),updateBooking:save||(()=>Promise.resolve(true)),initData:async()=>{},API:{bookings:async()=>[]}};
  vm.createContext(context);vm.runInContext(source,context);context.loadBookingToForm({bookingCode:'BK1'});
  return {context,data,state,nodes,pageEvents,events,page,alerts};
}
test('draft is retained when save fails and is not reported as successful',async()=>{
  const {context,data,state,nodes}=setup(async()=>false);state.fields.leaderFirstName='แก้ไข';
  assert.equal(await context.updateBooking(),false);
  assert.equal(data.size,1);assert.equal(JSON.parse([...data.values()][0]).state.fields.leaderFirstName,'แก้ไข');
  assert.match(nodes.bookingSaveStatus.textContent,/ไม่สำเร็จ/);
});
test('draft is removed only after successful save',async()=>{
  const {context,data,state,nodes}=setup(async()=>true);state.fields.leaderFirstName='แก้ไข';
  assert.equal(await context.updateBooking(),true);assert.equal(data.size,0);
  assert.match(nodes.bookingSaveStatus.textContent,/สำเร็จ/);
});
test('pending save protects the editor and prevents opening another booking',async()=>{
  let finish;const {context,page,events}=setup(()=>new Promise(resolve=>{finish=resolve}));
  const pending=context.updateBooking();assert.equal(page.inert,true);
  assert.equal(context.loadBookingToForm({bookingCode:'BK2'}),false);
  let prevented=false;events.beforeunload({preventDefault(){prevented=true}});assert.equal(prevented,true);
  finish(true);await pending;assert.equal(page.inert,false);
});
test('a draft is not restored over a Booking changed by someone else',async()=>{
  const {context,state,nodes,events,alerts,data}=setup();state.fields.leaderFirstName='ฉบับร่าง';events.pagehide();
  context.API.bookings=async()=>[{bookingCode:'BK1',leaderFirstName:'เปลี่ยนโดยคนอื่น'}];
  await nodes.bookingDraftList.children[1].children[1].onclick();
  assert.match(alerts.at(-1),/อาจเปลี่ยน/);assert.equal(data.size,1);
});
