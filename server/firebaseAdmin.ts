import fs from 'fs';
import {
  initializeApp,
  getApps,
  getApp,
  applicationDefault,
  type App
} from 'firebase-admin/app';
import { getAuth, type Auth, type DecodedIdToken } from 'firebase-admin/auth';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import { getMessaging, type Messaging } from 'firebase-admin/messaging';

export const EXPECTED_FIREBASE_PROJECT_ID = 'find-doctor-bangladesh';
export const EXPECTED_FIRESTORE_DATABASE_ID = '(default)';

export interface FirebaseAdminConfigStatus {
  projectId: string;
  databaseId: string;
  projectIdMatchesExpected: boolean;
  databaseIdIsDefault: boolean;
  idTokenVerificationReady: boolean;
  privilegedAdminReady: boolean;
  credentialMode: 'google_application_credentials_file' | 'user_adc' | 'unconfigured_project_id_only';
  missingReasons: string[];
}

function resolveProjectId(): string {
  return (
    process.env.FIREBASE_PROJECT_ID?.trim() ||
    process.env.VITE_FIREBASE_PROJECT_ID?.trim() ||
    EXPECTED_FIREBASE_PROJECT_ID
  );
}

function resolveDatabaseId(): string {
  return (
    process.env.FIREBASE_DATABASE_ID?.trim() ||
    process.env.VITE_FIREBASE_DATABASE_ID?.trim() ||
    EXPECTED_FIRESTORE_DATABASE_ID
  );
}

function detectUserControlledCredentials(): {
  ready: boolean;
  mode: FirebaseAdminConfigStatus['credentialMode'];
  reasons: string[];
} {
  const reasons: string[] = [];
  const gacPath = process.env.GOOGLE_APPLICATION_CREDENTIALS?.trim();

  if (gacPath) {
    if (fs.existsSync(gacPath)) {
      return {
        ready: true,
        mode: 'google_application_credentials_file',
        reasons
      };
    }
    reasons.push('GOOGLE_APPLICATION_CREDENTIALS path is set but the file does not exist on disk.');
    return {
      ready: false,
      mode: 'unconfigured_project_id_only',
      reasons
    };
  }

  // Strictly require explicit user opt-in before using Application Default Credentials so
  // the AI Studio sandbox service account is never used implicitly without authorization.
  if (process.env.FIREBASE_USE_USER_ADC === 'true') {
    return {
      ready: true,
      mode: 'user_adc',
      reasons
    };
  }

  reasons.push(
    'No user-controlled server credentials configured (GOOGLE_APPLICATION_CREDENTIALS not set and FIREBASE_USE_USER_ADC is not "true").'
  );
  return {
    ready: false,
    mode: 'unconfigured_project_id_only',
    reasons
  };
}

let cachedVerifyApp: App | null = null;
let cachedPrivilegedApp: App | null = null;

/**
 * Inspect Phase A Firebase Admin configuration state without making unauthorized calls
 * or exposing private credentials.
 */
export function getFirebaseAdminStatus(): FirebaseAdminConfigStatus {
  const projectId = resolveProjectId();
  const databaseId = resolveDatabaseId();
  const credStatus = detectUserControlledCredentials();

  return {
    projectId,
    databaseId,
    projectIdMatchesExpected: projectId === EXPECTED_FIREBASE_PROJECT_ID,
    databaseIdIsDefault: !databaseId || databaseId === EXPECTED_FIRESTORE_DATABASE_ID,
    idTokenVerificationReady: Boolean(projectId),
    privilegedAdminReady: credStatus.ready && projectId === EXPECTED_FIREBASE_PROJECT_ID,
    credentialMode: credStatus.mode,
    missingReasons: credStatus.reasons
  };
}

/**
 * Lightweight app initialized strictly with projectId for verifyIdToken(token),
 * which requires zero IAM permissions or private credentials.
 */
function getVerifyOnlyApp(): App {
  if (cachedVerifyApp) return cachedVerifyApp;
  const existing = getApps().find((a) => a.name === 'finddoctor-verify');
  if (existing) {
    cachedVerifyApp = existing;
    return cachedVerifyApp;
  }
  cachedVerifyApp = initializeApp(
    { projectId: resolveProjectId() },
    'finddoctor-verify'
  );
  return cachedVerifyApp;
}

/**
 * Privileged Admin app used ONLY when user-controlled credentials are explicitly configured.
 * Supports createCustomToken(), Firestore Admin access, and FCM dispatch.
 */
function getPrivilegedApp(): App | null {
  const status = getFirebaseAdminStatus();
  if (!status.privilegedAdminReady) {
    return null;
  }
  if (cachedPrivilegedApp) return cachedPrivilegedApp;

  const existing = getApps().find((a) => a.name === '[DEFAULT]');
  if (existing) {
    cachedPrivilegedApp = existing;
    return cachedPrivilegedApp;
  }

  cachedPrivilegedApp = initializeApp({
    credential: applicationDefault(),
    projectId: status.projectId
  });
  return cachedPrivilegedApp;
}

export async function verifyFirebaseIdToken(idToken: string): Promise<DecodedIdToken | null> {
  if (!idToken || typeof idToken !== 'string') return null;
  try {
    const auth = getAuth(getVerifyOnlyApp());
    return await auth.verifyIdToken(idToken);
  } catch {
    return null;
  }
}

export function getPrivilegedAuth(): Auth | null {
  const app = getPrivilegedApp();
  return app ? getAuth(app) : null;
}

export async function createFirebaseCustomToken(
  uid: string,
  claims: Record<string, string | number | boolean | null>
): Promise<string | null> {
  const auth = getPrivilegedAuth();
  if (!auth) return null;
  return auth.createCustomToken(uid, claims);
}

/**
 * Returns the Firestore Admin instance targeting the existing `(default)` database
 * (never creates or connects to a secondary named database when `(default)` is configured).
 */
export function getAdminFirestore(): Firestore | null {
  const app = getPrivilegedApp();
  if (!app) return null;
  const dbId = resolveDatabaseId();
  if (!dbId || dbId === EXPECTED_FIRESTORE_DATABASE_ID) {
    return getFirestore(app);
  }
  return getFirestore(app, dbId);
}

export function getAdminMessaging(): Messaging | null {
  const app = getPrivilegedApp();
  return app ? getMessaging(app) : null;
}

export function getDefaultVerifyApp(): App {
  return getApps().length ? getApp() : getVerifyOnlyApp();
}
