function AboutPage(){
  const {FeatureCard}=window.SIQDesignSystem_322a09;
  return <div style={{paddingTop:80}}><section style={{padding:'96px 0',background:'#000'}}><div style={{maxWidth:1280,margin:'0 auto',padding:'0 32px'}}>
    <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:64,alignItems:'start',marginBottom:96}}>
      <div className="siq-enter-x" style={{paddingRight:32}}>
        <h1 style={{font:'700 60px/1.25 var(--font-serif)',margin:'0 0 32px'}}>Resurrecting the <span style={{color:'var(--siq-sand)'}}>Ancient City</span></h1>
        <p style={{font:'400 18px/1.625 var(--font-sans)',color:'var(--siq-gray-300)',margin:'0 0 24px'}}>Our name is inspired by 'The Siq ' the majestic pathway in Petra that begins with a journey through stone and ends with the revelation of the Treasury. At Siq, we believe technology is the modern pathway to miracles. We don’t just build software; we craft digital pathways that transport you from traditional reality to immersive experiences and a future you never imagined.</p>
        <p style={{font:'400 18px/1.625 var(--font-sans)',color:'var(--siq-gray-300)',margin:0}}>We set out to bridge this gap by pioneering a new standard in historical tourism. By blending meticulous archaeological research with cutting-edge Virtual Reality, we've created an immersive narrative that is both historically authentic and deeply moving.</p>
      </div>
      <div style={{position:'relative'}}>
        <div style={{position:'absolute',inset:-16,background:'linear-gradient(to top right,rgba(147,34,7,.2),transparent)',opacity:.5,filter:'blur(40px)',borderRadius:9999}}></div>
        <div style={{position:'relative',borderRadius:24,overflow:'hidden',boxShadow:'var(--shadow-2xl-black)',border:'1px solid rgba(255,255,255,.1)'}}><img src="../../assets/images/siq-story.jpg" style={{width:'100%',display:'block'}}/><div style={{position:'absolute',inset:0,background:'var(--scrim-image)'}}></div></div>
      </div>
    </div>
    <div style={{display:'grid',gridTemplateColumns:'repeat(3,1fr)',gap:32}}>
      <FeatureCard icon="Target" iconSize={40} titleSize={24} padding={40} hover={false} title="Our Mission" description="To preserve and promote Jordan's heritage through innovative digital storytelling."/>
      <FeatureCard icon="Eye" iconSize={40} titleSize={24} padding={40} hover={false} title="Our Vision" description="To be the leading provider of immersive historical experiences in the Middle East."/>
      <FeatureCard icon="Rocket" iconSize={40} titleSize={24} padding={40} hover={false} title="Our Values" description="Innovation, Historical Integrity, and Guest Satisfaction are at the heart of everything we do."/>
    </div>
  </div></section></div>;
}
window.AboutPage=AboutPage;
