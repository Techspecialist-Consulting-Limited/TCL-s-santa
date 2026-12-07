// Snow, string lights and confetti. All of it stands still for people who ask for reduced motion.
const effects=(()=>{
const still=matchMedia('(prefers-reduced-motion: reduce)').matches;
const COLOURS=['#f2672a','#4d8df0','#ffd57e','#ffffff'];
const snow=document.getElementById('snow'),party=document.getElementById('confetti');
const sctx=snow.getContext('2d'),pctx=party.getContext('2d');
let w=0,h=0,flakes=[],bits=[],last=0;

function lights(){
  const holder=document.getElementById('lights');
  holder.querySelectorAll('.bulb').forEach(b=>b.remove());
  const count=Math.max(8,Math.round(innerWidth/70));
  for(let n=0;n<count;n++){
    const x=(n+.5)/count,sag=Math.sin(((x*4)%1)*Math.PI); // follows the four swags of the wire
    const bulb=document.createElement('span');
    bulb.className='bulb';
    bulb.style.cssText=`left:${x*100}%;top:${3+sag*11}px;--c:${COLOURS[n%3]};--d:${(n%5)*-.47}s`;
    holder.append(bulb);
  }
}

function size(){
  const ratio=Math.min(devicePixelRatio||1,2);
  w=innerWidth;h=innerHeight;
  for(const [canvas,ctx] of [[snow,sctx],[party,pctx]]){
    canvas.width=w*ratio;canvas.height=h*ratio;
    ctx.setTransform(ratio,0,0,ratio,0,0);
  }
  flakes=Array.from({length:Math.min(110,Math.round(w*h/11000))},()=>({x:Math.random()*w,y:Math.random()*h,r:.8+Math.random()*2.4,p:Math.random()*7}));
  lights();
  if(still)drawSnow(0);
}

function drawSnow(step){
  sctx.clearRect(0,0,w,h);
  sctx.fillStyle='#fff';
  for(const f of flakes){
    f.y+=f.r*14*step;f.p+=step;f.x+=Math.sin(f.p)*8*step;
    if(f.y>h+4){f.y=-4;f.x=Math.random()*w}
    sctx.globalAlpha=.2+f.r/6;
    sctx.beginPath();sctx.arc(f.x,f.y,f.r,0,7);sctx.fill();
  }
}

function drawConfetti(step){
  pctx.clearRect(0,0,w,h);
  bits=bits.filter(b=>b.y<h+20);
  for(const b of bits){
    b.vy+=900*step;b.vx*=1-1.4*step;b.vy*=1-1.1*step;
    b.x+=b.vx*step;b.y+=b.vy*step;b.a+=b.spin*step;
    pctx.save();
    pctx.translate(b.x,b.y);pctx.rotate(b.a);
    pctx.fillStyle=b.c;
    pctx.fillRect(-b.s/2,-b.s/4,b.s,b.s/2*Math.abs(Math.cos(b.a*1.7))+1);
    pctx.restore();
  }
}

function frame(now){
  const step=Math.min((now-last)/1000,.05);
  last=now;
  drawSnow(step);
  if(bits.length)drawConfetti(step);
  else pctx.clearRect(0,0,w,h);
  requestAnimationFrame(frame);
}

function burst(x=w/2,y=h/2,count=130){
  if(still)return;
  for(let n=0;n<count;n++){
    const angle=-Math.PI/2+(Math.random()-.5)*2.4,speed=300+Math.random()*800;
    bits.push({x,y,vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed,a:Math.random()*7,spin:(Math.random()-.5)*14,s:7+Math.random()*8,c:COLOURS[n%COLOURS.length]});
  }
}

addEventListener('resize',size);
size();
if(!still)requestAnimationFrame(t=>{last=t;requestAnimationFrame(frame)});
return {burst,still};
})();
