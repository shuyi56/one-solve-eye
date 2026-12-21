const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});const p=await b.newPage({viewport:{width:1100,height:900}});
const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
await p.goto('http://localhost:8765/index.html');
await p.evaluate(()=>{__eye.T.auto=false;__eye.look([0,0],1000);document.getElementById('cuSec').scrollIntoView()});
await p.waitForFunction(()=>__eye.cu&&__eye.cu.st.ready,null,{timeout:60000});
await p.evaluate(()=>{__eye.T.cry=true});
const shot=async n=>{const d=await p.evaluate(()=>document.getElementById('cuCv').toDataURL('image/png'));require('fs').writeFileSync(n,Buffer.from(d.split(',')[1],'base64'))};
for(const t of [1500,3000,4500,6000]){await p.waitForTimeout(t===1500?1500:1500);await shot('/tmp/cry_'+t+'.png');console.log(t,JSON.stringify(await p.evaluate(()=>{const s=__eye.cu.tear?__eye.cu.tear.ts:null;return s?{r0:s.r0,drops:s.drops.length}:null})))}
await p.evaluate(()=>{__eye.T.rtx=false});await p.waitForTimeout(800);await shot('/tmp/cry_rtxoff.png');
console.log(errs.slice(0,6).join('\n'));await b.close()})();
