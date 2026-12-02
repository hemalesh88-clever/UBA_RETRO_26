import {
  GoogleAuthProvider,
  getRedirectResult,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type User,
  type UserCredential,
} from 'firebase/auth';
import { auth } from './firebase';
import {
  claimSingleSession,
  getEventSettings,
  getStudentEmailLockUid,
  getStudentProfile,
  isAdminUser,
} from './firestore';
import {
  DEFAULT_AUTHORIZED_DOMAINS,
  type EventSettings,
  type StudentProfile,
} from '../store/appStore';
import { formatAuthorizedDomainsLabel, validateAuthorizedEmail } from '../utils/helpers';

export type GoogleAuthIntent = 'student_login' | 'student_register';

const REDIRECT_INTENT_KEY = 'uba_google_auth_intent';

export interface MappedGoogleAuthError {
  code: string;
  message: string;
  isCancelled: boolean;
  shouldFallbackToRedirect: boolean;
  isConfigIssue: boolean;
}

export class GoogleAuthError extends Error {
  code: string;
  isConfigIssue: boolean;

  constructor(message: string, code: string, isConfigIssue = false) {
    super(message);
    this.name = 'GoogleAuthError';
    this.code = code;
    this.isConfigIssue = isConfigIssue;
  }
}

export type GoogleSignInOutcome =
  | { status: 'success'; credential: UserCredential }
  | { status: 'redirecting' }
  | { status: 'cancelled' };

export interface StudentGoogleAuthResult {
  adminStatus: boolean;
  profile: StudentProfile | null;
  profileVerified: boolean;
  email: string;
  displayName: string;
  firestoreWarning: string | null;
}

function extractAuthErrorCode(err: unknown): string {
  if (err && typeof err === 'object' && 'code' in err && typeof err.code === 'string') {
    return err.code;
  }
  const msg = err instanceof Error ? err.message : String(err ?? '');
  const match = msg.match(/auth\/[a-z0-9-]+/i);
  if (match) return match[0].toLowerCase();
  if (msg.includes('CONFIGURATION_NOT_FOUND')) return 'auth/configuration-not-found';
  return 'auth/unknown';
}

export function mapGoogleAuthError(err: unknown): MappedGoogleAuthError {
  const code = extractAuthErrorCode(err);
  const host = typeof window !== 'undefined' ? window.location.hostname : 'this host';

  switch (code) {
    case 'auth/popup-closed-by-user':
    case 'auth/user-cancelled':
    case 'auth/cancelled-popup-request':
      return {
        code,
        message: '',
        isCancelled: true,
        shouldFallbackToRedirect: false,
        isConfigIssue: false,
      };
    case 'auth/popup-blocked':
      return {
        code,
        message: 'Popup was blocked by your browser. Redirecting to Google Sign-In...',
        isCancelled: false,
        shouldFallbackToRedirect: true,
        isConfigIssue: false,
      };
    case 'auth/configuration-not-found':
      return {
        code,
        message:
          'Firebase Authentication is not initialized yet for project "uba-event". Open Firebase Console -> Authentication -> Get started, then enable Google Sign-In.',
        isCancelled: false,
        shouldFallbackToRedirect: false,
        isConfigIssue: true,
      };
    case 'auth/operation-not-allowed':
      return {
        code,
        message:
          'Google Sign-In is disabled in Firebase Console. Enable Google under Authentication -> Sign-in method.',
        isCancelled: false,
        shouldFallbackToRedirect: false,
        isConfigIssue: true,
      };
    case 'auth/unauthorized-domain':
      return {
        code,
        message: `Domain "${host}" is not authorized in Firebase Auth. Add "${host}" under Firebase Console -> Authentication -> Settings -> Authorized domains.`,
        isCancelled: false,
        shouldFallbackToRedirect: false,
        isConfigIssue: true,
      };
    case 'auth/account-exists-with-different-credential':
      return {
        code,
        message:
          'An account with this email already exists with email/password login. Please sign in with your password instead.',
        isCancelled: false,
        shouldFallbackToRedirect: false,
        isConfigIssue: false,
      };
    case 'auth/network-request-failed':
      return {
        code,
        message: 'Network error connecting to Google Sign-In. Check your internet connection and retry.',
        isCancelled: false,
        shouldFallbackToRedirect: false,
        isConfigIssue: false,
      };
    case 'auth/internal-error':
      return {
        code,
        message:
          'Google Sign-In failed inside Firebase OAuth. Verify your Google provider support email & Authorized domains in Firebase Console.',
        isCancelled: false,
        shouldFallbackToRedirect: false,
        isConfigIssue: true,
      };
    default: {
      const raw = err instanceof Error ? err.message : 'Google sign-in failed. Please try again.';
      return {
        code,
        message: raw.replace(/^Firebase:\s*/i, ''),
        isCancelled: false,
        shouldFallbackToRedirect: false,
        isConfigIssue: false,
      };
    }
  }
}

export function createGoogleProvider(options?: {
  authorizedDomains?: string[];
  restrictToCollegeDomain?: boolean;
  loginHint?: string;
}): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  provider.addScope('email');
  provider.addScope('profile');

  // Always show account chooser without locking `hd` to a single literal host so both
  // @ritchennai.edu.in and department subdomains (e.g. @cse.ritchennai.edu.in, @ece.ritchennai.edu.in)
  // appear and remain selectable; strict domain validation runs immediately after auth & in Firestore rules.
  const params: Record<string, string> = { prompt: 'select_account' };
  if (options?.loginHint) {
    params.login_hint = options.loginHint;
  }
  provider.setCustomParameters(params);
  return provider;
}

function saveRedirectIntent(intent: GoogleAuthIntent): void {
  try {
    sessionStorage.setItem(REDIRECT_INTENT_KEY, intent);
  } catch {
    // Ignore sessionStorage restrictions
  }
}

function readAndClearRedirectIntent(): GoogleAuthIntent | null {
  try {
    const raw = sessionStorage.getItem(REDIRECT_INTENT_KEY);
    sessionStorage.removeItem(REDIRECT_INTENT_KEY);
    if (raw === 'student_login' || raw === 'student_register') {
      return raw;
    }
    return null;
  } catch {
    return null;
  }
}

function clearRedirectIntent(): void {
  try {
    sessionStorage.removeItem(REDIRECT_INTENT_KEY);
  } catch {
    // Ignore sessionStorage restrictions
  }
}

/**
 * Initiates Google Sign-In synchronously from a user gesture (popup first, redirect fallback on block).
 * Do NOT await Firestore or network calls before calling this function.
 */
export async function signInWithGoogle(
  intent: GoogleAuthIntent,
  options?: {
    authorizedDomains?: string[];
    restrictToCollegeDomain?: boolean;
    loginHint?: string;
  }
): Promise<GoogleSignInOutcome> {
  const provider = createGoogleProvider(options);
  try {
    const credential = await signInWithPopup(auth, provider);
    clearRedirectIntent();
    return { status: 'success', credential };
  } catch (err: unknown) {
    const mapped = mapGoogleAuthError(err);
    if (mapped.isCancelled) {
      return { status: 'cancelled' };
    }
    if (mapped.shouldFallbackToRedirect) {
      saveRedirectIntent(intent);
      try {
        await signInWithRedirect(auth, provider);
        return { status: 'redirecting' };
      } catch (redirectErr: unknown) {
        clearRedirectIntent();
        const redirectMapped = mapGoogleAuthError(redirectErr);
        throw new GoogleAuthError(
          redirectMapped.message,
          redirectMapped.code,
          redirectMapped.isConfigIssue
        );
      }
    }
    throw new GoogleAuthError(mapped.message, mapped.code, mapped.isConfigIssue);
  }
}

let pendingRedirectPromise: Promise<{
  credential: UserCredential | null;
  intent: GoogleAuthIntent | null;
  errorMessage: string | null;
  errorCode: string | null;
  isConfigIssue: boolean;
}> | null = null;

/**
 * Reads any pending OAuth redirect result once per page load (safe under React 18 StrictMode).
 */
export function consumeGoogleRedirectResult() {
  if (!pendingRedirectPromise) {
    const intent = readAndClearRedirectIntent();
    pendingRedirectPromise = getRedirectResult(auth)
      .then((credential) => ({
        credential,
        intent,
        errorMessage: null,
        errorCode: null,
        isConfigIssue: false,
      }))
      .catch((err: unknown) => {
        const mapped = mapGoogleAuthError(err);
        return {
          credential: null,
          intent,
          errorMessage: mapped.isCancelled ? null : mapped.message,
          errorCode: mapped.code,
          isConfigIssue: mapped.isConfigIssue,
        };
      });
  }
  return pendingRedirectPromise;
}

/**
 * Validates the authenticated Google user's college domain and fetches live profile/admin state.
 */
export async function completeStudentGoogleAuth(
  user: User,
  options: {
    mode: 'login' | 'register';
    fallbackSettings?: EventSettings | null;
  }
): Promise<StudentGoogleAuthResult> {
  const settings = await getEventSettings().catch(() => options.fallbackSettings ?? null);
  const liveDomains = settings?.authorizedDomains?.length
    ? settings.authorizedDomains
    : DEFAULT_AUTHORIZED_DOMAINS;

  const email = user.email || '';
  const adminStatus = await isAdminUser(user.uid, false, email).catch(() => false);
  if (!adminStatus && !validateAuthorizedEmail(email, liveDomains)) {
    try {
      await user.delete();
    } catch {
      await signOut(auth);
    }
    const domainLabel = formatAuthorizedDomainsLabel(liveDomains);
    throw new GoogleAuthError(
      options.mode === 'login'
        ? `Only official RIT college accounts (${domainLabel}) are permitted.`
        : `Access rejected: Only official RIT college Google accounts (${domainLabel}) are permitted.`,
      'auth/unauthorized-college-domain',
      false
    );
  }

  await claimSingleSession(user.uid).catch(() => {});

  let profile: StudentProfile | null = null;
  let profileVerified = false;
  let firestoreWarning: string | null = null;
  try {
    profile = await getStudentProfile(user.uid, email);
    if (!profile && !adminStatus && email) {
      const emailLockUid = await getStudentEmailLockUid(email).catch(() => null);
      if (emailLockUid && emailLockUid === user.uid) {
        profile = await getStudentProfile(user.uid, email);
      } else if (emailLockUid && emailLockUid !== user.uid) {
        // Re-check whether emailLockUid actually resolves to a readable existing student;
        // if an orphan lock remains without a student doc, allow 1-time registration reclaim.
        const lockedProfile = await getStudentProfile(emailLockUid, email).catch(() => null);
        if (lockedProfile) {
          profile = lockedProfile;
        }
      }
    }
    profileVerified = true;
  } catch (err: unknown) {
    if (err instanceof GoogleAuthError) {
      throw err;
    }
    firestoreWarning =
      'Google account verified, but your profile could not be reached right now. Please check your connection and try again.';
  }

  return {
    adminStatus,
    profile,
    profileVerified,
    email,
    displayName: user.displayName || '',
    firestoreWarning,
  };
}
