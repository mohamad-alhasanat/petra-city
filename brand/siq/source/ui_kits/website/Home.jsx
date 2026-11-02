function HomePage({go}){
  const {Button,FeatureCard,StatBlock}=window.SIQDesignSystem_322a09;
  const W={maxWidth:1280,margin:'0 auto',padding:'0 32px'};
  return <div style={{paddingTop:80}}>
    <section style={{position:'relative',height:'90vh',minHeight:640,display:'flex',alignItems:'center',overflow:'hidden'}}>
      <div style={{position:'absolute',inset:0}}><img src="../../assets/images/hero-petra.jpg" style={{width:'100%',height:'100%',objectFit:'cover'}}/><div style={{position:'absolute',inset:0,background:'var(--scrim-hero)'}}></div></div>
      <div style={{...W,position:'relative',width:'100%',boxSizing:'border-box'}}><div className="siq-enter-x" style={{maxWidth:672}}>
        <h1 style={{font:'700 72px/1.25 var(--font-serif)',margin:'0 0 24px'}}>Relive the <span style={{color:'var(--siq-sand)'}}>Nabataean</span> Legacy</h1>
        <p style={{font:'400 20px/1.625 var(--font-sans)',color:'var(--siq-gray-300)',margin:'0 0 32px'}}>Step back in time with Jordan's most exclusive VR cinematic experience.</p>
        <div style={{display:'flex',gap:16}}><Button icon="ArrowRight" onClick={()=>go('Services')}>Start Experience</Button><Button variant="secondary" onClick={()=>go('About')}>Learn More</Button></div>
      </div></div>
    </section>
    <section style={{padding:'96px 0',background:'#000'}}><div style={W}>
      <div style={{textAlign:'center',marginBottom:64}}><h2 style={{font:'700 36px/40px var(--font-serif)',margin:'0 0 16px'}}>Why Choose SIQ Experience?</h2><p style={{color:'var(--siq-gray-400)',maxWidth:672,margin:'0 auto'}}>We combine historical accuracy with the latest VR technology to provide an unforgettable journey.</p></div>
      <div style={{display:'grid',gridTemplateColumns:'repeat(3,1fr)',gap:32}}>
        <FeatureCard icon="History" title="Historical Accuracy" description="Every detail of the ancient water systems and daily Nabataean life is meticulously researched."/>
        <FeatureCard icon="Play" title="Cinematic VR" description="High-quality visual storytelling using Meta Quest 3S technology for total immersion."/>
        <FeatureCard icon="ShieldCheck" title="Safe & Clean" description="Strict sterilization protocols for all equipment after every single use."/>
      </div></div></section>
    <section style={{padding:'80px 0',background:'var(--siq-dark)'}}><div style={{...W,display:'grid',gridTemplateColumns:'repeat(4,1fr)',gap:32}}>
      <StatBlock value="2000+" label="Years of History"/><StatBlock value="8K" label="VR Resolution"/><StatBlock value="100%" label="Immersive"/><StatBlock value="Top" label="Rated Activity"/>
    </div></section>
    <section style={{padding:'96px 0',position:'relative',overflow:'hidden'}}>
      <div style={{position:'absolute',inset:0}}><img src="https://images.unsplash.com/photo-1501232060322-aa873e6cff20?auto=format&fit=crop&q=80&w=2000" style={{width:'100%',height:'100%',objectFit:'cover',opacity:.3}}/><div style={{position:'absolute',inset:0,background:'var(--scrim-cta)'}}></div></div>
      <div style={{position:'relative',maxWidth:896,margin:'0 auto',padding:'0 16px',textAlign:'center'}}>
        <h2 style={{font:'700 48px/1.25 var(--font-serif)',margin:'0 0 32px'}}>Ready to witness the hidden wonders of Petra?</h2>
        <p style={{font:'400 20px/28px var(--font-sans)',color:'var(--siq-gray-300)',margin:'0 0 40px'}}>Join us for an edutainment experience that bridges the gap between history and technology.</p>
        <Button onClick={()=>go('Contact')}>Book Your Session Now</Button>
      </div>
    </section>
  </div>;
}
window.HomePage=HomePage;
