(function(){
  const canvas = document.getElementById('view');
  const ctx = canvas.getContext('2d');
  const $ = id => document.getElementById(id);

  // 3D helpers
  function vec(x,y,z){ return {x,y,z}; }
  function sub(a,b){ return vec(a.x-b.x, a.y-b.y, a.z-b.z); }
  function mul(a,s){ return vec(a.x*s, a.y*s, a.z*s); }
  function dot(a,b){ return a.x*b.x + a.y*b.y + a.z*b.z; }
  function cross(a,b){ return vec(a.y*b.z-a.z*b.y, a.z*b.x-a.x*b.z, a.x*b.y-a.y*b.x); }
  function norm(a){ const l=Math.hypot(a.x,a.y,a.z)||1; return vec(a.x/l,a.y/l,a.z/l); }
  function rotX(p,a){ const c=Math.cos(a), s=Math.sin(a); return vec(p.x, c*p.y - s*p.z, s*p.y + c*p.z); }
  function rotY(p,a){ const c=Math.cos(a), s=Math.sin(a); return vec(c*p.x + s*p.z, p.y, -s*p.x + c*p.z); }
  function project(p, f, d){ const z = p.z + d; const k = f / (z||1e-6); return {x: p.x*k, y: -p.y*k}; }

  function seededRandom(seed){ let h=2166136261>>>0; for(let i=0;i<seed.length;i++){ h^=seed.charCodeAt(i); h=Math.imul(h,16777619);} return ()=>{ h+=0x6D2B79F5; let t=Math.imul(h^h>>>15,1|h); t^=t+Math.imul(t^t>>>7,61|t); return ((t^t>>>14)>>>0)/4294967296; } }

  const state = { defects: [], vFractions: [], hFractions: [], yaw: -0.5, pitch: 0.2, zoom: 1.0 };

  function model(){
    return { L: parseFloat($('len').value), W: parseFloat($('wid').value), T: parseFloat($('thk').value), seed: $('seed').value }
  }

  // Save/Load
  function saveJSON(){
    const data = {...model(), defects: state.defects, vFractions: state.vFractions, hFractions: state.hFractions, yaw: state.yaw, pitch: state.pitch, zoom: state.zoom};
    const a = document.createElement('a');
    a.download = 'xlam-dati.json';
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data,null,2)], {type:'application/json'}));
    a.click(); URL.revokeObjectURL(a.href);
  }
  function loadJSON(obj){
    $('len').value = obj.L; $('wid').value=obj.W; $('thk').value=obj.T; $('seed').value=obj.seed || 'x';
    state.defects = obj.defects || []; state.vFractions = obj.vFractions || []; state.hFractions = obj.hFractions || [];
    state.yaw = obj.yaw ?? -0.5; state.pitch = obj.pitch ?? 0.2; state.zoom = obj.zoom ?? 1.0;
    $('zoom').value = Math.round(state.zoom*100); updateZoomLabel(); draw();
  }

  // Defaults: 3 V equidistanti, 1 H decentrato; nessun difetto
  function ensureDefaults(){
    if(state.vFractions.length===0) state.vFractions = [0.25, 0.50, 0.75];
    if(state.hFractions.length===0) state.hFractions = [0.30];
  }

  function randomizeDefects(){
    const M = model(); const rnd = seededRandom(M.seed || 'x');
    state.defects = []; const nK = Math.round(5 + rnd()*5);
    for(let i=0;i<nK;i++){ const face=Math.floor(rnd()*3), u=0.08+rnd()*0.84, v=0.08+rnd()*0.84, r=0.01+rnd()*0.03; state.defects.push({face,u,v,r}); }
  }

  function draw(){
    const M = model(); ensureDefaults();

    // Canvas
    const dpr = window.devicePixelRatio || 1; canvas.width = Math.round(canvas.clientWidth * dpr); canvas.height = Math.round(canvas.clientHeight * dpr);
    const ctx2d = ctx; ctx2d.setTransform(dpr,0,0,dpr,0,0); ctx2d.clearRect(0,0,canvas.clientWidth, canvas.clientHeight);
    const cx = canvas.clientWidth/2, cy = canvas.clientHeight/2;

    const L=M.L, W=M.W, T=M.T;
    const maxDim = Math.max(L,W,T);
    const baseScale = (Math.min(canvas.clientWidth, canvas.clientHeight) * 0.46) / maxDim;
    const scale = baseScale * state.zoom;

    const yaw = state.yaw, pitch = state.pitch;
    function R(p){ return rotY(rotX({x:p.x*scale, y:p.y*scale, z:p.z*scale}, pitch), yaw); }
    function S(p){ const P = project(R(p), 1200, 1700); return {x:P.x+cx, y:P.y+cy}; }

    // Box
    const V = [
      {x:-L/2,y:-W/2,z:-T/2}, {x:L/2,y:-W/2,z:-T/2}, {x:L/2,y:W/2,z:-T/2}, {x:-L/2,y:W/2,z:-T/2},
      {x:-L/2,y:-W/2,z:T/2},  {x:L/2,y:-W/2,z:T/2},  {x:L/2,y:W/2,z:T/2},  {x:-L/2,y:W/2,z:T/2}
    ];
    const faces = [[4,5,6,7],[0,1,2,3],[0,1,5,4],[3,2,6,7],[1,2,6,5],[0,3,7,4]];

    function faceNormal(ids){
      const a=R(V[ids[0]]), b=R(V[ids[1]]), c=R(V[ids[2]]);
      const u=sub(b,a), v=sub(c,a);
      return norm(cross(u,v));
    }
    const light = norm({x:0.5,y:0.6,z:0.8});

    faces.forEach((ids, idx)=>{
      const n = faceNormal(ids); if(n.z < 0) return;
      const shade = Math.max(0.2, dot(n, light));
      let base = '#f3c234'; if(idx===2) base = '#d3a51a'; if(idx===3) base = '#f6ce59';
      ctx2d.fillStyle = shadeColor(base, (shade-0.7)*45);
      ctx2d.strokeStyle = '#c9d6e6'; ctx2d.lineWidth = 1.2;
      ctx2d.beginPath(); const p0 = S(V[ids[0]]); ctx2d.moveTo(p0.x,p0.y);
      for(let i=1;i<ids.length;i++){ const p=S(V[ids[i]]); ctx2d.lineTo(p.x,p.y); }
      ctx2d.closePath(); ctx2d.fill(); ctx2d.stroke();
    });

    function topPoint(u,v){ return {x:-L/2 + u*L, y:-W/2 + v*W, z:T/2}; }
    function leftSidePoint(u,v){ return {x:-L/2 + u*L, y:-W/2, z:-T/2 + v*T}; }
    function rightSidePoint(u,v){ return {x:-L/2 + u*L, y: W/2, z:-T/2 + v*T}; }

    // Grid top
    ctx2d.strokeStyle = '#e3eaf5'; ctx2d.lineWidth = 1;
    const step = 0.1;
    for(let l=step; l<L; l+=step){ drawLine3D(topPoint(l/L,0), topPoint(l/L,1)); }
    for(let w=step; w<W; w+=step){ drawLine3D(topPoint(0,w/W), topPoint(1,w/W)); }

    // Cuts + labels
    ctx2d.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#1d7dda';
    ctx2d.fillStyle = ctx2d.strokeStyle; ctx2d.lineWidth = 2.0; ctx2d.font = "12px system-ui"; ctx2d.textBaseline='middle';

    state.vFractions.forEach(u=>{
      drawLine3D(topPoint(u,0.02), topPoint(u,0.98));
      const p = S(topPoint(u,0.98)); ctx2d.fillText(`${Math.round(u*L*1000)} mm`, p.x+6, p.y);
      drawLine3D(rightSidePoint(u,1.0), rightSidePoint(u,0.0));
    });
    state.hFractions.forEach(v=>{
      drawLine3D(topPoint(0.02,v), topPoint(0.98,v));
      const p = S(topPoint(0.98,v)); ctx2d.fillText(`${Math.round(v*W*1000)} mm`, p.x, p.y-12);
      drawLine3D(leftSidePoint(0.02,v), leftSidePoint(0.98,v));
    });

    // Defects transparent
    ctx2d.fillStyle = 'rgba(228,67,50,0.45)'; ctx2d.strokeStyle = 'rgba(161,18,18,0.8)'; ctx2d.lineWidth=1.2;
    state.defects.forEach(k=>{
      const P3 = (k.face===0)? topPoint(k.u,k.v) : (k.face===1? leftSidePoint(k.u,k.v) : rightSidePoint(k.u,k.v));
      const p = S(P3);
      const r = Math.max(5, Math.min(18, k.r * (L*90) * state.zoom));
      ctx2d.beginPath(); ctx2d.arc(p.x,p.y,r,0,Math.PI*2); ctx2d.fill(); ctx2d.stroke();
    });

    // Metrics
    const areaLoss = Math.min(0.35, 0.02*state.defects.length + 0.004*(state.vFractions.length+state.hFractions.length));
    $('yield').textContent = ((1-areaLoss)*100).toFixed(1)+'%';
    $('offcuts').textContent = (areaLoss*100).toFixed(1)+'%';
    $('defects').textContent = String(state.defects.length);

    // List defects
    const list = document.getElementById('defectList'); list.innerHTML='';
    state.defects.forEach((k,i)=>{
      const item = document.createElement('label');
      item.innerHTML = `<input type="checkbox" data-idx="${i}"/> Escludi • Difetto #${i+1} — face ${['top','left','right'][k.face]} — u=${(k.u*100).toFixed(1)}% v=${(k.v*100).toFixed(1)}%`;
      list.appendChild(item);
    });

    function drawLine3D(a,b){ const A=S(a), B=S(b); ctx2d.beginPath(); ctx2d.moveTo(A.x,A.y); ctx2d.lineTo(B.x,B.y); ctx2d.stroke(); }
  }

  function clamp(x,a,b){ return Math.max(a, Math.min(b, x)); }

  // Interactions
  let dragging=false, last={x:0,y:0};
  canvas.addEventListener('mousedown', e=>{ dragging=true; last={x:e.clientX,y:e.clientY}; });
  window.addEventListener('mouseup', ()=> dragging=false);
  window.addEventListener('mousemove', e=>{
    if(!dragging) return;
    const dx = e.clientX - last.x, dy = e.clientY - last.y;
    last = {x:e.clientX, y:e.clientY};
    state.yaw += dx * 0.01; state.pitch += dy * 0.01; state.pitch = clamp(state.pitch, -1.2, 1.2); draw();
  });

  function updateZoomLabel(){ document.getElementById('zoomVal').textContent = Math.round(state.zoom*100) + '%'; }
  const zoomSlider = document.getElementById('zoom');
  document.getElementById('zoomIn').addEventListener('click', ()=>{ state.zoom = clamp(state.zoom*1.1, 0.5, 2.0); zoomSlider.value=Math.round(state.zoom*100); updateZoomLabel(); draw(); });
  document.getElementById('zoomOut').addEventListener('click', ()=>{ state.zoom = clamp(state.zoom/1.1, 0.5, 2.0); zoomSlider.value=Math.round(state.zoom*100); updateZoomLabel(); draw(); });
  zoomSlider.addEventListener('input', ()=>{ state.zoom = clamp(parseInt(zoomSlider.value,10)/100, 0.5, 2.0); updateZoomLabel(); draw(); });
  document.getElementById('resetView').addEventListener('click', ()=>{ state.zoom=1.0; state.yaw=-0.5; state.pitch=0.2; zoomSlider.value=100; updateZoomLabel(); draw(); });

  canvas.addEventListener('wheel', e=>{ e.preventDefault(); const d = Math.sign(e.deltaY); state.zoom = clamp(state.zoom * (d<0?1.06:0.94), 0.5, 2.0); zoomSlider.value=Math.round(state.zoom*100); updateZoomLabel(); draw(); }, {passive:false});

  function applyFromUI(){ state.defects=[]; state.vFractions=[]; state.hFractions=[]; draw(); }
  window.addEventListener('resize', draw);
  document.getElementById('apply').addEventListener('click', applyFromUI);
  document.getElementById('randomize').addEventListener('click', ()=>{ randomizeDefects(); draw(); });
  document.getElementById('export').addEventListener('click', saveJSON);
  document.getElementById('importBtn').addEventListener('click', ()=> document.getElementById('importFile').click());
  document.getElementById('importFile').addEventListener('change', e=>{
    const f = e.target.files[0]; if(!f) return;
    const fr = new FileReader(); fr.onload = () => { try{ loadJSON(JSON.parse(fr.result)); } catch(err){ alert('JSON non valido'); } };
    fr.readAsText(f);
  });

  function shadeColor(hex, amt){
    const c = hex.replace('#',''); const num = parseInt(c,16);
    let r = (num>>16)+amt, g = ((num>>8)&0xff)+amt, b = (num&0xff)+amt;
    r=Math.max(0,Math.min(255,r)); g=Math.max(0,Math.min(255,g)); b=Math.max(0,Math.min(255,b));
    return '#'+(r<<16 | g<<8 | b).toString(16).padStart(6,'0');
  }

  updateZoomLabel(); draw();
})();