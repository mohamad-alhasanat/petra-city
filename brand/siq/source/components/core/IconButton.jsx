import React from 'react';
import { Icon } from './Icon.jsx';
export function IconButton({icon,variant='social',size,onClick,href,label,style}){
  const [h,setH]=React.useState(false);
  const d=variant==='social'?{sz:size||40,is:20,bg:h?'var(--siq-red)':'rgba(255,255,255,.05)',fg:h?'#fff':'var(--siq-gray-400)',sh:'var(--shadow-lg)'}
    :variant==='close'?{sz:size||32,is:20,bg:h?'rgba(255,255,255,.1)':'rgba(255,255,255,.05)',fg:'var(--siq-gray-400)',sh:'none'}
    :{sz:size||48,is:24,bg:h?'rgba(255,255,255,.2)':'rgba(255,255,255,.1)',fg:'#fff',sh:'none'};
  const Tag=href?'a':'button';
  return <Tag href={href} aria-label={label} onClick={onClick} onMouseEnter={()=>setH(true)} onMouseLeave={()=>setH(false)}
    style={{width:d.sz,height:d.sz,borderRadius:9999,border:'none',background:d.bg,color:d.fg,display:'inline-flex',alignItems:'center',justifyContent:'center',cursor:'pointer',boxShadow:d.sh,transition:'all 300ms cubic-bezier(.4,0,.2,1)',padding:0,...style}}>
    <Icon name={icon} size={d.is}/>
  </Tag>;
}
