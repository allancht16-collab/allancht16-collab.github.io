/* MiseEnPlace – socle commun des modules (connexion, synchronisation Supabase, annuler, fenêtres) */
(()=>{
const SUPABASE_URL='https://pmbdwbrmzkrlvefxtwvd.supabase.co';
const SUPABASE_KEY='eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InBtYmR3YnJtemtybHZlZnh0d3ZkIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTc2MDE1MzUsImV4cCI6MjExMzE3NzUzNX0.1S0SJWZDDK0Lm8pGI0Bp7_RQ9qd2GqHghTIOXXXUoHE';
const MODS=[['/app/','MiseEnPlace'],['/stock/','Stock'],['/planning/','Planning'],['/couts/','Coûts et marges']];

const $=id=>document.getElementById(id);
const pad=n=>String(n).padStart(2,'0');
const ymd=t=>t.getFullYear()+'-'+pad(t.getMonth()+1)+'-'+pad(t.getDate());
const parse=s=>{const [y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d)};
const today=()=>ymd(new Date());
const addDays=(s,n)=>{const t=parse(s);t.setDate(t.getDate()+n);return ymd(t)};
const monday=s=>{const t=parse(s);const w=(t.getDay()+6)%7;t.setDate(t.getDate()-w);return ymd(t)};
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,6);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const chf=n=>(+n||0).toLocaleString('fr-CH',{style:'currency',currency:'CHF'});
const num=(n,d=2)=>(+n||0).toLocaleString('fr-CH',{maximumFractionDigits:d});
const fdate=s=>{const [y,m,d]=s.split('-');return d+'.'+m+'.'+y};
const JOURS=['Lundi','Mardi','Mercredi','Jeudi','Vendredi','Samedi','Dimanche'];
const dayName=s=>JOURS[(parse(s).getDay()+6)%7];
const clone=o=>JSON.parse(JSON.stringify(o));
const toNum=v=>{const x=parseFloat(String(v??'').replace(',','.'));return isFinite(x)?x:0};

const sb=window.supabase?window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY):null;
let cfg,S,synced,me=null,queue=Promise.resolve(),tT,onSave=null;
const undo=[];

function empty(){const o={resto:'Mon restaurant'};Object.keys(cfg.tables).forEach(k=>o[k]=[]);return o}
const setSync=t=>{const e=$('sync');if(e)e.textContent=t};
const strip=({user_id,created_at,...r})=>{for(const k in r)if(r[k]===null)delete r[k];return r};

async function load(){
 setSync('Chargement…');
 const names=Object.keys(cfg.tables);
 const res=await Promise.all([...names.map(k=>sb.from(cfg.tables[k]).select('*').order('created_at')),sb.from('reglages').select('resto').maybeSingle()]);
 const bad=res.find(r=>r.error);if(bad)throw bad.error;
 const n=empty();names.forEach((k,i)=>n[k]=res[i].data.map(strip));
 if(res[names.length].data?.resto)n.resto=res[names.length].data.resto;
 S=n;synced=clone(S);undo.length=0;render();setSync('À jour');
}
async function pushDiff(){
 if(!me)return;
 const prev=synced,cur=clone(S);synced=cur;let n=0;
 for(const [k,t] of Object.entries(cfg.tables)){
  const pm=new Map(prev[k].map(r=>[r.id,JSON.stringify(r)]));
  const up=cur[k].filter(r=>pm.get(r.id)!==JSON.stringify(r)).map(r=>({...r,user_id:me.id}));
  const ids=new Set(cur[k].map(r=>r.id));
  const del=prev[k].filter(r=>!ids.has(r.id)).map(r=>r.id);
  if(up.length){n++;const {error}=await sb.from(t).upsert(up,{onConflict:'user_id,id'});if(error)throw error}
  if(del.length){n++;const {error}=await sb.from(t).delete().in('id',del);if(error)throw error}
 }
 if(prev.resto!==cur.resto){n++;const {error}=await sb.from('reglages').upsert({user_id:me.id,resto:cur.resto});if(error)throw error}
 if(n)setSync('Enregistré');
}
function save(){queue=queue.then(pushDiff).catch(err=>{console.error(err);toast('Erreur d’enregistrement, données rechargées');return load().catch(()=>setSync('Hors ligne'))})}

function change(msg,fn){undo.push(JSON.stringify(S));if(undo.length>30)undo.shift();fn();render();if(msg)toast(msg)}
function toast(m){$('tMsg').textContent=m;$('toast').hidden=false;clearTimeout(tT);tT=setTimeout(()=>$('toast').hidden=true,6000)}

function curTab(){const t=location.hash.slice(1);return (cfg.tabs||[]).some(x=>x[0]===t)?t:(cfg.tabs?.[0]?.[0]||'')}
function render(){
 if(!me)return;
 save();
 const cur=curTab();
 if(cfg.tabs){
  $('tabs').innerHTML=cfg.tabs.map(([id,l])=>{const b=cfg.badge?.(id);return `<a href="#${id}" ${id===cur?'aria-current="page"':''}>${l}${b?`<span class="n">${b}</span>`:''}</a>`}).join('');
  cfg.tabs.forEach(([id])=>{const v=$('v-'+id);if(v)v.hidden=id!==cur});
 }
 if(cfg.stats)$('stats').innerHTML=cfg.stats().map(([v,l,hot])=>`<div class="${hot?'hot':''}"><b>${esc(v)}</b><span>${esc(l)}</span></div>`).join('');
 cfg.render(cur);
}

/* fenêtres */
function dlg(title,html,fn){$('dT').textContent=title;$('dF').innerHTML=html;onSave=fn;$('ov').hidden=false;$('dF').querySelector('input,select')?.focus()}
function close(){$('ov').hidden=true;onSave=null}
const fld=(l,n,v,t='text',x='')=>`<label>${l}<input name="${n}" type="${t}" value="${esc(v)}" ${x}></label>`;
const sel=(l,n,opts,v)=>`<label>${l}<select name="${n}">${opts.map(o=>{const [val,lab]=Array.isArray(o)?o:[o,o];return `<option value="${esc(val)}" ${String(val)===String(v)?'selected':''}>${esc(lab)}</option>`}).join('')}</select></label>`;
const btns=del=>`<div class="acts" style="grid-column:1/-1">${del?`<button type="button" data-act="${del}">Supprimer</button>`:''}<span style="flex:1"></span><button type="button" data-core="close">Fermer</button><button class="pri" type="submit">Enregistrer</button></div>`;

function shell(){
 document.body.insertAdjacentHTML('afterbegin',`<header class="hd"><div class="wrap"><div class="top"><div><nav class="mods" aria-label="Modules">${MODS.map(([h,l])=>`<a href="${h}" ${h===cfg.path?'aria-current="page"':''}>${l}</a>`).join('')}</nav><h1>${cfg.title}</h1><p>${cfg.sub}</p></div>
<div class="who" id="who" hidden><span id="whoMail"></span> <span id="sync"></span><button data-core="refresh">Actualiser</button><button data-core="logout">Déconnexion</button></div></div>${cfg.stats?'<div class="stats" id="stats"></div>':''}</div></header>
${cfg.tabs?'<nav class="tabs" id="nav" hidden aria-label="Sections"><div class="wrap" id="tabs"></div></nav>':''}
<section class="auth" id="auth" hidden><h2 style="margin:0">Connexion</h2><p class="mut" style="margin:6px 0 0">Connectez-vous pour accéder à votre restaurant sur tous vos appareils.</p>
<form id="authForm"><label>E-mail<input id="aMail" type="email" autocomplete="email" required></label><label>Mot de passe<input id="aPass" type="password" autocomplete="current-password" minlength="6" required></label><p class="err" id="aErr" role="alert"></p><button class="pri" type="submit">Se connecter</button><button type="button" data-core="signup">Créer un compte</button><button type="button" class="edit" data-core="forgot">Mot de passe oublié</button><p class="mut" style="font-size:13px;margin:0">En créant un compte, vous acceptez les <a href="/conditions/">conditions d’utilisation</a> et la <a href="/confidentialite/">politique de confidentialité</a>.</p></form></section>`);
 document.body.insertAdjacentHTML('beforeend',`<div class="ov" id="ov" hidden><div class="dlg" role="dialog" aria-modal="true" aria-labelledby="dT"><h3 id="dT"></h3><form id="dF" class="form"></form></div></div><div class="toast" id="toast" role="status" hidden><span id="tMsg"></span><button id="tUndo">Annuler</button></div>`);
 $('tUndo').onclick=()=>{if(undo.length){S=JSON.parse(undo.pop());render()}$('toast').hidden=true};
 $('ov').addEventListener('click',e=>{if(e.target.id==='ov')close()});
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('ov').hidden)close()});
 $('dF').addEventListener('submit',e=>{e.preventDefault();const fd=new FormData($('dF'));const f=onSave;close();f&&f(Object.fromEntries(fd),fd)});
 $('authForm').addEventListener('submit',async e=>{e.preventDefault();authErr('');
  const {error}=await sb.auth.signInWithPassword({email:$('aMail').value.trim(),password:$('aPass').value});
  if(error)authErr(/confirm/i.test(error.message)?'Adresse e-mail pas encore confirmée : ouvrez le lien reçu par e-mail.':'E-mail ou mot de passe incorrect.')});
 document.addEventListener('click',async e=>{const b=e.target.closest('[data-core]');if(!b)return;const a=b.dataset.core;
  if(a==='close')close();
  else if(a==='refresh')queue=queue.then(load).catch(er=>toast('Impossible de charger : '+er.message));
  else if(a==='logout')sb.auth.signOut();
  else if(a==='signup')signup();
  else if(a==='forgot'){const email=$('aMail').value.trim();if(!email)return authErr('Indiquez d’abord votre e-mail.');const {error}=await sb.auth.resetPasswordForEmail(email,{redirectTo:location.origin+'/app/'});authErr(error?error.message:'E-mail envoyé : suivez le lien pour choisir un nouveau mot de passe.')}
 });
 addEventListener('hashchange',render);
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&me)queue=queue.then(load).catch(()=>setSync('Hors ligne'))});
}
const authErr=t=>$('aErr').textContent=t;
async function signup(){
 authErr('');const email=$('aMail').value.trim(),password=$('aPass').value;
 if(!email||password.length<6)return authErr('Indiquez un e-mail et un mot de passe d’au moins 6 caractères.');
 const {data,error}=await sb.auth.signUp({email,password,options:{emailRedirectTo:location.origin+'/app/'}});
 if(error)return authErr(error.message);
 if(!data.session)authErr('Compte créé. Confirmez votre adresse avec le lien reçu par e-mail, puis connectez-vous.');
}
function setUser(u){
 me=u;
 $('auth').hidden=!!u;$('app').hidden=!u;$('who').hidden=!u;if($('nav'))$('nav').hidden=!u;
 if(u){$('whoMail').textContent=u.email||'';queue=queue.then(load).catch(e=>toast('Impossible de charger : '+e.message))}
 else{S=empty();synced=clone(S)}
}
async function passwordRecovery(){
 dlg('Nouveau mot de passe',`<label style="grid-column:1/-1">Nouveau mot de passe<input name="pw" type="password" minlength="6" required autocomplete="new-password"></label>`+btns(),
  async d=>{const {error}=await sb.auth.updateUser({password:d.pw});toast(error?'Erreur : '+error.message:'Mot de passe modifié')});
}

window.MEP={
 get S(){return S},set S(v){S=v},
 $,esc,chf,num,fdate,today,addDays,monday,dayName,uid,toNum,parse,
 change,toast,dlg,close,fld,sel,btns,render,
 start(c){
  cfg=c;S=empty();synced=clone(S);shell();
  if(!sb){$('auth').hidden=false;authErr('Impossible de charger le service de connexion. Vérifiez votre connexion Internet puis rechargez la page.');return}
  sb.auth.getSession().then(({data:{session}})=>{
   setUser(session?.user||null);
   sb.auth.onAuthStateChange((ev,s)=>{if(ev==='PASSWORD_RECOVERY')passwordRecovery();const u=s?.user||null;if((u&&u.id)!==(me&&me.id))setUser(u)});
  });
 }
};
})();
