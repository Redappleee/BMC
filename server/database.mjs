import { MongoClient } from 'mongodb';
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
  return await db.collection('profiles').findOne({_id:email}) || {revision:0,cart:[],wish:[]};
}

export async function changeProfile(db,email,data) {
  const product = typeof data.id==='string' && await db.collection('products').findOne({_id:data.id});
  if (!product) return null;
  const collection=db.collection('profiles');
  await collection.updateOne({_id:email},{$setOnInsert:{revision:0,cart:[],wish:[]}}, {upsert:true});
  for(let retry=0;retry<8;retry++){
    const current=await profile(db,email);
    let {cart,wish}=current;
    if(data.action==='wish'){
      if(typeof data.saved!=='boolean')return null;
      wish=data.saved?[...new Set([...wish,product.id])]:wish.filter(id=>id!==product.id);
    }else{
      if(![1,-1].includes(data.delta))return null;
      let unitPrice;
      try {unitPrice=packPrice(product,data.variant);}catch{return null;}
      cart=cart.map(line=>({...line}));
      const line=cart.find(line=>line.id===product.id && line.variant===data.variant);
      if(line)line.qty+=data.delta;
      else if(data.delta===1)cart.push({id:product.id,variant:data.variant,qty:1,unitPrice});
      cart=cart.filter(line=>line.qty>0);
      if(cart.some(line=>line.qty>10000))return null;
    }
    const changed=await collection.updateOne({_id:email,revision:current.revision},{$set:{cart,wish},$inc:{revision:1}});
    if(changed.modifiedCount)return {cart,wish,revision:current.revision+1};
  }
  throw Error('Cart busy');
}
