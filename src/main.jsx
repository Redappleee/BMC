import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/dm-sans/wght.css';
import '@fontsource/instrument-serif/latin-400.css';
import '@fontsource/instrument-serif/latin-400-italic.css';
import './styles.css';
import './refined.css';
import './motion.css';
import { Masthead, Landing, Catalogue, PantryCard, money as INR } from './Storefront';

import { products, packPrice } from './catalogue.mjs';
import { Checkout } from './Checkout';

const Product=({selected,add,setView})=>{const p=selected||products[0], [variant,setVariant]=useState(p.unit); return <main className="page detail"><button className="back" onClick={()=>setView('shop')}>← Back to shop</button><div className="detail-grid"><div className="detail-image"><img src={p.image} alt={p.name}/></div><section><p className="eyebrow">{p.category} · {p.tags[0]}</p><h1>{p.name}</h1><p className="detail-note">{p.note}. </p><p className="price">{INR(packPrice(p,variant))} <small>Sample price</small></p><fieldset><legend>Choose a size</legend><div className="variants">{[p.unit, p.category==='Oils'?'2 L':'5 kg'].map(v=><button key={v} aria-pressed={variant===v} className={variant===v?'chosen':''} onClick={()=>setVariant(v)}>{v}</button>)}</div></fieldset><button className="primary wide" onClick={()=>add(p,variant)}>Add to bag · {INR(packPrice(p,variant))}</button></section></div></main>};
function App(){
 const [motion, setMotion] = useState(() => localStorage.getItem('bmc-motion') || (localStorage.getItem('bmc-reduce-motion') === 'true' ? 'reduced' : 'system'));
 const toastTimer = useRef();
 useEffect(() => {
   const system = window.matchMedia('(prefers-reduced-motion: reduce)');
   const sync = () => {
     document.documentElement.dataset.motion = motion === 'system' ? (system.matches ? 'reduced' : 'full') : motion;
   };
   sync();
   system.addEventListener('change', sync);
   localStorage.setItem('bmc-motion', motion);
   return () => system.removeEventListener('change', sync);
 }, [motion]);
 useEffect(() => () => clearTimeout(toastTimer.current), []);
 const [view,setView]=useState('home'), [cart,setCart]=useState(()=>JSON.parse(localStorage.getItem('bmc-cart')||'[]')), [wish,setWish]=useState(()=>JSON.parse(localStorage.getItem('bmc-wish')||'[]')), [category,setCategory]=useState('All'), [selected,setSelected]=useState(null), [toast,setToast]=useState(''), [order,setOrder]=useState(()=>JSON.parse(localStorage.getItem('bmc-last-order')||'null')), [admin,setAdmin]=useState(false);
 useEffect(()=>localStorage.setItem('bmc-cart',JSON.stringify(cart)),[cart]); useEffect(()=>localStorage.setItem('bmc-wish',JSON.stringify(wish)),[wish]);
 useEffect(()=>{if(order) localStorage.setItem('bmc-last-order',JSON.stringify(order));},[order]);
 const count=cart.reduce((n,x)=>n+x.qty,0); const subtotal=cart.reduce((n,x)=>n+x.qty*(x.unitPrice||products.find(p=>p.id===x.id).price),0);
 const flash = message => {
   clearTimeout(toastTimer.current);
   setToast(message);
   toastTimer.current = setTimeout(() => setToast(''), 2600);
 };
 const add=(p,variant=p.unit)=>{const unitPrice=packPrice(p,variant);setCart(c=>{const exists=c.find(x=>x.id===p.id&&x.variant===variant); return exists?c.map(x=>x===exists?{...x,qty:x.qty+1}:x):[...c,{id:p.id,variant,unitPrice,qty:1}]});flash(`${p.name} added to your basket`)};
 const adjust=(id,variant,delta)=>setCart(c=>c.map(x=>x.id===id&&x.variant===variant?{...x,qty:x.qty+delta}:x).filter(x=>x.qty>0));
 const toggleWish=id=>setWish(w=>w.includes(id)?w.filter(x=>x!==id):[...w,id]);
 const Cart=()=> <main className="page cart-page"><h1>Your bag <small>{count} item{count!==1?'s':''}</small></h1>{!cart.length?<div className="empty"><h2>Your bag is waiting.</h2><button className="primary" onClick={()=>setView('shop')}>Browse the pantry</button></div>:<div className="cart-layout"><section>{cart.map(x=>{const p=products.find(p=>p.id===x.id);return <article className="cart-line" key={`${x.id}-${x.variant}`}><img src={p.image} alt=""/><div><p className="eyebrow">{p.category}</p><h3>{p.name}</h3><p>{x.variant}</p><div className="stepper"><button onClick={()=>adjust(x.id,x.variant,-1)}>−</button><span>{x.qty}</span><button onClick={()=>adjust(x.id,x.variant,1)}>+</button></div></div><strong>{INR((x.unitPrice||p.price)*x.qty)}</strong></article>})}</section><aside className="summary"><h2>Order summary</h2><p><span>Subtotal</span><span>{INR(subtotal)}</span></p><p><span>Delivery</span><span>{subtotal>=499?'Free':'Calculated at checkout'}</span></p><hr/><p className="total"><span>Total</span><span>{INR(subtotal)}</span></p><button className="primary wide" onClick={()=>setView('checkout')}>Proceed to checkout →</button><small>Payments are demo-only. No money will be collected.</small></aside></div>}</main>;
 const Account=()=> <main className="page account"><p className="eyebrow">MY ACCOUNT</p><h1>Hello there.</h1><p>This demo account is saved only in your browser. Sign-in, address and order APIs should be connected before launch.</p><div className="account-grid"><button onClick={()=>setView('orders')}><b>◷</b><span>Orders</span><small>Track your deliveries</small></button><button onClick={()=>setView('addresses')}><b>⌂</b><span>Addresses</span><small>Manage saved places</small></button><button onClick={()=>setView('wishlist')}><b>♡</b><span>Wishlist</span><small>{wish.length} saved product{wish.length!==1?'s':''}</small></button><button onClick={()=>setAdmin(!admin)}><b>⚙</b><span>Admin</span><small>Demo management view</small></button></div>{admin&&<section className="admin"><p className="eyebrow">DEMO ADMIN</p><h2>Pantry operations</h2><div><article><b>{products.length}</b><span>Products</span></article><article><b>18</b><span>Units in demo stock</span></article><article><b>{order?1:0}</b><span>New demo orders</span></article></div><button className="secondary" onClick={()=>flash('Admin editing requires an authenticated server connection.')}>Manage inventory</button></section>}</main>;
 const Simple=({type})=>{const isWish=type==='wishlist'; const list=isWish?products.filter(p=>wish.includes(p.id)):[]; return <main className="page simple"><button className="back" onClick={()=>setView('account')}>← Account</button><p className="eyebrow">MY ACCOUNT</p><h1>{isWish?'Saved for later':type==='orders'?'Orders':'Your addresses'}</h1>{isWish?(list.length?<div className="product-grid">{list.map(card)}</div>:<div className="empty"><p>No saved staples yet.</p><button className="primary" onClick={()=>setView('shop')}>Explore products</button></div>):type==='orders'&&order?<article className="order-card"><p className="eyebrow">ORDER {order.number}</p><h2>Order received</h2><p>Demo order · {INR(order.total)} · We’ll show delivery tracking here after the fulfilment integration is connected.</p></article>:<div className="empty"><p>{type==='orders'?'Your first order will appear here.':'No saved addresses in this browser yet.'}</p><button className="primary" onClick={()=>setView(type==='orders'?'shop':'account')}>{type==='orders'?'Start shopping':'Add an address at checkout'}</button></div>}</main>};
 const Confirmation=()=> <main className="page confirmation"><div><p className="check">✓</p><p className="eyebrow">ORDER RECEIVED</p><h1>Thank you for<br/><em>choosing well.</em></h1><p>Your demo order <b>{order?.number}</b> is confirmed. {order?.paymentId ? <>NextPay verified your {INR(order.total)} test payment. Reference <code>{order.paymentId}</code>.</> : <>You chose cash on delivery.</>} No real money was collected.</p><button className="primary" onClick={()=>setView('orders')}>View order status</button></div></main>;
 const Story=()=> <main className="page story"><p className="eyebrow">OUR POINT OF VIEW</p><h1>Food begins<br/>with <em>care.</em></h1><p className="lead">Bhai Miyan Chakki is a mill business. Explore its sample pantry of flours and oils for everyday Indian cooking.</p><button className="primary" onClick={()=>setView('shop')}>Explore the pantry</button></main>;
 const Offers=()=> <main className="page offers"><p className="eyebrow">OFFERS</p><h1>A little extra for<br/><em>the everyday table.</em></h1><article><p>DEMO OFFER</p><h2>Welcome to the pantry</h2><p><b>WELCOME10</b> is a preview of a future offer. Demo orders use the displayed sample prices.</p></article></main>;
 useEffect(()=>{window.scrollTo(0,0);},[view]);
 const shop=value=>{setCategory(value);setView('shop');};
 const open=p=>{setSelected(p);setView('product');};
 const card=p=><PantryCard key={p.id} product={p} open={open} saved={wish.includes(p.id)} toggle={toggleWish} add={add}/>;
 let content={home:<Landing still={motion==='reduced'} shop={shop} cards={[products[0],products[2],products[1]].map(card)}/>,shop:<Catalogue {...{category,setCategory,products,card}}/>,product:<Product {...{selected,add,setView}}/>,cart:<Cart/>,checkout:<Checkout {...{cart,setCart,setOrder,subtotal,setView}}/>,account:<Account/>,wishlist:<Simple type="wishlist"/>,orders:<Simple type="orders"/>,addresses:<Simple type="addresses"/>,confirmation:<Confirmation/>,story:<Story/>,offers:<Offers/>}[view];
 return <><Masthead view={view} go={setView} shop={shop} count={count} saved={wish.length}/><div id="store-content" key={view} data-page={view} tabIndex={-1}>{content}</div>{toast&&<div className="toast" role="status">{toast}</div>}<footer><div className="footer-mark">Bhai Miyan <em>Chakki</em></div><p>Flours & oils · Sample products and prices.</p><div><button onClick={()=>setView('story')}>About</button><button onClick={()=>flash('Contact and WhatsApp links will be added with business details.')}>Contact</button><button onClick={()=>flash('Privacy and return policies require approved business copy.')}>Policies</button><label className="motion-setting">Motion <select value={motion} onChange={event=>setMotion(event.target.value)}><option value="system">System</option><option value="full">Full</option><option value="reduced">Reduced</option></select></label></div></footer></>
}
createRoot(document.getElementById('root')).render(<App/>);
