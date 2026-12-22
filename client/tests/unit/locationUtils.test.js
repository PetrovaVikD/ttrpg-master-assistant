
import { describe, it, expect } from 'vitest';

import {
    buildTree
} from '../../src/utils/locationUtils.js';

const location = (id, parent_id = null) => ({
    id,
    parent_id,
    name: `Location ${id}`
});

describe('UT-12. Построение иерархии локаций', () => {

    it('UT-12-01. Пустой список', () => {
        expect(buildTree([])).toEqual([]);
    });

    it('UT-12-02. Одна корневая локация', () => {
        const input = [location(1)];

        expect(buildTree(input)).toEqual([
            {
                ...location(1),
                children: []
            }
        ]);
    });

    it('UT-12-03. Несколько корневых локаций', () => {
        const input = [
            location(1),
            location(2),
            location(3)
        ];

        const result = buildTree(input);

        expect(result).toHaveLength(3);

        expect(result.map(node => node.id))
            .toEqual([1, 2, 3]);

        expect(result.every(
            node => node.children.length === 0
        )).toBe(true);
    });

    it('UT-12-04. Родительская и дочерняя локации', () => {
        const input = [
            location(1),
            location(2, 1)
        ];

        expect(buildTree(input)).toEqual([
            {
                ...location(1),
                children: [
                    {
                        ...location(2, 1),
                        children: []
                    }
                ]
            }
        ]);
    });

    it('UT-12-05. Несколько дочерних локаций', () => {
        const input = [
            location(1),
            location(2, 1),
            location(3, 1),
            location(4, 1)
        ];

        const result = buildTree(input);

        expect(result).toHaveLength(1);

        expect(result[0].children.map(node => node.id))
            .toEqual([2, 3, 4]);
    });

    it('UT-12-06. Три уровня вложенности', () => {
        const input = [
            location(1),
            location(2, 1),
            location(3, 2)
        ];

        expect(buildTree(input)).toEqual([
            {
                ...location(1),
                children: [
                    {
                        ...location(2, 1),
                        children: [
                            {
                                ...location(3, 2),
                                children: []
                            }
                        ]
                    }
                ]
            }
        ]);
    });

    it('UT-12-07. Потомок расположен раньше родителя', () => {
        const input = [
            location(3, 2),
            location(2, 1),
            location(1)
        ];

        const result = buildTree(input);

        expect(result).toHaveLength(1);
        expect(result[0].id).toBe(1);
        expect(result[0].children[0].id).toBe(2);

        expect(
            result[0].children[0].children[0].id
        ).toBe(3);
    });

    it('UT-12-08. Отсутствующий родитель', () => {
        const input = [location(1, 999)];

        expect(buildTree(input)).toEqual([
            {
                ...location(1, 999),
                children: []
            }
        ]);
    });

    it('UT-12-09. Сохранение дополнительных свойств', () => {
        const input = [
            {
                ...location(1),
                description: 'Описание локации',
                is_visible_to_players: true,
                visible_campaign_ids: [5, 6]
            }
        ];

        expect(buildTree(input)).toEqual([
            {
                ...input[0],
                children: []
            }
        ]);
    });

    it('UT-12-10. Отсутствие изменения исходных данных', () => {
        const input = [
            location(1),
            location(2, 1)
        ];

        const original = structuredClone(input);

        const result = buildTree(input);

        expect(input).toEqual(original);

        expect(result[0]).not.toBe(input[0]);

        expect(result[0].children[0])
            .not.toBe(input[1]);
    });

    it('UT-12-11. Сохранение порядка корневых узлов', () => {
        const input = [
            location(3),
            location(1),
            location(2)
        ];

        expect(
            buildTree(input).map(node => node.id)
        ).toEqual([3, 1, 2]);
    });

    it('UT-12-12. Сохранение порядка дочерних узлов', () => {
        const input = [
            location(1),
            location(4, 1),
            location(2, 1),
            location(3, 1)
        ];

        const result = buildTree(input);

        expect(
            result[0].children.map(node => node.id)
        ).toEqual([4, 2, 3]);
    });
});
