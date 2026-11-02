import React from 'react';
export function StatBlock({value,label}){
  return <div style={{textAlign:'center'}}>
    <div style={{font:'700 36px/40px var(--font-sans)',color:'var(--siq-red)',marginBottom:8}}>{value}</div>
    <div style={{font:'400 12px/16px var(--font-sans)',color:'var(--siq-gray-400)',textTransform:'uppercase',letterSpacing:'.1em'}}>{label}</div>
  </div>;
}
