// Usage: npm run set-role -- 0886123456 admin
import { openDb } from '../src/db.js';
import { normLogin } from '../src/security.js';

const [who, role] = process.argv.slice(2);
if (!who || !['admin', 'mentor', 'user'].includes(role)) { console.error('Usage: npm run set-role -- <phone or email> <admin|mentor|user>'); process.exit(1); }
const db = openDb(process.env.DATA_DIR || 'var');
const done = db.run('UPDATE users SET role = ? WHERE login = ?', role, normLogin(who)).changes;
db.close();
if (!done) { console.error('No account uses that phone number or email. Make the account on the website first.'); process.exit(1); }
console.log(`Done. ${normLogin(who)} is now: ${role}`);
