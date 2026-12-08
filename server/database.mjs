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
      db.collection('orders').createIndex({email:1,status:1,createdAt:-1}),
      db.collection('products').bulkWrite(products.map((product,position) => ({updateOne:{
        filter:{_id:product.id},update:{$setOnInsert:{...product,position}},upsert:true
      }})))
    ]);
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
