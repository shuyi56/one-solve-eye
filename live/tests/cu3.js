const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});const p=await b.newPage({viewport:{width:1100,height:900}});
await p.goto('http://localhost:8765/index.html');await p.waitForFunction(()=>__eye.cu&&__eye.cu.lidState,null,{timeout:60000});
console.log(JSON.stringify(await p.evaluate(()=>{const e=__eye.E[1];__eye.T.auto=false;e.ev=[];e.b=1;e.mod={u:0,l:0,sq:0};e.yaw=0;e.pit=0;const s=__eye.cu.lidState();return{du:s.du,dl:s.dl,uW:__eye.cu.uW}})));await b.close()})();
