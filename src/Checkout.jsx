import React, { useEffect, useRef, useState } from 'react';
import { money } from './Storefront';

const fields = [
  ['Full name','name','Your name'], ['Mobile number','tel','10-digit number'],
  ['Address','street-address','House no., street, area'], ['City','address-level2','City'],
  ['Pincode','postal-code','6-digit pincode']
];

const sdkPromises = new Map();
function loadNextPaySdk(sdkUrl) {
  if (typeof window !== 'undefined' && typeof window.NextPay === 'function') {
    return Promise.resolve(window.NextPay);
  }
  if (sdkPromises.has(sdkUrl)) return sdkPromises.get(sdkUrl);
  const promise = new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${sdkUrl}"]`);
    if (existing) {
      existing.addEventListener('load', () => typeof window.NextPay === 'function' ? resolve(window.NextPay) : reject(new Error('NextPay SDK unavailable.')), { once: true });
      existing.addEventListener('error', () => reject(new Error('Failed to load NextPay SDK.')), { once: true });
      return;
    }
    const script = document.createElement('script');
    script.src = sdkUrl;
    script.async = true;
    script.onload = () => typeof window.NextPay === 'function' ? resolve(window.NextPay) : reject(new Error('NextPay SDK unavailable.'));
    script.onerror = () => reject(new Error('Failed to load NextPay SDK.'));
    document.head.appendChild(script);
  }).catch(err => {
    sdkPromises.delete(sdkUrl);
    throw err;
  });
  sdkPromises.set(sdkUrl, promise);
  return promise;
}

export function Checkout({cart, setOrder, subtotal, setView, email, products, addresses = []}) {
  const defaultAddress = addresses.find(a => a.isDefault) || addresses[0] || null;
  const [addressForm, setAddressForm] = useState(() => Object.fromEntries(
    fields.map(([, field]) => [field, defaultAddress?.[field] || ''])
  ));
  const [selectedAddressId, setSelectedAddressId] = useState(defaultAddress?.id || '');
  const [method,setMethod] = useState('NextPay');
  const [busy,setBusy] = useState(false);
  const [phase,setPhase] = useState('idle'); // idle | creating | gateway | verifying | pending
  const [error,setError] = useState('');
  const [notice,setNotice] = useState('');
  const [hostedSession,setHostedSession] = useState(null);
  const [activeAttempt,setActiveAttempt] = useState('');
  const pending = useRef(false);
  const sdkRef = useRef(null);

  useEffect(() => () => {
    try { sdkRef.current?.close?.(); } catch {}
    sdkRef.current = null;
  }, []);

  function pickSavedAddress(entry) {
    setSelectedAddressId(entry.id);
    setAddressForm(Object.fromEntries(fields.map(([, field]) => [field, entry[field] || ''])));
    setError('');
  }

  async function postCheckout(payload) {
    let response;
    try {
      response = await fetch('/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(30000),
        body: JSON.stringify(payload)
      });
    } catch (err) {
      if (err?.name === 'TimeoutError' || err?.name === 'AbortError') {
        throw new Error('The checkout server took too long to respond. Please retry.');
      }
      throw err;
    }
    if (!response.headers.get('content-type')?.includes('application/json')) {
      throw new Error('The checkout server is unavailable. Please retry in a moment.');
    }
    const result = await response.json();
    if (!response.ok && response.status !== 202) {
      throw new Error(result.error || 'NextPay could not confirm payment.');
    }
    return { status: response.status, result };
  }

  async function verifyPayment(attempt, paymentPayload = {}) {
    pending.current = true;
    setBusy(true);
    setPhase('verifying');
    setError('');
    setNotice('');
    try {
      const { status, result } = await postCheckout({
        action: 'verify',
        attempt,
        nextpay_order_id: paymentPayload.nextpay_order_id || '',
        nextpay_payment_id: paymentPayload.nextpay_payment_id || '',
        nextpay_signature: paymentPayload.nextpay_signature || '',
        method: paymentPayload.method || ''
      });
      if (status === 202 || result.status === 'pending') {
        setPhase('pending');
        setNotice(result.message || 'Payment is awaiting confirmation from NextPay.');
        return;
      }
      setHostedSession(null);
      setOrder(result);
      sessionStorage.removeItem('bmc-checkout-attempt');
      setView('confirmation');
    } catch (problem) {
      setPhase('idle');
      setError(problem instanceof TypeError ? 'Connection interrupted while verifying payment. Click Retry to check status.' : problem.message);
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  async function openGatewayPopup(created, attempt, address) {
    const np = created.nextpay;
    setActiveAttempt(attempt);
    try {
      const NextPay = await loadNextPaySdk(np.sdkUrl);
      setPhase('gateway');
      let settled = false;
      const instance = new NextPay({
        origin: np.origin,
        order_id: np.order_id,
        session_token: np.session_token || undefined,
        key: np.key || undefined,
        checkoutUrl: np.checkoutUrl || undefined,
        embedUrl: np.embedUrl || undefined,
        name: 'Bhai Miyan Chakki',
        description: `Order ${created.number}`,
        prefill: {
          name: address.name,
          email,
          contact: address.tel
        },
        handler: async response => {
          settled = true;
          try { instance.close(); } catch {}
          sdkRef.current = null;
          await verifyPayment(attempt, response);
        },
        onPending: async response => {
          settled = true;
          try { instance.close(); } catch {}
          sdkRef.current = null;
          await verifyPayment(attempt, response);
        },
        onFailure: event => {
          setError(event?.reason || 'Payment was declined in NextPay. Choose another method or retry.');
        },
        onCancel: () => {
          if (settled) return;
          sdkRef.current = null;
          pending.current = false;
          setBusy(false);
          setPhase('idle');
          setNotice('Payment cancelled. Your bag is saved — click Pay with NextPay to retry.');
        },
        modal: {
          ondismiss: () => {
            if (settled) return;
            sdkRef.current = null;
            pending.current = false;
            setBusy(false);
            setPhase('idle');
          }
        }
      });
      sdkRef.current = instance;
      instance.open();
    } catch {
      // SDK unavailable fallback: present a clean hosted checkout modal inside BMC
      setPhase('gateway');
      setHostedSession({
        attempt,
        number: created.number,
        total: created.total,
        checkoutUrl: np.checkoutUrl,
        orderId: np.order_id
      });
    }
  }

  async function submit(event) {
    event.preventDefault();
    if (pending.current || !cart.length) return;
    pending.current = true;
    setBusy(true);
    setPhase('creating');
    setError('');
    setNotice('');
    try {
      const address = Object.fromEntries(fields.map(([, field]) => [field, addressForm[field] || '']));
      const lines = cart.map(({id,variant,qty}) => ({id,variant,qty}));
      const expectedPaise = Math.round(subtotal*100);
      const bytes = new TextEncoder().encode(JSON.stringify([email,lines,expectedPaise,method,address]));
      const signature = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))).join('-');
      const previous = JSON.parse(sessionStorage.getItem('bmc-checkout-attempt') || 'null');
      const attempt = previous?.signature === signature ? previous.attempt : crypto.randomUUID();
      sessionStorage.setItem('bmc-checkout-attempt', JSON.stringify({signature,attempt}));
      setActiveAttempt(attempt);

      const { result } = await postCheckout({action:'create', attempt, method, address, expectedPaise});
      if (result.status === 'confirmed' || method !== 'NextPay') {
        setOrder(result);
        sessionStorage.removeItem('bmc-checkout-attempt');
        setView('confirmation');
        return;
      }
      await openGatewayPopup(result, attempt, address);
    } catch (problem) {
      pending.current = false;
      setBusy(false);
      setPhase('idle');
      setError(problem instanceof TypeError ? 'Connection interrupted. Retry to check the original payment.' : problem.message);
    }
  }

  function closeHostedFallback() {
    setHostedSession(null);
    pending.current = false;
    setBusy(false);
    setPhase('idle');
    setNotice('Payment cancelled. Your bag is saved — you can retry anytime.');
  }

  const buttonLabel = phase === 'creating'
    ? 'Preparing NextPay checkout…'
    : phase === 'gateway'
      ? 'Complete payment in NextPay…'
      : phase === 'verifying'
        ? 'Confirming payment…'
        : method === 'NextPay'
          ? 'Pay with NextPay'
          : 'Place demo order';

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
            disabled={busy}
            value={addressForm[complete] || ''}
            onChange={e => { setSelectedAddressId(''); setAddressForm(f => ({ ...f, [complete]: e.target.value })); }}
            inputMode={complete==='tel'?'tel':complete==='postal-code'?'numeric':undefined}
            pattern={complete==='tel'?'[0-9]{10}':complete==='postal-code'?'[0-9]{6}':undefined}/>
        </label>)}</div>
      <h2>Payment preference</h2><div className="payments">
        {['NextPay','Cash on delivery'].map(value=><label key={value} className={method===value?'pay selected':'pay'}>
          <input type="radio" name="method" checked={method===value} disabled={busy} onChange={()=>{setMethod(value);setError('');setNotice('');}}/>
          <span aria-hidden="true">₹</span>{value}
          <small>{value==='NextPay'?'UPI, Cards, Netbanking & Wallets via NextPay sandbox.':'Demo payment on delivery'}</small>
        </label>)}</div>
      {notice && <p role="status" className="checkout-notice">{notice}</p>}
      {phase === 'pending' && activeAttempt && (
        <div className="checkout-pending-actions">
          <button type="button" className="secondary" disabled={busy} onClick={() => verifyPayment(activeAttempt)}>
            Check payment status
          </button>
        </div>
      )}
      {error && <p role="alert" className="form-error">{error}</p>}
      <button className="primary wide" disabled={busy || !cart.length}>
        {buttonLabel} · {money(subtotal)}
      </button>
    </form><aside className="summary"><h2>In your bag</h2>
      {cart.map(x=><p key={x.id+x.variant}><span>{products.find(p=>p.id===x.id)?.name || x.id} · {x.variant} × {x.qty}</span>
        <span>{money((x.unitPrice||products.find(p=>p.id===x.id)?.price||0)*x.qty)}</span></p>)}
      <hr/><p className="total"><span>Total</span><span>{money(subtotal)}</span></p>
    </aside></div>

    {hostedSession && (
      <div className="np-fallback-overlay" role="dialog" aria-modal="true" aria-label="NextPay Hosted Checkout">
        <div className="np-fallback-modal">
          <p className="eyebrow">Bhai Miyan Chakki · NextPay</p>
          <h2>Complete payment</h2>
          <p className="account-panel-meta">
            Order <b>{hostedSession.number}</b> · Payable amount <b>{money(hostedSession.total)}</b>
          </p>
          <p className="account-panel-meta">
            Continue on the hosted NextPay checkout page to select UPI, card, or netbanking, then return here to confirm your order.
          </p>
          <div className="account-panel-actions">
            <a className="primary" href={hostedSession.checkoutUrl} target="_blank" rel="noopener noreferrer">
              Continue to NextPay Checkout
            </a>
            <button type="button" className="secondary" onClick={() => verifyPayment(hostedSession.attempt, { nextpay_order_id: hostedSession.orderId })}>
              Verify payment status
            </button>
            <button type="button" className="underlink" onClick={closeHostedFallback}>
              Cancel
            </button>
          </div>
        </div>
      </div>
    )}
  </main>;
}
