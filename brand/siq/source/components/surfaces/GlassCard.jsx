import React from 'react';
export function GlassCard({padding=32,hover=false,radius=16,align,children,style}){
  const [h,setH]=React.useState(false);
  return <div onMouseEnter={()=>setH(true)} onMouseLeave={()=>setH(false)} style={{background:hover&&h?'rgba(255,255,255,.1)':'rgba(255,255,255,.05)',backdropFilter:'blur(12px)',WebkitBackdropFilter:'blur(12px)',border:'1px solid rgba(255,255,255,.1)',borderRadius:radius,padding,textAlign:align,transition:'background-color 150ms cubic-bezier(.4,0,.2,1)',boxSizing:'border-box',...style}}>{children}</div>;
}
