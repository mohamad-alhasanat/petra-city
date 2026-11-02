import React from 'react';
export function FilterChip({label,selected=false,onClick}){
  const [h,setH]=React.useState(false);
  return <button onClick={onClick} onMouseEnter={()=>setH(true)} onMouseLeave={()=>setH(false)} style={{padding:'10px 24px',borderRadius:9999,font:'500 14px/20px var(--font-sans)',cursor:'pointer',transition:'all 300ms cubic-bezier(.4,0,.2,1)',
    background:selected?'var(--siq-sand)':h?'rgba(255,255,255,.1)':'rgba(255,255,255,.05)',color:selected?'#000':h?'#fff':'var(--siq-gray-400)',
    border:selected?'1px solid transparent':'1px solid rgba(255,255,255,.05)',boxShadow:selected?'var(--glow-sand-sm)':'none'}}>{label}</button>;
}
