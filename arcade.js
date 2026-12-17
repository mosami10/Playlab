/* Physics in normalised playfield units. The renderer and inputs use the same
   bounds, and simulation substeps keep fast contacts independent of frame rate. */
(function(root){
const {min,max,sin,cos,hypot,PI}=Math, tau=PI*2;
const clamp=(a,b,c)=>max(b,min(c,a));
const names=['Pulse','Rebound','Slalom','Recall','Bloom'];
const prompts=['Touch each target','Slide under the ball','Steer through the gates','Watch the pattern','Pinch a bloom'];
function pad(x,y){return (x<.5?0:1)+(y<.5?0:2)}
class Arcade{
  constructor(kind,random=Math.random,tone=()=>{}){
    this.kind=kind;this.random=random;this.tone=tone;this.state='ready';
    this.points=0;this.left=30;this.age=0;this.bursts=[];this.targets=[];
    this.paddle=.5;this.ball={x:.5,y:.36,vx:.35,vy:.56};this.gates=[];
    this.pattern=[];this.index=0;this.message=prompts[kind];this.shield=0;
    this.lives=3;this.next=0;this.flash=-1;this.until=0;
  }
  start(){
    const kind=this.kind;
    Object.assign(this,new Arcade(kind,this.random,this.tone));
    this.state='playing';this.tone(395);
    if(kind===0)this.spawn();
    if(kind===3)this.sequence();
  }
  spawn(){
    let x=.1+.8*this.random(),y=.13+.74*this.random();
    if(this.target&&hypot(x-this.target.x,y-this.target.y)<.28)x=this.target.x>.5?.12:.88;
    this.target={x,y};
  }
  sequence(){
    this.pattern.push(Math.floor(this.random()*4));
    this.show=true;this.index=0;this.cue=-1;this.began=this.age+.45;
    this.message='Watch · '+this.pattern.length+(this.pattern.length===1?' pad':' pads');
  }
  light(i){this.flash=i;this.until=this.age+.33;this.tone([294,370,440,587][i])}
  hit(x,y){
    this.points++;this.tone(440+(this.points%8)*49);
    this.bursts.push({x,y,time:this.age});
  }
  miss(){
    this.tone(135);this.lives--;this.shield=.32;
    if(this.lives<=0)this.end();
  }
  end(){this.state='finished';this.message='Round complete';this.tone(262)}
  tick(dt,p,W,H){
    if(this.state!=='playing')return;
    const steps=max(1,Math.ceil(min(dt,30)*100));
    for(let n=0;n<steps&&this.state==='playing';n++){
      this.step(min(dt,30)/steps,p,W,H,n===0&&p.press);
    }
  }
  step(dt,p,W,H,pressed){
    this.age+=dt;this.left=max(0,30-this.age);this.shield=max(0,this.shield-dt);
    this.bursts=this.bursts.filter(b=>this.age-b.time<.42);
    if(this.left<.00001&&this.kind!==3){this.end();return}
    if(this.age>this.until)this.flash=-1;
    const x=clamp(p.x,0,1),y=clamp(p.y,0,1),small=min(W,H);
    switch(this.kind){
      case 0:{
        const q=this.target;
        if(p.active&&p.inside!==false&&hypot((x-q.x)*W,(y-q.y)*H)<=this.radius(small)+5){
          this.hit(q.x,q.y);this.spawn();
        }
        break;
      }
      case 1:{
        const b=this.ball,r=small*.03,rx=r/W,ry=r/H;
        if(p.active)this.paddle=clamp(x,.115,.885);
        b.x+=b.vx*dt;b.y+=b.vy*dt;
        if(b.x<rx||b.x>1-rx){b.vx*=-1;b.x=clamp(b.x,rx,1-rx)}
        if(b.y<ry){b.vy=Math.abs(b.vy);b.y=ry}
        if(b.vy>0&&b.y+ry>=.89&&b.y+ry<=.925&&Math.abs(b.x-this.paddle)<.115+rx){
          b.y=.89-ry;b.vy=-min(1.4,Math.abs(b.vy)+.065);
          b.vx=clamp((b.x-this.paddle)*5+b.vx*.23,-.75,.75);
          this.hit(b.x,.89);
        }
        if(b.y>1+ry){this.miss();Object.assign(b,{x:.5,y:.26,vx:this.random()>.5?.28:-.28,vy:.58})}
        break;
      }
      case 2:{
        if(p.active)this.paddle=clamp(x,.025,.975);
        if(this.age>=this.next){
          this.gates.push({x:.22+.56*this.random(),y:-.03,gap:.21-.085*this.age/30});
          this.next=this.age+1.22-.52*this.age/30;
        }
        for(const g of this.gates){
          g.y+=dt*(.49+.53*this.age/30);
          if(!g.done&&g.y>=.83){
            g.done=true;g.good=Math.abs(g.x-this.paddle)<=g.gap;
            if(g.good)this.hit(g.x,.83);else this.miss();
          }
        }
        this.gates=this.gates.filter(g=>g.y<1.1);
        break;
      }
      case 3:{
        if(this.show){
          const i=Math.floor((this.age-this.began)/.63);
          if(i>=this.pattern.length){this.show=false;this.message='Your turn · 0 / '+this.pattern.length}
          else if(i>=0&&i!==this.cue){this.light(this.pattern[i]);this.cue=i}
        }else if(pressed&&p.active&&p.inside!==false){
          const i=pad(x,y);this.light(i);
          if(i!==this.pattern[this.index]){
            this.miss();this.index=0;
            if(this.state==='playing'){this.message='Try again · watch';this.show=true;this.began=this.age+.8;this.cue=-1}
          }else if(++this.index===this.pattern.length){
            this.hit(x,y);if(this.pattern.length===10)this.end();else this.sequence();
          }else this.message='Your turn · '+this.index+' / '+this.pattern.length;
        }
        break;
      }
      case 4:{
        if(this.age>=this.next){
          this.targets.push({x:.13+.74*this.random(),y:.99,speed:.21+this.random()*.05+this.age*.004,phase:this.random()*tau});
          this.next=this.age+1.14-.48*this.age/30;
        }
        for(const q of this.targets){q.y-=dt*q.speed;q.x+=dt*.055*sin(this.age*3+q.phase)}
        if(pressed&&p.active&&p.inside!==false){
          const q=this.targets.find(q=>hypot((q.x-x)*W,(q.y-y)*H)<this.radius(small)+10);
          if(q){this.hit(q.x,q.y);q.y=-1}
        }
        this.targets=this.targets.filter(q=>q.y>-.08);
      }
    }
  }
  radius(s){return max(19,min(45,s*(this.kind===4?.093:.09)-min(this.points,24)*.55))}
  draw(c,W,H,color,p,time){
    const s=min(W,H),playing=this.state==='playing';
    const line=(x,y,X,Y,width=1)=>{c.lineWidth=width;c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);c.stroke()};
    const dot=(x,y,r,fill=true)=>{c.beginPath();c.arc(x,y,r,0,tau);fill?c.fill():c.stroke()};
    const box=(x,y,w,h,r)=>{c.beginPath();c.roundRect(x,y,w,h,r);c.fill()};
    c.save();c.lineCap='round';c.fillStyle=c.strokeStyle=color;
    c.globalAlpha=.1;c.lineWidth=1;c.beginPath();c.roundRect(0,0,W,H,22);c.stroke();c.globalAlpha=1;
    if(this.kind===0){
      const q=this.target||{x:.5,y:.5},x=q.x*W,y=q.y*H,r=this.radius(s);
      c.lineWidth=1.8;
      for(let i=12;i>=0;i--){
        c.globalAlpha=1-i/13;dot(x,y,r+i*(3.9+sin(time*3)),false);
      }
      dot(x,y,r*.72);
    }else if(this.kind===1){
      for(let i=0;i<13;i++){
        c.globalAlpha=.08+i*.013;
        line(.05*W,(.08+i*.047)*H,.95*W,(.08+i*.047)*H);
      }
      const b=this.ball,r=s*.03,offset=playing?0:.09*sin(time*2);
      for(let i=8;i>=0;i--){
        c.globalAlpha=1-i/9;
        dot((b.x-i*b.vx*.018)*W,(b.y+offset-i*b.vy*.018)*H,r*(1-.065*i));
      }
      box((this.paddle-.115)*W,H*.89,W*.23,max(8,s*.029),14);
    }else if(this.kind===2){
      for(let i=0;i<18;i++){
        c.globalAlpha=i%3?.055:.14;line(W*i/17,0,W*i/17,H);
      }
      const gates=playing?this.gates:[{x:.35,y:.22,gap:.16},{x:.66,y:.5,gap:.16}];
      for(const g of gates){
        c.globalAlpha=g.done?.2:1;
        for(let i=0;i<4;i++){
          const y=g.y*H-i*4;
          line(0,y,(g.x-g.gap)*W,y,i?1:4);line((g.x+g.gap)*W,y,W,y,i?1:4);
        }
      }
      c.globalAlpha=1;
      for(let i=0;i<5;i++){
        const x=this.paddle*W,y=.83*H+i*6;
        line(x-12,y+11,x,y,2);line(x,y,x+12,y+11,2);c.globalAlpha*=.65;
      }
    }else if(this.kind===3){
      const gap=6;
      for(let i=0;i<4;i++){
        const x=(i%2)*W/2,y=Math.floor(i/2)*H/2,cx=x+W/4,cy=y+H/4;
        const lit=this.flash===i;
        c.fillStyle=color;c.globalAlpha=lit?1:p.active&&p.inside!==false&&pad(p.x,p.y)===i?.16:.055;
        box(x+gap,y+gap,W/2-2*gap,H/2-2*gap,18);c.globalAlpha=1;
        c.strokeStyle=c.fillStyle=lit?'#fff':color;c.lineWidth=2;
        for(let j=0;j<=i;j++)dot(cx,cy,s*.053+j*5,false);
        c.font='bold 13px monospace';c.textAlign='center';c.fillText(i+1,cx,cy+4);
      }
    }else{
      const buds=playing?this.targets:[.25,.5,.75].map((x,i)=>({x,y:.5+sin(i*2+time)*.14,phase:i}));
      const r=this.radius(s);
      for(const q of buds){
        c.save();c.translate(q.x*W,q.y*H);c.rotate(time*.55+q.phase);
        for(let i=0;i<12;i++){
          c.rotate(tau/12);c.beginPath();c.ellipse(0,r*.47,r*.21,r*.55,0,0,tau);c.stroke();
        }
        dot(0,0,r*.26);c.restore();
      }
    }
    c.fillStyle=c.strokeStyle=color;
    for(const b of this.bursts){
      const age=(this.age-b.time)/.42;c.globalAlpha=1-age;
      for(let i=0;i<16;i++)dot(b.x*W+cos(i*tau/16)*age*65,b.y*H+sin(i*tau/16)*age*65,2.3);
    }
    if(this.shield>0){c.globalAlpha=this.shield*.6;c.fillStyle='#d33958';box(0,0,W,H,20)}
    c.restore();
  }
}
if(typeof module!=='undefined')module.exports=Arcade;
else root.Arcade=Arcade;
})(globalThis);
