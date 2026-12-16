import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export class DiffGitError extends Error {}

/** Resolve the enclosing Git repository root or throw an actionable error. */
export function gitRepoRoot(cwd = process.cwd()): string {
  try {
    const root = execFileSync('git', ['rev-parse', '--show-toplevel'], {
      cwd,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim();
    if (!root) throw new Error('empty result');
    return root;
  } catch {
    throw new DiffGitError(
      `Not inside a Git repository (working directory: ${cwd}). Run nara diff/guard from a Git checkout.`,
    );
  }
}

/** Verify a Git ref resolves to a commit; return the commit SHA. */
export function verifyGitRef(ref: string, cwd = process.cwd()): string {
  try {
    return execFileSync('git', ['rev-parse', '--verify', `${ref}^{commit}`], {
      cwd,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim();
  } catch {
    throw new DiffGitError(
      `Unknown Git ref "${ref}". Verify the ref exists with: git rev-parse --verify ${ref}`,
    );
  }
}

interface RefBlob {
  path: string;
  sha: string;
  size: number;
}

const MAX_BATCH_BYTES = 32 * 1024 * 1024;
const MAX_BATCH_BUFFER = 64 * 1024 * 1024;

function listRefBlobs(ref: string, cwd: string): RefBlob[] {
  let output: Buffer;
  try {
    output = execFileSync('git', ['ls-tree', '-r', '-l', '-z', ref], { cwd, stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (error) {
    throw new DiffGitError(
      `Unreadable repository state for ref "${ref}": ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  const entries: RefBlob[] = [];
  for (const line of output.toString('utf8').split('\0')) {
    if (!line) continue;
    // Format: "<mode> <type> <sha> <size>\t<path>"
    const tab = line.indexOf('\t');
    if (tab < 0) continue;
    const meta = line.slice(0, tab).trim().split(/\s+/);
    const filePath = line.slice(tab + 1);
    if (meta[1] !== 'blob' || !meta[2]) continue;
    if (!filePath || path.isAbsolute(filePath) || filePath.split('/').includes('..')) continue;
    const size = Number.parseInt(meta[3] ?? '0', 10);
    entries.push({ path: filePath, sha: meta[2], size: Number.isFinite(size) ? size : 0 });
  }
  return entries;
}

function writeBlobBatch(ref: string, cwd: string, directory: string, batch: readonly RefBlob[]): void {
  const input = `${batch.map((entry) => entry.sha).join('\n')}\n`;
  let output: Buffer;
  try {
    output = execFileSync('git', ['cat-file', '--batch'], {
      cwd,
      input,
      stdio: ['pipe', 'pipe', 'pipe'],
      maxBuffer: MAX_BATCH_BUFFER,
    });
  } catch (error) {
    throw new DiffGitError(
      `Unreadable repository state for ref "${ref}": ${error instanceof Error ? error.message : String(error)}`,
    );
  }

  let offset = 0;
  for (const entry of batch) {
    const newline = output.indexOf(0x0a, offset);
    if (newline < 0) {
      throw new DiffGitError(`Unreadable repository state for ref "${ref}" at path "${entry.path}": truncated git cat-file output.`);
    }
    const header = output.subarray(offset, newline).toString('utf8').split(' ');
    if (header[1] !== 'blob') {
      throw new DiffGitError(
        `Unreadable repository state for ref "${ref}" at path "${entry.path}": expected blob, got "${header.slice(1).join(' ')}".`,
      );
    }
    const size = Number.parseInt(header[2] ?? '', 10);
    const start = newline + 1;
    const end = start + size;
    if (!Number.isFinite(size) || size < 0 || end > output.length) {
      throw new DiffGitError(`Unreadable repository state for ref "${ref}" at path "${entry.path}": invalid blob length.`);
    }
    const content = output.subarray(start, end);
    // `git cat-file --batch` terminates every object payload with a single LF.
    offset = end + 1;

    const destination = path.resolve(directory, entry.path);
    if (destination !== directory && !destination.startsWith(`${directory}${path.sep}`)) continue;
    mkdirSync(path.dirname(destination), { recursive: true });
    writeFileSync(destination, content);
  }
}

/**
 * Materialize a Git ref into an isolated temporary directory using only
 * read-only plumbing (`ls-tree`, `cat-file --batch`). Never touches the
 * working tree. The caller MUST remove the returned directory (see
 * `removeTempDir`).
 */
export function materializeRef(ref: string, cwd = process.cwd()): string {
  verifyGitRef(ref, cwd);
  const directory = mkdtempSync(path.join(os.tmpdir(), 'nara-diff-'));
  try {
    const entries = listRefBlobs(ref, cwd);
    let batch: RefBlob[] = [];
    let batchBytes = 0;
    for (const entry of entries) {
      if (batch.length > 0 && batchBytes + entry.size > MAX_BATCH_BYTES) {
        writeBlobBatch(ref, cwd, directory, batch);
        batch = [];
        batchBytes = 0;
      }
      batch.push(entry);
      batchBytes += entry.size + 128;
    }
    if (batch.length > 0) {
      writeBlobBatch(ref, cwd, directory, batch);
    }
    // Marker proves the snapshot came from a ref, not the working tree.
    if (!existsSync(directory)) {
      throw new DiffGitError(`Unreadable repository state for ref "${ref}": materialization produced no directory.`);
    }
    return directory;
  } catch (error) {
    rmSync(directory, { recursive: true, force: true });
    throw error;
  }
}

export function removeTempDir(directory: string): void {
  rmSync(directory, { recursive: true, force: true });
}
