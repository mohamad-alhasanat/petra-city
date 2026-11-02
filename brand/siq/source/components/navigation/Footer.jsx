import React from 'react';
import { Icon } from '../core/Icon.jsx';
import { IconButton } from '../core/IconButton.jsx';
const QL=['Home','Services','For Partners','Games','About Us'];
export function Footer({logoSrc='assets/logo-siq-experience.png',blurb='Pioneering the future of historical tourism. We blend cutting-edge virtual reality with meticulous archaeological research to resurrect the ancient Nabataean civilization of Petra.',links=QL,onNavigate,location='Petra, Jordan',phone='+962779988644',email='info@siqexperiance.com',company='Siq Experience'}){
  const [h,setH]=React.useState(null);
  const hd={font:'700 16px/24px var(--font-serif)',color:'var(--siq-sand)',margin:'0 0 24px'};
  const li={display:'flex',alignItems:'center',gap:12,color:'var(--siq-gray-400)',font:'400 16px/24px var(--font-sans)'};
  return <footer style={{background:'var(--siq-dark)',borderTop:'1px solid rgba(255,255,255,.1)',padding:'64px 0 32px'}}>
    <div style={{maxWidth:1280,margin:'0 auto',padding:'0 32px'}}>
      <div style={{display:'grid',gridTemplateColumns:'2fr 1fr 1fr',gap:48,marginBottom:48}}>
        <div style={{paddingRight:48}}>
          <img src={logoSrc} alt={company} style={{width:150,height:150,objectFit:'contain',margin:'0 0 -50px -20px',display:'block'}}/>
          <p style={{color:'var(--siq-gray-400)',maxWidth:448,font:'400 14px/1.625 var(--font-sans)',margin:'24px 0 0'}}>{blurb}</p>
          <div style={{display:'flex',gap:16,marginTop:32}}><IconButton icon="Facebook" label="Facebook"/><IconButton icon="Instagram" label="Instagram"/></div>
        </div>
        <div><h4 style={hd}>Quick Links</h4><ul style={{listStyle:'none',padding:0,margin:0,display:'flex',flexDirection:'column',gap:16}}>
          {links.map(l=><li key={l}><a onClick={()=>onNavigate&&onNavigate(l)} onMouseEnter={()=>setH(l)} onMouseLeave={()=>setH(null)} style={{color:h===l?'#fff':'var(--siq-gray-400)',cursor:'pointer',transition:'color 150ms'}}>{l}</a></li>)}</ul></div>
        <div><h4 style={hd}>Contact</h4><ul style={{listStyle:'none',padding:0,margin:0,display:'flex',flexDirection:'column',gap:16}}>
          <li style={li}><Icon name="MapPin" size={20} color="var(--siq-red)"/>{location}</li>
          <li style={li}><Icon name="Phone" size={20} color="var(--siq-red)"/>{phone}</li>
          <li style={li}><Icon name="Mail" size={20} color="var(--siq-red)"/>{email}</li></ul></div>
      </div>
      <div style={{borderTop:'1px solid rgba(255,255,255,.05)',paddingTop:32,textAlign:'center',color:'var(--siq-gray-500)',font:'400 14px/20px var(--font-sans)'}}>© {new Date().getFullYear()} {company}. All rights reserved.</div>
    </div>
  </footer>;
}
