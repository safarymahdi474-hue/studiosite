'use client';
import {useEffect} from 'react';

// Pointer-aware depth: background parallax, a spotlight that follows the cursor on glass surfaces,
// gentle 3D tilt on cards, and a flag for browsers that can render the SVG "lens" refraction.
const FX='.panel,.stat,.feature,.idea,.employer,.library,.row,.auth-card';
const TILT='.stat,.feature,.idea,.employer,.library';

export default function SpatialFX(){
  useEffect(()=>{
    const root=document.documentElement;
    if(/Chrome\//.test(navigator.userAgent)&&!/OPR\//.test(navigator.userAgent))root.classList.add('lens');
    const calm=matchMedia('(prefers-reduced-motion: reduce)').matches||!matchMedia('(hover: hover) and (pointer: fine)').matches;
    if(calm)return;
    let raf=0;
    const onMove=(e:PointerEvent)=>{
      if(raf)return;
      raf=requestAnimationFrame(()=>{
        raf=0;
        root.style.setProperty('--px',String((e.clientX/innerWidth-.5)*2));
        root.style.setProperty('--py',String((e.clientY/innerHeight-.5)*2));
        const el=(e.target as Element|null)?.closest?.(FX) as HTMLElement|null;
        if(!el)return;
        const r=el.getBoundingClientRect();
        el.style.setProperty('--mx',(e.clientX-r.left)+'px');
        el.style.setProperty('--my',(e.clientY-r.top)+'px');
        if(el.matches(TILT)){
          el.style.setProperty('--rx',(((e.clientY-r.top)/r.height-.5)*-9).toFixed(2)+'deg');
          el.style.setProperty('--ry',(((e.clientX-r.left)/r.width-.5)*9).toFixed(2)+'deg');
        }
      });
    };
    const onOut=(e:PointerEvent)=>{
      const el=(e.target as Element|null)?.closest?.(FX) as HTMLElement|null;
      if(!el||el.contains(e.relatedTarget as Node|null))return;
      ['--rx','--ry','--mx','--my'].forEach(p=>el.style.removeProperty(p));
    };
    addEventListener('pointermove',onMove,{passive:true});
    document.addEventListener('pointerout',onOut);
    return()=>{removeEventListener('pointermove',onMove);document.removeEventListener('pointerout',onOut);if(raf)cancelAnimationFrame(raf)};
  },[]);
  return null;
}
