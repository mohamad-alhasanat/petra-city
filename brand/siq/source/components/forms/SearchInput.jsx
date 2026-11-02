import React from 'react';
import { Icon } from '../core/Icon.jsx';
export function SearchInput({value,onChange,placeholder='Search by game or developer...'}){
  const [f,setF]=React.useState(false);
  return <div style={{position:'relative',width:'100%'}}>
    <div style={{position:'absolute',left:12,top:'50%',transform:'translateY(-50%)',color:'var(--siq-gray-400)'}}><Icon name="Search" size={20}/></div>
    <input value={value} onChange={onChange} placeholder={placeholder} onFocus={()=>setF(true)} onBlur={()=>setF(false)}
      style={{width:'100%',boxSizing:'border-box',background:'#000',border:'1px solid '+(f?'rgba(250,197,110,.5)':'rgba(255,255,255,.1)'),borderRadius:8,padding:'16px 16px 16px 48px',color:'#fff',font:'400 16px/24px var(--font-sans)',outline:'none',boxShadow:'var(--shadow-lg)',transition:'border-color 150ms'}}/>
  </div>;
}
