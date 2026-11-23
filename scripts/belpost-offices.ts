// Выгрузка отделений Белпочты → content/belpost-offices.json (тикет 13). Запуск руками, раз в 1–3 месяца:
//   node --import ./scripts/ts-resolve.mjs scripts/belpost-offices.ts            (с api.belpost.by, ≈ 1 минута)
//   node --import ./scripts/ts-resolve.mjs scripts/belpost-offices.ts выгрузка.json   (из готового файла)
// Источник и его риски — research/13-belpost-offices-source.md. Сайт API Белпочты не вызывает.
import { readFileSync, writeFileSync } from 'node:fs';
import { compactOffices, type PostRecord } from '../domain/offices.ts';

const API = 'https://api.belpost.by/api/v1/ops';
const OUT = new URL('../content/belpost-offices.json', import.meta.url);
/** Меньше — значит, API отдал не всё или формат сменился: старый файл не затираем. */
const MIN_OFFICES = 2000;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

interface Page {
  data: PostRecord[];
  last_page: number;
}

const fetchAll = async (): Promise<PostRecord[]> => {
  const records: PostRecord[] = [];
  let last = 1;
  for (let page = 1; page <= last; page += 1) {
    const response = await fetch(`${API}?per_page=100&page=${String(page)}`);
    if (!response.ok)
      throw new Error(`Белпочта ответила ${String(response.status)} на странице ${String(page)}`);
    const body = (await response.json()) as Page;
    records.push(...body.data);
    last = body.last_page;
    process.stdout.write(`\rстраница ${String(page)} из ${String(last)}`);
    await sleep(1000); // не нагружаем чужой сервер
  }
  process.stdout.write('\n');
  return records;
};

const source = process.argv[2];
const records = source
  ? (JSON.parse(readFileSync(source, 'utf8')) as PostRecord[])
  : await fetchAll();

const file = compactOffices(records, new Date().toISOString().slice(0, 10));
if (file.offices.length < MIN_OFFICES) {
  throw new Error(
    `Получилось ${String(file.offices.length)} отделений (< ${String(MIN_OFFICES)}) — файл не записан`,
  );
}

// Одна строка на отделение: файл читается глазами и дружит с git diff.
const rows = file.offices.map((row) => `    ${JSON.stringify(row)}`).join(',\n');
writeFileSync(
  OUT,
  `{\n  "updated": ${JSON.stringify(file.updated)},\n  "regions": ${JSON.stringify(file.regions)},\n  "offices": [\n${rows}\n  ]\n}\n`,
);
console.log(
  `отделений: ${String(file.offices.length)} из ${String(records.length)} записей → content/belpost-offices.json`,
);
