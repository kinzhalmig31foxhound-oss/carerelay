import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const SHARED = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const REPO = path.resolve(SHARED, "..");

export const readText = (rel: string): string => fs.readFileSync(path.join(SHARED, rel), "utf8");
export const readJson = <T = any>(rel: string): T => JSON.parse(readText(rel)) as T;

export function listJson(dir = SHARED): string[] {
  const out: string[] = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === "node_modules") continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...listJson(p));
    else if (e.name.endsWith(".json") && e.name !== "package-lock.json") out.push(path.relative(SHARED, p).split(path.sep).join("/"));
  }
  return out.sort();
}

/** Red-flag normalisation exactly as described in safety/red-flags.json (used here only to check seed consistency). */
export function normalizeForFlags(s: string): string {
  return s
    .replace(/[​-‍⁠﻿­]/gu, "")
    .toLowerCase()
    .replace(/[‘’`´]/g, "'")
    .replace(/'/g, "")
    .replace(/[^\p{L}\p{N}]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}
