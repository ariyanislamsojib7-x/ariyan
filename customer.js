/* ARiYAN customer account, manual wallet and order UI */
(function(){
'use strict';
var TOKEN_KEY='ariyan_customer_token', USER_KEY='ariyan_customer_user';
var token=localStorage.getItem(TOKEN_KEY)||'', user=null, paymentInfo={}, activePaymentAmount=0;
try{user=JSON.parse(localStorage.getItem(USER_KEY)||'null')}catch(e){user=null}
var $=function(s,r){return (r||document).querySelector(s)};
var esc=function(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})};
function toast(m){var t=$('#toast');if(!t)return;t.textContent=m;t.classList.add('show');clearTimeout(toast._t);toast._t=setTimeout(function(){t.classList.remove('show')},2800)}
async function api(url,body){var opt={method:body===undefined?'GET':'POST',headers:{}};if(token)opt.headers.Authorization='Bearer '+token;if(body!==undefined){opt.headers['Content-Type']='application/json';opt.body=JSON.stringify(body)}var r=await fetch(url,opt),j={};try{j=await r.json()}catch(e){}if(!r.ok){var er=new Error(j.error||'অনুরোধ সম্পন্ন হয়নি');er.payload=j;throw er}return j}
function saveSession(t,u){token=t;user=u;localStorage.setItem(TOKEN_KEY,t);localStorage.setItem(USER_KEY,JSON.stringify(u));syncProfile();watchBanStatus();reportDeviceInfo()}
function clearSession(){token='';user=null;localStorage.removeItem(TOKEN_KEY);localStorage.removeItem(USER_KEY);syncProfile();if(location.hash==='#account')location.hash=''}
function logged(){return !!(token&&user)}
function showBanScreen(info){
  info=info||{};var until=info.banUntil?new Date(info.banUntil).getTime():0,reason=info.banReason||'Admin দ্বারা সাময়িকভাবে বন্ধ',notice=info.banNotice||'Your account has been suspended by the administrator.';
  var old=document.getElementById('ariyanBanScreen');if(old)old.remove();if(window.__ariyanBanTimer)clearInterval(window.__ariyanBanTimer);
  var layer=document.createElement('div');layer.id='ariyanBanScreen';layer.style.cssText='position:fixed;inset:0;z-index:2147483000;background:rgba(3,10,27,.94);display:flex;align-items:center;justify-content:center;padding:18px;font-family:Arial,sans-serif;color:#172033';
  layer.innerHTML='<section style="width:min(440px,100%);background:#fff;border-radius:22px;padding:25px 22px;text-align:center;box-shadow:0 24px 80px #0008"><div style="font-size:48px">⛔</div><h2 style="margin:10px 0;color:#b42335;font-size:25px">ACCOUNT SUSPENDED</h2><p id="ariyanBanNotice" style="color:#53627a;line-height:1.6;margin:8px 0 16px"></p><div style="background:#fff1f2;border:1px solid #fecdd3;border-radius:12px;padding:12px;text-align:left"><b style="display:block;color:#9f1239;font-size:12px;margin-bottom:5px">REASON</b><span id="ariyanBanReason" style="color:#4b5563;font-size:14px"></span></div><div id="ariyanBanCountdown" style="margin:18px 0;padding:15px;background:#f1f5f9;border-radius:12px"><small style="display:block;color:#64748b;font-weight:700;margin-bottom:6px">TIME REMAINING</small><strong id="ariyanBanClock" style="font-size:23px;color:#172554;font-variant-numeric:tabular-nums"></strong></div><button id="ariyanBanLogout" style="width:100%;border:0;border-radius:12px;padding:14px;background:#1d4ed8;color:white;font-size:15px;font-weight:800">LOG OUT</button></section>';
  document.body.appendChild(layer);document.body.style.overflow='hidden';document.getElementById('ariyanBanReason').textContent=reason;document.getElementById('ariyanBanNotice').textContent=notice;
  var clock=document.getElementById('ariyanBanClock'),count=document.getElementById('ariyanBanCountdown');
  function paint(){if(!until){count.innerHTML='<small style="color:#64748b;font-weight:700">SUSPENSION PERIOD</small><strong style="display:block;color:#b42335;margin-top:8px">PERMANENT</strong>';return}var left=Math.max(0,until-Date.now()),d=Math.floor(left/86400000),h=Math.floor(left%86400000/3600000),m=Math.floor(left%3600000/60000),sec=Math.floor(left%60000/1000);clock.textContent=d+'d '+h+'h '+m+'m '+sec+'s';if(left<=0){clock.textContent='00d 00h 00m 00s';clearInterval(window.__ariyanBanTimer);setTimeout(function(){location.reload()},1000)}}
  paint();if(until)window.__ariyanBanTimer=setInterval(paint,1000);
  document.getElementById('ariyanBanLogout').onclick=function(){if(window.__ariyanBanTimer)clearInterval(window.__ariyanBanTimer);clearSession();layer.remove();document.body.style.overflow='';authView('login')};
}
async function deviceDetails(){
  var ua=navigator.userAgent||'',ud=navigator.userAgentData||null,platform=(ud&&ud.platform)||navigator.platform||'',model=(ud&&ud.model)||'',platformVersion='',brand='';
  if(ud&&ud.getHighEntropyValues){try{var hi=await ud.getHighEntropyValues(['model','platform','platformVersion','fullVersionList']);model=hi.model||model;platform=hi.platform||platform;platformVersion=hi.platformVersion||''}catch(_){}}
  var android=/Android/i.test(ua),ios=/iPhone|iPad|iPod/i.test(ua),androidMatch=ua.match(/Android\s+[\d.]+;\s*([^;)]+)/i),uaModel=androidMatch&&androidMatch[1]?androidMatch[1].replace(/\s+Build\/.*/i,'').replace(/\s+wv$/i,'').trim():'';
  function generic(v){return !v||/^(android|linux|k|unknown|generic|mobile|phone|tablet|wv|arm|x86|x86_64)$/i.test(String(v).trim())}
  if(generic(model)&&!generic(uaModel))model=uaModel;
  if(ios&&!model)model=/iPhone/i.test(ua)?'iPhone':/iPad/i.test(ua)?'iPad':'iPod';
  if(android&&generic(model))model='Model hidden by browser';
  if(!android&&!ios&&!model)model=/Windows/i.test(ua)?'Windows device':/Mac/i.test(ua)?'Mac device':/Linux/i.test(ua)?'Linux device':'Unknown device';
  var m=String(model).toLowerCase();
  if(/samsung|^sm-|^sgh-|^gt-/.test(m))brand='Samsung';else if(/infinix/.test(m))brand='Infinix';else if(/tecno/.test(m))brand='TECNO';else if(/redmi|xiaomi|poco/.test(m))brand=/poco/.test(m)?'POCO':/redmi/.test(m)?'Redmi':'Xiaomi';else if(/oppo/.test(m))brand='OPPO';else if(/vivo/.test(m))brand='vivo';else if(/realme/.test(m))brand='realme';else if(/oneplus/.test(m))brand='OnePlus';else if(/pixel/.test(m))brand='Google';else if(ios)brand='Apple';
  if(!brand&&android&&model!=='Model hidden by browser')brand='Android device';
  if(!brand&&android)brand='Not reported by browser';
  var name=model==='Model hidden by browser'?'Android phone':((brand&&model.toLowerCase().indexOf(brand.toLowerCase())===-1&&brand!=='Not reported by browser'&&brand!=='Android device')?brand+' ':'')+model;
  return {deviceName:name,brand:brand,model:model,platform:(platform|| (android?'Android':ios?'iOS':'Unknown'))+(platformVersion?' '+platformVersion:''),userAgent:ua.slice(0,300)}
}
// Google OAuth returns through a server callback that cannot read browser device hints.
// Send browser-available details after the authenticated session is restored as well.
async function reportDeviceInfo(){if(!token)return;try{var info=await deviceDetails();await fetch('/api/customer/device-info',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify({device:info}),cache:'no-store'})}catch(_){}}
function watchBanStatus(){if(!token||window.__ariyanBanWatch)return;window.__ariyanBanWatch=setInterval(async function(){if(!token)return;try{var r=await fetch('/api/customer/me',{headers:{Authorization:'Bearer '+token},cache:'no-store'}),j={};try{j=await r.json()}catch(_){}if(r.status===403&&j.banned)showBanScreen(j);else if(r.status===200&&document.getElementById('ariyanBanScreen')){document.getElementById('ariyanBanScreen').remove();document.body.style.overflow='';clearInterval(window.__ariyanBanTimer)}}catch(_){ }},5000)}

// Keep every product checkout action in sync immediately after registration/login.
function syncBuyNowButtons(){
  var ids=['buyBtn','uidBuy','wmBuy','wlBuy','luBuy','inBuy'];
  var isIn=logged()||!!localStorage.getItem(TOKEN_KEY);
  ids.forEach(function(id){
    var b=document.getElementById(id);if(!b)return;
    b.style.display='';
    b.style.visibility='visible';
    b.style.opacity='1';
    b.textContent=isIn?'Buy Now':'Login';
    b.setAttribute('aria-label',isIn?'Buy Now':'Login');
    b.href='#';
    var warn=document.getElementById(id==='buyBtn'?'loginWarn':id==='uidBuy'?'uidLoginWarn':id==='wmBuy'?'wmLoginWarn':id==='wlBuy'?'wlLoginWarn':id==='luBuy'?'luLoginWarn':'inLoginWarn');
    if(warn)warn.style.display=isIn?'none':'flex';
  });
  try{window.dispatchEvent(new Event('ariyan:customer-session'))}catch(_){}
}

function openMyAccountPage(){
  try{
    if(typeof close==='function') close();
    var m=document.getElementById('ariyanModal');
    if(m){ m.classList.remove('show'); m.style.display='none'; m.setAttribute('aria-hidden','true'); }
    document.body.style.overflow='';
  }catch(e){}
  try{ if(window.google&&google.accounts&&google.accounts.id&&google.accounts.id.cancel) google.accounts.id.cancel(); }catch(e){}
  try{
    var ap=document.getElementById('accPanel');
    if(ap){ ap.classList.remove('show'); ap.setAttribute('aria-hidden','true'); }
  }catch(e){}
  // Navigate via hash so site router shows My Account
  if(location.hash==='#account'){
    try{ window.dispatchEvent(new HashChangeEvent('hashchange')); }catch(e){
      location.hash='';
      setTimeout(function(){ location.hash='account'; }, 10);
    }
  } else {
    location.hash='account';
  }
  setTimeout(function(){
    var av=document.getElementById('acView');
    if(av && (token||localStorage.getItem(TOKEN_KEY))) av.hidden=false;
    window.scrollTo(0,0);
  }, 100);
}

function money(n){var v=Number(n);if(!Number.isFinite(v))v=0;return Number.isInteger(v)?String(v):String(Number(v.toFixed(2)))}
function syncProfile(){syncBuyNowButtons();if(!user){if(window.setProfile)window.setProfile({});if(window.setUIDTopupBalance)window.setUIDTopupBalance(0);renderRank(0,0);return}if(window.setProfile)window.setProfile({loggedIn:true,id:user.userId||'',name:user.name,email:user.email||'',phone:user.phone||'',balance:user.balance,orders:window._ariyanOrderCount||0,codes:0,verified:true,avatar:user.avatar||''});if(window.setUIDTopupBalance)window.setUIDTopupBalance(user.balance);var w=$('.wallet');if(w&&w.lastChild)w.lastChild.textContent=money(user.balance)+'৳';loadRankStats();}
async function refreshMe(){if(!token)return;try{var opt={method:'GET',headers:{Authorization:'Bearer '+token}};var rr=await fetch('/api/customer/me',opt);var j={};try{j=await rr.json()}catch(_e){}if(rr.status===403&&j.banned){showBanScreen(j);return}if(rr.status===401){clearSession();return}if(!rr.ok)return;user=j.user;localStorage.setItem(USER_KEY,JSON.stringify(user));syncProfile()}catch(e){/* network error - keep session */}}
if(token){watchBanStatus();reportDeviceInfo();}
var accountTexts=window.__ACCOUNT_TEXTS||{};function at(k,d){return accountTexts[k]||d;}
// Keep the public header/login branding in sync with the logo saved from Admin Panel.
(function(){
  function applyLogo(root){if(!window.__ARIYAN_SITE_LOGO)return;(root||document).querySelectorAll('[data-site-logo]').forEach(function(img){img.src=window.__ARIYAN_SITE_LOGO});}
  function applyBranding(){fetch('/api/site-branding',{cache:'no-store'}).then(function(r){return r.ok?r.json():null}).then(function(b){if(!b||!b.logo)return;window.__ARIYAN_SITE_LOGO=b.logo;applyLogo(document);document.querySelectorAll('link[rel=icon],link[rel=shortcut icon],link[rel=apple-touch-icon]').forEach(function(link){link.href=b.logo});var og=document.querySelector('meta[property="og:image"]');if(og)og.content=b.logo}).catch(function(){});}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',applyBranding);else applyBranding();
  if(window.MutationObserver){new MutationObserver(function(records){records.forEach(function(rec){rec.addedNodes.forEach(function(n){if(n.nodeType===1){if(n.matches&&n.matches('[data-site-logo]')&&window.__ARIYAN_SITE_LOGO)n.src=window.__ARIYAN_SITE_LOGO;applyLogo(n)}})})}).observe(document.documentElement,{childList:true,subtree:true});}
})();
function renderRank(spent,weekly){
var tiers=[{id:'Bronze',threshold:0,icon:'bronze.png',memberIcon:'bronze.png'},{id:'Silver',threshold:101,icon:'silver.png'},{id:'Gold',threshold:1001,icon:'gold.png'},{id:'Platinum',threshold:5001,icon:'platinum.png'},{id:'Diamond',threshold:10001,icon:'diamond.png'},{id:'Heroic',threshold:25001,icon:'heroic.png'},{id:'Master',threshold:50001,icon:'master.png'},{id:'Grand Master',threshold:100000,icon:'grand-master.png'}];
var rankTextKeys=['acctRankBronze','acctRankSilver','acctRankGold','acctRankPlatinum','acctRankDiamond','acctRankHeroic','acctRankMaster','acctRankGrandMaster'];tiers.forEach(function(t,i){t.label=at(rankTextKeys[i],t.id)});
var idx=0;tiers.forEach(function(t,i){if(spent>=t.threshold)idx=i});var cur=tiers[idx],next=tiers[idx+1],upper=next?next.threshold:cur.threshold+1,lower=cur.threshold,progress=next?Math.max(1,Math.min(100,(spent-lower)/(upper-lower)*100)):100;
var el=function(id){return document.getElementById(id)};
if(el('acRankTitleText'))el('acRankTitleText').textContent=at('acctRankTitle','CURRENT RANK');
var journeyKicker=document.querySelector('.ac-section-kicker');if(journeyKicker)journeyKicker.textContent=at('acctRankJourney','RANK JOURNEY');
if(el('acRankName'))el('acRankName').textContent=cur.label||cur.id;
if(el('acRankBadge'))el('acRankBadge').innerHTML='<img src="'+(cur.memberIcon||cur.icon)+'" alt="'+esc(cur.id)+' rank">';
var memberIcon=document.querySelector('.ac-member-icon');if(memberIcon)memberIcon.innerHTML='<img src="'+(cur.memberIcon||cur.icon)+'" alt="'+esc(cur.id)+' rank">';
if(el('acRankLevel'))el('acRankLevel').textContent='Level '+(idx+1);
if(el('acRankDesc'))el('acRankDesc').textContent=at('acctRankSub','Start your journey from '+(cur.label||cur.id)+'.');
if(el('acRankSpend'))el('acRankSpend').textContent=lower.toLocaleString('en-US')+' - '+(next?next.threshold-1:spent.toLocaleString('en-US'))+' Tk';
if(el('acRankPercent'))el('acRankPercent').textContent=Math.round(progress)+'%';
if(el('acRankProgress'))el('acRankProgress').style.width=progress+'%';
if(el('acRankNext'))el('acRankNext').innerHTML=next?'Need only <b>'+Math.max(0,next.threshold-spent).toLocaleString('en-US')+' Tk</b> to unlock <b>'+(next.label||next.id)+'</b>':'You have reached the highest rank';
if(el('acRankStat'))el('acRankStat').textContent=cur.label||cur.id;
if(el('acMemberName'))el('acMemberName').textContent=(cur.label||cur.id)+' Member';
if(el('acMemberLevel'))el('acMemberLevel').textContent='Level '+(idx+1)+' / Current Rank';
if(el('acJourneyCount'))el('acJourneyCount').textContent=(idx+1)+'/8';
if(el('acRankJourney'))el('acRankJourney').innerHTML=tiers.map(function(t,i){var ranges=['0 - 100 Tk','101 - 1,000 Tk','1,001 - 5,000 Tk','5,001 - 10,000 Tk','10,001 - 25,000 Tk','25,001 - 50,000 Tk','50,001 - 100,000 Tk','100,000+ Tk'];var range=ranges[i];return '<div class="ac-journey-item '+(i===idx?'current':'')+'"><span class="ac-tier-icon"><img src="'+t.icon+'" alt="'+esc(t.label||t.id)+' rank emblem"></span><span><span class="ac-tier-name">'+esc(t.label||t.id)+'</span><span class="ac-tier-range">'+range+'</span></span><span class="ac-tier-state">'+(i===idx?'✓ Current':'🔒 Locked')+'</span></div>'}).join('');
} 
async function loadRankStats(){if(!token)return renderRank(0,0);try{var r=await api('/api/customer/transactions');var tx=r.transactions||[],spent=tx.reduce(function(a,t){return a+(Number(t.amount)<0&&t.type==='purchase'?Math.abs(Number(t.amount)):0)},0),week=tx.reduce(function(a,t){var d=new Date(t.createdAt);return a+(Number(t.amount)<0&&t.type==='purchase'&&d.getTime()>=Date.now()-7*86400000?Math.abs(Number(t.amount)):0)},0);renderRank(spent,week);var stat=$('#acSpendStat');if(stat)stat.textContent=money(spent)+' Tk';var wk=$('#acWeeklyStat');if(wk)wk.textContent=money(week)+' Tk';var ord=$('#acOrders');if(ord)ord.textContent=tx.filter(function(t){return t.type==='purchase'}).length;}catch(e){renderRank(0,0)}}
var style=document.createElement('style');style.textContent=`#acWelcome{margin:14px 0 18px;padding:18px 16px;border:1px solid var(--bd);border-radius:20px;background:var(--card);color:var(--tx)}#acWelcome h2{font-size:clamp(24px,6vw,34px);font-weight:850;letter-spacing:-.04em;margin:5px 0;color:var(--tx)}#acWelcome p{margin:0;color:var(--mu);font-size:14px}#acWelcome .ac-welcome-kicker{font-size:12px;color:var(--v);font-weight:800;letter-spacing:.08em;text-transform:uppercase}#ariyanModal{position:fixed;inset:0;z-index:99999;background:rgba(8,18,40,.66);display:none;align-items:center;justify-content:center;padding:16px}#ariyanModal.show{display:flex}#ariyanModal .am-card{width:min(100%,470px);max-height:88vh;overflow:auto;background:#fff;border-radius:22px;padding:20px;box-shadow:0 20px 70px #0005;color:#172033;font-family:inherit}#ariyanModal .am-head{display:flex;align-items:center;justify-content:space-between;margin-bottom:16px}#ariyanModal h2{font-size:20px;margin:0}#ariyanModal .am-x{border:0;background:var(--card);border:1px solid var(--bd);color:var(--v);border-radius:50%;width:36px;height:36px;font-size:22px}#ariyanModal label{display:block;font-size:13px;font-weight:700;margin:12px 0 6px}#ariyanModal input,#ariyanModal select{width:100%;padding:13px;border:1px solid #cbd5e1;border-radius:11px;font:inherit;background:#fff;color:#111827}#ariyanModal .am-btn{width:100%;border:0;border-radius:12px;padding:13px;background:linear-gradient(135deg,var(--v),var(--v));color:#fff;font-weight:800;margin-top:14px;font:inherit;cursor:pointer}#ariyanModal .am-btn:disabled{opacity:.6}#ariyanModal .am-link{border:0;background:none;color:var(--v);font-weight:700;padding:12px 4px}#ariyanModal .am-note{background:color-mix(in srgb,var(--v) 8%,white);border:1px solid var(--bd);border-radius:12px;padding:12px;font-size:13px;line-height:1.7;margin:10px 0}#ariyanModal .am-row{display:flex;justify-content:space-between;gap:12px;padding:12px 0;border-bottom:1px solid #e5e7eb;font-size:13px}#ariyanModal .am-list{max-height:55vh;overflow:auto}#ariyanModal .am-muted{color:#64748b;font-size:13px}#ariyanModal .am-danger{color:#b91c1c}#ariyanModal .am-success{color:#15803d}#ariyanModal .am-tabs{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px}#ariyanModal .am-tabs button{border:1px solid #cbd5e1;background:#fff;padding:8px 11px;border-radius:9px;font:inherit}`;style.textContent+=`#ariyanModal .am-auth-intro{display:flex;align-items:center;gap:14px;padding:14px;border:1px solid var(--bd);border-radius:16px;background:var(--card);margin-bottom:14px}#ariyanModal .am-auth-icon{width:54px;height:54px;display:grid;place-items:center;border-radius:16px;background:color-mix(in srgb,var(--v) 12%,var(--card));color:var(--v);font-size:25px;font-weight:900}#ariyanModal .am-auth-intro h3{margin:0 0 5px;font-size:20px;color:var(--tx)}#ariyanModal .am-auth-intro p{margin:0;color:var(--mu);font-size:13px}#ariyanModal .am-google-wrap{border:0;border-radius:0;padding:0;margin:12px 0;text-align:center;background:transparent}#ariyanModal .am-google-caption{display:none}#ariyanModal #amGoogleButton{width:100%}#ariyanModal #amGoogleButton>div{width:100%!important}#ariyanModal #amGoogleButton iframe{max-width:100%}#ariyanModal .am-forgot-link{display:block;text-align:left;width:100%;padding:9px 4px 0;margin:0;font-size:14px}#ariyanModal .am-switch{display:block;width:100%;text-align:center;margin:0 0 4px;padding:10px 4px}#ariyanModal .am-divider{display:flex;align-items:center;gap:9px;color:var(--mu);font-size:11px;font-weight:800;margin:16px 0}#ariyanModal .am-divider:before,#ariyanModal .am-divider:after{content:'';height:1px;background:var(--bd);flex:1}#ariyanModal .am-password{position:relative}#ariyanModal .am-password button{position:absolute;right:8px;top:50%;transform:translateY(-50%);border:0;background:transparent;color:var(--v);font-weight:700;padding:6px}#ariyanModal .am-password input{padding-right:62px}#ariyanModal .am-auth-trust{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:16px 0;text-align:center}#ariyanModal .am-auth-trust div{display:flex;flex-direction:column;align-items:center;gap:4px}#ariyanModal .am-auth-trust b{font-size:20px;color:var(--v);background:color-mix(in srgb,var(--v) 10%,var(--card));width:42px;height:42px;border-radius:50%;display:grid;place-items:center}#ariyanModal .am-auth-trust strong{font-size:13px;color:var(--tx)}#ariyanModal .am-auth-trust small{font-size:11px;color:var(--mu)}#ariyanModal .am-safe{display:flex;align-items:center;gap:12px;padding:12px;border-radius:13px;border:1px solid var(--bd);background:color-mix(in srgb,var(--v) 7%,var(--card));margin:12px 0}#ariyanModal .am-safe>b{width:38px;height:38px;border-radius:11px;background:var(--v);color:#fff;display:grid;place-items:center;font-size:20px}#ariyanModal .am-safe div{display:flex;flex-direction:column;gap:3px}#ariyanModal .am-safe strong{font-size:13px;color:var(--v)}#ariyanModal .am-safe small{font-size:12px;color:var(--mu)}#ariyanModal .am-switch{width:100%;text-align:center}`;
document.head.appendChild(style);
var fullCss=document.createElement('style');
fullCss.textContent='#ariyanModal.pay-full{padding:0;align-items:stretch;justify-content:stretch;background:#eef2f7}'+
'#ariyanModal.pay-full .am-card{width:100%;max-width:100%;max-height:100%;height:100%;border-radius:0;padding:0;box-shadow:none;overflow:auto;display:flex;flex-direction:column;background:#eef2f7}'+
'#ariyanModal.pay-full .am-head{display:none}'+
'#ariyanModal.pay-full #amBody{flex:1;overflow:auto;padding:0;margin:0;background:#eef2f7}'+
'#ariyanModal.pay-full .ariyan-detail-wrap{margin:0;min-height:100%;padding:10px 14px 32px;border-radius:0;background:#eef2f7;box-sizing:border-box}'+
'#ariyanModal.pay-full .ariyan-detail-topbar{border-radius:12px;margin:0 0 12px;border:1px solid #e5eaf2;position:sticky;top:0}'+
'#ariyanModal.pay-full .ariyan-detail-logo-row .brand-chip,'+
'#ariyanModal.pay-full .ariyan-detail-site-logo,'+
'#ariyanModal.pay-full .ariyan-detail-amt{margin-left:0;margin-right:0}'+
'#ariyanModal.pay-full .ariyan-detail-card{margin-left:0;margin-right:0}';

fullCss.textContent+=`
#ariyanModal.auth-full{padding:0;background:#f0f4ff;align-items:stretch;justify-content:stretch}
#ariyanModal.auth-full .am-card{width:100%;max-width:none;height:100%;max-height:100%;border-radius:0;padding:0;background:#f0f4ff;box-shadow:none;overflow:auto}
#ariyanModal.auth-full .am-head{display:none}
#ariyanModal.auth-full #amBody{padding:20px 14px 28px;min-height:100%;box-sizing:border-box;background:#f0f4ff}
#ariyanModal.auth-full #amBody>*{box-sizing:border-box}
#ariyanModal.auth-full .am-auth-intro{display:block;background:#fff;border:1px solid #d2dfef;border-radius:16px 16px 0 0;margin:0;padding:24px 18px 12px}
#ariyanModal.auth-full .am-auth-intro h3{font-size:32px;font-weight:850;line-height:1.15;color:#050505;margin:0 0 8px}
#ariyanModal.auth-full .am-auth-intro p{font-size:18px;color:#111;margin:0;line-height:1.35}
#ariyanModal.auth-full #amAuth{background:#fff;border:1px solid #d2dfef;border-top:0;border-bottom:0;padding:12px 18px 0;margin:0}
#ariyanModal.auth-full #amAuth label{font-family:Georgia,serif;font-size:18px;color:#111;font-weight:700;margin:12px 0 7px}
#ariyanModal.auth-full #amAuth input{height:54px;padding:0 14px;border:2px solid #adc5e5;border-radius:12px;font-size:18px;box-shadow:0 2px 5px #00000008}
#ariyanModal.auth-full #amAuth .am-password input{padding-right:60px}
#ariyanModal.auth-full #amAuth .am-btn{height:56px;border-radius:12px;background:#2e63c6;font-size:18px;font-weight:500;margin-top:18px}
#ariyanModal.auth-full .am-divider{margin:28px 18px 18px;color:#8b929e;font-size:13px}
#ariyanModal.auth-full .am-google-wrap{margin:0 auto;padding:0 18px 14px;background:#fff;border-left:1px solid #d2dfef;border-right:1px solid #d2dfef}
#ariyanModal.auth-full #amGoogleButton{width:min(100%,390px);margin:0 auto}
#ariyanModal.auth-full #amGoogleButton>div{width:100%!important}
#ariyanModal.auth-full .am-forgot-link{background:#fff;border-left:1px solid #d2dfef;border-right:1px solid #d2dfef;padding:12px 18px;text-align:center;font-family:Georgia,serif;font-size:18px}
#ariyanModal.auth-full .am-switch{background:#fff;border:1px solid #d2dfef;border-top:0;border-radius:0 0 16px 16px;margin:0;padding:14px 18px 24px;font-family:Georgia,serif;font-size:16px}
#ariyanModal.auth-full .am-auth-trust{background:#fff;border:1px solid #d2dfef;border-top:0;margin:0;padding:4px 18px 18px}
#ariyanModal.auth-full .am-safe{background:#fff;border:1px solid #d2dfef;margin:0 0 18px;border-radius:0 0 16px 16px;padding:12px 18px}
#ariyanModal.auth-full .am-safe strong{color:#2563eb}
#ariyanModal.auth-full .am-muted#amErr{background:#fff;padding:0 18px}
#ariyanModal.auth-full #amAuth input::placeholder{color:#9299a1}
@media(min-width:600px){#ariyanModal.auth-full #amBody{padding:26px 6vw}#ariyanModal.auth-full .am-auth-intro,#ariyanModal.auth-full #amAuth,#ariyanModal.auth-full .am-google-wrap,#ariyanModal.auth-full .am-forgot-link,#ariyanModal.auth-full .am-switch,#ariyanModal.auth-full .am-auth-trust,#ariyanModal.auth-full .am-safe{padding-left:28px;padding-right:28px}}
`;

/* Reference-matched fullscreen login/register layout */
fullCss.textContent+=`
#ariyanModal.auth-full{padding:0;background:#f1f4ff;align-items:stretch;justify-content:stretch}
#ariyanModal.auth-full .am-card{width:100%;max-width:none;height:100%;max-height:100%;border-radius:0;padding:0;background:#f1f4ff;box-shadow:none;overflow:auto}
#ariyanModal.auth-full .am-head{display:none}
#ariyanModal.auth-full #amBody{padding:5.2vw 4.8vw 6vw;min-height:100%;box-sizing:border-box;background:#f1f4ff}
#ariyanModal.auth-full .am-auth-intro{display:block;background:#fff;border:1px solid #cbd9eb;border-bottom:0;border-radius:18px 18px 0 0;margin:0;padding:7vw 4vw 2vw}
#ariyanModal.auth-full .am-auth-intro h3{font-size:clamp(27px,5.1vw,42px);font-weight:850;line-height:1.12;color:#050505;margin:0 0 8px}
#ariyanModal.auth-full .am-auth-intro p{font-size:clamp(15px,3.0vw,22px);color:#111;margin:0;line-height:1.35}
#ariyanModal.auth-full #amAuth{background:#fff;border:1px solid #cbd9eb;border-top:0;border-bottom:0;padding:2vw 4vw 0;margin:0}
#ariyanModal.auth-full #amAuth label{display:block;font-family:Georgia,serif;font-size:clamp(15px,3.2vw,22px);color:#101010;font-weight:700;margin:2.5vw 0 1vw}
#ariyanModal.auth-full #amAuth input{width:100%;height:clamp(54px,9.5vw,74px);padding:0 3vw;border:2px solid #adc5e5;border-radius:12px;font-size:clamp(15px,3.2vw,22px);box-shadow:0 2px 5px #00000008;box-sizing:border-box}
#ariyanModal.auth-full #amAuth .am-password input{padding-right:60px}
#ariyanModal.auth-full #amAuth .am-btn{height:clamp(56px,10vw,78px);border-radius:12px;background:#2e63c6;font-size:clamp(16px,3.3vw,23px);font-weight:500;margin-top:4vw;width:100%}
#ariyanModal.auth-full .am-divider{margin:8vw 4vw 5vw;color:#8b929e;font-size:clamp(12px,2.5vw,18px);font-weight:700}
#ariyanModal.auth-full .am-google-wrap{margin:0;padding:0 4vw 3vw;background:#fff;border-left:1px solid #cbd9eb;border-right:1px solid #cbd9eb}
#ariyanModal.auth-full #amGoogleButton{width:min(100%,390px);margin:0 auto}
#ariyanModal.auth-full #amGoogleButton>div{width:100%!important}
#ariyanModal.auth-full .am-forgot-link{background:#fff;border-left:1px solid #cbd9eb;border-right:1px solid #cbd9eb;padding:3vw 4vw;text-align:center;font-family:Georgia,serif;font-size:clamp(17px,3.4vw,25px);color:#2b5d9e;font-weight:700}
#ariyanModal.auth-full .am-switch{background:#fff;border:1px solid #cbd9eb;border-top:0;border-radius:0 0 18px 18px;margin:0;padding:3vw 4vw 5vw;font-family:Georgia,serif;font-size:clamp(15px,3vw,22px);font-weight:700;text-align:center}
#ariyanModal.auth-full .am-auth-trust{background:#fff;border:1px solid #cbd9eb;border-top:0;margin:0;padding:1vw 4vw 4vw}
#ariyanModal.auth-full .am-safe{background:#fff;border:1px solid #cbd9eb;margin:0 0 18px;border-radius:0 0 18px 18px;padding:3vw 4vw}
#ariyanModal.auth-full .am-safe strong{color:#2563eb}
#ariyanModal.auth-full .am-muted#amErr{background:#fff;padding:0 4vw}
#ariyanModal.auth-full #amAuth input::placeholder{color:#9299a1}
#ariyanModal.auth-full #amAuth:has(#amConfirm){display:grid;grid-template-columns:1fr 1fr;column-gap:2vw}
#ariyanModal.auth-full #amAuth:has(#amConfirm)>label,#ariyanModal.auth-full #amAuth:has(#amConfirm)>input{grid-column:1/-1}
#ariyanModal.auth-full #amAuth:has(#amConfirm) .am-password-row{grid-column:1/-1;display:grid;grid-template-columns:1fr 1fr;gap:2vw}
#ariyanModal.auth-full #amAuth:has(#amConfirm) .am-password-row label{margin:2.5vw 0 1vw}
#ariyanModal.auth-full #amAuth:has(#amConfirm) .am-btn{grid-column:1/-1}
@media(min-width:600px){#ariyanModal.auth-full #amBody{padding:26px 5vw}#ariyanModal.auth-full .am-auth-intro,#ariyanModal.auth-full #amAuth,#ariyanModal.auth-full .am-google-wrap,#ariyanModal.auth-full .am-forgot-link,#ariyanModal.auth-full .am-switch,#ariyanModal.auth-full .am-auth-trust,#ariyanModal.auth-full .am-safe{padding-left:32px;padding-right:32px}}
`;

/* Keep password recovery steps visually consistent with the existing blue-white auth layout */
fullCss.textContent+=`
#ariyanModal.auth-full #amRecoveryEmail,#ariyanModal.auth-full #amRecoveryOtp,#ariyanModal.auth-full #amRecoveryNew{background:#fff;border:1px solid #cbd9eb;border-top:0;border-bottom:0;padding:2vw 4vw 4vw;margin:0}
#ariyanModal.auth-full #amRecoveryEmail label,#ariyanModal.auth-full #amRecoveryOtp label,#ariyanModal.auth-full #amRecoveryNew label{display:block;font-family:Georgia,serif;font-size:clamp(15px,3.2vw,22px);color:#101010;font-weight:700;margin:2.5vw 0 1vw}
#ariyanModal.auth-full #amRecoveryEmail input,#ariyanModal.auth-full #amRecoveryOtp input,#ariyanModal.auth-full #amRecoveryNew input{width:100%;height:clamp(54px,9.5vw,74px);padding:0 3vw;border:2px solid #adc5e5;border-radius:12px;font-size:clamp(15px,3.2vw,22px);box-sizing:border-box}
#ariyanModal.auth-full #amRecoveryEmail .am-btn,#ariyanModal.auth-full #amRecoveryOtp .am-btn,#ariyanModal.auth-full #amRecoveryNew .am-btn{width:100%;height:clamp(56px,10vw,78px);border-radius:12px;background:#2e63c6;font-size:clamp(16px,3.3vw,23px);font-weight:500;margin-top:4vw}
#ariyanModal.auth-full #amBody>.am-note{background:#fff;border:1px solid #cbd9eb;border-bottom:0;border-radius:18px 18px 0 0;padding:5vw 4vw 2vw;margin:0;color:#172033;font-size:clamp(14px,2.8vw,19px);line-height:1.6}
#ariyanModal.auth-full #amBody>.am-row,#ariyanModal.auth-full #amBody>.am-muted,#ariyanModal.auth-full #amBody>button.am-link{background:#fff;border-left:1px solid #cbd9eb;border-right:1px solid #cbd9eb;padding:2vw 4vw;margin:0}
#ariyanModal.auth-full #amBody>button.am-link:last-child{border-bottom:1px solid #cbd9eb;border-radius:0 0 18px 18px}
`;

/* Latest mobile reference: website logo bar stays visible above the auth card */
fullCss.textContent+=`
#ariyanModal.auth-full .am-card{display:flex;flex-direction:column}
#ariyanModal.auth-full .am-auth-sitebar{display:flex;align-items:center;justify-content:space-between;gap:12px;flex:0 0 auto;background:#fff;padding:14px 16px;border-bottom:1px solid #dce5f2;min-height:72px;box-sizing:border-box}
#ariyanModal.auth-full .am-site-logo{display:flex;align-items:center;max-width:72%;height:58px}
#ariyanModal.auth-full .am-site-logo img{display:block;width:auto;max-width:100%;height:100%;object-fit:contain}
#ariyanModal.auth-full .am-site-login{border:0;border-radius:9px;background:#2e63c6;color:#fff;padding:10px 18px;font:500 16px Arial,sans-serif;cursor:pointer}
#ariyanModal.auth-full #amBody{flex:1;overflow:auto;padding:5.2vw 4.8vw 6vw}
#ariyanModal.auth-full .am-auth-intro{border-radius:14px 14px 0 0}
#ariyanModal.auth-full .am-switch{line-height:1.45}
`;

fullCss.textContent+=`
/* User requested: fixed/sticky site logo bar, thin form controls, reference typography and no password visibility toggles */
#ariyanModal.auth-full .am-card{overflow:hidden!important}
#ariyanModal.auth-full .am-auth-sitebar{position:sticky;top:0;z-index:100;box-shadow:0 1px 2px #00000005;min-height:68px;padding:10px 14px!important}
#ariyanModal.auth-full .am-site-logo{height:54px!important;max-width:72%!important}
#ariyanModal.auth-full .am-site-login{font-size:16px!important;font-weight:400!important;padding:8px 16px!important;border-radius:8px!important}
#ariyanModal.auth-full #amBody{overflow-y:auto;overscroll-behavior:contain;flex:1;min-height:0}
#ariyanModal.auth-full #amAuth label{font-family:Georgia,"Times New Roman",serif!important;font-weight:700!important}
#ariyanModal.auth-full #amAuth input{height:clamp(46px,8.2vw,62px)!important;border:1.5px solid #a9c2e3!important;border-radius:9px!important;font-size:clamp(16px,3.4vw,22px)!important;padding:0 16px!important;box-shadow:0 1px 3px #0000000a!important}
#ariyanModal.auth-full #amAuth .am-btn{height:clamp(50px,8.8vw,66px)!important;font-size:clamp(17px,3.5vw,23px)!important;border-radius:9px!important;font-weight:400!important}
#ariyanModal.auth-full .am-password-row{gap:12px!important}
#ariyanModal.auth-full .am-password-field label{font-size:clamp(15px,3vw,20px)!important}
#ariyanModal.auth-full #amGoogleButton{width:min(72%,390px)!important;margin:0 auto!important}
#ariyanModal.auth-full .am-google-custom{width:100%;min-height:54px;border:1px solid #9bb6de;border-radius:8px;background:#2e63c6;color:white;display:flex;align-items:center;justify-content:center;gap:14px;font:400 clamp(15px,3.1vw,21px) Arial,sans-serif;box-shadow:0 1px 3px #0002;cursor:pointer;padding:10px 16px}
#ariyanModal.auth-full .am-google-custom svg{width:25px;height:25px;flex:0 0 25px}
#ariyanModal.auth-full .am-google-custom:active{filter:brightness(.94)}
#ariyanModal.auth-full .am-google-wrap{padding-bottom:14px!important}
#ariyanModal.auth-full .am-divider{font-family:Georgia,"Times New Roman",serif!important}
#ariyanModal.auth-full .am-forgot-link,#ariyanModal.auth-full .am-switch{font-family:Georgia,"Times New Roman",serif!important}
#ariyanModal.auth-full .am-password button{display:none!important}
/* Compact controls: thinner cards/fields and smaller typography, mobile-first. */
#ariyanModal.auth-full #amBody{padding-left:6vw!important;padding-right:6vw!important}
#ariyanModal.auth-full .am-auth-intro{padding:5.5vw 4vw 2vw!important}
#ariyanModal.auth-full .am-auth-intro h3{font-size:clamp(24px,4.6vw,34px)!important}
#ariyanModal.auth-full .am-auth-intro p{font-size:clamp(14px,2.8vw,18px)!important}
#ariyanModal.auth-full #amAuth{padding:1vw 4vw 0!important}
#ariyanModal.auth-full #amAuth label{font-size:clamp(14px,2.8vw,18px)!important;margin:2vw 0 .8vw!important}
#ariyanModal.auth-full #amAuth input{height:clamp(44px,7.5vw,56px)!important;border-width:1.5px!important;border-radius:8px!important;font-size:clamp(14px,2.8vw,18px)!important;padding-left:12px!important}
#ariyanModal.auth-full #amAuth .am-btn{height:clamp(48px,8vw,58px)!important;font-size:clamp(15px,2.9vw,19px)!important;border-radius:8px!important;margin-top:3vw!important}
#ariyanModal.auth-full .am-divider{font-size:clamp(11px,2.2vw,14px)!important;margin:6vw 3vw 3vw!important}
#ariyanModal.auth-full .am-google-wrap{padding:0 3vw 2.5vw!important}
#ariyanModal.auth-full #amGoogleButton{width:min(78%,330px)!important;margin:0 auto!important;min-height:40px!important;display:flex!important;justify-content:center!important}
#ariyanModal.auth-full #amGoogleButton iframe{width:100%!important;max-width:100%!important}
#ariyanModal.auth-full .am-forgot-link{font-size:clamp(15px,2.9vw,19px)!important;padding:2.5vw 3vw!important}
#ariyanModal.auth-full .am-switch{font-size:clamp(14px,2.7vw,18px)!important;padding:2.5vw 3vw 4vw!important}
#ariyanModal.auth-full #amAuth:has(#amConfirm) .am-password-row label{font-size:clamp(13px,2.5vw,16px)!important}

`;
/* Final compact-auth refinement: slimmer cards, controls and lighter/smaller type */
fullCss.textContent+=`
#ariyanModal.auth-full #amBody{padding-left:8vw!important;padding-right:8vw!important}
#ariyanModal.auth-full .am-auth-intro{padding:4.5vw 3.5vw 1.8vw!important}
#ariyanModal.auth-full .am-auth-intro h3{font-size:clamp(22px,4.2vw,30px)!important;font-weight:750!important}
#ariyanModal.auth-full .am-auth-intro p{font-size:clamp(13px,2.6vw,16px)!important;font-weight:400!important}
#ariyanModal.auth-full #amAuth{padding:1vw 3.5vw 0!important}
#ariyanModal.auth-full #amAuth label{font-size:clamp(13px,2.5vw,16px)!important;font-weight:600!important;margin:1.8vw 0 .7vw!important}
#ariyanModal.auth-full #amAuth input{height:clamp(40px,7vw,50px)!important;border:1px solid #a9c2e3!important;border-radius:7px!important;font-size:clamp(13px,2.5vw,16px)!important;font-weight:400!important;padding:0 11px!important}
#ariyanModal.auth-full #amAuth .am-btn{height:clamp(44px,7.4vw,54px)!important;font-size:clamp(14px,2.6vw,17px)!important;font-weight:400!important;border-radius:7px!important;margin-top:2.5vw!important}
#ariyanModal.auth-full .am-divider{font-size:clamp(10px,2vw,12px)!important;margin:5vw 2.5vw 2.5vw!important;font-weight:600!important}
#ariyanModal.auth-full .am-google-wrap{padding:0 2.5vw 2vw!important}
#ariyanModal.auth-full #amGoogleButton{width:min(74%,300px)!important}
#ariyanModal.auth-full .am-google-custom{min-height:44px!important;font-size:clamp(13px,2.5vw,16px)!important;font-weight:400!important;border-radius:7px!important;gap:10px!important;padding:8px 12px!important}
#ariyanModal.auth-full .am-google-custom svg{width:22px!important;height:22px!important;flex-basis:22px!important}
#ariyanModal.auth-full .am-forgot-link{font-size:clamp(14px,2.5vw,17px)!important;font-weight:600!important;padding:2vw 3vw!important}
#ariyanModal.auth-full .am-switch{font-size:clamp(13px,2.4vw,16px)!important;font-weight:600!important;padding:2vw 3vw 3.2vw!important}
#ariyanModal.auth-full #amAuth:has(#amConfirm) .am-password-row{gap:1.6vw!important}
#ariyanModal.auth-full #amAuth:has(#amConfirm) .am-password-row label{font-size:clamp(12px,2.3vw,15px)!important;font-weight:600!important}
#ariyanModal.auth-full .am-auth-trust{padding:1vw 3.5vw 3vw!important}
#ariyanModal.auth-full .am-safe{padding:2.5vw 3.5vw!important}
@media(min-width:600px){#ariyanModal.auth-full #amBody{padding-left:6vw!important;padding-right:6vw!important}}
`;
/* Keep the branding bar exclusive to the full-screen login/register view.
   Without this, the unstyled logo image expands inside every other modal. */
fullCss.textContent += `
#ariyanModal .am-auth-sitebar{display:none!important}
#ariyanModal.auth-full .am-auth-sitebar{display:flex!important}
`;
document.head.appendChild(fullCss);
var modal=document.createElement('div');modal.id='ariyanModal';modal.innerHTML='<div class="am-card" role="dialog" aria-modal="true"><div class="am-head"><h2 id="amTitle">ARiYAN</h2><button class="am-x" type="button" aria-label="Close">×</button></div><div class="am-auth-sitebar"><a href="/" class="am-site-logo"><img src="Main logo.jpg" data-site-logo alt="No 1 Topup Center"></a><button type="button" class="am-site-login">Login</button></div><div id="amBody"></div></div>';document.body.appendChild(modal);
var authHistoryPushed=false;
window.addEventListener('popstate',function(){if(authHistoryPushed){authHistoryPushed=false;close()}});
var siteLoginBtn=$('.am-site-login',modal);if(siteLoginBtn)siteLoginBtn.onclick=function(){authView('login')};
$('.am-x',modal).onclick=close;modal.addEventListener('click',function(e){if(e.target===modal)close()});
// Payment-method buttons are bound directly by methodsPage() and orderMethodsPage().
function open(title,html,opts){
  opts=opts||{};
  $('#amTitle').textContent=title;
  $('#amBody').innerHTML=html;
  modal.style.display='flex';
  modal.classList.add('show');
  if(opts.full){
    modal.classList.add('pay-full');
    if(opts.auth)modal.classList.add('auth-full');else modal.classList.remove('auth-full');
    try{ document.body.style.overflow='hidden'; document.body.classList.add('modal-open'); }catch(e){}
  } else {
    modal.classList.remove('pay-full');
    modal.classList.remove('auth-full');
  }
}
function close(){
  var hadAuthHistory=authHistoryPushed;authHistoryPushed=false;
  modal.classList.remove('show');
  modal.classList.remove('pay-full');
  modal.classList.remove('auth-full');
  modal.style.display='none';
  try{ document.body.style.overflow=''; document.body.classList.remove('modal-open'); }catch(e){}
  if(hadAuthHistory){try{history.back()}catch(e){}}
}
function forceCloseLogin(){
  close();
  modal.style.display='none';
  modal.classList.remove('show');
  var m=document.getElementById('ariyanModal');
  if(m){ m.classList.remove('show'); m.style.display='none'; }
  try{ document.body.style.overflow=''; document.body.classList.remove('modal-open'); }catch(e){}
}

 function setupGoogleButton(){
   var host=$('#amGoogleButton');if(!host)return;
   // Render the custom Google OAuth button immediately; do not wait for the config API.
   host.innerHTML='<button type="button" class="am-google-custom" id="amGoogleOAuthStart"><svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#4285F4" d="M43.6 24.5c0-1.4-.1-2.8-.4-4.1H24v7.8h11c-.5 2.5-2 4.6-4.2 6v5h6.8c4-3.7 6-9 6-14.7z"/><path fill="#34A853" d="M24 44c5.5 0 10.1-1.8 13.5-4.8l-6.8-5c-1.8 1.2-4 1.9-6.7 1.9-5.2 0-9.6-3.5-11.2-8.2H4.8v5.2C8.2 39.1 15.5 44 24 44z"/><path fill="#FBBC05" d="M12.8 27.9a12 12 0 0 1 0-7.8v-5.2H4.8a20 20 0 0 0 0 18.2z"/><path fill="#EA4335" d="M24 12.1c3 0 5.7 1 7.8 3.1l5.8-5.8C34.1 5.9 29.5 4 24 4 15.5 4 8.2 8.9 4.8 14.9l8 5.2C14.4 15.6 18.8 12.1 24 12.1z"/></svg><span>Login with Google</span></button>';
   var btn=$('#amGoogleOAuthStart');if(btn)btn.onclick=function(){window.location.assign('/auth/google/start')};
 }
function passwordRecoveryView(){
  var email='',resetToken='',timer=null,seconds=60;
  function stopTimer(){if(timer){clearInterval(timer);timer=null}}
  function showEmail(message){stopTimer();open('Password Recovery',`<div class="am-note">Enter the email address registered with your account. We will send a 6-digit verification code.</div><form id="amRecoveryEmail"><label>Email</label><input name="email" type="email" required autocomplete="email" placeholder="Enter your registered email" value="${esc(email)}"><button class="am-btn" type="submit">Next</button></form><div class="am-muted" id="amRecoveryMsg" role="status">${esc(message||'')}</div><button type="button" class="am-link" id="amRecoveryBack">Back to Login</button>`,{full:true,auth:true});
    $('#amRecoveryBack').onclick=function(){authView('login')};
    $('#amRecoveryEmail').onsubmit=async function(e){e.preventDefault();var btn=$('button[type=submit]',this);email=cleanRecoveryEmail(new FormData(this).get('email'));if(!email){$('#amRecoveryMsg').textContent='একটি সঠিক Email Address লিখুন।';return}btn.disabled=true;try{var result=await api('/api/auth/password/otp/request',{email:email});showOtp(result.message||'আপনার Email-এ OTP পাঠানো হয়েছে।')}catch(err){$('#amRecoveryMsg').textContent=err.message}finally{btn.disabled=false}};
  }
  function cleanRecoveryEmail(value){return String(value||'').trim().toLowerCase()}
  function showOtp(message){
    seconds=60;stopTimer();var otpLocked=false;open('Verify Email OTP',`<div class="am-note">${esc(message||'আপনার Email-এ ৬ সংখ্যার OTP পাঠানো হয়েছে।')}<br>৬ সংখ্যার কোডটি লিখুন। OTP ৬০ সেকেন্ড কার্যকর থাকবে।</div><form id="amRecoveryOtp"><label>6-Digit OTP</label><input name="code" type="text" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" required placeholder="Enter OTP"><button class="am-btn" type="submit">Verify OTP</button></form><div class="am-row"><span class="am-muted">OTP expires in</span><strong id="amOtpCountdown">01:00</strong></div><div class="am-muted" id="amRecoveryMsg" role="status"></div><button type="button" class="am-link" id="amResendOtp" disabled>Resend OTP</button><button type="button" class="am-link" id="amChangeEmail">Change Email</button>`,{full:true,auth:true});
    function paint(){var el=$('#amOtpCountdown');if(el)el.textContent='00:'+String(seconds).padStart(2,'0');var resend=$('#amResendOtp');if(resend)resend.disabled=seconds>0;if(seconds<=0){stopTimer();var msg=$('#amRecoveryMsg');if(msg)msg.textContent='OTP-এর সময় শেষ। নতুন OTP পাঠান।'}}
    paint();timer=setInterval(function(){seconds=Math.max(0,seconds-1);paint()},1000);
    $('#amRecoveryOtp').onsubmit=async function(e){e.preventDefault();var btn=$('button[type=submit]',this),code=new FormData(this).get('code');btn.disabled=true;try{var result=await api('/api/auth/password/otp/verify',{email:email,code:code});resetToken=result.resetToken;showNewPassword()}catch(err){$('#amRecoveryMsg').textContent=err.message;if(err.payload&&err.payload.attemptsLeft!==undefined)$('#amRecoveryMsg').textContent+=' ('+err.payload.attemptsLeft+' attempts left)';if(err.payload&&err.payload.attemptsLeft===0){otpLocked=true;seconds=0;stopTimer();paint();$('#amRecoveryOtp').querySelector('button[type=submit]').disabled=true}}finally{btn.disabled=otpLocked}};
    $('#amResendOtp').onclick=async function(){if(seconds>0)return;var btn=this;btn.disabled=true;try{var result=await api('/api/auth/password/otp/request',{email:email});showOtp(result.message||'নতুন OTP পাঠানো হয়েছে।')}catch(err){$('#amRecoveryMsg').textContent=err.message;var wait=err.payload&&err.payload.retryAfter;if(wait){seconds=wait;paint();timer=setInterval(function(){seconds=Math.max(0,seconds-1);paint()},1000)}else btn.disabled=false}};
    $('#amChangeEmail').onclick=function(){showEmail('')};
  }
  function showNewPassword(){
    stopTimer();open('Create New Password',`<div class="am-note am-success">Email verification successful. এখন নতুন Password সেট করুন।</div><form id="amRecoveryNew"><label>New Password</label><input name="password" type="password" required minlength="8" maxlength="128" autocomplete="new-password" placeholder="Enter new password"><label>Confirm New Password</label><input name="confirm" type="password" required minlength="8" maxlength="128" autocomplete="new-password" placeholder="Confirm new password"><button class="am-btn" type="submit">Update Password</button></form><div class="am-muted" id="amRecoveryMsg" role="status"></div>`,{full:true,auth:true});
    $('#amRecoveryNew').onsubmit=async function(e){e.preventDefault();var form=this,values=new FormData(form),password=String(values.get('password')||''),confirm=String(values.get('confirm')||''),btn=$('button[type=submit]',form);if(password!==confirm){$('#amRecoveryMsg').textContent='দুইটি Password মিলছে না।';return}if(password.length<8){$('#amRecoveryMsg').textContent='Password কমপক্ষে ৮ অক্ষরের হতে হবে।';return}btn.disabled=true;try{await api('/api/auth/password/reset',{email:email,resetToken:resetToken,password:password});resetToken='';open('Password Updated','<div class="am-note am-success">Password সফলভাবে পরিবর্তন হয়েছে। এখন নতুন Password দিয়ে Login করুন।</div><button class="am-btn" id="amRecoveryLogin">Back to Login</button>',{full:true,auth:true});$('#amRecoveryLogin').onclick=function(){authView('login')}}catch(err){$('#amRecoveryMsg').textContent=err.message}finally{btn.disabled=false}};
  }
  showEmail('');
}

function authView(mode){
  if(!authHistoryPushed){try{history.pushState({ariyanAuthBack:true},'',location.href);authHistoryPushed=true}catch(e){}}
  var reg=mode==='register';
  var html=`<div class="am-auth-intro"><div><h3>${reg?'Register':'Login'}</h3><p>${reg?'Enter your information to create an account':'Login or register an account to continue'}</p></div></div>
  <form id="amAuth">${reg?`<label>${esc(at('acctNameLabel','Full Name'))}</label><input name="name" maxlength="70" required autocomplete="name" placeholder="${esc(at('acctNamePlaceholder','Name'))}"><label>${esc(at('acctPhoneLabel','Phone'))}</label><input name="phone" maxlength="24" required autocomplete="tel" placeholder="${esc(at('acctPhonePlaceholder','Phone'))}">`:''}
  <label>${esc(at('acctEmailLabel','Email'))}</label><input name="email" type="email" required autocomplete="email" placeholder="${esc(at('acctEmailPlaceholder','Email'))}">
  ${reg?`<div class="am-password-row"><div class="am-password-field"><label>${esc(at('acctPasswordLabel','Password'))}</label><div class="am-password"><input id="amPassword" name="password" type="password" required minlength="8" maxlength="128" autocomplete="new-password" placeholder="Password"></div></div><div class="am-password-field"><label>${esc(at('acctConfirmLabel','Confirm Password'))}</label><div class="am-password"><input id="amConfirm" name="confirm" type="password" required minlength="8" maxlength="128" autocomplete="new-password" placeholder="Confirm Password"></div></div></div>`:`<label>${esc(at('acctPasswordLabel','Password'))}</label><div class="am-password"><input id="amPassword" name="password" type="password" required minlength="8" maxlength="128" autocomplete="current-password" placeholder="Password"></div>`}
  <button class="am-btn" type="submit">${reg?'Register':'Login'}</button></form>
  <div class="am-divider"><span>${reg?'OR SIGN UP WITH CREDENTIALS':'OR SIGN IN WITH CREDENTIALS'}</span></div>
  <div class="am-google-wrap"><div id="amGoogleButton"></div></div>
  ${!reg?`<button type="button" class="am-link am-forgot-link" id="amForgot">${esc(at('acctForgotText','Forget Password?'))}</button>`:''}
  <div class="am-switch" style="margin-top:-14px;padding-top:2px"><span style="color:#000;cursor:default">${reg?'Already member?':esc(at('acctNewUserText','New user AURA ARiYAN X Topup?'))}</span> <button type="button" class="am-switch-action" id="amSwitch" style="border:0;background:transparent;padding:0;margin:0;font:inherit;font-weight:inherit;color:var(--v);cursor:pointer;text-decoration:none">${reg?'Login Now':'Register Now'}</button></div><div class="am-muted" id="amErr" role="status" style="margin-top:4px"></div>
  <div class="am-auth-trust"><div><b>⚡</b><strong>${esc(at('acctFastTitle','Fast'))}</strong><small>${esc(at('acctFastSub','Instant access'))}</small></div><div><b>✓</b><strong>${esc(at('acctSecureTitle','Secure'))}</strong><small>${esc(at('acctSecureSub','Safe login'))}</small></div><div><b>♥</b><strong>${esc(at('acctTrustedTitle','Trusted'))}</strong><small>${esc(at('acctTrustedSub','Easy & reliable'))}</small></div></div>
  <div class="am-safe"><b>✓</b><div><strong>${esc(at('acctSafeTitle','Your data is safe'))}</strong><small>${esc(at('acctSafeSub','Secure authentication protects your account.'))}</small></div></div>`;
  open(reg?'Register':'Login',html,{full:true,auth:true});setupGoogleButton();
  var forgot=$('#amForgot');if(forgot)forgot.onclick=passwordRecoveryView;
  $('#amSwitch').onclick=function(){authView(reg?'login':'register')};
  $('#amAuth').onsubmit=async function(e){e.preventDefault();var f=new FormData(this),password=f.get('password');if(reg&&password!==f.get('confirm')){$('#amErr').textContent='Passwords do not match.';return}var device=await deviceDetails(),b={email:f.get('email'),password:password,name:f.get('name')||'',phone:f.get('phone')||'',device:device},btn=$('button[type=submit]',this);btn.disabled=true;try{var r=await api(reg?'/api/auth/register':'/api/auth/login',b);saveSession(r.token,r.user);toast(reg?'Account created successfully':'Signed in successfully');try{await refreshMe()}catch(e){}openMyAccountPage()}catch(ex){var pl=ex.payload||{};if(window.__ariyanBanTimer)clearInterval(window.__ariyanBanTimer);if(pl.banned){showBanScreen(pl)}else if(pl.banned&&pl.banUntil){var untilMs=new Date(pl.banUntil).getTime(),reason=pl.banReason||'';function paintBanClock(){var left=Math.max(0,untilMs-Date.now()),days=Math.floor(left/86400000),hours=Math.floor(left%86400000/3600000),mins=Math.floor(left%3600000/60000),secs=Math.floor(left%60000/1000);$('#amErr').textContent=ex.message+(reason?' কারণ: '+reason:'')+' খুলবে: '+new Date(untilMs).toLocaleString()+' (বাকি '+days+' দিন '+hours+' ঘণ্টা '+mins+' মিনিট '+secs+' সেকেন্ড)';if(left<=0)clearInterval(window.__ariyanBanTimer)}paintBanClock();window.__ariyanBanTimer=setInterval(paintBanClock,1000)}else $('#amErr').textContent=ex.message+(pl.banned&&pl.banReason?' কারণ: '+pl.banReason:'')+(pl.banned&&!pl.banUntil?' স্থায়ীভাবে বন্ধ করা হয়েছে।':'')}finally{btn.disabled=false}};
}
async function requireLogin(){if(logged())return true;authView('login');return false}

async function addMoney(initialAmount){
  if(!await requireLogin())return;
  window.__ariyanPendingOrderPayment=null;
  initialAmount=Number(initialAmount||0);activePaymentAmount=initialAmount;
  try{paymentInfo=await api('/api/payment-info')}catch(e){toast(e.message);return}
  ensurePaymentStyles();
  amountPage();
}

function ensurePaymentStyles(){
  if(document.getElementById('ariyan-pay-style')) return;
  var st=document.createElement('style');st.id='ariyan-pay-style';
  st.textContent=`
/* ===== Add Money / Choose Method ===== */
.ariyan-add-hero{position:relative;overflow:hidden;display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:145px;padding:20px 18px;margin:0 0 16px;border-radius:18px;background:linear-gradient(125deg,#1d4ed8,#1e3a8a,#2563eb);color:#fff;box-shadow:0 10px 25px #17255430}
.ariyan-add-hero:after{content:"";position:absolute;width:190px;height:190px;border:1px solid #ffffff22;border-radius:50%;right:-55px;top:-48px;box-shadow:0 0 0 22px #ffffff0b,0 0 0 45px #ffffff08}
.ariyan-add-copy{position:relative;z-index:1;max-width:75%}
.ariyan-add-kicker{display:inline-flex;padding:5px 10px;border-radius:20px;background:#ffffff20;font-size:10px;font-weight:800;letter-spacing:.8px;margin-bottom:12px}
.ariyan-add-title{font-size:21px;font-weight:900;line-height:1.2}
.ariyan-add-title em{display:block;font-style:normal;color:#bfdbfe}
.ariyan-add-sub{font-size:11px;line-height:1.5;color:#e0e7ff;margin-top:9px}
.ariyan-add-symbol{position:relative;z-index:1;flex:0 0 62px;height:62px;border-radius:18px;background:#ffffff20;border:1px solid #ffffff35;display:grid;place-items:center;font-size:30px;font-weight:900}
.ariyan-pay-caption{background:#1d4ed8;color:#fff;border-radius:12px;text-align:center;padding:14px;margin:0 0 16px;font-size:15px;font-weight:800}
.ariyan-pay-methods{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-bottom:14px}
.ariyan-pay-method{min-height:100px;border:1px solid #e2e8f0;border-radius:14px;background:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;cursor:pointer;box-shadow:0 2px 10px #1725540c;padding:12px;font:inherit;color:inherit;-webkit-tap-highlight-color:transparent}
.ariyan-pay-method img{max-width:80%;max-height:48px;object-fit:contain}
.ariyan-pay-method strong,.ariyan-pay-method .brand-text{font-size:20px;font-weight:800}
.ariyan-pay-method .brand-mark{display:none}
.ariyan-pay-method.bk strong,.ariyan-pay-method.bk .brand-text{color:#c21865}
.ariyan-pay-method.ng strong,.ariyan-pay-method.ng .brand-text{color:#e04428}
.ariyan-pay-amount{background:#dbeafe;color:#1d4ed8;text-align:center;padding:16px;border-radius:12px;font-size:18px;font-weight:900}

/* ===== Order method selection (Instant Pay) ===== */
.ariyan-order-payment{margin:-6px -6px 0;padding:12px 10px 20px;min-height:65vh;background:#f4f8ff;background-image:radial-gradient(circle at 1px 1px,#dfe9f7 1px,transparent 1.5px);background-size:18px 18px;color:#64748b}
.ariyan-order-top{height:52px;border-radius:14px;background:#fff;display:flex;align-items:center;justify-content:space-between;padding:0 16px;margin-bottom:28px;color:#64748b;font-size:22px;border:1px solid #e2e8f0}
.ariyan-order-brand{text-align:center;margin:0 auto 28px}
.ariyan-order-brand img{width:100px;height:100px;object-fit:contain;border-radius:50%;background:#fff;padding:8px;box-shadow:0 4px 16px #17255418}
.ariyan-order-brand b{display:block;font-size:20px;margin-top:12px;color:#64748b;letter-spacing:.02em}
.ariyan-order-pay-caption{background:#1d4ed8;color:#fff;border-radius:12px;text-align:center;padding:14px;margin:0 8px 24px;font-size:15px;font-weight:800}
.ariyan-order-methods{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin:0 8px 16px}
.ariyan-order-method{min-height:100px;border:1px solid #e2e8f0;border-radius:14px;background:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;cursor:pointer;box-shadow:0 2px 10px #1725540c;padding:12px;font:inherit;-webkit-tap-highlight-color:transparent}
.ariyan-order-method img{max-width:75%;max-height:42px;object-fit:contain}
.ariyan-order-method strong{font-size:20px}
.ariyan-order-amount{background:#dbeafe;color:#1d4ed8;text-align:center;padding:16px;border-radius:12px;font-size:20px;font-weight:900;margin:8px 0 0}

/* ===== Detail page (bKash / Nagad) - match reference ===== */
.ariyan-detail-wrap{margin:0;padding:8px 12px 20px;background:#eef2f7;min-height:70vh;box-sizing:border-box}
.ariyan-detail-topbar{display:flex;align-items:center;justify-content:space-between;height:48px;padding:0 12px;background:#fff;border-radius:0;margin:0 0 10px;border:0;border-bottom:1px solid #e5eaf2;position:sticky;top:0;z-index:5}
.ariyan-detail-topbar button{border:0;background:transparent;font-size:22px;color:#64748b;width:40px;height:40px;cursor:pointer;border-radius:10px}
.ariyan-detail-logo-row{display:flex;justify-content:center;padding:8px 0 14px}
.ariyan-detail-logo-row .brand-chip{display:inline-flex;align-items:center;gap:10px;background:#fff;border:1px solid #e5eaf2;border-radius:16px;padding:12px 22px;box-shadow:0 2px 8px #0f172a0a}
.ariyan-detail-logo-row .brand-chip img{height:28px;object-fit:contain}
.ariyan-detail-logo-row .brand-chip span{font-size:22px;font-weight:800}
.ariyan-detail-logo-row.bkash .brand-chip span{color:#e2136e}
.ariyan-detail-logo-row.nagad .brand-chip span{color:#f6921e}

.ariyan-detail-site-logo{display:flex;justify-content:center;align-items:center;background:#fff;border:1px solid #e5eaf2;border-radius:14px;padding:10px 14px;margin:0 0 12px;min-height:64px}
.ariyan-detail-site-logo img{max-height:52px;max-width:100%;width:auto;object-fit:contain;display:block;margin:0 auto}
.ariyan-detail-logo-row{padding:0 0 4px}
.ariyan-detail-logo-row .brand-chip{width:100%;max-width:100%;box-sizing:border-box;border-radius:14px;padding:10px 14px;min-height:64px;display:flex;align-items:center;justify-content:center;background:#fff;border:1px solid #e5eaf2}
.ariyan-detail-logo-row .brand-chip-logo{padding:10px 14px;min-width:0;width:100%}
.ariyan-detail-logo-row .brand-chip img{height:36px;max-width:90%;object-fit:contain}
.ariyan-detail-logo-row .brand-chip svg{width:36px;height:36px}
.ariyan-detail-logo-row .brand-chip span[style*="font-size"]{font-size:22px!important}
.ariyan-tiles-banner-img{width:100%;display:block;border-radius:12px;margin:0 0 12px;background:#fff}
.ariyan-tiles-banner-img img{width:100%;height:auto;display:block;border-radius:12px;object-fit:contain}

.ariyan-detail-shop{display:flex;align-items:center;gap:12px;background:#fff;border:1px solid #e5eaf2;border-radius:14px;padding:12px 14px;margin:0 0 12px}
.ariyan-detail-shop img{width:44px;height:44px;border-radius:10px;object-fit:contain;background:#f8fafc;border:1px solid #eef2f7}
.ariyan-detail-shop b{display:block;font-size:15px;color:#0f172a}
.ariyan-detail-shop small{color:#64748b;font-size:12px}

.ariyan-detail-amt{background:#fff;border:1px solid #e5eaf2;border-radius:14px;padding:14px 16px;font-size:20px;font-weight:800;color:#0f172a;margin:0 0 14px}

.ariyan-detail-card{border-radius:16px;padding:16px 14px 18px;color:#fff;margin:0 0 14px}
.ariyan-detail-card.bkash{background:linear-gradient(160deg,#e2136e 0%,#c2185b 55%,#ad1457 100%)}
.ariyan-detail-card.nagad{background:linear-gradient(160deg,#f6921e 0%,#e85d04 55%,#d00000 100%)}

.ariyan-tiles{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;background:#ffffffee;border-radius:12px;padding:12px 8px;margin:0 0 12px}
.ariyan-tile{position:relative;background:#fff;border-radius:10px;padding:12px 4px 10px;text-align:center;min-height:92px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;border:1px solid #f1f5f9}
.ariyan-tile .tile-ico{width:32px;height:32px;display:grid;place-items:center}
.ariyan-tile .tile-ico svg{width:30px;height:30px}
.ariyan-tile .tile-lab{font-size:10px;font-weight:700;color:#334155;line-height:1.2}
.ariyan-tile .tile-x{position:absolute;top:2px;right:4px;font-size:16px;font-weight:900;color:#e11d48;line-height:1}
.ariyan-tile.ok{border-color:#86efac;background:#f0fdf4}
.ariyan-tile.ok .tile-x{color:#16a34a;font-size:14px}
.ariyan-tile-banner{display:block;text-align:center;background:#fbbf24;color:#78350f;font-size:11px;font-weight:800;padding:6px 8px;border-radius:8px;margin:-6px 8px 10px;position:relative;z-index:1}

.ariyan-detail-card h3{margin:0 0 6px;font-size:16px;font-weight:800;text-align:center}
.ariyan-detail-card .step{font-size:13px;line-height:1.65;padding:8px 0;border-bottom:1px solid rgba(255,255,255,.18)}
.ariyan-detail-card .step:last-child{border-bottom:0}
.ariyan-detail-card .num-row{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:4px 0}
.ariyan-detail-card .num-row strong{color:#fef08a;font-size:16px;letter-spacing:.3px}
.ariyan-detail-card .num-row button{border:0;background:rgba(0,0,0,.25);color:#fff;border-radius:8px;padding:6px 12px;font-size:12px;font-weight:700;cursor:pointer}
.ariyan-detail-card .amt-hl{color:#fef08a;font-weight:800}

.ariyan-trx-field{margin:0 0 10px}
.ariyan-trx-field label{display:none!important}
.ariyan-trx-field input{width:100%;padding:13px 14px;border:1px solid #cbd5e1;border-radius:12px;font:inherit;background:#fff;box-sizing:border-box;color:#0f172a}
.ariyan-detail-card .ariyan-trx-field{margin:0 0 12px}
.ariyan-detail-card .ariyan-trx-field input{border-color:rgba(255,255,255,.45);background:#fff}

.ariyan-verify-btn{width:100%;border:0;border-radius:12px;padding:15px;font-size:17px;font-weight:900;color:#fff;cursor:pointer;background:#b91c1c}
.ariyan-detail-card.nagad ~ form .ariyan-verify-btn,
.ariyan-verify-btn.nagad{background:#c2410c}
.ariyan-verify-btn:disabled{opacity:.65}
.ariyan-detail-logo-row .brand-chip-logo{padding:10px 14px;min-width:0;width:100%;justify-content:center}
.ariyan-detail-logo-row .brand-chip-logo img{height:36px;width:auto;object-fit:contain}
.ariyan-detail-shop-logo-only{justify-content:center;padding:10px 14px;min-height:64px}
.ariyan-detail-shop-logo-only .site-main-logo{width:auto;height:52px;max-width:200px;object-fit:contain;border:0;background:transparent;border-radius:0}


.ariyan-add-input-wrap{margin:0 0 12px}
.ariyan-add-input-wrap label{display:block;font-size:12px;font-weight:800;color:#64748b;margin:0 0 6px;letter-spacing:.04em}
.ariyan-add-input-wrap input{width:100%;padding:14px;border:1px solid #cbd5e1;border-radius:12px;font:inherit;box-sizing:border-box}
.ariyan-add-secure{width:100%;border:0;border-radius:12px;padding:14px;background:linear-gradient(135deg,#1d4ed8,#2563eb);color:#fff;font-weight:800;font:inherit;cursor:pointer;margin-top:8px}
.ariyan-add-safe{display:flex;align-items:flex-start;gap:8px;font-size:12px;color:#64748b;margin:10px 0;line-height:1.5}
.ariyan-add-social{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:14px 0}
.ariyan-add-social a{display:flex;align-items:center;justify-content:center;gap:8px;padding:12px;border-radius:12px;background:#f8fafc;border:1px solid #e2e8f0;color:#0f172a;text-decoration:none;font-weight:700;font-size:13px}
.ariyan-add-footer{text-align:center;font-size:11px;color:#94a3b8;margin-top:16px;padding-top:12px}

.ariyan-add-hero{isolation:isolate;box-shadow:0 14px 30px rgba(23,37,84,.22),0 0 0 1px rgba(191,219,254,.18) inset;animation:ariyanBlueCardBreath 8s ease-in-out infinite}
.ariyan-add-hero:before{content:"";position:absolute;inset:-35% -55%;z-index:0;pointer-events:none;background:linear-gradient(112deg,transparent 38%,rgba(255,255,255,.025) 44%,rgba(191,219,254,.20) 49%,rgba(255,255,255,.08) 53%,transparent 60%);transform:translate3d(-62%,0,0) rotate(-8deg);animation:ariyanBlueLightSweep 8.5s cubic-bezier(.42,0,.24,1) infinite}
.ariyan-add-hero:after{animation:ariyanBlueHalo 11s ease-in-out infinite;transform-origin:center}
.ariyan-add-kicker{box-shadow:0 0 0 1px rgba(255,255,255,.08) inset,0 4px 14px rgba(8,30,95,.12);animation:ariyanKickerGlow 5s ease-in-out infinite}
.ariyan-add-symbol{box-shadow:0 0 0 5px rgba(255,255,255,.045),0 0 22px rgba(191,219,254,.16),inset 0 1px 0 rgba(255,255,255,.18);animation:ariyanBlueSymbolPulse 5.5s ease-in-out infinite}
.ariyan-add-secure{position:relative;overflow:hidden;background-image:linear-gradient(110deg,#1d4ed8 0%,#2563eb 42%,#3b82f6 50%,#2563eb 58%,#1d4ed8 100%);background-size:220% 100%;animation:ariyanSecureButtonShine 7s ease-in-out infinite;box-shadow:0 8px 18px rgba(37,99,235,.18)}
@keyframes ariyanBlueLightSweep{0%,18%{transform:translate3d(-62%,0,0) rotate(-8deg);opacity:0}32%{opacity:.9}66%,100%{transform:translate3d(62%,0,0) rotate(-8deg);opacity:0}}
@keyframes ariyanBlueHalo{0%,100%{box-shadow:0 0 0 22px rgba(255,255,255,.035),0 0 0 45px rgba(255,255,255,.025);opacity:.7}50%{box-shadow:0 0 0 27px rgba(255,255,255,.07),0 0 0 54px rgba(255,255,255,.035);opacity:1}}
@keyframes ariyanBlueCardBreath{0%,100%{box-shadow:0 14px 30px rgba(23,37,84,.20),0 0 0 1px rgba(191,219,254,.16) inset}50%{box-shadow:0 17px 34px rgba(23,37,84,.27),0 0 0 1px rgba(219,234,254,.30) inset}}
@keyframes ariyanKickerGlow{0%,100%{box-shadow:0 0 0 1px rgba(255,255,255,.08) inset,0 4px 14px rgba(8,30,95,.10)}50%{box-shadow:0 0 0 1px rgba(255,255,255,.18) inset,0 4px 18px rgba(147,197,253,.22)}}
@keyframes ariyanBlueSymbolPulse{0%,100%{box-shadow:0 0 0 5px rgba(255,255,255,.04),0 0 18px rgba(191,219,254,.12),inset 0 1px 0 rgba(255,255,255,.18)}50%{box-shadow:0 0 0 7px rgba(255,255,255,.07),0 0 27px rgba(191,219,254,.25),inset 0 1px 0 rgba(255,255,255,.25)}}
@keyframes ariyanSecureButtonShine{0%,22%{background-position:100% 50%}62%,100%{background-position:0% 50%}}
@media(prefers-reduced-motion:reduce){
 .ariyan-add-hero,.ariyan-add-hero:before,.ariyan-add-hero:after,.ariyan-add-kicker,.ariyan-add-symbol,.ariyan-add-secure{animation:none!important}
}
`;
  document.head.appendChild(st);
}

function esc(s){return String(s==null?'' :s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')}

function amountPage(){
  ensurePaymentStyles();
  var cfg=(paymentInfo&&paymentInfo.settings)||{};
  var val=activePaymentAmount>0?String(activePaymentAmount):'';
  var html=
    '<div class="ariyan-add-hero"><div class="ariyan-add-copy"><span class="ariyan-add-kicker">✦ INSTANT &amp; SECURE</span><div class="ariyan-add-title">Add Money <em>ARIYANTOPUP</em></div><div class="ariyan-add-sub">Wallet-এ টাকা যোগ করুন। Admin যাচাইয়ের পর ব্যালেন্স আপডেট হবে।</div></div><div class="ariyan-add-symbol">৳</div></div>'+
    '<form id="ariyanAddAmountForm"><div class="ariyan-add-input-wrap"><label for="ariyanAddAmount">AMOUNT</label><input id="ariyanAddAmount" name="amount" type="number" min="10" max="50000" step="1" required placeholder="৳  Enter amount" value="'+esc(val)+'"></div>'+
    '<div class="ariyan-add-safe"><b>●</b> Amount will be added to your ARIYANTOPUP wallet after verification.</div>'+
    '<button class="ariyan-add-secure" type="submit">▣ &nbsp; Add Money Securely &nbsp; →</button></form>'+
    '<div class="ariyan-add-social"><a href="'+esc(cfg.facebookUrl||'#')+'" '+(cfg.facebookUrl?'target="_blank" rel="noopener"':'')+'><b>f</b> Facebook</a><a href="'+esc(cfg.youtubeUrl||'#')+'" '+(cfg.youtubeUrl?'target="_blank" rel="noopener"':'')+'><b>▶</b> YouTube</a></div>'+
    '<div class="ariyan-add-footer">© ARIYANTOPUP · All Rights Reserved</div>';
  open('Add Money',html);
  var form=$('#ariyanAddAmountForm');
  if(form) form.onsubmit=function(e){
    e.preventDefault();
    var amount=Number($('#ariyanAddAmount').value);
    if(!Number.isFinite(amount)||amount<10||amount>50000){toast('১০ থেকে ৫০,০০০ টাকার মধ্যে পরিমাণ দিন');return}
    activePaymentAmount=amount;
    methodsPage();
  };
}

function methodsPage(){
  window.__ariyanPendingOrderPayment=null;
  ensurePaymentStyles();
  var cfg=(paymentInfo&&paymentInfo.settings)||{};
  var html=
    '<div class="ariyan-add-hero"><div class="ariyan-add-copy"><span class="ariyan-add-kicker">✦ INSTANT &amp; SECURE</span><div class="ariyan-add-title">Choose Payment <em>ARIYANTOPUP</em></div><div class="ariyan-add-sub">নিরাপদে পেমেন্ট করার জন্য একটি মাধ্যম নির্বাচন করুন</div></div><div class="ariyan-add-symbol">৳</div></div>'+
    '<div class="ariyan-pay-caption">পেমেন্ট মেথড</div>'+
    '<div class="ariyan-pay-methods">'+
      '<button type="button" class="ariyan-pay-method bk" data-method="bKash">'+(cfg.bkashLogoUrl?'<img src="'+esc(cfg.bkashLogoUrl)+'" alt="bKash">':'<strong class="brand-text">bKash</strong>')+'</button>'+
      '<button type="button" class="ariyan-pay-method ng" data-method="Nagad">'+(cfg.nagadLogoUrl?'<img src="'+esc(cfg.nagadLogoUrl)+'" alt="Nagad">':'<strong class="brand-text">নগদ</strong>')+'</button>'+
    '</div>'+
    '<div class="ariyan-pay-amount">আপনার পেমেন্ট: ৳ '+Number(activePaymentAmount||0).toLocaleString('en-BD')+'</div>';
  open('পেমেন্ট মেথড',html);
}

function orderMethodsPage(orderData){
  window.__ariyanPendingOrderPayment=orderData;
  ensurePaymentStyles();
  var cfg=(paymentInfo&&paymentInfo.settings)||{};
  var logo='Main logo.jpg';
  try{ if(document.querySelector('link[rel="icon"]')) logo=document.querySelector('link[rel="icon"]').getAttribute('href') || logo; }catch(e){}
  var html=
    '<div class="ariyan-order-payment">'+
      '<div class="ariyan-order-top"><span>⌂</span><span style="opacity:.5">×</span></div>'+
      '<div class="ariyan-order-brand"><img src="'+esc(logo)+'" alt="ARIYAN TOPUP" onerror="this.style.display=\'none\'"><b>ARIYAN TOPUP</b></div>'+
      '<div class="ariyan-order-pay-caption">পেমেন্ট মেথড</div>'+
      '<div class="ariyan-order-methods">'+
        '<button type="button" class="ariyan-order-method" data-method="bKash">'+(cfg.bkashLogoUrl?'<img src="'+esc(cfg.bkashLogoUrl)+'" alt="bKash">':'<strong style="color:#c21865">bKash</strong>')+'</button>'+
        '<button type="button" class="ariyan-order-method" data-method="Nagad">'+(cfg.nagadLogoUrl?'<img src="'+esc(cfg.nagadLogoUrl)+'" alt="Nagad">':'<strong style="color:#e04428">নগদ</strong>')+'</button>'+
      '</div>'+
      '<div class="ariyan-order-amount">পে করুন '+Number(orderData&&orderData.price||0).toFixed(2)+'</div>'+
    '</div>';
  open('ARIYAN TOPUP - পেমেন্ট',html);
}

/* bKash / Nagad detail page – logos + admin-editable tiles/rules */
function detailPage(method, amount, orderData){
  ensurePaymentStyles();
  var isBk = method === 'bKash';
  var number = isBk
    ? (orderData ? (paymentInfo.instantBkash || 'নম্বর সেট করা হয়নি') : (paymentInfo.bkash || 'নম্বর সেট করা হয়নি'))
    : (orderData ? (paymentInfo.instantNagad || 'নম্বর সেট করা হয়নি') : (paymentInfo.nagad || 'নম্বর সেট করা হয়নি'));
  var brand = isBk ? 'bKash' : 'নগদ';
  var theme = isBk ? 'bkash' : 'nagad';
  var amtStr = Number(amount || 0).toLocaleString('en-BD');
  var cfg = (paymentInfo && paymentInfo.settings) || {};
  var siteLogo = 'Main logo.jpg';
  try{ var ic=document.querySelector('link[rel="icon"]'); if(ic&&ic.getAttribute('href')) siteLogo=ic.getAttribute('href'); }catch(e){}

  var brandLogoHtml;
  if(isBk && cfg.bkashLogoUrl){
    brandLogoHtml = '<img src="'+esc(cfg.bkashLogoUrl)+'" alt="bKash" style="height:36px;max-width:100%;object-fit:contain">';
  } else if(!isBk && cfg.nagadLogoUrl){
    brandLogoHtml = '<img src="'+esc(cfg.nagadLogoUrl)+'" alt="Nagad" style="height:36px;max-width:100%;object-fit:contain">';
  } else if(isBk){
    brandLogoHtml = '<span style="display:inline-flex;align-items:center;gap:8px"><span style="font-size:20px;font-weight:800;color:#e2136e;letter-spacing:-.02em">bKash</span><svg width="28" height="28" viewBox="0 0 64 64" aria-hidden="true"><path d="M12 40c10-3 16-14 20-26 3 10 10 18 20 22-12 3-18 12-20 26-3-12-10-20-20-22z" fill="#e2136e"/><path d="M32 14c3 8 10 14 18 17-9 2-14 9-16 18-2-8-7-14-16-17 7-1 11-8 14-18z" fill="#c2185b"/></svg></span>';
  } else {
    brandLogoHtml = '<span style="display:inline-flex;align-items:center;gap:8px"><span style="font-size:20px;font-weight:800;color:#f6921e">নগদ</span><svg width="28" height="28" viewBox="0 0 64 64" aria-hidden="true"><path d="M32 3c-2 15-18 17-18 34a18 18 0 0 0 36 0C50 22 36 18 32 3Z" fill="#e04428"/><path d="M32 22c-1 9-9 11-9 19a9 9 0 0 0 18 0c0-7-7-11-9-19Z" fill="#f5a623"/><circle cx="32" cy="42" r="4" fill="#fff"/></svg></span>';
  }

  function tileImg(url, fallbackSvg, label, ok){
    var inner = url
      ? '<img src="'+esc(url)+'" alt="'+esc(label)+'" style="width:32px;height:32px;object-fit:contain">'
      : fallbackSvg;
    return '<div class="ariyan-tile'+(ok?' ok':'')+'"><span class="tile-x">'+(ok?'✓':'×')+'</span><span class="tile-ico">'+inner+'</span><span class="tile-lab">'+esc(label)+'</span></div>';
  }
  var icoSend = '<svg viewBox="0 0 24 24" fill="none"><path d="M4 12h12M12 6l6 6-6 6" stroke="#e11d48" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  var icoRecharge = '<svg viewBox="0 0 24 24" fill="none"><rect x="6" y="3" width="12" height="18" rx="2" stroke="#e11d48" stroke-width="2"/><path d="M10 17h4" stroke="#e11d48" stroke-width="2" stroke-linecap="round"/></svg>';
  var icoCash = '<svg viewBox="0 0 24 24" fill="none"><rect x="2" y="6" width="20" height="12" rx="2" stroke="#e11d48" stroke-width="2"/><circle cx="12" cy="12" r="3" stroke="#e11d48" stroke-width="2"/></svg>';
  var icoPay = '<svg viewBox="0 0 24 24" fill="none"><path d="M6 7h12v12H6z" stroke="#16a34a" stroke-width="2"/><path d="M9 11h6M9 15h4" stroke="#16a34a" stroke-width="2" stroke-linecap="round"/><path d="M9 3v4M15 3v4" stroke="#16a34a" stroke-width="2" stroke-linecap="round"/></svg>';

  // One full tiles image per method (admin gallery upload) OR default 4 tiles; text banner always per-method
  var tilesBannerUrl = isBk ? (cfg.bkashTilesBannerUrl || '') : (cfg.nagadTilesBannerUrl || '');
  var selectBannerText = isBk
    ? ((cfg.bkashPaymentSelectText || cfg.paymentSelectText || 'পেমেন্ট (Payment) নির্বাচন করুন').trim() || 'পেমেন্ট (Payment) নির্বাচন করুন')
    : ((cfg.nagadPaymentSelectText || cfg.paymentSelectText || 'পেমেন্ট (Payment) নির্বাচন করুন').trim() || 'পেমেন্ট (Payment) নির্বাচন করুন');
  var paymentClickText = isBk
    ? ((cfg.bkashPaymentClickText || 'পেমেন্ট-এ ক্লিক করুন।').trim() || 'পেমেন্ট-এ ক্লিক করুন।')
    : ((cfg.nagadPaymentClickText || 'পেমেন্ট-এ ক্লিক করুন।').trim() || 'পেমেন্ট-এ ক্লিক করুন।');
  var trxTitle = (cfg.trxIdTitle || 'ট্রানজেকশন আইডি দিন').trim() || 'ট্রানজেকশন আইডি দিন';
  var tiles;
  if(tilesBannerUrl){
    tiles = '<div class="ariyan-tiles-banner-img"><img src="'+esc(tilesBannerUrl)+'" alt="Payment options"></div>'+
            '<div class="ariyan-tile-banner">'+esc(selectBannerText)+'</div>';
  } else {
    tiles =
      '<div class="ariyan-tiles">'+
        tileImg('', icoSend, 'সেন্ড মানি', false)+
        tileImg('', icoRecharge, 'মোবাইল রিচার্জ', false)+
        tileImg('', icoCash, 'ক্যাশ আউট', false)+
        tileImg('', icoPay, 'পেমেন্ট', true)+
      '</div>'+
      '<div class="ariyan-tile-banner">'+esc(selectBannerText)+'</div>';
  }

  var customRules = isBk ? (cfg.bkashInstructions || '') : (cfg.nagadInstructions || '');
  var dial = isBk ? '*247#' : '*167#';
  var stepsHtml = '';
  if(customRules && String(customRules).trim()){
    String(customRules).split(/\n+/).forEach(function(line){
      line = line.trim();
      if(!line) return;
      line = line.replace(/\{number\}/g, number).replace(/\{amount\}/g, amtStr).replace(/\{brand\}/g, brand);
      stepsHtml += '<div class="step">• '+esc(line)+'</div>';
    });
    if(String(customRules).indexOf('{number}') === -1){
      stepsHtml += '<div class="step">• এই নম্বরে টাকা পাঠান: <div class="num-row"><strong id="amNumberText">'+esc(number)+'</strong><button type="button" id="amCopyNumber">কপি</button></div></div>';
    } else {
      stepsHtml = stepsHtml.replace(esc(number), '<span class="num-row"><strong id="amNumberText">'+esc(number)+'</strong><button type="button" id="amCopyNumber">কপি</button></span>');
    }
    if(String(customRules).indexOf('{amount}') === -1){
      stepsHtml += '<div class="step">• টাকার পরিমাণ: <span class="amt-hl">'+amtStr+'</span></div>';
    }
  } else {
    stepsHtml =
      '<div class="step">• '+dial+' ডায়াল করে আপনার '+brand+' মোবাইল মেনুতে যান অথবা '+brand+' অ্যাপ খুলুন।</div>'+
      '<div class="step">• '+esc(paymentClickText)+'</div>'+
      '<div class="step">• এই নম্বরে টাকা পাঠান: <div class="num-row"><strong id="amNumberText">'+esc(number)+'</strong><button type="button" id="amCopyNumber">কপি</button></div></div>'+
      '<div class="step">• টাকার পরিমাণ: <span class="amt-hl">'+amtStr+'</span></div>'+
      '<div class="step">• নিশ্চিত করে আপনার '+brand+' PIN লিখুন।</div>'+
      '<div class="step">• টাকা পাঠান এবং ট্রানজেকশন আইডি কপি করুন।</div>'+
      '<div class="step">• ট্রানজেকশন আইডি লিখে ভেরিফাই চাপুন।</div>';
  }

  var html =
    '<div class="ariyan-detail-wrap">'+
      '<div class="ariyan-detail-topbar"><button type="button" id="amPayBack" aria-label="Back">‹</button><button type="button" id="amPayClose" aria-label="Close">×</button></div>'+
      '<div class="ariyan-detail-logo-row '+theme+'"><div class="brand-chip brand-chip-logo">'+brandLogoHtml+'</div></div>'+
      '<div class="ariyan-detail-site-logo"><img src="'+esc(siteLogo)+'" data-site-logo alt="" onerror="this.src=\'Main logo.jpg\'"></div>'+
      '<div class="ariyan-detail-amt">৳ '+amtStr+'</div>'+
      '<form id="amDeposit">'+
        '<input type="hidden" name="method" value="'+esc(method)+'">'+
        '<input type="hidden" name="amount" value="'+esc(amount)+'">'+
        '<div class="ariyan-detail-card '+theme+'">'+
          tiles+
          '<h3>'+esc(trxTitle)+'</h3>'+
          '<div class="ariyan-trx-field"><input id="amTrxId" name="trxId" required minlength="6" maxlength="40" placeholder="'+esc(trxTitle)+'" autocomplete="off" aria-label="'+esc(trxTitle)+'"></div>'+
          stepsHtml+
        '</div>'+
        '<button class="ariyan-verify-btn'+(isBk?'':' nagad')+'" type="submit">ভেরিফাই</button>'+
        '<div id="amErr" class="am-muted" role="status" style="margin-top:10px;font-size:13px"></div>'+
      '</form>'+
    '</div>';

  open(brand+' পেমেন্ট', html, {full:true});

  var backBtn = $('#amPayBack');
  if(backBtn) backBtn.onclick = function(){
    if(orderData) orderMethodsPage(orderData);
    else methodsPage();
  };
  var closeBtn = $('#amPayClose');
  if(closeBtn) closeBtn.onclick = function(){ close(); };

  var copyBtn = $('#amCopyNumber');
  if(copyBtn) copyBtn.onclick = async function(){
    try{
      if(navigator.clipboard && navigator.clipboard.writeText) await navigator.clipboard.writeText(String(number));
      else { var ta=document.createElement('textarea'); ta.value=String(number); document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove(); }
      toast('নম্বর কপি হয়েছে');
    }catch(e){ toast('কপি করা যায়নি, নম্বরটি হাতে কপি করুন'); }
  };

  var form = $('#amDeposit');
  if(form) form.onsubmit = async function(e){
    e.preventDefault();
    var f = new FormData(this);
    var btn = $('button[type=submit]', this);
    btn.disabled = true;
    try{
      var payload = { amount: Number(f.get('amount')), method: f.get('method'), trxId: String(f.get('trxId')||'').trim() };
      var r;
      if(orderData){
        r = await api('/api/customer/order-payments', Object.assign({}, orderData, payload));
        $('#amErr').textContent = (r.message || 'Order payment submitted') + ' Admin approval হলে অর্ডার তৈরি হবে; Wallet-এ টাকা যোগ হবে না।';
      } else {
        r = await api('/api/customer/deposits', payload);
        $('#amErr').textContent = (r.message || 'পেমেন্ট জমা হয়েছে') + '। Admin যাচাই করলে Wallet balance যোগ হবে।';
      }
      $('#amErr').className = 'am-success';
      btn.textContent = 'Submitted';
    }catch(ex){
      $('#amErr').textContent = ex.message;
      $('#amErr').className = 'am-danger';
      btn.disabled = false;
    }
  };
}

window.showOrders=showOrders;
var ordersRequestPromise=null;
async function showOrders(){
  if(ordersRequestPromise)return ordersRequestPromise;
  if(!await requireLogin())return;
  var panel=$('#accPanel');
  if(panel){panel.classList.remove('show');panel.setAttribute('aria-hidden','true');document.body.style.overflow=''}
  if(location.hash!=='#my-orders')location.hash='my-orders';
  // Keep the existing list visible while refreshing; replace it only after the server responds.
  ordersRequestPromise=(async function(){
    try{
      var r=await api('/api/customer/orders');
      var orders=Array.isArray(r.orders)?r.orders:[];
      window._ariyanOrderCount=orders.length;
      syncProfile();
      if(window.renderOrders)window.renderOrders(orders.map(function(o){return {id:o.id,status:o.status,date:new Date(o.createdAt).toLocaleString('en-GB'),updated:new Date(o.updatedAt||o.createdAt).toLocaleString('en-GB'),package:o.packageName,price:o.price,playerId:o.playerId}}));
    }catch(e){var el=$('#orList');if(el)el.textContent=e.message}
    finally{ordersRequestPromise=null}
  })();
  return ordersRequestPromise;
}

async function showTransactions(){
  if(!await requireLogin())return;
  var panel=$('#accPanel');
  if(panel){panel.classList.remove('show');panel.setAttribute('aria-hidden','true');document.body.style.overflow=''}
  location.hash='my-transaction';
  try{
    var r=await api('/api/customer/transactions');
    if(window.renderTransactions)window.renderTransactions(r.transactions.map(function(t){return {number:t.description||t.type,amount:t.amount,status:t.status||'Completed'}}));
  }catch(e){var el=$('#trBody');if(el)el.textContent=e.message}
}

async function startInstantOrderPayment(btn,p){
  if(!await requireLogin())return;
  if(!p.packageName||!p.playerId||p.playerId.length<6){toast('প্যাকেজ নির্বাচন ও সঠিক Player UID দিন');return}
  (async function(){
    try{paymentInfo=await api('/api/payment-info')}catch(e){toast(e.message);return}
    orderMethodsPage(p);
  })();
}

function currentProduct(btn){
  if(btn&&btn.getAttribute('data-custom-product')){var pg=btn.closest('main'),sel=pg&&$('.pk.on',pg),inp=pg&&$('#dynamicPlayerId',pg);return {key:btn.getAttribute('data-custom-product'),product:btn.getAttribute('data-custom-product'),packageName:sel&&sel.dataset.name,price:sel?Number(sel.dataset.price):0,playerId:inp?inp.value.trim():'',server:(pg&&pg.getAttribute('data-server')||'BD')};}
  var id=btn.id, map={buyBtn:{key:'ff',input:'uid'},uidBuy:{key:'uid',input:'uidInp'},wmBuy:{key:'wm',input:'wmInp'},wlBuy:{key:'wl',input:'wlInp'},luBuy:{key:'lu',input:'luInp'},inBuy:{key:'in',input:'inInp'}};
  var x=map[id];if(!x)return null;
  var page=btn.closest('main');
  var pk=page&&$('.pk.on',page),input=$('#'+x.input);
  return {key:x.key,product:x.key,packageName:pk&&pk.dataset.name,price:pk?Number(pk.dataset.price):0,playerId:input?input.value.trim():'',server:x.key==='in'?'Indonesia':'BD'};
}

async function placeOrder(btn){
  var p=currentProduct(btn);if(!p)return;
  // Require authentication before any payment method or payment modal can open.
  if(!await requireLogin())return;
  var page=btn.closest('main'),selected=page&&$('.po.on',page),pay=selected&&selected.dataset.pay;
  if(pay==='Instant Pay'){await startInstantOrderPayment(btn,p);return}
  if(!p.packageName){toast('আগে একটি প্যাকেজ নির্বাচন করুন');return}
  if(!p.playerId||p.playerId.length<6){toast('সঠিক Player UID দিন');var m=btn.closest('main');var inp=m&&$('input',m);if(inp)inp.focus();return}
  if(!confirm(p.packageName+' — ৳'+p.price+'\nআপনার Wallet থেকে টাকা কেটে অর্ডার করা হবে। নিশ্চিত?'))return;
  var prev=btn.textContent;
  btn.textContent='অর্ডার হচ্ছে...';btn.style.pointerEvents='none';
  try{
    var r=await api('/api/customer/orders',p);
    user=r.user;localStorage.setItem(USER_KEY,JSON.stringify(user));syncProfile();
    toast('অর্ডার সফল! Order ID: '+r.order.id);showOrders();
  }catch(e){toast(e.message);if(/ব্যালেন্স/.test(e.message))addMoney()}
  finally{btn.textContent=logged()?'Buy Now':'Login';btn.style.pointerEvents=''}
}

// Reliable mobile-safe payment selection
document.addEventListener('click',function(e){
  var orderMethod=e.target.closest&&e.target.closest('.ariyan-order-method[data-method]');
  if(orderMethod){
    e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();
    var pending=window.__ariyanPendingOrderPayment;
    if(!pending){toast('অর্ডারের তথ্য পাওয়া যায়নি। আবার Buy Now চাপুন।');return}
    detailPage(orderMethod.getAttribute('data-method'),Number(pending.price),pending);
    return;
  }
  var walletMethod=e.target.closest&&e.target.closest('.ariyan-pay-method[data-method]');
  if(walletMethod){
    e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();
    detailPage(walletMethod.getAttribute('data-method'),activePaymentAmount,null);
    return;
  }
  var payOption=e.target.closest&&e.target.closest('.po[data-pay]');
  if(payOption){
    var product=payOption.closest('main');
    if(product){
      e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();
      product.querySelectorAll('.po[data-pay]').forEach(function(x){x.classList.remove('on')});
      payOption.classList.add('on');
    }
  }
},true);

// Intercept product Buy buttons
document.addEventListener('click',function(e){
  var b=e.target.closest&&e.target.closest('#buyBtn,#uidBuy,#wmBuy,#wlBuy,#luBuy,#inBuy,#dynamicBuy[data-custom-product]');
  if(b){e.preventDefault();e.stopImmediatePropagation();placeOrder(b);return}
  var nav=e.target.closest&&e.target.closest('nav.nav a');
  if(nav){
    var links=[].slice.call(document.querySelectorAll('nav.nav a')),idx=links.indexOf(nav);
    if(idx===1){e.preventDefault();e.stopImmediatePropagation();showOrders()}
    else if(idx===2){e.preventDefault();e.stopImmediatePropagation();addMoney()}
    else if(idx===3){e.preventDefault();e.stopImmediatePropagation();if(!requireLogin())return;location.hash='my-codes'}
  }
},true);

// Account panel controls
document.addEventListener('click',function(e){
  var go=e.target.closest&&e.target.closest('[data-go]');
  if(go){
    var k=go.getAttribute('data-go');
    if(k==='account'){e.preventDefault();e.stopImmediatePropagation();var ap=$('#accPanel');if(ap){ap.classList.remove('show');ap.setAttribute('aria-hidden','true');document.body.style.overflow=''}if(!logged()){authView('login');return}location.hash='account'}
    else if(k==='addmoney'){e.preventDefault();e.stopImmediatePropagation();addMoney()}
    else if(k==='orders'){e.preventDefault();e.stopImmediatePropagation();showOrders()}
    else if(k==='transaction'){e.preventDefault();e.stopImmediatePropagation();showTransactions()}
    else if(k==='codes'){e.preventDefault();e.stopImmediatePropagation();if(logged()){var ap=$('#accPanel');if(ap){ap.classList.remove('show');ap.setAttribute('aria-hidden','true');document.body.style.overflow=''}location.hash='my-codes'}else authView('login')}
    else if(k==='contact'){e.preventDefault();e.stopImmediatePropagation();var ap=$('#accPanel');if(ap){ap.classList.remove('show');ap.setAttribute('aria-hidden','true');document.body.style.overflow=''}location.hash='contact-us'}
  }
  var add=e.target.closest&&e.target.closest('#acAdd');
  if(add){e.preventDefault();e.stopImmediatePropagation();addMoney()}
  var rf=e.target.closest&&e.target.closest('#acRf');
  if(rf){e.preventDefault();e.stopImmediatePropagation();refreshMe().then(function(){toast('Wallet আপডেট হয়েছে')})}
  var lo=e.target.closest&&e.target.closest('#acLogout,#accLo');
  if(lo){e.preventDefault();e.stopImmediatePropagation();if(logged()){clearSession();close();toast('Logged out')}else authView('login')}
},true);

// Admin-managed payment artwork is reflected in all product checkout selectors.
(async function applyPaymentLogos(){try{var info=await api('/api/payment-info'),cfg=info.settings||{};document.querySelectorAll('.po[data-pay="Wallet Pay"] .pbx img').forEach(function(img){if(cfg.walletLogoUrl)img.src=cfg.walletLogoUrl});document.querySelectorAll('.po[data-pay="Instant Pay"] .pbx img').forEach(function(img){if(cfg.instantLogoUrl)img.src=cfg.instantLogoUrl});}catch(e){/* retain bundled artwork when settings are unavailable */}})();
// Instant Pay is handled at Buy Now and submits a separate order-payment request; it never credits the wallet.
// Make the account page show actual session details and load balance on startup.
function protectPrivateRoute(){
  var route=location.hash;
  var privateRoutes=['#my-orders','#my-codes','#account','#my-transaction'];
  if(privateRoutes.indexOf(route)!==-1 && !localStorage.getItem(TOKEN_KEY)){
    location.hash='';
    authView('login');
    return;
  }
  // Re-fetch customer-specific data whenever My Orders / My Transaction is opened,
  // including a direct page reload with that hash in the address bar.
  if(route==='#my-orders')showOrders();
  else if(route==='#my-transaction')showTransactions();
}
window.addEventListener('hashchange',protectPrivateRoute);
window.addEventListener('load',function(){
  syncBuyNowButtons();
  if(token){syncProfile();refreshMe()}else syncProfile();
  protectPrivateRoute();
});
// Also handle scripts initialized after the browser's load event.
if(document.readyState==='complete')setTimeout(protectPrivateRoute,0);
window.addEventListener('storage',function(e){if(e.key===TOKEN_KEY){token=e.newValue||'';if(!token){user=null;syncProfile();if(['#my-orders','#my-codes','#account','#my-transaction'].indexOf(location.hash)!==-1){location.hash='';authView('login')}}}});
// Expose a simple API for other site components.
renderRank(0,0);renderAccountWelcome();window.ARiYANCustomer={openLogin:function(){authView('login')},addMoney:addMoney,orders:showOrders,transactions:showTransactions,refresh:refreshMe};
})();
