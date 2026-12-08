import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, Heart, MapPin, Menu, Plus, Search, ShoppingBag, UserRound, X } from 'lucide-react';

export const money = value => new Intl.NumberFormat('en-IN', {
  style: 'currency', currency: 'INR', maximumFractionDigits: 0
}).format(value);

function Brand() {
  return <span className="mill-brand">
    <span>Bhai Miyan Chakki<small>Flour &amp; oil mill</small></span></span>;
}

export function Masthead({user, view, go, count, saved, shop}) {
  const [menu, setMenu] = useState(false);
  const [atTop, setAtTop] = useState(true);
  const home = view === 'home';
  useEffect(() => {
    if (!home) return;
    const sync = () => setAtTop(window.scrollY < 24);
    sync();
    window.addEventListener('scroll', sync, {passive:true});
    return () => window.removeEventListener('scroll', sync);
  }, [home]);
  const visit = page => {setMenu(false); go(page);};
  const browse = category => {setMenu(false); shop(category);};
  const destinations = [['The pantry','shop'], ['Our mill','story'], ['Offers','offers']];
  return <>
    <a className="skip" href="#store-content">Skip to content</a>
    {!home && <div className="store-strip"><span>Sample storefront</span><i aria-hidden="true">/</i>Demo orders only</div>}
    <header className="masthead" data-over-hero={home} data-clear={home && atTop && !menu}>
      <button className="brand-link" aria-label="Bhai Miyan Chakki home" onClick={()=>visit('home')}><Brand/></button>
      <nav className="desktop-nav" aria-label="Main navigation">{destinations.map(([label,page])=>
        <button key={page} aria-current={view===page?'page':undefined} onClick={()=>page==='shop'?browse('All'):visit(page)}>{label}</button>)}</nav>
      <div className="tools">
        <button className="account-entry" onClick={()=>visit(user?'account':'signin')}><UserRound size={16} aria-hidden="true"/>{user?'Account':'Sign in'}</button>
        <button className="tool wishlist-tool" aria-label={`Wishlist, ${saved} saved`} onClick={()=>visit('wishlist')}><Heart/>{saved>0&&<i className="saved-dot"/>}</button>
        <button className="basket" onClick={()=>visit('cart')}><ShoppingBag size={16}/> Bag <span key={count}>{count}</span></button>
        <button className="tool menu-toggle" aria-label={menu?'Close menu':'Open menu'} aria-expanded={menu} aria-controls="mobile-nav" onClick={()=>setMenu(!menu)}>{menu?<X/>:<Menu/>}</button>
      </div>
      {menu&&<nav id="mobile-nav" className="mobile-nav" aria-label="Mobile navigation">
        <button onClick={()=>browse('All')}>All products</button><button onClick={()=>browse('Flours')}>Flours</button><button onClick={()=>browse('Oils')}>Oils</button>
        <button onClick={()=>visit('story')}>Our mill</button><button onClick={()=>visit('offers')}>Offers</button><button onClick={()=>visit('wishlist')}>Wishlist</button><button onClick={()=>visit(user?'account':'signin')}>{user?'My account':'Sign in'}</button>
      </nav>}
    </header>
  </>;
}

export function PantryCard({product, open, saved, toggle, add}) {
  const {name, category, unit, price, image} = product;
  const [added, setAdded] = useState(false);
  const feedbackTimer = useRef();
  useEffect(() => () => clearTimeout(feedbackTimer.current), []);
  function quickAdd() {
    add(product);
    setAdded(true);
    clearTimeout(feedbackTimer.current);
    feedbackTimer.current = setTimeout(() => setAdded(false), 1500);
  }
  return <article className="pantry-card">
    <div className="pantry-picture">
      <button className="photo-link" onClick={()=>open(product)} tabIndex={-1} aria-label={`View ${name}`}><img src={image} alt="" width="508" height="508" loading="lazy"/></button>
      <button className="save" aria-label={`Save ${name}`} aria-pressed={saved} onClick={()=>toggle(product.id)}><Heart size={17} fill={saved?'currentColor':'none'}/></button>
    </div>
    <div className="card-meta">{category} <span>·</span> {unit}</div>
    <h3><button onClick={()=>open(product)}>{name}</button></h3>
    <div className="card-end"><strong>{money(price)}</strong><button className="quick-add" data-added={added} aria-label={`Add ${name} to bag`} onClick={quickAdd}>{added?<Check size={15}/>:<Plus size={15}/>} {added?'Added':'Add'}</button></div>
  </article>;
}

function Delivery() {
  const [pin, setPin] = useState('');
  const [message, setMessage] = useState('');
  function check(event) {
    event.preventDefault();
    setMessage(/^\d{6}$/.test(pin) ? 'This pincode is available for demo checkout.' : 'Enter a six-digit pincode.');
  }
  return <section className="delivery-panel"><div><p className="kicker"><MapPin size={15}/> Delivery</p><h2>Check your pincode.</h2></div>
    <form onSubmit={check}><label htmlFor="delivery-pin">Try a pincode for demo delivery</label><div className="pin-field">
      <input id="delivery-pin" inputMode="numeric" autoComplete="postal-code" placeholder="6-digit pincode" maxLength={6} value={pin} onChange={e=>{setPin(e.target.value.replace(/\D/g,''));setMessage('');}}/>
      <button>Check <ArrowRight size={16}/></button></div><small role="status">{message}</small></form></section>;
}

function WheatFilm({still}) {
  const [failed, setFailed] = useState(false);
  return <figure className="still-life film-frame" aria-label="Golden wheat moving in the breeze">
    {still || failed
      ? <img src="/pantry/wheat-breeze.jpg" alt="Sunlit heads of ripe wheat"/>
      : <video src="/pantry/wheat-breeze.mp4" poster="/pantry/wheat-breeze.jpg"
          autoPlay muted loop playsInline controls={false} disablePictureInPicture
          preload="auto" width="1280" height="720" aria-hidden="true"
          onError={() => setFailed(true)}/>}
  </figure>;
}

function FeatureSpread({shop, still}) {
  return <section className="mill-hero" aria-labelledby="mill-headline">
    <WheatFilm still={still}/>
    <div className="hero-story">
        <p className="kicker"><span className="gold-rule"/> The mill pantry</p>
        <h1 id="mill-headline"><span>From the mill,</span><em>to your table.</em></h1>
        <p className="intro">Stoneground flours and pressed oils for everyday Indian cooking.</p>
        <button className="gold-button" onClick={()=>shop('All')}>Shop the pantry <ArrowRight size={18}/></button>
    </div>
    <div className="hero-foot">
      <div aria-label="Browse by category"><button onClick={()=>shop('Flours')}>Stoneground flours <ArrowRight size={15}/></button>
        <button onClick={()=>shop('Oils')}>Pressed oils <ArrowRight size={15}/></button></div>
      <small>Demo storefront</small>
    </div>
  </section>;
}

export function Landing({shop, cards, still}) {
  const page = useRef(null);
  useEffect(() => {
    if (!('IntersectionObserver' in window)) return;
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add('in-view');
        observer.unobserve(entry.target);
      }
    }, {threshold:0.08});
    page.current.querySelectorAll('.section-head, .pantry-card, .delivery-panel').forEach(node=>observer.observe(node));
    return () => observer.disconnect();
  }, []);
  return <main ref={page}>
    <FeatureSpread shop={shop} still={still}/>
    <section className="shelf"><div className="section-head"><div><p className="kicker"><span className="gold-rule"/> The pantry</p><h2>Everyday essentials</h2></div><button className="underlink" onClick={()=>shop('All')}>View all products <ArrowRight size={17}/></button></div><div className="shelf-grid">{cards}</div></section>
    <Delivery/>
  </main>;
}

export function Catalogue({category, setCategory, products, card}) {
  const [query,setQuery]=useState('');
  const matches=products.filter(p=>(category==='All'||p.category===category)&&p.name.toLowerCase().includes(query.trim().toLowerCase()));
  return <main className="catalogue shelf"><p className="kicker"><span className="gold-rule"/> Shop</p>
    <h1>The pantry</h1><p className="catalogue-intro">Explore sample flours and oils by ingredient, weight and price.</p>
    <div className="filter-row"><div className="tabs" style={{'--tab':['All','Flours','Oils'].indexOf(category)}} aria-label="Product category">{['All','Flours','Oils'].map(value=><button key={value} aria-pressed={category===value} onClick={()=>setCategory(value)}>{value==='All'?'All products':value}</button>)}</div>
      <label className="search-field"><Search size={17}/><input type="search" aria-label="Search products" placeholder="Search products" value={query} onChange={e=>setQuery(e.target.value)}/></label></div>
    <p className="results" aria-live="polite">{matches.length} {matches.length===1?'product':'products'}</p>
    {matches.length?<div className="shelf-grid">{matches.map(card)}</div>:<div className="empty"><h2>No matching products</h2><button className="secondary" onClick={()=>{setQuery('');setCategory('All');}}>Clear filters</button></div>}
  </main>;
}
