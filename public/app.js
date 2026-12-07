(()=>{
const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const app=$('app'),intro=$('intro'),env=$('env'),seal=$('seal'),cards=$('cards'),hint=$('hint');
let i=0,opening=false,turning=false,data=[];

// Cards 2 to 4 are fixed for each audience; card 1 carries the typed message
const SETS={
  staff:{
    headline:'With Our Appreciation',
    two:['Celebrating What We Achieved Together','<p>This year has been a story of <b>progress, collaboration and shared achievement.</b></p><p>Together, we have solved problems, embraced new possibilities and continued building something we can all be proud of.</p><p>Here’s to everything we accomplished together.</p>'],
    three:['Here’s to What’s Next','<p>May the new year bring you and those important to you <b>happiness, good health, fulfilment and new opportunities.</b></p><p>May it inspire new ideas, achievements and reasons to celebrate.</p><p>We look forward to another year of <b>learning, growing and succeeding together.</b></p>'],
    wish:'May this season bring you rest, happiness and wonderful moments with the people who matter most.'
  },
  client:{
    headline:'Thank You for Your Partnership',
    two:['Celebrating the Year','<p>Every project and conversation has helped us <b>understand your goals</b> and work better together.</p>'],
    three:['Here’s to What’s Next','<p>May the new year bring your organisation <b>growth and success.</b></p><p>We look forward to achieving more together.</p>'],
    wish:'Warm Christmas and New Year wishes to you and your team.'
  }
};

// Shown when the page is opened without a personal link
const GENERAL={audience:'client',name:'You',greet:'friend',message:'Warm greetings from all of us at TechSpecialist as another remarkable year draws to a close.'};

function build({audience,name,greet=name,message}){
  const set=SETS[audience]||SETS.client,who=esc(greet);
  const body=message.split('\n').map(p=>`<p>${esc(p)}</p>`).join('');
  data=[
    [set.headline,`<p>Dear <b>${who}</b>,</p>${body}`,'Celebrate our journey'],
    [set.two[0],set.two[1],'Look ahead'],
    [set.three[0],set.three[1],'Reveal our final wish'],
    ['Merry Christmas & a Happy New Year',`<p><b>${who},</b></p><p>${set.wish}</p><p>Thank you for being part of our journey.</p><p>With warm wishes,</p><p class="sign">TechSpecialist</p>`,null]
  ];
  document.querySelectorAll('.person').forEach(e=>e.textContent=name);
  $('heroName').textContent=name;
  app.classList.toggle('long-name',name.length>22);
  app.classList.remove('loading');
  seal.disabled=false;
  hint.textContent='Tap the logo to open';
}

function fail(text){
  app.classList.remove('loading');
  app.classList.add('failed');
  hint.textContent=text;
}

async function load(){
  const id=new URLSearchParams(location.search).get('g');
  if(!id)return build(GENERAL);
  try{
    const r=await fetch(`/api/greetings?id=${encodeURIComponent(id)}`);
    if(r.status===404)return fail('This greeting link isn’t valid. Check that you copied all of it.');
    if(!r.ok)throw new Error(r.status);
    build(await r.json());
  }catch{
    fail('We couldn’t load your greeting. Refresh the page to try again.');
  }
}

// Tighten the card only when its text would not fit the screen
function fit(){
  const card=cards.querySelector('.card');
  if(!card)return;
  card.classList.remove('dense');
  card.classList.toggle('dense',card.scrollHeight>card.clientHeight+1);
}
addEventListener('resize',fit);

function draw(from){
  const [title,body,next]=data[i],last=i===data.length-1;
  const art=last
    ?'<img class="seal-stamp" src="assets/tcl-logo.jpg" alt="TechSpecialist logo">'
    :'<div class="stamp" aria-hidden="true"><img src="assets/tcl-logo.jpg" alt=""></div><div class="postmark" aria-hidden="true">Dec<br>2026</div>';
  cards.innerHTML=`<div class="deck">${'<div class="under"></div>'.repeat(Math.min(2,data.length-1-i))}
    <article class="card ${last?'final':''}">${art}<h2>${title}</h2>${body}
      <div class="controls">${i?'<button class="nav" id="back" type="button">Back</button>':''}
        <span class="pages">${i+1} of ${data.length}</span>
        <button class="nav primary" id="${last?'replay':'next'}" type="button">${last?'Experience again':next}</button>
      </div>
    </article></div>`;
  $('back')?.addEventListener('click',()=>turn(-1));
  $('next')?.addEventListener('click',()=>turn(1));
  $('replay')?.addEventListener('click',reset);
  ($('next')||$('replay')).focus({preventScroll:true});
  fit();
  if(!effects.still){
    cards.querySelector('.card').animate(
      [{opacity:0,transform:from<0?'translateX(-70%) rotate(-9deg)':'translateY(26px) scale(.94)'},{opacity:1,transform:'none'}],
      {duration:480,easing:'cubic-bezier(.2,.9,.25,1.15)'});
  }
  if(last)setTimeout(()=>effects.burst(innerWidth/2,innerHeight*.45,160),450);
}

// Going forward, the top page is lifted off the stack
async function turn(step){
  if(turning)return;
  turning=true;
  if(step>0&&!effects.still){
    await cards.querySelector('.card').animate(
      [{opacity:1,transform:'none'},{opacity:0,transform:'translateX(-75%) rotate(-10deg)'}],
      {duration:300,easing:'ease-in',fill:'forwards'}).finished;
  }
  i+=step;
  draw(step);
  turning=false;
}

const wait=ms=>new Promise(r=>setTimeout(r,effects.still?0:ms));

async function open(){
  if(opening)return;
  opening=true;
  env.classList.add('opened');
  await wait(650);
  const box=env.getBoundingClientRect();
  effects.burst(box.left+box.width/2,box.top+box.height*.3);
  await wait(800);
  intro.classList.add('leaving');
  await wait(300);
  intro.classList.add('hide');
  app.classList.add('reading');
  draw();
}

function reset(){
  i=0;opening=false;
  cards.innerHTML='';
  app.classList.remove('reading');
  intro.classList.remove('hide','leaving');
  env.classList.remove('opened');
  seal.focus({preventScroll:true});
}

seal.addEventListener('click',open);
load();
})();
