import React from 'react';
import { GlassCard } from './GlassCard.jsx';
import { Icon } from '../core/Icon.jsx';
export function ContactInfoCard({icon,title,value}){
  return <GlassCard padding={32}><div style={{display:'flex',alignItems:'center',gap:16}}>
    <div style={{padding:12,background:'rgba(147,34,7,.2)',borderRadius:8,display:'flex'}}><Icon name={icon} size={24} color="var(--siq-red)"/></div>
    <div><h3 style={{font:'700 16px/24px var(--font-sans)',color:'var(--siq-sand)',margin:0}}>{title}</h3><p style={{font:'400 16px/24px var(--font-sans)',color:'var(--siq-gray-400)',margin:0}}>{value}</p></div>
  </div></GlassCard>;
}
