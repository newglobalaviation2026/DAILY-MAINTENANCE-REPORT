
const {chromium}=require('playwright'),fs=require('node:fs'),assert=require('node:assert/strict');
const repoName="DAILY-MAINTENANCE-REPORT",hook="window.fixtureOpen=()=>{auth.currentUser=window.fixtureUser;profile={active:true,role:'user',name:'Synthetic Engineer',position:'Engineer'};allowed=['Engineer'];ready=true;online=true;ownCredential={license:'OLD-P',signature:''};$('gate').hidden=true;openEditor();for(const [k,v] of Object.entries({registration:'PK-TST',category:'Helicopter',aircraftType:'Test Type',serial:'TEST-1',dailyHours:'00:00',totalHours:'10:00',status:'Serviceable',activity:'SYNTHETIC TEST ONLY'}))$(k).value=v;};\nwindow.fixtureSave=()=>$('reportForm').onsubmit({preventDefault(){}});\n";
let html=fs.readFileSync('index.html','utf8');const start=html.indexOf('<script type="module">'),end=html.indexOf('</script>',start);assert.ok(start>=0&&end>start);const fixture=html.slice(0,end)+'\n'+hook+html.slice(end);

const appModule=`export const initializeApp=(c,n)=>({name:n}); export const getApps=()=>[];`;
const authModule=`export const getAuth=()=>({currentUser:window.fixtureUser});export const onAuthStateChanged=()=>()=>{};export const signInWithEmailAndPassword=async()=>{};export const signOut=async()=>{};export const updatePassword=async()=>{};export const setPersistence=async()=>{};export const inMemoryPersistence={};export const reauthenticateWithCredential=async()=>{};export const EmailAuthProvider={credential:()=>({})};`;
const firestoreModule=`
let rows=new Map();
export const getFirestore=()=>({path:''});
export const doc=(ref,...p)=>({path:[ref?.path,...p].filter(Boolean).join('/')});
export const collection=doc;
export const query=(ref,...p)=>ref;export const where=(...p)=>p;
const dataOf=ref=>{if(ref.path.startsWith('skyopsCrewOperational/'))return {active:true,licenseNo:ref.path.endsWith('UID-2')?'CENTRAL-SIC':'CENTRAL-PIC'};return rows.get(ref.path)};
const snap=ref=>({id:ref.path.split('/').at(-1),exists:()=>dataOf(ref)!=null,data:()=>dataOf(ref),metadata:{fromCache:false,hasPendingWrites:false}});
export const getDocFromServer=async ref=>snap(ref);export const getDoc=getDocFromServer;
export const getDocsFromServer=async()=>({docs:[],empty:true,metadata:{fromCache:false,hasPendingWrites:false}});export const getDocs=getDocsFromServer;
export const serverTimestamp=()=>({mockTimestamp:true});
export const onSnapshot=()=>()=>{};
export const setDoc=async(ref,d)=>{rows.set(ref.path,d);window.fixtureWrites.push({path:ref.path,data:d});};
export const updateDoc=async(ref,d)=>setDoc(ref,{...dataOf(ref),...d});
export const deleteDoc=async ref=>rows.delete(ref.path);
export function writeBatch(){return {set:(r,d)=>setDoc(r,d),delete:r=>deleteDoc(r),commit:async()=>{}};}
export async function runTransaction(db,fn){let queued=[];const result=await fn({get:async r=>snap(r),set:(r,d)=>queued.push(()=>setDoc(r,d)),update:(r,d)=>queued.push(()=>updateDoc(r,d)),delete:r=>queued.push(()=>deleteDoc(r))});for(const call of queued)await call();return result;}
`;
(async()=>{const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
const tests=[['Passenger-Manifest','#picLicense','value','pm_manifests/','picBinding'],['Flight-Release','[name=releaseLicenceNo]','value','gaFlightReleases/','picBinding'],['WEATHER-REPORT','#picLicense','text','gaWeatherReports/','picBinding'],['DAILY-MAINTENANCE-REPORT','#license','value','gaDmrReports/','licenseBinding']];
let failed=0;
for(const [repo,sel,type,collection,binding] of tests.filter(x=>x[0]===repoName)){const context=await browser.newContext();await context.addInitScript(()=>{window.fixtureUser={uid:'UID-1',email:'fixture@example.invalid',isAnonymous:false};window.fixtureWrites=[];window.confirm=()=>true;window.alert=s=>{window.fixtureAlert=s}});const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,350))});
await context.route('**/*',async route=>{const u=new URL(route.request().url());if(u.hostname==='fixture.invalid'&&u.pathname.endsWith('/index.html'))return route.fulfill({contentType:'text/html',body:fixture});if(u.pathname.endsWith('firebase-app.js'))return route.fulfill({contentType:'application/javascript',body:appModule});if(u.pathname.endsWith('firebase-auth.js'))return route.fulfill({contentType:'application/javascript',body:authModule});if(u.pathname.endsWith('firebase-firestore.js'))return route.fulfill({contentType:'application/javascript',body:firestoreModule});if(u.pathname.endsWith('.js')||u.pathname.endsWith('.mjs'))return route.fulfill({contentType:'application/javascript',body:''});return route.fulfill({status:204,body:''});});
try{await page.goto('http://fixture.invalid/'+repo+'/index.html');await page.waitForFunction(()=>typeof window.fixtureOpen==='function',{timeout:8000});await page.evaluate(()=>fixtureOpen());await page.waitForFunction(({sel,type})=>{const n=document.querySelector(sel);return (type==='value'?n?.value:n?.textContent)==='CENTRAL-PIC'}, {sel,type},{timeout:5000});
if(repo==='Passenger-Manifest'){assert.equal(await page.locator('#sicLicense').inputValue(),'CENTRAL-SIC');assert.equal(await page.locator('#preparedLicense').inputValue(),'CENTRAL-PIC');}
await page.evaluate(()=>fixtureSave());await page.waitForFunction(binding=>window.fixtureWrites.some(w=>w.data?.[binding]),binding,{timeout:6000});
const writes=await page.evaluate(()=>window.fixtureWrites);let report=writes.find(w=>w.data?.[binding]);assert.ok(report.path.includes(collection),report.path);assert.equal(report.data[binding].uid,'UID-1');assert.equal(report.data[binding].licenseNo,'CENTRAL-PIC');assert.equal(report.data[binding].registerId,repo==='DAILY-MAINTENANCE-REPORT'?'UID-1':'P1');
if(repo==='Passenger-Manifest'){assert.equal(report.data.sicBinding.licenseNo,'CENTRAL-SIC');assert.equal(report.data.preparedBinding.licenseNo,'CENTRAL-PIC');}
console.log('PASS '+repo+' — DOM auto-fill, save payload and UID binding: '+report.path.split('/')[0]);
}catch(e){failed++;console.log('FAIL '+repo+': '+e.message+'; details '+JSON.stringify(await page.evaluate(()=>({writes:window.fixtureWrites?.map(w=>w.path),alert:window.fixtureAlert,feedback:document.querySelector('#saveFeedback')?.textContent,toast:document.querySelector('#toast')?.textContent,license:document.querySelector('#picLicense')?.textContent})).catch(()=>({})))+'; errors '+JSON.stringify(errors.slice(-5)));}finally{await context.close()}}
await browser.close();if(failed)process.exitCode=1;})().catch(e=>{console.error(e);process.exitCode=1;});

