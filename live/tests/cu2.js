const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});const p=await b.newPage({viewport:{width:1100,height:900}});
const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
await p.goto('http://localhost:8765/index.html');
await p.evaluate(()=>{__eye.T.auto=false;__eye.look([0,0],1000);document.getElementById('cuSec').scrollIntoView()});
await p.waitForFunction(()=>__eye.cu&&__eye.cu.st.ready,null,{timeout:60000});await p.waitForTimeout(1500);
const shot=async n=>{const d=await p.evaluate(()=>document.getElementById('cuCv').toDataURL('image/png'));require('fs').writeFileSync(n,Buffer.from(d.split(',')[1],'base64'))};
const args=process.argv.slice(2);
for(const a of args){const [name,yaw,pit,blink]=a.split(',');
  await p.evaluate(([y,pi,bl])=>{__eye.look([+y,+pi],1000);if(+bl)__eye.E.forEach(e=>e.ev.push({t0:performance.now()/1000-0.1,d:.1,h:5,u:.2}))},[yaw,pit,blink]);
  await p.waitForTimeout(900);console.log(name,JSON.stringify(await p.evaluate(()=>({e:[__eye.E[1].yaw,__eye.E[1].pit,__eye.E[1].b],hud:document.getElementById('cuHud').textContent,k:__eye.cu.st.kI}))));await shot('/tmp/cu_'+name+'.png');
  await p.evaluate(()=>__eye.E.forEach(e=>e.ev=[]));}
console.log([...new Set(errs)].join('\n').slice(0,2000));await b.close()})();
