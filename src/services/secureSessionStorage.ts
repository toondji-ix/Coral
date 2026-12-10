import * as SecureStore from "expo-secure-store";
import { SupportedStorage } from "@supabase/supabase-js";

const chunkPrefix = "bond-secure-session-chunks:";
const chunkSize = 400;

interface ChunkManifest {
  generation: string;
  count: number;
}

function readManifest(value: string): ChunkManifest | null {
  if (!value.startsWith(chunkPrefix)) return null;

  try {
    const manifest: unknown = JSON.parse(value.slice(chunkPrefix.length));
    if (
      typeof manifest === "object" &&
      manifest !== null &&
      "generation" in manifest &&
      typeof manifest.generation === "string" &&
      "count" in manifest &&
      typeof manifest.count === "number" &&
      Number.isInteger(manifest.count) &&
      manifest.count > 0 &&
      manifest.count <= 1000
    ) {
      return { generation: manifest.generation, count: manifest.count };
    }
  } catch {
    throw new Error("Secure session storage metadata is corrupted. Sign in again.");
  }

  throw new Error("Secure session storage metadata is invalid. Sign in again.");
}

function splitValue(value: string) {
  const chunks: string[] = [];
  let start = 0;
  while (start < value.length) {
    let end = Math.min(start + chunkSize, value.length);
    const lastCodeUnit = value.charCodeAt(end - 1);
    if (end < value.length && lastCodeUnit >= 0xd800 && lastCodeUnit <= 0xdbff) {
      end -= 1;
    }
    chunks.push(value.slice(start, end));
    start = end;
  }
  return chunks;
}

async function removeChunks(key: string, manifest: ChunkManifest) {
  await Promise.all(
    Array.from({ length: manifest.count }, (_, index) =>
      SecureStore.deleteItemAsync(
        `${key}.${manifest.generation}.${index}`,
      ),
    ),
  );
}

export const secureSessionStorage: SupportedStorage = {
  getItem: async (key) => {
    const stored = await SecureStore.getItemAsync(key);
    if (stored === null) return null;

    const manifest = readManifest(stored);
    if (!manifest) return stored;

    const chunks = await Promise.all(
      Array.from({ length: manifest.count }, (_, index) =>
        SecureStore.getItemAsync(`${key}.${manifest.generation}.${index}`),
      ),
    );
    if (chunks.some((chunk) => chunk === null)) {
      throw new Error("Secure session data is incomplete. Sign in again.");
    }
    return chunks.join("");
  },
  setItem: async (key, value) => {
    const previousValue = await SecureStore.getItemAsync(key);
    const previousManifest = previousValue
      ? readManifest(previousValue)
      : null;

    if (value.length <= chunkSize) {
      await SecureStore.setItemAsync(key, value);
      if (previousManifest) await removeChunks(key, previousManifest);
      return;
    }

    const generation = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const chunks = splitValue(value);
    await Promise.all(
      chunks.map((chunk, index) =>
        SecureStore.setItemAsync(`${key}.${generation}.${index}`, chunk),
      ),
    );
    await SecureStore.setItemAsync(
      key,
      `${chunkPrefix}${JSON.stringify({ generation, count: chunks.length })}`,
    );
    if (previousManifest) await removeChunks(key, previousManifest);
  },
  removeItem: async (key) => {
    const stored = await SecureStore.getItemAsync(key);
    const manifest = stored ? readManifest(stored) : null;
    await SecureStore.deleteItemAsync(key);
    if (manifest) await removeChunks(key, manifest);
  },
};
