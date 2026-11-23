import { describe, expect, it } from 'vitest';
import {
  REGIONS,
  compactOffices,
  findOffices,
  localityLabel,
  officeLabel,
  parseOffices,
  type Office,
  type OfficesFile,
  type PostRecord,
} from './offices';

const record = (patch: Partial<PostRecord> = {}): PostRecord => ({
  name: 'ОПС Смолевичи',
  postcode: '222210',
  region: 'Минская',
  district: 'Смолевичский',
  city: 'Смолевичи',
  street_type: 'ул',
  street: 'Советская',
  house: '5',
  building: null,
  ...patch,
});

describe('compactOffices — выгрузка Белпочты → наш файл', () => {
  it('оставляет обычное отделение: индекс, населённый пункт, область, район, адрес', () => {
    const file = compactOffices([record()], '2026-11-23');
    expect(file.updated).toBe('2026-11-23');
    expect(file.regions).toEqual([...REGIONS]);
    expect(file.offices).toEqual([
      ['222210', 'Смолевичи', REGIONS.indexOf('Минская'), 'Смолевичский', 'ул. Советская, 5'],
    ]);
  });

  it('корпус дописывает через дробь; без улицы остаётся дом', () => {
    const file = compactOffices(
      [
        record({ building: '1' }),
        record({ postcode: '222211', street_type: null, street: null, house: '12' }),
      ],
      'd',
    );
    expect(file.offices.map((o) => o[4])).toEqual(['ул. Советская, 5/1', '12']);
  });

  it('выкидывает не-отделения: передвижные, пункты, бизнес-почту, служебные G81xx', () => {
    const names = [
      'ПОПС №3 г.Толочин (стоянка н.п.Матиево)',
      'ППС ОПС №2 г.Толочин',
      'Бизнес-почта г.Борисов',
      'Участок Сектор №2',
      'G8117',
    ];
    const file = compactOffices(
      names.map((name) => record({ name })),
      'd',
    );
    expect(file.offices).toEqual([]);
  });

  it('выкидывает закрытые временно и записи без нормального индекса', () => {
    const file = compactOffices(
      [
        record({ name: 'ОПС Запрудье (временно не работает)' }),
        record({ postcode: '22221' }),
        record({ postcode: null }),
      ],
      'd',
    );
    expect(file.offices).toEqual([]);
  });

  it('приводит область к семи областям и Минску; непонятная — отбрасывает запись', () => {
    const file = compactOffices(
      [
        record({ postcode: '246001', region: 'гомельская' }),
        record({ postcode: '224001', region: 'Брестский' }),
        record({ postcode: '220001', region: 'Минск', city: 'Минск', district: null }),
        record({ postcode: '222001', region: 'Минская область' }),
        record({ postcode: '999001', region: 'Марс' }),
      ],
      'd',
    );
    expect(file.offices.map((o) => REGIONS[o[2]])).toEqual([
      'Брестская',
      'Гомельская',
      'Минская',
      'г. Минск',
    ]);
  });

  it('один и тот же индекс с одним адресом не дублируется', () => {
    expect(compactOffices([record(), record()], 'd').offices).toHaveLength(1);
  });

  it('порядок: по области, потом по населённому пункту и индексу — файл стабилен между выгрузками', () => {
    const file = compactOffices(
      [
        record({ postcode: '222212', city: 'Яблоня' }),
        record({ postcode: '222210', city: 'Смолевичи' }),
        record({ postcode: '220030', region: 'Минск', city: 'Минск', district: null }),
        record({ postcode: '246000', region: 'Гомельская', city: 'Гомель' }),
      ],
      'd',
    );
    expect(file.offices.map((o) => o[0])).toEqual(['246000', '222210', '222212', '220030']);
  });
});

const sample: OfficesFile = {
  updated: '2026-11-23',
  regions: [...REGIONS],
  offices: [
    ['222210', 'Смолевичи', 4, 'Смолевичский', 'ул. Советская, 5'],
    ['222215', 'Смолевичи', 4, 'Смолевичский', 'ул. Слободская, 1'],
    ['222230', 'Смолярка', 4, 'Смолевичский', 'ул. Центральная, 2'],
    ['220030', 'Минск', 6, '', 'пр. Независимости, 10'],
    ['220004', 'Минск', 6, '', 'ул. Ленина, 1'],
    ['213000', 'Мир', 5, 'Кореличский', 'ул. Советская, 1'],
    ['231001', 'Мирное', 3, 'Лидский', 'ул. Мира, 3'],
    ['247777', 'Ёлка', 2, 'Гомельский', 'ул. Лесная, 1'],
  ],
};

describe('parseOffices', () => {
  it('читает файл в список отделений', () => {
    const offices = parseOffices(sample);
    expect(offices?.[0]).toEqual({
      index: '222210',
      locality: 'Смолевичи',
      region: 'Минская',
      district: 'Смолевичский',
      address: 'ул. Советская, 5',
    });
    expect(offices).toHaveLength(sample.offices.length);
  });

  it('битый файл — null, а не падение страницы заказа', () => {
    expect(parseOffices(null)).toBeNull();
    expect(parseOffices({ offices: 'x' })).toBeNull();
    expect(parseOffices({ ...sample, offices: [['1', 'a']] })).toBeNull();
    expect(parseOffices({ ...sample, offices: [['222210', 'А', 99, '', 'б']] })).toBeNull();
  });
});

describe('findOffices — поиск по тому, что покупатель набрал в поле «Город»', () => {
  const offices = parseOffices(sample)!;
  const indexes = (query: string) => findOffices(offices, query).offices.map((o) => o.index);

  it('меньше двух букв — ничего не ищем', () => {
    expect(indexes('')).toEqual([]);
    expect(indexes(' с ')).toEqual([]);
  });

  it('ищет по началу названия, без учёта регистра и пробелов по краям', () => {
    expect(indexes('  смолев ')).toEqual(['222210', '222215']);
  });

  it('«ё» и «е» — одно и то же', () => {
    expect(indexes('елка')).toEqual(['247777']);
    expect(indexes('ёлка')).toEqual(['247777']);
  });

  it('точное название идёт раньше похожих: «Мир» — перед «Мирное»', () => {
    expect(indexes('мир')).toEqual(['213000', '231001']);
  });

  it('несколько отделений города — по возрастанию индекса', () => {
    expect(indexes('Минск')).toEqual(['220004', '220030']);
  });

  it('тип пункта перед названием не мешает: «г. Минск», «аг. Мир»', () => {
    expect(indexes('г. Минск')).toEqual(['220004', '220030']);
    expect(indexes('аг.мир')).toEqual(['213000', '231001']);
  });

  it('нет такого города — пусто', () => {
    expect(findOffices(offices, 'Нептун')).toEqual({ offices: [], more: 0 });
  });

  it('лимит: лишнее не показываем, но говорим сколько ещё', () => {
    const many: Office[] = Array.from({ length: 5 }, (_, i) => ({
      index: `22000${String(i)}`,
      locality: 'Минск',
      region: 'г. Минск',
      district: '',
      address: `ул. ${String(i)}`,
    }));
    const found = findOffices(many, 'минск', 3);
    expect(found.offices).toHaveLength(3);
    expect(found.more).toBe(2);
  });
});

describe('подписи', () => {
  const all = parseOffices(sample) ?? [];
  const smolevichi = all.find((o) => o.index === '222210')!;
  const minsk = all.find((o) => o.index === '220030')!;

  it('населённый пункт с областью и районом — чтобы отличить одноимённые', () => {
    expect(localityLabel(smolevichi)).toBe('Смолевичи, Минская обл., Смолевичский р-н');
    expect(localityLabel(minsk)).toBe('Минск');
  });

  it('отделение: индекс и адрес', () => {
    expect(officeLabel(smolevichi)).toBe('222210 — ул. Советская, 5');
  });
});
