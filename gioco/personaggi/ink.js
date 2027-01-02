// SETTEH™ © 2026 Giuseppe e Antonino Daidone. Tutti i diritti riservati: vedi LICENSE.
// Penna a inchiostro: linee a spessore variabile, tratteggi e arti con contorno unico.
export const MAX_FAN=7;
export const K='#17130f', W='#fffdf6', G='#8fb573';
export function pen(id, seed=1){
  let a=seed*7919>>>0, n=0; const out=[], defs=[];
  const r=()=>{a=(a+0x6D2B79F5)>>>0;let t=a;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return((t^(t>>>14))>>>0)/4294967296};
  const f=v=>v.toFixed(1);
  function sample(p,closed,step=8){ const o=[],N=p.length,L=closed?N:N-1;
    const at=i=>closed?p[(i+N)%N]:p[Math.max(0,Math.min(N-1,i))];
    for(let i=0;i<L;i++){const [A,B,C,D]=[at(i-1),at(i),at(i+1),at(i+2)];
      const m=Math.max(3,Math.ceil(Math.hypot(C[0]-B[0],C[1]-B[1])/step));
      for(let k=0;k<m;k++){const t=k/m,t2=t*t,t3=t2*t;o.push([0,1].map(d=>.5*(2*B[d]+(C[d]-A[d])*t+(2*A[d]-5*B[d]+4*C[d]-D[d])*t2+(3*B[d]-A[d]-3*C[d]+D[d])*t3)))}}
    if(!closed)o.push(p[N-1]); return o; }
  const d=(p,z=true)=>'M'+p.map(q=>f(q[0])+' '+f(q[1])).join('L')+(z?'Z':'');
  // linea che nasce e muore sottile
  function ink(p,w=2.6,c=K,taper=.25){ const s=sample(p,false,5),N=s.length,L=[],R=[];
    s.forEach((q,i)=>{const u=s[Math.max(0,i-1)],v=s[Math.min(N-1,i+1)];let x=v[0]-u[0],y=v[1]-u[1];const l=Math.hypot(x,y)||1;x/=l;y/=l;
      const t=i/(N-1),h=w/2*(taper+(1-taper)*Math.pow(Math.sin(Math.PI*Math.min(1,Math.max(0,t))),.55))*(.88+r()*.24);
      L.push([q[0]-y*h,q[1]+x*h]);R.push([q[0]+y*h,q[1]-x*h])});
    out.push(`<path d="${d([...L,...R.reverse()])}" fill="${c}"/>`); }
  // sagoma piena con contorno di spessore irregolare; restituisce i punti
  function blob(p,{fill=W,w=2.8,line=K}={}){ const s=sample(p,true,6),N=s.length,ph=r()*6;
    out.push(`<path d="${d(s)}" fill="${fill}"/>`);
    if(w){const O=[],I=[];s.forEach((q,i)=>{const u=s[(i-1+N)%N],v=s[(i+1)%N];let x=v[0]-u[0],y=v[1]-u[1];const l=Math.hypot(x,y)||1;x/=l;y/=l;
      const h=w/2*(1+.38*Math.sin(i/N*12.566+ph)+(r()-.5)*.2);O.push([q[0]-y*h,q[1]+x*h]);I.push([q[0]+y*h,q[1]-x*h])});
      out.push(`<path fill-rule="evenodd" d="${d(O)}${d(I)}" fill="${line}"/>`);}
    return s; }
  // tratteggio: tratti a mano dentro la sagoma, limitati alla zona
  function hatch(shape,zone,ang,gap,{c=K,w=1.3,len=26,skip=.06}={}){ const i=`${id}h${n++}`;
    defs.push(`<clipPath id="${i}"><path d="${d(shape)}"/></clipPath>`);
    let g='',[x0,y0,x1,y1]=zone;const cx=(x0+x1)/2,cy=(y0+y1)/2,R=Math.hypot(x1-x0,y1-y0)/2,ca=Math.cos(ang),sa=Math.sin(ang);
    for(let v=-R;v<R;v+=gap){ let u=-R+r()*len; while(u<R){const l=len*(.6+r()*.8),um=u+l/2,px=cx+um*ca-v*sa,py=cy+um*sa+v*ca;
      if(px>x0&&px<x1&&py>y0&&py<y1&&r()>skip){const b=(r()-.5)*2.4,A=[cx+u*ca-v*sa,cy+u*sa+v*ca],B=[cx+(u+l)*ca-v*sa,cy+(u+l)*sa+v*ca],M=[(A[0]+B[0])/2-sa*b,(A[1]+B[1])/2+ca*b],h=w/2*(.7+r()*.6);
        g+=`M${f(A[0])} ${f(A[1])}Q${f(M[0]-sa*h)} ${f(M[1]+ca*h)} ${f(B[0])} ${f(B[1])}Q${f(M[0]+sa*h)} ${f(M[1]-ca*h)} ${f(A[0])} ${f(A[1])}Z`;}
      u+=l+2+r()*4;} }
    out.push(`<g clip-path="url(#${i})"><path d="${g}" fill="${c}"/></g>`); }
  const cloth=(shape,zone,o={})=>{hatch(shape,zone,.9,5.2,{c:W,w:1,len:15,skip:.12,...o});hatch(shape,zone,-.7,6.4,{c:W,w:.9,len:13,skip:.25,...o});};
  // arti uniti: prima tutti i contorni, poi tutti i riempimenti
  function limbs(list,{fill=W,line=K,w=2.6}={}){ const one=([p,t],c,e)=>`<path d="${d(sample(p,false,4),false)}" fill="none" stroke="${c}" stroke-width="${f(t+e)}" stroke-linecap="round" stroke-linejoin="round"/>`;
    out.push(list.map(l=>one(l,line,w*2)).join('')+list.map(l=>one(l,fill,0)).join('')); }
  // ventaglio di carte coperte, con il perno in basso
  function fan(x,y,rot,n){ for(let i=0;i<n;i++)out.push(`<g transform="translate(${x} ${y}) rotate(${f(rot+(i-(n-1)/2)*Math.min(17,78/n))})"><rect x="-17" y="-74" width="34" height="50" rx="4" fill="${W}" stroke="${K}" stroke-width="2.6"/><rect x="-12.5" y="-69.5" width="25" height="41" rx="2" fill="${K}"/><text transform="translate(0 -49) rotate(-90)" y="4.6" text-anchor="middle" textLength="34" lengthAdjust="spacingAndGlyphs" font-size="13" font-weight="800" fill="${W}">AZIONE</text></g>`); }
  const dot=(x,y,q=2.4,c=K)=>out.push(`<ellipse cx="${x}" cy="${y}" rx="${q}" ry="${q*1.15}" fill="${c}"/>`);
  // mano: palmo + dita, in coordinate locali; m=[x,y,scala,rotazione gradi,specchio]
  function hand(m,parts,creases=[],o){ const [x,y,s=1,rot=0,fl=1]=m,c=Math.cos(rot*Math.PI/180),q=Math.sin(rot*Math.PI/180);
    const T=([u,v])=>[x+s*(fl*u*c-v*q),y+s*(fl*u*q+v*c)];
    limbs(parts.map(([p,t])=>[p.map(T),t*s]),o); creases.forEach(p=>ink(p.map(T),1.8*Math.max(.8,s))); return T; }
  function note(x,y,rot,s=1){ const c=Math.cos(rot),q=Math.sin(rot),T=([u,v])=>[x+s*(u*c-v*q),y+s*(u*q+v*c)];
    blob([[-23,-10],[-22,-11],[0,-14],[22,-10],[23,-9],[24,10],[23,11],[2,8],[-21,12],[-22,11]].map(T),{fill:G,w:2});
    ink([[-17,-7],[0,-9.5],[18,-6]].map(T),1.1); ink([[-16,8],[0,5],[18,7]].map(T),1.1);
    ink([[-5,-4],[5,-4.5],[0,4]].map(T),1.8); }
  // parte mobile: le animazioni in personaggi.css la muovono per nome. `hidden`: si vede solo in certi umori.
  const part=(name,draw,hidden)=>{out.push(`<g class="p-${name}"${hidden?' display="none"':''}>`);draw();out.push('</g>');};
  return {part,fan,sample,ink,blob,hatch,cloth,limbs,hand,note,dot,r,out,defs,
    raw:t=>out.push(t), svg:(box='0 0 280 290')=>`<svg viewBox="${box}" xmlns="http://www.w3.org/2000/svg"><defs>${defs.join('')}</defs>${out.join('')}</svg>`};
}
// Pose delle mani: dita verso l'alto (y negativo), palmo a zero
export const HANDS={
  fist:[[[[[-7,0],[8,0]],19],[[[-9,-8],[-9,-3]],9],[[[-1,-10],[-1,-4]],9],[[[7,-9],[7,-3]],9],[[[13,-6],[13,0]],8],[[[-14,4],[-4,3]],9]],[[[-5,-12],[-5,-4]],[[3,-13],[3,-4]],[[10,-11],[10,-3]],[[-13,-1],[-3,-2],[0,3]]]],
  open:[[[[[-4,0],[5,2]],20],[[[-7,-6],[-13,-26]],7.5],[[[-1,-8],[-2,-31]],7.5],[[[5,-7],[9,-28]],7.5],[[[10,-3],[19,-19]],7],[[[-9,3],[-23,-5]],8]],[[[-5,4],[2,-1],[8,3]]]],
  rub:[[[[[0,5],[0,-5]],19],[[[-6,-7],[-6.5,-25]],7.5],[[[0,-8],[0,-30]],7.5],[[[6,-7],[6.5,-26]],7.5],[[[-6,3],[-14,-9]],7.5]],[[[-3,-10],[-3.3,-24]],[[3,-10],[3.3,-24]],[[-6,-3],[-3,2]]]],
  point:[[[[[-5,0],[7,1]],19],[[[-7,-6],[-10,-31]],8],[[[1,-9],[2,-4]],9],[[[8,-8],[8,-2]],9],[[[14,-4],[13,1]],8],[[[-12,4],[2,1]],8]],[[[4,-12],[4,-4]],[[11,-10],[11,-2]],[[-4,-3],[3,-3],[5,3]]]],
  pinch:[[[[[-3,2],[8,4]],19],[[[-6,-4],[-9,-15],[-3,-23]],8],[[[-10,3],[-13,-9],[-5,-20]],8],[[[3,-6],[8,-21],[4,-28]],7.5],[[[10,-3],[18,-16],[16,-24]],7],[[[14,2],[25,-8]],6.5]],[[[-2,-3],[2,0]],[[6,-4],[8,-1]]]],
};
