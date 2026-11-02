const {JSDOM}=require('jsdom'),fs=require('node:fs'),assert=require('node:assert/strict');
(async()=>{
const dom=new JSDOM(fs.readFileSync('index.html','utf8'),{url:'https://timeline.test',runScripts:'outside-only'}),w=dom.window,d=w.document;
w.HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','');};
w.HTMLDialogElement.prototype.close=function(){this.removeAttribute('open');this.dispatchEvent(new w.Event('close'));};
let now=0,authCalls=0;w.performance.now=()=>now;
let events=[{id:'root',title:'Obdobje',start:'-500',end:'-400',notes:'',color:'blue',revision:'r1',parentId:null},{id:'child',title:'Bitka',start:'-450',end:'',notes:'Opis',color:'red',revision:'r2',parentId:'root'}],lastSaved;
w.TIMELINE_CONFIG={provider:'supabase',supabaseUrl:'https://test.invalid',publishableKey:'test-public'};
w.fetch=async(url,args)=>{const p=JSON.parse(args.body).payload;if(p.action==='auth')authCalls++;if(p.action==='save'){lastSaved=p.event;const event={...p.event,revision:'new'};events=events.filter(e=>e.id!==event.id);events.push(event);return {ok:true,json:async()=>({ok:true,event})};}return {ok:true,json:async()=>p.action==='list'?{ok:true,events,supportsSubevents:true}:{ok:true}};};
w.eval(['dates.js','ids.js','app.js'].map(file=>fs.readFileSync(file,'utf8')).join('\n')); 
const flush=()=>new Promise(r=>setTimeout(r,0));const auth=async()=>{if(!d.querySelector('#auth-dialog').open)return;d.querySelector('#password').value='test-only';d.querySelector('#auth-form').dispatchEvent(new w.Event('submit',{cancelable:true}));await flush();};await flush();
assert.equal(d.querySelector('#count').textContent,'2');assert.equal(d.querySelectorAll('.event-bar.subevent').length,1);
d.querySelector('.event-bar').click();assert.equal(d.querySelectorAll('.child-detail').length,1);assert.equal(d.querySelector('#delete').disabled,true);assert.equal(d.querySelector('#add-child').hidden,false);
d.querySelector('#add-child').click();await auth();assert.equal(d.querySelector('#parent-id').value,'root');assert.match(d.querySelector('#parent-help').textContent,/500/);
const f=d.querySelector('#edit-form');f.elements.title.value='Nova bitka';f.elements.start.value='-399';f.dispatchEvent(new w.Event('submit',{cancelable:true}));await flush();assert.equal(lastSaved,undefined);assert.match(d.querySelector('#edit-error').textContent,/znotraj/);
f.elements.start.value='-420';f.dispatchEvent(new w.Event('submit',{cancelable:true}));await flush();assert.equal(lastSaved.parentId,'root');assert.equal(lastSaved.start,'-420');assert.equal(d.querySelector('#count').textContent,'3');
d.querySelector('#search').value='Bitka';d.querySelector('#search').dispatchEvent(new w.Event('input'));assert.equal(d.querySelectorAll('.event-bar').length,3);assert.equal(d.querySelector('.event-bar strong').textContent,'Obdobje');
d.querySelector('#list-view').click();assert.equal(d.querySelectorAll('.list-event.subevent').length,2);
d.querySelector('.list-event.subevent').click();assert.equal(d.querySelector('#add-child').hidden,true);assert.equal(d.querySelector('#detail-parent').textContent,'↳ Obdobje');
d.querySelector('#edit').click();await auth();assert.equal(d.querySelector('#parent-id').value,'root');d.querySelector('#parent-id').value='';f.dispatchEvent(new w.Event('submit',{cancelable:true}));await flush();assert.equal(lastSaved.parentId,'');
assert.equal(authCalls,1,'Subsequent edits reuse the page unlock');
d.querySelector('#add').click();assert.equal(d.querySelector('#auth-dialog').open,false);assert.equal(d.querySelector('#edit-dialog').open,true);
f.elements.title.value='Saved after a long wait';f.elements.start.value='2026';now=86400000;
f.dispatchEvent(new w.Event('submit',{cancelable:true}));await flush();
assert.equal(d.querySelector('#auth-dialog').open,false,'Saving after a day does not ask for the password again');
assert.equal(lastSaved.title,'Saved after a long wait');assert.equal(authCalls,1);
now=604800000;d.querySelector('#add').click();assert.equal(d.querySelector('#auth-dialog').open,false,'Unlock does not expire while the page stays loaded');
events.push(
  {id:'wide',title:'Široko obdobje',start:'-600',end:'-300',notes:'',color:'green',revision:'wide',parentId:null},
  {id:'narrow',title:'Ožje obdobje',start:'-470',end:'-430',notes:'',color:'blue',revision:'narrow',parentId:null}
);
d.querySelector('#edit-dialog').close();d.querySelector('#refresh').click();await flush();d.querySelector('#add').click();
const dateInput=(name,value)=>{f.elements[name].value=value;f.elements[name].dispatchEvent(new w.Event('input'));};
dateInput('start','-450');assert.equal(d.querySelector('#parent-id').value,'narrow','Smallest containing period is selected, including BCE');
dateInput('end','-420');assert.equal(d.querySelector('#parent-id').value,'root','Both dates must fit');
dateInput('start','-550');assert.equal(d.querySelector('#parent-id').value,'wide');
dateInput('start','-700');assert.equal(d.querySelector('#parent-id').value,'','No matching period means standalone');
dateInput('start','-');assert.equal(d.querySelector('#parent-id').value,'');
dateInput('start','-450');dateInput('end','');assert.equal(d.querySelector('#parent-id').value,'narrow');
d.querySelector('#parent-id').value='';d.querySelector('#parent-id').dispatchEvent(new w.Event('change'));
dateInput('start','-440');assert.equal(d.querySelector('#parent-id').value,'','Manual standalone selection survives date changes');
f.elements.title.value='Manual standalone';f.dispatchEvent(new w.Event('submit',{cancelable:true}));await flush();assert.equal(lastSaved.parentId,'');
d.querySelector('#add').click();f.elements.title.value='Autofill dates';f.elements.start.value='-450';f.elements.end.value='';f.dispatchEvent(new w.Event('submit',{cancelable:true}));await flush();assert.equal(lastSaved.parentId,'narrow','Save also handles autofilled dates');
d.querySelector('#add').click();dateInput('start','-470');dateInput('end','-430');assert.equal(d.querySelector('#parent-id').value,'root','Equal-sized period is not a larger parent');
d.querySelector('#edit-dialog').close();
console.log('Automatic parent selection passed: BCE, shortest period, both bounds, invalid dates, manual override, fresh drafts and autofill.');

assert.equal(w.localStorage.length,0,'Editor password is never persisted');
assert.equal(authCalls,1,'Refreshing events keeps the page unlocked');
w.dispatchEvent(new w.Event('pagehide'));d.querySelector('#add').click();
assert.equal(d.querySelector('#auth-dialog').open,true,'Leaving the page clears the in-memory password');
const fresh=new JSDOM(fs.readFileSync('index.html','utf8'),{url:'https://timeline.test',runScripts:'outside-only'});
fresh.window.HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','');};
fresh.window.TIMELINE_CONFIG=w.TIMELINE_CONFIG;fresh.window.fetch=w.fetch;
fresh.window.eval(['dates.js','ids.js','app.js'].map(file=>fs.readFileSync(file,'utf8')).join('\n'));await flush();
fresh.window.document.querySelector('#add').click();
assert.equal(fresh.window.document.querySelector('#auth-dialog').open,true,'A reloaded page requires the password again');
fresh.window.close();
w.close();console.log('Page-session auth passed: reuse without expiry, event refresh, page exit and reload. UI passed: grouped timeline/list/search, child details, password flow, bounds, saving and unassigning.');
})();


