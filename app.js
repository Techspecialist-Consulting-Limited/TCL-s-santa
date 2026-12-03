(()=>{
const q=new URLSearchParams(location.search),
  name=((q.get('name')||'Charles').trim().slice(0,40)||'Charles').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
document.querySelectorAll('.person').forEach(e=>e.innerHTML=name);
document.getElementById('heroName').innerHTML=name;

const app=document.getElementById('app'),
  intro=document.getElementById('intro'),
  env=document.getElementById('env'),
  seal=document.getElementById('seal'),
  cards=document.getElementById('cards');
let i=0,opening=false;

const data=[
['01 · APPRECIATION','With Our Appreciation',`<p>Dear <b>${name}</b>,</p><p>As we celebrate this special season, we sincerely appreciate your <b>dedication, commitment and contribution</b> throughout the year.</p><p>Every idea shared, challenge overcome and extra effort made has contributed to our journey.</p><p><b>Thank you for being an important part of TechSpecialist.</b></p>`,'Celebrate Our Journey'],
['02 · CELEBRATION & REFLECTION','Celebrating What We Achieved Together','<p>This year has been a story of <b>progress, collaboration and shared achievement.</b></p><p>Together, we have solved problems, embraced new possibilities and continued building something we can all be proud of.</p><p>Here’s to everything we accomplished together.</p>','Look Ahead'],
['03 · THE YEAR AHEAD','Here’s to What’s Next','<p>May the new year bring you and those important to you <b>happiness, good health, fulfilment and new opportunities.</b></p><p>May it inspire new ideas, achievements and reasons to celebrate.</p><p>We look forward to another year of <b>learning, growing and succeeding together.</b></p>','Reveal Our Final Wish'],
['FROM ALL OF US AT TECHSPECIALIST','Merry Christmas & a Happy New Year',`<img src="assets/tcl-logo.jpg" alt="TechSpecialist logo"><p><b>${name},</b></p><p>May this season bring you rest, happiness and wonderful moments with the people who matter most.</p><p>Thank you for being part of our journey.</p><p><b>With warm wishes,<br>TechSpecialist</b></p>`,null]
];

function draw(){
  const d=data[i];
  cards.innerHTML=`<article class="card ${i===3?'final':''}"><div class="num">${d[0]}</div><h2>${d[1]}</h2>${d[2]}<div class="controls">${i?'<button class="nav" id="back" type="button">← Back</button>':'<span></span>'}${i<3?`<button class="nav primary" id="next" type="button">${d[3]} →</button>`:'<button class="nav primary" id="replay" type="button">↻ Experience Again</button>'}</div></article>`;
  document.getElementById('back')?.addEventListener('click',()=>{i--;draw()});
  document.getElementById('next')?.addEventListener('click',()=>{i++;draw()});
  document.getElementById('replay')?.addEventListener('click',reset);
  (document.getElementById('next')||document.getElementById('replay')).focus({preventScroll:true});
}

function open(){
  if(opening)return;
  opening=true;
  env.classList.add('opened');
  setTimeout(()=>{intro.classList.add('hide');app.classList.add('reading');draw()},1200);
}

function reset(){
  i=0;opening=false;
  cards.innerHTML='';
  app.classList.remove('reading');
  intro.classList.remove('hide');
  env.classList.remove('opened');
  seal.focus({preventScroll:true});
}

seal.addEventListener('click',open);
})();
