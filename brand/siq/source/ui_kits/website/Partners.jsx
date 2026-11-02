function PartnersPage(){
  const {FeatureCard,CheckList,Icon}=window.SIQDesignSystem_322a09;
  return <div style={{paddingTop:80}}><section style={{padding:'96px 0',background:'#000'}}><div style={{maxWidth:1280,margin:'0 auto',padding:'0 32px'}}>
    <div style={{textAlign:'center',marginBottom:80}}><h1 style={{font:'700 60px/1.25 var(--font-serif)',margin:'0 0 24px'}}>B2B Partnerships</h1><p style={{font:'400 20px/28px var(--font-sans)',color:'var(--siq-gray-400)',maxWidth:768,margin:'0 auto'}}>Elevate your guest experience and stand out in the competitive tourism market of Jordan.</p></div>
    <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:48,marginBottom:96}}>
      <FeatureCard icon="Building2" iconSize={48} titleSize={30} padding={40} align="left" hover={false} title="For Hotels & Resorts"><p style={{color:'var(--siq-gray-300)',lineHeight:1.625,margin:'8px 0 32px'}}>Offer your guests a unique, high-value activity directly within your premises. The Siq Experience adds a layer of "Edutainment" that guests will remember and share.</p><CheckList items={['Revenue sharing models','On-site installation options','Exclusive guest packages','Full operational support']}/></FeatureCard>
      <FeatureCard icon="TrendingUp" iconSize={48} titleSize={30} padding={40} align="left" hover={false} title="For Travel Agencies"><p style={{color:'var(--siq-gray-300)',lineHeight:1.625,margin:'8px 0 32px'}}>Enhance your tour itineraries with a modern twist. Help your clients visualize the history before they walk the Siq.</p><CheckList items={['Wholesale ticket pricing','Group booking management','Marketing materials provided','Priority scheduling']}/></FeatureCard>
    </div>
    <div style={{background:'var(--siq-dark)',borderRadius:24,padding:48,textAlign:'center',border:'1px solid rgba(255,255,255,.1)'}}>
      <div style={{display:'flex',justifyContent:'center',marginBottom:32}}><Icon name="Award" size={64} color="var(--siq-sand)"/></div>
      <h2 style={{font:'700 30px/36px var(--font-serif)',margin:'0 0 24px'}}>Join Our Growing Network</h2>
      <p style={{color:'var(--siq-gray-400)',maxWidth:672,margin:'0 auto 40px'}}>We are currently partnering with top-tier hotels and international agencies to bring this experience to every visitor in Petra.</p>
      <div style={{display:'flex',flexWrap:'wrap',justifyContent:'center',gap:32,opacity:.5}}>{['PDTRA','Jordan Tourism Board','Luxury Resorts','Global Tours'].map(n=><div key={n} style={{font:'700 24px/32px var(--font-serif)'}}>{n}</div>)}</div>
    </div>
  </div></section></div>;
}
window.PartnersPage=PartnersPage;
