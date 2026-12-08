import { MongoClient } from 'mongodb';
import { randomUUID } from 'node:crypto';
import { products, packPrice } from '../src/catalogue.mjs';

let connection;
async function connect() {
  const uri = process.env.MONGODB_URI?.trim() || (!process.env.VERCEL && 'mongodb://127.0.0.1:27017');
  if (!uri) throw Error('MongoDB connection required');
  const client = new MongoClient(uri, { maxPoolSize: 8, serverSelectionTimeoutMS: 5000 });
  try {
    await client.connect();
    const db = client.db(process.env.MONGODB_DATABASE?.trim() || 'bhai_miyan_chakki');
    await Promise.all([
      db.collection('sessions').createIndex({expires:1}, {expireAfterSeconds:0}),
      db.collection('orders').createIndex({email:1,status:1,createdAt:-1})
    ]);
    const seeded = await db.collection('meta').findOne({ _id: 'catalogue' });
    if (!seeded) {
      await db.collection('products').bulkWrite(products.map((product,position) => ({updateOne:{
        filter:{_id:product.id},update:{$setOnInsert:{...product,position}},upsert:true
      }})));
      await db.collection('meta').updateOne({ _id: 'catalogue' }, { $setOnInsert: { seededAt: new Date() } }, { upsert: true });
    }
    return db;
  } catch (error) { await client.close(); throw error; }
}
export function database() {
  connection ??= connect().catch(error => {
    connection=undefined;
    // Driver messages may include connection details. Log only diagnostic codes.
    const servers=Array.from(error.reason?.servers?.values?.() || []);
    console.error('Store database initialization failed', {
      type:error.name, code:error.code, cause:error.cause?.code,
      servers:servers.map(({error:e})=>({type:e?.name,code:e?.code,cause:e?.cause?.code}))
    });
    throw error;
  });
  return connection;
}

export async function profile(db,email) {
  // The email index is the document's unique primary key.
  const doc = await db.collection('profiles').findOne({_id:email});
  return {
    revision: doc?.revision ?? 0,
    cart: doc?.cart || [],
    wish: doc?.wish || [],
    addresses: doc?.addresses || [],
    displayName: doc?.displayName || ''
  };
}

function cleanAddressInput(input) {
  const fields = ['name', 'tel', 'street-address', 'address-level2', 'postal-code'];
  if (!input || fields.some(field => typeof input[field] !== 'string' || !input[field].trim() || input[field].length > 250)) {
    return null;
  }
  const tel = input.tel.trim();
  const postal = input['postal-code'].trim();
  if (!/^\d{10}$/.test(tel) || !/^\d{6}$/.test(postal)) return null;
  const label = typeof input.label === 'string' && input.label.trim() ? input.label.trim().slice(0, 30) : 'Home';
  const entry = Object.fromEntries(fields.map(field => [field, input[field].trim()]));
  entry.label = label;
  return entry;
}

function mergeCartItems(cart, items, catalogue) {
  const next = cart.map(line => ({...line}));
  for (const item of items) {
    const product = catalogue.find(p => p._id === item.id || p.id === item.id);
    if (!product || !Number.isSafeInteger(item.qty) || item.qty < 1) continue;
    let unitPrice;
    try { unitPrice = packPrice(product, item.variant); } catch { continue; }
    const existing = next.find(line => line.id === product.id && line.variant === item.variant);
    if (existing) existing.qty = Math.min(10000, existing.qty + item.qty);
    else next.push({id: product.id, variant: item.variant, qty: Math.min(10000, item.qty), unitPrice});
  }
  return next;
}

function cleanProductInput(input, fallbackId = '') {
  if (!input || typeof input !== 'object') return { error: 'Enter product details.' };
  const name = typeof input.name === 'string' ? input.name.trim() : '';
  const category = input.category === 'Oils' ? 'Oils' : input.category === 'Flours' ? 'Flours' : '';
  const unit = typeof input.unit === 'string' ? input.unit.trim() : '';
  const note = typeof input.note === 'string' ? input.note.trim() : '';
  const image = typeof input.image === 'string' ? input.image.trim() : '';
  const price = Number(input.price);
  const oldRaw = input.old === '' || input.old === null || input.old === undefined ? null : Number(input.old);

  if (name.length < 2 || name.length > 100) return { error: 'Product name must be 2 to 100 characters.' };
  if (!category) return { error: 'Choose Flours or Oils as the category.' };
  if (!unit || unit.length > 20) return { error: 'Enter a base pack unit (e.g. 1 kg or 1 L).' };
  if (!Number.isSafeInteger(price) || price < 1 || price > 100000) return { error: 'Enter a whole-number price between ₹1 and ₹1,00,000.' };
  if (oldRaw !== null && (!Number.isSafeInteger(oldRaw) || oldRaw <= price || oldRaw > 100000)) {
    return { error: 'Compare-at price must be higher than the selling price.' };
  }
  if (note.length < 2 || note.length > 200) return { error: 'Description must be 2 to 200 characters.' };
  const validImage = /^\/pantry\/[a-z0-9._-]+$/i.test(image) || /^https:\/\/\S+$/i.test(image);
  if (!validImage || image.length > 300) return { error: 'Enter a /pantry/... path or an https:// image URL.' };

  const rawTags = Array.isArray(input.tags)
    ? input.tags
    : String(input.tags || '').split(',');
  const tags = rawTags.map(t => String(t).trim().slice(0, 30)).filter(Boolean).slice(0, 3);
  if (!tags.length) tags.push('Fresh batch');

  const rawId = typeof input.id === 'string' && input.id.trim() ? input.id.trim() : fallbackId || name;
  const id = rawId.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48);
  if (id.length < 2) return { error: 'Enter a valid product ID or name.' };

  const product = { id, name, category, price, unit, image, note, tags };
  if (oldRaw !== null) product.old = oldRaw;
  return { product };
}

export async function listCatalogue(db) {
  return db.collection('products').find({}, { projection: { _id: 0 } }).sort({ position: 1, name: 1 }).toArray();
}

export async function saveProduct(db, input) {
  const existing = typeof input?.id === 'string' && input.id.trim()
    ? await db.collection('products').findOne({ _id: input.id.trim() })
    : null;
  const parsed = cleanProductInput(input, existing?._id || '');
  if (parsed.error) return { error: parsed.error };
  const { product } = parsed;

  if (existing) {
    const updateDoc = { $set: { ...product, position: existing.position ?? 0 } };
    if (product.old === undefined) updateDoc.$unset = { old: '' };
    await db.collection('products').updateOne({ _id: existing._id }, updateDoc);
  } else {
    const duplicate = await db.collection('products').findOne({ _id: product.id });
    const finalId = duplicate ? `${product.id.slice(0, 40)}-${randomUUID().slice(0, 6)}` : product.id;
    const last = await db.collection('products').find({}, { projection: { position: 1 } }).sort({ position: -1 }).limit(1).toArray();
    const position = (last[0]?.position ?? -1) + 1;
    product.id = finalId;
    await db.collection('products').insertOne({ _id: finalId, ...product, position });
  }
  await db.collection('meta').updateOne({ _id: 'catalogue' }, { $setOnInsert: { seededAt: new Date() } }, { upsert: true });
  return { product, catalogue: await listCatalogue(db) };
}

export async function deleteProduct(db, id) {
  if (typeof id !== 'string' || !id.trim()) return null;
  const cleanId = id.trim();
  const deleted = await db.collection('products').deleteOne({ _id: cleanId });
  if (!deleted.deletedCount) return null;
  await db.collection('meta').updateOne({ _id: 'catalogue' }, { $setOnInsert: { seededAt: new Date() } }, { upsert: true });
  await db.collection('profiles').updateMany(
    { $or: [{ 'cart.id': cleanId }, { wish: cleanId }] },
    { $pull: { cart: { id: cleanId }, wish: cleanId }, $inc: { revision: 1 } }
  );
  return { catalogue: await listCatalogue(db) };
}

export async function changeProfile(db,email,data) {
  const isBagOrWish = data.action === 'wish' || data.action === 'bag';
  const product = isBagOrWish && typeof data.id==='string' && await db.collection('products').findOne({_id:data.id});
  if (isBagOrWish && !product) return null;

  let reorderOrder = null;
  let catalogue = null;
  if (data.action === 'reorder') {
    if (typeof data.number !== 'string' || !data.number.trim()) return null;
    reorderOrder = await db.collection('orders').findOne({number: data.number.trim(), email, status: 'confirmed'});
    if (!reorderOrder?.lines?.length) return null;
    catalogue = await db.collection('products').find().toArray();
  }

  let parsedAddress = null;
  if (data.action === 'address-save') {
    parsedAddress = cleanAddressInput(data.address);
    if (!parsedAddress) return null;
  }

  const collection=db.collection('profiles');
  await collection.updateOne({_id:email},{$setOnInsert:{revision:0,cart:[],wish:[],addresses:[],displayName:''}}, {upsert:true});
  for(let retry=0;retry<8;retry++){
    const current=await profile(db,email);
    let {cart,wish,addresses,displayName}=current;
    if(data.action==='wish'){
      if(typeof data.saved!=='boolean')return null;
      wish=data.saved?[...new Set([...wish,product.id])]:wish.filter(id=>id!==product.id);
    }else if(data.action==='bag'){
      if(![1,-1].includes(data.delta))return null;
      let unitPrice;
      try {unitPrice=packPrice(product,data.variant);}catch{return null;}
      cart=cart.map(line=>({...line}));
      const line=cart.find(line=>line.id===product.id && line.variant===data.variant);
      if(line)line.qty+=data.delta;
      else if(data.delta===1)cart.push({id:product.id,variant:data.variant,qty:1,unitPrice});
      cart=cart.filter(line=>line.qty>0);
      if(cart.some(line=>line.qty>10000))return null;
    }else if(data.action==='reorder'){
      cart = mergeCartItems(cart, reorderOrder.lines, catalogue);
    }else if(data.action==='profile-name'){
      if(typeof data.displayName!=='string')return null;
      displayName = data.displayName.trim().slice(0, 80);
    }else if(data.action==='address-save'){
      const id = typeof data.address.id === 'string' && data.address.id.trim() ? data.address.id.trim().slice(0, 64) : randomUUID();
      const exists = addresses.some(a => a.id === id);
      if (!exists && addresses.length >= 10) return null;
      const makeDefault = Boolean(data.address.isDefault) || addresses.length === 0;
      const nextEntry = {...parsedAddress, id, isDefault: makeDefault};
      addresses = exists
        ? addresses.map(a => a.id === id ? nextEntry : (makeDefault ? {...a, isDefault: false} : a))
        : [...(makeDefault ? addresses.map(a => ({...a, isDefault: false})) : addresses), nextEntry];
    }else if(data.action==='address-delete'){
      if(typeof data.id!=='string'||!data.id.trim())return null;
      addresses = addresses.filter(a => a.id !== data.id);
      if (addresses.length && !addresses.some(a => a.isDefault)) {
        addresses = addresses.map((a, i) => ({...a, isDefault: i === 0}));
      }
    }else if(data.action==='address-default'){
      if(typeof data.id!=='string'||!addresses.some(a => a.id === data.id))return null;
      addresses = addresses.map(a => ({...a, isDefault: a.id === data.id}));
    }else{
      return null;
    }
    const changed=await collection.updateOne({_id:email,revision:current.revision},{$set:{cart,wish,addresses,displayName},$inc:{revision:1}});
    if(changed.modifiedCount)return {cart,wish,addresses,displayName,revision:current.revision+1};
  }
  throw Error('Cart busy');
}
