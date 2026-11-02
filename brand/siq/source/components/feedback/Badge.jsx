import React from 'react';
export function Badge({children,tone='red'}){
  const t={red:{bg:'var(--siq-red)',fg:'#fff'},sand:{bg:'var(--siq-sand)',fg:'#000'},glass:{bg:'rgba(255,255,255,.05)',fg:'var(--siq-gray-300)'}}[tone]||{};
  return <span style={{display:'inline-flex',alignItems:'center',padding:'4px 12px',borderRadius:9999,font:'700 12px/16px var(--font-sans)',textTransform:'uppercase',letterSpacing:'.05em',background:t.bg,color:t.fg,boxShadow:tone==='red'?'var(--shadow-lg)':'none'}}>{children}</span>;
}
