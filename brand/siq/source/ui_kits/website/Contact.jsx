function ContactPage(){
  const {ContactInfoCard,GlassCard,FormField,Button,Alert}=window.SIQDesignSystem_322a09;
  const [st,setSt]=React.useState('idle');
  const submit=e=>{e.preventDefault();setSt('sending');setTimeout(()=>{setSt('success');e.target.reset();},900);};
  return <div style={{paddingTop:80}}><section style={{padding:'96px 0',background:'#000'}}><div style={{maxWidth:1280,margin:'0 auto',padding:'0 32px'}}>
    <div style={{textAlign:'center',marginBottom:64}}><h1 style={{font:'700 60px/1.25 var(--font-serif)',margin:'0 0 24px'}}>Get in <span style={{color:'var(--siq-red)'}}>Touch</span></h1><p style={{font:'400 20px/28px var(--font-sans)',color:'var(--siq-gray-400)',margin:0}}>Have questions or want to book a group session? We're here to help.</p></div>
    <div style={{display:'grid',gridTemplateColumns:'1fr 2fr',gap:48}}>
      <div style={{display:'flex',flexDirection:'column',gap:32}}><ContactInfoCard icon="Phone" title="Call Us" value="+962779988644"/><ContactInfoCard icon="Mail" title="Email Us" value="info@siqexperiance.com"/><ContactInfoCard icon="MapPin" title="Visit Us" value="Museum Area, Petra, Jordan"/></div>
      <GlassCard padding={40}><form onSubmit={submit} style={{display:'flex',flexDirection:'column',gap:24}}>
        {st==='success'&&<Alert>Your message has been sent successfully! We'll get back to you soon.</Alert>}
        <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:24}}><FormField label="Full Name" name="name" placeholder="John Doe" required/><FormField label="Email Address" type="email" name="email" placeholder="john@example.com" required/></div>
        <FormField label="Subject" as="select" options={['General Inquiry','Group Booking','B2B Partnership','Feedback']}/>
        <FormField label="Message" as="textarea" placeholder="How can we help you?" required/>
        <Button type="submit" fullWidth icon={st==='sending'?null:'Send'} disabled={st==='sending'}>{st==='sending'?'Sending...':'Send Message'}</Button>
      </form></GlassCard>
    </div>
  </div></section></div>;
}
window.ContactPage=ContactPage;
