import { timingSafeEqual } from 'node:crypto';
import { products, packPrice } from '../src/catalogue.mjs';
import { database, profile } from './database.mjs';
import { identity } from './auth.mjs';

const defaultOrigin = 'https://nextpay-theta.vercel.app';
const bad = (status, message) => ({status, body: {error: message}});
const isValidKey = key => /^np_(test|live)_[a-f0-9]{48}$/.test(key || '');
const keyMode = key => String(key || '').startsWith('np_live_') ? 'live' : 'sandbox';

function nextpayOrigin() {
  const raw = process.env.NEXTPAY_ORIGIN?.trim();
  if (!raw) return defaultOrigin;
  try { return new URL(raw).origin; } catch { return defaultOrigin; }
}

function safeEqual(a, b) {
  const left = Buffer.from(String(a), 'utf8');
  const right = Buffer.from(String(b), 'utf8');
  return left.length === right.length && timingSafeEqual(left, right);
}

export async function capture(input, key, send = fetch, catalogue = products) {
  if (!isValidKey(key)) {
    return bad(503, 'NextPay needs a valid API key. You can still choose demo cash on delivery.');
  }
  const { attempt, lines, expectedPaise } = input || {};
  if (typeof attempt !== 'string' || !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(attempt)
      || !Array.isArray(lines) || !lines.length || lines.length > 60) {
    return bad(400, 'Please review the items in your bag.');
  }
  let amount = 0;
  for (const item of lines) {
    const product = catalogue.find(p => p.id === item?.id && p.unit===item.variant) || catalogue.find(p => p.id === item?.id);
    if (!product || !Number.isSafeInteger(item.qty) || item.qty < 1 || item.qty > 10000) {
      return bad(400, 'An item or quantity is unavailable.');
    }
    try { amount += packPrice(product, item.variant) * 100 * item.qty; }
    catch { return bad(400, 'Please select an available pack size.'); }
  }
  if (amount !== expectedPaise || amount > 10000000000) return bad(409, 'Your bag total has changed. Review your bag before paying.');
  const reference = 'BMC-' + attempt;
  try {
    const response = await send(nextpayOrigin() + '/api/payments', {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(12000),
      headers: {'Content-Type':'application/json', Authorization:'Bearer ' + key, 'Idempotency-Key':reference},
      body: JSON.stringify({amount, currency:'INR', reference})
    });
    if (!response.ok) return bad(502, response.status === 401 || response.status === 403
      ? 'NextPay rejected the merchant API key. Update NEXTPAY_TEST_KEY with an active key from your NextPay workspace.'
      : 'NextPay could not confirm this payment. Retry with the same bag.');
    const payment = await response.json();
    if (payment?.kind !== 'pay' || payment.status !== 'captured' || payment.label !== reference
        || !/^pay_[a-f0-9]{48}$/.test(payment.id) || Number(payment.amount) !== amount
        || (payment.currency !== undefined && payment.currency !== 'INR')) {
      return bad(502, 'NextPay did not confirm a matching capture. Your bag has been kept.');
    }
    return {status:200, body:{number:reference, paymentId:payment.id, total:amount/100, method:keyMode(key)==='live'?'NextPay':'NextPay sandbox'}};
  } catch {
    return bad(502, 'Payment confirmation is unavailable. Retry with the same bag to check the original payment.');
  }
}

export async function createCheckoutOrder(order, key, send = fetch) {
  if (!isValidKey(key)) {
    return bad(503, 'NextPay needs a valid API key. You can still choose demo cash on delivery.');
  }
  const origin = nextpayOrigin();
  const amount = Math.round(order.total * 100);
  if (order.nextpayOrderId) {
    return {
      status: 200,
      body: {
        status: 'created',
        number: order.number,
        total: order.total,
        amount,
        currency: 'INR',
        nextpay: {
          origin,
          sdkUrl: origin + '/sdk/checkout.js',
          order_id: order.nextpayOrderId,
          session_token: order.nextpaySessionToken || '',
          checkoutUrl: order.nextpayCheckoutUrl || `${origin}/checkout/${encodeURIComponent(order.nextpayOrderId)}`,
          embedUrl: order.nextpayEmbedUrl || '',
          key: order.nextpayPublicKey || '',
          mode: keyMode(key)
        }
      }
    };
  }
  try {
    const response = await send(origin + '/api/payments', {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(12000),
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + key,
        'Idempotency-Key': order.number
      },
      body: JSON.stringify({
        mode: 'checkout',
        amount,
        currency: 'INR',
        reference: order.number,
        name: 'Bhai Miyan Chakki',
        description: 'Order ' + order.number
      })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      return bad(502, response.status === 401 || response.status === 403
        ? 'NextPay rejected the merchant API key. Update NEXTPAY_TEST_KEY with an active key from your NextPay workspace.'
        : data?.error || 'NextPay could not create a checkout order. Please retry.');
    }
    const orderObj = data?.order && typeof data.order === 'object' ? data.order : data;
    const orderId = String(orderObj?.order_id || orderObj?.id || data?.order_id || data?.id || '').trim();
    if (!orderId) {
      return bad(502, 'NextPay did not return an order ID for checkout.');
    }
    if (orderObj?.amount !== undefined && Number(orderObj.amount) !== amount) {
      return bad(502, 'NextPay returned an order amount mismatch.');
    }
    const sessionToken = String(data?.session_token || data?.sessionToken || orderObj?.session_token || '');
    const checkoutUrl = String(data?.checkoutUrl || data?.checkout_url || orderObj?.checkoutUrl || `${origin}/checkout/${encodeURIComponent(orderId)}`);
    const embedUrl = String(data?.embedUrl || data?.embed_url || orderObj?.embedUrl || '');
    let publicKey = String(data?.public_key || data?.key || orderObj?.public_key || '');
    if (/^np_(test|live)_/.test(publicKey)) publicKey = '';

    return {
      status: 200,
      orderPatch: {
        nextpayOrderId: orderId,
        nextpaySessionToken: sessionToken,
        nextpayCheckoutUrl: checkoutUrl,
        nextpayEmbedUrl: embedUrl,
        nextpayPublicKey: publicKey,
        nextpayMode: keyMode(key)
      },
      body: {
        status: 'created',
        number: order.number,
        total: order.total,
        amount,
        currency: 'INR',
        nextpay: {
          origin,
          sdkUrl: origin + '/sdk/checkout.js',
          order_id: orderId,
          session_token: sessionToken,
          checkoutUrl,
          embedUrl,
          key: publicKey,
          mode: keyMode(key)
        }
      }
    };
  } catch {
    return bad(502, 'NextPay checkout is temporarily unreachable. Please retry in a moment.');
  }
}

export async function verifyCheckoutOrder(order, input, key, send = fetch) {
  if (!isValidKey(key)) {
    return bad(503, 'NextPay needs a valid API key.');
  }
  const expectedOrderId = order.nextpayOrderId || String(input?.nextpay_order_id || '').trim();
  if (!expectedOrderId) {
    return bad(400, 'No NextPay order was initialized for this checkout.');
  }
  if (input?.nextpay_order_id && order.nextpayOrderId && String(input.nextpay_order_id).trim() !== order.nextpayOrderId) {
    return bad(409, 'Payment order mismatch.');
  }
  const origin = nextpayOrigin();
  const expectedPaise = Math.round(order.total * 100);
  try {
    const response = await send(`${origin}/api/payments?order_id=${encodeURIComponent(expectedOrderId)}`, {
      method: 'GET',
      redirect: 'error',
      signal: AbortSignal.timeout(12000),
      headers: { Authorization: 'Bearer ' + key }
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      return bad(502, response.status === 401 || response.status === 403
        ? 'NextPay rejected the merchant API key while verifying payment.'
        : data?.error || 'Could not verify payment with NextPay. Retry to confirm status.');
    }
    const record = data?.order && typeof data.order === 'object' ? data.order : data;
    const payment = data?.payment && typeof data.payment === 'object' ? data.payment : (record?.payment || record);
    const verifiedOrderId = String(record?.order_id || record?.id || data?.order_id || expectedOrderId);
    if (verifiedOrderId !== expectedOrderId) {
      return bad(502, 'NextPay returned a mismatched order reference.');
    }
    const verifiedAmount = payment?.amount ?? record?.amount ?? data?.amount;
    if (verifiedAmount !== undefined && Number(verifiedAmount) !== expectedPaise) {
      return bad(409, 'NextPay verified amount does not match your order total.');
    }
    const currency = payment?.currency ?? record?.currency ?? data?.currency;
    if (currency !== undefined && currency !== 'INR') {
      return bad(502, 'Unsupported payment currency returned by NextPay.');
    }
    const ref = record?.label ?? record?.reference ?? payment?.label;
    if (ref !== undefined && ref !== order.number) {
      return bad(502, 'NextPay order reference does not match this BMC order.');
    }
    const verifiedSig = String(payment?.signature || record?.signature || data?.signature || '');
    const clientSig = String(input?.nextpay_signature || '');
    if (verifiedSig && clientSig && !safeEqual(verifiedSig, clientSig)) {
      return bad(409, 'NextPay payment signature mismatch.');
    }

    const status = String(payment?.status || record?.status || data?.status || '').toLowerCase();
    if (status === 'pending' || status === 'processing' || status === 'created') {
      return {
        status: 202,
        body: {
          status: 'pending',
          number: order.number,
          message: 'Payment is awaiting confirmation from NextPay. Check status again in a moment.'
        }
      };
    }
    if (status !== 'captured' && status !== 'paid' && status !== 'succeeded') {
      return bad(402, 'Payment was not completed in NextPay. Please retry with a payment method.');
    }

    const paymentId = String(
      payment?.paymentId || payment?.payment_id || record?.paymentId || record?.payment_id ||
      data?.paymentId || input?.nextpay_payment_id || expectedOrderId
    );
    const paidMethod = String(payment?.method || record?.method || input?.method || '');
    return {
      status: 200,
      paymentId,
      paidMethod,
      signatureVerified: Boolean(verifiedSig && (!clientSig || safeEqual(verifiedSig, clientSig)))
    };
  } catch {
    return bad(502, 'Payment verification is temporarily unavailable. Retry to check the original payment.');
  }
}

export function checkoutHandler(getKey) {
  return async (req, res) => {
    const reply = ({status,body}) => {
      res.writeHead(status, {'Content-Type':'application/json', 'Cache-Control':'no-store'});
      res.end(JSON.stringify(body));
    };
    if (req.method !== 'POST') return reply(bad(405,'Use POST.'));

    if (req.headers['sec-fetch-site'] === 'cross-site') return reply(bad(403,'Open checkout from the storefront.'));
    if (req.headers['content-type']?.split(';')[0] !== 'application/json') return reply(bad(415,'JSON is required.'));
    try {
      let body = req.body;
      if (body === undefined) {
        const chunks = [];
        let length = 0;
        for await (const chunk of req) {
          length += chunk.length;
          if (length > 16384) return reply(bad(413,'Bag is too large.'));
          chunks.push(chunk);
        }
        body = Buffer.concat(chunks).toString('utf8');
      }
      if (Buffer.isBuffer(body)) body = body.toString('utf8');
      if (typeof body === 'string') body = JSON.parse(body);
      const user=await identity(req);
      if(!user)return reply(bad(401,'Please sign in before checking out.'));
      return reply(await placeOrder(user.email,body,getKey()));
    } catch (error) { return reply(error instanceof SyntaxError?bad(400,'Invalid checkout request.'):bad(503,'Order storage is unavailable. Retry the same order.')); }
  };
}

async function placeOrder(email, input, key) {
  const {action = 'create', attempt, method, address, expectedPaise} = input || {};
  if(typeof attempt!=='string' || !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(attempt)) {
    return bad(400,'Please review the order.');
  }
  const db=await database(), orders=db.collection('orders');
  const number='BMC-'+attempt;

  if (action === 'verify') {
    let order = await orders.findOne({_id: number});
    if (!order || order.email !== email) return bad(404, 'Checkout order not found.');
    if (order.status === 'confirmed') {
      await db.collection('profiles').updateOne({_id:email,revision:order.revision},{$set:{cart:[]},$inc:{revision:1}});
      return {status:200, body:{status:'confirmed', number, total:order.total, method:order.methodLabel||order.method, paymentId:order.paymentId, paymentMethod:order.paymentMethod||''}};
    }
    if (order.method !== 'NextPay') return bad(400, 'This order does not use NextPay.');
    const verified = await verifyCheckoutOrder(order, input, key);
    if (verified.status !== 200) return verified;
    const methodLabel = keyMode(key) === 'live' ? 'NextPay' : 'NextPay sandbox';
    await orders.updateOne(
      {_id: number, status: 'pending'},
      {$set: {
        status: 'confirmed',
        paymentId: verified.paymentId,
        paymentMethod: verified.paidMethod,
        methodLabel,
        signatureVerified: verified.signatureVerified,
        confirmedAt: new Date()
      }}
    );
    order = await orders.findOne({_id: number});
    await db.collection('profiles').updateOne({_id:email,revision:order.revision},{$set:{cart:[]},$inc:{revision:1}});
    return {status:200, body:{status:'confirmed', number, total:order.total, method:methodLabel, paymentId:order.paymentId, paymentMethod:order.paymentMethod||''}};
  }

  if(!['NextPay','Cash on delivery'].includes(method))return bad(400,'Please review the order.');
  const fields=['name','tel','street-address','address-level2','postal-code'];
  if(fields.some(field=>typeof address?.[field]!=='string'||!address[field].trim()||address[field].length>250)
    || !/^\d{10}$/.test(address.tel)||!/^\d{6}$/.test(address['postal-code']))return bad(400,'Please check the delivery address.');
  const delivery=Object.fromEntries(fields.map(field=>[field,address[field].trim()]));
  let order=await orders.findOne({_id:number});
  if(!order){
    const {cart,revision}=await profile(db,email);
    const catalogue=await db.collection('products').find().toArray();
    const lines=[];
    for(const {id,qty,variant} of cart){
      const product=catalogue.find(p=>p.id===id);
      if(!product)return bad(409,'An item in your bag is no longer in the catalogue. Please review your bag.');
      lines.push({id,name:product.name,variant,qty,unitPrice:packPrice(product,variant)});
    }
    const total=lines.reduce((sum,line)=>sum+line.unitPrice*line.qty,0);
    if(!lines.length || total*100!==expectedPaise)return bad(409,'Your bag changed. Review it before checkout.');
    await orders.updateOne({_id:number},{$setOnInsert:{number,email,method,address:delivery,createdAt:new Date(),revision,lines,total,status:'pending'}},{upsert:true});
    order=await orders.findOne({_id:number});
  }
  if(order.email!==email || order.method!==method || order.total*100!==expectedPaise ||
    fields.some(field=>order.address[field]!==delivery[field]))return bad(409,'The order details have changed.');
  if(order.status==='confirmed'){
    await db.collection('profiles').updateOne({_id:email,revision:order.revision},{$set:{cart:[]},$inc:{revision:1}});
    return {status:200,body:{status:'confirmed', number,total:order.total,method:order.methodLabel||order.method,paymentId:order.paymentId,paymentMethod:order.paymentMethod||''}};
  }
  if(method==='NextPay'){
    const created=await createCheckoutOrder(order, key);
    if(created.status!==200)return created;
    if(created.orderPatch){
      await orders.updateOne({_id:number,status:'pending'},{$set:created.orderPatch});
    }
    return {status:200, body:created.body};
  }
  await orders.updateOne({_id:number,status:'pending'},{$set:{status:'confirmed',paymentId:null,confirmedAt:new Date()}});
  order=await orders.findOne({_id:number});
  await db.collection('profiles').updateOne({_id:email,revision:order.revision},{$set:{cart:[]},$inc:{revision:1}});
  return {status:200,body:{status:'confirmed', number,total:order.total,method,paymentId:order.paymentId}};
}
