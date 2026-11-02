import React from 'react';
import { IconButton } from '../core/IconButton.jsx';
export function Modal({open=true,onClose,maxWidth=1024,children}){
  if(!open)return null;
  return <div style={{position:'fixed',inset:0,zIndex:50,display:'flex',alignItems:'center',justifyContent:'center',padding:24}}>
    <div onClick={onClose} style={{position:'absolute',inset:0,background:'rgba(0,0,0,.8)',backdropFilter:'blur(4px)'}}></div>
    <div style={{position:'relative',width:'100%',maxWidth,maxHeight:'90vh',overflow:'auto',background:'var(--siq-modal)',border:'1px solid rgba(255,255,255,.1)',borderRadius:16,boxShadow:'var(--shadow-2xl)'}}>
      {onClose&&<div style={{position:'absolute',top:16,right:16,zIndex:2}}><IconButton icon="X" variant="close" onClick={onClose} label="Close"/></div>}
      {children}
    </div>
  </div>;
}
