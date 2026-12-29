/**
 * Seed script: creates (or updates) a superadmin UserRole + Profile for a given email.
 *
 * Usage (from repo root):
 *   npm run seed:superadmin -w @showroom/api -- autoadvantplatform@gmail.com
 *
 * Uses Firebase Admin + MongoDB credentials from apps/api/.env. Creates the Firebase
 * user if missing (and prints a password-setup link), then upserts the Mongo role/profile.
 * Safe to re-run.
 */

import 'dotenv/config';
import mongoose from 'mongoose';
import { randomBytes, randomUUID } from 'node:crypto';
import { getApps } from 'firebase-admin/app';
import { env } from '../config/env.js';
import { initFirebaseAdmin } from '../config/firebaseAdmin.js';
import { getAuth } from 'firebase-admin/auth';
import { UserRole } from '../models/UserRole.js';
import { Profile } from '../models/Profile.js';

const email = (process.argv[2] || 'autoadvantplatform@gmail.com').trim().toLowerCase();

async function main() {
  console.log(`Seeding superadmin for: ${email}`);
  console.log(`Firebase project: ${env.firebaseProjectId || '(not configured)'}`);

  // Connect to MongoDB
  if (!env.mongoUri) throw new Error('MONGODB_URI is not set');
  await mongoose.connect(env.mongoUri);
  console.log('Connected to MongoDB');

  initFirebaseAdmin();
  if (!getApps().length) throw new Error('Firebase Admin credentials are not configured in apps/api/.env');

  // Look up Firebase user by email — create if not found
  let firebaseUser: import('firebase-admin/auth').UserRecord;
  try {
    firebaseUser = await getAuth().getUserByEmail(email);
    console.log('Found existing Firebase user');
  } catch (err: any) {
    if (err?.code === 'auth/user-not-found') {
      console.log('Firebase user not found — creating new user...');
      firebaseUser = await getAuth().createUser({
        email,
        displayName: 'Super Admin',
        password: `${randomBytes(24).toString('base64url')}Aa1!`,
        emailVerified: true,
      });
      console.log('Firebase user created ✓');
      const resetLink = await getAuth().generatePasswordResetLink(email);
      console.log(`Set the password using this one-time link:\n${resetLink}`);
    } else {
      throw err;
    }
  }

  const uid = firebaseUser.uid;
  console.log(`Found Firebase UID: ${uid}`);

  // Upsert UserRole → superadmin
  await UserRole.findOneAndUpdate(
    { user_id: uid },
    { $set: { user_id: uid, role: 'superadmin' }, $setOnInsert: { id: randomUUID() } },
    { upsert: true, new: true },
  );
  console.log('UserRole set to superadmin ✓');

  await getAuth().setCustomUserClaims(uid, { ...(firebaseUser.customClaims || {}), role: 'superadmin' });
  console.log('Firebase custom claim role=superadmin set ✓');

  // Upsert Profile (no location_id — superadmin is global)
  const now = new Date().toISOString();
  await Profile.findOneAndUpdate(
    { user_id: uid },
    {
      $set: {
        full_name: firebaseUser.displayName || 'Super Admin',
        email,
        is_active: true,
        updated_at: now,
      },
      $setOnInsert: {
        id: randomUUID(),
        user_id: uid,
        location_id: null,
        phone: null,
        avatar_url: null,
        on_leave: false,
        leave_start_date: null,
        leave_end_date: null,
        last_login_at: null,
        created_at: now,
      },
    },
    { upsert: true, new: true },
  );
  console.log('Profile upserted ✓');

  console.log(`\nDone! ${email} is now a superadmin.`);
  console.log('They can log in and will have access to the superadmin integration monitoring view.');
  await mongoose.disconnect();
}

main().catch(err => {
  console.error('Seed failed:', err);
  process.exit(1);
});
