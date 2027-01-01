// The hosted demo stays up until the contest's winners are named, then goes offline.
//   node .github/retire-demo.mjs check     are the winners out?
//   node .github/retire-demo.mjs rewrite   switch the public address off in the config
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';

const LISTING = 'https://devpost.com/api/hackathons?search=cloud9+jetbrains';
const THIS_YEAR = 31571;
const LAST_YEAR = 27479; // finished, winners named: proves the field still says so

const CONFIG = 'wrangler.jsonc';
const MAIN = '"main": "server/worker.ts",';
const OFF = '"workers_dev": false,';
const PLAY = '**Play it:** https://next-in-line.officialasishkumar.workers.dev';
const CLOSED = '**Play it:** run a booth, below. The hosted copy closed when the contest ended.';

async function check() {
  const reply = await fetch(LISTING, { headers: { accept: 'application/json' } });
  if (!reply.ok) throw new Error(`Devpost answered ${reply.status}`);
  const { hackathons } = await reply.json();
  const named = (id) => {
    const found = hackathons.find((h) => h.id === id);
    if (typeof found?.winners_announced !== 'boolean') throw new Error(`No winners field for contest ${id}`);
    console.log(`${found.title}: ${found.open_state}, winners announced: ${found.winners_announced}`);
    return found.winners_announced && found.open_state === 'ended';
  };
  if (!named(LAST_YEAR)) throw new Error("Last year's contest no longer reads as finished, so the field cannot be trusted");
  const winners = named(THIS_YEAR);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `winners=${winners}\n`);
}

function swap(file, from, to) {
  const text = readFileSync(file, 'utf8');
  if (text.includes(to)) return;
  if (!text.includes(from)) throw new Error(`${file} has no line to change: ${from}`);
  writeFileSync(file, text.replace(from, to));
}

function rewrite() {
  swap(CONFIG, MAIN, `${MAIN}\n  ${OFF}\n  "preview_urls": false,`);
  swap('README.md', PLAY, CLOSED);
}

await { check, rewrite }[process.argv[2]]();
