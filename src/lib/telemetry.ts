const EMAIL_RE = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
const SECRET_PARAM_RE = /([?&](?:token|oobCode|key|code|apiKey)=)[^&\s]+/gi;
const JWT_LIKE_RE = /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{5,}\b/g;

let handlersInitialized = false;
let modeLogged = false;

export function sanitizeTelemetryMessage(raw: unknown): string {
  const text =
    raw instanceof Error
      ? raw.message
      : typeof raw === 'string'
      ? raw
      : typeof raw === 'object' && raw !== null && 'message' in raw
      ? String((raw as { message?: unknown }).message ?? 'Unexpected error')
      : String(raw ?? 'Unexpected error');

  return text
    .replace(EMAIL_RE, '[redacted-email]')
    .replace(SECRET_PARAM_RE, '$1[redacted]')
    .replace(JWT_LIKE_RE, '[redacted-token]')
    .slice(0, 300);
}

export function extractFirebaseErrorCode(err: unknown): string {
  if (!err || typeof err !== 'object' || !('code' in err)) return '';
  const code = (err as { code?: unknown }).code;
  return typeof code === 'string' ? code : '';
}

export function formatFirestoreActionError(err: unknown, fallback: string): string {
  const code = extractFirebaseErrorCode(err);
  if (code === 'aborted' || code.endsWith('/aborted')) {
    return 'High concurrent demand detected. Please retry your action in a moment.';
  }
  if (code === 'unavailable' || code.endsWith('/unavailable') || code === 'deadline-exceeded') {
    return 'Network connection interrupted while reaching Firestore. Please retry.';
  }
  if (code === 'resource-exhausted' || code.endsWith('/resource-exhausted')) {
    return 'Service temporarily rate-limited due to heavy event load. Wait a few seconds and retry.';
  }
  if (code === 'permission-denied' || code.endsWith('/permission-denied')) {
    return 'Permission denied. Ensure your verified @ritchennai.edu.in account is signed in and allowed for this action.';
  }
  if (code === 'failed-precondition' || code.endsWith('/failed-precondition')) {
    return 'Precondition failed — state changed concurrently. Refresh and try again.';
  }
  if (code === 'already-exists' || code.endsWith('/already-exists')) {
    return 'This record already exists and cannot be duplicated.';
  }
  if (code === 'not-found' || code.endsWith('/not-found')) {
    return 'Requested record was not found or may have been updated.';
  }
  if (err instanceof Error && err.message) {
    return err.message;
  }
  return fallback;
}

export function logRuntimeArchitectureMode(
  useCloudFunctions: boolean,
  useEmulators: boolean
): void {
  if (modeLogged) return;
  modeLogged = true;
  console.info('[UBA-Runtime]', {
    mode: useCloudFunctions ? 'cloud-functions' : 'spark-client-transactions',
    emulator: useEmulators,
    ts: new Date().toISOString(),
  });
}

export function reportClientError(context: string, err: unknown): void {
  const route = typeof window !== 'undefined' ? window.location.pathname : 'server';
  const code = extractFirebaseErrorCode(err) || 'unknown';
  const message = sanitizeTelemetryMessage(err);
  console.error('[UBA-Telemetry]', {
    context,
    code,
    message,
    route,
    ts: new Date().toISOString(),
  });
}

export function initGlobalErrorHandlers(): void {
  if (handlersInitialized || typeof window === 'undefined') return;
  handlersInitialized = true;

  window.addEventListener('error', (event) => {
    reportClientError('window.error', event.error || event.message);
  });

  window.addEventListener('unhandledrejection', (event) => {
    reportClientError('window.unhandledrejection', event.reason);
  });
}
