import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/dm-sans/wght.css';
import '@fontsource/instrument-serif/latin-400.css';
import '@fontsource/instrument-serif/latin-400-italic.css';
import './styles.css';
import './refined.css';
import './motion.css';
import { Masthead, Landing, Catalogue, PantryCard, money as INR } from './Storefront';

import { products as samples, packPrice } from './catalogue.mjs';
import { Checkout } from './Checkout';

const Product=({selected,add,setView})=>{const p=selected||samples[0], [variant,setVariant]=useState(p.unit); return <main className="page detail"><button className="back" onClick={()=>setView('shop')}>← Back to shop</button><div className="detail-grid"><div className="detail-image"><img src={p.image} alt={p.name}/></div><section><p className="eyebrow">{p.category} · {p.tags[0]}</p><h1>{p.name}</h1><p className="detail-note">{p.note}. </p><p className="price">{INR(packPrice(p,variant))} <small>Sample price</small></p><fieldset><legend>Choose a size</legend><div className="variants">{[p.unit, p.category==='Oils'?'2 L':'5 kg'].map(v=><button key={v} aria-pressed={variant===v} className={variant===v?'chosen':''} onClick={()=>setVariant(v)}>{v}</button>)}</div></fieldset><button className="primary wide" onClick={()=>add(p,variant)}>Add to bag · {INR(packPrice(p,variant))}</button></section></div></main>};
import {SignIn,accountRequest} from './SignIn';
import { AccountHome, AddressesView, AdminView, OrdersView, SecurityView } from './Account';
function App(){
 const [user,setUser]=useState(null),[inventory,setInventory]=useState(null);
 const pendingAdd=useRef(null);
 const [products,setProducts]=useState(samples);
 const [orders,setOrders]=useState([]);
 const [addresses,setAddresses]=useState([]);
 const [displayName,setDisplayName]=useState('');
 const revision=useRef(-1), owner=useRef(null);
 function applyProfile(data,email){
   if(owner.current!==email || data.revision<revision.current)return;
   revision.current=data.revision;setCart(data.cart);setWish(data.wish);
   if(Array.isArray(data.addresses))setAddresses(data.addresses);
   if(typeof data.displayName==='string')setDisplayName(data.displayName);
   if(data.orders)setOrders(data.orders);
 }
 async function loadProfile(email){applyProfile(await accountRequest('profile'),email);}
 function adopt(next){
   if(owner.current!==next?.email){
     revision.current=-1;setCart([]);setWish([]);setOrders([]);setAddresses([]);setDisplayName('');setOrder(null);
   }
   owner.current=next?.email;setUser(next);
 }
 useEffect(()=>{
   fetch('/api/catalogue').then(r=>r.ok?r.json():null).then(list=>{if(list?.length)setProducts(list);}).catch(()=>{});
   accountRequest().then(async({user})=>{adopt(user);if(user)await loadProfile(user.email);}).catch(()=>flash('Account data could not be loaded.'));
 },[]);
 async function signOut(){try{await accountRequest('logout');adopt(null);setInventory(null);sessionStorage.removeItem('bmc-checkout-attempt');setView('home');}catch{flash('Sign-out failed. Please retry.');}}
 async function signedIn(next){
   adopt(next);await loadProfile(next.email);
   const item=pendingAdd.current;pendingAdd.current=null;
   if(item){await changeBag(item.product,item.variant,1,next.email);setView('cart');}else setView('account');
 }
 async function changeBag(product,variant,delta,email){
   const data=await accountRequest('bag',{id:product.id,variant,delta});
   applyProfile(data,email);
 }
 async function add(product,variant=product.unit){
   if(!user){pendingAdd.current={product,variant};setView('signin');return;}
   try{await changeBag(product,variant,1,user.email);flash(product.name+' added to your basket');}
   catch(error){flash(error.message);}
 }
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
 const [view,setView]=useState(()=>location.pathname.replace(/\/$/,'')==='/signin'?'signin':'home'), [cart,setCart]=useState([]), [wish,setWish]=useState([]), [category,setCategory]=useState('All'), [selected,setSelected]=useState(null), [toast,setToast]=useState(''), [order,setOrder]=useState(null);
 useEffect(()=>{
   if(view==='signin' && location.pathname!=='/signin') history.replaceState(null,'','/signin');
   if(view!=='signin' && /^\/signin\/?$/.test(location.pathname)) history.replaceState(null,'','/');
 },[view]);
 const count=cart.reduce((n,x)=>n+x.qty,0); const subtotal=cart.reduce((n,x)=>n+x.qty*(x.unitPrice||products.find(p=>p.id===x.id)?.price||0),0);
 const flash = message => {
   clearTimeout(toastTimer.current);
   setToast(message);
   toastTimer.current = setTimeout(() => setToast(''), 2600);
 };
 const adjust=(id,variant,delta)=>changeBag({id},variant,delta,user?.email).catch(error=>flash(error.message));
 async function toggleWish(id){
   if(!user){setView('signin');return;}
   try{applyProfile(await accountRequest('wish',{id,saved:!wish.includes(id)}),user.email);}catch(error){flash(error.message);}
 }
 function received(order){
   setOrder(order);loadProfile(user.email).catch(()=>flash('Order saved. Reload to refresh your bag.'));
 }
 const Cart=()=> <main className="page cart-page"><h1>Your bag <small>{count} item{count!==1?'s':''}</small></h1>{!cart.length?<div className="empty"><h2>Your bag is waiting.</h2><button className="primary" onClick={()=>setView('shop')}>Browse the pantry</button></div>:<div className="cart-layout"><section>{cart.map(x=>{const p=products.find(p=>p.id===x.id);return <article className="cart-line" key={`${x.id}-${x.variant}`}><img src={p?.image||'/pantry/atta.jpg'} alt=""/><div><p className="eyebrow">{p?.category||'Pantry'}</p><h3>{p?.name||x.id}</h3><p>{x.variant}</p><div className="stepper"><button onClick={()=>adjust(x.id,x.variant,-1)}>−</button><span>{x.qty}</span><button onClick={()=>adjust(x.id,x.variant,1)}>+</button></div></div><strong>{INR((x.unitPrice||p?.price||0)*x.qty)}</strong></article>})}</section><aside className="summary"><h2>Order summary</h2><p><span>Subtotal</span><span>{INR(subtotal)}</span></p><p><span>Delivery</span><span>{subtotal>=499?'Free':'Calculated at checkout'}</span></p><hr/><p className="total"><span>Total</span><span>{INR(subtotal)}</span></p><button className="primary wide" onClick={()=>setView('checkout')}>Proceed to checkout →</button><small>Payments are demo-only. No money will be collected.</small></aside></div>}</main>;
 async function saveName(nextName){
   const data=await accountRequest('profile-name',{displayName:nextName});
   applyProfile(data,user.email);
   flash(data.displayName?'Display name updated.':'Display name cleared.');
 }
 async function reorder(number){
   try{
     const data=await accountRequest('reorder',{number});
     applyProfile(data,user.email);
     flash('Order items added to your bag.');
     setView('cart');
   }catch(error){flash(error.message);}
 }
 async function saveAddress(address){
   const data=await accountRequest('address-save',{address});
   applyProfile(data,user.email);
   flash('Delivery address saved.');
 }
 async function deleteAddress(id){
   try{
     const data=await accountRequest('address-delete',{id});
     applyProfile(data,user.email);
     flash('Address removed.');
   }catch(error){flash(error.message);}
 }
 async function setDefaultAddress(id){
   try{
     const data=await accountRequest('address-default',{id});
     applyProfile(data,user.email);
     flash('Default checkout address updated.');
   }catch(error){flash(error.message);}
 }
 async function openAdmin(){
   try{
     const data=await accountRequest('admin');
     setInventory(data);
     if(Array.isArray(data.catalogue))setProducts(data.catalogue);
     setView('admin');
   }
   catch{flash('Administrator sign-in required.');}
 }
 async function saveAdminProduct(product){
   const data=await accountRequest('admin-product-save',{product});
   setProducts(data.catalogue);
   setInventory(prev=>prev?{...prev,products:data.products,catalogue:data.catalogue}:prev);
   flash('Catalogue product saved.');
 }
 async function deleteAdminProduct(id){
   try{
     const data=await accountRequest('admin-product-delete',{id});
     setProducts(data.catalogue);
     setInventory(prev=>prev?{...prev,products:data.products,catalogue:data.catalogue}:prev);
     flash('Product removed from catalogue.');
   }catch(error){flash(error.message);}
 }
 const WishlistView=()=> <main className="page simple account-shell"><button className="back" onClick={()=>setView(user?'account':'shop')}>← {user?'Account':'Shop'}</button><p className="eyebrow">My account</p><h1>Saved for later</h1>{wish.length?<div className="product-grid">{products.filter(p=>wish.includes(p.id)).map(card)}</div>:<div className="empty"><p>{user?'No saved staples yet.':'Sign in to save your favourite flours and oils.'}</p><button className="primary" onClick={()=>setView(user?'shop':'signin')}>{user?'Explore products':'Sign in'}</button></div>}</main>;
 const Confirmation=()=> <main className="page confirmation"><div><p className="check">✓</p><p className="eyebrow">ORDER RECEIVED</p><h1>Thank you for<br/><em>choosing well.</em></h1><p>Your demo order <b>{order?.number}</b> is confirmed. {order?.paymentId ? <>NextPay verified your {INR(order.total)} test payment. Reference <code>{order.paymentId}</code>.</> : <>You chose cash on delivery.</>} No real money was collected.</p><button className="primary" onClick={()=>setView('orders')}>View order status</button></div></main>;
 const Story=()=> <main className="page story"><p className="eyebrow">OUR POINT OF VIEW</p><h1>Food begins<br/>with <em>care.</em></h1><p className="lead">Bhai Miyan Chakki is a mill business. Explore its sample pantry of flours and oils for everyday Indian cooking.</p><button className="primary" onClick={()=>setView('shop')}>Explore the pantry</button></main>;
 const Offers=()=> <main className="page offers"><p className="eyebrow">OFFERS</p><h1>A little extra for<br/><em>the everyday table.</em></h1><article><p>DEMO OFFER</p><h2>Welcome to the pantry</h2><p><b>WELCOME10</b> is a preview of a future offer. Demo orders use the displayed sample prices.</p></article></main>;
 useEffect(()=>{window.scrollTo(0,0);},[view]);
 const shop=value=>{setCategory(value);setView('shop');};
 const open=p=>{setSelected(p);setView('product');};
 const card=p=><PantryCard key={p.id} product={p} open={open} saved={wish.includes(p.id)} toggle={toggleWish} add={add}/>;
 const login=<SignIn pending={pendingAdd.current?.product} done={signedIn}/>;
 let content={
   signin:login,
   admin:user?.admin&&inventory?<AdminView inventory={inventory} setView={setView} onSaveProduct={saveAdminProduct} onDeleteProduct={deleteAdminProduct}/>:login,
   home:<Landing still={motion==='reduced'} shop={shop} cards={[products[0],products[2],products[1]].filter(Boolean).map(card)}/>,
   shop:<Catalogue {...{category,setCategory,products,card}}/>,
   product:<Product {...{selected,add,setView}}/>,
   cart:<Cart/>,
   checkout:!user?login:<Checkout {...{cart,subtotal,setView,products,addresses}} email={user.email} setOrder={received}/>,
   account:user?<AccountHome {...{user,displayName,count,subtotal,wish,orders,addresses,products,setView,signOut,openAdmin}} onSaveName={saveName} onReorder={reorder} onQuickAdd={add}/>:login,
   wishlist:<WishlistView/>,
   orders:user?<OrdersView orders={orders} setView={setView} onReorder={reorder}/>:login,
   addresses:user?<AddressesView addresses={addresses} orders={orders} setView={setView} onSaveAddress={saveAddress} onDeleteAddress={deleteAddress} onSetDefault={setDefaultAddress}/>:login,
   security:user?<SecurityView user={user} displayName={displayName} motion={motion} setMotion={setMotion} setView={setView} onSaveName={saveName} onSignOut={signOut} flash={flash}/>:login,
   confirmation:<Confirmation/>,
   story:<Story/>,
   offers:<Offers/>
 }[view];
 return <><Masthead user={user} view={view} go={setView} shop={shop} count={count} saved={wish.length}/><div id="store-content" key={view} data-page={view} tabIndex={-1}>{content}</div>{toast&&<div className="toast" role="status">{toast}</div>}<footer><div className="footer-mark">Bhai Miyan <em>Chakki</em></div><p>Flours & oils · Sample products and prices.</p><div><button onClick={()=>setView('story')}>About</button><button onClick={()=>flash('Contact and WhatsApp links will be added with business details.')}>Contact</button><button onClick={()=>flash('Privacy and return policies require approved business copy.')}>Policies</button><label className="motion-setting">Motion <select value={motion} onChange={event=>setMotion(event.target.value)}><option value="system">System</option><option value="full">Full</option><option value="reduced">Reduced</option></select></label></div></footer></>
}
createRoot(document.getElementById('root')).render(<App/>);
