import React from 'react';
import { Icon } from '../core/Icon.jsx';
export function GameCard({title,developer,image,rating,tags=[],platforms=[],onClick}){
  const [h,setH]=React.useState(false);
  const tag={font:'400 10px/15px var(--font-sans)',textTransform:'uppercase',letterSpacing:'.05em',background:'rgba(255,255,255,.05)',color:'var(--siq-gray-300)',padding:'4px 8px',borderRadius:2};
  return <div onClick={onClick} onMouseEnter={()=>setH(true)} onMouseLeave={()=>setH(false)} style={{background:'var(--siq-dark)',borderRadius:12,overflow:'hidden',border:'1px solid '+(h?'rgba(250,197,110,.5)':'rgba(255,255,255,.05)'),transition:'all 300ms cubic-bezier(.4,0,.2,1)',cursor:'pointer',display:'flex',flexDirection:'column'}}>
    <div style={{position:'relative',height:192,overflow:'hidden',background:'#000',display:'flex',alignItems:'center',justifyContent:'center'}}>
      {image&&<img src={image} alt={title} style={{maxWidth:'100%',maxHeight:'100%',objectFit:'contain',transform:h?'scale(1.05)':'scale(1)',transition:'transform 500ms cubic-bezier(.4,0,.2,1)'}}/>}
      {rating&&<div style={{position:'absolute',top:8,right:8,background:'rgba(0,0,0,.8)',backdropFilter:'blur(4px)',padding:'4px 8px',borderRadius:4,font:'600 12px/16px var(--font-sans)',color:'var(--siq-sand)',display:'flex',alignItems:'center',gap:4}}><Icon name="Star" size={12} fill="currentColor"/>{String(rating).split(' ')[0]}</div>}
    </div>
    <div style={{padding:20,display:'flex',flexDirection:'column',flexGrow:1}}>
      <h3 style={{font:'400 20px/28px var(--font-serif)',color:'#fff',margin:'0 0 4px',whiteSpace:'nowrap',overflow:'hidden',textOverflow:'ellipsis'}}>{title}</h3>
      <p style={{font:'400 14px/20px var(--font-sans)',color:'var(--siq-gray-400)',margin:'0 0 16px'}}>{developer}</p>
      <div style={{display:'flex',flexWrap:'wrap',gap:8,marginBottom:16}}>{tags.slice(0,3).map(t=><span key={t} style={tag}>{t}</span>)}{tags.length>3&&<span style={{...tag,color:'var(--siq-gray-400)'}}>+{tags.length-3}</span>}</div>
      <div style={{marginTop:'auto',paddingTop:16,borderTop:'1px solid rgba(255,255,255,.05)',font:'400 12px/16px var(--font-sans)',color:'rgba(250,197,110,.7)'}}>{platforms.slice(0,2).join(', ')}{platforms.length>2?' ...':''}</div>
    </div>
  </div>;
}
