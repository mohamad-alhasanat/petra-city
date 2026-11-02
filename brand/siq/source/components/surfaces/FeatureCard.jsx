import React from 'react';
import { GlassCard } from './GlassCard.jsx';
import { Icon } from '../core/Icon.jsx';
export function FeatureCard({icon,title,description,iconSize=32,titleSize=20,padding=32,align='center',hover=true,children}){
  return <GlassCard padding={padding} hover={hover} align={align}>
    <div style={{display:'flex',justifyContent:align==='center'?'center':'flex-start',marginBottom:24}}><Icon name={icon} size={iconSize} color="var(--siq-red)"/></div>
    <h3 style={{font:'700 '+titleSize+'px/1.4 var(--font-serif)',color:'var(--siq-sand)',margin:'0 0 16px'}}>{title}</h3>
    {description&&<p style={{font:'400 16px/24px var(--font-sans)',color:'var(--siq-gray-400)',margin:0}}>{description}</p>}
    {children}
  </GlassCard>;
}
