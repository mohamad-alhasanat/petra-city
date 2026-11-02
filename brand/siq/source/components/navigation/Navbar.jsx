import React from 'react';
import { Button } from '../core/Button.jsx';
const DEF=['Home','Services','Partners','About','Games','Contact'];
export function Navbar({links=DEF,active='Home',onNavigate,logoSrc='assets/logo-siq-experience.png',ctaLabel='Book Now',onCta,position='fixed'}){
  const [h,setH]=React.useState(null);
  return <nav style={{position,top:0,left:0,width:'100%',zIndex:50,background:'rgba(0,0,0,.8)',backdropFilter:'blur(16px)',WebkitBackdropFilter:'blur(16px)',borderBottom:'1px solid rgba(255,255,255,.1)'}}>
    <div style={{maxWidth:1280,margin:'0 auto',padding:'0 32px',height:112,display:'flex',alignItems:'center',justifyContent:'space-between'}}>
      <a onClick={()=>onNavigate&&onNavigate('Home')} style={{cursor:'pointer',display:'flex'}}><img src={logoSrc} alt="SIQ" style={{width:150,height:150,objectFit:'contain'}}/></a>
      <div style={{display:'flex',alignItems:'center',gap:32}}>
        {links.map(l=><a key={l} onClick={()=>onNavigate&&onNavigate(l)} onMouseEnter={()=>setH(l)} onMouseLeave={()=>setH(null)} style={{padding:'8px 12px',borderRadius:6,font:'500 14px/20px var(--font-sans)',cursor:'pointer',color:active===l||h===l?'var(--siq-sand)':'var(--siq-gray-300)',transition:'color 150ms'}}>{l}</a>)}
        <Button size="sm" onClick={onCta}>{ctaLabel}</Button>
      </div>
    </div>
  </nav>;
}
