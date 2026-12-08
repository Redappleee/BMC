import { checkoutHandler } from '../server/nextpay.mjs';

export default checkoutHandler(() => process.env.NEXTPAY_TEST_KEY);
