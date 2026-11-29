const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
test('loading drivers preserves existing travel controls and places a driver in each leg',()=>{
  const file=fs.readFileSync(path.join(__dirname,'../js/vanDriverBooking.js'),'utf8');
  assert.match(file,/\.passenger-travel-\$\{direction\} \.travel-leg-footer/);
  assert.match(file,/loadVanDrivers\(\)\.then\(\(\)=>renderVanDriverSelectors\(\)\)/);
  assert.doesNotMatch(file,/loadVanDrivers\(\)\.then\(\(\)=>renderPassengers\(\)\)/);
});
test('saving after a passenger reduction uses the retained passenger objects, not obsolete positions',()=>{
  const file=fs.readFileSync(path.join(__dirname,'../js/vanDriverBooking.js'),'utf8'),part=file.slice(file.indexOf('const buildBookingBeforeVanDrivers='),file.indexOf('\nlet vanDispatchBookings'));
  const context={passengers:[{_vanOutboundDriverId:'A'},{_vanReturnDriverId:'C'}],result:null};
  vm.runInNewContext(`let vanAssignmentRevision=7;function buildBooking(){return {passengers}};${part};result=buildBooking()`,context);
  assert.equal(context.result.vanAssignmentRevision,7);
  assert.equal(JSON.stringify(context.result.vanAssignments),JSON.stringify([{passengerNo:1,direction:'outbound',driverId:'A'},{passengerNo:2,direction:'return',driverId:'C'}]));
});
test('dispatch finds vans by actual leg date including stops',()=>{
  const file=fs.readFileSync(path.join(__dirname,'../js/vanDriverBooking.js'),'utf8'),part=file.slice(file.indexOf('function vanDispatchLegs('),file.indexOf('const showPageBeforeVanDispatch'));
  const context={result:null};
  vm.runInNewContext(`${part};result=vanDispatchLegs({travelDate:'2026-12-01',returnDate:'2026-12-05',passengers:[{firstName:'A',transportationMethod:'รถตู้',returnTransportationMethod:'รถตู้',extraTransportStops:[{method:'รถตู้',date:'2026-12-05'}]}]},value=>value==='รถตู้','2026-12-05','2026-12-05')`,context);
  assert.equal(context.result.length,2);assert.equal(context.result[0].direction,'return');assert.equal(context.result[1].label,'จุดแวะ 1');assert.equal(context.result[1].direction,'return');
});
test('dispatch sends only changed bookings and keeps failed changes pending',async()=>{
  const file=fs.readFileSync(path.join(__dirname,'../js/vanDriverBooking.js'),'utf8'),part=file.slice(file.indexOf('function changeVanDispatch('));
  const status={textContent:''},calls=[],context={document:{getElementById:()=>status},renderVanAssignmentPage(){},apiFetch:async(url,options)=>{calls.push([url,JSON.parse(options.body)]);if(url.includes('BAD'))throw Error('stale');return {revision:2}}};
  vm.runInNewContext(`let vanDispatchSaving=false,vanDispatchBookings=[{bookingCode:'GOOD',vanAssignmentRevision:1,vanAssignments:[]},{bookingCode:'BAD',vanAssignmentRevision:1,vanAssignments:[]}],vanDispatchDirty=new Set();${part};changeVanDispatch(0,1,'outbound','D');changeVanDispatch(1,1,'return','D');this.run=saveVanAssignmentPage;this.pending=()=>[...vanDispatchDirty]`,context);
  await context.run();assert.equal(calls.length,2);assert.equal(calls[0][1].revision,1);assert.deepEqual([...context.pending()],[1]);assert.match(status.textContent,/BAD/);
});
