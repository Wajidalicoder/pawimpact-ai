"use strict";
const $=s=>document.getElementById(s);
const fmt=n=>Number(n).toLocaleString("en-MY");
const money=n=>"RM "+Number(n).toLocaleString("en-MY",{minimumFractionDigits:2,maximumFractionDigits:2});
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const clamp=n=>Math.max(0,Math.min(100,Number(n)||0));
const uid=()=>globalThis.crypto?.randomUUID?.()||"demo-"+Date.now()+"-"+Math.random().toString(36).slice(2);
let actor;try{actor=localStorage.getItem("pawimpact-demo-actor");if(!actor){actor=uid();localStorage.setItem("pawimpact-demo-actor",actor)}}catch{actor=uid()}
let profiles=[],offset=0,total=0,filters={animal_type:"All",min_risk:0},currentCampaign=null,previewUrl=null;
let donationPending=null,engagementPending=null;
const pageNames={overview:"Overview",campaigns:"Campaign explorer",shelter:"Shelter AI tools",sponsor:"Sponsor lab",simulator:"Fundraising simulator"};
async function api(path,options={}){return window.pawStatic.api(path,options)}
const post=(path,body)=>api(path,{method:"POST",body:JSON.stringify(body)});
function toast(msg,error=false){const t=$("toast");t.textContent=msg;t.hidden=false;t.classList.toggle("error",error);clearTimeout(toast.timer);toast.timer=setTimeout(()=>t.hidden=true,4200)}
function respond(el,msg,error=false){el.textContent=msg;el.hidden=false;el.classList.toggle("error",error)}
function errorPanel(el,msg){el.className="response error";el.textContent=msg;el.hidden=false}
async function working(form,fn){const b=form.querySelector('button[type="submit"],button.btn.primary');if(b?.disabled)return;const old=b?.textContent;if(b){b.disabled=true;b.textContent="Working…"}try{await fn()}finally{if(b){b.disabled=false;b.textContent=old}}}
function setPage(p){if(!pageNames[p])p="overview";document.querySelectorAll(".page").forEach(x=>x.hidden=x.id!=="page-"+p);document.querySelectorAll("[data-page]").forEach(x=>{const active=x.dataset.page===p;x.classList.toggle("active",active);if(active)x.setAttribute("aria-current","page");else x.removeAttribute("aria-current")});$("crumb").textContent=pageNames[p];$("sidebar").classList.remove("open");if(location.hash!=="#"+p)location.hash=p;window.scrollTo({top:0,behavior:"instant"});if(p==="campaigns")loadCampaigns();if(p==="sponsor")loadSponsorProfiles();if(p==="overview"||p==="sponsor")refreshAnalytics();if(p==="simulator"&&!$("sim-result").classList.contains("result-view"))calculateScenario()}
document.querySelectorAll("[data-page],[data-go]").forEach(b=>b.addEventListener("click",()=>setPage(b.dataset.page||b.dataset.go)));
window.addEventListener("hashchange",()=>{const p=location.hash.slice(1);if(pageNames[p]&&$("page-"+p).hidden)setPage(p)});
$("menu").addEventListener("click",()=>$("sidebar").classList.toggle("open"));
document.querySelectorAll("[data-tab]").forEach(b=>b.addEventListener("click",()=>{document.querySelectorAll("[data-tab]").forEach(t=>{t.classList.toggle("active",t===b);t.setAttribute("aria-selected",String(t===b))});$("tab-adoption").hidden=b.dataset.tab!=="adoption";$("tab-photo").hidden=b.dataset.tab!=="photo"}));
async function refreshAnalytics(){
 try{
  const [h,a]=await Promise.all([api("/api/health"),api("/api/demo/analytics")]);
  $("connection").className="connection online";$("connection").innerHTML="<i></i> Browser demo ready";
  $("m-profiles").textContent=fmt(h.campaign_count);$("m-priority").textContent=fmt(a.risk_distribution.High);
  $("m-donations").textContent=money(a.demo_donations_rm);$("m-sponsors").textContent=money(a.demo_sponsor_credit_rm);
  $("m-donation-count").textContent=fmt(a.demo_donation_count)+" demo contributions";$("m-sponsor-count").textContent=fmt(a.demo_credited_actions)+" credited actions";
  $("risk-chart").innerHTML=["High","Medium","Low"].map(k=>{const count=a.risk_distribution[k];return '<div class="risk-row"><div class="risk-label"><span><i class="dot risk-'+k.toLowerCase()+'"></i> '+k+' risk</span><b>'+fmt(count)+' · '+(count/h.campaign_count*100).toFixed(1)+'%</b></div><div class="bar"><div class="risk-'+k.toLowerCase()+'" style="width:'+clamp(count/h.campaign_count*100)+'%"></div></div></div>'}).join("");
  $("fund-total").textContent=money(a.demo_total_rm);$("fund-donation").textContent=money(a.demo_donations_rm);$("fund-sponsor").textContent=money(a.demo_sponsor_credit_rm);
  const bars=$("fund-bar").children;bars[0].style.width=(a.demo_total_rm?clamp(a.demo_donations_rm/a.demo_total_rm*100):0)+"%";bars[1].style.width=(a.demo_total_rm?clamp(a.demo_sponsor_credit_rm/a.demo_total_rm*100):0)+"%";
  $("s-budget").textContent=money(a.demo_sponsor_budget_rm);$("s-remaining").textContent=money(a.demo_sponsor_remaining_rm);$("s-actions").textContent=fmt(a.demo_credited_actions);$("s-rejected").textContent=fmt(a.demo_rejected_actions)+" rejected actions";$("s-credit").textContent=money(a.demo_sponsor_credit_rm);let p=clamp(a.demo_sponsor_credit_rm/a.demo_sponsor_budget_rm*100);$("s-percent").textContent=p.toFixed(1)+"% used";$("s-progress").style.width=p+"%";
 }catch(e){$("connection").className="connection offline";$("connection").innerHTML="<i></i> Browser demo unavailable";toast(e.message,true)}
}
function card(r){const lvl=["High","Medium","Low"].includes(r.risk_level)?r.risk_level:"Low";return '<article class="campaign-card"><div class="profile-top"><span class="pet-icon" aria-label="'+esc(r.animal_type)+'">'+(r.animal_type==="Dog"?"🐶":"🐱")+'</span><div class="rank">Synthetic profile · #'+esc(r.campaign_rank)+'</div><span class="risk-tag level-'+lvl+'">'+lvl+' risk</span></div><div class="profile-body"><h3>'+esc(r.name||"Unnamed pet")+'</h3><p>'+esc(r.animal_type)+' · '+esc(r.age_months)+' months · '+esc(r.campaign_category)+'</p><div class="score-line"><span>Model risk score</span><strong>'+Number(r.risk_score).toFixed(1)+'<small>/100</small></strong></div><div class="bar"><div class="risk-'+lvl.toLowerCase()+'" style="width:'+clamp(r.risk_score)+'%"></div></div><button class="btn outline donate-btn" data-id="'+esc(r.campaign_id)+'" data-name="'+esc(r.name||"Unnamed pet")+'">♡ Simulate donation</button></div></article>'}
function renderCards(el,rows){el.innerHTML=rows.length?rows.map(card).join(""):'<div class="placeholder">No matching profiles. Try a lower minimum risk.</div>';el.querySelectorAll(".donate-btn").forEach(b=>b.addEventListener("click",()=>openDonation(b.dataset.id,b.dataset.name)))}
async function loadFeatured(){try{const d=await api("/api/campaigns?limit=3");renderCards($("featured"),d.items)}catch(e){$("featured").textContent=e.message}}
let loadEpoch=0;
async function loadCampaigns(){
 const epoch=++loadEpoch;const list=$("campaign-list");list.innerHTML='<div class="placeholder">Loading profiles…</div>';
 try{const q=new URLSearchParams({...filters,limit:12,offset});const d=await api("/api/campaigns?"+q);if(epoch!==loadEpoch)return;profiles=d.items;total=d.total;renderCards(list,profiles);$("campaign-count").textContent=fmt(total)+" matching profiles";$("prev-page").disabled=offset===0;$("next-page").disabled=offset+12>=total}
 catch(e){if(epoch===loadEpoch)list.textContent=e.message}
}
$("min-risk").addEventListener("input",e=>$("risk-value").textContent=e.target.value);
$("apply-filters").addEventListener("click",()=>{filters={animal_type:$("filter-type").value,min_risk:$("min-risk").value};offset=0;loadCampaigns()});
$("prev-page").addEventListener("click",()=>{offset=Math.max(0,offset-12);loadCampaigns()});$("next-page").addEventListener("click",()=>{if(offset+12<total){offset+=12;loadCampaigns()}});
$("refresh-overview").addEventListener("click",refreshAnalytics);
function openDonation(id,name){currentCampaign=id;$("donation-name").textContent=name+" · Synthetic demo profile";$("donation-amount").value=15;$("donation-result").hidden=true;$("donation-dialog").showModal()}
$("close-dialog").addEventListener("click",()=>{if(!$("donation-form").querySelector('button[type="submit"]').disabled)$("donation-dialog").close()});
document.querySelectorAll(".amount").forEach(b=>b.addEventListener("click",()=>$("donation-amount").value=b.dataset.amount));
$("donation-form").addEventListener("submit",e=>{e.preventDefault();working(e.currentTarget,async()=>{
 const value=Math.round(Number($("donation-amount").value)*100), key=currentCampaign+":"+value;
 if(!donationPending||donationPending.key!==key)donationPending={key,id:uid()};
 try{const r=await post("/api/demo/donations",{actor_id:actor,request_id:donationPending.id,campaign_id:currentCampaign,amount_sen:value});donationPending=null;respond($("donation-result"),money(r.credited_rm)+" demo contribution recorded. No actual payment was made.");refreshAnalytics();toast("Demo ledger updated.")}
 catch(err){respond($("donation-result"),err.message,true)}
})});
async function loadSponsorProfiles(){try{const d=await api("/api/campaigns?limit=100");const sel=$("sponsor-campaign");const selected=sel.value;sel.innerHTML=d.items.map(x=>'<option value="'+esc(x.campaign_id)+'">'+esc(x.name||"Unnamed")+' ('+esc(x.animal_type)+') — '+Number(x.risk_score).toFixed(1)+'</option>').join("");if([...sel.options].some(o=>o.value===selected))sel.value=selected}catch(e){toast(e.message,true)}}
$("sponsor-form").addEventListener("submit",e=>{e.preventDefault();working(e.currentTarget,async()=>{
 const cid=$("sponsor-campaign").value,action=$("sponsor-action").value,key=cid+":"+action;
 if(!engagementPending||engagementPending.key!==key)engagementPending={key,id:uid()};
 try{const r=await post("/api/demo/engagement",{actor_id:actor,request_id:engagementPending.id,campaign_id:cid,action});engagementPending=null;const msgs={demo_sponsor_credit:"Sponsor credit recorded: "+money(r.credited_rm),duplicate_daily_action:"Duplicate daily action — no credit.",daily_demo_limit_reached:"Daily actor limit reached — no credit.",demo_budget_exhausted:"Virtual budget exhausted — no credit."};respond($("sponsor-result"),msgs[r.status]||r.status);refreshAnalytics()}
 catch(err){respond($("sponsor-result"),err.message,true)}
})});
const sample={Type:2,Name:"Demo cat",Age:6,Breed1:299,Breed2:0,Gender:1,Color1:1,Color2:7,Color3:0,MaturitySize:1,FurLength:1,Vaccinated:1,Dewormed:1,Sterilized:3,Health:1,Quantity:1,Fee:0,State:41326,VideoAmt:0,PhotoAmt:2,Description:"A friendly young cat looking for a safe home."};
const choice=(values)=>values.map(([value,label])=>({value,label}));
const yesNo=choice([[1,"Yes"],[2,"No"],[3,"Not sure"]]);
const primaryFields=[
 ["Name","Pet name","text"],["Type","Animal type",choice([[1,"Dog"],[2,"Cat"]])],["Age","Age (months)","number",0,300],["Gender","Gender",choice([[1,"Male"],[2,"Female"],[3,"Mixed"]])],["PhotoAmt","Number of photos","number",0,1000],["VideoAmt","Number of videos","number",0,1000],["Fee","Adoption fee (RM)","number",0,100000],["Quantity","Number of pets","number",1,1000],["Description","Profile description","textarea"]
];
const advancedFields=[
 ["Breed1","Primary breed code","number",0,1000],["Breed2","Secondary breed code","number",0,1000],["Color1","Primary color code","number",0,1000],["Color2","Secondary color code","number",0,1000],["Color3","Third color code","number",0,1000],["State","State code","number",0,99999],["MaturitySize","Maturity size",choice([[0,"Unknown"],[1,"Small"],[2,"Medium"],[3,"Large"],[4,"Extra large"]])],["FurLength","Fur length",choice([[0,"Unknown"],[1,"Short"],[2,"Medium"],[3,"Long"]])],["Vaccinated","Vaccinated",yesNo],["Dewormed","Dewormed",yesNo],["Sterilized","Sterilized",yesNo],["Health","Health status",choice([[0,"Unknown"],[1,"Healthy"],[2,"Minor injury"],[3,"Serious injury"]])]
];
function buildFields(fields,target,values){target.innerHTML=fields.map(([key,label,type,min,max,step])=>{
 let control;const value=values[key];
 if(Array.isArray(type))control='<select name="'+key+'">'+type.map(o=>'<option value="'+o.value+'" '+(String(value)===String(o.value)?"selected":"")+'>'+esc(o.label)+'</option>').join("")+'</select>';
 else if(type==="textarea")control='<textarea name="'+key+'" maxlength="20000">'+esc(value)+'</textarea>';
 else control='<input name="'+key+'" type="'+type+'" value="'+esc(value)+'" '+(type==="number"?'required min="'+min+'" max="'+max+'" step="'+(step||1)+'"':'maxlength="200"')+'>';
 return '<label class="'+(type==="textarea"?"wide":"")+'">'+esc(label)+control+'</label>'
 }).join("")}
function buildProfile(){buildFields(primaryFields,$("profile-fields"),sample);buildFields(advancedFields,$("advanced-fields"),sample)}
buildProfile();$("reset-profile").addEventListener("click",buildProfile);
$("adoption-form").addEventListener("submit",e=>{e.preventDefault();working(e.currentTarget,async()=>{
 const result=$("adoption-result");const data={};for(const [k,v] of new FormData(e.currentTarget))data[k]=["Name","Description"].includes(k)?v||null:Number(v);
 try{const r=await post("/api/predict/adoption",data);const lvl=["High","Medium","Low"].includes(r.risk_level)?r.risk_level:"Low";result.className="result-view";result.innerHTML='<span class="risk-tag level-'+lvl+'">'+lvl+' predicted risk</span><div class="result-score">'+Number(r.risk_score).toFixed(1)+'<small style="font-size:20px">/100</small></div><div class="bar"><div class="risk-'+lvl.toLowerCase()+'" style="width:'+clamp(r.risk_score)+'%"></div></div><div class="result-details"><div>Features <b>'+esc(r.feature_count)+'</b></div><div>Model <b>'+esc(r.model)+'</b></div></div><div class="callout"><b>Interpretation</b><p>This score estimates slow-adoption risk. It does not establish medical urgency, need for funding, or donation likelihood.</p></div>'}
 catch(err){errorPanel(result,err.message)}
})});
const attr={"Subject Focus":0,Eyes:1,Face:1,Near:1,Action:0,Accessory:0,Group:0,Collage:0,Human:0,Occlusion:0,Info:0,Blur:0};
$("photo-attributes").innerHTML=Object.entries(attr).map(([key,val])=>'<label><input type="checkbox" name="'+esc(key)+'" '+(val?"checked":"")+'>'+esc(key)+'</label>').join("");
$("photo-file").addEventListener("change",e=>{if(previewUrl)URL.revokeObjectURL(previewUrl);previewUrl=null;const f=e.target.files[0];$("photo-preview").hidden=true;$("upload-prompt").hidden=false;if(!f)return;if(f.size>5*1024*1024){toast("Photo must be at most 5 MB.",true);e.target.value="";return}previewUrl=URL.createObjectURL(f);$("photo-preview").src=previewUrl;$("photo-preview").hidden=false;$("upload-prompt").hidden=true});
$("photo-form").addEventListener("submit",e=>{e.preventDefault();working(e.currentTarget,async()=>{
 const result=$("photo-result"),file=$("photo-file").files[0];if(!file){errorPanel(result,"Choose a photo first.");return}
 const attrs={};$("photo-attributes").querySelectorAll("input").forEach(i=>attrs[i.name]=i.checked?1:0);const form=new FormData();form.append("image",file);form.append("attributes",JSON.stringify(attrs));
 try{const r=await api("/api/predict/photo",{method:"POST",body:form});result.className="result-view";result.innerHTML='<span class="tag green">Estimated Pawpularity</span><div class="result-score">'+Number(r.photo_score).toFixed(2)+'<small style="font-size:20px">/100</small></div><div class="bar"><div class="risk-low" style="width:'+clamp(r.photo_score)+'%"></div></div><div class="result-details"><div>Combined features <b>'+esc(r.feature_count)+'</b></div></div><h3>Improvement suggestions</h3>'+(r.suggestions.length?'<ul>'+r.suggestions.map(s=>'<li>'+esc(s)+'</li>').join("")+'</ul>':'<p class="muted">No rule-based suggestions based on selected attributes.</p>')+'<div class="callout">Popularity estimate, not donation probability. Suggestions use the manually selected attributes.</div>'}
 catch(err){errorPanel(result,err.message)}
})});
const scenarios={conservative:{monthly_users:1000,conversion_percent:2,average_donation_rm:10,sponsor_rm:50,hosting_rm:30,payment_fee_percent:3},expected:{monthly_users:1000,conversion_percent:5,average_donation_rm:15,sponsor_rm:150,hosting_rm:15,payment_fee_percent:3},optimistic:{monthly_users:1000,conversion_percent:10,average_donation_rm:20,sponsor_rm:300,hosting_rm:5,payment_fee_percent:3}};
const simFields=[["monthly_users","Monthly users","number",0,10000000],["conversion_percent","Donation conversion (%)","number",0,100,.1],["average_donation_rm","Avg donation (RM)","number",0,100000,.01],["sponsor_rm","Sponsor credit (RM)","number",0,100000000,.01],["hosting_rm","Hosting cost (RM)","number",0,100000000,.01],["payment_fee_percent","Payment fee (%)","number",0,100,.1]];
buildFields(simFields,$("sim-fields"),scenarios.expected);
document.querySelectorAll("[data-preset]").forEach(b=>b.addEventListener("click",()=>{document.querySelectorAll("[data-preset]").forEach(x=>x.classList.toggle("active-preset",x===b));buildFields(simFields,$("sim-fields"),scenarios[b.dataset.preset]);calculateScenario()}));
async function calculateScenario(){const form=$("sim-form");if(!form.reportValidity())return;await working(form,async()=>{const data=Object.fromEntries([...new FormData(form)].map(([k,v])=>[k,Number(v)]));const result=$("sim-result");try{const r=await post("/api/demo/simulate",data);result.className="result-view";result.innerHTML='<span class="tag green">Simulated net funds</span><div class="result-score" style="font-size:42px">'+money(r.net_funds_rm)+'</div><div class="result-details"><div>Expected donors <b>'+fmt(r.expected_donors)+'</b></div><div>Direct donations <b>'+money(r.direct_donations_rm)+'</b></div><div>Gross funds <b>'+money(r.gross_funds_rm)+'</b></div><div>Payment fees <b>'+money(r.payment_fee_rm)+'</b></div><div>Total costs <b>'+money(r.total_cost_rm)+'</b></div></div><div class="callout">All figures depend on these hypothetical inputs, not measured conversion or actual costs.</div>'}catch(err){errorPanel(result,err.message)}})}
$("sim-form").addEventListener("submit",e=>{e.preventDefault();calculateScenario()});
setPage(pageNames[location.hash.slice(1)]?location.hash.slice(1):"overview");loadFeatured();
