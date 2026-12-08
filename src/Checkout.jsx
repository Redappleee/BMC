import React, { useRef, useState } from 'react';
import { money } from './Storefront';

const fields = [
  ['Full name','name','Your name'], ['Mobile number','tel','10-digit number'],
  ['Address','street-address','House no., street, area'], ['City','address-level2','City'],
  ['Pincode','postal-code','6-digit pincode']
];

export function Checkout({cart, setOrder, subtotal, setView, email, products, addresses = []}) {
  const defaultAddress = addresses.find(a => a.isDefault) || addresses[0] || null;
  const [addressForm, setAddressForm] = useState(() => Object.fromEntries(
    fields.map(([, field]) => [field, defaultAddress?.[field] || ''])
  ));
  const [selectedAddressId, setSelectedAddressId] = useState(defaultAddress?.id || '');
  const [method,setMethod] = useState('NextPay');
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const pending = useRef(false);

  function pickSavedAddress(entry) {
    setSelectedAddressId(entry.id);
    setAddressForm(Object.fromEntries(fields.map(([, field]) => [field, entry[field] || ''])));
    setError('');
  }

  async function submit(event) {
    event.preventDefault();
    if (pending.current || !cart.length) return;
    pending.current = true;
    setBusy(true);
    setError('');
    try {
      const address = Object.fromEntries(fields.map(([, field]) => [field, addressForm[field] || '']));
        const lines = cart.map(({id,variant,qty}) => ({id,variant,qty}));
        const expectedPaise = Math.round(subtotal*100);
        const bytes=new TextEncoder().encode(JSON.stringify([email,lines,expectedPaise,method,address]));
        const signature=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))).join('-');
        const previous = JSON.parse(sessionStorage.getItem('bmc-checkout-attempt') || 'null');
        const attempt = previous?.signature === signature ? previous.attempt : crypto.randomUUID();
        sessionStorage.setItem('bmc-checkout-attempt', JSON.stringify({signature,attempt}));
        const response = await fetch('/api/checkout', {
          method:'POST', headers:{'Content-Type':'application/json'},
          body: JSON.stringify({attempt,method,address,expectedPaise})
        });
        if (!response.headers.get('content-type')?.includes('application/json')) {
          throw new Error('The checkout server is unavailable. Please retry in a moment.');
        }
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || 'NextPay could not confirm payment.');
      setOrder(result);
      sessionStorage.removeItem('bmc-checkout-attempt');
      setView('confirmation');
    } catch (problem) {
      setError(problem instanceof TypeError ? 'Connection interrupted. Retry to check the original payment.' : problem.message);
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  return <main className="page checkout">
    <button className="back" disabled={busy} onClick={()=>setView('cart')}>← Return to bag</button>
    <div className="checkout-layout"><form onSubmit={submit} aria-busy={busy}>
      <p className="eyebrow">Demo checkout</p><h1>Where should we send it?</h1>
      {addresses.length > 0 && (
        <div className="saved-checkout-picks" role="group" aria-label="Saved delivery addresses">
          {addresses.map(entry => (
            <button
              type="button"
              key={entry.id}
              className={selectedAddressId === entry.id ? 'chip selected' : 'chip'}
              disabled={busy}
              onClick={() => pickSavedAddress(entry)}
            >
              {entry.label || 'Home'} · {entry['address-level2']} {entry['postal-code']}
            </button>
          ))}
        </div>
      )}
      <div className="form-grid">{fields.map(([label,complete,placeholder])=>
        <label key={complete} className={complete==='street-address'?'span-2':undefined}>{label}
          <input required name={complete} maxLength={250} autoComplete={complete} placeholder={placeholder}
            value={addressForm[complete] || ''}
            onChange={e => { setSelectedAddressId(''); setAddressForm(f => ({ ...f, [complete]: e.target.value })); }}
            inputMode={complete==='tel'?'tel':complete==='postal-code'?'numeric':undefined}
            pattern={complete==='tel'?'[0-9]{10}':complete==='postal-code'?'[0-9]{6}':undefined}/>
        </label>)}</div>
      <h2>Payment preference</h2><div className="payments">
        {['NextPay','Cash on delivery'].map(value=><label key={value} className={method===value?'pay selected':'pay'}>
          <input type="radio" name="method" checked={method===value} disabled={busy} onChange={()=>{setMethod(value);setError('');}}/>
          <span aria-hidden="true">₹</span>{value}
          <small>{value==='NextPay'?'Sandbox payment in INR. No real money moves.':'Demo payment on delivery'}</small>
        </label>)}</div>
      {error && <p role="alert">{error}</p>}
      <button className="primary wide" disabled={busy || !cart.length}>
        {busy?'Confirming your order…':method==='NextPay'?'Pay with NextPay':'Place demo order'} · {money(subtotal)}
      </button>
    </form><aside className="summary"><h2>In your bag</h2>
      {cart.map(x=><p key={x.id+x.variant}><span>{products.find(p=>p.id===x.id)?.name || x.id} · {x.variant} × {x.qty}</span>
        <span>{money((x.unitPrice||products.find(p=>p.id===x.id)?.price||0)*x.qty)}</span></p>)}
      <hr/><p className="total"><span>Total</span><span>{money(subtotal)}</span></p>
    </aside></div>
  </main>;
}
