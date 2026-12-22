
import {
    describe,
    it,
    expect,
    beforeAll,
    beforeEach,
    afterAll
} from 'vitest';

import request from 'supertest';
import { randomUUID } from 'node:crypto';

import app from '../../src/app.js';
import pool, { queryAsUser } from '../../src/db.js';

import {
    createTestEmail,
    registerUser,
    loginUser,
    deleteTestUsers
} from '../helpers/authHelper.js';

const emails = [];
const worlds = [];

let master;
let otherMaster;
let player;
let secondPlayer;
let pendingPlayer;
let rejectedPlayer;
let outsider;

let world;
let foreignWorld;
let campaign;
let secondCampaign;
let foreignCampaign;
let gameSystemId;

let character;
let secondCharacter;
let foreignCharacter;
let npc;
let foreignNpc;
let creature;
let foreignCreature;

const inactiveState = {
    active: false,
    round: 0,
    currentTurnIndex: -1,
    participants: [],
    timers: []
};

function api(user, method, url) {
    const req = request(app)[method](url);

    if (user?.token) {
        req.set('Authorization', `Bearer ${user.token}`);
    }

    return req;
}

function combatApi(
    user,
    method = 'get',
    action = '',
    campaignId = campaign.id
) {
    return api(
        user,
        method,
        `/api/campaigns/${campaignId}/combat${action}`
    );
}

async function prepareUser(role) {
    const email = createTestEmail();
    emails.push(email);

    const registration = await registerUser(role, email);

    expect(
        registration.status,
        JSON.stringify(registration.body)
    ).toBe(201);

    const login = await loginUser(email);

    expect(login.status).toBe(200);

    return {
        ...registration.body,
        token: login.body.token
    };
}

async function prepareWorld(owner) {
    const response = await api(
        owner, 'post', '/api/worlds'
    ).send({
        name: `Test world ${randomUUID()}`,
        game_system_id: gameSystemId
    });

    expect(response.status).toBe(201);

    worlds.push({
        id: response.body.id,
        owner
    });

    return response.body;
}

async function prepareCampaign(owner, targetWorld) {
    const response = await api(
        owner, 'post', '/api/campaigns'
    ).send({
        world_id: targetWorld.id,
        name: `Test campaign ${randomUUID()}`
    });

    expect(response.status).toBe(201);

    return response.body;
}

async function setParticipantStatus(
    owner, targetCampaign, user, status
) {
    const response = await api(
        owner, 'put',
        `/api/campaigns/${targetCampaign.id}/participants/${user.id}`
    ).send({ status });

    expect(response.status).toBe(200);
}

async function prepareParticipant(
    user,
    targetCampaign,
    status,
    owner = master
) {
    const response = await api(
        user, 'post', '/api/campaigns/join'
    ).send({
        access_code: targetCampaign.access_code
    });

    expect(response.status).toBe(200);

    if (status !== 'pending') {
        await setParticipantStatus(
            owner, targetCampaign, user, status
        );
    }
}

async function prepareEntity(
    kind,
    owner = master,
    targetWorld = world
) {
    const data = {
        name: `Test ${kind} ${randomUUID()}`,
        description: 'Test description'
    };

    if (kind === 'characters') {
        data.type = 'pc';
        data.level = 1;
        data.stats = {
            strength: 10,
            dexterity: 14
        };
    }

    if (kind === 'creatures') {
        data.type = 'Гуманоид';
        data.cr = '1/4';
        data.xp = 50;
        data.stats = {
            strength: 8,
            dexterity: 14,
            constitution: 10,
            intelligence: 8,
            wisdom: 10,
            charisma: 8
        };
    }

    const response = await api(
        owner, 'post',
        `/api/worlds/${targetWorld.id}/${kind}`
    ).send(data);

    expect(
        response.status,
        JSON.stringify(response.body)
    ).toBe(201);

    return response.body;
}

function participant(entity, sourceType, initiative = 0) {
    return {
        sourceId: entity.id,
        sourceType,
        initiative
    };
}

function defaultParticipants() {
    return [
        participant(character, 'character', 10),
        participant(npc, 'npc', 18),
        participant(creature, 'creature', 5)
    ];
}

async function prepareCombat(
    participants = defaultParticipants(),
    targetCampaign = campaign,
    owner = master
) {
    const response = await combatApi(
        owner, 'post', '/start', targetCampaign.id
    ).send({ participants });

    expect(
        response.status,
        JSON.stringify(response.body)
    ).toBe(201);

    return response.body;
}

async function getState(
    user = master,
    campaignId = campaign.id
) {
    const response = await combatApi(
        user, 'get', '', campaignId
    );

    expect(response.status).toBe(200);

    return response.body;
}

async function expectUnchanged(
    before,
    campaignId = campaign.id
) {
    const after = await getState(master, campaignId);

    expect(after).toEqual(before);
}

async function advanceTurn() {
    const response = await combatApi(
        master, 'post', '/next-turn'
    );

    expect(response.status).toBe(200);

    return response.body;
}

async function changeInitiative(participantId, initiative) {
    const response = await combatApi(
        master, 'patch', '/initiative'
    ).send({
        participantId,
        initiative
    });

    expect(response.status).toBe(200);

    return response.body;
}

function timerData(overrides = {}) {
    return {
        name: 'Благословение',
        color: '#ff8800',
        remainingTurns: 3,
        ...overrides
    };
}

async function prepareTimer(overrides = {}) {
    const response = await combatApi(
        master, 'post', '/timers'
    ).send(timerData(overrides));

    expect(
        response.status,
        JSON.stringify(response.body)
    ).toBe(201);

    return response.body;
}

function expectDenied(response) {
    expect(
        [403, 404],
        JSON.stringify(response.body)
    ).toContain(response.status);
}

beforeAll(async () => {
    const db = await pool.query(
        'SELECT current_database() AS name'
    );

    expect(db.rows[0].name).toBe('ttrpg_test');

    const system = await pool.query(
        'SELECT id FROM game_systems WHERE name = $1',
        ['D&D 5e']
    );

    expect(system.rows.length).toBeGreaterThan(0);

    gameSystemId = system.rows[0].id;

    master = await prepareUser('master');
    otherMaster = await prepareUser('master');

    player = await prepareUser('player');
    secondPlayer = await prepareUser('player');
    pendingPlayer = await prepareUser('player');
    rejectedPlayer = await prepareUser('player');
    outsider = await prepareUser('player');

    world = await prepareWorld(master);
    foreignWorld = await prepareWorld(otherMaster);

    campaign = await prepareCampaign(master, world);
    secondCampaign = await prepareCampaign(master, world);

    foreignCampaign = await prepareCampaign(
        otherMaster, foreignWorld
    );

    await prepareParticipant(
        player, campaign, 'approved'
    );

    await prepareParticipant(
        secondPlayer, campaign, 'approved'
    );

    await prepareParticipant(
        pendingPlayer, campaign, 'pending'
    );

    await prepareParticipant(
        rejectedPlayer, campaign, 'rejected'
    );

    await prepareParticipant(
        player, secondCampaign, 'approved'
    );

    await prepareParticipant(
        outsider, foreignCampaign,
        'approved', otherMaster
    );

    character = await prepareEntity('characters');
    secondCharacter = await prepareEntity('characters');
    npc = await prepareEntity('npcs');
    creature = await prepareEntity('creatures');

    foreignCharacter = await prepareEntity(
        'characters', otherMaster, foreignWorld
    );

    foreignNpc = await prepareEntity(
        'npcs', otherMaster, foreignWorld
    );

    foreignCreature = await prepareEntity(
        'creatures', otherMaster, foreignWorld
    );
});

beforeEach(async () => {
    for (const [owner, targetCampaign] of [
        [master, campaign],
        [master, secondCampaign],
        [otherMaster, foreignCampaign]
    ]) {
        const response = await combatApi(
            owner, 'post', '/end', targetCampaign.id
        );

        expect(response.status).toBe(200);
    }
});

afterAll(async () => {
    try {
        const db = await pool.query(
            'SELECT current_database() AS name'
        );

        expect(db.rows[0].name).toBe('ttrpg_test');

        for (const [owner, targetCampaign] of [
            [master, campaign],
            [master, secondCampaign],
            [otherMaster, foreignCampaign]
        ]) {
            if (owner && targetCampaign) {
                await combatApi(
                    owner, 'post', '/end',
                    targetCampaign.id
                );
            }
        }

        for (const entry of worlds) {
            const response = await api(
                entry.owner, 'delete',
                `/api/worlds/${entry.id}`
            );

            expect([200, 404]).toContain(response.status);
        }

        await deleteTestUsers(emails);
    } finally {
        await pool.end();
    }
});

describe('IT-18 — Получение состояния боя', () => {

    it('IT-18-01: получение неактивного состояния мастером', async () => {
        expect(await getState()).toEqual(inactiveState);
    });

    it('IT-18-02: получение неактивного состояния игроком', async () => {
        expect(await getState(player)).toEqual(inactiveState);
    });

    it('IT-18-03: получение активного состояния мастером', async () => {
        const state = await prepareCombat();

        expect(await getState()).toEqual(state);
    });

    it('IT-18-04: получение активного состояния игроком', async () => {
        const state = await prepareCombat();

        expect(await getState(player)).toEqual(state);
    });

    it('IT-18-05: одинаковое состояние у двух игроков', async () => {
        const state = await prepareCombat();

        expect(await getState(player)).toEqual(state);
        expect(await getState(secondPlayer)).toEqual(state);
    });

    it.each([
        ['IT-18-06', () => pendingPlayer],
        ['IT-18-07', () => rejectedPlayer],
        ['IT-18-08', () => outsider],
        ['IT-18-09', () => otherMaster]
    ])('%s: запрет получения состояния без доступа', async (id, getUser) => {
        await prepareCombat();

        const response = await combatApi(getUser());

        expectDenied(response);
    });

    it('IT-18-10: получение состояния без авторизации', async () => {
        const response = await combatApi(null);

        expect(response.status).toBe(401);
    });

    it('IT-18-11: получение состояния несуществующей кампании', async () => {
        const response = await combatApi(
            master, 'get', '', 2147483647
        );

        expect(response.status).toBe(404);
    });

    it('IT-18-12: некорректный ID кампании', async () => {
        const response = await combatApi(
            master, 'get', '', 'abc'
        );

        expect(response.status).toBe(400);
    });
});

describe('IT-18 — Доступные участники боя', () => {

    async function getAvailable(user = master) {
        return combatApi(
            user, 'get', '/available-participants'
        );
    }

    function containsEntity(rows, entity, sourceType) {
        return rows.some(
            x => x.sourceId === entity.id &&
                x.sourceType === sourceType
        );
    }

    it.each([
        ['IT-18-13', () => character, 'character'],
        ['IT-18-14', () => npc, 'npc'],
        ['IT-18-15', () => creature, 'creature']
    ])('%s: получение доступной сущности', async (id, getEntity, sourceType) => {
        const response = await getAvailable();

        expect(response.status).toBe(200);

        expect(
            containsEntity(
                response.body, getEntity(), sourceType
            )
        ).toBe(true);
    });

    it.each([
        ['IT-18-16', () => foreignCharacter, 'character'],
        ['IT-18-17', () => foreignNpc, 'npc'],
        ['IT-18-18', () => foreignCreature, 'creature']
    ])('%s: исключение сущности чужого мира', async (id, getEntity, sourceType) => {
        const response = await getAvailable();

        expect(response.status).toBe(200);

        expect(
            containsEntity(
                response.body, getEntity(), sourceType
            )
        ).toBe(false);
    });

    it('IT-18-19: корректная структура доступного участника', async () => {
        const response = await getAvailable();

        expect(response.status).toBe(200);

        const saved = response.body.find(
            x => x.sourceId === character.id &&
                x.sourceType === 'character'
        );

        expect(saved).toMatchObject({
            sourceId: character.id,
            sourceType: 'character',
            name: character.name
        });

        expect(saved).toHaveProperty('image_path');
    });

    it('IT-18-20: получение всех персонажей мира', async () => {
        const response = await getAvailable();

        expect(response.status).toBe(200);

        expect(
            containsEntity(
                response.body, character, 'character'
            )
        ).toBe(true);

        expect(
            containsEntity(
                response.body, secondCharacter, 'character'
            )
        ).toBe(true);
    });

    it('IT-18-21: отсутствие дублирования доступных сущностей', async () => {
        const response = await getAvailable();

        expect(response.status).toBe(200);

        const keys = response.body.map(
            x => `${x.sourceType}:${x.sourceId}`
        );

        expect(new Set(keys).size).toBe(keys.length);
    });

    it('IT-18-22: запрет получения участников игроком', async () => {
        const response = await getAvailable(player);

        expect(response.status).toBe(403);
    });

    it('IT-18-23: запрет получения участников чужим мастером', async () => {
        const response = await getAvailable(otherMaster);

        expectDenied(response);
    });

    it('IT-18-24: получение участников без авторизации', async () => {
        const response = await getAvailable(null);

        expect(response.status).toBe(401);
    });
});

describe('IT-18 — Запуск боя', () => {

    it('IT-18-25: успешный запуск боя', async () => {
        const state = await prepareCombat();

        expect(state).toMatchObject({
            active: true,
            round: 1,
            currentTurnIndex: 0,
            timers: []
        });

        expect(state.participants).toHaveLength(3);
    });

    it('IT-18-26: сортировка участников по инициативе', async () => {
        const state = await prepareCombat();

        expect(
            state.participants.map(x => x.initiative)
        ).toEqual([18, 10, 5]);
    });

    it('IT-18-27: первым ходит участник с максимальной инициативой', async () => {
        const state = await prepareCombat();

        const active = state.participants[
            state.currentTurnIndex
        ];

        expect(active.sourceId).toBe(npc.id);
        expect(active.sourceType).toBe('npc');
    });

    it('IT-18-28: запуск боя с одним участником', async () => {
        const state = await prepareCombat([
            participant(character, 'character', 12)
        ]);

        expect(state.participants).toHaveLength(1);
        expect(state.currentTurnIndex).toBe(0);
    });

    it('IT-18-29: сохранение порядка при одинаковой инициативе', async () => {
        const state = await prepareCombat([
            participant(character, 'character', 10),
            participant(npc, 'npc', 10),
            participant(creature, 'creature', 10)
        ]);

        expect(
            state.participants.map(x => x.sourceType)
        ).toEqual([
            'character',
            'npc',
            'creature'
        ]);
    });

    it('IT-18-30: несколько экземпляров одного существа', async () => {
        const state = await prepareCombat([
            participant(creature, 'creature', 15),
            participant(creature, 'creature', 10)
        ]);

        expect(state.participants).toHaveLength(2);

        expect(state.participants[0].sourceId)
            .toBe(creature.id);

        expect(state.participants[1].sourceId)
            .toBe(creature.id);

        expect(state.participants[0].id)
            .not.toBe(state.participants[1].id);
    });

    it('IT-18-31: инициатива по умолчанию', async () => {
        const state = await prepareCombat([
            {
                sourceId: character.id,
                sourceType: 'character'
            }
        ]);

        expect(state.participants[0].initiative).toBe(0);
    });

    it('IT-18-32: отрицательная и нулевая инициатива', async () => {
        const state = await prepareCombat([
            participant(character, 'character', -5),
            participant(npc, 'npc', 0)
        ]);

        expect(
            state.participants.map(x => x.initiative)
        ).toEqual([0, -5]);
    });

    it('IT-18-33: получение имени участника из БД', async () => {
        const state = await prepareCombat([
            {
                ...participant(character, 'character', 10),
                name: 'Fake name',
                id: 'fake-id'
            }
        ]);

        expect(state.participants[0].name)
            .toBe(character.name);

        expect(state.participants[0].id)
            .not.toBe('fake-id');
    });

    it('IT-18-34: запрет повторного запуска активного боя', async () => {
        const before = await prepareCombat();

        const response = await combatApi(
            master, 'post', '/start'
        ).send({
            participants: defaultParticipants()
        });

        expect(response.status).toBe(409);

        await expectUnchanged(before);
    });

    it.each([
        ['IT-18-35', () => ({ participants: [] })],
        ['IT-18-36', () => ({})],
        ['IT-18-37', () => ({ participants: 'invalid' })],
        ['IT-18-38', () => ({ participants: [null] })],
        ['IT-18-39', () => ({
            participants: [
                participant(character, 'unknown', 10)
            ]
        })],
        ['IT-18-40', () => ({
            participants: [
                {
                    sourceId: 2147483647,
                    sourceType: 'character',
                    initiative: 10
                }
            ]
        })],
        ['IT-18-41', () => ({
            participants: [
                participant(
                    foreignCharacter, 'character', 10
                )
            ]
        })],
        ['IT-18-42', () => ({
            participants: [
                participant(foreignNpc, 'npc', 10)
            ]
        })],
        ['IT-18-43', () => ({
            participants: [
                participant(
                    foreignCreature, 'creature', 10
                )
            ]
        })],
        ['IT-18-44', () => ({
            participants: [
                participant(character, 'character', 1.5)
            ]
        })]
    ])('%s: запрет запуска с некорректными участниками', async (id, getBody) => {
        const response = await combatApi(
            master, 'post', '/start'
        ).send(getBody());

        expect(response.status).toBe(400);

        await expectUnchanged(inactiveState);
    });
});

describe('IT-18 — Изменение инициативы', () => {

    it('IT-18-45: изменение инициативы участника', async () => {
        const before = await prepareCombat();
        const target = before.participants[1];

        const after = await changeInitiative(
            target.id, 25
        );

        expect(
            after.participants.find(x => x.id === target.id)
                .initiative
        ).toBe(25);
    });

    it('IT-18-46: повторная сортировка после изменения инициативы', async () => {
        const before = await prepareCombat();

        const after = await changeInitiative(
            before.participants[2].id, 30
        );

        expect(
            after.participants.map(x => x.initiative)
        ).toEqual([30, 18, 10]);
    });

    it('IT-18-47: сохранение активного участника после сортировки', async () => {
        const before = await prepareCombat();

        const activeId = before.participants[
            before.currentTurnIndex
        ].id;

        const after = await changeInitiative(
            before.participants[2].id, 30
        );

        expect(
            after.participants[after.currentTurnIndex].id
        ).toBe(activeId);
    });

    it('IT-18-48: изменение инициативы активного участника', async () => {
        const before = await prepareCombat();

        const activeId = before.participants[0].id;

        const after = await changeInitiative(
            activeId, -10
        );

        expect(after.currentTurnIndex).toBe(2);

        expect(
            after.participants[after.currentTurnIndex].id
        ).toBe(activeId);
    });

    it('IT-18-49: установка нулевой инициативы', async () => {
        const before = await prepareCombat();

        const target = before.participants[0];

        const after = await changeInitiative(
            target.id, 0
        );

        expect(
            after.participants.find(x => x.id === target.id)
                .initiative
        ).toBe(0);
    });

    it('IT-18-50: установка отрицательной инициативы', async () => {
        const before = await prepareCombat();

        const target = before.participants[0];

        const after = await changeInitiative(
            target.id, -5
        );

        expect(
            after.participants.find(x => x.id === target.id)
                .initiative
        ).toBe(-5);
    });

    it('IT-18-51: сохранение номера раунда и таймеров', async () => {
        await prepareCombat();

        const before = await prepareTimer();

        const after = await changeInitiative(
            before.participants[1].id, 20
        );

        expect(after.round).toBe(before.round);
        expect(after.timers).toEqual(before.timers);
    });

    it.each([
        ['IT-18-52', '20'],
        ['IT-18-53', 1.5],
        ['IT-18-54', null],
        ['IT-18-55', true],
        ['IT-18-56', Number.MAX_SAFE_INTEGER + 1]
    ])('%s: запрет некорректной инициативы', async (id, initiative) => {
        const before = await prepareCombat();

        const response = await combatApi(
            master, 'patch', '/initiative'
        ).send({
            participantId: before.participants[0].id,
            initiative
        });

        expect(response.status).toBe(400);

        await expectUnchanged(before);
    });

    it('IT-18-57: изменение инициативы несуществующего участника', async () => {
        const before = await prepareCombat();

        const response = await combatApi(
            master, 'patch', '/initiative'
        ).send({
            participantId: randomUUID(),
            initiative: 20
        });

        expect(response.status).toBe(400);

        await expectUnchanged(before);
    });

    it('IT-18-58: изменение инициативы без ID участника', async () => {
        const before = await prepareCombat();

        const response = await combatApi(
            master, 'patch', '/initiative'
        ).send({
            initiative: 20
        });

        expect(response.status).toBe(400);

        await expectUnchanged(before);
    });

    it('IT-18-59: изменение инициативы без значения', async () => {
        const before = await prepareCombat();

        const response = await combatApi(
            master, 'patch', '/initiative'
        ).send({
            participantId: before.participants[0].id
        });

        expect(response.status).toBe(400);

        await expectUnchanged(before);
    });

    it('IT-18-60: изменение инициативы вне боя', async () => {
        const response = await combatApi(
            master, 'patch', '/initiative'
        ).send({
            participantId: randomUUID(),
            initiative: 20
        });

        expect(response.status).toBe(409);

        await expectUnchanged(inactiveState);
    });
});

describe('IT-18 — Очередность ходов', () => {

    it('IT-18-61: переход к следующему участнику', async () => {
        await prepareCombat();

        const state = await advanceTurn();

        expect(state.currentTurnIndex).toBe(1);
        expect(state.round).toBe(1);
    });

    it('IT-18-62: переход к последнему участнику', async () => {
        await prepareCombat();

        await advanceTurn();

        const state = await advanceTurn();

        expect(state.currentTurnIndex).toBe(2);
        expect(state.round).toBe(1);
    });

    it('IT-18-63: переход к следующему раунду', async () => {
        await prepareCombat();

        await advanceTurn();
        await advanceTurn();

        const state = await advanceTurn();

        expect(state.currentTurnIndex).toBe(0);
        expect(state.round).toBe(2);
    });

    it('IT-18-64: прохождение нескольких раундов', async () => {
        await prepareCombat();

        let state;

        for (let i = 0; i < 7; i++) {
            state = await advanceTurn();
        }

        expect(state.round).toBe(3);
        expect(state.currentTurnIndex).toBe(1);
    });

    it('IT-18-65: переход раунда при одном участнике', async () => {
        await prepareCombat([
            participant(character, 'character', 10)
        ]);

        const state = await advanceTurn();

        expect(state.round).toBe(2);
        expect(state.currentTurnIndex).toBe(0);
    });

    it('IT-18-66: сохранение участников при переходе хода', async () => {
        const before = await prepareCombat();

        const after = await advanceTurn();

        expect(after.participants)
            .toEqual(before.participants);
    });

    it('IT-18-67: уменьшение длительности таймера при переходе хода', async () => {
        await prepareCombat();
        await prepareTimer();

        const state = await advanceTurn();

        expect(state.timers[0].remainingTurns).toBe(2);
    });

    it('IT-18-68: уменьшение таймера при переходе раунда', async () => {
        await prepareCombat([
            participant(character, 'character', 10)
        ]);

        await prepareTimer();

        const state = await advanceTurn();

        expect(state.round).toBe(2);
        expect(state.timers[0].remainingTurns).toBe(2);
    });

    it('IT-18-69: получение нового хода игроком', async () => {
        await prepareCombat();

        const state = await advanceTurn();

        expect(await getState(player)).toEqual(state);
    });

    it('IT-18-70: переход хода после изменения инициативы', async () => {
        const before = await prepareCombat();

        const changed = await changeInitiative(
            before.participants[2].id, 30
        );

        expect(changed.currentTurnIndex).toBe(1);

        const state = await advanceTurn();

        expect(state.currentTurnIndex).toBe(2);
        expect(state.round).toBe(1);
    });

    it('IT-18-71: переход хода вне боя', async () => {
        const response = await combatApi(
            master, 'post', '/next-turn'
        );

        expect(response.status).toBe(409);

        await expectUnchanged(inactiveState);
    });

    it('IT-18-72: запрет перехода хода игроком', async () => {
        const before = await prepareCombat();

        const response = await combatApi(
            player, 'post', '/next-turn'
        );

        expect(response.status).toBe(403);

        await expectUnchanged(before);
    });
});

describe('IT-18 — Таймеры боя', () => {

    it('IT-18-73: создание таймера', async () => {
        await prepareCombat();

        const state = await prepareTimer();

        expect(state.timers).toHaveLength(1);

        expect(state.timers[0]).toMatchObject(
            timerData()
        );

        expect(typeof state.timers[0].id).toBe('string');
    });

    it('IT-18-74: создание нескольких таймеров', async () => {
        await prepareCombat();

        await prepareTimer();

        const state = await prepareTimer({
            name: 'Отравление',
            color: '#00ff00',
            remainingTurns: 5
        });

        expect(state.timers).toHaveLength(2);
    });

    it('IT-18-75: уникальные ID одинаковых таймеров', async () => {
        await prepareCombat();

        await prepareTimer();

        const state = await prepareTimer();

        expect(state.timers[0].id)
            .not.toBe(state.timers[1].id);
    });

    it('IT-18-76: минимальная длительность таймера', async () => {
        await prepareCombat();

        const state = await prepareTimer({
            remainingTurns: 1
        });

        expect(state.timers[0].remainingTurns).toBe(1);
    });

    it('IT-18-77: удаление пробелов по краям имени таймера', async () => {
        await prepareCombat();

        const state = await prepareTimer({
            name: '  Благословение  '
        });

        expect(state.timers[0].name)
            .toBe('Благословение');
    });

    it('IT-18-78: допустимый цвет в верхнем регистре', async () => {
        await prepareCombat();

        const state = await prepareTimer({
            color: '#ABCDEF'
        });

        expect(state.timers[0].color).toBe('#ABCDEF');
    });

    it('IT-18-79: удаление истёкшего таймера', async () => {
        await prepareCombat();

        await prepareTimer({
            remainingTurns: 1
        });

        const state = await advanceTurn();

        expect(state.timers).toEqual([]);
    });

    it('IT-18-80: одновременное обновление нескольких таймеров', async () => {
        await prepareCombat();

        await prepareTimer({
            remainingTurns: 1
        });

        await prepareTimer({
            remainingTurns: 3
        });

        await prepareTimer({
            remainingTurns: 5
        });

        const state = await advanceTurn();

        expect(
            state.timers.map(x => x.remainingTurns)
        ).toEqual([2, 4]);
    });

    it('IT-18-81: получение таймера игроком', async () => {
        await prepareCombat();

        const state = await prepareTimer();

        expect(await getState(player)).toEqual(state);
    });

    it.each([
        ['IT-18-82', { remainingTurns: 0 }],
        ['IT-18-83', { remainingTurns: -1 }],
        ['IT-18-84', { remainingTurns: 1.5 }],
        ['IT-18-85', { remainingTurns: '3' }],
        ['IT-18-86', { name: '' }],
        ['IT-18-87', { name: '   ' }],
        ['IT-18-88', { name: 123 }],
        ['IT-18-89', { color: 'red' }],
        ['IT-18-90', { color: '#fff' }]
    ])('%s: запрет создания некорректного таймера', async (id, overrides) => {
        const before = await prepareCombat();

        const response = await combatApi(
            master, 'post', '/timers'
        ).send(timerData(overrides));

        expect(response.status).toBe(400);

        await expectUnchanged(before);
    });

    it('IT-18-91: создание таймера без обязательных полей', async () => {
        const before = await prepareCombat();

        const response = await combatApi(
            master, 'post', '/timers'
        ).send({});

        expect(response.status).toBe(400);

        await expectUnchanged(before);
    });

    it('IT-18-92: создание таймера вне боя', async () => {
        const response = await combatApi(
            master, 'post', '/timers'
        ).send(timerData());

        expect(response.status).toBe(409);

        await expectUnchanged(inactiveState);
    });
});

describe('IT-18 — Завершение боя', () => {

    it('IT-18-93: успешное завершение боя', async () => {
        await prepareCombat();

        const response = await combatApi(
            master, 'post', '/end'
        );

        expect(response.status).toBe(200);
        expect(response.body.active).toBe(false);
    });

    it('IT-18-94: очистка участников после завершения боя', async () => {
        await prepareCombat();

        const response = await combatApi(
            master, 'post', '/end'
        );

        expect(response.status).toBe(200);
        expect(response.body.participants).toEqual([]);
    });

    it('IT-18-95: очистка таймеров после завершения боя', async () => {
        await prepareCombat();
        await prepareTimer();

        const response = await combatApi(
            master, 'post', '/end'
        );

        expect(response.status).toBe(200);
        expect(response.body.timers).toEqual([]);
    });

    it('IT-18-96: сброс раунда и текущего хода', async () => {
        await prepareCombat();

        await advanceTurn();

        const response = await combatApi(
            master, 'post', '/end'
        );

        expect(response.status).toBe(200);
        expect(response.body.round).toBe(0);
        expect(response.body.currentTurnIndex).toBe(-1);
    });

    it('IT-18-97: получение неактивного состояния игроком', async () => {
        await prepareCombat();

        await combatApi(master, 'post', '/end');

        expect(await getState(player)).toEqual(inactiveState);
    });

    it('IT-18-98: завершение неактивного боя', async () => {
        const response = await combatApi(
            master, 'post', '/end'
        );

        expect(response.status).toBe(200);
        expect(response.body).toEqual(inactiveState);
    });

    it('IT-18-99: повторное завершение боя', async () => {
        await prepareCombat();

        const first = await combatApi(
            master, 'post', '/end'
        );

        const second = await combatApi(
            master, 'post', '/end'
        );

        expect(first.status).toBe(200);
        expect(second.status).toBe(200);
        expect(second.body).toEqual(first.body);
    });

    it('IT-18-100: повторный запуск после завершения боя', async () => {
        await prepareCombat();

        await combatApi(master, 'post', '/end');

        const state = await prepareCombat();

        expect(state.active).toBe(true);
        expect(state.round).toBe(1);
        expect(state.currentTurnIndex).toBe(0);
    });

    it('IT-18-101: новые ID участников при повторном запуске', async () => {
        const first = await prepareCombat();

        await combatApi(master, 'post', '/end');

        const second = await prepareCombat();

        const oldIds = first.participants.map(x => x.id);

        for (const entry of second.participants) {
            expect(oldIds).not.toContain(entry.id);
        }
    });

    it('IT-18-102: отсутствие старых таймеров после повторного запуска', async () => {
        await prepareCombat();
        await prepareTimer();

        await combatApi(master, 'post', '/end');

        const state = await prepareCombat();

        expect(state.timers).toEqual([]);
    });
});

describe('IT-18 — Разграничение управляющих действий', () => {

    it.each([
        ['IT-18-103', 'post', '/start'],
        ['IT-18-104', 'post', '/end'],
        ['IT-18-105', 'patch', '/initiative'],
        ['IT-18-106', 'post', '/timers']
    ])('%s: запрет управляющего действия игроком', async (id, method, action) => {
        const before = await prepareCombat();

        const response = await combatApi(
            player, method, action
        ).send({
            participants: defaultParticipants(),
            participantId: before.participants[0].id,
            initiative: 25,
            ...timerData()
        });

        expect(response.status).toBe(403);

        await expectUnchanged(before);
    });

    it.each([
        ['IT-18-107', 'post', '/start'],
        ['IT-18-108', 'post', '/end'],
        ['IT-18-109', 'patch', '/initiative'],
        ['IT-18-110', 'post', '/next-turn'],
        ['IT-18-111', 'post', '/timers']
    ])('%s: запрет управляющего действия чужим мастером', async (id, method, action) => {
        const before = await prepareCombat();

        const response = await combatApi(
            otherMaster, method, action
        ).send({
            participants: defaultParticipants(),
            participantId: before.participants[0].id,
            initiative: 25,
            ...timerData()
        });

        expectDenied(response);

        await expectUnchanged(before);
    });

    it('IT-18-112: запрет запуска боя без авторизации', async () => {
        const response = await combatApi(
            null, 'post', '/start'
        ).send({
            participants: defaultParticipants()
        });

        expect(response.status).toBe(401);

        await expectUnchanged(inactiveState);
    });

    it('IT-18-113: запрет запуска боя с недействительным токеном', async () => {
        const response = await combatApi(
            { token: 'invalid-token' },
            'post', '/start'
        ).send({
            participants: defaultParticipants()
        });

        expect(response.status).toBe(401);

        await expectUnchanged(inactiveState);
    });

    it('IT-18-114: запрет завершения боя без авторизации', async () => {
        const before = await prepareCombat();

        const response = await combatApi(
            null, 'post', '/end'
        );

        expect(response.status).toBe(401);

        await expectUnchanged(before);
    });
});

describe('IT-18 — Изоляция состояний кампаний', () => {

    it('IT-18-115: запуск боя не активирует другую кампанию', async () => {
        await prepareCombat();

        const second = await getState(
            master, secondCampaign.id
        );

        expect(second).toEqual(inactiveState);
    });

    it('IT-18-116: одновременные независимые бои', async () => {
        const first = await prepareCombat();

        const second = await prepareCombat(
            [
                participant(
                    secondCharacter, 'character', 25
                )
            ],
            secondCampaign
        );

        expect(await getState()).toEqual(first);

        expect(
            await getState(master, secondCampaign.id)
        ).toEqual(second);
    });

    it('IT-18-117: переход хода не изменяет другую кампанию', async () => {
        await prepareCombat();

        const second = await prepareCombat(
            defaultParticipants(),
            secondCampaign
        );

        await advanceTurn();

        await expectUnchanged(
            second, secondCampaign.id
        );
    });

    it('IT-18-118: завершение боя не завершает бой другой кампании', async () => {
        await prepareCombat();

        const second = await prepareCombat(
            defaultParticipants(),
            secondCampaign
        );

        await combatApi(master, 'post', '/end');

        await expectUnchanged(
            second, secondCampaign.id
        );
    });

    it('IT-18-119: прекращение доступа после отзыва участия', async () => {
        const state = await prepareCombat();

        await setParticipantStatus(
            master, campaign, player, 'rejected'
        );

        try {
            const response = await combatApi(player);

            expectDenied(response);

            expect(await getState(secondPlayer))
                .toEqual(state);

            await expectUnchanged(state);
        } finally {
            await setParticipantStatus(
                master, campaign, player, 'approved'
            );
        }
    });

    it('IT-18-120: восстановление доступа после повторного одобрения', async () => {
        const state = await prepareCombat();

        await setParticipantStatus(
            master, campaign, player, 'rejected'
        );

        try {
            const denied = await combatApi(player);

            expectDenied(denied);
        } finally {
            await setParticipantStatus(
                master, campaign, player, 'approved'
            );
        }

        expect(await getState(player)).toEqual(state);
    });
});

describe('IT-18 — Валидация ID кампании', () => {

    it.each([
        ['IT-18-121', () => 0],
        ['IT-18-122', () => -1],
        ['IT-18-123', () => 1.5],
        ['IT-18-124', () => `${campaign.id}abc`],
        ['IT-18-125', () => `${campaign.id}.0`],
        ['IT-18-126', () => `${campaign.id}e0`],
        ['IT-18-127', () => `0x${campaign.id.toString(16)}`],
        ['IT-18-128', () => 2147483648],
        ['IT-18-129', () => Number.MAX_SAFE_INTEGER],
        ['IT-18-130', () => Number.MAX_SAFE_INTEGER + 1]
    ])('%s: запрет некорректного ID кампании', async (id, getId) => {
        const response = await combatApi(
            master, 'get', '', getId()
        );

        expect(response.status).toBe(400);
    });
});


describe('IT-18 — Встроенный бестиарий', () => {

    let builtinCreature;

    beforeAll(async () => {
        const result = await queryAsUser(
            master.id,
            `SELECT id, name, image_path
         FROM creatures
         WHERE is_builtin = TRUE
         ORDER BY id
         LIMIT 1`
        );

        expect(
            result.rows.length,
            'В тестовой БД отсутствуют встроенные существа'
        ).toBeGreaterThan(0);

        builtinCreature = result.rows[0];
    });

    it('IT-18-131: встроенное существо доступно мастеру', async () => {
        const response = await combatApi(
            master, 'get', '/available-participants'
        );

        expect(response.status).toBe(200);

        expect(response.body).toContainEqual({
            sourceId: builtinCreature.id,
            sourceType: 'creature',
            name: builtinCreature.name,
            image_path: builtinCreature.image_path
        });
    });

    it('IT-18-132: встроенное существо доступно другому мастеру', async () => {
        const response = await combatApi(
            otherMaster, 'get',
            '/available-participants',
            foreignCampaign.id
        );

        expect(response.status).toBe(200);

        expect(response.body.some(
            x => x.sourceId === builtinCreature.id &&
                x.sourceType === 'creature'
        )).toBe(true);
    });

    it('IT-18-133: запуск боя со встроенным существом', async () => {
        const state = await prepareCombat([
            participant(builtinCreature, 'creature', 15)
        ]);

        expect(state.participants).toHaveLength(1);

        expect(state.participants[0]).toMatchObject({
            sourceId: builtinCreature.id,
            sourceType: 'creature',
            name: builtinCreature.name,
            initiative: 15
        });
    });

    it('IT-18-134: совместное участие встроенного и пользовательского существа', async () => {
        const state = await prepareCombat([
            participant(builtinCreature, 'creature', 15),
            participant(creature, 'creature', 10)
        ]);

        expect(state.participants).toHaveLength(2);

        expect(
            state.participants.map(x => x.sourceId)
        ).toEqual([
            builtinCreature.id,
            creature.id
        ]);
    });

    it('IT-18-135: получение игроком состояния боя со встроенным существом', async () => {
        const state = await prepareCombat([
            participant(builtinCreature, 'creature', 15)
        ]);

        expect(await getState(player)).toEqual(state);
    });
});

describe('IT-18 — Дополнительная валидация участников', () => {

    it.each([
        ['IT-18-136', () => ({
            sourceId: String(character.id),
            sourceType: 'character',
            initiative: 10
        })],
        ['IT-18-137', () => ({
            sourceId: 0,
            sourceType: 'character',
            initiative: 10
        })],
        ['IT-18-138', () => ({
            sourceId: -1,
            sourceType: 'character',
            initiative: 10
        })],
        ['IT-18-139', () => ({
            sourceId: 1.5,
            sourceType: 'character',
            initiative: 10
        })],
        ['IT-18-140', () => ({
            sourceId: true,
            sourceType: 'character',
            initiative: 10
        })],
        ['IT-18-141', () => ({
            sourceType: 'character',
            initiative: 10
        })],
        ['IT-18-142', () => ({
            sourceId: character.id,
            initiative: 10
        })],
        ['IT-18-143', () => ({
            sourceId: character.id,
            sourceType: 'character',
            initiative: '10'
        })],
        ['IT-18-144', () => ({
            sourceId: character.id,
            sourceType: 'character',
            initiative: true
        })],
        ['IT-18-145', () => ({
            sourceId: character.id,
            sourceType: 'character',
            initiative: Number.MAX_SAFE_INTEGER + 1
        })]
    ])('%s: запрет запуска с некорректными данными участника', async (id, getParticipant) => {
        const response = await combatApi(
            master, 'post', '/start'
        ).send({
            participants: [
                ...defaultParticipants(),
                getParticipant()
            ]
        });

        expect(response.status).toBe(400);

        await expectUnchanged(inactiveState);
    });
});

describe('IT-18 — Граничные значения инициативы', () => {

    it('IT-18-146: максимальная допустимая инициатива при запуске', async () => {
        const state = await prepareCombat([
            participant(
                character,
                'character',
                Number.MAX_SAFE_INTEGER
            )
        ]);

        expect(state.participants[0].initiative)
            .toBe(Number.MAX_SAFE_INTEGER);
    });

    it('IT-18-147: минимальная допустимая инициатива при запуске', async () => {
        const state = await prepareCombat([
            participant(
                character,
                'character',
                Number.MIN_SAFE_INTEGER
            )
        ]);

        expect(state.participants[0].initiative)
            .toBe(Number.MIN_SAFE_INTEGER);
    });

    it('IT-18-148: установка максимальной допустимой инициативы', async () => {
        const before = await prepareCombat();

        const target = before.participants[2];

        const after = await changeInitiative(
            target.id,
            Number.MAX_SAFE_INTEGER
        );

        expect(after.participants[0].id)
            .toBe(target.id);

        expect(after.participants[0].initiative)
            .toBe(Number.MAX_SAFE_INTEGER);
    });

    it('IT-18-149: установка минимальной допустимой инициативы', async () => {
        const before = await prepareCombat();

        const target = before.participants[0];

        const after = await changeInitiative(
            target.id,
            Number.MIN_SAFE_INTEGER
        );

        expect(after.participants[2].id)
            .toBe(target.id);

        expect(after.participants[2].initiative)
            .toBe(Number.MIN_SAFE_INTEGER);
    });

    it('IT-18-150: запрет инициативы ниже допустимого диапазона', async () => {
        const before = await prepareCombat();

        const response = await combatApi(
            master, 'patch', '/initiative'
        ).send({
            participantId: before.participants[0].id,
            initiative: Number.MIN_SAFE_INTEGER - 1
        });

        expect(response.status).toBe(400);

        await expectUnchanged(before);
    });
});

describe('IT-18 — Дополнительная валидация таймеров', () => {

    it('IT-18-151: максимальная допустимая длительность таймера', async () => {
        await prepareCombat();

        const state = await prepareTimer({
            remainingTurns: Number.MAX_SAFE_INTEGER
        });

        expect(state.timers[0].remainingTurns)
            .toBe(Number.MAX_SAFE_INTEGER);
    });

    it('IT-18-152: уменьшение максимальной длительности таймера', async () => {
        await prepareCombat();

        await prepareTimer({
            remainingTurns: Number.MAX_SAFE_INTEGER
        });

        const state = await advanceTurn();

        expect(state.timers[0].remainingTurns)
            .toBe(Number.MAX_SAFE_INTEGER - 1);
    });

    it.each([
        ['IT-18-153', {
            remainingTurns: Number.MAX_SAFE_INTEGER + 1
        }],
        ['IT-18-154', { remainingTurns: true }],
        ['IT-18-155', { remainingTurns: null }],
        ['IT-18-156', { remainingTurns: undefined }],
        ['IT-18-157', { name: null }],
        ['IT-18-158', { name: ['Таймер'] }],
        ['IT-18-159', { color: '#gggggg' }],
        ['IT-18-160', { color: null }]
    ])('%s: запрет некорректных данных таймера', async (id, overrides) => {
        await prepareCombat();

        const before = await prepareTimer();

        const response = await combatApi(
            master, 'post', '/timers'
        ).send(timerData(overrides));

        expect(response.status).toBe(400);

        await expectUnchanged(before);
    });
});

describe('IT-18 — Валидация ID в управляющих маршрутах', () => {

    it.each([
        ['IT-18-161', 'get', '/available-participants'],
        ['IT-18-162', 'post', '/start'],
        ['IT-18-163', 'post', '/end'],
        ['IT-18-164', 'patch', '/initiative'],
        ['IT-18-165', 'post', '/next-turn'],
        ['IT-18-166', 'post', '/timers']
    ])('%s: запрет операции с некорректным ID кампании', async (id, method, action) => {
        const before = await prepareCombat();

        const response = await combatApi(
            master,
            method,
            action,
            `${campaign.id}e0`
        ).send({
            participants: defaultParticipants(),
            participantId: before.participants[0].id,
            initiative: 25,
            ...timerData()
        });

        expect(response.status).toBe(400);

        await expectUnchanged(before);
    });
});

describe('IT-18 — Дополнительная изоляция боевых состояний', () => {

    it('IT-18-167: изменение инициативы не затрагивает другую кампанию', async () => {
        const first = await prepareCombat();

        const second = await prepareCombat(
            defaultParticipants(),
            secondCampaign
        );

        await changeInitiative(
            first.participants[0].id, 30
        );

        await expectUnchanged(
            second, secondCampaign.id
        );
    });

    it('IT-18-168: создание таймера не затрагивает другую кампанию', async () => {
        await prepareCombat();

        const second = await prepareCombat(
            defaultParticipants(),
            secondCampaign
        );

        await prepareTimer();

        await expectUnchanged(
            second, secondCampaign.id
        );
    });

    it('IT-18-169: переход хода не уменьшает таймер другой кампании', async () => {
        await prepareCombat();

        await prepareCombat(
            defaultParticipants(),
            secondCampaign
        );

        const response = await combatApi(
            master, 'post', '/timers',
            secondCampaign.id
        ).send(timerData());

        expect(response.status).toBe(201);

        const second = response.body;

        await advanceTurn();

        await expectUnchanged(
            second, secondCampaign.id
        );
    });

    it('IT-18-170: запрет изменения инициативы участника другой кампании', async () => {
        const first = await prepareCombat();

        const second = await prepareCombat(
            defaultParticipants(),
            secondCampaign
        );

        const response = await combatApi(
            master, 'patch', '/initiative'
        ).send({
            participantId: second.participants[0].id,
            initiative: 30
        });

        expect(response.status).toBe(400);

        await expectUnchanged(first);

        await expectUnchanged(
            second, secondCampaign.id
        );
    });

    it('IT-18-171: уникальные ID экземпляров сущностей разных кампаний', async () => {
        const first = await prepareCombat();

        const second = await prepareCombat(
            defaultParticipants(),
            secondCampaign
        );

        const ids = [
            ...first.participants.map(x => x.id),
            ...second.participants.map(x => x.id)
        ];

        expect(new Set(ids).size).toBe(ids.length);
    });

    it('IT-18-172: получение игроком состояния выбранной кампании', async () => {
        const first = await prepareCombat();

        const second = await prepareCombat([
            participant(
                secondCharacter, 'character', 25
            )
        ], secondCampaign);

        expect(await getState(player)).toEqual(first);

        expect(
            await getState(player, secondCampaign.id)
        ).toEqual(second);
    });

    it('IT-18-173: запрет доступа игрока к другой кампании того же мира', async () => {
        await prepareCombat(
            defaultParticipants(),
            secondCampaign
        );

        const response = await combatApi(
            secondPlayer, 'get', '',
            secondCampaign.id
        );

        expectDenied(response);
    });

    it('IT-18-174: изоляция боёв разных мастеров', async () => {
        const first = await prepareCombat();

        const foreign = await prepareCombat([
            participant(
                foreignCharacter, 'character', 20
            )
        ], foreignCampaign, otherMaster);

        await advanceTurn();

        expect(
            await getState(
                otherMaster, foreignCampaign.id
            )
        ).toEqual(foreign);

        expect(await getState()).not.toEqual(first);

        const response = await combatApi(
            master, 'get', '',
            foreignCampaign.id
        );

        expectDenied(response);
    });
});

describe('IT-18 — Целостность боевого состояния', () => {

    it('IT-18-175: ошибочный повторный запуск не изменяет активный бой', async () => {
        await prepareCombat();

        const before = await prepareTimer();

        const response = await combatApi(
            master, 'post', '/start'
        ).send({
            participants: [
                participant(
                    foreignCharacter, 'character', 10
                )
            ]
        });

        expect(response.status).toBe(400);

        await expectUnchanged(before);
    });

    it('IT-18-176: повторный запуск не удаляет таймеры активного боя', async () => {
        await prepareCombat();

        const before = await prepareTimer();

        const response = await combatApi(
            master, 'post', '/start'
        ).send({
            participants: defaultParticipants()
        });

        expect(response.status).toBe(409);

        await expectUnchanged(before);
    });

    it('IT-18-177: запрет изменения инициативы участника завершённого боя', async () => {
        const first = await prepareCombat();

        await combatApi(master, 'post', '/end');

        const second = await prepareCombat();

        const response = await combatApi(
            master, 'patch', '/initiative'
        ).send({
            participantId: first.participants[0].id,
            initiative: 30
        });

        expect(response.status).toBe(400);

        await expectUnchanged(second);
    });

    it('IT-18-178: игнорирование переданного клиентом ID таймера', async () => {
        await prepareCombat();

        const state = await prepareTimer({
            id: 'fake-timer-id'
        });

        expect(state.timers[0].id)
            .not.toBe('fake-timer-id');
    });

    it('IT-18-179: игнорирование посторонних полей участника', async () => {
        const state = await prepareCombat([
            {
                ...participant(
                    character, 'character', 10
                ),
                hp: 100,
                master_notes: 'Private information',
                image_path: 'fake-image.png'
            }
        ]);

        const saved = state.participants[0];

        expect(saved).not.toHaveProperty('hp');

        expect(saved)
            .not.toHaveProperty('master_notes');

        expect(saved.image_path)
            .not.toBe('fake-image.png');
    });

    it('IT-18-180: получение актуального состояния после последовательности операций', async () => {
        const started = await prepareCombat();

        await changeInitiative(
            started.participants[2].id, 30
        );

        await prepareTimer({
            remainingTurns: 3
        });

        const state = await advanceTurn();

        expect(state.timers[0].remainingTurns)
            .toBe(2);

        expect(await getState()).toEqual(state);

        expect(await getState(player)).toEqual(state);

        expect(await getState(secondPlayer))
            .toEqual(state);
    });
});
