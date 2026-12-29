/**
 * DESTRUCTIVE: wipes all business data (dealers, users, test drives, customers, etc.)
 * from the MongoDB database in apps/api/.env and deletes non-superadmin Firebase Auth
 * users. Superadmin user_roles/profiles and Firebase logins are kept.
 *
 * A full EJSON backup is written to ~/autoadvant-backups/ before anything is deleted.
 *
 * Usage (from repo root):
 *   npm run reset:db -w @showroom/api -- --confirm=<database-name>
 *
 * Add --keep-auth to leave Firebase Auth users untouched.
 */

import 'dotenv/config';
import mongoose from 'mongoose';
import { mkdir, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import path from 'node:path';
import { getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { env } from '../config/env.js';
import { initFirebaseAdmin } from '../config/firebaseAdmin.js';

const SUPERADMIN_ROLES = ['superadmin', 'super_admin'];
const args = process.argv.slice(2);
const confirm = args.find((arg) => arg.startsWith('--confirm='))?.split('=')[1];
const keepAuth = args.includes('--keep-auth');

async function main() {
  if (!env.mongoUri) throw new Error('MONGODB_URI is not set');
  await mongoose.connect(env.mongoUri);
  const db = mongoose.connection.db;
  if (!db) throw new Error('MongoDB connection has no database');

  console.log(`Database: ${db.databaseName}`);
  console.log(`Firebase project: ${env.firebaseProjectId || '(not configured)'}`);
  if (confirm !== db.databaseName) {
    throw new Error(`Refusing to run. Re-run with --confirm=${db.databaseName}`);
  }

  const superadminRoles = await db.collection('user_roles').find({ role: { $in: SUPERADMIN_ROLES } }).toArray();
  let keepUserIds = superadminRoles.map((role) => String(role.user_id));

  // Drop superadmin records left over from a previous Firebase project (UID no longer exists).
  initFirebaseAdmin();
  if (getApps().length) {
    const { users } = await getAuth().getUsers(keepUserIds.map((uid) => ({ uid })));
    const liveUids = new Set(users.map((user) => user.uid));
    const stale = keepUserIds.filter((uid) => !liveUids.has(uid));
    if (stale.length) console.log(`Removing ${stale.length} superadmin record(s) not found in this Firebase project`);
    keepUserIds = keepUserIds.filter((uid) => liveUids.has(uid));
  }
  if (!keepUserIds.length) throw new Error('No superadmin found — run seed:superadmin first.');

  const collections = (await db.listCollections({ type: 'collection' }).toArray())
    .map((c) => c.name)
    .filter((name) => !name.startsWith('system.'));

  const keepFilter = (name: string) => {
    if (name === 'user_roles') return { user_id: { $in: keepUserIds } };
    if (name === 'profiles') return { user_id: { $in: keepUserIds } };
    return null;
  };

  const backup: Record<string, unknown[]> = {};
  for (const name of collections) backup[name] = await db.collection(name).find().toArray();

  const backupDir = path.join(homedir(), 'autoadvant-backups');
  await mkdir(backupDir, { recursive: true });
  const backupFile = path.join(backupDir, `${db.databaseName}-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
  await writeFile(backupFile, mongoose.mongo.BSON.EJSON.stringify(backup, undefined, 0, { relaxed: false }));
  console.log(`Backup written: ${backupFile}`);

  for (const name of collections) {
    const keep = keepFilter(name);
    const result = await db.collection(name).deleteMany(keep ? { $nor: [keep] } : {});
    if (result.deletedCount) console.log(`  ${name}: deleted ${result.deletedCount}`);
  }

  if (!keepAuth) {
    if (!getApps().length) throw new Error('Firebase Admin credentials are not configured');
    const auth = getAuth();
    const toDelete: string[] = [];
    let pageToken: string | undefined;
    do {
      const page = await auth.listUsers(1000, pageToken);
      for (const user of page.users) {
        const isSuperadmin = keepUserIds.includes(user.uid) || SUPERADMIN_ROLES.includes(String(user.customClaims?.role));
        if (!isSuperadmin) toDelete.push(user.uid);
      }
      pageToken = page.pageToken;
    } while (pageToken);

    for (let i = 0; i < toDelete.length; i += 1000) {
      const result = await auth.deleteUsers(toDelete.slice(i, i + 1000));
      if (result.failureCount) console.warn(`  Firebase Auth: ${result.failureCount} deletions failed`);
    }
    console.log(`  Firebase Auth: deleted ${toDelete.length} non-superadmin user(s)`);
  }

  console.log(`\nDone. Kept ${keepUserIds.length} superadmin user(s).`);
  await mongoose.disconnect();
  process.exit(0);
}

main().catch(async (err) => {
  console.error('Reset failed:', err instanceof Error ? err.message : err);
  await mongoose.disconnect().catch(() => undefined);
  process.exit(1);
});
