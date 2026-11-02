function ServicesPage({go}){
  const {Button,Icon,GlassCard,ChapterCard}=window.SIQDesignSystem_322a09;
  const W={maxWidth:1280,margin:'0 auto',padding:'0 32px'};
  const items=[['Film','Exclusive Content','A custom-made cinematic production that tells the other side of the story history.'],['Cuboid','3D Immersion','Experience the architectural wonders in 3d depth .'],['Cpu','Latest Tech','Powered by Meta Quest 3S for crystal clear visuals and smooth performance.'],['MonitorPlay','High Quality','8K resolution 3d Cinematic Video.']];
  return <div style={{paddingTop:80}}>
    <section style={{padding:'96px 0',background:'#000'}}><div style={{...W,display:'grid',gridTemplateColumns:'1fr 1fr',gap:64,alignItems:'center'}}>
      <div className="siq-enter-x">
        <h1 style={{font:'700 60px/1.25 var(--font-serif)',margin:'0 0 32px'}}>1.The <span style={{color:'var(--siq-red)'}}>siq experience</span></h1>
        <p style={{font:'400 18px/1.625 var(--font-sans)',color:'var(--siq-gray-300)',margin:'0 0 24px'}}>it's not just a movie; it's a time machine. Using the latest Meta Quest 3S headsets, we transport you back to the golden age of the history.</p>
        <div style={{display:'flex',flexDirection:'column',gap:24}}>{items.map(([i,t,d])=><div key={t} style={{display:'flex',gap:16}}><div style={{marginTop:4}}><Icon name={i} color="var(--siq-sand)"/></div><div><h3 style={{font:'700 20px/28px var(--font-sans)',margin:'0 0 4px'}}>{t}</h3><p style={{color:'var(--siq-gray-400)',margin:0}}>{d}</p></div></div>)}</div>
      </div>
      <div style={{position:'relative'}}>
        <div style={{aspectRatio:'1',borderRadius:16,overflow:'hidden',border:'4px solid rgba(147,34,7,.2)'}}><img src="../../assets/images/vr-show.jpg" style={{width:'100%',height:'100%',objectFit:'cover'}}/></div>
        <div style={{position:'absolute',bottom:-24,right:-24,maxWidth:320}}><GlassCard padding={24}><div style={{display:'flex',alignItems:'center',gap:12,marginBottom:8}}><Icon name="HeartPulse" color="var(--siq-red)"/><span style={{fontWeight:700}}>Hygiene First</span></div><p style={{font:'400 14px/20px var(--font-sans)',color:'var(--siq-gray-400)',margin:0}}>We use medical-grade sterilization for every headset after every use. Your safety is our priority.</p></GlassCard></div>
      </div>
    </div></section>
    <section style={{padding:'96px 0',background:'var(--siq-dark)'}}><div style={W}>
      <div style={{textAlign:'center',marginBottom:64}}><h2 style={{font:'700 36px/40px var(--font-serif)',margin:'0 0 16px'}}>What You'll Witness</h2><p style={{color:'var(--siq-gray-400)',margin:0}}>A glimpse into the chapters of our VR experience</p></div>
      <div style={{display:'grid',gridTemplateColumns:'repeat(3,1fr)',gap:32}}>
        <ChapterCard image="../../assets/images/daily-life.jpeg" title="Nabataeans Daily Life" capacity="1 - 5 Persons per session" description="Experience how the ancient city functioned in 106 AD. Watch trade caravans navigate the desert and observe artisans crafting everyday pottery."/>
        <ChapterCard image="../../assets/images/water-system.jpeg" title="The Water System" comingSoon description="Discover how the Nabataeans mastered the desert by engineering complex channels and cisterns."/>
        <ChapterCard image="../../assets/images/architecture.jpeg" title="The Architecture" comingSoon description="See the Treasury and the Monastery being carved directly into the rose-red sandstone."/>
      </div></div></section>
    <section style={{padding:'96px 0',background:'#000',borderTop:'1px solid rgba(255,255,255,.1)'}}><div style={W}><div style={{maxWidth:672}}>
      <h2 style={{font:'700 60px/1.25 var(--font-serif)',margin:'0 0 32px'}}>2. <span style={{color:'var(--siq-red)'}}>Custom</span> VR Productions</h2>
      <p style={{font:'400 18px/1.625 var(--font-sans)',color:'var(--siq-gray-300)',margin:'0 0 32px'}}>we offer virtual reality production services tailored to your specific needs. Our team specializes in creating fully immersive <strong>360° and 180° cinematic presentations</strong>, bringing your unique vision to life with cutting-edge VR technology.</p>
      <Button onClick={()=>go('Contact')}>Contact Us</Button>
    </div></div></section>
  </div>;
}
window.ServicesPage=ServicesPage;
