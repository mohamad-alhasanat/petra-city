import React from 'react';
import { Icon } from './Icon.jsx';
const V={
  primary:{bg:'var(--siq-red)',bgH:'rgba(147,34,7,.9)',fg:'#fff',sh:'none',shH:'none'},
  secondary:{bg:'var(--siq-sand)',bgH:'rgba(250,197,110,.9)',fg:'#000',sh:'none',shH:'none'},
  glow:{bg:'var(--siq-sand)',bgH:'#fff',fg:'#000',sh:'var(--glow-sand)',shH:'var(--glow-sand-hover)'},
  link:{bg:'transparent',bgH:'transparent',fg:'var(--siq-sand)',fgH:'#fff',sh:'none',shH:'none'}
};
const S={sm:{p:'8px 24px',fs:14,lh:'20px'},md:{p:'12px 24px',fs:16,lh:'24px'},lg:{p:'16px 32px',fs:18,lh:'28px'}};
export function Button({variant='primary',size='md',icon,iconLeft,fullWidth=false,disabled=false,children,onClick,type='button',href,style}){
  const [h,setH]=React.useState(false);
  const v=V[variant]||V.primary,s=S[size]||S.md,hov=h&&!disabled;
  const scale=variant==='primary'||variant==='secondary';
  const st={display:fullWidth?'flex':'inline-flex',width:fullWidth?'100%':undefined,alignItems:'center',justifyContent:'center',gap:8,
    padding:variant==='link'?0:s.p,borderRadius:9999,border:'none',cursor:disabled?'not-allowed':'pointer',opacity:disabled?.7:1,
    background:hov?v.bgH:v.bg,color:hov&&v.fgH?v.fgH:v.fg,boxShadow:hov?v.shH:v.sh,
    font:(variant==='glow'?700:500)+' '+s.fs+'px/'+s.lh+' var(--font-sans)',textDecoration:'none',
    transform:hov&&scale?'scale(1.05)':'scale(1)',transition:'all 300ms cubic-bezier(.4,0,.2,1)',...style};
  const Tag=href?'a':'button';
  const isz=size==='sm'?16:20;
  return <Tag href={href} type={href?undefined:type} disabled={disabled} onClick={onClick} style={st} onMouseEnter={()=>setH(true)} onMouseLeave={()=>setH(false)}>
    {iconLeft&&<Icon name={iconLeft} size={isz}/>}{children}{icon&&<Icon name={icon} size={isz}/>}
  </Tag>;
}
