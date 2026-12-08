import catalogue from './api/catalogue.mjs';
import { defineConfig, loadEnv } from 'vite';
import { checkoutHandler } from './server/nextpay.mjs';
import {auth} from './server/auth.mjs';

export default defineConfig(({mode}) => {
  const env = loadEnv(mode, process.cwd(), 'NEXTPAY_');
  const api = checkoutHandler(() => process.env.NEXTPAY_TEST_KEY || env.NEXTPAY_TEST_KEY);
  Object.assign(process.env,loadEnv(mode,process.cwd(),['BMC_','MONGODB_']));
  const mount = server => { server.middlewares.use('/api/catalogue',catalogue);server.middlewares.use('/api/auth',auth);server.middlewares.use('/api/checkout', api); };
  return {server:{fs:{deny:['.env','.env.*','*.{crt,pem}','**/.git/**','**/work/**','**/*.sqlite*']}},plugins:[{name:'nextpay-checkout', configureServer:mount, configurePreviewServer:mount}]};
});
