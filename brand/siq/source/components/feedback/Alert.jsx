import React from 'react';
import { Icon } from '../core/Icon.jsx';
export function Alert({tone='success',children}){
  const k=tone==='error'?'error':'success';
  return <div style={{padding:16,background:'var(--siq-'+k+'-bg)',border:'1px solid var(--siq-'+k+'-border)',borderRadius:8,display:'flex',alignItems:'center',gap:12,color:'var(--siq-'+k+')',font:'400 16px/24px var(--font-sans)'}}>
    <Icon name={k==='error'?'AlertCircle':'CheckCircle2'} size={20}/><p style={{margin:0}}>{children}</p></div>;
}
