import React, { useEffect, useState } from 'react';
import {
  ArrowRight, Check, Heart, LogOut, MapPin, Package, Pencil,
  Plus, RotateCcw, ShieldCheck, ShoppingBag, SlidersHorizontal, Trash2, UserRound
} from 'lucide-react';
import { money } from './Storefront';
import { accountRequest } from './SignIn';

const ADDRESS_FIELDS = [
  ['Full name', 'name', 'Your name'],
  ['Mobile number', 'tel', '10-digit number'],
  ['Street address', 'street-address', 'House no., street, area'],
  ['City', 'address-level2', 'City'],
  ['Pincode', 'postal-code', '6-digit pincode']
];

const EMPTY_ADDRESS = {
  id: '', label: 'Home', name: '', tel: '', 'street-address': '', 'address-level2': '', 'postal-code': '', isDefault: true
};

const formatDate = value => {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('en-IN', {
    day: 'numeric', month: 'short', year: 'numeric'
  });
};

export function AccountHome({
  user, displayName, count, subtotal, wish, orders, addresses, products,
  setView, signOut, openAdmin, onSaveName, onReorder, onQuickAdd
}) {
  const [editingName, setEditingName] = useState(false);
  const [nameInput, setNameInput] = useState(displayName || '');
  const [busyName, setBusyName] = useState(false);
  const [reordering, setReordering] = useState(false);

  useEffect(() => { setNameInput(displayName || ''); }, [displayName]);

  const totalSpent = orders.reduce((sum, order) => sum + (Number(order.total) || 0), 0);
  const latestOrder = orders[0];
  const savedProducts = products.filter(p => wish.includes(p.id)).slice(0, 3);

  async function submitName(event) {
    event.preventDefault();
    setBusyName(true);
    try {
      await onSaveName(nameInput);
      setEditingName(false);
    } finally {
      setBusyName(false);
    }
  }

  async function reorderLatest() {
    if (!latestOrder || reordering) return;
    setReordering(true);
    try { await onReorder(latestOrder.number); }
    finally { setReordering(false); }
  }

  return (
    <main className="page account-shell">
      <section className="account-hero">
        <div className="account-hero-top">
          <div>
            <p className="kicker"><span className="gold-rule" /> My account</p>
            <h1>{displayName ? <>Welcome back, <em>{displayName}.</em></> : <>Your <em>pantry.</em></>}</h1>
            <div className="account-identity">
              <span className="account-badge">
                <UserRound size={13} aria-hidden="true" />
                {user.admin ? 'Administrator' : 'Pantry member'}
              </span>
              <span className="account-email">{user.email}</span>
              {!editingName && (
                <button className="underlink account-inline-btn" onClick={() => setEditingName(true)}>
                  <Pencil size={13} aria-hidden="true" /> {displayName ? 'Edit name' : 'Add display name'}
                </button>
              )}
            </div>
          </div>
          <div className="account-hero-actions">
            <button className="secondary" onClick={() => setView('shop')}>Browse pantry</button>
            {count > 0 && (
              <button className="primary" onClick={() => setView('cart')}>
                <ShoppingBag size={15} aria-hidden="true" /> View bag ({count})
              </button>
            )}
            <button className="account-signout" onClick={signOut}>
              <LogOut size={15} aria-hidden="true" /> Sign out
            </button>
          </div>
        </div>

        {editingName && (
          <form className="account-name-form" onSubmit={submitName}>
            <label htmlFor="display-name-input">Display name</label>
            <div>
              <input
                id="display-name-input"
                value={nameInput}
                maxLength={80}
                placeholder="How should we greet you?"
                onChange={e => setNameInput(e.target.value)}
              />
              <button className="primary" disabled={busyName}>{busyName ? 'Saving…' : 'Save'}</button>
              <button type="button" className="secondary" onClick={() => { setEditingName(false); setNameInput(displayName || ''); }}>Cancel</button>
            </div>
          </form>
        )}

        <div className="account-stats">
          <button onClick={() => setView('orders')}>
            <span className="stat-label">Orders placed</span>
            <strong>{orders.length}</strong>
            <small>{orders.length ? `${money(totalSpent)} total` : 'No orders yet'}</small>
          </button>
          <button onClick={() => setView('cart')}>
            <span className="stat-label">In your bag</span>
            <strong>{count}</strong>
            <small>{count ? `${money(subtotal)} subtotal` : 'Ready to fill'}</small>
          </button>
          <button onClick={() => setView('wishlist')}>
            <span className="stat-label">Saved staples</span>
            <strong>{wish.length}</strong>
            <small>{wish.length ? 'View saved items' : 'Tap heart on staples'}</small>
          </button>
          <button onClick={() => setView('addresses')}>
            <span className="stat-label">Address book</span>
            <strong>{addresses.length}</strong>
            <small>{addresses.length ? 'Saved for checkout' : 'Add an address'}</small>
          </button>
        </div>
      </section>

      <section className="account-cards" aria-label="Account sections">
        <button className="account-nav-card" onClick={() => setView('orders')}>
          <span className="account-card-icon"><Package size={20} strokeWidth={1.6} /></span>
          <div>
            <strong>Orders &amp; reordering</strong>
            <small>{orders.length ? `${orders.length} confirmed order${orders.length === 1 ? '' : 's'} · Track or reorder` : 'Your confirmed orders and receipts'}</small>
          </div>
          <ArrowRight size={16} className="account-card-arrow" aria-hidden="true" />
        </button>

        <button className="account-nav-card" onClick={() => setView('addresses')}>
          <span className="account-card-icon"><MapPin size={20} strokeWidth={1.6} /></span>
          <div>
            <strong>Delivery addresses</strong>
            <small>{addresses.length ? `${addresses.length} saved address${addresses.length === 1 ? '' : 'es'} for faster checkout` : 'Save home or kitchen delivery details'}</small>
          </div>
          <ArrowRight size={16} className="account-card-arrow" aria-hidden="true" />
        </button>

        <button className="account-nav-card" onClick={() => setView('wishlist')}>
          <span className="account-card-icon"><Heart size={20} strokeWidth={1.6} /></span>
          <div>
            <strong>Saved wishlist</strong>
            <small>{wish.length ? `${wish.length} saved flour or oil staple${wish.length === 1 ? '' : 's'}` : 'Keep your everyday staples close'}</small>
          </div>
          <ArrowRight size={16} className="account-card-arrow" aria-hidden="true" />
        </button>

        <button className="account-nav-card" onClick={() => setView('security')}>
          <span className="account-card-icon"><ShieldCheck size={20} strokeWidth={1.6} /></span>
          <div>
            <strong>Security &amp; preferences</strong>
            <small>Password, active sessions, and motion settings</small>
          </div>
          <ArrowRight size={16} className="account-card-arrow" aria-hidden="true" />
        </button>

        {user.admin && (
          <button className="account-nav-card account-nav-admin" onClick={openAdmin}>
            <span className="account-card-icon"><SlidersHorizontal size={20} strokeWidth={1.6} /></span>
            <div>
              <strong>Admin portal</strong>
              <small>Storefront metrics, customer accounts, and recent orders</small>
            </div>
            <ArrowRight size={16} className="account-card-arrow" aria-hidden="true" />
          </button>
        )}
      </section>

      {(latestOrder || savedProducts.length > 0) && (
        <section className="account-highlights">
          {latestOrder && (
            <article className="account-panel">
              <div className="account-panel-head">
                <div>
                  <p className="eyebrow">Latest order</p>
                  <h2>{latestOrder.number}</h2>
                </div>
                <span className="pill-tag">{latestOrder.method}</span>
              </div>
              <p className="account-panel-meta">
                {formatDate(latestOrder.createdAt) || 'Confirmed'} · {money(latestOrder.total)}
                {latestOrder.lines?.length ? ` · ${latestOrder.lines.reduce((n, l) => n + l.qty, 0)} items` : ''}
              </p>
              {latestOrder.lines?.length > 0 && (
                <ul className="order-line-list">
                  {latestOrder.lines.slice(0, 3).map((line, i) => (
                    <li key={`${line.id}-${line.variant}-${i}`}>
                      <span>{line.name} · {line.variant} × {line.qty}</span>
                      <span>{money(line.unitPrice * line.qty)}</span>
                    </li>
                  ))}
                </ul>
              )}
              <div className="account-panel-actions">
                <button className="primary" disabled={reordering} onClick={reorderLatest}>
                  <RotateCcw size={15} aria-hidden="true" /> {reordering ? 'Adding…' : 'Reorder to bag'}
                </button>
                <button className="underlink" onClick={() => setView('orders')}>View all orders</button>
              </div>
            </article>
          )}

          {savedProducts.length > 0 && (
            <article className="account-panel">
              <div className="account-panel-head">
                <div>
                  <p className="eyebrow">Saved staples</p>
                  <h2>Ready when you are</h2>
                </div>
                <button className="underlink" onClick={() => setView('wishlist')}>View all</button>
              </div>
              <div className="saved-mini-list">
                {savedProducts.map(product => (
                  <div className="saved-mini-row" key={product.id}>
                    <img src={product.image} alt="" width="56" height="56" />
                    <div>
                      <strong>{product.name}</strong>
                      <small>{product.unit} · {money(product.price)}</small>
                    </div>
                    <button className="secondary" onClick={() => onQuickAdd(product)}>
                      <Plus size={14} aria-hidden="true" /> Add
                    </button>
                  </div>
                ))}
              </div>
            </article>
          )}
        </section>
      )}
    </main>
  );
}

export function OrdersView({ orders, setView, onReorder }) {
  const [busyOrder, setBusyOrder] = useState('');

  async function handleReorder(number) {
    setBusyOrder(number);
    try { await onReorder(number); }
    finally { setBusyOrder(''); }
  }

  return (
    <main className="page simple account-shell">
      <button className="back" onClick={() => setView('account')}>← Account</button>
      <p className="eyebrow">My account</p>
      <h1>Orders</h1>
      {!orders.length ? (
        <div className="empty">
          <p>Your first order will appear here.</p>
          <button className="primary" onClick={() => setView('shop')}>Start shopping</button>
        </div>
      ) : (
        <div className="orders-stack">
          {orders.map(order => (
            <article className="order-card order-card-rich" key={order.number}>
              <div className="order-card-head">
                <div>
                  <p className="eyebrow">{order.number}</p>
                  <h2>{formatDate(order.createdAt) || 'Order confirmed'}</h2>
                </div>
                <div className="order-card-badges">
                  <span className="pill-tag">{order.method}</span>
                  <strong className="order-total">{money(order.total)}</strong>
                </div>
              </div>

              {order.lines?.length > 0 && (
                <ul className="order-line-list">
                  {order.lines.map((line, i) => (
                    <li key={`${line.id}-${line.variant}-${i}`}>
                      <span>{line.name} · {line.variant} × {line.qty}</span>
                      <span>{money(line.unitPrice * line.qty)}</span>
                    </li>
                  ))}
                </ul>
              )}

              {order.address && (
                <p className="order-address-line">
                  <MapPin size={14} aria-hidden="true" />
                  <span>
                    {order.address.name} — {order.address['street-address']}, {order.address['address-level2']} {order.address['postal-code']} · {order.address.tel}
                  </span>
                </p>
              )}

              <div className="order-card-foot">
                <small>{order.paymentId ? `Payment ref: ${order.paymentId}` : 'Demo cash on delivery'}</small>
                <button className="primary" disabled={busyOrder === order.number} onClick={() => handleReorder(order.number)}>
                  <RotateCcw size={15} aria-hidden="true" />
                  {busyOrder === order.number ? 'Adding to bag…' : 'Reorder items'}
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </main>
  );
}

export function AddressesView({ addresses, orders, setView, onSaveAddress, onDeleteAddress, onSetDefault }) {
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_ADDRESS);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const orderAddresses = [...new Map(
    orders
      .filter(o => o.address)
      .map(o => [JSON.stringify(o.address), o.address])
  ).values()].filter(oa => !addresses.some(sa =>
    sa['street-address'] === oa['street-address'] &&
    sa['postal-code'] === oa['postal-code'] &&
    sa.tel === oa.tel
  ));

  function startNew(prefill = EMPTY_ADDRESS) {
    setError('');
    setForm({ ...EMPTY_ADDRESS, ...prefill, id: '', isDefault: addresses.length === 0 || Boolean(prefill.isDefault) });
    setEditing('new');
  }

  function startEdit(entry) {
    setError('');
    setForm({ ...EMPTY_ADDRESS, ...entry });
    setEditing(entry.id);
  }

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await onSaveAddress(form);
      setEditing(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="page simple account-shell">
      <button className="back" onClick={() => setView('account')}>← Account</button>
      <div className="addresses-head">
        <div>
          <p className="eyebrow">My account</p>
          <h1>Delivery addresses</h1>
        </div>
        {editing === null && addresses.length < 10 && (
          <button className="primary" onClick={() => startNew()}>
            <Plus size={16} aria-hidden="true" /> Add address
          </button>
        )}
      </div>

      {editing !== null && (
        <form className="account-panel address-form" onSubmit={submit}>
          <div className="account-panel-head">
            <h2>{editing === 'new' ? 'New delivery address' : 'Edit address'}</h2>
            <button type="button" className="underlink" onClick={() => setEditing(null)}>Cancel</button>
          </div>
          <div className="label-chips" role="group" aria-label="Address label">
            {['Home', 'Work', 'Kitchen'].map(preset => (
              <button
                type="button"
                key={preset}
                className={form.label === preset ? 'chip selected' : 'chip'}
                onClick={() => setForm(f => ({ ...f, label: preset }))}
              >
                {preset}
              </button>
            ))}
          </div>
          <div className="form-grid">
            <label>
              Custom label
              <input
                maxLength={30}
                value={form.label}
                placeholder="Home, Work…"
                onChange={e => setForm(f => ({ ...f, label: e.target.value }))}
              />
            </label>
            {ADDRESS_FIELDS.map(([label, key, placeholder]) => (
              <label key={key} className={key === 'street-address' ? 'span-2' : undefined}>
                {label}
                <input
                  required
                  maxLength={250}
                  placeholder={placeholder}
                  value={form[key] || ''}
                  inputMode={key === 'tel' ? 'tel' : key === 'postal-code' ? 'numeric' : undefined}
                  pattern={key === 'tel' ? '[0-9]{10}' : key === 'postal-code' ? '[0-9]{6}' : undefined}
                  onChange={e => setForm(f => ({ ...f, [key]: e.target.value }))}
                />
              </label>
            ))}
          </div>
          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={Boolean(form.isDefault)}
              onChange={e => setForm(f => ({ ...f, isDefault: e.target.checked }))}
            />
            <span>Use as my default checkout address</span>
          </label>
          {error && <p role="alert" className="form-error">{error}</p>}
          <div className="account-panel-actions">
            <button className="primary" disabled={busy}>{busy ? 'Saving…' : 'Save address'}</button>
          </div>
        </form>
      )}

      {!addresses.length && editing === null ? (
        <div className="empty">
          <p>No saved delivery addresses yet. Save one here for one-click checkout.</p>
          <button className="primary" onClick={() => startNew()}>Add your first address</button>
        </div>
      ) : (
        <div className="address-grid">
          {addresses.map(entry => (
            <article className="address-card" key={entry.id}>
              <div className="address-card-top">
                <div className="address-tags">
                  <span className="pill-tag">{entry.label || 'Home'}</span>
                  {entry.isDefault && <span className="pill-tag pill-default"><Check size={12} /> Default</span>}
                </div>
              </div>
              <h2>{entry.name}</h2>
              <p>{entry['street-address']}</p>
              <p>{entry['address-level2']} · {entry['postal-code']}</p>
              <p className="address-phone">{entry.tel}</p>
              <div className="address-actions">
                <button className="underlink" onClick={() => startEdit(entry)}>
                  <Pencil size={13} aria-hidden="true" /> Edit
                </button>
                {!entry.isDefault && (
                  <button className="underlink" onClick={() => onSetDefault(entry.id)}>Set default</button>
                )}
                <button className="underlink danger-link" onClick={() => onDeleteAddress(entry.id)}>
                  <Trash2 size={13} aria-hidden="true" /> Remove
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {orderAddresses.length > 0 && (
        <section className="past-addresses">
          <p className="eyebrow">Used in past orders</p>
          <div className="address-grid">
            {orderAddresses.map((addr, i) => (
              <article className="address-card address-card-muted" key={i}>
                <h2>{addr.name}</h2>
                <p>{addr['street-address']}, {addr['address-level2']} {addr['postal-code']}</p>
                <p className="address-phone">{addr.tel}</p>
                <button className="secondary" onClick={() => startNew(addr)}>
                  <Plus size={14} aria-hidden="true" /> Save to address book
                </button>
              </article>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}

export function SecurityView({ user, displayName, motion, setMotion, setView, onSaveName, onSignOut, flash }) {
  const [nameInput, setNameInput] = useState(displayName || '');
  const [nameBusy, setNameBusy] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwBusy, setPwBusy] = useState(false);
  const [pwError, setPwError] = useState('');
  const [sessionBusy, setSessionBusy] = useState(false);

  useEffect(() => { setNameInput(displayName || ''); }, [displayName]);

  async function submitName(event) {
    event.preventDefault();
    setNameBusy(true);
    try { await onSaveName(nameInput); }
    finally { setNameBusy(false); }
  }

  async function submitPassword(event) {
    event.preventDefault();
    setPwError('');
    if (newPassword !== confirmPassword) {
      setPwError('New passwords do not match.');
      return;
    }
    setPwBusy(true);
    try {
      await accountRequest('password', { currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      flash('Password updated and other sessions signed out.');
    } catch (err) {
      setPwError(err.message);
    } finally {
      setPwBusy(false);
    }
  }

  async function revokeOtherSessions() {
    setSessionBusy(true);
    try {
      const { revoked } = await accountRequest('logout-all');
      flash(revoked ? `Signed out ${revoked} other session${revoked === 1 ? '' : 's'}.` : 'No other active sessions found.');
    } catch (err) {
      flash(err.message);
    } finally {
      setSessionBusy(false);
    }
  }

  return (
    <main className="page simple account-shell">
      <button className="back" onClick={() => setView('account')}>← Account</button>
      <p className="eyebrow">My account</p>
      <h1>Security &amp; preferences</h1>

      <div className="security-grid">
        <form className="account-panel" onSubmit={submitName}>
          <p className="eyebrow">Profile</p>
          <h2>Display name</h2>
          <p className="account-panel-meta">Personalizes your greeting inside your pantry account ({user.email}).</p>
          <div className="form-grid single-col">
            <label>
              Your name
              <input
                maxLength={80}
                value={nameInput}
                placeholder="e.g. Aarav"
                onChange={e => setNameInput(e.target.value)}
              />
            </label>
          </div>
          <div className="account-panel-actions">
            <button className="primary" disabled={nameBusy}>{nameBusy ? 'Saving…' : 'Update name'}</button>
          </div>
        </form>

        <section className="account-panel">
          <p className="eyebrow">Password</p>
          <h2>Account security</h2>
          {user.admin ? (
            <p className="account-panel-meta">
              Administrator sign-in uses the server-side <code>BMC_ADMIN_EMAIL</code> and <code>BMC_ADMIN_PASSWORD</code> environment configuration.
            </p>
          ) : (
            <form onSubmit={submitPassword}>
              <div className="form-grid single-col">
                <label>
                  Current password
                  <input type="password" required autoComplete="current-password" value={currentPassword} onChange={e => setCurrentPassword(e.target.value)} />
                </label>
                <label>
                  New password (10+ characters)
                  <input type="password" required minLength={10} autoComplete="new-password" value={newPassword} onChange={e => setNewPassword(e.target.value)} />
                </label>
                <label>
                  Confirm new password
                  <input type="password" required minLength={10} autoComplete="new-password" value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} />
                </label>
              </div>
              {pwError && <p role="alert" className="form-error">{pwError}</p>}
              <div className="account-panel-actions">
                <button className="primary" disabled={pwBusy}>{pwBusy ? 'Updating…' : 'Change password'}</button>
              </div>
            </form>
          )}
        </section>

        <section className="account-panel">
          <p className="eyebrow">Sessions</p>
          <h2>Active devices</h2>
          <p className="account-panel-meta">Keep only this browser signed in, or sign out of your current session.</p>
          <div className="account-panel-actions">
            <button className="secondary" disabled={sessionBusy} onClick={revokeOtherSessions}>
              {sessionBusy ? 'Signing out…' : 'Sign out other devices'}
            </button>
            <button className="underlink danger-link" onClick={onSignOut}>Sign out this device</button>
          </div>
        </section>

        <section className="account-panel">
          <p className="eyebrow">Display</p>
          <h2>Motion preference</h2>
          <p className="account-panel-meta">Adjust animations and hero video playback on this device.</p>
          <div className="label-chips" role="group" aria-label="Motion preference">
            {[['system', 'System'], ['full', 'Full'], ['reduced', 'Reduced']].map(([value, label]) => (
              <button
                type="button"
                key={value}
                className={motion === value ? 'chip selected' : 'chip'}
                onClick={() => setMotion(value)}
              >
                {label}
              </button>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}

const PRESET_IMAGES = [
  ['/pantry/atta.jpg', 'Wheat Atta'],
  ['/pantry/besan.jpg', 'Besan'],
  ['/pantry/mustard.jpg', 'Mustard Oil'],
  ['/pantry/groundnut.jpg', 'Groundnut Oil'],
  ['/pantry/multigrain.jpg', 'Multigrain'],
  ['/pantry/ragi.jpg', 'Ragi']
];

const EMPTY_PRODUCT = {
  id: '',
  name: '',
  category: 'Flours',
  unit: '1 kg',
  price: '',
  old: '',
  image: '/pantry/atta.jpg',
  note: '',
  tags: 'Fresh batch'
};

export function AdminView({ inventory, setView, onSaveProduct, onDeleteProduct }) {
  const recentOrders = inventory.recentOrders || [];
  const catalogue = inventory.catalogue || [];
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_PRODUCT);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState('');
  const [deletingId, setDeletingId] = useState('');

  function startCreate() {
    setError('');
    setConfirmDeleteId('');
    setForm(EMPTY_PRODUCT);
    setEditing('new');
  }

  function startEdit(product) {
    setError('');
    setConfirmDeleteId('');
    setForm({
      id: product.id,
      name: product.name || '',
      category: product.category === 'Oils' ? 'Oils' : 'Flours',
      unit: product.unit || '1 kg',
      price: String(product.price ?? ''),
      old: product.old ? String(product.old) : '',
      image: product.image || '/pantry/atta.jpg',
      note: product.note || '',
      tags: Array.isArray(product.tags) ? product.tags.join(', ') : ''
    });
    setEditing(product.id);
  }

  async function submitProduct(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await onSaveProduct({
        id: editing === 'new' ? form.id : editing,
        name: form.name,
        category: form.category,
        unit: form.unit,
        price: Number(form.price),
        old: form.old === '' ? null : Number(form.old),
        image: form.image,
        note: form.note,
        tags: form.tags
      });
      setEditing(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function confirmDelete(id) {
    setDeletingId(id);
    try {
      await onDeleteProduct(id);
      if (editing === id) setEditing(null);
      setConfirmDeleteId('');
    } finally {
      setDeletingId('');
    }
  }

  const parsedPrice = Number(form.price);
  const largePack = form.category === 'Oils' ? '2 L' : '5 kg';
  const largePackPrice = Number.isFinite(parsedPrice) && parsedPrice > 0 ? Math.round(parsedPrice * 3.6) : null;

  return (
    <main className="page account-shell">
      <button className="back" onClick={() => setView('account')}>← Account</button>
      <p className="eyebrow">Admin portal</p>
      <h1>Pantry operations</h1>

      <div className="account-stats admin-stats">
        <div>
          <span className="stat-label">Customer accounts</span>
          <strong>{inventory.customers}</strong>
          <small>Registered in MongoDB</small>
        </div>
        <div>
          <span className="stat-label">Catalogue products</span>
          <strong>{inventory.products}</strong>
          <small>Active staples</small>
        </div>
        <div>
          <span className="stat-label">Confirmed orders</span>
          <strong>{inventory.ordersCount ?? 0}</strong>
          <small>Completed checkouts</small>
        </div>
        <div>
          <span className="stat-label">Demo order volume</span>
          <strong>{money(inventory.revenue ?? 0)}</strong>
          <small>Confirmed total</small>
        </div>
      </div>

      <section className="account-panel admin-catalogue-panel">
        <div className="account-panel-head">
          <div>
            <p className="eyebrow">Catalogue</p>
            <h2>Manage products</h2>
          </div>
          {editing === null && (
            <button className="primary" onClick={startCreate}>
              <Plus size={16} aria-hidden="true" /> Add product
            </button>
          )}
        </div>

        {editing !== null && (
          <form className="admin-product-form" onSubmit={submitProduct}>
            <div className="account-panel-head">
              <h3>{editing === 'new' ? 'New catalogue product' : `Editing: ${form.name || editing}`}</h3>
              <button type="button" className="underlink" onClick={() => setEditing(null)}>Cancel</button>
            </div>

            <div className="form-grid">
              <label className="span-2">
                Product name
                <input
                  required
                  minLength={2}
                  maxLength={100}
                  placeholder="e.g. Chakki Jowar Flour"
                  value={form.name}
                  onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                />
              </label>

              <label>
                Category
                <select
                  value={form.category}
                  onChange={e => setForm(f => ({
                    ...f,
                    category: e.target.value,
                    unit: f.unit === '1 kg' && e.target.value === 'Oils' ? '1 L' : f.unit === '1 L' && e.target.value === 'Flours' ? '1 kg' : f.unit
                  }))}
                >
                  <option value="Flours">Flours</option>
                  <option value="Oils">Oils</option>
                </select>
              </label>

              <label>
                Base pack unit
                <input
                  required
                  maxLength={20}
                  placeholder={form.category === 'Oils' ? '1 L' : '1 kg'}
                  value={form.unit}
                  onChange={e => setForm(f => ({ ...f, unit: e.target.value }))}
                />
              </label>

              <label>
                Selling price (INR)
                <input
                  required
                  type="number"
                  min={1}
                  max={100000}
                  step={1}
                  placeholder="95"
                  value={form.price}
                  onChange={e => setForm(f => ({ ...f, price: e.target.value }))}
                />
              </label>

              <label>
                Compare-at price (optional)
                <input
                  type="number"
                  min={2}
                  max={100000}
                  step={1}
                  placeholder="Leave blank if none"
                  value={form.old}
                  onChange={e => setForm(f => ({ ...f, old: e.target.value }))}
                />
              </label>

              <label className="span-2">
                Short description
                <input
                  required
                  minLength={2}
                  maxLength={200}
                  placeholder="Stoneground in small batches for everyday cooking"
                  value={form.note}
                  onChange={e => setForm(f => ({ ...f, note: e.target.value }))}
                />
              </label>

              <label>
                Tags (comma-separated)
                <input
                  maxLength={90}
                  placeholder="Bestseller, Wholegrain"
                  value={form.tags}
                  onChange={e => setForm(f => ({ ...f, tags: e.target.value }))}
                />
              </label>

              <label>
                Image path or URL
                <input
                  required
                  maxLength={300}
                  placeholder="/pantry/atta.jpg or https://..."
                  value={form.image}
                  onChange={e => setForm(f => ({ ...f, image: e.target.value }))}
                />
              </label>
            </div>

            <div className="admin-image-presets" role="group" aria-label="Choose pantry photo">
              {PRESET_IMAGES.map(([path, label]) => (
                <button
                  type="button"
                  key={path}
                  className={form.image === path ? 'preset-thumb selected' : 'preset-thumb'}
                  onClick={() => setForm(f => ({ ...f, image: path }))}
                >
                  <img src={path} alt="" width="36" height="36" />
                  <span>{label}</span>
                </button>
              ))}
            </div>

            {largePackPrice !== null && (
              <p className="account-panel-meta">
                Pack pricing preview: <strong>{form.unit || 'Base'}</strong> · {money(parsedPrice)} &nbsp;|&nbsp; <strong>{largePack}</strong> · {money(largePackPrice)}
              </p>
            )}

            {error && <p role="alert" className="form-error">{error}</p>}

            <div className="account-panel-actions">
              <button className="primary" disabled={busy}>
                {busy ? 'Saving…' : editing === 'new' ? 'Create product' : 'Save changes'}
              </button>
              <button type="button" className="secondary" onClick={() => setEditing(null)}>Cancel</button>
            </div>
          </form>
        )}

        {!catalogue.length ? (
          <p className="account-panel-meta">No products in the catalogue yet. Add your first product above.</p>
        ) : (
          <div className="admin-catalogue-list">
            {catalogue.map(product => (
              <article className="admin-product-row" key={product.id}>
                <img src={product.image} alt="" width="64" height="64" />
                <div className="admin-product-info">
                  <div className="admin-product-meta">
                    <span className="pill-tag">{product.category}</span>
                    <span>{product.unit}</span>
                    {product.tags?.map(tag => <span className="pill-tag pill-default" key={tag}>{tag}</span>)}
                  </div>
                  <strong>{product.name}</strong>
                  <small>{product.note}</small>
                </div>
                <div className="admin-product-price">
                  <strong>{money(product.price)}</strong>
                  {product.old && <small className="price-struck">{money(product.old)}</small>}
                </div>
                <div className="admin-product-actions">
                  {confirmDeleteId === product.id ? (
                    <>
                      <button
                        type="button"
                        className="danger-btn"
                        disabled={deletingId === product.id}
                        onClick={() => confirmDelete(product.id)}
                      >
                        {deletingId === product.id ? 'Deleting…' : 'Confirm delete'}
                      </button>
                      <button type="button" className="underlink" onClick={() => setConfirmDeleteId('')}>Cancel</button>
                    </>
                  ) : (
                    <>
                      <button type="button" className="secondary" onClick={() => startEdit(product)}>
                        <Pencil size={13} aria-hidden="true" /> Edit
                      </button>
                      <button type="button" className="underlink danger-link" onClick={() => setConfirmDeleteId(product.id)}>
                        <Trash2 size={13} aria-hidden="true" /> Delete
                      </button>
                    </>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="account-panel admin-orders-panel">
        <div className="account-panel-head">
          <div>
            <p className="eyebrow">Recent activity</p>
            <h2>Latest confirmed orders</h2>
          </div>
        </div>
        {!recentOrders.length ? (
          <p className="account-panel-meta">No confirmed orders have been placed yet.</p>
        ) : (
          <div className="admin-orders-list">
            {recentOrders.map(order => (
              <div className="admin-order-row" key={order.number}>
                <div>
                  <strong>{order.number}</strong>
                  <small>{order.email}{order.address?.['address-level2'] ? ` · ${order.address['address-level2']}` : ''}</small>
                </div>
                <div>
                  <span>{order.method}</span>
                  <small>{formatDate(order.createdAt) || 'Confirmed'}</small>
                </div>
                <div className="admin-order-amount">
                  <strong>{money(order.total)}</strong>
                  <small>{order.lines?.reduce((n, l) => n + l.qty, 0) || 0} items</small>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
