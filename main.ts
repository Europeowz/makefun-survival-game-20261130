import fs from 'node:fs';
import path from 'node:path';
import { buildDossier } from './vendor/makefun-game.ts';

const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

fs.mkdirSync(outputDir, { recursive: true });

const baseDir = import.meta.dirname ?? process.cwd();
const gameSrc = path.join(baseDir, 'game');
const screenshotsSrc = path.join(baseDir, 'screenshots');
const gameDest = path.join(outputDir, 'game');
const screenshotsDest = path.join(outputDir, 'screenshots');

if (fs.existsSync(gameSrc)) {
  fs.cpSync(gameSrc, gameDest, { recursive: true, force: true });
}
if (fs.existsSync(screenshotsSrc)) {
  fs.cpSync(screenshotsSrc, screenshotsDest, { recursive: true, force: true });
}

const dossierBytes = buildDossier(outputDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
});

fs.writeFileSync(path.join(outputDir, 'dossier.json'), dossierBytes);
