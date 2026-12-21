// Database tests read the same .env as the app; without it (e.g. a bare CI job) they are skipped.
try {
  process.loadEnvFile('.env')
} catch {}
