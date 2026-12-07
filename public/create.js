(()=>{
const $=id=>document.getElementById(id);
const MAX={name:60,message:350,paragraphs:3};
const STARTERS={
  staff:'As we celebrate this special season, we sincerely appreciate your dedication, commitment and contribution throughout the year.\nThank you for being an important part of TechSpecialist.',
  client:'As the year draws to a close, thank you for your trust and partnership.\nIt has been a pleasure working with you, and we truly value the confidence you place in TechSpecialist.'
};
const LABELS={staff:'Staff',client:'Client / Partner'};
const SUBJECT="Season's greetings from TechSpecialist";

let passcode=sessionStorage.getItem('passcode')||'';
const linkFor=id=>`${location.origin}/?g=${id}`;
const lines=s=>s.split(/\r?\n/).map(l=>l.trim()).filter(Boolean);

async function api(items){
  let r;
  try{
    r=await fetch('/api/greetings',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({passcode,items})});
  }catch{
    throw new Error('Could not reach the server. Check your connection and try again.');
  }
  const body=await r.json().catch(()=>({}));
  if(!r.ok)throw new Error(body.error||`The server returned an error (${r.status}).`);
  return body.ids;
}

/* Passcode */
async function unlock(){
  await api([]);
  sessionStorage.setItem('passcode',passcode);
  $('gate').hidden=true;
  $('tool').hidden=false;
}
$('gate').addEventListener('submit',async e=>{
  e.preventDefault();
  passcode=$('passcode').value;
  $('gateError').textContent='';
  try{await unlock()}catch(err){$('gateError').textContent=err.message}
});
if(passcode)unlock().catch(()=>sessionStorage.removeItem('passcode'));

/* Modes */
for(const [button,show,hide] of [['modeOne','one','many'],['modeMany','many','one']]){
  $(button).addEventListener('click',()=>{
    $(show).hidden=false;$(hide).hidden=true;
    $('modeOne').setAttribute('aria-pressed',show==='one');
    $('modeMany').setAttribute('aria-pressed',show==='many');
  });
}

/* One greeting */
const form=$('oneForm'),message=$('message');
const audience=()=>form.elements.audience.value;
const count=()=>$('count').textContent=`${message.value.length} of ${MAX.message} characters, up to ${MAX.paragraphs} paragraphs`;

// Switching audience swaps the starter text, but never overwrites what you typed
form.addEventListener('change',e=>{
  if(e.target.name!=='audience')return;
  if(!message.value||Object.values(STARTERS).includes(message.value))message.value=STARTERS[audience()];
  count();
});
// Any edit makes the previous link out of date
form.addEventListener('input',()=>{$('result').hidden=true;count()});
message.value=STARTERS.staff;count();

function mailto(email,name,link){
  const body=`Dear ${name},\r\n\r\nWe have a special season's greeting for you. Open it here:\r\n${link}\r\n\r\nWarm wishes,\r\nTechSpecialist`;
  return `mailto:${encodeURIComponent(email).replace(/%40/g,'@')}?subject=${encodeURIComponent(SUBJECT)}&body=${encodeURIComponent(body)}`;
}

form.addEventListener('submit',async e=>{
  e.preventDefault();
  $('oneError').textContent='';
  const item={audience:audience(),name:$('name').value.trim(),message:lines(message.value).join('\n')};
  if(lines(message.value).length>MAX.paragraphs)return $('oneError').textContent=`Use no more than ${MAX.paragraphs} paragraphs.`;
  const submit=form.querySelector('.primary');
  submit.disabled=true;
  try{
    const [id]=await api([item]),link=linkFor(id);
    $('link').value=link;
    $('preview').href=link;
    $('mail').href=mailto($('email').value.trim(),item.name,link);
    $('resultTitle').textContent=`Link ready for ${item.name}`;
    $('copy').textContent='Copy link';
    $('result').hidden=false;
    $('resultTitle').focus();
    remember([{...item,link}]);
  }catch(err){$('oneError').textContent=err.message}
  submit.disabled=false;
});

async function copy(text,button){
  try{await navigator.clipboard.writeText(text);button.textContent='Copied'}
  catch{button.textContent='Copy failed, select the link'}
}
$('copy').addEventListener('click',()=>copy($('link').value,$('copy')));

/* Many at once */
let rows=[];

// Excel pastes tab-separated text; quoted cells may contain line breaks
function parse(text){
  const sep=text.includes('\t')?'\t':',',out=[[]];
  let cell='',quoted=false;
  for(let k=0;k<text.length;k++){
    const c=text[k];
    if(quoted){
      if(c==='"'&&text[k+1]==='"'){cell+='"';k++}
      else if(c==='"')quoted=false;
      else cell+=c;
    }else if(c==='"'&&!cell)quoted=true;
    else if(c===sep){out.at(-1).push(cell);cell=''}
    else if(c==='\n'){out.at(-1).push(cell);cell='';out.push([])}
    else if(c!=='\r')cell+=c;
  }
  out.at(-1).push(cell);
  return out.filter(r=>r.some(v=>v.trim()));
}

function toRow([name='',email='',type='',...rest]){
  name=name.trim();email=email.trim();type=type.trim().toLowerCase();
  const kind=type==='staff'?'staff':/^(client|partner|client\s*\/\s*partner)s?$/.test(type)?'client':null;
  const text=lines(rest.join(',')).join('\n')||STARTERS[kind]||'';
  const error=!name?'Name is missing'
    :name.length>MAX.name?`Name is over ${MAX.name} characters`
    :!kind?'Audience must be staff or client'
    :text.length>MAX.message?`Message is over ${MAX.message} characters`
    :text.split('\n').length>MAX.paragraphs?`More than ${MAX.paragraphs} paragraphs`:'';
  return {name,email,audience:kind,type,message:text,error,link:''};
}

function table(){
  const tbody=$('table').tBodies[0];
  tbody.replaceChildren(...rows.map(r=>{
    const tr=document.createElement('tr');
    for(const v of [r.name,r.email,LABELS[r.audience]||r.type,r.error||r.link||'Ready']){
      tr.insertCell().textContent=v;
    }
    if(r.error)tr.cells[3].className='bad';
    return tr;
  }));
  $('table').hidden=!rows.length;
  const ready=rows.filter(r=>!r.error&&!r.link).length,bad=rows.filter(r=>r.error).length,done=rows.filter(r=>r.link).length;
  $('summary').textContent=rows.length?`${ready} ready, ${done} created${bad?`, ${bad} need fixing and will be skipped`:''}`:'';
  $('createMany').disabled=!ready;
  $('download').hidden=!done;
}

$('rows').addEventListener('input',()=>{
  let parsed=parse($('rows').value);
  if(parsed[0]?.[0].trim().toLowerCase()==='name')parsed=parsed.slice(1);
  rows=parsed.map(toRow);
  $('manyError').textContent='';
  table();
});

$('createMany').addEventListener('click',async()=>{
  const todo=rows.filter(r=>!r.error&&!r.link);
  $('createMany').disabled=true;$('rows').readOnly=true;
  $('manyError').textContent='';
  try{
    for(let k=0;k<todo.length;k+=200){
      const batch=todo.slice(k,k+200);
      const ids=await api(batch.map(({audience,name,message})=>({audience,name,message})));
      batch.forEach((r,n)=>r.link=linkFor(ids[n]));
      remember(batch);
    }
  }catch(err){$('manyError').textContent=err.message}
  $('rows').readOnly=false;
  table();
});

// A leading =, +, - or @ would run as a formula in Excel
const csvCell=v=>`"${String(v).replace(/^[=+\-@\t\r]/,"'$&").replace(/"/g,'""')}"`;

$('download').addEventListener('click',()=>{
  const out=[['name','email','audience','link'],...rows.filter(r=>r.link).map(r=>[r.name,r.email,LABELS[r.audience],r.link])];
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob(['\ufeff'+out.map(r=>r.map(csvCell).join(',')).join('\r\n')],{type:'text/csv'}));
  a.download='greeting-links.csv';
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),1000);
});

/* Recent links, kept in this browser only */
const stored=()=>{try{return JSON.parse(localStorage.getItem('recent'))||[]}catch{return []}};
function remember(items){
  const added=items.map(({name,audience,link})=>({name,audience,link}));
  localStorage.setItem('recent',JSON.stringify([...added,...stored()].slice(0,500)));
  showRecent();
}
function showRecent(){
  const list=stored();
  $('recentPanel').hidden=!list.length;
  $('recent').replaceChildren(...list.slice(0,20).map(({name,audience,link})=>{
    const li=document.createElement('li'),a=document.createElement('a'),b=document.createElement('button');
    a.href=link;a.target='_blank';a.rel='noopener';a.textContent=`${name} (${LABELS[audience]})`;
    b.type='button';b.textContent='Copy link';
    b.addEventListener('click',()=>copy(link,b));
    li.append(a,b);
    return li;
  }));
}
$('clear').addEventListener('click',()=>{localStorage.removeItem('recent');showRecent()});
showRecent();
})();
