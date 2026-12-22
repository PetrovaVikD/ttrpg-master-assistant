
import { describe, it, expect } from 'vitest';

import {
    parseStatValue,
    toggleSkill,
    addAction,
    removeByIndex,
    parseTextArray,
    addProperty
} from '../../src/utils/formUtils.js';

describe('UT-06. Преобразование характеристик', () => {

    it.each([
        ['UT-06-01. Целое число', 15, 15],
        ['UT-06-02. Строковое число', '18', 18],
        ['UT-06-03. Нулевое значение', 0, 0],
        ['UT-06-04. Отрицательное число', '-2', -2],
        ['UT-06-05. Дробное число', '15.7', 15],
        ['UT-06-06. Пустая строка', '', 0],
        ['UT-06-07. Нечисловая строка', 'abc', 0],
        ['UT-06-08. Значение null', null, 0],
        ['UT-06-09. Значение undefined', undefined, 0],
        ['UT-06-10. Строка с пробелами', ' 12 ', 12]
    ])('%s', (name, input, expected) => {
        expect(parseStatValue(input)).toBe(expected);
    });
});

describe('UT-07. Управление навыками', () => {

    it.each([
        [
            'UT-07-01. Добавление первого навыка',
            [], 'Атлетика', ['Атлетика']
        ],
        [
            'UT-07-02. Добавление нового навыка',
            ['Атлетика'], 'Скрытность',
            ['Атлетика', 'Скрытность']
        ],
        [
            'UT-07-03. Исключение навыка',
            ['Атлетика', 'Скрытность'],
            'Атлетика', ['Скрытность']
        ],
        [
            'UT-07-04. Исключение последнего навыка',
            ['Атлетика'], 'Атлетика', []
        ]
    ])('%s', (name, skills, skill, expected) => {
        expect(toggleSkill(skills, skill))
            .toEqual(expected);
    });

    it('UT-07-05. Повторное переключение', () => {
        const original = ['Атлетика'];

        const updated = toggleSkill(
            original, 'Скрытность'
        );

        expect(toggleSkill(updated, 'Скрытность'))
            .toEqual(original);
    });

    it('UT-07-06. Неизменность исходного массива', () => {
        const skills = ['Атлетика'];

        toggleSkill(skills, 'Скрытность');

        expect(skills).toEqual(['Атлетика']);
    });
});

describe('UT-08.1. Добавление действий', () => {

    const action = {
        name: 'Удар мечом',
        type: 'Ближняя атака',
        description: '1d8 урона'
    };

    it('UT-08.1-01. Добавление первого действия', () => {
        expect(addAction([], action))
            .toEqual([action]);
    });

    it('UT-08.1-02. Добавление второго действия', () => {
        const existing = { name: 'Выстрел' };

        expect(addAction([existing], action))
            .toEqual([existing, action]);
    });

    it('UT-08.1-03. Пустое название', () => {
        expect(addAction([], { name: '' }))
            .toEqual([]);
    });

    it('UT-08.1-04. Название из пробелов', () => {
        expect(addAction([], { name: '   ' }))
            .toEqual([]);
    });

    it('UT-08.1-05. Копирование объекта действия', () => {
        const result = addAction([], action);

        expect(result[0]).toEqual(action);
        expect(result[0]).not.toBe(action);
    });

    it('UT-08.1-06. Неизменность исходного массива', () => {
        const actions = [];

        addAction(actions, action);

        expect(actions).toEqual([]);
    });
});

describe('UT-08.2. Удаление действий', () => {

    const a = { name: 'Удар' };
    const b = { name: 'Выстрел' };
    const c = { name: 'Заклинание' };

    it.each([
        ['UT-08.2-01. Первое действие', 0, [b, c]],
        ['UT-08.2-02. Среднее действие', 1, [a, c]],
        ['UT-08.2-03. Последнее действие', 2, [a, b]],
        ['UT-08.2-04. Несуществующий индекс', 5, [a, b, c]],
        ['UT-08.2-05. Отрицательный индекс', -1, [a, b, c]]
    ])('%s', (name, index, expected) => {
        expect(removeByIndex([a, b, c], index))
            .toEqual(expected);
    });

    it('UT-08.2-06. Неизменность исходного массива', () => {
        const actions = [a, b, c];

        removeByIndex(actions, 1);

        expect(actions).toEqual([a, b, c]);
    });
});

describe('UT-10. Преобразование текста в массив', () => {

    it.each([
        [
            'UT-10-01. Одно значение',
            'Огонь', ['Огонь']
        ],
        [
            'UT-10-02. Несколько значений',
            'Огонь,Холод', ['Огонь', 'Холод']
        ],
        [
            'UT-10-03. Пробелы',
            ' Огонь , Холод ', ['Огонь', 'Холод']
        ],
        [
            'UT-10-04. Пустая строка',
            '', []
        ],
        [
            'UT-10-05. Только пробелы',
            '   ', []
        ],
        [
            'UT-10-06. Пустые элементы',
            'Огонь,,Холод,', ['Огонь', 'Холод']
        ],
        [
            'UT-10-07. Только разделители',
            ',,,', []
        ],
        [
            'UT-10-08. Повторяющиеся значения',
            'Огонь,Огонь', ['Огонь', 'Огонь']
        ]
    ])('%s', (name, input, expected) => {
        expect(parseTextArray(input))
            .toEqual(expected);
    });
});

describe('UT-13.1. Добавление свойств предметов', () => {

    it.each([
        [
            'UT-13.1-01. Первое свойство',
            [], 'Магический', ['Магический']
        ],
        [
            'UT-13.1-02. Дополнительное свойство',
            ['Магический'], 'Лёгкий',
            ['Магический', 'Лёгкий']
        ],
        [
            'UT-13.1-03. Удаление пробелов',
            [], '  Лёгкий  ', ['Лёгкий']
        ],
        [
            'UT-13.1-04. Пустая строка',
            ['Лёгкий'], '', ['Лёгкий']
        ],
        [
            'UT-13.1-05. Только пробелы',
            ['Лёгкий'], '   ', ['Лёгкий']
        ]
    ])('%s', (name, properties, value, expected) => {
        expect(addProperty(properties, value))
            .toEqual(expected);
    });

    it('UT-13.1-06. Неизменность исходного массива', () => {
        const properties = ['Лёгкий'];

        addProperty(properties, 'Магический');

        expect(properties).toEqual(['Лёгкий']);
    });
});

describe('UT-13.2. Удаление свойств предметов', () => {

    it.each([
        [
            'UT-13.2-01. Первое свойство',
            ['Лёгкий', 'Магический'], 0,
            ['Магический']
        ],
        [
            'UT-13.2-02. Последнее свойство',
            ['Лёгкий', 'Магический'], 1,
            ['Лёгкий']
        ],
        [
            'UT-13.2-03. Единственное свойство',
            ['Лёгкий'], 0, []
        ],
        [
            'UT-13.2-04. Несуществующий индекс',
            ['Лёгкий'], 5, ['Лёгкий']
        ],
        [
            'UT-13.2-05. Пустой массив',
            [], 0, []
        ]
    ])('%s', (name, properties, index, expected) => {
        expect(removeByIndex(properties, index))
            .toEqual(expected);
    });
});
