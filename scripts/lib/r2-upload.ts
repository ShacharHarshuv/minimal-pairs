import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { createWriteStream } from "node:fs";
import { pipeline } from "node:stream/promises";

/** Stay under R2 10 GB free tier; see docs/ASSETS.md */
const MAX_UPLOAD_BYTES = 9 * 1024 ** 3;
const AUDIO_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../static/audio"
);

export function r2Configured() {
  return Boolean(
    process.env.R2_ACCOUNT_ID &&
      process.env.R2_ACCESS_KEY_ID &&
      process.env.R2_SECRET_ACCESS_KEY &&
      process.env.R2_BUCKET_NAME
  );
}

function normalizeLangPrefix(lang: string) {
  return lang.replace(/^\/+|\/+$/g, "");
}

function client() {
  return new S3Client({
    region: "auto",
    endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: process.env.R2_ACCESS_KEY_ID!,
      secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!,
    },
  });
}

export async function uploadAudioDir(audioDir: string, langPrefix: string) {
  if (!fs.existsSync(audioDir)) {
    console.error("upload: no audio dir", audioDir);
    return;
  }
  const bucket = process.env.R2_BUCKET_NAME!;
  const prefix = normalizeLangPrefix(langPrefix);
  const s3 = client();
  const files = fs.readdirSync(audioDir).filter((f) => f.endsWith(".mp3"));
  // The cap is for the whole bucket, so count every language's clips.
  const totalBytes = fs
    .readdirSync(AUDIO_ROOT, { recursive: true, encoding: "utf-8" })
    .filter((f) => f.endsWith(".mp3"))
    .reduce((sum, f) => sum + fs.statSync(path.join(AUDIO_ROOT, f)).size, 0);
  if (totalBytes > MAX_UPLOAD_BYTES) {
    throw new Error(
      `r2: ${(totalBytes / 1024 ** 3).toFixed(
        2
      )} GB exceeds free-tier upload cap (${
        MAX_UPLOAD_BYTES / 1024 ** 3
      } GB); see docs/ASSETS.md`
    );
  }
  let uploaded = 0;
  let skipped = 0;

  for (const file of files) {
    const key = `${prefix}/audio/${file}`;
    try {
      await s3.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
      skipped++;
      continue;
    } catch {
      /* missing */
    }
    const body = fs.readFileSync(path.join(audioDir, file));
    await s3.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        Body: body,
        ContentType: "audio/mpeg",
        CacheControl: "public, max-age=31536000, immutable",
      })
    );
    uploaded++;
  }
  console.error(
    `r2: ${uploaded} uploaded, ${skipped} already on bucket (${files.length} local)`
  );
}

export async function tryDownloadR2Audio(
  fileName: string,
  destPath: string,
  lang: string
) {
  if (!r2Configured()) return false;
  const bucket = process.env.R2_BUCKET_NAME!;
  const key = `${normalizeLangPrefix(lang)}/audio/${fileName}`;
  const s3 = client();
  try {
    await s3.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
  } catch {
    return false;
  }
  const res = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
  if (!res.Body) return false;
  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  await pipeline(
    res.Body as NodeJS.ReadableStream,
    createWriteStream(destPath)
  );
  return fs.existsSync(destPath) && fs.statSync(destPath).size > 0;
}

/** File names (e.g. "ab12.mp3") of every non-empty clip on the bucket for a language. */
export async function listR2Clips(lang: string): Promise<string[]> {
  const prefix = `${normalizeLangPrefix(lang)}/audio/`;
  const s3 = client();
  const names: string[] = [];
  let token: string | undefined;
  do {
    const res = await s3.send(
      new ListObjectsV2Command({
        Bucket: process.env.R2_BUCKET_NAME!,
        Prefix: prefix,
        ContinuationToken: token,
      })
    );
    for (const o of res.Contents ?? [])
      if (o.Key && (o.Size ?? 0) > 0) names.push(o.Key.slice(prefix.length));
    token = res.NextContinuationToken;
  } while (token);
  return names;
}
