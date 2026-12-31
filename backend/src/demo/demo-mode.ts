/** Public demo: shared accounts, read-only user management and a nightly wipe of all data. */
export function isDemoMode() {
  return process.env.DEMO_MODE === 'true';
}
