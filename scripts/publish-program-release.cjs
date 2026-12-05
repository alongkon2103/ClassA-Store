#!/usr/bin/env node
'use strict';
// Publish a Godot program build for Tikkies downloads (no dependencies; run on the server).
//   node scripts/publish-program-release.cjs <programKey> <version> <sourceDir> [--root <DESKTOP_PROGRAM_DIR>]
// Copies the program's files into <root>/<programKey>/<version>/, writes meta.json with sha256/size,
// verifies the copies, then switches <root>/<programKey>/current.json atomically. Older versions stay
// on disk (rollback = write the previous version into current.json).
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const FILES = { golf_vacuum: ['GolfVacuum.exe', 'GolfVacuum.pck', 'spec.json'] };
const [key, version, source] = process.argv.slice(2);
const rootArg = process.argv.indexOf('--root');
const root = rootArg > 0 ? process.argv[rootArg + 1] : (process.env.DESKTOP_PROGRAM_DIR || path.join(process.cwd(), 'storage', 'program'));
function fail(msg) { console.error('publish-program-release: ' + msg); process.exit(1); }
if (!FILES[key]) fail('unknown program ' + key);
if (!/^[A-Za-z0-9._+-]{1,40}$/.test(version || '')) fail('invalid version');
if (!source || !fs.statSync(source).isDirectory()) fail('source folder missing');
const sha = (file) => new Promise((resolve, reject) => { const h = crypto.createHash('sha256'); fs.createReadStream(file).on('data', (d) => h.update(d)).on('end', () => resolve(h.digest('hex'))).on('error', reject); });
(async () => {
  const target = path.join(root, key, version);
  if (fs.existsSync(target)) fail('version already published: ' + target);
  const staging = target + '.staging-' + process.pid;
  fs.mkdirSync(staging, { recursive: true });
  const files = [];
  for (const name of FILES[key]) {
    const from = path.join(source, name);
    if (!fs.statSync(from).isFile()) fail('missing ' + name);
    fs.copyFileSync(from, path.join(staging, name));
    const [a, b] = await Promise.all([sha(from), sha(path.join(staging, name))]);
    if (a !== b) fail('copy verification failed for ' + name);
    files.push({ name, sha256: a, size: fs.statSync(from).size });
  }
  if (key === 'golf_vacuum') {
    const spec = JSON.parse(fs.readFileSync(path.join(staging, 'spec.json'), 'utf8'));
    if (spec.programKey !== key || spec.version !== version) fail('spec.json programKey/version (' + spec.programKey + ' ' + spec.version + ') does not match');
  }
  fs.writeFileSync(path.join(staging, 'meta.json'), JSON.stringify({ version, files, publishedAt: new Date().toISOString() }, null, 2));
  fs.renameSync(staging, target);
  const current = path.join(root, key, 'current.json'), tmp = current + '.tmp';
  const previous = fs.existsSync(current) ? JSON.parse(fs.readFileSync(current, 'utf8')).version : null;
  fs.writeFileSync(tmp, JSON.stringify({ version, previous }));
  fs.renameSync(tmp, current);
  console.log(JSON.stringify({ published: key, version, previous, files }));
})().catch((e) => fail(e.message));
