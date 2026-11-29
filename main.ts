// Silat Duel — the hand-in program (Node 22, standard library only).
// Copies this repository's game/ and screenshots/ to the output directory and
// writes dossier.json there with buildDossier from vendor/makefun-game.ts.
// Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// The program must be deterministic: two runs over the same repository write
// byte-identical output.

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's caps, from the kit's gate: the text budget shapes the dossier
// bytes; the others refuse an entry the scorer would refuse (more than 4
// screenshots or one over 256 KiB; more than 993 files in game/ or 48 MiB of
// game files in all, or a path under game/ over 1000 bytes).
const caps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log(`wrote ${join(out, 'dossier.json')}`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`main.ts: no dossier.json written: ${err.message}`);
  console.error(describeOutput(out));
  process.exitCode = 1;
}

/** A short listing of what the program copied, for reading a refusal. */
function describeOutput(dir) {
  const lines = [];
  for (const sub of ['game', 'screenshots']) {
    const path = join(dir, sub);
    if (!existsSync(path)) {
      lines.push(`  ${sub}/ is missing`);
      continue;
    }
    const names = readdirSync(path);
    const total = names.reduce((sum, name) => {
      try {
        return sum + statSync(join(path, name)).size;
      } catch {
        return sum;
      }
    }, 0);
    lines.push(`  ${sub}/: ${names.length} entries, ${total} bytes`);
  }
  return lines.join('\n');
}
