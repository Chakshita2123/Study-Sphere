const STORAGE_PREFIX = 'studysphere_onboarding_done_';

export function isOnboardingLocallyDone(userId?: string): boolean {
  if (!userId) return false;
  try {
    return localStorage.getItem(`${STORAGE_PREFIX}${userId}`) === 'true';
  } catch {
    return false;
  }
}

export function markOnboardingLocallyDone(userId?: string): void {
  if (!userId) return;
  try {
    localStorage.setItem(`${STORAGE_PREFIX}${userId}`, 'true');
  } catch {
    // Ignore storage quota or private-mode errors
  }
}
