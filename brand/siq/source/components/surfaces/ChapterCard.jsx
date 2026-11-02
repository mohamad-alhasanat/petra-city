import React from 'react';
import { Badge } from '../feedback/Badge.jsx';
import { Icon } from '../core/Icon.jsx';
export function ChapterCard({image,title,description,capacity,comingSoon=false,onClick}){
  const [h,setH]=React.useState(false);
  return <div onClick={onClick} onMouseEnter={()=>setH(true)} onMouseLeave={()=>setH(false)} style={{position:'relative',overflow:'hidden',borderRadius:16,background:'var(--siq-black)',border:'1px solid rgba(255,255,255,.05)',cursor:onClick?'pointer':'default'}}>
    {comingSoon&&<div style={{position:'absolute',top:16,right:16,zIndex:10}}><Badge>Coming Soon</Badge></div>}
    <div style={{height:192,overflow:'hidden'}}><img src={image} alt={title} style={{width:'100%',height:'100%',objectFit:'cover',display:'block',transform:h?'scale(1.1)':'scale(1)',transition:'transform 500ms cubic-bezier(.4,0,.2,1)'}}/></div>
    <div style={{padding:24}}>
      <h3 style={{font:'700 20px/28px var(--font-serif)',color:'var(--siq-sand)',margin:'0 0 8px'}}>{title}</h3>
      {capacity&&<div style={{display:'flex',alignItems:'center',gap:8,marginBottom:12,color:'rgba(147,34,7,.9)'}}><Icon name="Users" size={16}/><span style={{font:'700 12px/16px var(--font-sans)',textTransform:'uppercase',letterSpacing:'.05em'}}>{capacity}</span></div>}
      <p style={{font:'400 14px/1.625 var(--font-sans)',color:'var(--siq-gray-400)',margin:0}}>{description}</p>
    </div>
  </div>;
}
