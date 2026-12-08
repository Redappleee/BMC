import { products, packPrice } from '../src/catalogue.mjs';
import {identity} from './auth.mjs';

const paymentsUrl = 'https://nextpay-theta.vercel.app/api/payments';
const bad = (status, message) => ({status, body: {error: message}});

export async function capture(input, key, send = fetch) {
  if (!/^np_test_[a-f0-9]{48}$/.test(key || '')) {
    return bad(503, 'NextPay needs a sandbox key. You can still choose demo cash on delivery.');
  }
  const { attempt, lines, expectedPaise } = input || {};
  if (typeof attempt !== 'string' || !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(attempt)
      || !Array.isArray(lines) || !lines.length || lines.length > 60) {
    return bad(400, 'Please review the items in your bag.');
  }
  let amount = 0;
  for (const item of lines) {
    const product = products.find(p => p.id === item?.id);
    if (!product || !Number.isSafeInteger(item.qty) || item.qty < 1 || item.qty > 10000) {
      return bad(400, 'An item or quantity is unavailable.');
    }
    try { amount += packPrice(product, item.variant) * 100 * item.qty; }
    catch { return bad(400, 'Please select an available pack size.'); }
  }
  if (amount !== expectedPaise || amount > 10000000000) return bad(409, 'Your bag total has changed. Review your bag before paying.');
  const reference = 'BMC-' + attempt;
  try {
    const response = await send(paymentsUrl, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(12000),
      headers: {'Content-Type':'application/json', Authorization:'Bearer ' + key, 'Idempotency-Key':reference},
      body: JSON.stringify({amount, currency:'INR', reference})
    });
    if (!response.ok) return bad(502, response.status === 401 || response.status === 403
      ? 'NextPay rejected the merchant key. Please check the sandbox configuration.'
      : 'NextPay could not confirm this payment. Retry with the same bag.');
    const payment = await response.json();
    if (payment?.kind !== 'pay' || payment.status !== 'captured' || payment.label !== reference
        || !/^pay_[a-f0-9]{48}$/.test(payment.id) || Number(payment.amount) !== amount
        || (payment.currency !== undefined && payment.currency !== 'INR')) {
      return bad(502, 'NextPay did not confirm a matching capture. Your bag has been kept.');
    }
    return {status:200, body:{number:reference, paymentId:payment.id, total:amount/100, method:'NextPay sandbox'}};
  } catch {
    return bad(502, 'Payment confirmation is unavailable. Retry with the same bag to check the original payment.');
  }
}

export function checkoutHandler(getKey) {
  return async (req, res) => {
    const reply = ({status,body}) => {
      res.writeHead(status, {'Content-Type':'application/json', 'Cache-Control':'no-store'});
      res.end(JSON.stringify(body));
    };
    if (req.method !== 'POST') return reply(bad(405,'Use POST.'));
    if (!identity(req)) return reply(bad(401,'Please sign in before checking out.'));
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
      return reply(await capture(body, getKey()));
    } catch { return reply(bad(400,'Invalid checkout request.')); }
  };
}
