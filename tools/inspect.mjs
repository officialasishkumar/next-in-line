// Runs WebStorm's own inspections over the project, headless, and fails when one of them finds a problem.
//   npm run inspect          WebStorm has to be closed: it allows one copy of itself at a time
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..'), work = mkdtempSync(join(tmpdir(), 'inspect-')), out = join(work, 'out');
mkdirSync(out);
// WebStorm remembers files it has read. A fresh memory means it always reads what is on disk now.
writeFileSync(join(work, 'idea.properties'), `idea.system.path=${join(work, 'system').replaceAll('\\', '/')}\n`);
const app = [process.env.WEBSTORM, '/Applications/WebStorm.app/Contents/MacOS/webstorm', '/opt/webstorm/bin/webstorm', 'C:/Program Files/JetBrains/WebStorm/bin/webstorm64.exe'].find((p) => p && existsSync(p));
if (!app) { console.error('WebStorm was not found. Set WEBSTORM to its launcher.'); process.exit(2); }
const run = spawnSync(app, ['inspect', root, join(root, '.idea/inspectionProfiles/Project_Default.xml'), out, '-v0', '-format', 'json'], { encoding: 'utf8', env: { ...process.env, WEBIDE_PROPERTIES: join(work, 'idea.properties') } });
if (run.status !== 0) { console.error(run.stdout, run.stderr); process.exit(2); }

/** @typedef {{ file: string, line: number, description: string, problem_class?: { name: string } }} Problem */
/** @param {string} f @returns {Problem[]} */
const problems = (f) => Object.values(JSON.parse(readFileSync(join(out, f), 'utf8'))).flat();
/** @type {Problem[]} */
const found = readdirSync(out).filter((f) => f.endsWith('.json') && !f.startsWith('.')).flatMap(problems);
for (const p of found) console.log(`${p.file.replace('file://$PROJECT_DIR$/', '')}:${p.line}  ${p.problem_class?.name ?? ''}: ${p.description.replace(/<[^>]+>/g, '')}`);
rmSync(work, { recursive: true, force: true });
console.log(found.length ? `${found.length} found` : 'clean');
process.exit(found.length ? 1 : 0);
