/* Words layout for the shared list engine (js/list.js).

   The list sits in a window drawn as dictionary pages. The engine hands over
   the rows that pass the search and the All / New / Kept tabs; this script
   deals them out to pages that fit the screen (a big letter can run over two)
   and draws one page at a time. Ways to turn a page: drag or swipe, the corner
   arrows, the letters down the side, the left and right arrow keys, or a
   sideways swipe on a trackpad. Normal scrolling is left alone.

   Also here: a word's meaning on a slip over the page, the Random word box,
   "Expand to full list" with its two orange tabs, and the drag hint shown on
   a first visit (remembered in the browser as "words-hint").

   A row uses word, status and meaning, plus why and where_found when they are
   filled in. */

(function(){
'use strict';
var SHELL=
  '<div class="s2"></div><div class="s1"></div>'+
  '<button type="button" class="pull" id="w-pull" aria-expanded="false"><i>+</i><span>Expand to full list</span></button>'+
  '<button type="button" class="ribbon" id="w-ribbon" aria-expanded="false" aria-controls="w-rbox"><span>Random <br>word</span></button>'+
  '<div class="rbox" id="w-rbox" aria-live="polite" hidden><div class="rin"><h2 id="w-rw"></h2><div class="rc"><button type="button" id="w-again">Another word</button><button type="button" id="w-shut" aria-label="Close">×</button></div><p id="w-rm"></p></div></div>'+
  '<div class="rail"><button type="button" class="mark" id="w-totop" tabindex="-1" aria-hidden="true"><span>Back to top</span></button><button type="button" class="back" id="w-back"><span>Back to <br>pages</span></button></div>'+
  '<div class="pages" id="w-pages"></div>'+
  '<nav class="abc" aria-label="Letters"><div id="w-letters"></div></nav>'+
  '<div class="corner left" id="w-cl"></div><div class="corner right" id="w-cr"></div>'+
  '<div class="dots" id="w-count"></div>'+
  '<div class="hint" id="w-hint" aria-hidden="true"><svg><use href="#w-arr"/></svg><span></span></div>'+
  '<div class="sr-only" aria-live="polite" id="w-say"></div>'+
  '<svg width="0" height="0" class="defs" aria-hidden="true">'+
  '<symbol id="w-arr" viewBox="0 0 34 20"><path d="M1 9.7C5.241 9.458 11.38 9.839 18.18 9.819C22.604 9.806 27.271 9.264 32 9.5L32 10.5C20 11.1 8 10.7 1 10.3Z"/><path d="M33.2 10.5C28.4 9.5 25.2 6.8 23.2 2.6C22.9 2 23.6 1.7 24 2.2C26.5 5.7 29.2 7.9 33.2 9.5Z"/><path d="M33.2 9.5C28.4 10.5 25.2 13.2 23.2 17.4C22.9 18 23.6 18.3 24 17.8C26.5 14.3 29.2 12.1 33.2 10.5Z"/></symbol></svg>';

function build(ctx){
var el=ctx.helpers.el,$=function(i){return document.getElementById('w-'+i)},stage=ctx.root;
var win=el('section','win');win.setAttribute('aria-label','Word list');win.innerHTML=SHELL; // fixed markup only; words always go in as text
ctx.results.appendChild(win);
var box=$('pages'),calm=matchMedia('(prefers-reduced-motion:reduce)');
function wrap(r){return r._w||(r._w={w:r.word,n:r.status==='new',m:r.meaning,l:ctx.helpers.letterOf(r.word),r:r})}
var norm=ctx.helpers.norm,all=ctx.rows.slice().sort(function(a,b){return norm(a.word).localeCompare(norm(b.word))}).map(wrap),LET=[];
all.forEach(function(w){if(LET.indexOf(w.l)<0)LET.push(w.l)});
var list=all,pages=[],cur=0,full=false,H,cols,small,anim=null,slip=null,lastTurn=0;
[['new',true],['kept',false]].forEach(function(x){
  var b=ctx.controls.querySelector('[data-status='+x[0]+']');if(!b)return;if(x[1])b.appendChild(el('span','leaf'));
  b.appendChild(el('small','',String(all.filter(function(w){return w.n===x[1]}).length)))});
function icon(id){var s=document.createElementNS('http://www.w3.org/2000/svg','svg'),u=document.createElementNS('http://www.w3.org/2000/svg','use');u.setAttribute('href','#w-'+id);s.appendChild(u);s.setAttribute('aria-hidden','true');return s}

/* ---- which words go on which page ---- */
function group(ws){var o=[];ws.forEach(function(w){var g=o[o.length-1];if(!g||g.l!==w.l)o.push(g={l:w.l,ws:[]});g.ws.push(w)});return o}
function measure(){
  small=innerWidth<860;var W=win.clientWidth;
  H=Math.max(small?440:500,Math.min(small?600:746,innerHeight-(small?150:120)));
  cols=small?Math.max(2,Math.floor((W-80+24)/184)):Math.max(2,Math.floor((W-196+24)/194));
  win.style.setProperty('--h',H+'px');win.style.setProperty('--cols',cols);
  win.style.setProperty('--lh',Math.min(small?20:25,((full?innerHeight:H)-(small?74:70))/LET.length-(small?1:2))+'px');
}
function paginate(){
  var R=34,gap=small?14:24,head=small?38:0,cap=H-(small?54:64)-(small?56:78),left=0;pages=[];
  group(list).forEach(function(g){
    var ws=g.ws;
    while(ws.length){
      var rows=Math.ceil(ws.length/cols),need=head+rows*R,p=pages[pages.length-1];
      if(p&&need<=left){p.push({l:g.l,ws:ws});left-=need+gap;return}
      var room=Math.floor((left-head)/R);
      if(p&&head+rows*R>cap&&room>=4){p.push({l:g.l,ws:ws.slice(0,room*cols)});ws=ws.slice(room*cols);left=0;continue}
      pages.push([]);left=cap;
      if(need>cap){room=Math.floor((cap-head)/R);pages[pages.length-1].push({l:g.l,ws:ws.slice(0,room*cols)});ws=ws.slice(room*cols);left=0}
    }
  });
  if(!pages.length)pages=[[]];
}
function make(gs){
  var p=el('div','page');
  if(!gs.length){p.appendChild(el('p','none','No words match.'));return p}
  var h=el('div','heads'),z=gs[gs.length-1].ws;h.appendChild(el('span','',gs[0].ws[0].w));h.appendChild(el('span','',z[z.length-1].w));p.appendChild(h);
  gs.forEach(function(g){var d=el('div','grp'),u=el('ul');d.dataset.l=g.l;d.appendChild(el('h2','',g.l));
    g.ws.forEach(function(w){var li=el('li'),b=el('button','w'+(w.n?' n':''),w.w);b.type='button';b._w=w;if(w.n){b.appendChild(el('span','sr-only',', new'));b.appendChild(el('span','leaf'))}li.appendChild(b);u.appendChild(li)});
    d.appendChild(u);p.appendChild(d)});
  return p;
}
// a word too long for its column gets slightly smaller type
function fit(p){var b=[].slice.call(p.querySelectorAll('.w')),m=b.map(function(x){return[x.scrollWidth,x.parentNode.clientWidth]});b.forEach(function(x,i){if(m[i][0]>m[i][1])x.style.fontSize=Math.max(10.5,Math.floor(17*m[i][1]/m[i][0]*10)/10-.3)+'px'})}

/* ---- letters, corner arrows, counter ---- */
LET.forEach(function(l,i){var b=el('button','',l);b.style.setProperty('--i',i);b.dataset.l=l;$('letters').appendChild(b)});
function has(p,l){return p.some(function(g){return g.l===l})}
function mark(ls){var first=LET.indexOf(ls[0]);[].forEach.call($('letters').children,function(b,i){
  if(ls.indexOf(b.dataset.l)>=0)b.setAttribute('aria-current','true');else b.removeAttribute('aria-current');
  b.classList.toggle('past',i<first);b.disabled=!list.some(function(w){return w.l===b.dataset.l})})}
function btn(d,x){var b=el('button',(d<0?'b':'f')+(x?' x':''));b.type='button';b.setAttribute('aria-label',d<0?'Previous page':'Next page');b.dataset.d=d;if(x)b.tabIndex=-1;b.appendChild(icon('arr'));return b}
function fill(c,ds){var k=ds.join();if(c.dataset.k===k)return;var had=c.contains(document.activeElement)&&document.activeElement.dataset.d;c.dataset.k=k;c.textContent='';ds.forEach(function(d){c.appendChild(btn(parseInt(d,10),/x/.test(d)))});if(had){var n=c.querySelector('[data-d="'+had+'"]')||c.firstChild;if(n)n.focus({preventScroll:true})}}
function chrome(){
  var a=cur>0,z=cur<pages.length-1;
  fill($('cl'),a?(z?['-1','1 x']:['-1']):[]);
  fill($('cr'),z?(a?['-1 x','1']:['1']):(a?['-1']:[]));
  var c=$('count');
  if(pages.length>12||pages.length<2)c.textContent=pages.length<2?'':(cur+1)+' of '+pages.length;
  else{if(c.querySelectorAll('i').length!==pages.length){c.textContent='';pages.forEach(function(){c.appendChild(el('i'))})}[].forEach.call(c.children,function(i,n){i.className=n===cur?'on':''})}
  mark(pages[cur].map(function(g){return g.l}));
}
function draw(){
  if(anim)anim();shut();box.textContent='';
  if(full){box.appendChild(make(group(list)));fit(box);spy()}
  else{cur=Math.min(cur,pages.length-1);box.appendChild(make(pages[cur]));fit(box);chrome()}
}
function relay(keep){measure();paginate();if(keep){var i=pages.findIndex(function(p){return p.some(function(g){return g.ws.indexOf(keep)>=0})});cur=i<0?0:i}draw()}

/* ---- turning a page. Forward: this page slides off to the left. Back: the last one slides back in. ---- */
function put(p,x){var W=win.clientWidth;p._x=x;p.style.transform=x?'translateX('+x+'px) rotate('+(4*Math.max(-1,x/W))+'deg)':''}
function off(){return-(win.getBoundingClientRect().right+80)}
function start(to){ // returns the moving page, with the other one under it
  var fwd=to>cur,now=box.lastElementChild,other=make(pages[to]);shut();
  if(fwd){box.insertBefore(other,now);fit(other);return{p:now,fwd:true,to:to}}
  box.appendChild(other);fit(other);put(other,off());return{p:other,fwd:false,to:to};
}
function finish(t,go){
  var end=t.fwd===go?off():0,p=t.p,done=false;
  if(go){cur=t.to;lastTurn=Date.now();chrome();$('say').textContent='Page '+(cur+1)+' of '+pages.length+', '+pages[cur].map(function(g){return g.l}).join(', ')}
  function fin(){if(done)return;done=true;clearTimeout(k);anim=null;
    var keep=t.fwd===go?box.firstElementChild:p;[].slice.call(box.children).forEach(function(c){if(c!==keep)c.remove()});keep.classList.remove('move');put(keep,0)}
  p.offsetWidth;p.classList.add('move');put(p,end);var k=setTimeout(fin,calm.matches?20:470);anim=fin;
}
function turn(to){if(full||to<0||to>=pages.length||to===cur)return;stopHint();closeRandom();if(anim)anim();finish(start(to),true)}
win.addEventListener('click',function(e){
  var b=e.target.closest('.corner button');if(!b)return;
  if(!(cur<pages.length-1)&&b.closest('.right')&&Date.now()-lastTurn<800)return; // on the last page the arrow flips: ignore a stray extra click
  turn(cur+(+b.dataset.d));
});
$('letters').addEventListener('click',function(e){var b=e.target.closest('button');if(!b)return;var l=b.dataset.l;
  if(full){hold=l;clearTimeout(ho);ho=setTimeout(function(){hold=0},1500);drop2(false);var g=box.querySelector('[data-l="'+l+'"]');if(g)scrollTo({top:g.getBoundingClientRect().top+scrollY-24,behavior:calm.matches?'auto':'smooth'});return}
  turn(pages.findIndex(function(p){return has(p,l)}))});
addEventListener('keydown',function(e){
  if(e.key==='Escape'){if(slip){var o=slip._b;shut();o.focus()}else closeRandom()}
  if(e.target.matches('input')||e.altKey||e.metaKey||e.ctrlKey)return;
  if(e.key==='ArrowRight')turn(cur+1);if(e.key==='ArrowLeft')turn(cur-1)});

/* ---- drag ---- */
var d=null,quiet=0;
box.addEventListener('pointerdown',function(e){stopHint();if(full||e.button||e.target.closest('.slip'))return;d={x:e.clientX,y:e.clientY,id:e.pointerId,t:null,lx:e.clientX,lt:e.timeStamp,v:0}});
addEventListener('pointermove',function(e){
  if(!d||e.pointerId!==d.id)return;var dx=e.clientX-d.x,dy=e.clientY-d.y;
  if(!d.on){if(Math.abs(dx)<8||Math.abs(dx)<Math.abs(dy))return;if(anim)anim();d.on=true;closeRandom();try{box.setPointerCapture(d.id)}catch(_){}
    win.classList.add('dragging');var to=cur+(dx<0?1:-1);if(to>=0&&to<pages.length)d.t=start(to);else{shut();d.end=box.lastElementChild}}
  if(e.timeStamp>d.lt){d.v=.6*d.v+.4*(e.clientX-d.lx)/(e.timeStamp-d.lt);d.lx=e.clientX;d.lt=e.timeStamp}
  if(d.end)put(d.end,dx*.12);
  else if(d.t.fwd)put(d.t.p,Math.min(0,dx));
  else put(d.t.p,Math.min(0,off()+Math.max(0,dx)*(-off()/(win.clientWidth*.6))));
});
function drop(e){
  if(!d||e.pointerId!==d.id)return;var s=d;d=null;win.classList.remove('dragging');if(!s.on)return;quiet=Date.now();
  if(s.end){var p=s.end;p.classList.add('move');put(p,0);setTimeout(function(){p.classList.remove('move')},470);return}
  var dx=e.clientX-s.x,W=win.clientWidth,go=e.type==='pointerup'&&(s.t.fwd?(dx<-W*.18||s.v<-.45)&&s.v<.3:(dx>W*.18||s.v>.45)&&s.v>-.3);finish(s.t,go);
}
addEventListener('pointerup',drop);addEventListener('pointercancel',drop);
box.addEventListener('click',function(e){if(Date.now()-quiet<80){e.stopPropagation();e.preventDefault()}},true);
// a sideways swipe on a trackpad turns one page; normal up and down scrolling is left alone
var idle=0,wheeled=false;win.addEventListener('wheel',function(e){if(full||Math.abs(e.deltaX)<=Math.abs(e.deltaY))return;e.preventDefault();clearTimeout(idle);idle=setTimeout(function(){wheeled=false},160);if(!wheeled&&Math.abs(e.deltaX)>12){wheeled=true;turn(cur+(e.deltaX>0?1:-1))}},{passive:false});

/* ---- a word's meaning ---- */
function shut(){if(slip){slip._b.classList.remove('open');slip._b.setAttribute('aria-expanded','false');slip.remove();slip=null}}
box.addEventListener('click',function(e){
  if(e.target.closest('.slip')){if(e.target.closest('.slip button')){var o=slip._b;shut();o.focus()}return}
  var b=e.target.closest('.w'),same=slip&&slip._b===b;shut();if(!b||same)return;closeRandom();
  var pg=b.closest('.page');b.classList.add('open');b.setAttribute('aria-expanded','true');
  slip=el('div','slip');slip._b=b;slip.appendChild(el('h3','',b._w.w));slip.appendChild(el('div','',b._w.m||'No meaning yet.'));
  if(b._w.r.why)slip.appendChild(el('p','','Why: '+b._w.r.why));if(b._w.r.where_found)slip.appendChild(el('p','','Found in: '+b._w.r.where_found));var x=el('button','','×');x.setAttribute('aria-label','Close');slip.appendChild(x);
  b.parentNode.after(slip);
  var P=pg.getBoundingClientRect(),B=b.getBoundingClientRect(),max=P.width-slip.offsetWidth-(small?62:70),top=B.bottom-P.top+8;
  if(!full&&top+slip.offsetHeight>P.height-56)top=B.top-P.top-slip.offsetHeight-8;
  slip.style.left=Math.max(12,Math.min(B.left-P.left,max))+'px';slip.style.top=top+'px';
});
document.addEventListener('click',function(e){if(slip&&!box.contains(e.target))shut();if(!e.target.closest('#w-rbox,#w-ribbon'))closeRandom()});

/* ---- random word: the tab grows over the page, then the box slides in ---- */
var rb=$('ribbon'),rx=$('rbox'),rt;
function pick(){var n=$('rw').textContent,w;do{w=all[Math.floor(Math.random()*all.length)]}while(w.w===n&&all.length>1);var t=$('rw');t.textContent=w.w;t.style.fontSize='';t.style.whiteSpace='nowrap';var cs=getComputedStyle(t),room=t.clientWidth-parseFloat(cs.paddingRight),r=document.createRange();r.selectNodeContents(t);var need=r.getBoundingClientRect().width;if(need>room)t.style.fontSize=Math.floor(parseFloat(cs.fontSize)*room/need)-1+'px';$('rm').textContent=w.m||'No meaning yet.';win.style.setProperty('--rh',rx.offsetHeight+'px')}
function openRandom(){shut();stopHint();clearTimeout(rt);rx.hidden=false;pick();win.classList.add('rgrow');rb.setAttribute('aria-expanded','true');rt=setTimeout(function(){win.classList.add('ropen')},calm.matches?0:230)}
function closeRandom(){if(!win.classList.contains('rgrow'))return;clearTimeout(rt);win.classList.remove('ropen');rb.setAttribute('aria-expanded','false');rt=setTimeout(function(){win.classList.remove('rgrow');rx.hidden=true},calm.matches?0:300)}
rb.onclick=function(){win.classList.contains('rgrow')?closeRandom():openRandom()};$('again').onclick=pick;$('shut').onclick=function(){closeRandom();rb.focus()};

/* ---- full list ---- */
function flip(){stopHint();closeRandom();var at=full&&here;full=!full;win.classList.toggle('full',full);$('pull').setAttribute('aria-expanded',full);
  var keep=full?pages[cur][0]&&pages[cur][0].ws[0]:list.filter(function(w){return w.l===at})[0];drop2(false);relay(keep);
  if(full){$('back').focus({preventScroll:true});if(cur>0){var g=box.querySelector('[data-l="'+keep.l+'"]');scrollTo(0,g.getBoundingClientRect().top+scrollY-24)}}else{stage.scrollIntoView();$('pull').focus({preventScroll:true})}ly=scrollY}
$('pull').onclick=$('back').onclick=flip;
/* "Back to top" drops down after a steady scroll up, and tucks away on the way down */
var ly=scrollY,up=0;
function drop2(on){up=0;var m=$('totop');m.classList.toggle('on',on);m.tabIndex=on?0:-1;m.setAttribute('aria-hidden',!on)}
function bookmark(){var y=scrollY,dy=y-ly;ly=y;if(!full)return;if(hold||dy>0&&!(dy<3)||win.getBoundingClientRect().top>-400){drop2(false);return}up-=dy;if(up>350){var u=up;drop2(true);up=u}}
$('totop').onclick=function(){drop2(false);hold=0;stage.scrollIntoView({behavior:calm.matches?'auto':'smooth'});tb=Date.now()};var tb=0;
addEventListener('scroll',function(){if(Date.now()-tb<1200){ly=scrollY;return}bookmark()},{passive:true});
var here,hold,ho;
function spy(){if(!full)return;var g=[].filter.call(box.querySelectorAll('.grp'),function(x){return x.getBoundingClientRect().top<130}).pop()||box.querySelector('.grp');if(g){here=hold||g.dataset.l;mark([here])}}
addEventListener('scroll',spy,{passive:true});
var lw=innerWidth,lh=innerHeight;addEventListener('resize',function(){if(innerWidth===lw&&(small||innerHeight===lh))return;lw=innerWidth;lh=innerHeight;relay(full?null:pages[cur][0]&&pages[cur][0].ws[0])});

/* ---- first visit: the page slides a little to show it can be dragged ---- */
var hint=$('hint'),ht=[],hs=false;
function seen(v){try{if(v!=null)localStorage.setItem('words-hint',v);return localStorage.getItem('words-hint')}catch(_){return null}}
function stopHint(){ht.forEach(clearTimeout);ht=[];seen('1');if(!hs)return;hs=false;hint.classList.remove('on');win.classList.remove('hinting');if(anim)anim()}
function showHint(){
  if(full||hs||pages.length<2||cur>=pages.length-1)return;if(anim)anim();hs=true;hint.lastChild.textContent=matchMedia('(pointer:coarse)').matches||small?'Swipe to turn the page':'Drag to turn the page';hint.classList.add('on');win.classList.add('hinting');
  if(calm.matches){ht.push(setTimeout(stopHint,3000));return}
  var t=start(cur+1),p=t.p;anim=function(){anim=null;[].slice.call(box.children).forEach(function(c){if(c!==p)c.remove()});p.classList.remove('move');p.style.transitionDuration='';put(p,0)};
  p.offsetWidth;p.classList.add('move');p.style.transitionDuration='1.1s';
  ht.push(setTimeout(function(){put(p,-(small?44:118))},250),setTimeout(function(){put(p,0)},2300),setTimeout(stopHint,3500));
}

/* ---- start, and every change of search or tab ---- */
if(document.fonts)document.fonts.ready.then(function(){fit(box)});
if(!seen())new IntersectionObserver(function(es,o){if(es[0].intersectionRatio>=.5){o.disconnect();ht.push(setTimeout(showHint,700))}},{threshold:[.5]}).observe(win);
var first=true;
ctx.show=function(){
  list=ctx.shown.map(wrap);cur=0;
  if(first){first=false;Promise.resolve().then(function(){relay()});return} // the engine unhides the list right after this
  if(hs)stopHint();closeRandom();relay();$('say').textContent=list.length+(list.length===1?' word':' words');
};
}

window.RCList.register('words',{setup:build,render:function(ctx){ctx.show()}});
})();
