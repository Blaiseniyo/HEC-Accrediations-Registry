import {
  CreateBucketCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  PutBucketCorsCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import { env } from '@/env'

/**
 * The only module that talks to object storage. It uses the plain S3 API, so RustFS
 * (our self-hosted store) can be replaced by any S3-compatible store without touching callers.
 * The bucket is private: files are only reached through short-lived presigned URLs.
 */

const PRESIGN_SECONDS = 5 * 60

function storageClient(endpoint: string) {
  return new S3Client({
    endpoint,
    region: env.S3_REGION,
    credentials: { accessKeyId: env.S3_ACCESS_KEY, secretAccessKey: env.S3_SECRET_KEY },
    forcePathStyle: true, // self-hosted stores serve buckets by path, not by subdomain
    // By default the SDK signs a checksum of the (empty) body into presigned PUT URLs, so
    // the browser's real upload fails with BadDigest. Only add checksums when S3 requires them.
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED',
  })
}

const client = storageClient(env.S3_ENDPOINT)
// Presigned URLs are opened by browsers, which may reach the store at another address than the server does
// (in Docker, the server uses http://storage:9000). Signing needs no network call.
const browserClient = env.S3_PUBLIC_ENDPOINT ? storageClient(env.S3_PUBLIC_ENDPOINT) : client

const bucket = env.S3_BUCKET
let bucketReady: Promise<void> | undefined

/**
 * Creates the bucket on first use (new S3 buckets are private), and lets the app's own pages upload and
 * download through presigned URLs (CORS). Nothing is public: every request still needs a signed URL.
 */
export function ensureBucket(): Promise<void> {
  bucketReady ??= (async () => {
    try {
      await client.send(new HeadBucketCommand({ Bucket: bucket }))
    } catch {
      await client.send(new CreateBucketCommand({ Bucket: bucket }))
    }
    await client.send(
      new PutBucketCorsCommand({
        Bucket: bucket,
        CORSConfiguration: {
          CORSRules: [
            {
              AllowedOrigins: [new URL(env.BETTER_AUTH_URL).origin],
              AllowedMethods: ['PUT', 'GET'],
              AllowedHeaders: ['content-type'],
              MaxAgeSeconds: 600,
            },
          ],
        },
      }),
    )
  })().catch((error: unknown) => {
    bucketReady = undefined // allow a retry once storage is reachable
    throw error
  })
  return bucketReady
}

export async function presignUpload(key: string, contentType: string, sizeBytes: number) {
  await ensureBucket()
  const command = new PutObjectCommand({ Bucket: bucket, Key: key, ContentType: contentType, ContentLength: sizeBytes })
  return getSignedUrl(browserClient, command, { expiresIn: PRESIGN_SECONDS })
}

/**
 * A 5-minute link to a stored file. "view" lets the browser show the PDF in place; "download" saves it under
 * its original name. The type is forced to PDF, whatever the object says, so the browser never guesses.
 */
export async function presignDownload(key: string, fileName: string, mode: 'view' | 'download' = 'download') {
  await ensureBucket()
  const command = new GetObjectCommand({
    Bucket: bucket,
    Key: key,
    ResponseContentType: 'application/pdf',
    ResponseContentDisposition: `${mode === 'view' ? 'inline' : 'attachment'}; filename="${fileName.replace(/["\\\r\n]/g, '_')}"`,
  })
  return getSignedUrl(browserClient, command, { expiresIn: PRESIGN_SECONDS })
}

/** Size of a stored object, or null when it does not exist. */
export async function objectSize(key: string): Promise<number | null> {
  try {
    const head = await client.send(new HeadObjectCommand({ Bucket: bucket, Key: key }))
    return head.ContentLength ?? null
  } catch {
    return null
  }
}

export async function readObject(key: string): Promise<Uint8Array> {
  const result = await client.send(new GetObjectCommand({ Bucket: bucket, Key: key }))
  if (!result.Body) throw new Error(`Empty object: ${key}`)
  return result.Body.transformToByteArray()
}

export async function putObject(key: string, body: Uint8Array, contentType: string) {
  await ensureBucket()
  await client.send(new PutObjectCommand({ Bucket: bucket, Key: key, Body: body, ContentType: contentType }))
}

export async function deleteObject(key: string) {
  await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }))
}

export async function* listObjects(prefix: string) {
  let token: string | undefined
  do {
    const page = await client.send(
      new ListObjectsV2Command({ Bucket: bucket, Prefix: prefix, ContinuationToken: token }),
    )
    for (const item of page.Contents ?? []) {
      if (item.Key) yield { key: item.Key, lastModified: item.LastModified }
    }
    token = page.NextContinuationToken
  } while (token)
}

/** Read-only reachability check for the health endpoint: never creates anything. */
export async function pingStorage(): Promise<void> {
  await client.send(new HeadBucketCommand({ Bucket: bucket }))
}
