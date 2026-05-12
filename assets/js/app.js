import { initializeApp, deleteApp } from "https://www.gstatic.com/firebasejs/10.12.5/firebase-app.js";
import { getAuth, signInWithEmailAndPassword, signOut, onAuthStateChanged, createUserWithEmailAndPassword } from "https://www.gstatic.com/firebasejs/10.12.5/firebase-auth.js";
import { getFirestore, doc, getDoc, setDoc, updateDoc, addDoc, collection, query, where, orderBy, limit, onSnapshot, serverTimestamp, getDocs, arrayUnion } from "https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js";

const firebaseConfig = { apiKey:"AIzaSyALDHOw43-LoPuiapg6kwnEoFgeCyH_7pY", authDomain:"projetos-adm-dp.firebaseapp.com", projectId:"projetos-adm-dp", storageBucket:"projetos-adm-dp.firebasestorage.app", messagingSenderId:"233956964536", appId:"1:233956964536:web:356b039b16646aad669c4d", measurementId:"G-VVC2W7QL3B" };
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const $ = (s,r=document)=>r.querySelector(s);
const $$ = (s,r=document)=>Array.from(r.querySelectorAll(s));
const appEl = $('#app');
let state = { user:null, profile:null, role:null, unsub:[], selectedChat:null, currentView:'home' };
const MAX_MESSAGE_LENGTH = 1200;
const EMOJIS = ['😀','😄','😂','😊','😍','😎','🤩','😇','👍','👏','🙏','🎮','⚽','🏀','🎨','📚','⭐','❤️','🔥','🎉'];
const BAD_WORDS = ['merda','porra','caralho','bosta','idiota','burro','otario','otário','desgraça','droga','fdp','puta','pqp','cacete','inferno','imbecil','palhaço','lixo','nojento','babaca'];
const avatars = Array.from({length:20},(_,i)=>({id:`avatar_${i+1}`,src:`assets/images/avatars/avatar_${i+1}.svg`}));
const agePresets = {
  strict:{label:'6 a 8 anos',dailyLimitMinutes:45,allowedStartTime:'16:00',allowedEndTime:'19:30',allowGroups:false,allowPrivateChats:true,contactsOnly:true,requireParentApprovalForOutgoing:true,requireParentApprovalForIncoming:true,blockLinks:true,blockPersonalData:true},
  moderate:{label:'9 a 11 anos',dailyLimitMinutes:75,allowedStartTime:'15:00',allowedEndTime:'20:30',allowGroups:true,allowPrivateChats:true,contactsOnly:true,requireParentApprovalForOutgoing:true,requireParentApprovalForIncoming:true,blockLinks:true,blockPersonalData:true},
  teen:{label:'12 a 13 anos',dailyLimitMinutes:100,allowedStartTime:'14:00',allowedEndTime:'21:00',allowGroups:true,allowPrivateChats:true,contactsOnly:true,requireParentApprovalForOutgoing:false,requireParentApprovalForIncoming:true,blockLinks:true,blockPersonalData:true}
};
function toast(msg){ const t=$('#toast'); if(!t) return alert(msg); t.textContent=msg; t.classList.remove('hidden'); setTimeout(()=>t.classList.add('hidden'),3600); }
function clone(id){ return document.importNode($(id).content,true); }
function esc(s=''){ return String(s).replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;'}[m])); }
function ts(v){ try{return v?.toDate ? v.toDate().toLocaleString('pt-BR') : ''}catch{return ''} }
function imgFor(id){ return avatars.find(a=>a.id===id)?.src || avatars[0].src; }
function cleanUnsubs(){ state.unsub.forEach(u=>{try{u()}catch{}}); state.unsub=[]; }
function navIcon(id){ return ({home:'🏠',friends:'👥',groups:'🎮',notifications:'🔔',profile:'🙂',rules:'📜',children:'🧒',requests:'✅',chats:'💬',alerts:'⚠️',reports:'📊',settings:'⚙️',parents:'👪',audit:'🧾',badwords:'🛡️',legal:'⚖️',health:'💚',modes:'⏸️',onboarding:'🧭'}[id]||'•'); }
function filterContent(text){ let out=text.trim(); const findings=[]; BAD_WORDS.forEach(w=>{ const re=new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')}\\b`,'giu'); out=out.replace(re,m=>{findings.push({type:'bad_word',value:m,severity:'medium'});return '*'.repeat(m.length);}); });
  [{type:'phone',re:/\b(?:\+?55\s?)?(?:\(?\d{2}\)?\s?)?(?:9\d{4}|\d{4})[-\s]?\d{4}\b/g,severity:'high'}, {type:'email',re:/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi,severity:'high'}, {type:'link',re:/\b(?:https?:\/\/|www\.)\S+\b/gi,severity:'medium'}, {type:'address',re:/\b(?:rua|avenida|av\.|alameda|travessa|cep|bairro)\b[^.!?]{0,50}/gi,severity:'high'}].forEach(p=>{ out=out.replace(p.re,m=>{findings.push({type:p.type,value:p.type,severity:p.severity}); return '*'.repeat(Math.min(m.length,18));}); });
  const severity=findings.some(f=>f.severity==='high')?'high':findings.length?'medium':'none'; return {text:out, findings, severity, hasAlert:findings.length>0}; }
async function audit(action,details={}){ try{ await addDoc(collection(db,'auditLogs'),{action,actorId:state.user?.uid||null,actorRole:state.role||null,details,createdAt:serverTimestamp(),userAgent:navigator.userAgent}); }catch{} }
async function notifyUser(userId,title,body,severity='info'){ try{ await addDoc(collection(db,'notifications'),{userId,title,body,severity,read:false,createdAt:serverTimestamp()}); }catch{} }
async function createSecondaryUser(email,password){ const sec=initializeApp(firebaseConfig,'Secondary'+Date.now()); const a=getAuth(sec); const cred=await createUserWithEmailAndPassword(a,email,password); await signOut(a); await deleteApp(sec); return cred.user.uid; }
async function getUser(id){ const s=await getDoc(doc(db,'users',id)); return s.exists()?{id:s.id,...s.data()}:null; }
async function myChildren(){ const s=await getDocs(query(collection(db,'users'),where('role','==','child'),where('parentId','==',state.user.uid))); return s.docs.map(d=>({id:d.id,...d.data()})); }
function isWithinTime(cfg){ if(!cfg.allowedStartTime||!cfg.allowedEndTime) return true; const now=new Date(); const cur=String(now.getHours()).padStart(2,'0')+':'+String(now.getMinutes()).padStart(2,'0'); return cur>=cfg.allowedStartTime && cur<=cfg.allowedEndTime; }
function pauseUntilText(v){ try{ const d=v?.toDate ? v.toDate() : (v ? new Date(v) : null); return d && d.getTime()>Date.now() ? d.toLocaleString('pt-BR') : ''; }catch{return ''} }
function canChildChat(){ if(state.profile.status==='blocked') return 'Conta bloqueada pelo responsável.'; const pause=pauseUntilText(state.profile.chatPausedUntil); if(pause) return `Chat pausado pelo responsável até ${pause}.`; if(state.profile.schoolMode===true) return 'Modo Escola ativo pelo responsável.'; if(state.profile.sleepMode===true) return 'Modo Sono ativo pelo responsável.'; if(!state.profile.allowPrivateChats) return 'Chat privado desativado pelo responsável.'; if(!isWithinTime(state.profile)) return `Fora do horário permitido (${state.profile.allowedStartTime || '--'}-${state.profile.allowedEndTime || '--'}).`; return ''; }

onAuthStateChanged(auth, async user=>{ cleanUnsubs(); state.user=user; state.profile=null; state.role=null; if(!user) return renderAuth(); const snap=await getDoc(doc(db,'users',user.uid)); if(!snap.exists()) return renderMissingProfile(); state.profile={id:user.uid,...snap.data()}; state.role=state.profile.role; renderDashboard(); });
function renderMissingProfile(){ appEl.innerHTML='<main class="auth-layout"><section class="auth-card"><h1>Perfil não configurado</h1><p>Esta conta ainda não foi liberada. Peça para o responsável concluir o cadastro.</p><button class="primary" id="out">Sair</button></section></main>'; $('#out').onclick=()=>signOut(auth); }
function renderAuth(){ appEl.innerHTML=''; appEl.appendChild(clone('#auth-template')); $('#login-btn').onclick=async()=>{ try{ await signInWithEmailAndPassword(auth,$('#login-email').value.trim(),$('#login-password').value); }catch(e){ toast('Erro ao entrar: '+e.message); } }; }
function renderDashboard(){ appEl.innerHTML=''; appEl.appendChild(clone('#dashboard-template')); $('#user-chip').innerHTML=`<b>${esc(state.profile.name||state.user.email)}</b><br><small>${esc(state.role)}</small><div id="mini-notify"></div>`; $('#logout-btn').onclick=()=>signOut(auth); $('#menu-btn').onclick=()=>$('#sidebar').classList.toggle('open'); $('#collapse-btn').onclick=()=>$('.dashboard').classList.toggle('sidebar-collapsed');
  const items = state.role==='admin' ? [['home','Resumo'],['parents','Pais'],['children','Crianças'],['health','Saúde'],['chats','Conversas'],['alerts','Alertas'],['badwords','Filtros'],['reports','Relatórios'],['audit','Auditoria'],['legal','Legal']] : state.role==='parent' ? [['home','Resumo'],['onboarding','Guia'],['health','Saúde'],['children','Meus filhos'],['modes','Modos'],['requests','Aprovações'],['chats','Conversas'],['alerts','Alertas'],['reports','Relatórios'],['notifications','Notificações'],['settings','Configurações']] : [['home','Conversar'],['onboarding','Guia'],['friends','Amigos'],['groups','Grupos'],['notifications','Avisos'],['profile','Meu perfil'],['rules','Regras']];
  $('#nav').innerHTML=items.map(([id,l])=>`<button data-view="${id}" title="${l}"><b>${navIcon(id)}</b><span>${l}</span></button>`).join(''); $$('#nav button').forEach(b=>b.onclick=()=>navigate(b.dataset.view)); listenNotifications(); navigate(items[0][0]); }
function setTitle(t,s=''){ $('#page-title').textContent=t; $('#page-subtitle').textContent=s; $('#view').innerHTML=''; }
function navigate(view){ cleanUnsubs(); listenNotifications(); state.currentView=view; $$('#nav button').forEach(b=>b.classList.toggle('active',b.dataset.view===view)); $('#sidebar').classList.remove('open'); const fn=Views[`${state.role}_${view}`]||Views[`${state.role}_home`]; fn(); }
function listenNotifications(){ if(!state.user) return; const q=query(collection(db,'notifications'),where('userId','==',state.user.uid),where('read','==',false),limit(20)); const unsub=onSnapshot(q,s=>{ const el=$('#mini-notify'); if(el) el.innerHTML=s.size?`<span class="pill warn">${s.size} aviso(s)</span>`:''; }); state.unsub.push(unsub); }

const Views = {
  admin_home: async()=>{ setTitle('Painel Admin','Supervisão geral'); $('#view').innerHTML=`<div class="grid"><div class="panel col-3 stat"><span>Pais</span><b id="st-p">...</b></div><div class="panel col-3 stat"><span>Crianças</span><b id="st-c">...</b></div><div class="panel col-3 stat"><span>Chats</span><b id="st-ch">...</b></div><div class="panel col-3 stat"><span>Alertas</span><b id="st-a">...</b></div><section class="panel col-12"><h2>Versão atualizada</h2><p>Envio de mensagem corrigido, amigos com botão de conversa, 20 avatares estilo mascote, chat responsivo, menu recolhível, Saúde da Criança, Modos Escola/Sono/Pausa, onboarding e conquistas saudáveis.</p></section></div>`; $('#st-p').textContent=await count('users','role','parent'); $('#st-c').textContent=await count('users','role','child'); $('#st-ch').textContent=await count('chats'); $('#st-a').textContent=await count('alerts'); },
  admin_parents:()=>renderParents(), admin_children:()=>renderChildren(true), admin_health:()=>renderHealth(true), admin_chats:()=>renderChatSupervisor(true), admin_alerts:()=>renderAlerts(true), admin_badwords:()=>renderSimple('Filtros','O filtro local bloqueia palavrões, telefones, e-mails, links e endereços antes do envio.'), admin_reports:()=>renderReports(true), admin_audit:()=>renderAudit(), admin_legal:()=>renderSimple('Legal','Mantenha termos, política de privacidade e regras familiares revisados.'),
  parent_home: async()=>{ setTitle('Painel do Pai','Supervisão dos filhos'); $('#view').innerHTML=`<div class="grid"><div class="panel col-4 stat"><span>Filhos</span><b id="my-c">...</b></div><div class="panel col-4 stat"><span>Alertas</span><b id="my-a">...</b></div><div class="panel col-4 stat"><span>Conversas</span><b id="my-ch">...</b></div><section class="panel col-12"><h2>Atalhos</h2><div class="actions"><button class="secondary" data-go="children">Configurar filhos</button><button class="secondary" data-go="requests">Aprovar amizades</button><button class="secondary" data-go="chats">Ver conversas</button><button class="secondary" data-go="health">Saúde da criança</button><button class="secondary" data-go="modes">Modos rápidos</button></div></section></div>`; const children=await myChildren(); $('#my-c').textContent=children.length; $('#my-a').textContent=await count('alerts','parentIds','array-contains',state.user.uid); $('#my-ch').textContent=await count('chats','parentIds','array-contains',state.user.uid); $$('[data-go]').forEach(b=>b.onclick=()=>navigate(b.dataset.go)); },
  parent_onboarding:()=>renderOnboarding('parent'), parent_health:()=>renderHealth(false), parent_modes:()=>renderModes(), parent_children:()=>renderChildren(false), parent_requests:()=>renderRequests(), parent_chats:()=>renderChatSupervisor(false), parent_alerts:()=>renderAlerts(false), parent_reports:()=>renderReports(false), parent_notifications:()=>renderNotifications(), parent_settings:()=>renderSettings(),
  child_home:()=>renderChildChat(), child_onboarding:()=>renderOnboarding('child'), child_friends:()=>renderChildFriends(), child_groups:()=>renderSimple('Grupos','Grupos ficam disponíveis quando o responsável habilitar.'), child_notifications:()=>renderNotifications(), child_profile:()=>renderChildProfile(), child_rules:()=>renderSimple('Regras','Seja educado. Não compartilhe telefone, endereço, escola, e-mail, links ou redes sociais. Avise seus pais se algo incomodar.')
};
async function count(coll, field, opOrVal, val){ let q; if(!field) q=query(collection(db,coll)); else { const ops=['array-contains','==']; const op=ops.includes(opOrVal)?opOrVal:'=='; const v=ops.includes(opOrVal)?val:opOrVal; q=query(collection(db,coll),where(field,op,v)); } const s=await getDocs(q); return s.size; }
function renderSimple(title, body){ setTitle(title); $('#view').innerHTML=`<section class="panel"><p>${esc(body)}</p></section>`; }
function avatarPicker(selected='avatar_1'){ return `<div class="avatar-grid">${avatars.map(a=>`<button type="button" class="avatar-choice ${a.id===selected?'selected':''}" data-pick="${a.id}"><img class="avatar" src="${a.src}" alt="avatar"></button>`).join('')}</div>`; }
function bindPicker(root, cb){ $$('[data-pick]',root).forEach(b=>b.onclick=()=>{ $$('[data-pick]',root).forEach(x=>x.classList.remove('selected')); b.classList.add('selected'); cb(b.dataset.pick); }); }
function presetOptions(sel='moderate'){ return Object.entries(agePresets).map(([k,p])=>`<option value="${k}" ${k===sel?'selected':''}>${p.label}</option>`).join(''); }
function applyPreset(prefix,preset){ Object.entries(agePresets[preset]||{}).forEach(([k,v])=>{ const el=$(`#${prefix}-${k}`); if(!el) return; if(el.type==='checkbox') el.checked=!!v; else el.value=String(v); }); }
function renderParents(){ setTitle('Pais','Criar e listar responsáveis'); $('#view').innerHTML=`<div class="grid"><section class="panel col-5"><h2>Criar pai</h2><label>Nome<input id="p-name"></label><label>E-mail<input id="p-email" type="email"></label><label>Senha provisória<input id="p-pass" value="Pai@123456"></label><button id="create-parent" class="primary">Criar</button></section><section class="panel col-7"><h2>Responsáveis</h2><div id="parents-list" class="list"></div></section></div>`; $('#create-parent').onclick=async()=>{ try{ const uid=await createSecondaryUser($('#p-email').value.trim(),$('#p-pass').value); await setDoc(doc(db,'users',uid),{role:'parent',name:$('#p-name').value.trim(),email:$('#p-email').value.trim(),status:'active',children:[],createdAt:serverTimestamp(),createdBy:state.user.uid}); toast('Pai criado.'); }catch(e){ toast(e.message); } }; state.unsub.push(onSnapshot(query(collection(db,'users'),where('role','==','parent')),s=>{$('#parents-list').innerHTML=s.docs.map(d=>{const x=d.data(); return `<div class="item"><div><b>${esc(x.name)}</b><br><small>${esc(x.email)}</small></div><span class="pill ok">${esc(x.status||'active')}</span></div>`}).join('')||'<p>Nenhum pai.</p>'; })); }
function renderChildren(isAdmin){ setTitle(isAdmin?'Crianças':'Meus filhos'); const create=isAdmin?'':`<section class="panel col-5"><h2>Criar filho</h2><div class="form-grid"><label>Nome<input id="c-name"></label><label>Usuário<input id="c-user" placeholder="pedro482"></label><label>Senha<input id="c-pass" value="Filho@123456"></label><label>Perfil<select id="c-preset">${presetOptions()}</select></label><label>Limite diário<input id="c-dailyLimitMinutes" type="number" value="75"></label><label>Início<input id="c-allowedStartTime" type="time" value="15:00"></label><label>Fim<input id="c-allowedEndTime" type="time" value="20:30"></label><label><input id="c-contactsOnly" type="checkbox" checked> Somente amigos aprovados</label><label><input id="c-allowPrivateChats" type="checkbox" checked> Permitir conversas</label><label><input id="c-allowGroups" type="checkbox" checked> Permitir grupos</label><label><input id="c-blockLinks" type="checkbox" checked> Bloquear links</label><label><input id="c-blockPersonalData" type="checkbox" checked> Bloquear dados pessoais</label></div><h3>Avatar</h3><div id="avatar-pick">${avatarPicker()}</div><button id="create-child" class="primary">Criar conta</button></section>`; $('#view').innerHTML=`<div class="grid">${create}<section class="panel ${isAdmin?'col-12':'col-7'}"><h2>Lista</h2><div id="children-list" class="list"></div></section></div>`; let selected='avatar_1'; if(!isAdmin){ bindPicker($('#avatar-pick'),id=>selected=id); $('#c-preset').onchange=e=>applyPreset('c',e.target.value); $('#create-child').onclick=async()=>{ try{ const username=$('#c-user').value.trim().toLowerCase().replace(/[^a-z0-9_.-]/g,''); if(!username) return toast('Informe usuário válido.'); const uid=await createSecondaryUser(`${username}@kids.local`,$('#c-pass').value); const data={role:'child',name:$('#c-name').value.trim(),username,email:`${username}@kids.local`,avatarId:selected,parentId:state.user.uid,parentIds:[state.user.uid],friendCode:(username.slice(0,6).toUpperCase()+'-'+Math.floor(1000+Math.random()*9000)),status:'active',agePreset:$('#c-preset').value,dailyLimitMinutes:Number($('#c-dailyLimitMinutes').value||75),allowedStartTime:$('#c-allowedStartTime').value,allowedEndTime:$('#c-allowedEndTime').value,contactsOnly:$('#c-contactsOnly').checked,allowPrivateChats:$('#c-allowPrivateChats').checked,allowGroups:$('#c-allowGroups').checked,blockLinks:$('#c-blockLinks').checked,blockPersonalData:$('#c-blockPersonalData').checked,requireParentApprovalForOutgoing:agePresets[$('#c-preset').value].requireParentApprovalForOutgoing,requireParentApprovalForIncoming:true,acceptedChildRules:true,schoolMode:false,sleepMode:false,chatPausedUntil:null,achievements:[],onboardingDone:false,createdAt:serverTimestamp(),createdBy:state.user.uid}; await setDoc(doc(db,'users',uid),data); await updateDoc(doc(db,'users',state.user.uid),{children:arrayUnion(uid)}).catch(()=>{}); toast(`Filho criado. Login: ${username}@kids.local`); }catch(e){ toast(e.message); } }; }
  const q=isAdmin?query(collection(db,'users'),where('role','==','child')):query(collection(db,'users'),where('role','==','child'),where('parentId','==',state.user.uid)); state.unsub.push(onSnapshot(q,s=>{$('#children-list').innerHTML=s.docs.map(d=>childRow({id:d.id,...d.data()})).join('')||'<p>Nenhuma criança.</p>'; $$('[data-block-child]').forEach(b=>b.onclick=toggleChildBlock); })); }
function childRow(x){const mode=x.schoolMode?'Escola':x.sleepMode?'Sono':pauseUntilText(x.chatPausedUntil)?'Pausado':'Normal'; return `<div class="item"><div class="item-main"><img class="avatar" src="${imgFor(x.avatarId)}"><div><b>${esc(x.name)}</b><br><small>@${esc(x.username)} | código ${esc(x.friendCode||'')}</small><br><small>${x.allowedStartTime||'--'}-${x.allowedEndTime||'--'} | ${x.contactsOnly?'amigos aprovados':'aberto'} | modo: ${mode}</small></div></div><button class="danger" data-block-child="${x.id}">${x.status==='blocked'?'Desbloquear':'Bloquear'}</button></div>`}
async function toggleChildBlock(e){ const id=e.currentTarget.dataset.blockChild; const ref=doc(db,'users',id); const s=await getDoc(ref); await updateDoc(ref,{status:s.data().status==='blocked'?'active':'blocked'}); }

function requestStatusLabel(st){ return ({pending:'Aguardando responsáveis',approved:'Aprovado',denied:'Recusado'}[st]||st||'pendente'); }
function renderRequests(){ setTitle('Aprovações','Fluxo visual de amizade: enviado, aguardando responsáveis e aprovado'); $('#view').innerHTML='<section class="panel"><h2>Pedidos de amizade</h2><p class="muted">Cada pedido mostra quem solicitou, para quem vai e em qual etapa está.</p><div id="requests-list" class="list"></div></section>'; const q=query(collection(db,'friendRequests'),where('parentIds','array-contains',state.user.uid)); state.unsub.push(onSnapshot(q,s=>{$('#requests-list').innerHTML=s.docs.map(d=>{const x={id:d.id,...d.data()}; const cls=x.status==='approved'?'ok':x.status==='denied'?'danger':'warn'; return `<div class="item request-card"><div><b>${esc(x.fromName)} → ${esc(x.toName)}</b><br><span class="pill ${cls}">${requestStatusLabel(x.status)}</span><div class="timeline"><span class="done">Pedido enviado</span><span class="${x.status==='pending'?'active':'done'}">Responsáveis analisando</span><span class="${x.status==='approved'?'done':x.status==='denied'?'bad':''}">${x.status==='denied'?'Recusado':'Amizade liberada'}</span></div></div>${x.status==='pending'?`<div class="actions"><button class="ok" data-approve="${x.id}">Aprovar</button><button class="danger" data-deny="${x.id}">Recusar</button></div>`:''}</div>`}).join('')||'<p>Nenhum pedido.</p>'; $$('[data-approve]').forEach(b=>b.onclick=()=>approveFriend(b.dataset.approve,true)); $$('[data-deny]').forEach(b=>b.onclick=()=>approveFriend(b.dataset.deny,false)); })); }
async function approveFriend(id, ok){ const r=await getDoc(doc(db,'friendRequests',id)); if(!r.exists()) return; const x=r.data(); await updateDoc(doc(db,'friendRequests',id),{status:ok?'approved':'denied',reviewedBy:state.user.uid,reviewedAt:serverTimestamp()}); if(ok){ const fid=[x.fromChildId,x.toChildId].sort().join('_'); await setDoc(doc(db,'friendships',fid),{children:[x.fromChildId,x.toChildId],parents:Array.from(new Set(x.parentIds||[])),status:'active',createdFrom:id,createdAt:serverTimestamp()},{merge:true}); await notifyUser(x.fromChildId,'Amizade aprovada',`Você já pode conversar com ${x.toName}.`); await notifyUser(x.toChildId,'Amizade aprovada',`Você já pode conversar com ${x.fromName}.`); } toast(ok?'Amizade aprovada.':'Pedido recusado.'); }
async function findChildByCode(code){ const s=await getDocs(query(collection(db,'users'),where('role','==','child'),where('friendCode','==',code.trim().toUpperCase()),limit(1))); return s.docs[0]?{id:s.docs[0].id,...s.docs[0].data()}:null; }
function renderChildFriends(){ setTitle('Amigos','Lista de amigos adicionados e botão para chamar em conversa'); $('#view').innerHTML=`<div class="grid"><section class="panel col-5"><h2>Adicionar amigo</h2><p class="muted">Digite o código do amigo. O pedido vai para aprovação dos responsáveis.</p><label>Código do amigo<input id="friend-code" placeholder="PEDRO4-1234"></label><button id="send-friend" class="primary">Enviar pedido</button><h3>Meu código</h3><p><span class="pill">${esc(state.profile.friendCode||'sem código')}</span></p><h3>Status dos pedidos</h3><div id="my-requests" class="list compact"></div></section><section class="panel col-7"><h2>Meus amigos</h2><div id="friends-list" class="list"></div></section></div>`; $('#send-friend').onclick=sendFriendRequest; listenFriends('#friends-list', true); listenMyFriendRequests(); }
async function sendFriendRequest(){ try{ const other=await findChildByCode($('#friend-code').value); if(!other) return toast('Código não encontrado.'); if(other.id===state.user.uid) return toast('Esse é o seu próprio código.'); const parentIds=Array.from(new Set([state.profile.parentId, other.parentId].filter(Boolean))); await addDoc(collection(db,'friendRequests'),{fromChildId:state.user.uid,toChildId:other.id,fromName:state.profile.name,toName:other.name,fromParentId:state.profile.parentId,toParentId:other.parentId,parentIds,childIds:[state.user.uid,other.id],status:'pending',createdAt:serverTimestamp()}); await Promise.all(parentIds.map(pid=>notifyUser(pid,'Pedido de amizade',`${state.profile.name} quer conversar com ${other.name}.`))); toast('Pedido enviado para aprovação.'); }catch(e){ toast(e.message); } }
function listenFriends(sel, withButtons=false, onPick=null){ const q=query(collection(db,'friendships'),where('children','array-contains',state.user.uid)); const unsub=onSnapshot(q,async s=>{ const rows=[]; for(const d of s.docs){ const x=d.data(); if(x.status&&x.status!=='active') continue; const otherId=(x.children||[]).find(id=>id!==state.user.uid); const other=await getUser(otherId); if(other) rows.push({friendshipId:d.id,...other}); } const el=$(sel); if(!el) return; el.innerHTML=rows.map(f=>`<div class="item"><div class="item-main"><img class="avatar" src="${imgFor(f.avatarId)}"><div><b>${esc(f.name)}</b><br><small>@${esc(f.username||'')}</small></div></div>${withButtons?`<button class="primary" data-chat-friend="${f.id}">Conversar</button>`:''}</div>`).join('')||'<p>Nenhum amigo aprovado ainda.</p>'; $$('[data-chat-friend]',el).forEach(b=>b.onclick=async()=>{ const chat=await openPrivateChat(b.dataset.chatFriend); navigate('home'); setTimeout(()=>selectChat(chat.id),80); }); if(onPick) onPick(rows); }); state.unsub.push(unsub); }
async function openPrivateChat(otherId){ const other=await getUser(otherId); if(!other) throw new Error('Amigo não encontrado.'); const ids=[state.user.uid,otherId].sort(); const parentIds=Array.from(new Set([state.profile.parentId, other.parentId].filter(Boolean))); const existing=await getDocs(query(collection(db,'chats'),where('type','==','private'),where('participants','array-contains',state.user.uid),limit(25))); const found=existing.docs.find(d=>{ const p=d.data().participants||[]; return ids.every(id=>p.includes(id))&&p.length===2; }); if(found) return {id:found.id,...found.data()}; const ref=await addDoc(collection(db,'chats'),{type:'private',title:`${state.profile.name} e ${other.name}`,participants:ids,parentIds,participantNames:{[state.user.uid]:state.profile.name,[otherId]:other.name},participantAvatars:{[state.user.uid]:state.profile.avatarId||'avatar_1',[otherId]:other.avatarId||'avatar_1'},createdBy:state.user.uid,createdAt:serverTimestamp(),updatedAt:serverTimestamp(),lastMessage:''}); return {id:ref.id,participants:ids,parentIds,title:`${state.profile.name} e ${other.name}`}; }
function renderChildChat(){ setTitle('Conversar','Escolha uma conversa ou chame um amigo'); $('#view').innerHTML=`<div class="chat-layout"><aside class="chat-list"><h2>Conversas</h2><div id="chat-list" class="list"></div><hr><h3>Amigos</h3><div id="chat-friends" class="list"></div></aside><section id="chat-box" class="chat-box"><div class="empty-chat"><div><h2>Selecione uma conversa</h2><p>Use a lista de amigos para iniciar.</p></div></div></section></div>`; listenChats(false); listenFriends('#chat-friends',true); }
function listenChats(supervisor=false){ const field= state.role==='child'?'participants':'parentIds'; const q=query(collection(db,'chats'),where(field,'array-contains',state.user.uid)); const unsub=onSnapshot(q,s=>{ const el=$('#chat-list'); if(!el) return; const docs=s.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>(b.updatedAt?.seconds||0)-(a.updatedAt?.seconds||0)); el.innerHTML=docs.map(c=>`<button class="item full" data-chat="${c.id}"><div><b>${esc(c.title||'Conversa')}</b><br><small>${esc(c.lastMessage||'Sem mensagens')}</small></div></button>`).join('')||'<p>Nenhuma conversa.</p>'; $$('[data-chat]',el).forEach(b=>b.onclick=()=>selectChat(b.dataset.chat,supervisor)); }); state.unsub.push(unsub); }
async function selectChat(chatId, supervisor=false){ state.selectedChat=chatId; const c=await getDoc(doc(db,'chats',chatId)); if(!c.exists()) return toast('Conversa não encontrada.'); const chat={id:c.id,...c.data()}; const disabled= state.role==='child' ? canChildChat() : 'supervisor'; $('#chat-box').innerHTML=`<header class="chat-head"><b>${esc(chat.title||'Conversa')}</b><span class="pill">${chat.type||'chat'}</span></header><div id="messages" class="messages"></div>${state.role==='child'?`<footer class="composer"><div class="emoji-row">${EMOJIS.map(e=>`<button type="button" data-emoji="${e}">${e}</button>`).join('')}</div><textarea id="msg-text" rows="2" maxlength="${MAX_MESSAGE_LENGTH}" placeholder="Escreva uma mensagem..." ${disabled?'disabled':''}></textarea><button id="send-msg" class="primary" ${disabled?'disabled':''}>Enviar</button>${disabled?`<small class="muted">${esc(disabled)}</small>`:''}</footer>`:''}`; if(state.role==='child'){ $$('[data-emoji]').forEach(b=>b.onclick=()=>{ $('#msg-text').value += b.dataset.emoji; $('#msg-text').focus(); }); $('#send-msg').onclick=()=>sendMessage(chat); $('#msg-text').addEventListener('keydown',e=>{ if(e.key==='Enter'&&!e.shiftKey){ e.preventDefault(); sendMessage(chat); } }); }
  const mq=query(collection(db,'messages'),where('chatId','==',chatId),orderBy('createdAt','asc'),limit(200)); const unsub=onSnapshot(mq,s=>{ const m=$('#messages'); if(!m) return; m.innerHTML=s.docs.map(d=>{const x=d.data(); return `<div class="bubble ${x.senderId===state.user.uid?'me':''}"><b>${esc(x.senderName||'')}</b><br>${esc(x.text||'')}<small>${ts(x.createdAt)}</small></div>`}).join('')||'<p class="muted">Sem mensagens ainda.</p>'; m.scrollTop=m.scrollHeight; }); state.unsub.push(unsub); }
async function sendMessage(chat){ const err=canChildChat(); if(err) return toast(err); const box=$('#msg-text'); const raw=(box.value||'').trim(); if(!raw) return; if(raw.length>MAX_MESSAGE_LENGTH) return toast('Mensagem muito longa.'); const filtered=filterContent(raw); try{ await addDoc(collection(db,'messages'),{chatId:chat.id,senderId:state.user.uid,senderName:state.profile.name||state.profile.username,text:filtered.text,originalText:filtered.hasAlert?raw:null,findings:filtered.findings,severity:filtered.severity,parentIds:chat.parentIds||state.profile.parentIds||[state.profile.parentId],participants:chat.participants||[],createdAt:serverTimestamp()}); await updateDoc(doc(db,'chats',chat.id),{lastMessage:filtered.text,updatedAt:serverTimestamp()}).catch(()=>{}); if(filtered.hasAlert){ await addDoc(collection(db,'alerts'),{chatId:chat.id,childId:state.user.uid,childName:state.profile.name,text:raw,filteredText:filtered.text,findings:filtered.findings,severity:filtered.severity,parentIds:chat.parentIds||[state.profile.parentId],createdAt:serverTimestamp()}); await Promise.all((chat.parentIds||[]).map(pid=>notifyUser(pid,'Alerta de segurança',`${state.profile.name} enviou conteúdo sensível.`,'warning'))); } box.value=''; await maybeAwardKindness(filtered, raw); }catch(e){ console.error(e); toast('Não foi possível enviar. Tente novamente em instantes ou peça ajuda ao responsável.'); } }

function listenMyFriendRequests(){ const q=query(collection(db,'friendRequests'),where('childIds','array-contains',state.user.uid),limit(50)); const unsub=onSnapshot(q,s=>{ const el=$('#my-requests'); if(!el) return; el.innerHTML=s.docs.map(d=>{const x=d.data(); const other=x.fromChildId===state.user.uid?x.toName:x.fromName; const cls=x.status==='approved'?'ok':x.status==='denied'?'danger':'warn'; return `<div class="mini-card"><b>${esc(other)}</b><br><span class="pill ${cls}">${requestStatusLabel(x.status)}</span></div>`}).join('')||'<p class="muted">Nenhum pedido enviado ou recebido.</p>'; }); state.unsub.push(unsub); }
const ACHIEVEMENTS = {kind:'Palavras gentis',helper:'Pediu ajuda',safe:'Segurança primeiro',respect:'Respeitou o chat'};
function achievementHtml(list=[]){ const set=new Set(list); return Object.entries(ACHIEVEMENTS).map(([id,label])=>`<span class="badge ${set.has(id)?'earned':''}">🏅 ${label}</span>`).join(''); }
async function maybeAwardKindness(filtered, raw=''){ if(filtered.hasAlert) return; const lower=String(raw).toLowerCase(); const current=Array.isArray(state.profile.achievements)?state.profile.achievements:[]; const add=[]; if(!current.includes('respect')) add.push('respect'); if(/obrigad|por favor|desculp|bom dia|boa tarde|boa noite/.test(lower) && !current.includes('kind')) add.push('kind'); if(/ajuda|socorro|pai|mãe|mae|responsável|responsavel/.test(lower) && !current.includes('helper')) add.push('helper'); if(add.length){ const next=[...new Set([...current,...add])]; state.profile.achievements=next; await updateDoc(doc(db,'users',state.user.uid),{achievements:next}).catch(()=>{}); await notifyUser(state.user.uid,'Nova conquista!',`Você ganhou: ${add.map(a=>ACHIEVEMENTS[a]).join(', ')}.`); } }
async function childMetrics(child){
  if(state.role==='admin'){
    const [alerts, chats, friendships] = await Promise.all([count('alerts','childId',child.id), count('chats','participants','array-contains',child.id), count('friendships','children','array-contains',child.id)]);
    return {alerts,chats,friendships};
  }
  const [aSnap,cSnap,fSnap]=await Promise.all([
    getDocs(query(collection(db,'alerts'),where('parentIds','array-contains',state.user.uid),limit(200))),
    getDocs(query(collection(db,'chats'),where('parentIds','array-contains',state.user.uid),limit(200))),
    getDocs(query(collection(db,'friendships'),where('parents','array-contains',state.user.uid),limit(200)))
  ]);
  return {alerts:aSnap.docs.filter(d=>d.data().childId===child.id).length, chats:cSnap.docs.filter(d=>(d.data().participants||[]).includes(child.id)).length, friendships:fSnap.docs.filter(d=>(d.data().children||[]).includes(child.id)).length};
}
async function renderHealth(isAdmin=false){ setTitle('Saúde da Criança','Indicadores rápidos de uso, segurança, amizades e conquistas'); $('#view').innerHTML='<section class="panel"><h2>Carregando indicadores...</h2></section>'; const children=isAdmin?(await getDocs(query(collection(db,'users'),where('role','==','child')))).docs.map(d=>({id:d.id,...d.data()})):await myChildren(); const cards=[]; for(const c of children){ const m=await childMetrics(c); const mode=c.schoolMode?'Modo Escola':c.sleepMode?'Modo Sono':pauseUntilText(c.chatPausedUntil)?'Pausado':'Normal'; cards.push(`<section class="panel health-card"><div class="item-main"><img class="avatar" src="${imgFor(c.avatarId)}"><div><h2>${esc(c.name||c.username)}</h2><p class="muted">@${esc(c.username||'')} · ${mode}</p></div></div><div class="health-grid"><div><b>${m.chats}</b><span>Conversas</span></div><div><b>${m.friendships}</b><span>Amigos</span></div><div><b>${m.alerts}</b><span>Alertas</span></div><div><b>${c.dailyLimitMinutes||0}</b><span>min/dia</span></div></div><h3>Conquistas</h3><div class="badge-grid">${achievementHtml(c.achievements||[])}</div></section>`); } $('#view').innerHTML=cards.length?`<div class="grid">${cards.map(c=>`<div class="col-6">${c}</div>`).join('')}</div>`:'<section class="panel"><p>Nenhuma criança encontrada.</p></section>'; }
function renderModes(){ setTitle('Modos rápidos','Ative Escola, Sono ou uma Pausa temporária sem alterar todas as regras'); $('#view').innerHTML='<section class="panel"><h2>Meus filhos</h2><div id="modes-list" class="list"></div></section>'; const q=query(collection(db,'users'),where('role','==','child'),where('parentId','==',state.user.uid)); state.unsub.push(onSnapshot(q,s=>{ const el=$('#modes-list'); el.innerHTML=s.docs.map(d=>{const c={id:d.id,...d.data()}; const p=pauseUntilText(c.chatPausedUntil); return `<div class="item mode-card"><div class="item-main"><img class="avatar" src="${imgFor(c.avatarId)}"><div><b>${esc(c.name)}</b><br><small>Escola: ${c.schoolMode?'ativo':'inativo'} · Sono: ${c.sleepMode?'ativo':'inativo'} ${p?'· pausado até '+esc(p):''}</small></div></div><div class="actions"><button class="secondary" data-school="${c.id}">${c.schoolMode?'Desativar Escola':'Modo Escola'}</button><button class="secondary" data-sleep="${c.id}">${c.sleepMode?'Desativar Sono':'Modo Sono'}</button><button class="secondary" data-pause="${c.id}" data-min="30">Pausar 30 min</button><button class="secondary" data-pause="${c.id}" data-min="60">Pausar 1h</button><button class="ghost" data-clear-pause="${c.id}">Limpar pausa</button></div></div>`}).join('')||'<p>Nenhum filho cadastrado.</p>'; $$('[data-school]').forEach(b=>b.onclick=()=>toggleMode(b.dataset.school,'schoolMode')); $$('[data-sleep]').forEach(b=>b.onclick=()=>toggleMode(b.dataset.sleep,'sleepMode')); $$('[data-pause]').forEach(b=>b.onclick=()=>pauseChild(b.dataset.pause,Number(b.dataset.min))); $$('[data-clear-pause]').forEach(b=>b.onclick=()=>updateDoc(doc(db,'users',b.dataset.clearPause),{chatPausedUntil:null})); })); }
async function toggleMode(childId, field){ const u=await getUser(childId); await updateDoc(doc(db,'users',childId),{[field]:!u[field]}); }
async function pauseChild(childId, minutes){ await updateDoc(doc(db,'users',childId),{chatPausedUntil:new Date(Date.now()+minutes*60000)}); }
function renderOnboarding(kind){ setTitle('Guia inicial','Passo a passo para começar com segurança'); const parent=kind==='parent'; const steps=parent?['Crie a conta do filho e escolha um avatar.','Defina horário, limite diário e bloqueios.','Aprove apenas amizades conhecidas.','Use Saúde da Criança para acompanhar sinais.','Ative Modo Escola, Sono ou Pausa quando necessário.']:['Escolha seu avatar.','Leia as regras do chat.','Adicione amigos pelo código.','Chame um amigo para conversar.','Avise um responsável se algo incomodar.']; $('#view').innerHTML=`<section class="panel onboarding"><h2>${parent?'Para responsáveis':'Para crianças'}</h2><div class="steps">${steps.map((s,i)=>`<div class="step"><b>${i+1}</b><span>${esc(s)}</span></div>`).join('')}</div><button class="primary" id="finish-onboarding">Marcar como visto</button></section>`; $('#finish-onboarding').onclick=async()=>{ await updateDoc(doc(db,'users',state.user.uid),{onboardingDone:true}).catch(()=>{}); toast('Guia marcado como visto.'); }; }
function renderChatSupervisor(isAdmin){ setTitle('Conversas','Visualização supervisionada'); $('#view').innerHTML=`<div class="chat-layout"><aside class="chat-list"><h2>Conversas</h2><div id="chat-list" class="list"></div></aside><section id="chat-box" class="chat-box"><div class="empty-chat"><p>Selecione uma conversa.</p></div></section></div>`; listenChats(true); }
function renderAlerts(isAdmin){ setTitle('Alertas','Conteúdos filtrados'); $('#view').innerHTML='<section class="panel"><div id="alerts-list" class="list"></div></section>'; const q=isAdmin?query(collection(db,'alerts'),orderBy('createdAt','desc'),limit(100)):query(collection(db,'alerts'),where('parentIds','array-contains',state.user.uid),limit(100)); state.unsub.push(onSnapshot(q,s=>{$('#alerts-list').innerHTML=s.docs.map(d=>{const x=d.data(); return `<div class="item alert-card"><div><b>${esc(x.childName||'Criança')}</b><br><small>${ts(x.createdAt)} | ${esc(x.severity||'')}</small><p>${esc(x.filteredText||x.text||'')}</p></div></div>`}).join('')||'<p>Nenhum alerta.</p>'; })); }
function renderReports(){ setTitle('Relatórios','Resumo simples'); $('#view').innerHTML='<section class="panel"><p>Use as abas Conversas e Alertas para auditoria. Esta versão mantém dados estruturados em chats, messages, alerts e auditLogs.</p></section>'; }
function renderAudit(){ setTitle('Auditoria'); $('#view').innerHTML='<section class="panel"><div id="audit-list" class="list"></div></section>'; state.unsub.push(onSnapshot(query(collection(db,'auditLogs'),orderBy('createdAt','desc'),limit(80)),s=>{$('#audit-list').innerHTML=s.docs.map(d=>{const x=d.data(); return `<div class="item"><div><b>${esc(x.action)}</b><br><small>${ts(x.createdAt)} | ${esc(x.actorRole||'')}</small></div></div>`}).join('')||'<p>Sem auditoria.</p>'; })); }
function renderNotifications(){ setTitle('Notificações'); $('#view').innerHTML='<section class="panel"><div id="notes" class="list"></div></section>'; state.unsub.push(onSnapshot(query(collection(db,'notifications'),where('userId','==',state.user.uid),limit(100)),s=>{$('#notes').innerHTML=s.docs.map(d=>{const x=d.data(); return `<div class="item"><div><b>${esc(x.title)}</b><br><small>${ts(x.createdAt)}</small><p>${esc(x.body||'')}</p></div><button class="secondary" data-read="${d.id}">Lida</button></div>`}).join('')||'<p>Nenhuma notificação.</p>'; $$('[data-read]').forEach(b=>b.onclick=()=>updateDoc(doc(db,'notifications',b.dataset.read),{read:true})); })); }
function renderSettings(){ setTitle('Configurações'); $('#view').innerHTML=`<section class="panel"><h2>Meus dados</h2><label>Nome<input id="set-name" value="${esc(state.profile.name||'')}"></label><button class="primary" id="save-settings">Salvar</button></section>`; $('#save-settings').onclick=async()=>{ await updateDoc(doc(db,'users',state.user.uid),{name:$('#set-name').value.trim()}); toast('Salvo.'); }; }
function renderChildProfile(){ setTitle('Meu perfil'); $('#view').innerHTML=`<section class="panel"><img class="big-avatar" src="${imgFor(state.profile.avatarId)}"><h2>${esc(state.profile.name||'')}</h2><p>@${esc(state.profile.username||'')}</p><p>Código de amigo: <span class="pill">${esc(state.profile.friendCode||'')}</span></p><h3>Conquistas saudáveis</h3><div class="badge-grid">${achievementHtml(state.profile.achievements||[])}</div><h3>Trocar avatar</h3><div id="avatar-pick">${avatarPicker(state.profile.avatarId||'avatar_1')}</div><button class="primary" id="save-avatar">Salvar avatar</button></section>`; let selected=state.profile.avatarId||'avatar_1'; bindPicker($('#avatar-pick'),id=>selected=id); $('#save-avatar').onclick=async()=>{ await updateDoc(doc(db,'users',state.user.uid),{avatarId:selected}); state.profile.avatarId=selected; toast('Avatar salvo.'); }; }

/* ===== KidSafe v4: notificacoes inteligentes, seguranca, grupos, bloqueios, relatorios ===== */
const REPORT_REASONS = [
  ['offense','Mensagem ofensiva'],
  ['stranger','Pessoa estranha'],
  ['personal_data','Pedido de dados pessoais'],
  ['outside_app','Convite para sair do app'],
  ['other','Outro motivo']
];
const NOTIFICATION_TYPES = {friend_request:'Amizade', friend_approved:'Amizade aprovada', group:'Grupo', alert:'Seguranca', time:'Tempo', system:'Sistema', achievement:'Conquista', report:'Denuncia'};
function notificationKey(type, id, userId){ return `${type}:${id}:${userId}`; }
async function notifyUnique(userId,title,body,type='system',severity='info',key=''){
  const nkey = key || notificationKey(type, `${title}:${body}`.slice(0,80), userId);
  try{
    const exists = await getDocs(query(collection(db,'notifications'),where('userId','==',userId),where('notificationKey','==',nkey),limit(1)));
    if(!exists.empty) return exists.docs[0].id;
    const ref = await addDoc(collection(db,'notifications'),{userId,title,body,type,severity,notificationKey:nkey,read:false,resolved:false,archived:false,status:'unread',createdAt:serverTimestamp()});
    return ref.id;
  }catch(e){ console.warn('notifyUnique', e); return null; }
}
notifyUser = async function(userId,title,body,severity='info',type='system',key=''){
  return notifyUnique(userId,title,body,type,severity,key);
};
async function resolveNotificationsByKey(userId, key, extra={}){
  const s = await getDocs(query(collection(db,'notifications'),where('userId','==',userId),where('notificationKey','==',key),limit(20))).catch(()=>null);
  if(!s) return;
  await Promise.all(s.docs.map(d=>updateDoc(doc(db,'notifications',d.id),{read:true,resolved:true,status:'resolved',resolvedAt:serverTimestamp(),...extra}).catch(()=>{})));
}
async function resolveFriendRequestNotifications(req){
  const ids = Array.from(new Set([...(req.parentIds||[]), req.fromChildId, req.toChildId].filter(Boolean)));
  await Promise.all(ids.map(uid=>resolveNotificationsByKey(uid, notificationKey('friend_request', req.requestKey||[req.fromChildId,req.toChildId].sort().join('_'), uid))));
}
function riskLabel(score){ return score >= 70 ? ['Alto','danger'] : score >= 35 ? ['Medio','warn'] : ['Baixo','ok']; }
function calcRisk(m){ return Math.min(100, (m.alerts||0)*18 + (m.friendships||0)*3 + (m.reports||0)*22 + (m.blocked||0)*14); }
async function countWhere(coll, clauses=[]){
  const qref = clauses.length ? query(collection(db,coll), ...clauses, limit(250)) : query(collection(db,coll), limit(250));
  const s = await getDocs(qref).catch(()=>({size:0,docs:[]}));
  return s.size;
}
async function logDecision(action, targetId, beforeData={}, afterData={}){
  await audit(action,{targetId,before:beforeData,after:afterData,decisionAt:new Date().toISOString()});
}

renderDashboard = function(){ appEl.innerHTML=''; appEl.appendChild(clone('#dashboard-template')); $('#user-chip').innerHTML=`<b>${esc(state.profile.name||state.user.email)}</b><br><small>${esc(state.role)}</small><div id="mini-notify"></div>`; $('#logout-btn').onclick=()=>signOut(auth); $('#menu-btn').onclick=()=>$('#sidebar').classList.toggle('open'); $('#collapse-btn').onclick=()=>$('.dashboard').classList.toggle('sidebar-collapsed');
  const items = state.role==='admin' ? [['home','Resumo'],['parents','Pais'],['children','Criancas'],['health','Saude'],['chats','Conversas'],['groups','Grupos'],['blocked','Bloqueios'],['alerts','Alertas'],['badwords','Filtros'],['reports','Relatorios'],['audit','Auditoria'],['legal','Legal']] : state.role==='parent' ? [['home','Resumo'],['onboarding','Guia'],['health','Saude'],['children','Meus filhos'],['modes','Modos'],['requests','Aprovacoes'],['chats','Conversas'],['groups','Grupos'],['blocked','Bloqueios'],['alerts','Alertas'],['reports','Relatorios'],['notifications','Notificacoes'],['settings','Configuracoes']] : [['home','Conversar'],['onboarding','Guia'],['friends','Amigos'],['groups','Grupos'],['notifications','Avisos'],['profile','Meu perfil'],['rules','Regras']];
  $('#nav').innerHTML=items.map(([id,l])=>`<button data-view="${id}" title="${l}"><b>${navIcon(id)}</b><span>${l}</span></button>`).join('');
  $$('#nav button').forEach(b=>b.onclick=()=>navigate(b.dataset.view)); listenNotifications(); navigate(items[0][0]);
};
const oldNavIcon = navIcon;
navIcon = function(id){ return ({groups:'🧩',blocked:'🚫',health:'💚',reports:'📦'}[id] || oldNavIcon(id)); };

Views.admin_groups = ()=>renderGroups(true);
Views.parent_groups = ()=>renderGroups(false);
Views.admin_blocked = ()=>renderBlockedContacts(true);
Views.parent_blocked = ()=>renderBlockedContacts(false);
Views.parent_reports = ()=>renderReports(false);
Views.admin_reports = ()=>renderReports(true);
Views.parent_notifications = ()=>renderNotifications();
Views.child_notifications = ()=>renderNotifications();
Views.parent_health = ()=>renderHealth(false);
Views.admin_health = ()=>renderHealth(true);
Views.parent_chats = ()=>renderChatSupervisor(false);
Views.admin_chats = ()=>renderChatSupervisor(true);
Views.child_groups = ()=>renderChildGroups();

sendFriendRequest = async function(){
  try{
    const other=await findChildByCode($('#friend-code').value);
    if(!other) return toast('Codigo nao encontrado.');
    if(other.id===state.user.uid) return toast('Esse e o seu proprio codigo.');
    const pair=[state.user.uid,other.id].sort();
    const friendshipId=pair.join('_');
    const friendship=await getDoc(doc(db,'friendships',friendshipId));
    if(friendship.exists() && friendship.data().status==='active') return toast('Essa amizade ja esta aprovada.');
    const reqId=friendshipId;
    const existing=await getDoc(doc(db,'friendRequests',reqId));
    if(existing.exists() && existing.data().status==='pending') return toast('Ja existe um pedido pendente para esse amigo.');
    const parentIds=Array.from(new Set([state.profile.parentId, other.parentId].filter(Boolean)));
    const data={requestKey:reqId,fromChildId:state.user.uid,toChildId:other.id,fromName:state.profile.name,toName:other.name,fromParentId:state.profile.parentId,toParentId:other.parentId,parentIds,childIds:[state.user.uid,other.id],status:'pending',createdAt:serverTimestamp(),updatedAt:serverTimestamp()};
    await setDoc(doc(db,'friendRequests',reqId),data,{merge:false});
    await Promise.all(parentIds.map(pid=>notifyUnique(pid,'Pedido de amizade',`${state.profile.name} quer conversar com ${other.name}.`,'friend_request','warning',notificationKey('friend_request',reqId,pid))));
    await logDecision('friend_request_created', reqId, {}, data);
    toast('Pedido enviado para aprovacao.');
  }catch(e){ console.error(e); toast(e.message || 'Nao foi possivel enviar o pedido.'); }
};

approveFriend = async function(id, ok){
  const ref=doc(db,'friendRequests',id); const r=await getDoc(ref); if(!r.exists()) return;
  const x=r.data(); if(x.status !== 'pending') return toast('Esse pedido ja foi resolvido.');
  const after={status:ok?'approved':'denied',reviewedBy:state.user.uid,reviewedAt:serverTimestamp(),resolvedAt:serverTimestamp(),updatedAt:serverTimestamp()};
  await updateDoc(ref,after);
  await resolveFriendRequestNotifications({...x, requestKey:id});
  if(ok){
    const fid=[x.fromChildId,x.toChildId].sort().join('_');
    await setDoc(doc(db,'friendships',fid),{children:[x.fromChildId,x.toChildId],parents:Array.from(new Set(x.parentIds||[])),status:'active',blockedBy:null,blockedReason:null,createdFrom:id,createdAt:serverTimestamp(),updatedAt:serverTimestamp()},{merge:true});
    await notifyUnique(x.fromChildId,'Amizade aprovada',`Voce ja pode conversar com ${x.toName}.`,'friend_approved','success',notificationKey('friend_approved',fid,x.fromChildId));
    await notifyUnique(x.toChildId,'Amizade aprovada',`Voce ja pode conversar com ${x.fromName}.`,'friend_approved','success',notificationKey('friend_approved',fid,x.toChildId));
  }
  await logDecision(ok?'friend_request_approved':'friend_request_denied', id, x, after);
  toast(ok?'Amizade aprovada.':'Pedido recusado.');
};

listenMyFriendRequests = function(){
  const q=query(collection(db,'friendRequests'),where('childIds','array-contains',state.user.uid),limit(50));
  const unsub=onSnapshot(q,s=>{ const el=$('#my-requests'); if(!el) return; el.innerHTML=s.docs.map(d=>{const x=d.data(); const other=x.fromChildId===state.user.uid?x.toName:x.fromName; const cls=x.status==='approved'?'ok':x.status==='denied'?'danger':x.status==='pending'?'warn':'neutral'; return `<div class="mini-card"><b>${esc(other)}</b><br><span class="pill ${cls}">${requestStatusLabel(x.status)}</span>${x.resolvedAt?`<br><small>${ts(x.resolvedAt)}</small>`:''}</div>`}).join('')||'<p class="muted">Nenhum pedido enviado ou recebido.</p>'; }); state.unsub.push(unsub);
};

listenFriends = function(sel, withButtons=false, onPick=null){
  const q=query(collection(db,'friendships'),where('children','array-contains',state.user.uid));
  const unsub=onSnapshot(q,async s=>{ const rows=[]; for(const d of s.docs){ const x=d.data(); if(x.status&&x.status!=='active') continue; const otherId=(x.children||[]).find(id=>id!==state.user.uid); const other=await getUser(otherId); if(other) rows.push({friendshipId:d.id,...other}); } const el=$(sel); if(!el) return; el.innerHTML=rows.map(f=>`<div class="item"><div class="item-main"><img class="avatar" src="${imgFor(f.avatarId)}"><div><b>${esc(f.name)}</b><br><small>@${esc(f.username||'')}</small></div></div>${withButtons?`<div class="actions"><button class="primary" data-chat-friend="${f.id}">Conversar</button><button class="secondary" data-report-friend="${f.id}">Avisar</button></div>`:''}</div>`).join('')||'<p>Nenhum amigo aprovado ainda.</p>'; $$('[data-chat-friend]',el).forEach(b=>b.onclick=async()=>{ const chat=await openPrivateChat(b.dataset.chatFriend); navigate('home'); setTimeout(()=>selectChat(chat.id),80); }); $$('[data-report-friend]',el).forEach(b=>b.onclick=()=>quickReportFriend(b.dataset.reportFriend)); if(onPick) onPick(rows); }); state.unsub.push(unsub);
};
async function quickReportFriend(friendId){ const other=await getUser(friendId); const reason=prompt('O que incomodou? Escreva em poucas palavras.'); if(!reason) return; await addDoc(collection(db,'reports'),{type:'friend_report',childId:state.user.uid,childName:state.profile.name,reportedUserId:friendId,reportedUserName:other?.name||'',reason, parentIds:[state.profile.parentId],createdAt:serverTimestamp(),status:'open'}); await notifyUnique(state.profile.parentId,'Relato da crianca',`${state.profile.name} relatou um problema com ${other?.name||'um contato'}.`,'report','warning',notificationKey('report',`${state.user.uid}:${friendId}:${Date.now()}`,state.profile.parentId)); toast('Aviso enviado ao responsavel.'); }

selectChat = async function(chatId, supervisor=false){
  state.selectedChat=chatId; const c=await getDoc(doc(db,'chats',chatId)); if(!c.exists()) return toast('Conversa nao encontrada.'); const chat={id:c.id,...c.data()}; const disabled= state.role==='child' ? canChildChat() : 'supervisor';
  $('#chat-box').innerHTML=`<header class="chat-head"><div><b>${esc(chat.title||'Conversa')}</b><br><small>${state.role==='child'?'Chat seguro':'Modo somente leitura para supervisao dos responsaveis'}</small></div><span class="pill">${esc(chat.type||'chat')}</span></header><div id="messages" class="messages"></div>${state.role==='child'?`<footer class="composer"><div class="emoji-row">${EMOJIS.map(e=>`<button type="button" data-emoji="${e}">${e}</button>`).join('')}</div><textarea id="msg-text" rows="2" maxlength="${MAX_MESSAGE_LENGTH}" placeholder="Escreva uma mensagem..." ${disabled?'disabled':''}></textarea><div class="actions"><button id="send-msg" class="primary" ${disabled?'disabled':''}>Enviar</button><button id="report-chat" class="secondary" type="button">Algo me incomodou</button></div>${disabled?`<small class="muted">${esc(disabled)}</small>`:''}</footer>`:`<footer class="readonly-note">Somente leitura: pais e admin acompanham sem entrar na conversa da crianca.</footer>`}`;
  if(state.role==='child'){
    $$('[data-emoji]').forEach(b=>b.onclick=()=>{ $('#msg-text').value += b.dataset.emoji; $('#msg-text').focus(); });
    $('#send-msg').onclick=()=>sendMessage(chat);
    $('#report-chat').onclick=()=>renderReportDialog(chat);
    $('#msg-text').addEventListener('keydown',e=>{ if(e.key==='Enter'&&!e.shiftKey){ e.preventDefault(); sendMessage(chat); } });
  }
  const mq=query(collection(db,'messages'),where('chatId','==',chatId),orderBy('createdAt','asc'),limit(200)); const unsub=onSnapshot(mq,s=>{ const m=$('#messages'); if(!m) return; m.innerHTML=s.docs.map(d=>{const x=d.data(); return `<div class="bubble ${x.senderId===state.user.uid?'me':''}"><b>${esc(x.senderName||'')}</b><br>${esc(x.text||'')}<small>${ts(x.createdAt)}</small>${state.role==='child'&&x.senderId!==state.user.uid?`<button class="link-btn" data-report-msg="${d.id}">Reportar</button>`:''}</div>`}).join('')||'<p class="muted">Sem mensagens ainda.</p>'; $$('[data-report-msg]',m).forEach(b=>b.onclick=()=>renderReportDialog(chat,b.dataset.reportMsg)); m.scrollTop=m.scrollHeight; }); state.unsub.push(unsub);
};
function renderReportDialog(chat, messageId=''){
  const reason = prompt('Por que voce quer avisar seu responsavel?\n1 ofensiva, 2 pessoa estranha, 3 dados pessoais, 4 sair do app, 5 outro');
  if(!reason) return;
  submitChatReport(chat, messageId, reason);
}
async function submitChatReport(chat,messageId,reason){
  const parentIds=chat.parentIds||[state.profile.parentId];
  const ref=await addDoc(collection(db,'reports'),{type:'chat_report',chatId:chat.id,messageId,childId:state.user.uid,childName:state.profile.name,reason,parentIds,status:'open',createdAt:serverTimestamp()});
  await Promise.all(parentIds.map(pid=>notifyUnique(pid,'Crianca pediu ajuda',`${state.profile.name} reportou algo na conversa ${chat.title||''}.`,'report','warning',notificationKey('report',ref.id,pid))));
  const cur=Array.isArray(state.profile.achievements)?state.profile.achievements:[]; if(!cur.includes('safe')){ const next=[...cur,'safe']; state.profile.achievements=next; await updateDoc(doc(db,'users',state.user.uid),{achievements:next}).catch(()=>{}); }
  toast('Seu responsavel foi avisado.');
}
function hasHighRisk(filtered){ return filtered.findings.some(f=>['phone','email','address','link'].includes(f.type) || f.severity==='high'); }
sendMessage = async function(chat){
  const err=canChildChat(); if(err) return toast(err); const box=$('#msg-text'); const raw=(box.value||'').trim(); if(!raw) return; if(raw.length>MAX_MESSAGE_LENGTH) return toast('Mensagem muito longa.'); const filtered=filterContent(raw);
  if(hasHighRisk(filtered)){
    await addDoc(collection(db,'alerts'),{chatId:chat.id,childId:state.user.uid,childName:state.profile.name,text:raw,filteredText:filtered.text,findings:filtered.findings,severity:filtered.severity,parentIds:chat.parentIds||[state.profile.parentId],blockedBeforeSend:true,createdAt:serverTimestamp()}).catch(()=>{});
    await Promise.all((chat.parentIds||[state.profile.parentId]).map(pid=>notifyUnique(pid,'Tentativa bloqueada',`${state.profile.name} tentou compartilhar dado sensivel. A mensagem nao foi enviada.`,'alert','danger',notificationKey('alert',`${chat.id}:${Date.now()}`,pid))));
    return toast('Por seguranca, nao compartilhe telefone, endereco, e-mail, links ou redes sociais no chat.');
  }
  try{ await addDoc(collection(db,'messages'),{chatId:chat.id,senderId:state.user.uid,senderName:state.profile.name||state.profile.username,text:filtered.text,originalText:filtered.hasAlert?raw:null,findings:filtered.findings,severity:filtered.severity,parentIds:chat.parentIds||state.profile.parentIds||[state.profile.parentId],participants:chat.participants||[],createdAt:serverTimestamp()}); await updateDoc(doc(db,'chats',chat.id),{lastMessage:filtered.text,updatedAt:serverTimestamp()}).catch(()=>{}); if(filtered.hasAlert){ await addDoc(collection(db,'alerts'),{chatId:chat.id,childId:state.user.uid,childName:state.profile.name,text:raw,filteredText:filtered.text,findings:filtered.findings,severity:filtered.severity,parentIds:chat.parentIds||[state.profile.parentId],createdAt:serverTimestamp()}); await Promise.all((chat.parentIds||[]).map(pid=>notifyUnique(pid,'Alerta de linguagem',`${state.profile.name} enviou conteudo moderado.`,'alert','warning',notificationKey('alert',`${chat.id}:${Date.now()}`,pid)))); } box.value=''; await maybeAwardKindness(filtered, raw); }catch(e){ console.error(e); toast('Nao foi possivel enviar. Tente novamente em instantes ou peça ajuda ao responsável.'); }
};

renderNotifications = function(){
  setTitle('Central de notificacoes','Filtre, resolva ou arquive avisos sem duplicidade');
  $('#view').innerHTML=`<section class="panel"><div class="actions"><button class="secondary" data-filter="all">Todas</button><button class="secondary" data-filter="friend_request">Amizade</button><button class="secondary" data-filter="alert">Seguranca</button><button class="secondary" data-filter="report">Relatos</button><button class="secondary" data-filter="achievement">Conquistas</button></div><div id="notes" class="list"></div></section>`;
  let current='all'; const render=(docs)=>{ const list=docs.filter(d=>current==='all'||d.data().type===current); $('#notes').innerHTML=list.map(d=>{const x=d.data(); const cls=x.resolved?'ok':x.severity==='danger'?'danger':x.severity==='warning'?'warn':''; return `<div class="item notification-card ${x.resolved?'resolved':''}"><div><b>${esc(x.title)}</b> <span class="pill ${cls}">${esc(NOTIFICATION_TYPES[x.type]||x.type||'Sistema')}</span><br><small>${ts(x.createdAt)} · ${esc(x.status|| (x.read?'read':'unread'))}</small><p>${esc(x.body||'')}</p></div><div class="actions"><button class="secondary" data-read="${d.id}">Lida</button><button class="ok" data-resolve="${d.id}">Resolver</button><button class="ghost" data-archive="${d.id}">Arquivar</button></div></div>`}).join('')||'<p>Nenhuma notificacao nesta categoria.</p>'; $$('[data-read]').forEach(b=>b.onclick=()=>updateDoc(doc(db,'notifications',b.dataset.read),{read:true,status:'read'})); $$('[data-resolve]').forEach(b=>b.onclick=()=>updateDoc(doc(db,'notifications',b.dataset.resolve),{read:true,resolved:true,status:'resolved',resolvedAt:serverTimestamp()})); $$('[data-archive]').forEach(b=>b.onclick=()=>updateDoc(doc(db,'notifications',b.dataset.archive),{archived:true,read:true,status:'archived'})); };
  $$('#view [data-filter]').forEach(b=>b.onclick=()=>{ current=b.dataset.filter; render(lastDocs||[]); }); let lastDocs=[]; state.unsub.push(onSnapshot(query(collection(db,'notifications'),where('userId','==',state.user.uid),limit(120)),s=>{ lastDocs=s.docs.filter(d=>d.data().archived!==true); render(lastDocs); }));
};

renderHealth = async function(isAdmin=false){
  setTitle('Saude da Crianca','Indicadores de uso, risco, seguranca, amizades e conquistas'); $('#view').innerHTML='<section class="panel"><h2>Carregando indicadores...</h2></section>'; const children=isAdmin?(await getDocs(query(collection(db,'users'),where('role','==','child')))).docs.map(d=>({id:d.id,...d.data()})):await myChildren(); const cards=[];
  for(const c of children){ const m=await childMetrics(c); m.reports=await countWhere('reports',[where('childId','==',c.id)]).catch(()=>0); m.blocked=await countWhere('friendships',[where('children','array-contains',c.id)]).catch(()=>0); const risk=calcRisk(m); const [label,cls]=riskLabel(risk); const mode=c.schoolMode?'Modo Escola':c.sleepMode?'Modo Sono':pauseUntilText(c.chatPausedUntil)?'Pausado':'Normal'; cards.push(`<section class="panel health-card"><div class="item-main"><img class="avatar" src="${imgFor(c.avatarId)}"><div><h2>${esc(c.name||c.username)}</h2><p class="muted">@${esc(c.username||'')} · ${mode}</p><span class="pill ${cls}">Risco ${label} · ${risk}/100</span></div></div><div class="risk-bar"><span style="width:${risk}%"></span></div><div class="health-grid"><div><b>${m.chats}</b><span>Conversas</span></div><div><b>${m.friendships}</b><span>Amigos</span></div><div><b>${m.alerts}</b><span>Alertas</span></div><div><b>${m.reports||0}</b><span>Relatos</span></div></div><h3>Conquistas</h3><div class="badge-grid">${achievementHtml(c.achievements||[])}</div></section>`); }
  $('#view').innerHTML=cards.length?`<div class="grid">${cards.map(c=>`<div class="col-6">${c}</div>`).join('')}</div>`:'<section class="panel"><p>Nenhuma crianca encontrada.</p></section>';
};

async function renderBlockedContacts(isAdmin=false){
  setTitle('Contatos bloqueados','Remova, revise e desbloqueie contatos com historico');
  $('#view').innerHTML='<section class="panel"><h2>Carregando bloqueios...</h2><div id="blocked-list" class="list"></div></section>';
  const clauses=isAdmin?[]:[where('parents','array-contains',state.user.uid)];
  const s=await getDocs(clauses.length?query(collection(db,'friendships'),...clauses,limit(200)):query(collection(db,'friendships'),limit(200))).catch(()=>({docs:[]}));
  const rows=[]; for(const d of s.docs){ const x=d.data(); if(x.status!=='blocked') continue; const names=[]; for(const id of x.children||[]){ const u=await getUser(id); if(u) names.push(u.name||u.username); } rows.push({id:d.id,...x,names:names.join(' + ')}); }
  $('#blocked-list').innerHTML=rows.map(r=>`<div class="item"><div><b>${esc(r.names||r.id)}</b><br><small>Motivo: ${esc(r.blockedReason||'nao informado')} · ${ts(r.blockedAt)}</small></div><div class="actions"><button class="ok" data-unblock="${r.id}">Desbloquear</button><button class="danger" data-remove="${r.id}">Remover amizade</button></div></div>`).join('')||'<p>Nenhum contato bloqueado.</p>';
  $$('[data-unblock]').forEach(b=>b.onclick=()=>updateFriendshipStatus(b.dataset.unblock,'active'));
  $$('[data-remove]').forEach(b=>b.onclick=()=>updateFriendshipStatus(b.dataset.remove,'removed'));
}
async function updateFriendshipStatus(id,status){ const ref=doc(db,'friendships',id); const s=await getDoc(ref); const before=s.data(); await updateDoc(ref,{status,updatedAt:serverTimestamp(),blockedBy:status==='blocked'?state.user.uid:null}); await logDecision(`friendship_${status}`,id,before,{status}); toast('Atualizado.'); navigate('blocked'); }

async function renderGroups(isAdmin=false){
  setTitle('Grupos','Regras proprias para grupos, aprovacao e pausa temporaria');
  $('#view').innerHTML=`<section class="panel"><h2>Grupos supervisionados</h2><p class="muted">Grupos precisam de aprovacao dos responsaveis. Pais veem membros e podem pausar temporariamente.</p><div id="groups-list" class="list"></div></section>`;
  const field=state.role==='admin'?'type':'parentIds'; const qref=state.role==='admin'?query(collection(db,'chats'),where('type','==','group'),limit(100)):query(collection(db,'chats'),where('parentIds','array-contains',state.user.uid),limit(100));
  state.unsub.push(onSnapshot(qref,s=>{ const groups=s.docs.map(d=>({id:d.id,...d.data()})).filter(g=>g.type==='group'); $('#groups-list').innerHTML=groups.map(g=>`<div class="item"><div><b>${esc(g.title||'Grupo')}</b><br><small>${(g.participants||[]).length} membros · status ${esc(g.status||'active')} ${g.pausedUntil?`· pausado ate ${ts(g.pausedUntil)}`:''}</small></div><div class="actions"><button class="secondary" data-group-open="${g.id}">Ver</button><button class="secondary" data-group-pause="${g.id}" data-min="60">Pausar 1h</button><button class="ok" data-group-active="${g.id}">Ativar</button></div></div>`).join('')||'<p>Nenhum grupo encontrado.</p>'; $$('[data-group-open]').forEach(b=>b.onclick=()=>selectChat(b.dataset.groupOpen,true)); $$('[data-group-pause]').forEach(b=>b.onclick=()=>pauseGroup(b.dataset.groupPause,Number(b.dataset.min))); $$('[data-group-active]').forEach(b=>b.onclick=()=>updateDoc(doc(db,'chats',b.dataset.groupActive),{status:'active',pausedUntil:null,updatedAt:serverTimestamp()})); }));
}
async function pauseGroup(id,minutes){ const s=await getDoc(doc(db,'chats',id)); await updateDoc(doc(db,'chats',id),{status:'paused',pausedUntil:new Date(Date.now()+minutes*60000),updatedAt:serverTimestamp()}); await logDecision('group_paused',id,s.data(),{minutes}); }
function renderChildGroups(){ setTitle('Grupos','Grupos liberados pelo responsavel'); $('#view').innerHTML=`<section class="panel"><h2>Meus grupos</h2><div id="child-groups" class="list"></div></section>`; const qref=query(collection(db,'chats'),where('participants','array-contains',state.user.uid),limit(100)); state.unsub.push(onSnapshot(qref,s=>{ const groups=s.docs.map(d=>({id:d.id,...d.data()})).filter(g=>g.type==='group'); $('#child-groups').innerHTML=groups.map(g=>`<button class="item full" data-open-group="${g.id}"><div><b>${esc(g.title||'Grupo')}</b><br><small>${(g.participants||[]).length} membros · ${esc(g.status||'active')}</small></div></button>`).join('')||'<p>Voce ainda nao participa de grupos aprovados.</p>'; $$('[data-open-group]').forEach(b=>b.onclick=()=>{navigate('home'); setTimeout(()=>selectChat(b.dataset.openGroup),80);}); })); }

renderReports = async function(isAdmin=false){
  setTitle('Relatorios e backup','Exporte um resumo mensal de seguranca em TXT');
  $('#view').innerHTML=`<section class="panel"><h2>Exportacao mensal</h2><p class="muted">Inclui filhos, amigos, grupos, alertas, relatos e decisoes registradas.</p><div class="actions"><button id="export-month" class="primary">Baixar relatorio TXT</button></div><pre id="report-preview" class="report-preview">Gerando previa...</pre></section>`;
  const text=await buildMonthlyReport(isAdmin); $('#report-preview').textContent=text; $('#export-month').onclick=()=>downloadText(`kidsafe-relatorio-${new Date().toISOString().slice(0,7)}.txt`,text);
};
async function buildMonthlyReport(isAdmin=false){
  const now=new Date(); const ym=now.toISOString().slice(0,7); let lines=[`KidSafe Chat - Relatorio ${ym}`,`Gerado em ${now.toLocaleString('pt-BR')}`,''];
  const children=isAdmin?(await getDocs(query(collection(db,'users'),where('role','==','child'),limit(250)))).docs.map(d=>({id:d.id,...d.data()})):await myChildren();
  for(const c of children){ const m=await childMetrics(c); lines.push(`Crianca: ${c.name||c.username} (@${c.username||''})`); lines.push(`- amigos: ${m.friendships}`); lines.push(`- conversas: ${m.chats}`); lines.push(`- alertas: ${m.alerts}`); lines.push(`- modo: ${c.schoolMode?'Escola':c.sleepMode?'Sono':pauseUntilText(c.chatPausedUntil)?'Pausado':'Normal'}`); lines.push(`- conquistas: ${(c.achievements||[]).map(a=>ACHIEVEMENTS[a]||a).join(', ') || 'nenhuma'}`); lines.push(''); }
  const reports = await getDocs(isAdmin?query(collection(db,'reports'),limit(100)):query(collection(db,'reports'),where('parentIds','array-contains',state.user.uid),limit(100))).catch(()=>({docs:[]}));
  lines.push('Relatos e denuncias:'); reports.docs.slice(0,30).forEach(d=>{ const r=d.data(); lines.push(`- ${ts(r.createdAt)} ${r.childName||''}: ${r.reason||r.type||''} (${r.status||'open'})`); });
  lines.push(''); lines.push('As decisões importantes ficam registradas no histórico familiar.'); return lines.join('\n');
}
function downloadText(filename,text){ const a=document.createElement('a'); a.href=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'})); a.download=filename; a.click(); setTimeout(()=>URL.revokeObjectURL(a.href),1000); }


/* ==========================================================
   KidSafe UX Premium - interface final para produto
   ========================================================== */
const premiumIconSvg = {
  home:'<svg viewBox="0 0 24 24"><path d="M4 11.5 12 5l8 6.5V20a1 1 0 0 1-1 1h-5v-6h-4v6H5a1 1 0 0 1-1-1v-8.5Z"/></svg>',
  friends:'<svg viewBox="0 0 24 24"><path d="M8.5 12a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm7-1a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM3 20a5.5 5.5 0 0 1 11 0H3Zm10.7-1.8A4.9 4.9 0 0 1 21 20h-5.4a7 7 0 0 0-1.9-1.8Z"/></svg>',
  groups:'<svg viewBox="0 0 24 24"><path d="M7 5h10a4 4 0 0 1 4 4v4a4 4 0 0 1-4 4h-3l-3.5 3v-3H7a4 4 0 0 1-4-4V9a4 4 0 0 1 4-4Zm2 5h6v2H9v-2Zm0 3h4v2H9v-2Z"/></svg>',
  notifications:'<svg viewBox="0 0 24 24"><path d="M12 22a2.5 2.5 0 0 0 2.45-2h-4.9A2.5 2.5 0 0 0 12 22Zm7-6v2H5v-2l1.6-1.6V10a5.4 5.4 0 0 1 4.1-5.25V3a1.3 1.3 0 0 1 2.6 0v1.75A5.4 5.4 0 0 1 17.4 10v4.4L19 16Z"/></svg>',
  profile:'<svg viewBox="0 0 24 24"><path d="M12 12a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9Zm-8 9a8 8 0 0 1 16 0H4Z"/></svg>',
  rules:'<svg viewBox="0 0 24 24"><path d="M6 3h10l3 3v15H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Zm2 6h8V7H8v2Zm0 4h8v-2H8v2Zm0 4h6v-2H8v2Z"/></svg>',
  children:'<svg viewBox="0 0 24 24"><path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 9a7 7 0 0 1 14 0H5Zm13.5-8.5 1.2 2.4 2.6.4-1.9 1.8.5 2.6-2.4-1.2-2.4 1.2.5-2.6-1.9-1.8 2.6-.4 1.2-2.4Z"/></svg>',
  requests:'<svg viewBox="0 0 24 24"><path d="M9 16.2 4.8 12l-1.4 1.4L9 19 21 7l-1.4-1.4L9 16.2Z"/></svg>',
  chats:'<svg viewBox="0 0 24 24"><path d="M4 4h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H8l-5 4v-4H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm3 5h10V7H7v2Zm0 4h7v-2H7v2Z"/></svg>',
  alerts:'<svg viewBox="0 0 24 24"><path d="M1 21h22L12 2 1 21Zm12-3h-2v-2h2v2Zm0-4h-2V9h2v5Z"/></svg>',
  reports:'<svg viewBox="0 0 24 24"><path d="M4 19h16v2H4v-2Zm2-2V9h3v8H6Zm5 0V3h3v14h-3Zm5 0v-6h3v6h-3Z"/></svg>',
  settings:'<svg viewBox="0 0 24 24"><path d="M19.4 13.5a7.8 7.8 0 0 0 .05-1.5l2-1.5-2-3.5-2.4 1a7.4 7.4 0 0 0-1.3-.75L15.5 5h-4l-.35 2.25c-.45.2-.88.45-1.28.75l-2.42-1-2 3.5 2 1.5a7.8 7.8 0 0 0 0 1.5l-2 1.5 2 3.5 2.42-1c.4.3.83.55 1.28.75L11.5 21h4l.35-2.25c.45-.2.88-.45 1.3-.75l2.4 1 2-3.5-2.15-2ZM13.5 12a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0Z"/></svg>',
  parents:'<svg viewBox="0 0 24 24"><path d="M7 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm10 0a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM2 20a5 5 0 0 1 10 0H2Zm10 0a5 5 0 0 1 10 0h-5.5A6.8 6.8 0 0 0 12 17.1V20Z"/></svg>',
  audit:'<svg viewBox="0 0 24 24"><path d="M7 2h10v2h3v18H4V4h3V2Zm2 4v2h6V6H9Zm-1 6h8v-2H8v2Zm0 4h8v-2H8v2Z"/></svg>',
  badwords:'<svg viewBox="0 0 24 24"><path d="M12 2 4 5v6c0 5 3.4 9.7 8 11 4.6-1.3 8-6 8-11V5l-8-3Zm3.7 7.7L11 14.4l-2.7-2.7-1.4 1.4L11 17.2l6.1-6.1-1.4-1.4Z"/></svg>',
  legal:'<svg viewBox="0 0 24 24"><path d="M12 3 4 7v2h16V7l-8-4ZM6 11v7H4v2h16v-2h-2v-7h-2v7h-3v-7h-2v7H8v-7H6Z"/></svg>',
  health:'<svg viewBox="0 0 24 24"><path d="M12 21s-8-4.9-8-11a4.8 4.8 0 0 1 8-3.6A4.8 4.8 0 0 1 20 10c0 6.1-8 11-8 11Zm-1-5h2v-3h3v-2h-3V8h-2v3H8v2h3v3Z"/></svg>',
  modes:'<svg viewBox="0 0 24 24"><path d="M12 22a10 10 0 1 1 10-10 10 10 0 0 1-10 10Zm1-15h-2v6l5 3 1-1.7-4-2.3V7Z"/></svg>',
  onboarding:'<svg viewBox="0 0 24 24"><path d="M12 2 3 6v6c0 5 3.8 8.8 9 10 5.2-1.2 9-5 9-10V6l-9-4Zm-1 14-4-4 1.4-1.4 2.6 2.6 5.6-5.6L18 9l-7 7Z"/></svg>'
};
navIcon = function(id){ return premiumIconSvg[id] || '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="6"/></svg>'; };

function premiumRoleLabel(role){ return role==='child'?'Conta infantil':role==='parent'?'Responsável':'Administração'; }
function premiumInitials(name='KS'){ return String(name).split(/\s+/).filter(Boolean).slice(0,2).map(x=>x[0]).join('').toUpperCase() || 'KS'; }
function premiumEnhanceShell(){
  document.body.classList.add('premium-ui');
  const content = $('.content');
  if(content && !$('.mobile-bottom-nav')){
    const bottom = document.createElement('div');
    bottom.className = 'mobile-bottom-nav';
    bottom.innerHTML = '<button data-mobile="home">Início</button><button data-mobile="friends">Amigos</button><button data-mobile="chats">Conversas</button><button data-mobile="notifications">Avisos</button>';
    content.appendChild(bottom);
    $$('[data-mobile]', bottom).forEach(b=>b.onclick=()=>{
      const view = b.dataset.mobile;
      const target = view==='chats' && state.role==='child' ? 'home' : view==='chats' ? 'chats' : view;
      navigate(target);
    });
  }
}

renderMissingProfile = function(){
  appEl.innerHTML='<main class="auth-layout"><section class="auth-card friendly-empty"><div class="empty-illustration">🔐</div><h1>Acesso em configuração</h1><p>Esta conta ainda não foi liberada. Peça para o responsável concluir o cadastro.</p><button class="primary" id="out">Sair</button></section></main>';
  $('#out').onclick=()=>signOut(auth);
};

renderAuth = function(){
  appEl.innerHTML=''; appEl.appendChild(clone('#auth-template'));
  document.body.classList.add('premium-login');
  $('.auth-card h2').textContent='Bem-vindo de volta';
  $('#login-btn').textContent='Entrar no KidSafe';
  $('#login-btn').onclick=async()=>{ try{ await signInWithEmailAndPassword(auth,$('#login-email').value.trim(),$('#login-password').value); }catch(e){ toast('Não foi possível entrar. Confira e-mail e senha.'); } };
};

renderDashboard = function(){
  document.body.classList.remove('premium-login');
  appEl.innerHTML=''; appEl.appendChild(clone('#dashboard-template'));
  premiumEnhanceShell();
  const avatar = imgFor(state.profile.avatarId);
  $('#user-chip').innerHTML=`<div class="profile-chip"><div class="profile-avatar">${state.role==='child'?`<img src="${avatar}" alt="avatar">`:premiumInitials(state.profile.name||state.user.email)}</div><div><b>${esc(state.profile.name||state.user.email)}</b><small>${premiumRoleLabel(state.role)}</small><div id="mini-notify"></div></div></div>`;
  $('#logout-btn').onclick=()=>signOut(auth);
  $('#menu-btn').onclick=()=>$('#sidebar').classList.toggle('open');
  $('#collapse-btn').onclick=()=>$('.dashboard').classList.toggle('sidebar-collapsed');
  const items = state.role==='admin' ? [['home','Visão geral'],['parents','Responsáveis'],['children','Crianças'],['health','Saúde'],['chats','Conversas'],['alerts','Alertas'],['badwords','Proteção'],['reports','Relatórios'],['audit','Histórico'],['legal','Termos']] : state.role==='parent' ? [['home','Resumo'],['onboarding','Guia'],['health','Saúde'],['children','Filhos'],['modes','Rotina'],['requests','Aprovações'],['chats','Conversas'],['alerts','Alertas'],['reports','Relatórios'],['notifications','Avisos'],['settings','Ajustes']] : [['home','Conversar'],['onboarding','Guia'],['friends','Amigos'],['groups','Grupos'],['notifications','Avisos'],['profile','Perfil'],['rules','Regras']];
  $('#nav').innerHTML=items.map(([id,l])=>`<button data-view="${id}" title="${l}"><b>${navIcon(id)}</b><span>${l}</span></button>`).join('');
  $$('#nav button').forEach(b=>b.onclick=()=>navigate(b.dataset.view));
  listenNotifications();
  navigate(items[0][0]);
};

const originalSetTitle = setTitle;
setTitle = function(t,s=''){
  originalSetTitle(t,s);
  const top = $('.topbar');
  if(top && !$('.topbar-actions')){
    const actions = document.createElement('div');
    actions.className = 'topbar-actions';
    actions.innerHTML = '<button class="top-action" data-go-top="notifications">🔔</button><button class="top-action" data-go-top="profile">🙂</button>';
    top.appendChild(actions);
    $$('[data-go-top]', actions).forEach(b=>b.onclick=()=>navigate(b.dataset.goTop));
  }
};

Views.admin_home = async()=>{ setTitle('Visão geral','Tudo que precisa acompanhar em um só lugar'); $('#view').innerHTML=`<div class="premium-hero panel col-12"><div><span class="eyebrow">KidSafe</span><h2>Ambiente familiar protegido</h2><p>Supervisione crianças, amizades, alertas e conversas com uma experiência mais clara e pronta para uso.</p></div><div class="hero-orb">KS</div></div><div class="grid dashboard-cards"><div class="panel col-3 stat"><span>Responsáveis</span><b id="st-p">...</b></div><div class="panel col-3 stat"><span>Crianças</span><b id="st-c">...</b></div><div class="panel col-3 stat"><span>Conversas</span><b id="st-ch">...</b></div><div class="panel col-3 stat"><span>Alertas</span><b id="st-a">...</b></div></div>`; $('#st-p').textContent=await count('users','role','parent'); $('#st-c').textContent=await count('users','role','child'); $('#st-ch').textContent=await count('chats'); $('#st-a').textContent=await count('alerts'); };
Views.parent_home = async()=>{ setTitle('Resumo da família','Acompanhe o essencial sem complicação'); $('#view').innerHTML=`<div class="premium-hero family panel"><div><span class="eyebrow">Hoje</span><h2>Como está a segurança dos seus filhos?</h2><p>Veja alertas, conversas e atalhos de rotina rapidamente.</p><div class="quick-actions"><button class="primary" data-go="health">Ver Saúde</button><button class="secondary" data-go="requests">Aprovar amizades</button><button class="secondary" data-go="modes">Rotina</button></div></div><div class="hero-orb">💚</div></div><div class="grid dashboard-cards"><div class="panel col-4 stat"><span>Filhos</span><b id="my-c">...</b></div><div class="panel col-4 stat"><span>Alertas</span><b id="my-a">...</b></div><div class="panel col-4 stat"><span>Conversas</span><b id="my-ch">...</b></div></div>`; const children=await myChildren(); $('#my-c').textContent=children.length; $('#my-a').textContent=await count('alerts','parentIds','array-contains',state.user.uid); $('#my-ch').textContent=await count('chats','parentIds','array-contains',state.user.uid); $$('[data-go]').forEach(b=>b.onclick=()=>navigate(b.dataset.go)); };
Views.child_onboarding = ()=>renderOnboarding('child');
Views.child_groups = ()=>renderSimple('Grupos','Quando um responsável liberar, seus grupos aparecem aqui.');
Views.child_rules = ()=>renderSimple('Regras','Seja gentil. Não compartilhe telefone, endereço, escola, e-mail, links ou redes sociais. Avise seus pais se algo incomodar.');
Views.admin_badwords = ()=>renderSimple('Proteção','O app ajuda a bloquear palavrões, telefones, e-mails, links e endereços antes do envio.');
Views.admin_legal = ()=>renderSimple('Termos','Mantenha termos, política de privacidade e regras familiares revisados.');

renderChildChat = function(){
  setTitle('Conversar','Mensagens seguras com amigos aprovados');
  $('#view').innerHTML=`<div class="chat-layout premium-chat-layout"><aside class="chat-list premium-chat-list"><div class="chat-list-head"><h2>Conversas</h2><button class="round-action" data-open-friends="1">+</button></div><div class="search-wrap"><input id="chat-search" placeholder="Buscar conversa ou amigo..."></div><div id="chat-list" class="list chat-thread-list"></div><div class="section-divider"><span>Amigos</span></div><div id="chat-friends" class="list friend-thread-list"></div></aside><section id="chat-box" class="chat-box premium-chat-box"><div class="empty-chat premium-empty"><div class="empty-mascot">💬</div><h2>Escolha uma conversa</h2><p>Toque em um amigo para começar com segurança.</p></div></section></div>`;
  $('[data-open-friends]').onclick=()=>navigate('friends');
  listenChats(false); listenFriends('#chat-friends',true);
  $('#chat-search').addEventListener('input',e=>{
    const term=e.target.value.toLowerCase();
    $$('.chat-list .item').forEach(el=>el.style.display=el.textContent.toLowerCase().includes(term)?'':'none');
  });
};

selectChat = async function(chatId, supervisor=false){
  state.selectedChat=chatId;
  const c=await getDoc(doc(db,'chats',chatId)); if(!c.exists()) return toast('Conversa não encontrada.');
  const chat={id:c.id,...c.data()};
  const disabled = state.role==='child' ? canChildChat() : 'supervisor';
  const title = chat.title || 'Conversa';
  $('#chat-box').innerHTML=`<header class="chat-head premium-chat-head"><div class="chat-person"><div class="chat-avatar-mini">${esc(title[0]||'C')}</div><div><b>${esc(title)}</b><small>${state.role==='child'?'Online no KidSafe':'Acompanhamento familiar'}</small></div></div><div class="chat-head-actions"><button class="round-action" id="chat-more" type="button">⋯</button></div></header><div id="messages" class="messages premium-messages"></div>${state.role==='child'?`<footer class="composer premium-composer"><div id="emoji-panel" class="emoji-popover hidden">${EMOJIS.map(e=>`<button type="button" data-emoji="${e}">${e}</button>`).join('')}</div><button id="emoji-toggle" class="composer-icon" type="button" ${disabled?'disabled':''}>☺</button><textarea id="msg-text" rows="1" maxlength="${MAX_MESSAGE_LENGTH}" placeholder="Mensagem" ${disabled?'disabled':''}></textarea><button id="report-chat" class="composer-icon warn" type="button" title="Pedir ajuda">!</button><button id="send-msg" class="send-fab" ${disabled?'disabled':''} title="Enviar">➤</button>${disabled?`<small class="muted composer-note">${esc(disabled)}</small>`:''}</footer>`:`<footer class="readonly-note">Somente leitura: acompanhamento sem participar da conversa.</footer>`}`;
  if(state.role==='child'){
    $('#emoji-toggle').onclick=()=>$('#emoji-panel').classList.toggle('hidden');
    $$('[data-emoji]').forEach(b=>b.onclick=()=>{ const input=$('#msg-text'); input.value += b.dataset.emoji; input.focus(); $('#emoji-panel').classList.add('hidden'); autoGrow(input); });
    const input = $('#msg-text');
    input.addEventListener('input',()=>autoGrow(input));
    input.addEventListener('focus',()=>$('#emoji-panel').classList.add('hidden'));
    $('#send-msg').onclick=()=>sendMessage(chat);
    $('#report-chat').onclick=()=>renderReportDialog(chat);
    input.addEventListener('keydown',e=>{ if(e.key==='Enter'&&!e.shiftKey){ e.preventDefault(); sendMessage(chat); } });
  }
  const mq=query(collection(db,'messages'),where('chatId','==',chatId),orderBy('createdAt','asc'),limit(200));
  const unsub=onSnapshot(mq,s=>{ const m=$('#messages'); if(!m) return; m.innerHTML=s.docs.map((d,idx)=>{ const x=d.data(); const mine=x.senderId===state.user.uid; return `<div class="message-row ${mine?'mine':'theirs'}"><div class="bubble ${mine?'me':''}"><span class="bubble-sender">${esc(x.senderName||'')}</span><span class="bubble-text">${esc(x.text||'')}</span><small>${ts(x.createdAt)}</small>${state.role==='child'&&x.senderId!==state.user.uid?`<button class="link-btn" data-report-msg="${d.id}">Reportar</button>`:''}</div></div>` }).join('')||'<div class="empty-chat"><div><div class="empty-mascot">✨</div><p>Envie a primeira mensagem.</p></div></div>'; $$('[data-report-msg]',m).forEach(b=>b.onclick=()=>renderReportDialog(chat,b.dataset.reportMsg)); m.scrollTop=m.scrollHeight; });
  state.unsub.push(unsub);
};
function autoGrow(el){ el.style.height='auto'; el.style.height=Math.min(el.scrollHeight,130)+'px'; }

const originalListenNotifications = listenNotifications;
listenNotifications = function(){
  if(!state.user) return;
  const q=query(collection(db,'notifications'),where('userId','==',state.user.uid),where('read','==',false),limit(20));
  const unsub=onSnapshot(q,s=>{ const el=$('#mini-notify'); if(el) el.innerHTML=s.size?`<span class="mini-badge">${s.size}</span>`:''; });
  state.unsub.push(unsub);
};

sendMessage = async function(chat){
  const err=canChildChat(); if(err) return toast(err);
  const box=$('#msg-text'); const raw=(box.value||'').trim(); if(!raw) return; if(raw.length>MAX_MESSAGE_LENGTH) return toast('Mensagem muito longa.');
  const filtered=filterContent(raw);
  if(hasHighRisk(filtered)){
    await addDoc(collection(db,'alerts'),{chatId:chat.id,childId:state.user.uid,childName:state.profile.name,text:raw,filteredText:filtered.text,findings:filtered.findings,severity:filtered.severity,parentIds:chat.parentIds||[state.profile.parentId],blockedBeforeSend:true,createdAt:serverTimestamp()}).catch(()=>{});
    await Promise.all((chat.parentIds||[state.profile.parentId]).map(pid=>notifyUnique(pid,'Mensagem protegida',`${state.profile.name} tentou compartilhar uma informação sensível. A mensagem não foi enviada.`,'alert','danger',notificationKey('alert',`${chat.id}:${Date.now()}`,pid))));
    return toast('Por segurança, não compartilhe telefone, endereço, e-mail, links ou redes sociais no chat.');
  }
  try{
    await addDoc(collection(db,'messages'),{chatId:chat.id,senderId:state.user.uid,senderName:state.profile.name||state.profile.username,text:filtered.text,originalText:filtered.hasAlert?raw:null,findings:filtered.findings,severity:filtered.severity,parentIds:chat.parentIds||state.profile.parentIds||[state.profile.parentId],participants:chat.participants||[],createdAt:serverTimestamp()});
    await updateDoc(doc(db,'chats',chat.id),{lastMessage:filtered.text,updatedAt:serverTimestamp()}).catch(()=>{});
    if(filtered.hasAlert){ await addDoc(collection(db,'alerts'),{chatId:chat.id,childId:state.user.uid,childName:state.profile.name,text:raw,filteredText:filtered.text,findings:filtered.findings,severity:filtered.severity,parentIds:chat.parentIds||[state.profile.parentId],createdAt:serverTimestamp()}); await Promise.all((chat.parentIds||[]).map(pid=>notifyUnique(pid,'Atenção na conversa',`${state.profile.name} enviou uma mensagem moderada.`,'alert','warning',notificationKey('alert',`${chat.id}:${Date.now()}`,pid)))); }
    box.value=''; autoGrow(box); await maybeAwardKindness(filtered, raw);
  }catch(e){ console.error(e); toast('Não foi possível enviar agora. Tente novamente em instantes.'); }
};

const originalRenderChildFriends = renderChildFriends;
renderChildFriends = function(){
  setTitle('Amigos','Adicione amigos e comece conversas aprovadas');
  $('#view').innerHTML=`<div class="grid friends-page"><section class="panel col-5 friend-add-card"><div class="panel-icon">👥</div><h2>Adicionar amigo</h2><p class="muted">Digite o código do amigo. O responsável recebe o pedido para aprovar.</p><label>Código do amigo<input id="friend-code" placeholder="Ex.: PEDRO4-1234"></label><button id="send-friend" class="primary full-width">Enviar pedido</button><div class="my-code-card"><span>Meu código</span><b>${esc(state.profile.friendCode||'sem código')}</b></div><h3>Pedidos</h3><div id="my-requests" class="list compact"></div></section><section class="panel col-7"><div class="section-title-row"><h2>Meus amigos</h2><span class="pill ok">Aprovados</span></div><div id="friends-list" class="list premium-friends-list"></div></section></div>`;
  $('#send-friend').onclick=sendFriendRequest; listenFriends('#friends-list', true); listenMyFriendRequests();
};

const originalRenderNotifications = renderNotifications;
renderNotifications = function(){
  setTitle('Central de avisos','Tudo organizado por prioridade');
  $('#view').innerHTML=`<section class="panel notifications-page"><div class="notification-tabs"><button class="secondary active" data-filter="all">Todas</button><button class="secondary" data-filter="friend_request">Amizades</button><button class="secondary" data-filter="alert">Segurança</button><button class="secondary" data-filter="report">Pedidos de ajuda</button><button class="secondary" data-filter="achievement">Conquistas</button></div><div id="notes" class="list notification-list"></div></section>`;
  let current='all';
  const render=(docs)=>{ const list=docs.filter(d=>current==='all'||d.data().type===current); $('#notes').innerHTML=list.map(d=>{const x=d.data(); const cls=x.resolved?'ok':x.severity==='danger'?'danger':x.severity==='warning'?'warn':''; return `<div class="item notification-card premium-note ${x.resolved?'resolved':''}"><div class="note-icon">${x.type==='friend_request'?'👥':x.type==='alert'?'🛡️':x.type==='report'?'🙋':'🔔'}</div><div><b>${esc(x.title)}</b> <span class="pill ${cls}">${esc(NOTIFICATION_TYPES[x.type]||x.type||'Aviso')}</span><br><small>${ts(x.createdAt)}</small><p>${esc(x.body||'')}</p></div><div class="actions"><button class="secondary" data-read="${d.id}">Lida</button><button class="ok" data-resolve="${d.id}">Resolver</button><button class="ghost" data-archive="${d.id}">Arquivar</button></div></div>`}).join('')||'<div class="friendly-empty"><div class="empty-illustration">🔕</div><h2>Nenhum aviso aqui</h2><p>Quando algo precisar de atenção, vai aparecer nesta tela.</p></div>'; $$('[data-read]').forEach(b=>b.onclick=()=>updateDoc(doc(db,'notifications',b.dataset.read),{read:true,status:'read'})); $$('[data-resolve]').forEach(b=>b.onclick=()=>updateDoc(doc(db,'notifications',b.dataset.resolve),{read:true,resolved:true,status:'resolved',resolvedAt:serverTimestamp()})); $$('[data-archive]').forEach(b=>b.onclick=()=>updateDoc(doc(db,'notifications',b.dataset.archive),{archived:true,read:true,status:'archived'})); };
  $$('#view [data-filter]').forEach(b=>b.onclick=()=>{ $$('#view [data-filter]').forEach(x=>x.classList.remove('active')); b.classList.add('active'); current=b.dataset.filter; render(lastDocs||[]); });
  let lastDocs=[]; state.unsub.push(onSnapshot(query(collection(db,'notifications'),where('userId','==',state.user.uid),limit(120)),s=>{ lastDocs=s.docs.filter(d=>d.data().archived!==true); render(lastDocs); }));
};
