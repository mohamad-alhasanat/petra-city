import React from 'react';
import { Icon } from '../core/Icon.jsx';
export function CheckList({items=[],icon='CheckCircle2'}){
  return <ul style={{listStyle:'none',padding:0,margin:0,display:'flex',flexDirection:'column',gap:16}}>
    {items.map((t,i)=><li key={i} style={{display:'flex',alignItems:'center',gap:12,color:'var(--siq-gray-400)',font:'400 16px/24px var(--font-sans)'}}><Icon name={icon} size={20} color="var(--siq-red)"/>{t}</li>)}
  </ul>;
}
