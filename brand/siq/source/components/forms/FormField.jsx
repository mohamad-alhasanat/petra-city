import React from 'react';
export function FormField({label,as='input',type='text',name,placeholder,options=[],rows=5,value,onChange,required}){
  const [f,setF]=React.useState(false);
  const st={width:'100%',boxSizing:'border-box',background:'var(--siq-dark)',border:'1px solid '+(f?'var(--siq-red)':'rgba(255,255,255,.1)'),borderRadius:8,padding:'12px 16px',color:'#fff',font:'400 16px/24px var(--font-sans)',outline:'none',transition:'border-color 150ms cubic-bezier(.4,0,.2,1)',resize:'vertical'};
  const p={name,value,onChange,required,placeholder,style:st,onFocus:()=>setF(true),onBlur:()=>setF(false)};
  return <div>
    {label&&<label style={{display:'block',font:'500 14px/20px var(--font-sans)',color:'var(--siq-gray-400)',marginBottom:8}}>{label}</label>}
    {as==='select'?<select {...p}>{options.map(o=><option key={o} value={o}>{o}</option>)}</select>
      :as==='textarea'?<textarea rows={rows} {...p}></textarea>:<input type={type} {...p}/>}
  </div>;
}
