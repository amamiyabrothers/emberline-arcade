// EMBERLINE — hand-in program for the make.fun best-arcade-game bounty.
//
// What this file does, in one breath: it takes the finished game that lives
// next to it (the static files under game/, plus the PNG/JPEG renders under
// screenshots/) and assembles the submission directory the judge expects.
// It copies both folders into the output directory — /output inside the
// grader's container, or wherever MAKEFUN_OUTPUT_DIR points when run locally
// — and then asks the vendored make.fun library to summarise everything into
// /output/dossier.json, the manifest the scorer reads.
//
// The game itself is plain static files a desktop browser loads offline:
// game/index.html at the root, its ES modules beside it, no library fetched
// from the network and no server needed. Run it locally first with
// `node serve.ts` and open http://localhost:8080 to play it.
//
// Outside the grader, the output directory is a stand-in:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// When the dossier builder refuses the entry (a cap is over, a file is
// missing, a screenshot is not a PNG or JPEG), this program does not write a
// half-finished dossier. It prints every refusal it can find, one per line,
// and exits with code 1, so the problem is visible on a local run before
// anything is submitted. The grader keeps whatever a run produced, which is
// why the refusal report matters: it is the only place the failure shows up.

import { closeSync, cpSync, existsSync, lstatSync, mkdirSync, openSync, readSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DOSSIER_MAX_BYTES,
  DOSSIER_MAX_IMAGES,
  DossierError,
  GAME_PATH_MAX_BYTES,
  INDEX_HTML_MAX_BYTES,
  buildDossier,
  type DossierCaps,
} from './vendor/makefun-game.ts';

// ------------------------------------------------------------------ locations

// The directory this file sits in: game/ and screenshots/ live beside it.
const repoRoot = fileURLToPath(new URL('.', import.meta.url));
// The grader hands in /output; a local run points somewhere disposable.
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// ------------------------------------------------------------------ staging

mkdirSync(outputDir, { recursive: true });
cpSync(join(repoRoot, 'game'), join(outputDir, 'game'), { recursive: true });
mkdirSync(join(outputDir, 'screenshots'), { recursive: true });
if (existsSync(join(repoRoot, 'screenshots'))) {
  cpSync(join(repoRoot, 'screenshots'), join(outputDir, 'screenshots'), { recursive: true });
}

// ------------------------------------------------------------------ the caps
//
// These mirror the scorer's own gate (reference/gate.json). Only the text
// cap changes the dossier's bytes; the rest exist so this program fails
// exactly where the scorer would refuse the entry: at most 4 screenshots,
// each at most 256 KiB; at most 993 entries under game/ (the grader caps
// /output itself at 1000 entries, and game/ counts beside screenshots/,
// its 4 files, and dossier.json); at most 48 MiB of game files in total;
// and no path under game/ longer than 1000 bytes.
const dossierCaps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

// ------------------------------------------------------------------ dossier

try {
  writeFileSync(join(outputDir, 'dossier.json'), buildDossier(outputDir, dossierCaps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  // buildDossier stops at the first refusal it meets; list all of them,
  // each with the path and the cap it breaks, then fail the run.
  console.error(describeRefusals(outputDir, dossierCaps, err));
  process.exitCode = 1;
}

// ------------------------------------------------------------------ refusal report
//
// The helpers below re-walk the staged output the way buildDossier does,
// collecting every rule the entry breaks instead of stopping at the first
// one. They only read directory listings and the first 8 bytes of each
// screenshot, nothing more.

/** Format a count with thousands separators, for readable cap messages. */
function grouped(n: number): string {
  return n.toLocaleString('en-US');
}

/** True when `path` exists and is a directory; false for anything else. */
function isDir(path: string): boolean {
  try {
    return lstatSync(path).isDirectory();
  } catch {
    return false;
  }
}

/** A directory's entries, or an empty list plus a refusal line when unreadable. */
function readDir(path: string, shown: string, problems: string[]) {
  try {
    return readdirSync(path, { withFileTypes: true });
  } catch {
    problems.push(`dossier: ${shown} cannot be read`);
    return [];
  }
}

/**
 * Every refusal in the staged game tree: missing or oversized index.html,
 * a path over the byte cap, too many entries, too many bytes in total, or a
 * symbolic link / special file where only plain files belong.
 */
function gameTreeProblems(dir: string, caps: DossierCaps): string[] {
  const problems: string[] = [];
  const root = join(dir, 'game');
  const entryCap = caps.game_max_files ?? Infinity;
  const bytesCap = caps.game_max_bytes ?? Infinity;
  const pathCap = caps.game_path_max_bytes ?? GAME_PATH_MAX_BYTES;

  if (!isDir(root)) {
    problems.push('dossier: game/ is missing or not a directory (it holds the static game files, index.html at its root)');
    return problems;
  }

  const files: { path: string; bytes: number }[] = [];
  const dirs: string[] = [];
  const tooLong: string[] = [];
  const perTopDir = new Map<string, number>();
  let entries = 0;
  // Depth-first walk, one directory at a time; '' is game/ itself.
  const pending = [''];
  while (pending.length > 0) {
    const rel = pending.pop()!;
    const abs = rel === '' ? root : join(root, rel);
    const shown = rel === '' ? 'game/' : `game/${rel}/`;
    for (const entry of readDir(abs, shown, problems)) {
      const path = rel === '' ? entry.name : `${rel}/${entry.name}`;
      if (Buffer.byteLength(path) > pathCap) {
        tooLong.push(`dossier cap: game/${path} is a path of ${grouped(Buffer.byteLength(path))} bytes (max ${grouped(pathCap)})`);
      }
      entries++;
      const top = path.split('/')[0]!;
      if (rel !== '') perTopDir.set(top, (perTopDir.get(top) ?? 0) + 1);
      const stat = lstatSync(join(root, path));
      if (stat.isDirectory()) {
        dirs.push(path);
        pending.push(path);
      } else if (stat.isFile()) {
        files.push({ path, bytes: stat.size });
      } else {
        problems.push(`dossier: game/${path} is a symbolic link or special file (game/ holds plain files and directories only)`);
      }
    }
  }

  problems.push(...tooLong.slice(0, 5));
  if (tooLong.length > 5) {
    problems.push(`dossier cap: ... and ${grouped(tooLong.length - 5)} more paths under game/ over ${grouped(pathCap)} bytes`);
  }
  if (entries > entryCap) {
    const busiest = [...perTopDir]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([top, count]) => `game/${top}/ (${grouped(count)})`);
    problems.push(
      `dossier cap: game/ has ${grouped(entries)} files and directories (max ${grouped(entryCap)})` +
        (busiest.length > 0 ? `; the most in ${busiest.join(', ')}` : ''),
    );
  }
  const totalBytes = files.reduce((sum, f) => sum + f.bytes, 0);
  if (totalBytes > bytesCap) {
    const biggest = [...files]
      .sort((a, b) => b.bytes - a.bytes)
      .slice(0, 3)
      .map((f) => `game/${f.path} (${grouped(f.bytes)} bytes)`);
    problems.push(`dossier cap: game/'s files come to ${grouped(totalBytes)} bytes (max ${grouped(bytesCap)}); the largest: ${biggest.join(', ')}`);
  }
  const index = files.find((f) => f.path === 'index.html');
  if (dirs.includes('index.html')) {
    problems.push('dossier: game/index.html is a directory, not the page');
  } else if (index === undefined) {
    problems.push("dossier: game/index.html is missing (the page a browser opens, at game/'s root)");
  } else if (index.bytes > INDEX_HTML_MAX_BYTES) {
    problems.push(`dossier cap: game/index.html is ${grouped(index.bytes)} bytes (max ${grouped(INDEX_HTML_MAX_BYTES)})`);
  }
  return problems;
}

/** The first 8 bytes of a file, for the PNG/JPEG magic check. */
function headBytes(path: string): Buffer {
  const head = Buffer.alloc(8);
  const fd = openSync(path, 'r');
  try {
    readSync(fd, head, 0, 8, 0);
  } finally {
    closeSync(fd);
  }
  return head;
}

/**
 * Every refusal in the staged screenshots/: a missing or empty folder, too
 * many images, a bad file name, an image over the byte cap, or a file that
 * is neither PNG nor JPEG.
 */
function screenshotProblems(dir: string, caps: DossierCaps): string[] {
  const problems: string[] = [];
  const shotsDir = join(dir, 'screenshots');
  const maxShots = Math.min(caps.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const maxShotBytes = Math.min(caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);

  if (!isDir(shotsDir)) {
    problems.push('dossier: screenshots/ is missing or not a directory (it holds the PNG or JPEG screenshots, the first by name the cover)');
    return problems;
  }
  const names = readDir(shotsDir, 'screenshots/', problems)
    .filter((e) => e.isFile() && !e.name.startsWith('.'))
    .map((e) => e.name)
    .sort();
  if (names.length === 0) {
    problems.push('dossier: screenshots/ holds no image (the first by name is the cover)');
  }
  if (names.length > maxShots) {
    problems.push(`dossier cap: screenshots/ has ${grouped(names.length)} files (max ${grouped(maxShots)}): ${names.join(', ')}`);
  }
  const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  for (const name of names) {
    const path = join(shotsDir, name);
    if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
      problems.push(`dossier: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
    }
    const bytes = lstatSync(path).size;
    if (bytes > maxShotBytes) {
      problems.push(`dossier cap: screenshots/${name} is ${grouped(bytes)} bytes (max ${grouped(maxShotBytes)})`);
    }
    const head = headBytes(path);
    const isPng = head.equals(pngMagic);
    const isJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
    if (!isPng && !isJpeg) {
      problems.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG (screenshots/ holds only the images: keep a file such as shots.json beside it)`);
    }
  }
  return problems;
}

/**
 * The text printed on stderr when buildDossier refuses: every refusal
 * found in the game tree and the screenshots, then buildDossier's own
 * words for the one it stopped at.
 */
function describeRefusals(dir: string, caps: DossierCaps, err: Error): string {
  let found: string[] = [];
  try {
    found = [...gameTreeProblems(dir, caps), ...screenshotProblems(dir, caps)];
  } catch {
    // A file that vanished mid-walk: buildDossier's own words below still
    // name what it refused.
  }
  if (found.length === 0) return `main.ts: no dossier.json written: ${err.message}`;
  return [
    `main.ts: no dossier.json written: buildDossier refuses this entry (${found.length === 1 ? '1 reason' : `${found.length} reasons`}):`,
    ...found.map((line) => `  ${line}`),
    `(buildDossier stopped at the first it met: ${err.message})`,
  ].join('\n');
}
