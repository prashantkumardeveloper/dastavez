import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import { dirname, normalize, resolve } from "node:path";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { del, get, put } from "@vercel/blob";
import { getEnv } from "@/lib/env";

export interface StorageProvider {
  driver: "s3" | "vercel-blob" | "local";
  bucketName: string;
  putObject(key: string, body: Uint8Array, contentType?: string): Promise<void>;
  getObject(key: string): Promise<Uint8Array>;
  deleteObject(key: string): Promise<void>;
}

function sanitizeStorageKey(key: string): string {
  const cleaned = key.replace(/\\/g, "/").replace(/^\/+/, "");
  if (!cleaned || cleaned.includes("..")) {
    throw new Error("Invalid storage key.");
  }
  return cleaned;
}

class LocalStorageProvider implements StorageProvider {
  readonly driver = "local" as const;
  readonly bucketName = "local-encrypted-vault";
  private readonly baseDir: string;

  constructor(dirName: string) {
    this.baseDir = resolve(/*turbopackIgnore: true*/ process.cwd(), dirName);
  }

  private resolveSafePath(key: string): string {
    const safeKey = sanitizeStorageKey(key);
    const fullPath = resolve(this.baseDir, normalize(safeKey));
    if (!fullPath.startsWith(this.baseDir)) {
      throw new Error("Storage path traversal blocked.");
    }
    return fullPath;
  }

  async putObject(key: string, body: Uint8Array): Promise<void> {
    const targetPath = this.resolveSafePath(key);
    await mkdir(dirname(targetPath), { recursive: true });
    await writeFile(targetPath, body);
  }

  async getObject(key: string): Promise<Uint8Array> {
    const targetPath = this.resolveSafePath(key);
    const buf = await readFile(targetPath);
    return new Uint8Array(buf);
  }

  async deleteObject(key: string): Promise<void> {
    const targetPath = this.resolveSafePath(key);
    await unlink(targetPath).catch((err: NodeJS.ErrnoException) => {
      if (err.code !== "ENOENT") throw err;
    });
  }
}

class VercelBlobStorageProvider implements StorageProvider {
  readonly driver = "vercel-blob" as const;
  readonly bucketName = "vercel-private-blob";

  async putObject(
    key: string,
    body: Uint8Array,
    contentType = "application/octet-stream"
  ): Promise<void> {
    const safeKey = sanitizeStorageKey(key);
    await put(safeKey, Buffer.from(body), {
      access: "private",
      contentType,
      addRandomSuffix: false,
      allowOverwrite: true,
    });
  }

  async getObject(key: string): Promise<Uint8Array> {
    const safeKey = sanitizeStorageKey(key);
    const result = await get(safeKey, { access: "private", useCache: false });
    if (!result || result.statusCode !== 200 || !result.stream) {
      throw new Error("Encrypted object not found in private blob storage.");
    }
    const reader = result.stream.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        total += value.byteLength;
      }
    }
    const merged = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      merged.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return merged;
  }

  async deleteObject(key: string): Promise<void> {
    const safeKey = sanitizeStorageKey(key);
    await del(safeKey).catch(() => {});
  }
}

class S3StorageProvider implements StorageProvider {
  readonly driver = "s3" as const;
  readonly bucketName: string;
  private readonly client: S3Client;

  constructor() {
    const env = getEnv();
    if (!env.S3_BUCKET || !env.S3_ACCESS_KEY_ID || !env.S3_SECRET_ACCESS_KEY) {
      throw new Error(
        "S3 storage driver selected, but S3_BUCKET, S3_ACCESS_KEY_ID, or S3_SECRET_ACCESS_KEY is missing."
      );
    }

    this.bucketName = env.S3_BUCKET;
    this.client = new S3Client({
      region: env.S3_REGION || "auto",
      endpoint: env.S3_ENDPOINT || undefined,
      forcePathStyle: env.S3_FORCE_PATH_STYLE,
      credentials: {
        accessKeyId: env.S3_ACCESS_KEY_ID,
        secretAccessKey: env.S3_SECRET_ACCESS_KEY,
      },
    });
  }

  async putObject(
    key: string,
    body: Uint8Array,
    contentType = "application/octet-stream"
  ): Promise<void> {
    const safeKey = sanitizeStorageKey(key);
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucketName,
        Key: safeKey,
        Body: body,
        ContentType: contentType,
      })
    );
  }

  async getObject(key: string): Promise<Uint8Array> {
    const safeKey = sanitizeStorageKey(key);
    const response = await this.client.send(
      new GetObjectCommand({
        Bucket: this.bucketName,
        Key: safeKey,
      })
    );
    if (!response.Body) {
      throw new Error("Encrypted object not found in bucket.");
    }
    return await response.Body.transformToByteArray();
  }

  async deleteObject(key: string): Promise<void> {
    const safeKey = sanitizeStorageKey(key);
    await this.client.send(
      new DeleteObjectCommand({
        Bucket: this.bucketName,
        Key: safeKey,
      })
    );
  }
}

let cachedProvider: StorageProvider | null = null;

export function getStorageProvider(): StorageProvider {
  if (cachedProvider) return cachedProvider;
  const env = getEnv();

  if (env.STORAGE_DRIVER === "s3") {
    cachedProvider = new S3StorageProvider();
  } else if (
    env.STORAGE_DRIVER === "vercel-blob" ||
    Boolean(process.env.BLOB_READ_WRITE_TOKEN)
  ) {
    cachedProvider = new VercelBlobStorageProvider();
  } else {
    if (process.env.VERCEL === "1") {
      throw new Error(
        "Persistent object storage is required on Vercel. Configure STORAGE_DRIVER=s3 or BLOB_READ_WRITE_TOKEN."
      );
    }
    cachedProvider = new LocalStorageProvider(env.LOCAL_STORAGE_DIR);
  }
  return cachedProvider;
}
