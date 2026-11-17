// Проверка уязвимостей пакетов для CI: как `npm audit --audit-level=high`, но с коротким списком исключений.
// Запуск: node scripts/audit.mjs (из папки site). Падает (код 1), если:
//  - есть уязвимость high / critical не из списка исключений;
//  - исключение больше не нужно (уязвимость исправили) — чтобы его не забыли убрать.
import { spawnSync } from 'node:child_process';

/**
 * Исключения: только уязвимости без исправленной версии и только в инструментах разработки
 * (в сайт и Worker не попадают). У каждого — почему и с какого числа.
 */
const ALLOWED = {
  // picomatch ≤ 4.0.7 (ReDoS на шаблонах файлов): линтеры, vitest, vite; шаблоны только наши.
  // 17.11.2026 исправленной версии нет. Выйдет — Dependabot обновит, скрипт попросит убрать строку.
  'GHSA-fc5q-39xc-vjpf': 'picomatch — инструменты разработки, фикса нет (17.11.2026)',
};

const BLOCKING = new Set(['high', 'critical']);

const run = spawnSync('npm', ['audit', '--json'], {
  encoding: 'utf8',
  shell: process.platform === 'win32',
});
let report;
try {
  report = JSON.parse(run.stdout);
} catch {
  console.error('audit: npm audit не вернул JSON');
  console.error(run.stderr || run.stdout);
  process.exit(1);
}
if (report.error) {
  console.error(
    `audit: ошибка npm audit — ${report.error.summary ?? JSON.stringify(report.error)}`,
  );
  process.exit(1);
}

/** Уязвимости из отчёта: id (GHSA), пакет, уровень, ссылка. */
const advisories = new Map();
for (const vuln of Object.values(report.vulnerabilities ?? {})) {
  for (const via of vuln.via) {
    if (typeof via !== 'object') continue; // строка — «зависит от уязвимого пакета», сама запись ниже
    const id = via.url?.split('/').pop() ?? String(via.source);
    advisories.set(id, { id, name: via.name, severity: via.severity, url: via.url });
  }
}

const found = [...advisories.values()];
const blocking = found.filter((a) => BLOCKING.has(a.severity) && !(a.id in ALLOWED));
const allowed = found.filter((a) => a.id in ALLOWED);
const stale = Object.keys(ALLOWED).filter((id) => !advisories.has(id));

for (const a of allowed) {
  console.warn(
    `audit: пропущено по исключению — ${a.name} ${a.severity} ${a.url} (${ALLOWED[a.id]})`,
  );
}
const minor = found.filter((a) => !BLOCKING.has(a.severity));
if (minor.length > 0) {
  console.log(
    `audit: ниже high (не блокируют): ${minor.map((a) => `${a.name} ${a.severity}`).join(', ')}`,
  );
}

let failed = false;
if (blocking.length > 0) {
  failed = true;
  console.error('audit: уязвимости high / critical:');
  for (const a of blocking) console.error(`  ${a.name} — ${a.severity} — ${a.url}`);
  console.error(
    'Исправить: npm audit fix (или обновить пакет). Исключение — только если фикса нет, см. ALLOWED.',
  );
}
if (stale.length > 0) {
  failed = true;
  console.error(
    `audit: исключение больше не нужно — уязвимость исправлена, удалите из ALLOWED в scripts/audit.mjs: ${stale.join(', ')}`,
  );
}
if (failed) process.exit(1);
console.log(
  `audit: ок — блокирующих уязвимостей нет (исключений сработало: ${String(allowed.length)})`,
);
