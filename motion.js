/* The tube follows a trefoil in 3D. Project and depth-sort each cross-section
   so the near side hides the far side. Each ring has its own local normal. */
(function (root) {
  const {cos, sin, PI, hypot, max, min} = Math;
  const tau=2*PI;
  function rings(time, yaw, pitch, pressure, count=212) {
    const spin=.33+.16*sin(time*.53)+yaw, tilt=.63+.14*cos(.47*time)+pitch;
    const ca=cos(spin), sa=sin(spin), cb=cos(tilt), sb=sin(tilt);
    function curve(t) {
      const r=2.12+.76*cos(3*t+time*.37);
      const x=r*cos(t*2),y=r*sin(t*2),z=1.25*sin(t*3+time*.37);
      const h=x*sa+y*ca;
      return [x*ca-y*sa, h*cb-z*sb, h*sb+z*cb];
    }
    const result=[];
    for(let i=0;i<count;i++){
      const t=tau*i/count,[x,y,z]=curve(t),[a,b,c]=curve(t+.0001);
      const dx=a-x,dy=b-y,dz=c-z,rad=hypot(dx,dy);
      const r=(.63+.115*cos(5*t-time)+.18*pressure)*(1+.053*z);
      const minor=max(.012,Math.abs(dz)/hypot(rad,dz));
      result.push({x:x*(1+.048*z),y:y*(1+.048*z),z,r,minor,angle:Math.atan2(dx,-dy)});
    }
    return result.sort((a,b)=>a.z-b.z);
  }

  // mosamistudio's pinch-and-release stroke model, now resolution independent.
  class Ink {
    constructor(){this.clear()}
    clear(){this.paths=[];this.active=null}
    undo(){this.paths.pop();this.active=null}
    move(x,y,down,tone){
      if(!down){this.active=null;return}
      if(!this.active||this.active.tone!==tone){
        this.active={tone,points:[]};
        this.paths.push(this.active);
        if(this.paths.length>96)this.paths.shift();
      }
      const list=this.active.points, last=list.at(-1);
      if(last && hypot(last.x-x,last.y-y)<.0015)return;
      list.push({x,y});
      if(list.length>=1800)this.active=null;
    }
    draw(ctx,w,h){
      ctx.lineCap='round';ctx.lineJoin='round';
      for(const {points,tone} of this.paths){
        const p=points[0];
        ctx.beginPath();ctx.moveTo(p.x*w,p.y*h);
        ctx.lineTo(p.x*w+.01,p.y*h);
        for(let i=1;i<points.length;i++){
          const a=points[i],b=points[i+1]||a;
          ctx.quadraticCurveTo(a.x*w,a.y*h,(a.x+b.x)*w/2,(a.y+b.y)*h/2);
        }
        ctx.lineWidth=9;ctx.strokeStyle=tone;ctx.stroke();
      }
    }
  }
  function handPoint(points,wasDown,aspect=1){
    if(!points||![4,5,8,17].every(i=>Number.isFinite(points[i]?.x)&&Number.isFinite(points[i]?.y)))return null;
    const dist=(a,b)=>hypot((points[a].x-points[b].x)*aspect,points[a].y-points[b].y);
    return {x:1-points[8].x,y:points[8].y,down:dist(8,4)<max(.001,dist(5,17))*(wasDown?.49:.31)};
  }
  class Sprint {
    constructor(){this.state='idle';this.points=0;this.left=30;this.target=null}
    start(random=Math.random){this.state='playing';this.left=30;this.points=0;this.spawn(random)}
    spawn(random){
      this.target={x:.23+.62*random(),y:.16+.56*random()};
    }
    tick(dt,x,y,w,h,random=Math.random){
      if(this.state!=='playing')return false;
      this.left=max(0,this.left-dt);
      if(this.left<=0){this.state='finished';this.target=null;return false}
      const t=this.target;
      if(hypot((t.x-x)*w,(t.y-y)*h)>this.radius(w,h))return false;
      this.points++;this.spawn(random);
      // Require movement between consecutive hits.
      if(hypot((this.target.x-x)*w,(this.target.y-y)*h)<this.radius(w,h)*2.3)
        this.target.x=x>.54?.23:.85;
      return true;
    }
    radius(w,h){return max(20,min(38,min(w,h)*.06)-this.points*.38)}
  }
  const api={rings,Ink,handPoint,Sprint};
  if(typeof module!=='undefined')module.exports=api;
  else root.Kinetic=api;
})(globalThis);
