# Store database

The Vercel project needs a server-side `MONGODB_URI` pointing to a persistent MongoDB deployment. In Atlas, create a database user with read and write access to `bhai_miyan_chakki` and configure network access for the Vercel deployment. Enter its driver connection string in the BMC project's Production environment variables and redeploy. For Preview deployments, use a separate database. Set `MONGODB_DATABASE` to override the default database name. Keep these settings server-side.

For local development, start MongoDB on port 27017 or set `MONGODB_URI` in the ignored `.env.local`, then run `npm ci` and `npm run dev`. The first database connection seeds the sample catalogue and creates indexes. Existing catalogue documents retain their prices and descriptions.

MongoDB stores customer accounts with salted password hashes, expiring sessions, account bags and wishlists, catalogue records, and orders with item prices, delivery addresses, totals, and payment references. Account history includes confirmed orders. The server saves pending NextPay attempts before requesting capture so the same attempt can be retried. Set `NEXTPAY_TEST_KEY` for sandbox payments and the existing `BMC_ADMIN_EMAIL` and `BMC_ADMIN_PASSWORD` variables for administrator access.

This change starts account storage in MongoDB. Old local SQLite accounts and browser-only bags or orders require a separate migration with verified ownership. The motion preference remains a device setting.
