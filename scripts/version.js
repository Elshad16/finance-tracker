/* Обновляет версию сразу в package.json и app.json (version + android.versionCode).
   Использование: node scripts/version.js patch|minor|major|x.y.z */

const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const pkgPath = path.join(root, 'package.json');
const appPath = path.join(root, 'app.json');
const changelogPath = path.join(root, 'CHANGELOG.md');

const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
const appJson = JSON.parse(fs.readFileSync(appPath, 'utf8'));

const arg = process.argv[2];
if (!arg) {
  console.error('Укажите версию: patch | minor | major | 1.2.3');
  process.exit(1);
}

function parse(version) {
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(version.replace(/^v/, ''));
  if (!match) throw new Error(`Некорректная версия: ${version}`);
  return { major: Number(match[1]), minor: Number(match[2]), patch: Number(match[3]) };
}

function bump(current, kind) {
  const { major, minor, patch } = parse(current);
  if (kind === 'major') return `${major + 1}.0.0`;
  if (kind === 'minor') return `${major}.${minor + 1}.0`;
  if (kind === 'patch') return `${major}.${minor}.${patch + 1}`;
  parse(kind);
  return kind;
}

const next = bump(pkg.version, arg);
const nextCode = Number(appJson.expo.android?.versionCode ?? 0) + 1;

pkg.version = next;
appJson.expo.version = next;
appJson.expo.android = { ...appJson.expo.android, versionCode: nextCode };

fs.writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`);
fs.writeFileSync(appPath, `${JSON.stringify(appJson, null, 2)}\n`);

// Переносим Unreleased в новую версию, оставляя свежий пустой раздел.
if (fs.existsSync(changelogPath)) {
  const d = new Date();
  const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate(),
  ).padStart(2, '0')}`;
  const text = fs.readFileSync(changelogPath, 'utf8');
  const updated = text.replace(
    '## [Unreleased]',
    `## [Unreleased]\n\n## [${next}] — ${today}`,
  );
  fs.writeFileSync(changelogPath, updated);
}

console.log(`Версия: ${pkg.version} (versionCode ${nextCode})`);
console.log('Не забудьте: git add -A && git commit -m "chore(release): v'
  + `${next}" && git tag -a v${next} -m "v${next}"`);
