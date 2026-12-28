import { randomUUID } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { getEnv } from "@/lib/env";

/**
 * The only thing the rest of the app knows about where files are. A service that speaks S3 needs one more object with
 * these three functions; files keep going out through our own checked address, so nothing else changes.
 */
export interface FileStore {
  put(key: string, bytes: Uint8Array): Promise<void>;
  get(key: string): Promise<Uint8Array<ArrayBuffer>>;
  remove(key: string): Promise<void>;
}

/** Made on the server, never from a file's own name. The institute comes first, so its files are together. */
export const newFileKey = (tenantId: string) => `${tenantId}/${randomUUID()}`;

const KEY = /^[0-9a-f-]{36}\/[0-9a-f-]{36}$/;

export function folderStore(folder: string): FileStore {
  const pathOf = (key: string) => {
    if (!KEY.test(key)) throw new Error("Not a file key.");
    return resolve(/* turbopackIgnore: true */ folder, key);
  };
  return {
    async put(key, bytes) {
      const path = pathOf(key);
      await mkdir(dirname(path), { recursive: true, mode: 0o700 });
      await writeFile(path, bytes, { flag: "wx", mode: 0o600 });
    },
    get: async (key) => new Uint8Array(await readFile(pathOf(key))),
    remove: (key) => rm(pathOf(key), { force: true }),
  };
}

export const getFileStore = () => folderStore(getEnv().FILES_FOLDER);
