import type { StudentProfile } from '../store/appStore';

export type PostAuthDestination =
  | 'loading'
  | 'unauthenticated'
  | 'retry'
  | '/admin'
  | '/dashboard'
  | '/register';

export interface PostAuthRoutingState {
  isLoading: boolean;
  isBusy?: boolean;
  hasUser: boolean;
  isAdmin: boolean;
  studentProfile: StudentProfile | null;
  profileFetchError?: boolean;
}

/**
 * Computes the single authoritative navigation destination after authentication.
 * Ensures returning students in Firestore go directly to `/dashboard` and never
 * get misrouted to `/register` while loading or during transient Firestore errors.
 */
export function resolvePostAuthDestination(state: PostAuthRoutingState): PostAuthDestination {
  if (state.isLoading || state.isBusy) {
    return 'loading';
  }
  if (!state.hasUser) {
    return 'unauthenticated';
  }
  if (state.isAdmin) {
    return '/admin';
  }
  if (state.studentProfile) {
    return '/dashboard';
  }
  if (state.profileFetchError) {
    return 'retry';
  }
  return '/register';
}
