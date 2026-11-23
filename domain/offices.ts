// Отделения Белпочты (тикет 13): сжатие выгрузки api.belpost.by → наш файл и поиск по городу.
// Чистые функции: без Angular и DOM. Файл целиком — `content/belpost-offices.json`, его делает
// `scripts/belpost-offices.ts`; на сайте он грузится только в `/zakaz` (флаг `officePicker`).
import * as v from 'valibot';

/** Семь областей и Минск. Номер в этом списке — «регион» в строке файла. */
export const REGIONS = [
  'Брестская',
  'Витебская',
  'Гомельская',
  'Гродненская',
  'Минская',
  'Могилевская',
  'г. Минск',
] as const;

const MINSK = REGIONS.indexOf('г. Минск');

/** Запись API Белпочты — только то, что нам нужно (остальные поля игнорируем). */
export interface PostRecord {
  name: string | null;
  postcode: string | null;
  region: string | null;
  district: string | null;
  city: string | null;
  street_type: string | null;
  street: string | null;
  house: string | null;
  building: string | null;
}

/** Строка файла: индекс, населённый пункт, номер области, район, адрес. */
export type OfficeRow = readonly [
  index: string,
  locality: string,
  region: number,
  district: string,
  address: string,
];

export interface OfficesFile {
  /** Дата выгрузки, ГГГГ-ММ-ДД. */
  updated: string;
  regions: string[];
  offices: OfficeRow[];
}

export interface Office {
  index: string;
  locality: string;
  region: string;
  district: string;
  address: string;
}

const clean = (s: string | null | undefined): string => (s ?? '').trim();

/** Нормализация для сравнения: регистр, «ё», лишние пробелы. */
const fold = (s: string): string => s.toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ').trim();

const regionOf = (raw: string | null): number => {
  const r = fold(clean(raw));
  if (r === 'минск') return MINSK;
  if (r.startsWith('минск')) return REGIONS.indexOf('Минская');
  return REGIONS.findIndex((name) => name !== 'г. Минск' && r.startsWith(fold(name).slice(0, 5)));
};

const addressOf = (r: PostRecord): string => {
  const street = clean(r.street) ? `${clean(r.street_type)} ${clean(r.street)}`.trim() : '';
  const house = [clean(r.house), clean(r.building)].filter(Boolean).join('/');
  return [street.replace(/^(\S+)\s/, '$1. '), house].filter(Boolean).join(', ');
};

/**
 * Выгрузка Белпочты → файл для сайта. Оставляем только обычные отделения (`ОПС …`): передвижные,
 * почтовые пункты, участки, бизнес-почта и служебные G81xx — не то, куда покупатель идёт за
 * посылкой. Закрытые временно, записи без 6-значного индекса и с непонятной областью — тоже мимо.
 */
export const compactOffices = (records: readonly PostRecord[], updated: string): OfficesFile => {
  const seen = new Set<string>();
  const rows: OfficeRow[] = [];
  for (const r of records) {
    const name = clean(r.name);
    const index = clean(r.postcode);
    const locality = clean(r.city);
    const region = regionOf(r.region);
    if (!/^ОПС(\s|$)/.test(name) || /временно не работает/i.test(name)) continue;
    if (!/^\d{6}$/.test(index) || !locality || region < 0) continue;
    const address = addressOf(r);
    if (seen.has(`${index}|${address}`)) continue;
    seen.add(`${index}|${address}`);
    rows.push([index, locality, region, clean(r.district), address]);
  }
  rows.sort((a, b) => a[2] - b[2] || a[1].localeCompare(b[1], 'ru') || a[0].localeCompare(b[0]));
  return { updated, regions: [...REGIONS], offices: rows };
};

const rowSchema = v.tuple([
  v.pipe(v.string(), v.regex(/^\d{6}$/)),
  v.pipe(v.string(), v.minLength(1)),
  v.pipe(v.number(), v.integer(), v.minValue(0)),
  v.string(),
  v.string(),
]);

const fileSchema = v.object({
  updated: v.string(),
  regions: v.array(v.string()),
  offices: v.array(rowSchema),
});

/** Файл → список отделений; битый или с неверной областью — `null` (форма заказа остаётся как была). */
export const parseOffices = (raw: unknown): Office[] | null => {
  const parsed = v.safeParse(fileSchema, raw);
  if (!parsed.success) return null;
  const { regions, offices } = parsed.output;
  const result: Office[] = [];
  for (const [index, locality, region, district, address] of offices) {
    const name = regions[region];
    if (name === undefined) return null;
    result.push({ index, locality, region: name, district, address });
  }
  return result;
};

/** «г. Минск», «аг.мир», «д Заречье» → название без типа. */
const stripType = (s: string): string =>
  s.replace(/^(?:г\.п|гп|г|аг|д|п|пгт|х|нп)(?:\.\s*|\s+)/, '');

export const MIN_QUERY = 2;

/**
 * Отделения по тому, что покупатель набрал в поле «Город»: по началу названия; точное совпадение
 * раньше похожих; внутри — по области и индексу. Лишнее сверх `limit` не отдаём, но говорим сколько.
 */
export const findOffices = (
  offices: readonly Office[],
  query: string,
  limit = 60,
): { offices: Office[]; more: number } => {
  const q = stripType(fold(query));
  if (q.length < MIN_QUERY) return { offices: [], more: 0 };
  const found: { office: Office; exact: boolean }[] = [];
  for (const office of offices) {
    const locality = fold(office.locality);
    if (locality.startsWith(q)) found.push({ office, exact: locality === q });
  }
  const regionOrder = (o: Office) => REGIONS.indexOf(o.region as (typeof REGIONS)[number]);
  found.sort(
    (a, b) =>
      Number(b.exact) - Number(a.exact) ||
      regionOrder(a.office) - regionOrder(b.office) ||
      a.office.locality.localeCompare(b.office.locality, 'ru') ||
      a.office.index.localeCompare(b.office.index),
  );
  return {
    offices: found.slice(0, limit).map((f) => f.office),
    more: Math.max(0, found.length - limit),
  };
};

/** «Смолевичи, Минская обл., Смолевичский р-н» — чтобы отличить одноимённые деревни. */
export const localityLabel = (o: Office): string => {
  if (o.region === 'г. Минск') return o.locality;
  return [o.locality, `${o.region} обл.`, o.district && `${o.district} р-н`]
    .filter(Boolean)
    .join(', ');
};

export const officeLabel = (o: Office): string => `${o.index} — ${o.address}`;
