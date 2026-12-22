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
 const exported={evalTrees,features,risk,riskLevel,transact,ledgerSummary,simulate,suggestions};
 if(typeof module!=="undefined"&&module.exports){module.exports=exported;return}
 let dataPromise,sessionPromise,storageError=false;
 const asset=path=>new URL("./models/"+path,document.baseURI).href;
 async function json(name){const r=await fetch(asset(name));if(!r.ok)throw Error("Missing model asset: "+name);return r.json()}
 async function getData(){if(!dataPromise)dataPromise=Promise.all([json("config.json"),json("campaigns.json"),json("adoption.json")]).then(([config,campaigns,adoption])=>({config,campaigns,adoption})).catch(e=>{dataPromise=null;throw e});return dataPromise}
 function rows(){try{return parseLedger(localStorage.getItem(key))}catch{storageError=true;throw Error("Browser storage is blocked. Enable local storage for the simulated ledger.")}}
 function save(r){try{localStorage.setItem(key,JSON.stringify(r))}catch{storageError=true;throw Error("Unable to save demo ledger. No real payment was made.")}}
 async function lockedWrite(fn){if(navigator.locks?.request)return navigator.locks.request(key,fn);return fn()}
 async function api(path,options={}){
   const {config,campaigns,adoption}=await getData();
   const url=new URL(path,location.origin),route=url.pathname,p=options.body instanceof FormData?options.body:options.body?JSON.parse(options.body):null;
   if(route==="/api/health")return {status:"local_demo_ready",campaign_count:campaigns.length,simulation:true,actual_payments:false,models:{device:"browser CPU",network_downloads:true}};
   if(route==="/api/demo/analytics"){return {...ledgerSummary(rows()),historical_profile_count:campaigns.length,risk_distribution:Object.fromEntries(["High","Medium","Low"].map(k=>[k,campaigns.filter(c=>c.risk_level===k).length]))}}
   if(route==="/api/campaigns"){const type=url.searchParams.get("animal_type")||"All",min=Number(url.searchParams.get("min_risk")||0),limit=Math.max(1,Math.min(100,Number(url.searchParams.get("limit")||20))),offset=Math.max(0,Number(url.searchParams.get("offset")||0));const selected=campaigns.filter(c=>(type==="All"||c.animal_type===type)&&c.risk_score>=min);return {total:selected.length,items:selected.slice(offset,offset+limit),limit,offset,demo_only:true}}
   if(route==="/api/predict/adoption"){const score=risk(adoption,p,config.adoption_features);return {risk_score:score,risk_level:riskLevel(score),feature_count:config.adoption_features.length,model:"CatBoostClassifier (browser)",not_medical_urgency:true}}
   if(route==="/api/predict/photo")throw Error("CNN public inference is unavailable pending redistribution permission.");
   if(route==="/api/demo/photo-checklist"){
     if(!p||config.photo_attributes.some(k=>p[k]!==0&&p[k]!==1))throw Error("Select valid binary photo attributes");
     return {suggestions:suggestions(p),method:"manual-rule-checklist",numeric_score_available:false};
   }
   if(route==="/api/demo/donations"||route==="/api/demo/engagement")return lockedWrite(()=>{const r=rows();const out=transact(r,route.endsWith("donations")?"donation":"engagement",p,campaigns);save(r);return out});
   if(route==="/api/demo/simulate")return simulate(p);
   throw Error("Not available in the static demo");
 }
 async function selfTest(){
   const {config,campaigns,adoption}=await getData();
   const fixture={"adoption_profile":{"Type":2,"Name":"Demo cat","Age":6,"Breed1":299,"Breed2":0,"Gender":1,"Color1":1,"Color2":7,"Color3":0,"MaturitySize":1,"FurLength":1,"Vaccinated":1,"Dewormed":1,"Sterilized":3,"Health":1,"Quantity":1,"Fee":0,"State":41326,"VideoAmt":0,"PhotoAmt":2,"Description":"A friendly young cat looking for a safe home."},"adoption_score":57.47762630428471};
   const checks=[];const add=(name,passed,detail)=>checks.push({name,passed,detail});
   try{const pred=risk(adoption,fixture.adoption_profile,config.adoption_features),err=Math.abs(pred-fixture.adoption_score);add("CatBoost adoption parity",err<.0001,{predicted:pred,reference:fixture.adoption_score,absolute_error:err})}catch(e){add("CatBoost adoption parity",false,e.message)}
   try{const r=[],id=campaigns[0].campaign_id,b={actor_id:"test",request_id:"x",campaign_id:id,amount_sen:1500};const d=transact(r,"donation",b,campaigns),dup=transact(r,"donation",b,campaigns);
   const a=transact(r,"engagement",{actor_id:"test",request_id:"q",campaign_id:id,action:"care_quiz"},campaigns),ad=transact(r,"engagement",{actor_id:"test",request_id:"q2",campaign_id:id,action:"care_quiz"},campaigns);
   add("Virtual ledger and duplicate protection",d.credited_sen===1500&&dup.replayed&&a.credited_sen===10&&ad.credited_sen===0,{summary:ledgerSummary(r),duplicate_status:ad.status})
   }catch(e){add("Virtual ledger and duplicate protection",false,e.message)}
   try{const scenario=simulate({monthly_users:1000,conversion_percent:5,average_donation_rm:15,sponsor_rm:150,hosting_rm:15,payment_fee_percent:3});add("Economic scenario",scenario.net_funds_rm===862.5,scenario)}catch(e){add("Economic scenario",false,e.message)}
   try{const tips=suggestions({Blur:1,Face:0,Eyes:0,Occlusion:1,Near:0});add("Manual photo checklist",tips.length===5,{suggestions:tips})}catch(e){add("Manual photo checklist",false,e.message)}
   return {checks,passed:checks.filter(c=>c.passed).length,total:checks.length,all_passed:checks.every(c=>c.passed),synthetic_profiles:campaigns.length,skipped:["CNN model parity","Hybrid photo prediction parity"],scope:"Public adoption inference and simulated browser ledger; manual checklist only. CNN research was tested locally and is not included in these public checks."}
 }
 root.pawStatic={...exported,api,selfTest};
})(globalThis);
