import { defineConfig, loadEnv } from 'vite';
import { checkoutHandler } from './server/nextpay.mjs';

export default defineConfig(({mode}) => {
  const env = loadEnv(mode, process.cwd(), 'NEXTPAY_');
  const api = checkoutHandler(() => process.env.NEXTPAY_TEST_KEY || env.NEXTPAY_TEST_KEY);
  const mount = server => { server.middlewares.use('/api/checkout', api); };
  return {plugins:[{name:'nextpay-checkout', configureServer:mount, configurePreviewServer:mount}]};
});
