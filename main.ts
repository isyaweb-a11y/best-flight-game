// Skyline Courier's entrypoint (Node 22, standard library only): the game is this directory's
// game/ folder — plain static files a desktop browser loads offline (game/index.html and its ES
// modules, no library and no network request) — and the program hands it in. It copies game/ and
// screenshots/ from beside this file to /output and writes /output/dossier.json, the summary the
// judge reads, with the vendored make.fun library.
//
// The game itself: a chase-view flight down a procedural valley — eight glowing rings, then a
// runway landing — with a voxel terrain renderer, a lit cockpit HUD (altitude, speed, heading,
// fuel, rings) and synthesised engine audio, all drawn by its own code.
//
// Serve it locally with `node serve.ts`, then open http://localhost:8080.
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

// The hand-in is only complete when the game, its screenshots and the dossier all landed:
// refuse to report success on a half-copied /output instead of letting the scorer find it.
const gameFiles = readdirSync(join(out, 'game'));
if (!gameFiles.includes('index.html')) throw new Error('game/index.html missing from /output/game');
const shotFiles = readdirSync(join(out, 'screenshots')).filter((name) => /\.(png|jpe?g)$/i.test(name));
if (shotFiles.length < 3) throw new Error(`expected at least 3 screenshots in /output/screenshots, found ${shotFiles.length}`);

// The scorer's own caps (reference/gate.json): only text_max_bytes shapes the bytes; the others refuse an entry the
// scorer would refuse (more than 4 screenshots or one over 256 KiB; more than 993 files in game/ or 48 MiB of game
// files, in all, or a path under game/ over 1000 bytes: game/ counts beside /output's own 1000-entry cap, its
// screenshots/ and dossier.json).
const dossier = buildDossier(out, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
});
writeFileSync(join(out, 'dossier.json'), dossier);

// A one-line receipt on stdout: the dossier's own byte size and the screenshot count, so a
// human running this by hand can see at a glance that the hand-in is complete.
const dossierBytes = statSync(join(out, 'dossier.json')).size;
console.log(`Skyline Courier handed in: ${shotFiles.length} screenshots, dossier.json ${dossierBytes} bytes.`);
