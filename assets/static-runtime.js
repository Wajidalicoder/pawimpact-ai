"use strict";
/* Static demonstration: real model inference, entirely local virtual ledger. */
(function(root){
 const SCALE=100, BUDGET=30000, DAILY=5, ACTION_CREDIT=10;
 const key="pawimpact-static-v1";
 const sigmoid=x=>1/(1+Math.exp(-x));
 function evalTrees(m,x){
   if(x.length!==m.feature_count||x.some(v=>!Number.isFinite(v)))throw Error("Invalid model inputs");
   let sum=0;
   for(const tree of m.trees){let ix=0;for(let d=0;d<tree.splits.length;d++){const [f,b]=tree.splits[d];if(Math.fround(x[f])>Math.fround(b))ix|=1<<d}sum+=tree.leaves[ix]}
   return m.scale*sum+m.bias;
 }
 const riskLevel=s=>s<=40?"Low":s<=70?"Medium":"High";
 function features(p,columns){
   const d=p.Description||"",words=d.trim()?d.trim().split(/\s+/u).length:0;
   const x={...p,HasName:Number(p.Name!==null&&p.Name!==undefined),DescriptionLength:[...d].length,WordCount:words,TotalMedia:Number(p.PhotoAmt)+Number(p.VideoAmt),HasVideo:Number(p.VideoAmt>0),FreeAdoption:Number(p.Fee===0)};
   return columns.map(k=>Number(x[k]));
 }
 function risk(model,profile,columns){return 100*sigmoid(evalTrees(model,features(profile,columns)))}
 function parseLedger(s){try{const v=JSON.parse(s||"[]");return Array.isArray(v)?v:[]}catch{return []}}
 function ledgerSummary(rows){const d=rows.filter(r=>r.kind==="donation"),e=rows.filter(r=>r.kind==="engagement"),don=d.reduce((a,r)=>a+r.amount,0),credit=e.reduce((a,r)=>a+r.amount,0);return {simulation:true,actual_payments:false,currency:"MYR",demo_donations_rm:don/100,demo_donation_count:d.length,demo_sponsor_credit_rm:credit/100,demo_credited_actions:e.filter(r=>r.amount>0).length,demo_rejected_actions:e.filter(r=>r.amount===0).length,demo_sponsor_budget_rm:BUDGET/100,demo_sponsor_remaining_rm:(BUDGET-credit)/100,demo_total_rm:(don+credit)/100,actor_daily_limit:DAILY,action_reward_rm:ACTION_CREDIT/100}}
 function transact(rows,kind,p,campaigns,now=new Date()){
   if(!campaigns.some(c=>c.campaign_id===p.campaign_id))throw Error("Demo profile not found");
   for(const n of ["actor_id","request_id","campaign_id"])if(typeof p[n]!=="string"||!/^[\w-]{1,80}$/.test(p[n]))throw Error("Invalid demo ID");
   const fingerprint=JSON.stringify([kind,p.campaign_id,p.amount_sen??null,p.action??null]),day=now.toISOString().slice(0,10);
   let old=rows.find(r=>r.actor===p.actor_id&&r.id===p.request_id);
   if(old){if(old.fingerprint!==fingerprint)throw Error("Request ID reused with different content");return receipt(old,true)}
   let amount=0,status="";
   if(kind==="donation"){
     if(!Number.isInteger(p.amount_sen)||p.amount_sen<100||p.amount_sen>100000)throw Error("Demo amount must be RM 1–1,000");
     amount=p.amount_sen;status="demo_donation_recorded";
   }else{
     if(!["campaign_view","care_quiz","share_intent"].includes(p.action))throw Error("Invalid demo action");
     const today=rows.filter(r=>r.kind==="engagement"&&r.actor===p.actor_id&&r.day===day&&r.amount>0);
     if(today.some(r=>r.campaign===p.campaign_id&&r.action===p.action))status="duplicate_daily_action";
     else if(today.length>=DAILY)status="daily_demo_limit_reached";
     else if(Math.round(ledgerSummary(rows).demo_sponsor_remaining_rm*100)<ACTION_CREDIT)status="demo_budget_exhausted";
     else{amount=ACTION_CREDIT;status="demo_sponsor_credit"}
   }
   const row={kind,id:p.request_id,actor:p.actor_id,campaign:p.campaign_id,day,amount,status,action:p.action||null,fingerprint,time:now.toISOString()};
   rows.push(row);
   return receipt(row,false)
 }
 function receipt(r,replayed){return {actor_id:r.actor,request_id:r.id,kind:r.kind,campaign_id:r.campaign,credited_sen:r.amount,credited_rm:r.amount/100,status:r.status,replayed,created_at:r.time,simulation:true,actual_payment:false,currency:"MYR"}}
 function simulate(p){
   const list=[p.monthly_users,p.conversion_percent,p.average_donation_rm,p.sponsor_rm,p.hosting_rm,p.payment_fee_percent];
   if(list.some(v=>typeof v!=="number"||!Number.isFinite(v)||v<0)||p.conversion_percent>100||p.payment_fee_percent>100||!Number.isInteger(p.monthly_users))throw Error("Check scenario inputs");
   const donors=p.monthly_users*p.conversion_percent/100,direct=donors*p.average_donation_rm,fee=direct*p.payment_fee_percent/100,cost=fee+p.hosting_rm,gross=direct+p.sponsor_rm,round=x=>Math.round((x+Number.EPSILON)*100)/100;
   return {simulation:true,currency:"MYR",expected_donors:donors,direct_donations_rm:round(direct),gross_funds_rm:round(gross),payment_fee_rm:round(fee),total_cost_rm:round(cost),net_funds_rm:round(gross-cost),assumptions:p}
 }
 function suggestions(a){return [["Blur",1,"Use a sharper image"],["Face",0,"Show the pet's face clearly"],["Eyes",0,"Make the pet's eyes visible"],["Occlusion",1,"Avoid objects blocking the pet"],["Near",0,"Try a closer photo"]].filter(([k,v])=>a[k]===v).map(i=>i[2])}
 const exported={evalTrees,features,risk,riskLevel,transact,ledgerSummary,simulate};
 if(typeof module!=="undefined"&&module.exports){module.exports=exported;return}
 let dataPromise,sessionPromise,storageError=false;
 const asset=path=>new URL("./models/"+path,document.baseURI).href;
 async function json(name){const r=await fetch(asset(name));if(!r.ok)throw Error("Missing model asset: "+name);return r.json()}
 async function getData(){if(!dataPromise)dataPromise=Promise.all([json("config.json"),json("campaigns.json"),json("adoption.json"),json("photo.json")]).then(([config,campaigns,adoption,photo])=>({config,campaigns,adoption,photo})).catch(e=>{dataPromise=null;throw e});return dataPromise}
 async function session(){
   if(!sessionPromise){
     if(!root.ort)throw Error("ONNX Runtime Web could not load. Check internet access and refresh.");
     root.ort.env.wasm.numThreads=1;
     root.ort.env.wasm.wasmPaths="https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/";
     sessionPromise=root.ort.InferenceSession.create(asset("mobilenet_features.onnx"),{executionProviders:["wasm"],graphOptimizationLevel:"all"}).catch(e=>{sessionPromise=null;throw Error("CNN initialization failed: "+e.message)})
   }
   return sessionPromise
 }
 async function cnn(x){
   const s=await session(),t=new root.ort.Tensor("float32",x,[1,3,224,224]);
   const result=await s.run({[s.inputNames[0]]:t});const v=Array.from(result[s.outputNames[0]].data);
   if(v.length!==576||v.some(n=>!Number.isFinite(n)))throw Error("Unexpected CNN output");return v
 }
 async function pixels(file){
   if(!file||file.size===0||file.size>5*1024*1024||!["image/jpeg","image/png"].includes(file.type))throw Error("Choose a JPEG or PNG up to 5 MB");
   const img=await createImageBitmap(file);
   try{
     if(img.width*img.height>16000000)throw Error("Image exceeds 16 million pixels");
     // Torchvision: shorter side 256, then center crop 224. Canvas interpolation may differ slightly from PIL.
     const ratio=256/Math.min(img.width,img.height),w=Math.max(256,Math.floor(img.width*ratio)),h=Math.max(256,Math.floor(img.height*ratio));
     if(w*h>25000000)throw Error("Image aspect ratio too extreme");
     const c=document.createElement("canvas");c.width=224;c.height=224;const ctx=c.getContext("2d",{willReadFrequently:true});ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality="high";
     ctx.fillStyle="#000";ctx.fillRect(0,0,224,224);ctx.drawImage(img,-Math.round((w-224)/2),-Math.round((h-224)/2),w,h);
     const rgba=ctx.getImageData(0,0,224,224).data,n=224*224,out=new Float32Array(3*n),mean=[.485,.456,.406],std=[.229,.224,.225];
     for(let i=0;i<n;i++)for(let ch=0;ch<3;ch++)out[ch*n+i]=(rgba[i*4+ch]/255-mean[ch])/std[ch];
     return out;
   }finally{img.close()}
 }
 function rows(){try{return parseLedger(localStorage.getItem(key))}catch{storageError=true;throw Error("Browser storage is blocked. Enable local storage for the simulated ledger.")}}
 function save(r){try{localStorage.setItem(key,JSON.stringify(r))}catch{storageError=true;throw Error("Unable to save demo ledger. No real payment was made.")}}
 async function lockedWrite(fn){if(navigator.locks?.request)return navigator.locks.request(key,fn);return fn()}
 async function api(path,options={}){
   const {config,campaigns,adoption,photo}=await getData();
   const url=new URL(path,location.origin),route=url.pathname,p=options.body instanceof FormData?options.body:options.body?JSON.parse(options.body):null;
   if(route==="/api/health")return {status:"local_demo_ready",campaign_count:campaigns.length,simulation:true,actual_payments:false,models:{device:"browser CPU",network_downloads:true}};
   if(route==="/api/demo/analytics"){return {...ledgerSummary(rows()),historical_profile_count:campaigns.length,risk_distribution:Object.fromEntries(["High","Medium","Low"].map(k=>[k,campaigns.filter(c=>c.risk_level===k).length]))}}
   if(route==="/api/campaigns"){const type=url.searchParams.get("animal_type")||"All",min=Number(url.searchParams.get("min_risk")||0),limit=Math.max(1,Math.min(100,Number(url.searchParams.get("limit")||20))),offset=Math.max(0,Number(url.searchParams.get("offset")||0));const selected=campaigns.filter(c=>(type==="All"||c.animal_type===type)&&c.risk_score>=min);return {total:selected.length,items:selected.slice(offset,offset+limit),limit,offset,demo_only:true}}
   if(route==="/api/predict/adoption"){const score=risk(adoption,p,config.adoption_features);return {risk_score:score,risk_level:riskLevel(score),feature_count:config.adoption_features.length,model:"CatBoostClassifier (browser)",not_medical_urgency:true}}
   if(route==="/api/predict/photo"){
     const attrs=JSON.parse(p.get("attributes"));const a=config.photo_attributes.map(k=>attrs[k]);if(a.some(v=>v!==0&&v!==1))throw Error("Select valid binary photo attributes");
     const v=await cnn(await pixels(p.get("image")));const pred=evalTrees(photo,v.concat(a));return {photo_score:Math.max(1,Math.min(100,pred)),raw_prediction:pred,feature_count:588,model:"MobileNetV3 + CatBoost (browser)",suggestions:suggestions(attrs),not_donation_prediction:true};
   }
   if(route==="/api/demo/donations"||route==="/api/demo/engagement")return lockedWrite(()=>{const r=rows();const out=transact(r,route.endsWith("donations")?"donation":"engagement",p,campaigns);save(r);return out});
   if(route==="/api/demo/simulate")return simulate(p);
   throw Error("Not available in the static demo");
 }
 async function selfTest(){
   const {config,campaigns,adoption,photo}=await getData(),fixture=await json("parity_fixture.json");
   const checks=[];const add=(name,passed,detail)=>checks.push({name,passed,detail});
   try{const pred=risk(adoption,fixture.adoption_profile,config.adoption_features),err=Math.abs(pred-fixture.adoption_score);add("CatBoost adoption parity",err<.0001,{predicted:pred,reference:fixture.adoption_score,absolute_error:err})}catch(e){add("CatBoost adoption parity",false,e.message)}
   try{const r=await fetch(asset("cnn_fixture.f32"));if(!r.ok)throw Error("Fixture missing");const input=new Float32Array(await r.arrayBuffer());const v=await cnn(input);
     const err=Math.max(...v.map((x,i)=>Math.abs(x-fixture.cnn_features[i])));add("MobileNet ONNX normalized tensor parity",err<.002,{max_absolute_error:err});
     const tree=evalTrees(photo,fixture.cnn_features.concat(fixture.photo_attributes));add("Photo CatBoost exact feature parity",Math.abs(tree-fixture.photo_score)<.0001,{predicted:tree,reference:fixture.photo_score});
     const hybrid=evalTrees(photo,v.concat(fixture.photo_attributes));add("MobileNet + CatBoost end-to-end normalized tensor parity",Math.abs(hybrid-fixture.photo_score)<.5,{predicted:hybrid,reference:fixture.photo_score,absolute_error:Math.abs(hybrid-fixture.photo_score)});
   }catch(e){add("CNN / hybrid parity",false,e.message)}
   try{const r=[],id=campaigns[0].campaign_id,b={actor_id:"test",request_id:"x",campaign_id:id,amount_sen:1500};const d=transact(r,"donation",b,campaigns),dup=transact(r,"donation",b,campaigns);
   const a=transact(r,"engagement",{actor_id:"test",request_id:"q",campaign_id:id,action:"care_quiz"},campaigns),ad=transact(r,"engagement",{actor_id:"test",request_id:"q2",campaign_id:id,action:"care_quiz"},campaigns);
   add("Virtual ledger controls",d.credited_sen===1500&&dup.replayed&&a.credited_sen===10&&ad.credited_sen===0,{summary:ledgerSummary(r),duplicate_status:ad.status});
   const scenario=simulate({monthly_users:1000,conversion_percent:5,average_donation_rm:15,sponsor_rm:150,hosting_rm:15,payment_fee_percent:3});add("Economic scenario",scenario.net_funds_rm===862.5,scenario)
   }catch(e){add("Ledger and simulator",false,e.message)}
   return {checks,passed:checks.filter(c=>c.passed).length,total:checks.length,all_passed:checks.every(c=>c.passed),synthetic_profiles:campaigns.length,browser: navigator.userAgent,scope:"Functional parity on normalized synthetic tensor and simulated local ledger. Not independent model validation or real payment evidence. Canvas preprocessing can differ from PIL."}
 }
 root.pawStatic={...exported,api,selfTest};
})(globalThis);
