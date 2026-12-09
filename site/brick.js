/* Brick Breaker: Tommy's 2015 canvas game (TmasLove/Brick-), developed further for the desktop.
   Same colours and messages as the original, and the chaos ball that comes back from the top.
   v2 (2026-12): sound made in the browser (no audio files), Easy/Medium/Hard, a playfield that fills
   whatever it is given (a tall phone included) and stays sharp on Retina, twelve columns of smaller bricks,
   bursts, shake, a ball trail, pop-up points, a squashing paddle, pause, and a warning before the chaos
   ball drops. Arrows, mouse or touch move the paddle; Space or a tap launches; P or Esc pauses. */
window.initBrick=function(root){
  var store={get:function(k,d){try{var v=localStorage.getItem(k);return v===null?d:v}catch(e){return d}},set:function(k,v){try{localStorage.setItem(k,v)}catch(e){}}};
  var reduce=function(){return (window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches)||document.documentElement.classList.contains('still')};
  var coarse=window.matchMedia&&matchMedia('(pointer: coarse)').matches;

  /* ---------- sound: tiny synth, nothing to download or license ---------- */
  var sfx=(function(){
    var ac=null,master=null,on=store.get('brick.sound','1')!=='0',vol=+store.get('brick.vol','0.6'),lastAt={};
    function ensure(){
      if(!ac){var A=window.AudioContext||window.webkitAudioContext;if(!A)return null;ac=new A();master=ac.createGain();master.connect(ac.destination);apply()}
      if(ac.state==='suspended')ac.resume();return ac;
    }
    function apply(){if(master)master.gain.value=on?vol*0.5:0}
    function tone(f,dur,type,gain,slide,delay){
      if(!on||!ensure())return;var t=ac.currentTime+(delay||0),o=ac.createOscillator(),g=ac.createGain();
      o.type=type||'square';o.frequency.setValueAtTime(f,t);if(slide)o.frequency.exponentialRampToValueAtTime(slide,t+dur);
      g.gain.setValueAtTime(0.0001,t);g.gain.exponentialRampToValueAtTime(gain||0.25,t+0.006);g.gain.exponentialRampToValueAtTime(0.0001,t+dur);
      o.connect(g);g.connect(master);o.start(t);o.stop(t+dur+0.03);
    }
    function gate(name,ms){var n=performance.now();if(lastAt[name]&&n-lastAt[name]<ms)return false;lastAt[name]=n;return true}
    function seq(notes,step,type,gain){notes.forEach(function(f,i){tone(f,step*1.4,type,gain,null,i*step)})}
    return {
      wake:ensure,
      get on(){return on},get vol(){return vol},
      setOn:function(v){on=v;store.set('brick.sound',v?'1':'0');if(v)ensure();apply()},
      setVol:function(v){vol=v;store.set('brick.vol',String(v));apply()},
      hit:function(row){if(gate('hit',28))tone(440+row*45,0.06,'square',0.16)},
      brk:function(row){if(gate('brk',30)){tone(620+row*40,0.08,'square',0.2);tone(930+row*40,0.07,'triangle',0.14,null,0.035)}},
      paddle:function(){if(gate('pad',40))tone(200,0.09,'sine',0.38,320)},
      wall:function(){if(gate('wall',45))tone(150,0.035,'triangle',0.07)},
      power:function(){seq([523,659,784,1046],0.06,'triangle',0.2)},
      lose:function(){tone(440,0.5,'sawtooth',0.14,98)},
      level:function(){seq([523,659,784,1046,1318],0.08,'square',0.14)},
      win:function(){seq([523,659,784,1046,784,1046,1318],0.1,'square',0.15)},
      over:function(){seq([392,330,262,196],0.16,'triangle',0.22)},
      laser:function(){tone(1200,0.07,'square',0.06,500)},
      blast:function(){tone(180,0.22,'sawtooth',0.2,60)},
      bad:function(){tone(330,0.18,'sawtooth',0.14,220);tone(220,0.25,'sawtooth',0.14,130,0.16)},
      chaos:function(){tone(260,0.3,'sawtooth',0.1,880)}
    };
  })();

  /* ---------- markup ---------- */
  root.style.padding='6px'; /* the board gets the room, not the frame */
  root.innerHTML='<div class="bb"><canvas class="bb-canvas" aria-label="Brick Breaker"></canvas>'+
    '<button class="bb-pause" type="button" aria-label="Pause" hidden><span></span><span></span></button>'+
    '<div class="bb-ui"><div class="bb-card" role="dialog" aria-label="Brick Breaker"></div></div></div>';
  var wrap=root.querySelector('.bb'),canvas=root.querySelector('canvas'),ctx=canvas.getContext('2d'),ui=root.querySelector('.bb-ui'),card=root.querySelector('.bb-card'),pauseBtn=root.querySelector('.bb-pause');

  /* ---------- the original palette ---------- */
  var COL={brick:'#62CB83',brick2:'#F2B07A',brick3:'#FF5F57',paddle:'#6ECF9E',text:'#C6D3EC',chaos:'#F3CEF6',bg:'#0F2A2E',bgDeep:'#081B1E',slow:'#9FC2F0'};
  /* power-ups: label, colour, how often (w). flip is the bad one, skip is the rare one */
  var POW={multi:{label:'3 BALLS',c:'#FFFFFF',w:3},wide:{label:'WIDE',c:'#6ECF9E',w:3},slow:{label:'SLOW',c:'#9FC2F0',w:3},catch:{label:'CATCH',c:'#FFE08A',w:3},
    laser:{label:'LASER',c:'#FF8A5C',w:2},blast:{label:'BLAST',c:'#F2B07A',w:2},flip:{label:'FLIP',c:'#FF5F57',w:2},life:{label:'+1 LIFE',c:'#62CB83',w:1},skip:{label:'SKIP',c:'#C9A7FF',w:.4}};
  function pickPow(){var t=0,k;for(k in POW)t+=POW[k].w;var r=Math.random()*t;for(k in POW){r-=POW[k].w;if(r<=0)return k}return 'multi'}
  var MAXLIVES=4;
  var DIFF={easy:{label:'Easy',speed:0.82,paddle:104,mult:1},medium:{label:'Medium',speed:1,paddle:84,mult:2},hard:{label:'Hard',speed:1.22,paddle:66,mult:3}};
  var diff=DIFF[store.get('brick.diff','medium')]?store.get('brick.diff','medium'):'medium';
  var LEVELS=[
    {name:'Level 1',rows:5,hp:function(r,c){return 1},speed:1},
    {name:'Level 2',rows:6,hp:function(r,c){return r===0?2:1},speed:1.08},
    {name:'Level 3',rows:7,hp:function(r,c){return (r+c)%2?1:2},speed:1.16},
    {name:'Level 4',rows:8,hp:function(r,c){return Math.abs(c-(COLS-1)/2)<COLS/6&&r<3?3:(r<2?2:1)},speed:1.24},
    {name:'Level 5',rows:9,hp:function(r,c){return r===0?3:r<3?2:1},speed:1.34}
  ];
  var W=600,H=450,COLS=12,GAP=4,SIDE=14,TOP=54,BH=16,BW=0,R=8,PH=12,portrait=false;
  /* held upright, a phone gets 8 wider columns and more rows on a narrower field, so nothing is tiny */
  function setMode(p){portrait=p;W=p?400:600;COLS=p?8:12;BW=(W-2*SIDE-(COLS-1)*GAP)/COLS}
  setMode(false);
  var level,bricks,balls,chaos,drops,parts,pops,paddleX,paddleW,paddleY=H-26,score,lives,launched,slowT,wideT,catchT=0,laserT=0,laserCd=0,flipT=0,shots=0,bullets=[],left=false,right=false;
  var broken,chaosDue,chaosSeen,hue=180,last=0,levelFlash=0,shake=0,squash=0,state='menu',raf=null;
  var best=+store.get('brick.best','0')||0;

  /* ---------- sizing: fill the host, any shape, sharp on high-density screens ---------- */
  var cssW=0,cssH=0,scale=1;
  function layout(){
    var aw=wrap.clientWidth,ah=wrap.clientHeight;if(!aw||!ah)return;
    var want=ah/aw>1.15;if(want!==portrait&&state!=='play'&&state!=='paused'){setMode(want);reset()}
    var aspect=Math.max(0.62,Math.min(2.4,ah/aw)),w=aw,h=Math.round(aw*aspect);
    if(h>ah){h=ah;w=Math.round(ah/aspect)}
    cssW=w;cssH=h;H=Math.round(W*h/w);
    var dpr=Math.min(3,window.devicePixelRatio||1);
    canvas.style.width=w+'px';canvas.style.height=h+'px';canvas.style.left=Math.round((aw-w)/2)+'px';canvas.style.top=Math.round((ah-h)/2)+'px';
    canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);scale=canvas.width/W;
    paddleY=H-(coarse?Math.max(64,H*0.12):26);
    if(paddleX!==undefined)paddleX=Math.max(0,Math.min(W-paddleW,paddleX));
    if(state!=='play')render();
  }
  var ro=window.ResizeObserver?new ResizeObserver(layout):null;if(ro)ro.observe(wrap);else window.addEventListener('resize',layout);

  /* ---------- game state ---------- */
  function buildLevel(n){
    var L=LEVELS[n],rows=Math.round(L.rows*(portrait?1.4:1));bricks=[];
    for(var r=0;r<rows;r++)for(var c=0;c<COLS;c++){var hp=L.hp(r,c);bricks.push({x:SIDE+c*(BW+GAP),y:TOP+r*(BH+GAP),hp:hp,max:hp,row:r,flash:0})}
    balls=[newBall()];chaos=[];drops=[];bullets=[];launched=false;levelFlash=1.8;
  }
  function speed(){return 3.1*LEVELS[level].speed*DIFF[diff].speed*Math.sqrt(Math.max(1,H/450))}
  function newBall(){var s=speed();return{x:W/2,y:paddleY-R-1,dx:s*(Math.random()<.5?0.6:-0.6),dy:-s*0.8,trail:[],main:true}}
  function newChaos(){var s=speed()*0.92;return{x:60+Math.random()*(W-120),y:TOP+6,dx:s*(Math.random()<.5?0.6:-0.6),dy:s*0.8,wait:1.1,trail:[]}}
  function clearPows(){slowT=0;wideT=0;catchT=0;laserT=0;laserCd=0;flipT=0;shots=0;bullets=[];paddleW=DIFF[diff].paddle}
  function reset(){clearPows();level=0;score=0;lives=3;broken=0;chaosDue=8;chaosSeen=false;paddleW=DIFF[diff].paddle;slowT=0;wideT=0;parts=[];pops=[];shake=0;buildLevel(0);paddleX=(W-paddleW)/2}

  /* ---------- effects ---------- */
  function burst(x,y,color,n){
    if(reduce())n=Math.ceil(n/3);
    for(var i=0;i<n;i++){var a=Math.random()*Math.PI*2,v=1+Math.random()*3.2;parts.push({x:x,y:y,vx:Math.cos(a)*v,vy:Math.sin(a)*v-1.2,life:0.55+Math.random()*0.35,max:0.9,c:color,s:2+Math.random()*3})}
    if(parts.length>360)parts.splice(0,parts.length-360);
  }
  function pop(x,y,text,color){pops.push({x:x,y:y,t:text,c:color||'#fff',life:0.8})}
  function kick(n){if(!reduce())shake=Math.max(shake,n)}
  function brickColor(k){return k.hp>=3?COL.brick3:k.hp===2?COL.brick2:COL.brick}

  /* ---------- physics ---------- */
  function damage(k,n){
    var i=bricks.indexOf(k);if(i<0)return;
    var m=DIFF[diff].mult,cx=k.x+BW/2,cy=k.y+BH/2,col=brickColor(k),hits=Math.min(n,k.hp);
    k.hp-=hits;score+=m*hits;k.flash=0.12;
    if(k.hp<=0){
      bricks.splice(i,1);broken++;var bonus=k.max>1?k.max*2*m:0;score+=bonus;
      burst(cx,cy,col,14);kick(2.2);sfx.brk(k.row);pop(cx,cy-4,'+'+(m*hits+bonus),col);
      if(Math.random()<.12)drops.push({x:cx,y:k.y,t:pickPow(),vy:1.5});
    }else{burst(cx,cy,col,4);sfx.hit(k.row)}
  }
  function nextLevel(){
    if(level<LEVELS.length-1){level++;sfx.level();buildLevel(level);paddleX=(W-paddleW)/2}
    else{sfx.win();finish('WINNER WINNER, CHICKEN DINNER!',true)}
  }
  /* lasers chip one hit off; a blast takes out the brick it meets and the ones touching it */
  function stepBullets(dt){
    var lv=level;
    for(var i=bullets.length-1;i>=0;i--){var u=bullets[i];u.y-=9*dt;
      var k=bricks.filter(function(q){return u.x>=q.x-GAP/2&&u.x<q.x+BW+GAP/2&&u.y<q.y+BH&&u.y+9*dt>q.y})[0];
      if(k){bullets.splice(i,1);
        if(u.blast){burst(u.x,u.y,POW.blast.c,24);kick(5);bricks.filter(function(q){return Math.abs(q.x-k.x)<BW+GAP+1&&Math.abs(q.y-k.y)<BH+GAP+1}).forEach(function(q){damage(q,q.hp)})}
        else damage(k,1);
        if(!bricks.length){nextLevel();return}
      }else if(u.y<42)bullets.splice(i,1);
      if(state!=='play'||level!==lv)return}
  }
  function grab(d){
    var P=POW[d.t];burst(d.x,paddleY,P.c,8);pop(d.x,paddleY-20,P.label,P.c);if(d.t==='flip')sfx.bad();else sfx.power();
    if(d.t==='multi'){var src=balls.filter(function(b){return b.main})[0]||newBall(),v=Math.max(speed(),Math.hypot(src.dx,src.dy));
      [-.5,.5].forEach(function(a){balls.push({x:src.x,y:src.y-2,dx:v*Math.sin(a),dy:-v*Math.cos(a),trail:[],main:false})})}
    else if(d.t==='wide'){wideT=10;paddleW=DIFF[diff].paddle*1.45;paddleX=Math.max(0,Math.min(W-paddleW,paddleX))}
    else if(d.t==='slow')slowT=6;
    else if(d.t==='catch')catchT=12;
    else if(d.t==='laser'){laserT=7;laserCd=0}
    else if(d.t==='blast')shots=3;
    else if(d.t==='flip')flipT=6;
    else if(d.t==='life')lives=Math.min(MAXLIVES,lives+1);
    else if(d.t==='skip')nextLevel();
  }
  function hitBrick(b){
    for(var i=0;i<bricks.length;i++){var k=bricks[i];
      if(b.x+R>k.x&&b.x-R<k.x+BW&&b.y+R>k.y&&b.y-R<k.y+BH){
        var ox=Math.min(b.x+R-k.x,k.x+BW-(b.x-R)),oy=Math.min(b.y+R-k.y,k.y+BH-(b.y-R));
        if(ox<oy){b.dx=-b.dx;b.x+=b.dx>0?ox:-ox}else{b.dy=-b.dy;b.y+=b.dy>0?oy:-oy}
        damage(k,1);if(!bricks.length)nextLevel();
        return true;
      }
    }
    return false;
  }
  /* moves in small steps so a fast ball cannot pass through a 16px brick */
  function stepBall(b,sp){
    if(b.stuck>0){b.stuck-=sp/60;b.off=Math.max(0,Math.min(paddleW,b.off));b.x=Math.max(R,Math.min(W-R,paddleX+b.off));b.y=paddleY-R-1;return false}
    var dist=Math.hypot(b.dx,b.dy)*sp,n=Math.max(1,Math.ceil(dist/(R*0.7)));
    for(var s=0;s<n;s++){
      var dx=b.dx*sp/n,dy=b.dy*sp/n;
      if(b.x+dx>W-R||b.x+dx<R){b.dx=-b.dx;dx=-dx;sfx.wall()}
      if(b.y+dy<R+38){ /* the HUD strip is the ceiling */b.dy=Math.abs(b.dy);dy=Math.abs(dy);sfx.wall()}
      else if(b.dy>0&&b.y+dy>paddleY-R&&b.y<paddleY+PH&&b.x>paddleX-R&&b.x<paddleX+paddleW+R){
        /* where the ball meets the bar decides where it goes: centre = straight up, edges = 65° out, like a real Breakout */
        var rel=Math.max(-1,Math.min(1,(b.x-(paddleX+paddleW/2))/(paddleW/2))),ang=rel*(65*Math.PI/180),v=Math.hypot(b.dx,b.dy);
        b.dx=v*Math.sin(ang);b.dy=-v*Math.cos(ang);b.y=paddleY-R-1;squash=1;sfx.paddle();
        burst(b.x,paddleY,COL.paddle,3);
        if(b.main&&catchT>0){b.stuck=3;b.off=b.x-paddleX;b.trail=[]}
        return false;
      }
      b.x+=dx;b.y+=dy;
      if(hitBrick(b))return false;
      if(state!=='play')return false;
    }
    return b.y>H+R;
  }

  /* ---------- the loop ---------- */
  function update(dt){
    var sec=dt/60,sp=(slowT>0?.6:1)*dt;
    var dir=(right?1:left?-1:0)*(flipT>0?-1:1);if(dir)paddleX=Math.max(0,Math.min(W-paddleW,paddleX+dir*8*dt));
    if(!launched&&balls[0]&&balls[0].main){balls[0].x=paddleX+paddleW/2;balls[0].y=paddleY-R-1}
    hue=(hue+2*dt)%360;
    if(launched){
      var lvB=level; /* clearing a level swaps in new balls and bricks: stop this frame there */
      for(var i=balls.length-1;i>=0;i--){var b=balls[i];b.trail.push(b.x,b.y);if(b.trail.length>16)b.trail.splice(0,2);if(stepBall(b,sp))balls.splice(i,1);if(state!=='play'||level!==lvB)return}
      chaos.forEach(function(c){
        if(state!=='play'||level!==lvB)return;
        if(c.wait>0){c.wait-=sec;if(c.wait<=0)sfx.chaos();return}
        c.trail.push(c.x,c.y);if(c.trail.length>12)c.trail.splice(0,2);
        if(stepBall(c,sp)){var n=newChaos();c.x=n.x;c.y=n.y;c.dx=n.dx;c.dy=n.dy;c.wait=1.2;c.trail=[]}
      });
      if(state!=='play'||level!==lvB)return;
      /* the white main ball is the one that matters (Tommy): extras from 3 BALLS can fall out freely */
      if(!balls.some(function(b){return b.main})){
        lives--;clearPows();sfx.lose();kick(6);
        if(!lives){sfx.over();return finish('GAME OVER',false)}
        balls=[newBall()];launched=false;paddleX=(W-paddleW)/2;drops=[];chaos=chaos.map(function(){var n=newChaos();n.wait=1.6;return n});
      }
      if(broken>=chaosDue&&chaos.length<1+Math.floor(level/2)){chaos.push(newChaos());chaosDue+=20;
        if(!chaosSeen){chaosSeen=true;pop(W/2,bricks.reduce(function(m,k){return Math.max(m,k.y+BH)},TOP)+40,'CHAOS BALL',COL.chaos)}}
    }
    for(var j=drops.length-1;j>=0;j--){var d=drops[j];d.y+=d.vy*dt;
      if(d.y+9>paddleY&&d.y-9<paddleY+PH&&d.x>paddleX-20&&d.x<paddleX+paddleW+20){
        drops.splice(j,1);var lv=level;grab(d);if(state!=='play'||level!==lv)return;
      }else if(d.y>H+12)drops.splice(j,1)}
    if(wideT>0){wideT-=sec;if(wideT<=0){paddleW=DIFF[diff].paddle;paddleX=Math.min(W-paddleW,paddleX)}}
    if(slowT>0)slowT-=sec;if(catchT>0)catchT-=sec;if(flipT>0)flipT-=sec;
    if(laserT>0&&launched){laserT-=sec;laserCd-=sec;if(laserCd<=0){laserCd=.4;sfx.laser();bullets.push({x:paddleX+6,y:paddleY-6},{x:paddleX+paddleW-6,y:paddleY-6})}}
    var lv0=level;stepBullets(dt);if(state!=='play'||level!==lv0)return;
    bricks.forEach(function(k){if(k.flash>0)k.flash-=sec});
    for(var p=parts.length-1;p>=0;p--){var q=parts[p];q.x+=q.vx*dt;q.y+=q.vy*dt;q.vy+=0.12*dt;q.life-=sec;if(q.life<=0)parts.splice(p,1)}
    for(var t=pops.length-1;t>=0;t--){pops[t].y-=0.5*dt;pops[t].life-=sec;if(pops[t].life<=0)pops.splice(t,1)}
    if(levelFlash>0)levelFlash-=sec;
    shake=Math.max(0,shake-0.5*dt);squash=Math.max(0,squash-0.12*dt);
  }

  function rr(x,y,w,h,r){ctx.beginPath();ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath()}
  var FONT='"Space Grotesk", system-ui, -apple-system, sans-serif';
  function render(){
    if(!cssW)return;
    ctx.setTransform(scale,0,0,scale,0,0);
    var g=ctx.createLinearGradient(0,0,0,H);g.addColorStop(0,'#123338');g.addColorStop(1,COL.bgDeep);ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
    ctx.fillStyle='rgba(198,211,236,.05)';for(var gy=TOP;gy<H;gy+=24)for(var gx=12;gx<W;gx+=24)ctx.fillRect(gx,gy,1.5,1.5);
    if(!bricks)return;
    ctx.save();if(shake>0)ctx.translate((Math.random()-.5)*shake,(Math.random()-.5)*shake);
    bricks.forEach(function(k){
      var c=brickColor(k);ctx.fillStyle=c;rr(k.x,k.y,BW,BH,3.5);ctx.fill();
      ctx.fillStyle='rgba(255,255,255,.22)';rr(k.x+2,k.y+2,BW-4,4,2);ctx.fill();
      ctx.fillStyle='rgba(0,0,0,.18)';ctx.fillRect(k.x+3,k.y+BH-3,BW-6,2);
      if(k.max>1){ctx.fillStyle='rgba(15,42,46,.55)';for(var i=0;i<k.hp;i++){ctx.beginPath();ctx.arc(k.x+BW/2+(i-(k.hp-1)/2)*7,k.y+BH/2+1,2,0,Math.PI*2);ctx.fill()}}
      if(k.flash>0){ctx.fillStyle='rgba(255,255,255,'+Math.min(.8,k.flash*7)+')';rr(k.x,k.y,BW,BH,3.5);ctx.fill()}
    });
    parts.forEach(function(q){ctx.globalAlpha=Math.max(0,q.life/q.max);ctx.fillStyle=q.c;ctx.fillRect(q.x-q.s/2,q.y-q.s/2,q.s,q.s)});ctx.globalAlpha=1;
    drops.forEach(function(d){
      var lab=POW[d.t].label,c=POW[d.t].c;
      ctx.font='700 10px '+FONT;var tw=ctx.measureText(lab).width+16;
      ctx.shadowColor=c;ctx.shadowBlur=10;ctx.fillStyle=c;rr(d.x-tw/2,d.y-9,tw,18,9);ctx.fill();ctx.shadowBlur=0;
      ctx.fillStyle=COL.bg;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(lab,d.x,d.y+0.5);
    });
    function trail(b,color){for(var i=0;i<b.trail.length;i+=2){var a=(i/2+1)/(b.trail.length/2+1);ctx.globalAlpha=a*.35;ctx.fillStyle=color;ctx.beginPath();ctx.arc(b.trail[i],b.trail[i+1],R*a,0,Math.PI*2);ctx.fill()}ctx.globalAlpha=1}
    var ballCol='hsl('+Math.round(hue)+', 55%, 58%)';
    balls.forEach(function(b){var bc=b.main?'#FFFFFF':ballCol;if(launched)trail(b,bc);ctx.shadowColor=b.main?'rgba(255,255,255,.9)':bc;ctx.shadowBlur=12;ctx.fillStyle=bc;ctx.beginPath();ctx.arc(b.x,b.y,R,0,Math.PI*2);ctx.fill();ctx.shadowBlur=0});
    chaos.forEach(function(c){
      if(c.wait>0){var blink=Math.floor(c.wait*6)%2;ctx.globalAlpha=blink?.9:.35;ctx.fillStyle=COL.chaos;ctx.beginPath();ctx.moveTo(c.x-9,TOP-14);ctx.lineTo(c.x+9,TOP-14);ctx.lineTo(c.x,TOP-2);ctx.closePath();ctx.fill();ctx.globalAlpha=1;return}
      trail(c,COL.chaos);ctx.shadowColor=COL.chaos;ctx.shadowBlur=14;ctx.fillStyle=COL.chaos;ctx.beginPath();ctx.arc(c.x,c.y,R,0,Math.PI*2);ctx.fill();ctx.shadowBlur=0;
    });
    bullets.forEach(function(u){ctx.fillStyle=u.blast?POW.blast.c:POW.laser.c;ctx.shadowColor=ctx.fillStyle;ctx.shadowBlur=10;if(u.blast){ctx.beginPath();ctx.arc(u.x,u.y,5,0,Math.PI*2);ctx.fill()}else ctx.fillRect(u.x-1.5,u.y-7,3,14);ctx.shadowBlur=0});
    var padCol=flipT>0?POW.flip.c:catchT>0?POW.catch.c:COL.paddle;
    var sq=squash*3,pw=paddleW+sq*2,ph=PH-sq;
    ctx.shadowColor=padCol;ctx.shadowBlur=squash>0?18:8;ctx.fillStyle=padCol;rr(paddleX-sq,paddleY+sq,pw,ph,ph/2);ctx.fill();ctx.shadowBlur=0;
    ctx.fillStyle='rgba(255,255,255,.35)';rr(paddleX-sq+6,paddleY+sq+2,pw-12,3,1.5);ctx.fill();
    if(laserT>0){ctx.fillStyle=POW.laser.c;ctx.fillRect(paddleX+3,paddleY-5,6,7);ctx.fillRect(paddleX+paddleW-9,paddleY-5,6,7)}
    for(var z=0;z<shots;z++){ctx.fillStyle=COL.bg;ctx.beginPath();ctx.arc(paddleX+paddleW/2+(z-(shots-1)/2)*9,paddleY+PH/2+1,3,0,Math.PI*2);ctx.fill()}
    pops.forEach(function(p){ctx.globalAlpha=Math.min(1,p.life*2);ctx.font='700 14px '+FONT;ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineWidth=4;ctx.lineJoin='round';ctx.strokeStyle='rgba(8,27,30,.9)';ctx.strokeText(p.t,p.x,p.y);ctx.fillStyle=p.c;ctx.fillText(p.t,p.x,p.y)});ctx.globalAlpha=1;
    ctx.restore();
    /* HUD */
    ctx.fillStyle='rgba(8,27,30,.55)';ctx.fillRect(0,0,W,38);ctx.fillStyle='rgba(198,211,236,.12)';ctx.fillRect(0,38,W,1);
    ctx.textBaseline='middle';ctx.font='600 15px '+FONT;ctx.fillStyle=COL.text;
    ctx.textAlign='left';ctx.fillText('Score '+score,14,19);
    ctx.textAlign='center';ctx.fillText(LEVELS[level].name+'  ·  '+DIFF[diff].label,W/2,19);
    var right0=W-(62*W/cssW);for(var l=0;l<Math.max(3,lives);l++){ctx.beginPath();ctx.arc(right0-l*16,19,5,0,Math.PI*2);ctx.fillStyle=l<lives?COL.paddle:'rgba(198,211,236,.2)';ctx.fill()}
    if(levelFlash>0){var ly=Math.max(H*0.56,bricks.reduce(function(m,k){return Math.max(m,k.y+BH)},TOP)+64);ctx.globalAlpha=Math.min(1,levelFlash);ctx.fillStyle='#fff';ctx.font='700 38px '+FONT;ctx.textAlign='center';ctx.fillText(LEVELS[level].name,W/2,ly);ctx.font='500 15px '+FONT;ctx.fillStyle=COL.text;ctx.fillText('Get ready',W/2,ly+34);ctx.globalAlpha=1}
    if(!launched&&state==='play'&&levelFlash<=0.6){ctx.font='500 14px '+FONT;ctx.fillStyle=COL.text;ctx.textAlign='center';ctx.fillText(coarse?'Tap to launch':'Space or click to launch',W/2,paddleY-40)}
    ctx.textAlign='left';ctx.textBaseline='alphabetic';
  }
  function frame(ts){
    if(state!=='play')return;
    var dt=last?Math.min(2,(ts-last)/16.67):1;last=ts;
    update(dt);render();
    if(state==='play')raf=requestAnimationFrame(frame);
  }

  /* ---------- screens ---------- */
  function esc(s){return String(s).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
  function settingsHTML(){
    return '<div class="bb-row"><span class="bb-label">Difficulty</span><div class="bb-seg" role="group" aria-label="Difficulty">'+
      Object.keys(DIFF).map(function(k){return '<button type="button" data-diff="'+k+'" aria-pressed="'+(k===diff)+'">'+DIFF[k].label+'</button>'}).join('')+'</div></div>'+
      '<p class="bb-note">'+DIFF[diff].label+': points count ×'+DIFF[diff].mult+'.</p>'+
      '<div class="bb-row"><span class="bb-label">Sound</span><button type="button" class="bb-toggle" data-sound aria-pressed="'+sfx.on+'">'+(sfx.on?'On':'Off')+'</button>'+
      '<input class="bb-vol" type="range" min="0" max="1" step="0.05" value="'+sfx.vol+'" aria-label="Volume"'+(sfx.on?'':' disabled')+'></div>';
  }
  function bindSettings(){
    card.querySelectorAll('[data-diff]').forEach(function(b){b.addEventListener('click',function(){diff=b.dataset.diff;store.set('brick.diff',diff);sfx.wake();sfx.paddle();show(state==='over'?'over':'menu')})});
    var t=card.querySelector('[data-sound]');if(t)t.addEventListener('click',function(){sfx.setOn(!sfx.on);if(sfx.on)sfx.power();t.setAttribute('aria-pressed',sfx.on);t.textContent=sfx.on?'On':'Off';card.querySelector('.bb-vol').disabled=!sfx.on});
    var v=card.querySelector('.bb-vol');if(v){v.addEventListener('input',function(){sfx.setVol(+v.value)});v.addEventListener('change',function(){sfx.hit(4)})}
  }
  var lastResult=null;
  function show(which){
    ui.hidden=false;pauseBtn.hidden=true;
    if(which==='menu'){
      card.innerHTML='<h2 class="bb-title">Brick Breaker</h2>'+
        '<p class="bb-how"><strong>How to play:</strong> '+(coarse?'drag to move the paddle, tap to launch.':'arrow keys or mouse move the paddle. Space or click launches. P pauses.')+'</p>'+
        '<p class="bb-how">Keep the white ball alive. Lose it and you lose a life. Rainbow balls from 3 BALLS are extras, and the pink chaos ball drops in from the top and never leaves.</p>'+
        '<p class="bb-how">Catch the falling labels. '+(coarse?'Tap':'Space or click')+' lets go of a caught ball and fires BLAST. Dodge the red FLIP: it reverses your controls.</p>'+settingsHTML()+
        '<div class="bb-actions"><button type="button" class="bb-btn bb-primary" data-start>Start</button><button type="button" class="bb-btn" data-scores>High scores</button></div>'+
        (best?'<p class="bb-best">Your best: '+best+'</p>':'');
    }else if(which==='paused'){
      card.innerHTML='<h2 class="bb-title">Paused</h2>'+settingsHTML().replace(/<div class="bb-row"><span class="bb-label">Difficulty[\s\S]*?<\/p>/,'')+
        '<div class="bb-actions"><button type="button" class="bb-btn bb-primary" data-resume>Resume</button><button type="button" class="bb-btn" data-quit>Quit</button></div>';
    }else if(which==='over'){
      var r=lastResult;
      card.innerHTML='<h2 class="bb-title">'+esc(r.msg)+'</h2>'+
        '<p class="bb-score"><b>'+r.score+'</b> points · '+esc(r.levelName)+' · '+DIFF[r.diff].label+(r.newBest?' · <span class="bb-new">new best</span>':'')+'</p>'+
        (r.score>0?'<p class="bb-post"><input class="bb-name" maxlength="16" placeholder="Your initials" aria-label="Your initials"><button type="button" class="bb-btn" data-post>Post score</button></p><p class="bb-msg" aria-live="polite"></p>':'')+
        '<div class="bb-actions"><button type="button" class="bb-btn bb-primary" data-start>Play again</button><button type="button" class="bb-btn" data-menu>Menu</button></div>';
    }else if(which==='scores'){
      card.innerHTML='<h2 class="bb-title">High scores</h2><div class="bb-board"><p>Loading…</p></div><div class="bb-actions"><button type="button" class="bb-btn" data-menu>Back</button></div>';
      TRWall.scores().then(function(res){var rows=res.items.slice(0,10),b=card.querySelector('.bb-board');if(!b)return;
        b.innerHTML=(res.online?'':'<p class="bb-note">Offline, scores from this device.</p>')+(rows.length?'<ol>'+rows.map(function(s){return '<li><b>'+esc(s.name||'???')+'</b><span>'+s.score+'</span><small>L'+(s.level||1)+'</small></li>'}).join('')+'</ol>':'<p>No scores yet. Yours could be first.</p>')});
    }
    bindSettings();
    var on=function(sel,fn){var el=card.querySelector(sel);if(el)el.addEventListener('click',fn)};
    on('[data-start]',start);on('[data-scores]',function(){show('scores')});on('[data-menu]',function(){state='menu';show('menu')});
    on('[data-resume]',resume);on('[data-quit]',function(){state='menu';reset();render();show('menu')});
    on('[data-post]',function(){var pb=card.querySelector('[data-post]'),msg=card.querySelector('.bb-msg');pb.disabled=true;
      TRWall.postScore(card.querySelector('.bb-name').value,lastResult.score,lastResult.level).then(function(r){msg.textContent=r.online?'On the board.':'Board offline, kept on this device.'})
        .catch(function(e){msg.textContent=e.message||'Could not post.';pb.disabled=false})});
    var first=card.querySelector('[data-start],[data-resume],[data-menu]');if(first&&!coarse)setTimeout(function(){try{first.focus({preventScroll:true})}catch(e){}},0);
  }
  function finish(msg,won){
    state='over';cancelAnimationFrame(raf);render();
    var newBest=score>best&&score>0;if(newBest){best=score;store.set('brick.best',String(best))}
    lastResult={msg:msg,won:won,score:score,level:level+1,levelName:LEVELS[level].name,diff:diff,newBest:newBest};
    show('over');
  }
  function start(){sfx.wake();reset();ui.hidden=true;pauseBtn.hidden=false;state='play';last=0;layout();paddleY=H-(coarse?Math.max(64,H*0.12):26);balls=[newBall()];canvas.focus({preventScroll:true});cancelAnimationFrame(raf);raf=requestAnimationFrame(frame)}
  function pause(){if(state!=='play')return;state='paused';cancelAnimationFrame(raf);left=right=false;show('paused')}
  function resume(){if(state!=='paused')return;sfx.wake();ui.hidden=true;pauseBtn.hidden=false;state='play';last=0;canvas.focus({preventScroll:true});raf=requestAnimationFrame(frame)}
  /* one button does it all: launch, let go of a caught ball, or fire a blast */
  function launch(){
    if(state!=='play')return;if(!launched){launched=true;sfx.wake();return}
    var held=balls.filter(function(b){return b.stuck>0});if(held.length){held.forEach(function(b){b.stuck=0});sfx.paddle();return}
    if(shots>0){shots--;sfx.blast();bullets.push({x:paddleX+paddleW/2,y:paddleY-8,blast:true})}
  }

  /* ---------- input ---------- */
  function typing(e){var t=e.target;return t&&(t.tagName==='INPUT'||t.tagName==='TEXTAREA'||t.isContentEditable)}
  function kd(e){
    if(typing(e))return;
    if(state==='play'){
      if(e.key==='ArrowRight'){right=true;e.preventDefault()}else if(e.key==='ArrowLeft'){left=true;e.preventDefault()}
      else if(e.key===' '){launch();e.preventDefault()}else if(e.key==='p'||e.key==='P'||e.key==='Escape'){pause();e.preventDefault()}
    }else if(state==='paused'&&(e.key==='p'||e.key==='P'||e.key==='Escape')){resume();e.preventDefault()}
  }
  function ku(e){if(e.key==='ArrowRight')right=false;else if(e.key==='ArrowLeft')left=false}
  function toX(clientX){var r=canvas.getBoundingClientRect();return (clientX-r.left)*(W/r.width)}
  function pointer(e){if(state!=='play')return;var t=e.touches?e.touches[0]:e;var px=toX(t.clientX);if(flipT>0)px=W-px;paddleX=Math.max(0,Math.min(W-paddleW,px-paddleW/2));if(e.touches)e.preventDefault()}
  canvas.tabIndex=0;
  document.addEventListener('keydown',kd);document.addEventListener('keyup',ku);
  canvas.addEventListener('mousemove',pointer);canvas.addEventListener('mousedown',function(){canvas.focus({preventScroll:true});launch()});
  canvas.addEventListener('touchmove',pointer,{passive:false});canvas.addEventListener('touchstart',function(e){pointer(e);launch()},{passive:false});
  pauseBtn.addEventListener('click',pause);
  function onHide(){if(document.hidden)pause()}
  document.addEventListener('visibilitychange',onHide);window.addEventListener('blur',pause);

  /* ---------- go ---------- */
  reset();layout();render();show('menu');
  if(document.fonts&&document.fonts.load)document.fonts.load('600 15px "Space Grotesk"').then(function(){if(state!=='play')render()}).catch(function(){});

  root.__brick={start:start,launch:launch,pause:pause,resume:resume,
    tick:function(n){var was=state;if(state!=='play'){state='play';ui.hidden=true}for(var i=0;i<(n||1);i++){update(1);if(state!=='play')break}render();if(was!=='play'&&state==='play')state=was},
    state:function(){return{state:state,balls:balls.length,chaos:chaos.length,bricks:bricks.length,score:score,lives:lives,level:level,launched:launched,pow:{slow:slowT,wide:wideT,catch:catchT,laser:laserT,flip:flipT,shots:shots,bullets:bullets.length},held:balls.filter(function(b){return b.stuck>0}).length,paddleX:paddleX,paddleY:paddleY,paddleW:paddleW,diff:diff,W:W,H:H,cssW:cssW,cssH:cssH,parts:parts.length,pops:pops.length,sound:sfx.on}},
    set:function(f){f({grab:function(t){grab({t:t,x:W/2})},balls:balls,chaos:chaos,bricks:bricks,drops:drops,setScore:function(v){score=v},setLevel:function(n){level=n;buildLevel(n)},setDiff:function(d){diff=d}})}};
  return {stop:function(){state='menu';if(ro)ro.disconnect();cancelAnimationFrame(raf);document.removeEventListener('keydown',kd);document.removeEventListener('keyup',ku);document.removeEventListener('visibilitychange',onHide);window.removeEventListener('blur',pause)}};
};
