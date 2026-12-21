const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});const p=await b.newPage({viewport:{width:1100,height:900},deviceScaleFactor:1});
await p.goto('http://localhost:8765/index.html');await p.evaluate(()=>{__eye.T.auto=false;__eye.look([0,0],1000);__eye.setRS(1)});await p.waitForTimeout(3000);
await p.screenshot({path:'/tmp/rtx_full.png',clip:{x:0,y:60,width:1100,height:600}});
await p.evaluate(()=>{__eye.T.rtx=false});await p.waitForTimeout(1500);await p.screenshot({path:'/tmp/rtx_offf.png',clip:{x:0,y:60,width:1100,height:600}});await b.close()})();
