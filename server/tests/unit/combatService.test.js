
import { describe, it, expect } from 'vitest';

import {
    startCombat,
    endCombat,
    setInitiative,
    nextTurn,
    addTimer,
    tickTimers
} from '../../src/services/combatService.js';

function createParticipants() {
    return [
        {
            id: 'p1',
            sourceId: 1,
            sourceType: 'character',
            name: 'Элара',
            initiative: 12
        },
        {
            id: 'p2',
            sourceId: 2,
            sourceType: 'npc',
            name: 'Торин',
            initiative: 18
        },
        {
            id: 'p3',
            sourceId: 3,
            sourceType: 'creature',
            name: 'Гоблин',
            initiative: 8
        }
    ];
}

function createState() {
    const participants = createParticipants()
        .sort((a, b) => b.initiative - a.initiative);

    return {
        active: true,
        round: 1,
        currentTurnIndex: 0,
        participants,
        timers: []
    };
}

function createTimer(overrides = {}) {
    return {
        id: 't1',
        name: 'Благословение',
        color: '#d4a574',
        remainingTurns: 3,
        ...overrides
    };
}

describe('UT-19.1. Начало боя', () => {

    it('UT-19.1-01. Создание активного боя', () => {
        const state = startCombat(createParticipants());

        expect(state.active).toBe(true);
        expect(state.round).toBe(1);
        expect(state.currentTurnIndex).toBe(0);
        expect(state.participants).toHaveLength(3);
        expect(state.timers).toEqual([]);
    });

    it('UT-19.1-02. Сортировка участников', () => {
        const state = startCombat(createParticipants());

        expect(
            state.participants.map(p => p.initiative)
        ).toEqual([18, 12, 8]);
    });

    it('UT-19.1-03. Один участник', () => {
        const state = startCombat([
            createParticipants()[0]
        ]);

        expect(state.participants).toHaveLength(1);
        expect(state.currentTurnIndex).toBe(0);
    });

    it('UT-19.1-04. Одинаковая инициатива', () => {
        const participants = createParticipants()
            .map(p => ({ ...p, initiative: 10 }));

        const state = startCombat(participants);

        expect(
            state.participants.map(p => p.id)
        ).toEqual(['p1', 'p2', 'p3']);
    });

    it('UT-19.1-05. Несколько экземпляров существа', () => {
        const creature = createParticipants()[2];

        const state = startCombat([
            { ...creature, id: 'g1' },
            { ...creature, id: 'g2' }
        ]);

        expect(state.participants).toHaveLength(2);
        expect(state.participants[0].sourceId)
            .toBe(state.participants[1].sourceId);
    });

    it('UT-19.1-06. Отсутствие участников', () => {
        expect(() => startCombat([]))
            .toThrow('Combat requires participants');
    });

    it('UT-19.1-07. Некорректный список', () => {
        expect(() => startCombat(null))
            .toThrow('Combat requires participants');
    });

    it('UT-19.1-08. Повторяющийся идентификатор', () => {
        const participant = createParticipants()[0];

        expect(() => startCombat([
            participant,
            { ...participant }
        ])).toThrow('Duplicate participant id');
    });

    it('UT-19.1-09. Отсутствие имени', () => {
        expect(() => startCombat([
            { ...createParticipants()[0], name: '' }
        ])).toThrow('Invalid participant');
    });

    it('UT-19.1-10. Некорректная инициатива', () => {
        expect(() => startCombat([
            {
                ...createParticipants()[0],
                initiative: 1.5
            }
        ])).toThrow('Invalid initiative');
    });

    it('UT-19.1-11. Неизвестный тип сущности', () => {
        expect(() => startCombat([
            {
                ...createParticipants()[0],
                sourceType: 'unknown'
            }
        ])).toThrow('Invalid participant');
    });

    it('UT-19.1-12. Исходный массив не изменяется', () => {
        const participants = createParticipants();
        const original = structuredClone(participants);

        const state = startCombat(participants);

        expect(participants).toEqual(original);
        expect(state.participants).not.toBe(participants);

        expect(
            state.participants.find(p => p.id === 'p1')
        ).not.toBe(participants[0]);
    });
});

describe('UT-19.2. Завершение боя', () => {

    it('UT-19.2-01. Сброс состояния', () => {
        const state = createState();
        state.timers = [createTimer()];

        expect(endCombat(state)).toEqual({
            active: false,
            round: 0,
            currentTurnIndex: -1,
            participants: [],
            timers: []
        });
    });

    it('UT-19.2-02. Исходное состояние не изменяется', () => {
        const state = createState();
        const original = structuredClone(state);

        endCombat(state);

        expect(state).toEqual(original);
    });
});

describe('UT-20. Управление инициативой', () => {

    it('UT-20-01. Изменение инициативы', () => {
        const state = setInitiative(
            createState(), 'p1', 15
        );

        expect(
            state.participants.find(p => p.id === 'p1')
                .initiative
        ).toBe(15);
    });

    it('UT-20-02. Повторная сортировка', () => {
        const state = setInitiative(
            createState(), 'p3', 25
        );

        expect(
            state.participants.map(p => p.id)
        ).toEqual(['p3', 'p2', 'p1']);
    });

    it('UT-20-03. Сохранение активного участника', () => {
        const state = setInitiative(
            createState(), 'p3', 25
        );

        expect(
            state.participants[state.currentTurnIndex].id
        ).toBe('p2');
    });

    it('UT-20-04. Нулевая инициатива', () => {
        const state = setInitiative(
            createState(), 'p1', 0
        );

        expect(
            state.participants.find(p => p.id === 'p1')
                .initiative
        ).toBe(0);
    });

    it('UT-20-05. Отрицательная инициатива', () => {
        const state = setInitiative(
            createState(), 'p1', -3
        );

        expect(
            state.participants.find(p => p.id === 'p1')
                .initiative
        ).toBe(-3);
    });

    it('UT-20-06. Некорректная инициатива', () => {
        expect(() => setInitiative(
            createState(), 'p1', '15'
        )).toThrow('Invalid initiative');
    });

    it('UT-20-07. Неизвестный участник', () => {
        expect(() => setInitiative(
            createState(), 'unknown', 15
        )).toThrow('Participant not found');
    });

    it('UT-20-08. Неактивный бой', () => {
        const state = {
            ...createState(),
            active: false
        };

        expect(() => setInitiative(
            state, 'p1', 15
        )).toThrow('Combat is not active');
    });

    it('UT-20-09. Исходное состояние не изменяется', () => {
        const state = createState();
        const original = structuredClone(state);

        setInitiative(state, 'p1', 30);

        expect(state).toEqual(original);
    });
});

describe('UT-21. Завершение хода', () => {

    it('UT-21-01. Переход к следующему участнику', () => {
        const state = nextTurn(createState());

        expect(state.currentTurnIndex).toBe(1);
        expect(state.round).toBe(1);
    });

    it('UT-21-02. Переход к последнему участнику', () => {
        const state = nextTurn({
            ...createState(),
            currentTurnIndex: 1
        });

        expect(state.currentTurnIndex).toBe(2);
        expect(state.round).toBe(1);
    });

    it('UT-21-03. Начало следующего раунда', () => {
        const state = nextTurn({
            ...createState(),
            currentTurnIndex: 2
        });

        expect(state.currentTurnIndex).toBe(0);
        expect(state.round).toBe(2);
    });

    it('UT-21-04. Бой с одним участником', () => {
        const state = createState();
        state.participants = [state.participants[0]];

        const result = nextTurn(state);

        expect(result.currentTurnIndex).toBe(0);
        expect(result.round).toBe(2);
    });

    it('UT-21-05. Обновление таймеров', () => {
        const state = createState();

        state.timers = [
            createTimer({ remainingTurns: 3 }),
            createTimer({
                id: 't2',
                remainingTurns: 1
            })
        ];

        const result = nextTurn(state);

        expect(result.timers).toHaveLength(1);
        expect(result.timers[0].remainingTurns).toBe(2);
    });

    it('UT-21-06. Неактивный бой', () => {
        expect(() => nextTurn({
            ...createState(),
            active: false
        })).toThrow('Combat is not active');
    });

    it('UT-21-07. Исходное состояние не изменяется', () => {
        const state = createState();
        state.timers = [createTimer()];

        const original = structuredClone(state);

        nextTurn(state);

        expect(state).toEqual(original);
    });
});

describe('UT-22.1. Добавление таймеров', () => {

    it('UT-22.1-01. Создание таймера', () => {
        const timer = createTimer();
        const state = addTimer(createState(), timer);

        expect(state.timers).toEqual([timer]);
    });

    it('UT-22.1-02. Несколько таймеров', () => {
        const state = createState();
        state.timers = [createTimer()];

        const result = addTimer(
            state,
            createTimer({ id: 't2' })
        );

        expect(result.timers).toHaveLength(2);
    });

    it('UT-22.1-03. Минимальная длительность', () => {
        const state = addTimer(
            createState(),
            createTimer({ remainingTurns: 1 })
        );

        expect(state.timers[0].remainingTurns).toBe(1);
    });

    it.each([
        ['UT-22.1-04', 0],
        ['UT-22.1-05', -1],
        ['UT-22.1-06', 1.5],
        ['UT-22.1-07', '3']
    ])('%s. Недопустимая длительность', (id, value) => {
        expect(() => addTimer(
            createState(),
            createTimer({ remainingTurns: value })
        )).toThrow('Invalid timer duration');
    });

    it('UT-22.1-08. Пустое название', () => {
        expect(() => addTimer(
            createState(),
            createTimer({ name: '   ' })
        )).toThrow('Invalid timer');
    });

    it('UT-22.1-09. Некорректный цвет', () => {
        expect(() => addTimer(
            createState(),
            createTimer({ color: 'invalid' })
        )).toThrow('Invalid timer');
    });

    it('UT-22.1-10. Повторяющийся идентификатор', () => {
        const state = createState();
        state.timers = [createTimer()];

        expect(() => addTimer(
            state, createTimer()
        )).toThrow('Duplicate timer id');
    });

    it('UT-22.1-11. Неактивный бой', () => {
        expect(() => addTimer(
            { ...createState(), active: false },
            createTimer()
        )).toThrow('Combat is not active');
    });
});

describe('UT-22.2. Обновление таймеров', () => {

    it('UT-22.2-01. Уменьшение длительности', () => {
        const result = tickTimers([createTimer()]);

        expect(result[0].remainingTurns).toBe(2);
    });

    it('UT-22.2-02. Удаление истёкшего таймера', () => {
        expect(tickTimers([
            createTimer({ remainingTurns: 1 })
        ])).toEqual([]);
    });

    it('UT-22.2-03. Несколько таймеров', () => {
        const result = tickTimers([
            createTimer({ remainingTurns: 1 }),
            createTimer({
                id: 't2',
                remainingTurns: 4
            }),
            createTimer({
                id: 't3',
                remainingTurns: 2
            })
        ]);

        expect(
            result.map(t => t.remainingTurns)
        ).toEqual([3, 1]);
    });

    it('UT-22.2-04. Отсутствие таймеров', () => {
        expect(tickTimers([])).toEqual([]);
    });

    it('UT-22.2-05. Исходный массив не изменяется', () => {
        const timers = [createTimer()];
        const original = structuredClone(timers);

        const result = tickTimers(timers);

        expect(timers).toEqual(original);
        expect(result[0]).not.toBe(timers[0]);
    });
});
