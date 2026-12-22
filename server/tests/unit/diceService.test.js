
import { describe, it, expect, vi } from 'vitest';

import {
    rollDice
} from '../../src/services/diceService.js';

describe('UT-17. Обычные броски кубиков', () => {

    const diceTypes = [4, 6, 8, 10, 12, 20, 100];

    it.each(
        diceTypes.map((sides, i) => [
            `UT-17-${String(i + 1).padStart(2, '0')}`,
            sides
        ])
    )('%s. Минимальный результат d%i', (id, sides) => {
        const random = vi.fn().mockReturnValue(1);

        const result = rollDice(
            { sides, count: 1 },
            random
        );

        expect(result).toEqual({
            sides,
            count: 1,
            mode: 'normal',
            rolls: [1],
            total: 1
        });

        expect(random).toHaveBeenCalledTimes(1);

        expect(random).toHaveBeenCalledWith(
            1, sides + 1
        );
    });

    it.each(
        diceTypes.map((sides, i) => [
            `UT-17-${String(i + 8).padStart(2, '0')}`,
            sides
        ])
    )('%s. Максимальный результат d%i', (id, sides) => {
        const random = vi.fn().mockReturnValue(sides);

        const result = rollDice(
            { sides, count: 1 },
            random
        );

        expect(result.rolls).toEqual([sides]);
        expect(result.total).toBe(sides);

        expect(random).toHaveBeenCalledWith(
            1, sides + 1
        );
    });

    it('UT-17-15. Суммирование результатов', () => {
        const random = vi.fn()
            .mockReturnValueOnce(4)
            .mockReturnValueOnce(2)
            .mockReturnValueOnce(6);

        const result = rollDice(
            { sides: 6, count: 3 },
            random
        );

        expect(result.rolls).toEqual([4, 2, 6]);
        expect(result.total).toBe(12);
        expect(random).toHaveBeenCalledTimes(3);
    });

    it('UT-17-16. Максимальное количество кубиков', () => {
        const random = vi.fn().mockReturnValue(100);

        const result = rollDice(
            { sides: 100, count: 10 },
            random
        );

        expect(result.rolls).toHaveLength(10);
        expect(result.total).toBe(1000);
        expect(random).toHaveBeenCalledTimes(10);
    });

    it.each([
        ['UT-17-17', 0],
        ['UT-17-18', -6],
        ['UT-17-19', 7],
        ['UT-17-20', 6.5],
        ['UT-17-21', '6'],
        ['UT-17-22', undefined]
    ])('%s. Недопустимый тип кубика', (id, sides) => {
        expect(() => rollDice({
            sides,
            count: 1
        })).toThrow('Invalid dice type');
    });

    it.each([
        ['UT-17-23', 0],
        ['UT-17-24', -1],
        ['UT-17-25', 11],
        ['UT-17-26', 1.5],
        ['UT-17-27', '3'],
        ['UT-17-28', null],
        ['UT-17-29', NaN]
    ])('%s. Недопустимое количество', (id, count) => {
        expect(() => rollDice({
            sides: 6,
            count
        })).toThrow('Invalid dice count');
    });

    it('UT-17-30. Количество по умолчанию', () => {
        const random = vi.fn().mockReturnValue(4);

        const result = rollDice(
            { sides: 6 },
            random
        );

        expect(result.count).toBe(1);
        expect(result.rolls).toEqual([4]);
        expect(result.total).toBe(4);
    });

    it('UT-17-31. Недопустимый режим', () => {
        expect(() => rollDice({
            sides: 20,
            count: 1,
            mode: 'unknown'
        })).toThrow('Invalid roll mode');
    });

    it('UT-17-32. Отсутствие генерации при ошибке', () => {
        const random = vi.fn();

        expect(() => rollDice(
            { sides: 6, count: 0 },
            random
        )).toThrow('Invalid dice count');

        expect(random).not.toHaveBeenCalled();
    });
});

describe('UT-18. Преимущество и помеха', () => {

    it.each([
        ['UT-18-01', 'advantage', 18, 5, 18],
        ['UT-18-02', 'advantage', 5, 18, 18],
        ['UT-18-03', 'advantage', 12, 12, 12],
        ['UT-18-04', 'disadvantage', 3, 17, 3],
        ['UT-18-05', 'disadvantage', 17, 3, 3],
        ['UT-18-06', 'disadvantage', 9, 9, 9]
    ])('%s. Режим %s', (
        id, mode, first, second, expected
    ) => {
        const random = vi.fn()
            .mockReturnValueOnce(first)
            .mockReturnValueOnce(second);

        const result = rollDice(
            { sides: 20, count: 1, mode },
            random
        );

        expect(result).toEqual({
            sides: 20,
            count: 1,
            mode,
            rolls: [first, second],
            total: expected
        });

        expect(random).toHaveBeenCalledTimes(2);

        expect(random).toHaveBeenNthCalledWith(
            1, 1, 21
        );

        expect(random).toHaveBeenNthCalledWith(
            2, 1, 21
        );
    });

    it.each([
        ['UT-18-07', 'advantage', 6, 1],
        ['UT-18-08', 'disadvantage', 12, 1],
        ['UT-18-09', 'advantage', 20, 2],
        ['UT-18-10', 'disadvantage', 20, 3]
    ])('%s. Недопустимые параметры режима', (
        id, mode, sides, count
    ) => {
        const random = vi.fn();

        expect(() => rollDice(
            { sides, count, mode },
            random
        )).toThrow(
            'Advantage and disadvantage require one d20'
        );

        expect(random).not.toHaveBeenCalled();
    });
});
