import { createApp } from './src/app.js';

const env = process.env;
const prod = env.NODE_ENV === 'production';
const { server, db } = createApp({
  dataDir: env.DATA_DIR || 'var',
  secure: env.COOKIE_SECURE ? env.COOKIE_SECURE === '1' : prod,
  trustProxy: env.TRUST_PROXY === '1',
});
const port = Number(env.PORT) || 3000;
server.listen(port, () => console.log(`Career Guide Liberia is running on http://localhost:${port}`));
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { server.close(() => { db.close(); process.exit(0); }); server.closeIdleConnections(); setTimeout(() => process.exit(0), 5000).unref(); });
