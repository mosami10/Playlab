/* Five instruments. Raw webcam pixels are used only for the halftone mirror. */
class Effects{
  constructor(note){this.note=note;this.reset()}
  reset(){
    this.path=[];this.last=-1;this.strings=Array(12).fill(-10);this.letterKey='';
    this.word='MOVE';this.dots=[];this.flash=0;this.lastDown=false;
  }
  type(text){this.word=text.trim().slice(0,12).toUpperCase()||'MOVE'}
  draw(i,c,w,h,t,dt,p,second,tone,vid){
    const {sin,cos,PI,min,max,hypot}=Math, tau=PI*2,s=min(w,h);
    const x=p.active?p.x*w:w*(.5+.21*sin(t)),y=p.active?p.y*h:h*(.5+.22*cos(t*1.6));
    const dot=(a,b,r)=>{c.beginPath();c.arc(a,b,r,0,tau);c.fill()};
    c.fillStyle=c.strokeStyle=tone;c.lineWidth=1.4;
    if(i===0){
      const ax=second?second.x*w:w-x,ay=second?second.y*h:h-y;
      for(let j=0;j<88;j++){
        const f=j/87,a=t*.6+f*tau,b=a+(p.down?PI*.33:PI*1.1);
        c.globalAlpha=.23+.69*f;c.beginPath();
        c.moveTo(x+.1*s*cos(a),y+.1*s*sin(a));
        c.bezierCurveTo(w*(.5+cos(a)*.46),h*(.5+.56*sin(2*a)),w*(.5+.41*cos(b)),h*(.5+.51*sin(b)),ax+cos(b)*s*.1,ay+sin(b)*s*.1);
        c.stroke();
      }
      c.globalAlpha=1;dot(x,y,6);dot(ax,ay,6);
    }else if(i===1){
      const key=Math.max(0,Math.min(11,Math.floor(x*12/w)));
      if(p.active&&dt&&(this.last!==key||(!this.lastDown&&p.down))){
        this.strings[key]=t;this.note(196*2**([0,2,4,7,9,12,14,16,19,21,24,26][key]/12),.5+.7*(1-y/h));
      }
      this.last=p.active?key:-1;
      for(let j=0;j<12;j++){
        const X=(j+.5)*w/12,age=t-this.strings[j],amp=Math.exp(-age*3)*w*.035;
        for(let k=-2;k<=2;k++){
          c.globalAlpha=k===0?.9:.22;c.beginPath();
          for(let l=0;l<=60;l++){
            const f=l/60,a=sin(f*PI)*(amp*sin(age*35+f*tau+k*.48)+k*2.5);
            c.lineTo(X+a,h*(.095+f*.81));
          }
          c.stroke();
        }
        c.globalAlpha=1;dot(X,h*.095,3);dot(X,h*.905,3);
        if(j===key)dot(X,y,6+amp*.38);
      }
    }else if(i===2){
      if(this.letterKey!==this.word+w+':'+h){
        const layer=document.createElement('canvas');layer.width=720;layer.height=240;
        const g=layer.getContext('2d');g.textAlign='center';g.textBaseline='middle';g.fillStyle='#000';
        g.font='900 200px Arial,sans-serif';g.fillText(this.word,360,128,688);
        const bitmap=g.getImageData(0,0,720,240).data;
        this.dots=[];this.letterKey=this.word+w+':'+h;
        const scale=min(w/740,h/260);
        for(let j=0;j<240;j+=5)for(let k=0;k<720;k+=5){
          if(bitmap[4*(j*720+k)+3]>110){
            const ox=w/2+(k-360)*scale,oy=h/2+(j-120)*scale;
            this.dots.push({ox,oy,x:ox,y:oy,vx:0,vy:0});
          }
        }
      }
      const burst=p.down&&!this.lastDown;
      for(const q of this.dots){
        const dx=q.x-x,dy=q.y-y,d=hypot(dx,dy)||1;
        const force=burst?7200:Math.max(0,1-d/(s*.27))*330;
        const step=min(.033,dt)*60;
        q.vx=(q.vx+((q.ox-q.x)*.065+dx/d*force*.03)*step)*.79**step;
        q.vy=(q.vy+((q.oy-q.y)*.065+dy/d*force*.03)*step)*.79**step;
        q.x+=q.vx*step;q.y+=q.vy*step;
        dot(q.x,q.y,max(.85,min(w/740,h/260)*2.1));
      }
    }else if(i===3){
      if(dt>0)this.path.push({x,y,t});
      this.path=this.path.filter(q=>t-q.t<1.55).slice(-110);
      c.save();c.translate(w/2,h/2);
      for(let j=0;j<10;j++){
        c.rotate(tau/10);
        this.path.forEach((q,k)=>{
          const a=1-(t-q.t)/1.55;
          c.globalAlpha=a*.84;c.lineWidth=1+a*2;
          const dx=(q.x/w-.5)*s*.72,dy=(q.y/h-.5)*s*.72;
          if(k){const b=this.path[k-1];c.beginPath();c.moveTo((b.x/w-.5)*s*.72,(b.y/h-.5)*s*.72);c.lineTo(dx,dy);c.stroke()}
          if(k%4===0)dot(dx,dy,(p.down?11:4)*a);
        });
      }
      c.restore();
    }else{
      const nx=Math.max(30,Math.round(w/9)),ny=Math.max(18,Math.round(h/9));
      const frame=vid&&vid.readyState>=2;
      let pixels;
      if(frame){
        const grid=this.grid??=document.createElement('canvas');
        if(grid.width!==nx||grid.height!==ny){grid.width=nx;grid.height=ny}
        const g=grid.getContext('2d',{willReadFrequently:true});
        const scale=max(nx/vid.videoWidth,ny/vid.videoHeight),sw=vid.videoWidth*scale,sh=vid.videoHeight*scale;
        g.drawImage(vid,(nx-sw)/2,(ny-sh)/2,sw,sh);
        pixels=g.getImageData(0,0,nx,ny).data;
      }
      for(let j=0;j<ny;j++)for(let k=0;k<nx;k++){
        const a=4*(j*nx+nx-1-k),X=(k+.5)*w/nx,Y=(j+.5)*h/ny,d=hypot(x-X,y-Y);
        const value=frame?1-(pixels[a]+pixels[a+1]*2+pixels[a+2])/1020:.5+.45*sin(d*.054-3*t);
        const r=(p.down?1-value:value)*4.2;
        if(r>.3)dot(X,Y,r);
      }
    }
    this.lastDown=p.down;
  }
}
