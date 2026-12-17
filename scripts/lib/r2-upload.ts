import fs from "node:fs";
import path from "node:path";
import {
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";

export function r2Configured() {
  return Boolean(
    process.env.R2_ACCOUNT_ID &&
      process.env.R2_ACCESS_KEY_ID &&
      process.env.R2_SECRET_ACCESS_KEY &&
      process.env.R2_BUCKET_NAME
  );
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
  const prefix = langPrefix.replace(/^\/+|\/+$/g, "");
  const s3 = client();
  const files = fs.readdirSync(audioDir).filter((f) => f.endsWith(".mp3"));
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
