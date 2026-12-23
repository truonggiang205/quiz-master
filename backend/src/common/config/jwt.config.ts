/** Read at call time: `.env` is loaded after the module graph has been imported. */
export function getJwtSecret(): string {
  return process.env.JWT_SECRET || 'development-secret-quizmaster-2026';
}
