import { expect, it } from 'vitest';
import { validateStats } from '../../../shared/validateStats.mjs';

it.each(['character', 'creature'])('Проверяет границы характеристик %s', kind => {
    expect(validateStats({ ac: 0, hp: 1, current_hp: 0, xp: 0 }, kind, 1)).toBeNull();
    for (const key of ['ac', 'hp', 'current_hp', 'xp', 'armor_class', 'hit_points']) {
        for (const value of [-1, 0.5, '', null, true, [], '2abc', Infinity]) {
            expect(validateStats({ [key]: value }, kind)).toMatch(/целое число/);
        }
    }
    expect(validateStats({ hp: 0 }, kind)).toMatch(/Максимальные/);
});

it('Проверяет уровень персонажа и допускает частичные изменения', () => {
    expect(validateStats(undefined, 'character')).toBeNull();
    expect(validateStats({}, 'character', 21)).toBeNull();
    for (const level of [0, -1, 1.5, null, false, 2147483648]) {
        expect(validateStats({}, 'character', level)).toMatch(/Уровень/);
    }
});

it('Проверяет дробные показатели опасности', () => {
    for (const cr of [0, '1/8', '0,25', 0.5, '2']) {
        expect(validateStats({ cr }, 'creature')).toBeNull();
    }
    for (const cr of ['1/0', -1, '-1/2', '', null, '1abc']) {
        expect(validateStats({ cr }, 'creature')).toMatch(/опасности/);
    }
});

it('Учитывает диапазон smallint в бестиарии группы', () => {
    expect(validateStats({ ac: 0, hp: 32767 }, 'party')).toBeNull();
    expect(validateStats({ hp: 32768 }, 'party')).toMatch(/32767/);
});
