function GamesPage(){
  const {FilterChip,SearchInput,GameCard,Modal,Button,Icon}=window.SIQDesignSystem_322a09;
  const games=window.SIQ_GAMES||[];
  const [q,setQ]=React.useState('');const [cats,setCats]=React.useState([]);const [sel,setSel]=React.useState(null);
  const has=(g,c)=>{const t=g.tags.map(x=>x.toLowerCase()),m=(g.playerModes||[]).map(x=>x.toLowerCase());
    if(c==='Single-player')return t.some(x=>x.includes('single'));if(c==='Multiplayer')return t.some(x=>x.includes('multiplayer')||x.includes('co-op')||x.includes('pvp'));
    if(c==='MR')return t.some(x=>x==='mixed reality'||x==='mr');return m.some(x=>x.includes(c.toLowerCase()));};
  const list=games.filter(g=>(g.title+g.developer).toLowerCase().includes(q.toLowerCase())&&cats.every(c=>has(g,c)));
  const tog=c=>c==='All'?setCats([]):setCats(p=>p.includes(c)?p.filter(x=>x!==c):[...p,c]);
  return <div style={{paddingTop:112,paddingBottom:80,background:'#000',minHeight:'100vh'}}><div style={{maxWidth:1280,margin:'0 auto',padding:'0 32px'}}>
    <div style={{textAlign:'center',maxWidth:768,margin:'0 auto 48px'}}><h1 style={{font:'400 48px/1 var(--font-serif)',textTransform:'uppercase',letterSpacing:'.05em',margin:'0 0 24px'}}>VR Games <span style={{color:'var(--siq-sand)'}}>Platform</span></h1><p style={{font:'400 18px/28px var(--font-sans)',color:'var(--siq-gray-300)',margin:0}}>Explore our curated collection of immersive virtual reality experiences. Search, filter, and discover your next great adventure.</p></div>
    <div style={{display:'flex',flexWrap:'wrap',justifyContent:'center',gap:8,marginBottom:32}}>{['All','Single-player','Multiplayer','MR','Sitting','Standing','Room Scale'].map(c=><FilterChip key={c} label={c} selected={c==='All'?cats.length===0:cats.includes(c)} onClick={()=>tog(c)}/>)}</div>
    <div style={{maxWidth:672,margin:'0 auto 40px',padding:16}}><SearchInput value={q} onChange={e=>setQ(e.target.value)}/></div>
    <div style={{display:'grid',gridTemplateColumns:'repeat(4,minmax(0,1fr))',gap:24}}>
      {list.length?list.map(g=><GameCard key={g.title} title={g.title} developer={g.developer} image={g.heroImage} rating={g.rating} tags={g.tags} platforms={g.platforms} onClick={()=>setSel(g)}/>)
        :<div style={{gridColumn:'1/-1',padding:'80px 0',textAlign:'center'}}><p style={{font:'400 18px var(--font-sans)',color:'var(--siq-gray-400)'}}>No games found matching your search criteria.</p><Button variant="link" onClick={()=>{setQ('');setCats([]);}}>Clear search</Button></div>}
    </div>
    <div style={{marginTop:64,display:'flex',justifyContent:'center'}}><Button variant="glow" size="lg">Explore More Games</Button></div>
  </div>
  <Modal open={!!sel} onClose={()=>setSel(null)}>{sel&&<div style={{display:'flex'}}>
    <div style={{width:'60%',padding:32}}>
      <div onClick={()=>setSel(null)} style={{display:'flex',alignItems:'center',gap:8,color:'var(--siq-gray-400)',marginBottom:16,cursor:'pointer'}}><Icon name="ArrowLeft" size={20}/>Back to Discover</div>
      <div style={{borderRadius:12,overflow:'hidden',background:'#000',border:'1px solid rgba(255,255,255,.1)',marginBottom:16}}><img src={sel.heroImage} style={{width:'100%',display:'block',objectFit:'contain'}}/></div>
      <div style={{display:'grid',gridTemplateColumns:'repeat(3,1fr)',gap:12}}>{(sel.screenshots||[]).slice(0,3).map(s=><div key={s} style={{aspectRatio:'16/9',borderRadius:8,overflow:'hidden',background:'#000',border:'1px solid rgba(255,255,255,.1)'}}><img src={s} style={{width:'100%',height:'100%',objectFit:'contain'}}/></div>)}</div>
    </div>
    <div style={{width:'40%',padding:32}}>
      <h2 style={{font:'700 36px/40px var(--font-sans)',margin:'0 0 8px'}}>{sel.title}</h2><p style={{font:'400 18px/28px var(--font-sans)',color:'var(--siq-gray-400)',margin:'0 0 24px'}}>{sel.developer}</p>
      <div style={{display:'inline-flex',alignItems:'center',gap:6,background:'var(--siq-rating-bg)',color:'var(--siq-rating)',border:'1px solid var(--siq-rating-border)',padding:'6px 12px',borderRadius:9999,font:'500 14px/20px var(--font-sans)',marginBottom:32}}><Icon name="Star" size={16} fill="currentColor"/>{sel.rating}</div>
      <div style={{background:'rgba(255,255,255,.05)',border:'1px solid rgba(255,255,255,.1)',borderRadius:12,padding:20,marginBottom:24,display:'flex',flexDirection:'column',gap:24}}>
        <div style={{display:'flex',gap:12}}><Icon name="Users" size={20} color="var(--siq-gray-400)"/><div><p style={{font:'400 14px/20px var(--font-sans)',color:'var(--siq-gray-400)',margin:'0 0 4px'}}>Player Modes</p><p style={{font:'400 14px/1.625 var(--font-sans)',margin:0}}>{(sel.playerModes||[]).join(', ')||'Not specified'}</p></div></div>
        {sel.releaseDate&&<div style={{display:'flex',gap:12}}><Icon name="Calendar" size={20} color="var(--siq-gray-400)"/><div><p style={{font:'400 14px/20px var(--font-sans)',color:'var(--siq-gray-400)',margin:'0 0 4px'}}>Release Date</p><p style={{font:'400 14px/20px var(--font-sans)',margin:0}}>{sel.releaseDate}</p></div></div>}
      </div>
      <h3 style={{font:'700 18px/28px var(--font-sans)',margin:'0 0 16px'}}>Tags & Categories</h3>
      <div style={{display:'flex',flexWrap:'wrap',gap:8}}>{sel.tags.map(t=><span key={t} style={{border:'1px solid rgba(255,255,255,.1)',background:'rgba(255,255,255,.05)',color:'var(--siq-gray-300)',font:'400 14px/20px var(--font-sans)',padding:'6px 12px',borderRadius:4}}>{t}</span>)}</div>
    </div>
  </div>}</Modal>
  </div>;
}
window.GamesPage=GamesPage;
