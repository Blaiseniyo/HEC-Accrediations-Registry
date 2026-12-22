import { db } from '@/db'
import { evidenceFile } from '@/db/schema'
import { deleteObject, listObjects } from '@/lib/storage'

// Deletes stored files that no evidence record points to: uploads abandoned before they were confirmed,
// and files rejected by the PDF check that could not be removed at the time. Run it from cron, e.g. nightly.
// Recorded files, including replaced ones (is_current = false), are always kept.

const GRACE_MS = 24 * 60 * 60 * 1000 // leave recent objects alone: their upload may still be finishing
const dryRun = process.argv.includes('--dry-run')

const rows = await db.select({ key: evidenceFile.objectKey }).from(evidenceFile)
const recorded = new Set(rows.map((row) => row.key))

let removed = 0
for (const prefix of ['pending/', 'institutions/', 'programs/']) {
  for await (const object of listObjects(prefix)) {
    const old = object.lastModified && Date.now() - object.lastModified.getTime() > GRACE_MS
    if (recorded.has(object.key) || !old) continue
    if (!dryRun) await deleteObject(object.key)
    console.log(`${dryRun ? 'Would delete' : 'Deleted'} ${object.key}`)
    removed++
  }
}
console.log(`${removed} unrecorded file(s) ${dryRun ? 'found' : 'deleted'}.`)
process.exit(0) // close the database pool
