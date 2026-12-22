
import {
    describe,
    it,
    expect,
    beforeAll,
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
let emptyCampaign;
let foreignCampaign;
let gameSystemId;

let ownCharacter;
let otherCharacter;
let unassignedCharacter;
let secondCampaignCharacter;
let masterCharacter;
let foreignCharacter;

let privateSection;
let publicSection;
let sharedSection;
let secondCampaignSection;
let foreignSection;
let emptySection;

const materials = {};

function api(user, method, url) {
    const req = request(app)[method](url);

    if (user?.token) {
        req.set('Authorization', `Bearer ${user.token}`);
    }

    return req;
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
    user, targetCampaign, status, owner = master
) {
    const joined = await api(
        user, 'post', '/api/campaigns/join'
    ).send({
        access_code: targetCampaign.access_code
    });

    expect(joined.status).toBe(200);

    if (status !== 'pending') {
        await setParticipantStatus(
            owner, targetCampaign, user, status
        );
    }
}

async function prepareCharacter(
    owner = master,
    targetWorld = world,
    type = 'pc'
) {
    const response = await api(
        owner, 'post',
        `/api/worlds/${targetWorld.id}/characters`
    ).send({
        name: `Test character ${randomUUID()}`,
        type,
        level: 1,
        stats: {
            strength: 10,
            dexterity: 14
        }
    });

    expect(
        response.status,
        JSON.stringify(response.body)
    ).toBe(201);

    return response.body;
}

async function assignCharacter(
    owner, targetCampaign, character, user
) {
    const response = await api(
        owner, 'post',
        `/api/campaigns/${targetCampaign.id}/assign-character`
    ).send({
        character_id: character.id,
        user_id: user.id
    });

    expect(
        [200, 201],
        JSON.stringify(response.body)
    ).toContain(response.status);
}

// Подготовка НПС, предметов и локаций
async function prepareMaterial(
    kind,
    owner = master,
    targetWorld = world
) {
    const data = {
        name: `Test ${kind} ${randomUUID()}`,
        description: 'Test description',
        is_visible_to_players: false
    };

    if (kind === 'items') {
        data.rarity = 'Обычный';
        data.properties = {
            type: 'Оружие',
            properties: ['Универсальное']
        };
    }

    if (kind === 'locations') {
        data.level = 'country';
    }

    if (kind === 'npcs') {
        data.master_notes = 'Private master information';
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

async function setMaterialVisibility(
    kind,
    material,
    visibleToAll,
    campaignIds = [],
    owner = master
) {
    const response = await api(
        owner, 'patch',
        `/api/${kind}/${material.id}/visibility`
    ).send({
        visible_to_all: visibleToAll,
        campaign_ids: campaignIds
    });

    expect(
        response.status,
        JSON.stringify(response.body)
    ).toBe(200);
}

// Подготовка мастерских заметок
async function prepareSection(
    owner = master,
    targetCampaign = campaign
) {
    const response = await api(
        owner, 'post',
        `/api/campaigns/${targetCampaign.id}/sections`
    ).send({
        name: `Test section ${randomUUID()}`,
        content: 'Test master note',
        tags: ['Сюжет']
    });

    expect(
        response.status,
        JSON.stringify(response.body)
    ).toBe(201);

    return response.body;
}

async function setSectionVisibility(
    entry,
    visibleToAll,
    userIds = [],
    owner = master
) {
    const response = await api(
        owner, 'patch',
        `/api/sections/${entry.section.id}/visibility`
    ).send({
        visible_to_all: visibleToAll,
        user_ids: userIds
    });

    expect(
        response.status,
        JSON.stringify(response.body)
    ).toBe(200);
}

function getCampaigns(user) {
    return api(user, 'get', '/api/player/campaigns');
}

function getMaterial(user, campaignId, kind) {
    return api(
        user, 'get',
        `/api/player/campaigns/${campaignId}/${kind}`
    );
}

function getSection(user, campaignId, sectionId) {
    return getMaterial(
        user, campaignId, `notes/${sectionId}`
    );
}

function expectDenied(response) {
    expect(
        [403, 404],
        JSON.stringify(response.body)
    ).toContain(response.status);
}

function expectContains(response, id) {
    expect(response.status).toBe(200);
    expect(Array.isArray(response.body)).toBe(true);
    expect(response.body.map(x => x.id)).toContain(id);
}

function expectNotContains(response, id) {
    expect(response.status).toBe(200);
    expect(Array.isArray(response.body)).toBe(true);
    expect(response.body.map(x => x.id)).not.toContain(id);
}

function expectMasterNote(response, noteId, visible) {
    expect(response.status).toBe(200);

    expect(Array.isArray(response.body.master_notes))
        .toBe(true);

    const ids = response.body.master_notes.map(x => x.id);

    if (visible) {
        expect(ids).toContain(noteId);
    } else {
        expect(ids).not.toContain(noteId);
    }
}

beforeAll(async () => {
    const db = await pool.query(
        'SELECT current_database() AS name'
    );

    expect(db.rows[0].name).toBe('ttrpg_test');

    const system = await pool.query(
        `SELECT id FROM game_systems WHERE name = $1`,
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
    emptyCampaign = await prepareCampaign(master, world);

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
        player, emptyCampaign, 'approved'
    );

    await prepareParticipant(
        outsider, foreignCampaign, 'approved', otherMaster
    );

    ownCharacter = await prepareCharacter();
    otherCharacter = await prepareCharacter();
    unassignedCharacter = await prepareCharacter();
    secondCampaignCharacter = await prepareCharacter();

    masterCharacter = await prepareCharacter(
        master, world, 'mpc'
    );

    foreignCharacter = await prepareCharacter(
        otherMaster, foreignWorld
    );

    await assignCharacter(
        master, campaign, ownCharacter, player
    );

    await assignCharacter(
        master, campaign, otherCharacter, secondPlayer
    );

    await assignCharacter(
        master, secondCampaign,
        secondCampaignCharacter, player
    );

    await assignCharacter(
        otherMaster, foreignCampaign,
        foreignCharacter, outsider
    );

    for (const kind of ['npcs', 'items', 'locations']) {
        const hidden = await prepareMaterial(kind);
        const publicMaterial = await prepareMaterial(kind);
        const selected = await prepareMaterial(kind);
        const second = await prepareMaterial(kind);

        const foreign = await prepareMaterial(
            kind, otherMaster, foreignWorld
        );

        await setMaterialVisibility(
            kind, publicMaterial, true
        );

        await setMaterialVisibility(
            kind, selected, false, [campaign.id]
        );

        await setMaterialVisibility(
            kind, second, false, [secondCampaign.id]
        );

        await setMaterialVisibility(
            kind, foreign, true, [], otherMaster
        );

        materials[kind] = {
            hidden,
            public: publicMaterial,
            selected,
            second,
            foreign
        };
    }

    privateSection = await prepareSection();
    publicSection = await prepareSection();
    sharedSection = await prepareSection();

    secondCampaignSection = await prepareSection(
        master, secondCampaign
    );

    foreignSection = await prepareSection(
        otherMaster, foreignCampaign
    );

    emptySection = await prepareSection();

    await setSectionVisibility(publicSection, true);

    await setSectionVisibility(
        sharedSection, false, [player.id]
    );

    await setSectionVisibility(
        secondCampaignSection, true
    );

    await setSectionVisibility(
        foreignSection, true, [], otherMaster
    );

    await setSectionVisibility(emptySection, true);

    const deleted = await api(
        master, 'delete',
        `/api/notes/${emptySection.first_note.id}`
    );

    expect(deleted.status).toBe(200);
});

afterAll(async () => {
    try {
        const db = await pool.query(
            'SELECT current_database() AS name'
        );

        expect(db.rows[0].name).toBe('ttrpg_test');

        for (const entry of worlds) {
            const response = await api(
                entry.owner, 'delete',
                `/api/worlds/${entry.id}`
            );

            expect(
                [200, 404],
                JSON.stringify(response.body)
            ).toContain(response.status);
        }

        await deleteTestUsers(emails);
    } finally {
        await pool.end();
    }
});

describe('IT-16 — Доступ игрока к материалам', () => {

    it('IT-16-01: получение одобренных кампаний', async () => {
        const response = await getCampaigns(player);

        expect(response.status).toBe(200);

        const ids = response.body.map(x => x.id);

        expect(ids).toContain(campaign.id);
        expect(ids).toContain(secondCampaign.id);
        expect(ids).toContain(emptyCampaign.id);
        expect(ids).not.toContain(foreignCampaign.id);
    });

    it('IT-16-02: исключение ожидающей кампании', async () => {
        const response = await getCampaigns(pendingPlayer);

        expect(response.status).toBe(200);
        expect(response.body).toEqual([]);
    });

    it('IT-16-03: исключение отклонённой кампании', async () => {
        const response = await getCampaigns(rejectedPlayer);

        expect(response.status).toBe(200);
        expect(response.body).toEqual([]);
    });

    it('IT-16-04: изоляция списка кампаний', async () => {
        const response = await getCampaigns(outsider);

        expect(response.status).toBe(200);

        expect(response.body.map(x => x.id))
            .toEqual([foreignCampaign.id]);
    });

    it('IT-16-05: запрет получения кампаний мастером', async () => {
        const response = await getCampaigns(master);

        expect(response.status).toBe(403);
    });

    it('IT-16-06: получение кампаний без авторизации', async () => {
        const response = await getCampaigns(null);

        expect(response.status).toBe(401);
    });

    it('IT-16-07: получение состояния неактивной сессии', async () => {
        const response = await getMaterial(
            player, campaign.id, 'session-status'
        );

        expect(response.status).toBe(200);

        expect(response.body).toMatchObject({
            campaign_id: campaign.id,
            campaign_name: campaign.name,
            world_id: world.id,
            is_session_active: false
        });
    });

    it('IT-16-08: получение состояния активной сессии', async () => {
        await queryAsUser(
            master.id,
            `UPDATE campaigns
             SET is_session_active = TRUE
             WHERE id = $1`,
            [campaign.id]
        );

        try {
            const response = await getMaterial(
                player, campaign.id, 'session-status'
            );

            expect(response.status).toBe(200);
            expect(response.body.is_session_active).toBe(true);
        } finally {
            await queryAsUser(
                master.id,
                `UPDATE campaigns
                 SET is_session_active = FALSE
                 WHERE id = $1`,
                [campaign.id]
            );
        }
    });

    it.each([
        ['IT-16-09', () => pendingPlayer],
        ['IT-16-10', () => rejectedPlayer],
        ['IT-16-11', () => outsider]
    ])('%s: запрет получения состояния сессии', async (id, getUser) => {
        const response = await getMaterial(
            getUser(), campaign.id, 'session-status'
        );

        expectDenied(response);
    });

    it('IT-16-12: состояние несуществующей кампании', async () => {
        const response = await getMaterial(
            player, 2147483647, 'session-status'
        );

        expectDenied(response);
    });

    it('IT-16-13: состояние сессии без авторизации', async () => {
        const response = await getMaterial(
            null, campaign.id, 'session-status'
        );

        expect(response.status).toBe(401);
    });

    it('IT-16-14: некорректный ID кампании при получении состояния', async () => {
        const response = await getMaterial(
            player, `${campaign.id}abc`, 'session-status'
        );

        expect(response.status).toBe(400);
    });

    it('IT-16-15: получение назначенного персонажа', async () => {
        const response = await getMaterial(
            player, campaign.id, 'characters'
        );

        expectContains(response, ownCharacter.id);

        const saved = response.body.find(
            x => x.id === ownCharacter.id
        );

        expect(saved.name).toBe(ownCharacter.name);
        expect(saved.stats).toEqual(ownCharacter.stats);
    });

    it('IT-16-16: исключение персонажа другого игрока', async () => {
        const response = await getMaterial(
            player, campaign.id, 'characters'
        );

        expectNotContains(response, otherCharacter.id);
    });

    it('IT-16-17: получение персонажа вторым игроком', async () => {
        const response = await getMaterial(
            secondPlayer, campaign.id, 'characters'
        );

        expectContains(response, otherCharacter.id);
        expectNotContains(response, ownCharacter.id);
    });

    it('IT-16-18: исключение неназначенного персонажа', async () => {
        const response = await getMaterial(
            player, campaign.id, 'characters'
        );

        expectNotContains(response, unassignedCharacter.id);
    });

    it('IT-16-19: исключение мастерского персонажа', async () => {
        const response = await getMaterial(
            player, campaign.id, 'characters'
        );

        expectNotContains(response, masterCharacter.id);
    });

    it('IT-16-20: изоляция персонажей разных кампаний', async () => {
        const response = await getMaterial(
            player, campaign.id, 'characters'
        );

        expectNotContains(
            response, secondCampaignCharacter.id
        );
    });

    it('IT-16-21: получение персонажа второй кампании', async () => {
        const response = await getMaterial(
            player, secondCampaign.id, 'characters'
        );

        expectContains(
            response, secondCampaignCharacter.id
        );

        expectNotContains(response, ownCharacter.id);
    });

    it('IT-16-22: исключение персонажа чужого мира', async () => {
        const response = await getMaterial(
            player, campaign.id, 'characters'
        );

        expectNotContains(response, foreignCharacter.id);
    });

    it('IT-16-23: получение пустого списка персонажей', async () => {
        const response = await getMaterial(
            player, emptyCampaign.id, 'characters'
        );

        expect(response.status).toBe(200);
        expect(response.body).toEqual([]);
    });

    it.each([
        ['IT-16-24', () => pendingPlayer],
        ['IT-16-25', () => rejectedPlayer],
        ['IT-16-26', () => outsider]
    ])('%s: запрет получения персонажей без участия', async (id, getUser) => {
        const response = await getMaterial(
            getUser(), campaign.id, 'characters'
        );

        expectDenied(response);
    });

    it('IT-16-27: получение персонажей мастером через маршрут игрока', async () => {
        const response = await getMaterial(
            master, campaign.id, 'characters'
        );

        expect(response.status).toBe(403);
    });

    it('IT-16-28: получение персонажей без авторизации', async () => {
        const response = await getMaterial(
            null, campaign.id, 'characters'
        );

        expect(response.status).toBe(401);
    });

    it('IT-16-29: некорректный ID кампании при получении персонажей', async () => {
        const response = await getMaterial(
            player, `${campaign.id}abc`, 'characters'
        );

        expect(response.status).toBe(400);
    });
});

for (const [kind, start] of [
    ['npcs', 30],
    ['items', 50],
    ['locations', 70]
]) {
    const testId = offset =>
        `IT-16-${String(start + offset).padStart(2, '0')}`;

    describe(`IT-16 — Видимость ${kind}`, () => {

        it(`${testId(0)}: получение общедоступного материала`, async () => {
            const response = await getMaterial(
                player, campaign.id, kind
            );

            expectContains(
                response, materials[kind].public.id
            );
        });

        it(`${testId(1)}: исключение скрытого материала`, async () => {
            const response = await getMaterial(
                player, campaign.id, kind
            );

            expectNotContains(
                response, materials[kind].hidden.id
            );
        });

        it(`${testId(2)}: получение материала выбранной кампании`, async () => {
            const response = await getMaterial(
                player, campaign.id, kind
            );

            expectContains(
                response, materials[kind].selected.id
            );
        });

        it(`${testId(3)}: получение материала вторым участником`, async () => {
            const response = await getMaterial(
                secondPlayer, campaign.id, kind
            );

            expectContains(
                response, materials[kind].selected.id
            );
        });

        it(`${testId(4)}: исключение материала другой кампании`, async () => {
            const response = await getMaterial(
                player, campaign.id, kind
            );

            expectNotContains(
                response, materials[kind].second.id
            );
        });

        it(`${testId(5)}: исключение материала при смене кампании`, async () => {
            const response = await getMaterial(
                player, secondCampaign.id, kind
            );

            expectNotContains(
                response, materials[kind].selected.id
            );
        });

        it(`${testId(6)}: получение материала второй кампании`, async () => {
            const response = await getMaterial(
                player, secondCampaign.id, kind
            );

            expectContains(
                response, materials[kind].second.id
            );
        });

        it(`${testId(7)}: общая видимость в другой кампании мира`, async () => {
            const response = await getMaterial(
                player, secondCampaign.id, kind
            );

            expectContains(
                response, materials[kind].public.id
            );
        });

        it(`${testId(8)}: исключение материала чужого мира`, async () => {
            const response = await getMaterial(
                player, campaign.id, kind
            );

            expectNotContains(
                response, materials[kind].foreign.id
            );
        });

        it(`${testId(9)}: получение материала своего мира другим игроком`, async () => {
            const response = await getMaterial(
                outsider, foreignCampaign.id, kind
            );

            expectContains(
                response, materials[kind].foreign.id
            );

            expectNotContains(
                response, materials[kind].public.id
            );
        });

        it(`${testId(10)}: запрет доступа ожидающему игроку`, async () => {
            const response = await getMaterial(
                pendingPlayer, campaign.id, kind
            );

            expectDenied(response);
        });

        it(`${testId(11)}: запрет доступа отклонённому игроку`, async () => {
            const response = await getMaterial(
                rejectedPlayer, campaign.id, kind
            );

            expectDenied(response);
        });

        it(`${testId(12)}: запрет доступа постороннему игроку`, async () => {
            const response = await getMaterial(
                outsider, campaign.id, kind
            );

            expectDenied(response);
        });

        it(`${testId(13)}: запрет доступа к маршруту мастеру`, async () => {
            const response = await getMaterial(
                master, campaign.id, kind
            );

            expect(response.status).toBe(403);
        });

        it(`${testId(14)}: получение без авторизации`, async () => {
            const response = await getMaterial(
                null, campaign.id, kind
            );

            expect(response.status).toBe(401);
        });

        it(`${testId(15)}: некорректный ID кампании`, async () => {
            const response = await getMaterial(
                player, `${campaign.id}abc`, kind
            );

            expect(response.status).toBe(400);
        });

        it(`${testId(16)}: несуществующая кампания`, async () => {
            const response = await getMaterial(
                player, 2147483647, kind
            );

            expectDenied(response);
        });

        it(`${testId(17)}: изменение видимости скрытого материала`, async () => {
            const material = materials[kind].hidden;

            await setMaterialVisibility(
                kind, material, true
            );

            try {
                const response = await getMaterial(
                    player, campaign.id, kind
                );

                expectContains(response, material.id);
            } finally {
                await setMaterialVisibility(
                    kind, material, false
                );
            }
        });

        it(`${testId(18)}: отзыв общей видимости материала`, async () => {
            const material = materials[kind].public;

            await setMaterialVisibility(
                kind, material, false
            );

            try {
                const response = await getMaterial(
                    player, campaign.id, kind
                );

                expectNotContains(response, material.id);
            } finally {
                await setMaterialVisibility(
                    kind, material, true
                );
            }
        });

        it(`${testId(19)}: отзыв доступа выбранной кампании`, async () => {
            const material = materials[kind].selected;

            await setMaterialVisibility(
                kind, material, false
            );

            try {
                const response = await getMaterial(
                    player, campaign.id, kind
                );

                expectNotContains(response, material.id);
            } finally {
                await setMaterialVisibility(
                    kind, material, false, [campaign.id]
                );
            }
        });
    });
}

describe('IT-16 — Видимость мастерских заметок', () => {

    it('IT-16-90: получение общедоступной мастерской заметки', async () => {
        const response = await getMaterial(
            player, campaign.id, 'notes'
        );

        expectMasterNote(
            response, publicSection.first_note.id, true
        );
    });

    it('IT-16-91: получение общей заметки вторым игроком', async () => {
        const response = await getMaterial(
            secondPlayer, campaign.id, 'notes'
        );

        expectMasterNote(
            response, publicSection.first_note.id, true
        );
    });

    it('IT-16-92: исключение скрытой мастерской заметки', async () => {
        const response = await getMaterial(
            player, campaign.id, 'notes'
        );

        expectMasterNote(
            response, privateSection.first_note.id, false
        );
    });

    it('IT-16-93: получение индивидуально доступной заметки', async () => {
        const response = await getMaterial(
            player, campaign.id, 'notes'
        );

        expectMasterNote(
            response, sharedSection.first_note.id, true
        );
    });

    it('IT-16-94: исключение индивидуальной заметки для другого игрока', async () => {
        const response = await getMaterial(
            secondPlayer, campaign.id, 'notes'
        );

        expectMasterNote(
            response, sharedSection.first_note.id, false
        );
    });

    it('IT-16-95: изоляция мастерских заметок разных кампаний', async () => {
        const response = await getMaterial(
            player, campaign.id, 'notes'
        );

        expectMasterNote(
            response,
            secondCampaignSection.first_note.id,
            false
        );
    });

    it('IT-16-96: получение мастерской заметки второй кампании', async () => {
        const response = await getMaterial(
            player, secondCampaign.id, 'notes'
        );

        expectMasterNote(
            response,
            secondCampaignSection.first_note.id,
            true
        );
    });

    it('IT-16-97: исключение мастерской заметки чужого мира', async () => {
        const response = await getMaterial(
            player, campaign.id, 'notes'
        );

        expectMasterNote(
            response, foreignSection.first_note.id, false
        );
    });

    it('IT-16-98: просмотр общедоступного раздела', async () => {
        const response = await getSection(
            player, campaign.id,
            publicSection.section.id
        );

        expect(response.status).toBe(200);

        expect(response.body.section.id)
            .toBe(publicSection.section.id);

        expect(response.body.notes).toContainEqual(
            expect.objectContaining({
                id: publicSection.first_note.id,
                title: publicSection.first_note.title,
                content: publicSection.first_note.content
            })
        );
    });

    it('IT-16-99: просмотр общего раздела вторым игроком', async () => {
        const response = await getSection(
            secondPlayer, campaign.id,
            publicSection.section.id
        );

        expect(response.status).toBe(200);
    });

    it('IT-16-100: запрет просмотра скрытого раздела', async () => {
        const response = await getSection(
            player, campaign.id,
            privateSection.section.id
        );

        expectDenied(response);
    });

    it('IT-16-101: просмотр индивидуально доступного раздела', async () => {
        const response = await getSection(
            player, campaign.id,
            sharedSection.section.id
        );

        expect(response.status).toBe(200);

        expect(response.body.section.id)
            .toBe(sharedSection.section.id);

        expect(response.body.notes.map(x => x.id))
            .toContain(sharedSection.first_note.id);
    });

    it('IT-16-102: запрет просмотра индивидуального раздела другим игроком', async () => {
        const response = await getSection(
            secondPlayer, campaign.id,
            sharedSection.section.id
        );

        expectDenied(response);
    });

    it('IT-16-103: запрет просмотра раздела другой кампании', async () => {
        const response = await getSection(
            player, campaign.id,
            secondCampaignSection.section.id
        );

        expectDenied(response);
    });

    it('IT-16-104: запрет просмотра раздела чужого мира', async () => {
        const response = await getSection(
            player, campaign.id,
            foreignSection.section.id
        );

        expectDenied(response);
    });

    it('IT-16-105: просмотр пустого общедоступного раздела', async () => {
        const response = await getSection(
            player, campaign.id,
            emptySection.section.id
        );

        expect(response.status).toBe(200);
        expect(response.body.notes).toEqual([]);
    });

    it.each([
        ['IT-16-106', () => pendingPlayer],
        ['IT-16-107', () => rejectedPlayer],
        ['IT-16-108', () => outsider]
    ])('%s: запрет просмотра раздела без участия', async (id, getUser) => {
        const response = await getSection(
            getUser(), campaign.id,
            publicSection.section.id
        );

        expectDenied(response);
    });

    it('IT-16-109: просмотр раздела мастером через маршрут игрока', async () => {
        const response = await getSection(
            master, campaign.id,
            publicSection.section.id
        );

        expect(response.status).toBe(403);
    });

    it('IT-16-110: просмотр раздела без авторизации', async () => {
        const response = await getSection(
            null, campaign.id,
            publicSection.section.id
        );

        expect(response.status).toBe(401);
    });

    it('IT-16-111: просмотр несуществующего раздела', async () => {
        const response = await getSection(
            player, campaign.id, 2147483647
        );

        expect(response.status).toBe(404);
    });

    it('IT-16-112: некорректный ID раздела', async () => {
        const response = await getSection(
            player, campaign.id,
            `${publicSection.section.id}abc`
        );

        expect(response.status).toBe(400);
    });

    it('IT-16-113: некорректный ID кампании при просмотре раздела', async () => {
        const response = await getSection(
            player, `${campaign.id}abc`,
            publicSection.section.id
        );

        expect(response.status).toBe(400);
    });

    it('IT-16-114: изменение скрытого раздела на общедоступный', async () => {
        await setSectionVisibility(
            privateSection, true
        );

        try {
            const response = await getSection(
                player, campaign.id,
                privateSection.section.id
            );

            expect(response.status).toBe(200);
        } finally {
            await setSectionVisibility(
                privateSection, false
            );
        }
    });

    it('IT-16-115: отзыв общей видимости раздела', async () => {
        await setSectionVisibility(
            publicSection, false
        );

        try {
            const response = await getSection(
                player, campaign.id,
                publicSection.section.id
            );

            expectDenied(response);

            const notes = await getMaterial(
                player, campaign.id, 'notes'
            );

            expectMasterNote(
                notes, publicSection.first_note.id, false
            );
        } finally {
            await setSectionVisibility(
                publicSection, true
            );
        }
    });

    it('IT-16-116: отзыв индивидуальной видимости раздела', async () => {
        await setSectionVisibility(
            sharedSection, false
        );

        try {
            const response = await getSection(
                player, campaign.id,
                sharedSection.section.id
            );

            expectDenied(response);

            const notes = await getMaterial(
                player, campaign.id, 'notes'
            );

            expectMasterNote(
                notes, sharedSection.first_note.id, false
            );
        } finally {
            await setSectionVisibility(
                sharedSection, false, [player.id]
            );
        }
    });

    it('IT-16-117: изменение получателя индивидуального доступа', async () => {
        await setSectionVisibility(
            sharedSection, false, [secondPlayer.id]
        );

        try {
            const first = await getSection(
                player, campaign.id,
                sharedSection.section.id
            );

            const second = await getSection(
                secondPlayer, campaign.id,
                sharedSection.section.id
            );

            expectDenied(first);
            expect(second.status).toBe(200);
        } finally {
            await setSectionVisibility(
                sharedSection, false, [player.id]
            );
        }
    });

    it('IT-16-118: отсутствие дублирования заметки при общей видимости', async () => {
        await setSectionVisibility(
            publicSection, true,
            [player.id, secondPlayer.id]
        );

        try {
            const response = await getMaterial(
                player, campaign.id, 'notes'
            );

            expect(response.status).toBe(200);

            const found = response.body.master_notes.filter(
                x => x.id === publicSection.first_note.id
            );

            expect(found).toHaveLength(1);
        } finally {
            await setSectionVisibility(
                publicSection, true
            );
        }
    });

    it('IT-16-119: запрет изменения мастерской заметки игроком', async () => {
        const response = await api(
            player, 'put',
            `/api/notes/${publicSection.first_note.id}`
        ).send({
            title: 'Unauthorized change'
        });

        expect(response.status).toBe(403);
    });

    it('IT-16-120: запрет удаления мастерской заметки игроком', async () => {
        const response = await api(
            player, 'delete',
            `/api/notes/${publicSection.first_note.id}`
        );

        expect(response.status).toBe(403);
    });
});

describe('IT-16 — Дополнительные проверки доступа', () => {

    it('IT-16-121: отсутствие закрытой информации о НПС', async () => {
        const response = await getMaterial(
            player, campaign.id, 'npcs'
        );

        expectContains(
            response, materials.npcs.public.id
        );

        const npc = response.body.find(
            x => x.id === materials.npcs.public.id
        );

        expect(npc).not.toHaveProperty('master_notes');
    });

    it('IT-16-122: отсутствие дублирования НПС', async () => {
        const response = await getMaterial(
            player, campaign.id, 'npcs'
        );

        expectContains(
            response, materials.npcs.public.id
        );

        const ids = response.body.map(x => x.id);

        expect(new Set(ids).size).toBe(ids.length);
    });

    it('IT-16-123: отсутствие дублирования предметов', async () => {
        const response = await getMaterial(
            player, campaign.id, 'items'
        );

        expectContains(
            response, materials.items.public.id
        );

        const ids = response.body.map(x => x.id);

        expect(new Set(ids).size).toBe(ids.length);
    });

    it('IT-16-124: отсутствие дублирования локаций', async () => {
        const response = await getMaterial(
            player, campaign.id, 'locations'
        );

        expectContains(
            response, materials.locations.public.id
        );

        const ids = response.body.map(x => x.id);

        expect(new Set(ids).size).toBe(ids.length);
    });

    it('IT-16-125: запрет доступа после отзыва участия', async () => {
        await setParticipantStatus(
            master, campaign, player, 'rejected'
        );

        try {
            const responses = [];

            for (const kind of [
                'characters',
                'npcs',
                'items',
                'locations',
                'notes',
                'session-status'
            ]) {
                responses.push(
                    await getMaterial(
                        player, campaign.id, kind
                    )
                );
            }

            responses.push(
                await getSection(
                    player, campaign.id,
                    publicSection.section.id
                )
            );

            for (const response of responses) {
                expectDenied(response);
            }

            const campaigns = await getCampaigns(player);

            expectNotContains(campaigns, campaign.id);
            expectContains(campaigns, secondCampaign.id);
        } finally {
            await setParticipantStatus(
                master, campaign, player, 'approved'
            );
        }
    });

    it('IT-16-126: восстановление доступа после одобрения', async () => {
        const characters = await getMaterial(
            player, campaign.id, 'characters'
        );

        expectContains(characters, ownCharacter.id);

        const notes = await getMaterial(
            player, campaign.id, 'notes'
        );

        expectMasterNote(
            notes, publicSection.first_note.id, true
        );

        for (const kind of ['npcs', 'items', 'locations']) {
            const response = await getMaterial(
                player, campaign.id, kind
            );

            expectContains(
                response, materials[kind].public.id
            );
        }
    });

    it('IT-16-127: сохранение доступа к другой кампании после отзыва участия', async () => {
        await setParticipantStatus(
            master, campaign, player, 'rejected'
        );

        try {
            const response = await getMaterial(
                player, secondCampaign.id, 'characters'
            );

            expectContains(
                response, secondCampaignCharacter.id
            );

            const notes = await getMaterial(
                player, secondCampaign.id, 'notes'
            );

            expectMasterNote(
                notes,
                secondCampaignSection.first_note.id,
                true
            );
        } finally {
            await setParticipantStatus(
                master, campaign, player, 'approved'
            );
        }
    });

    it('IT-16-128: сохранение доступа мастера к скрытым материалам', async () => {
        for (const kind of ['npcs', 'items', 'locations']) {
            const response = await api(
                master, 'get',
                `/api/worlds/${world.id}/${kind}`
            );

            expectContains(
                response, materials[kind].hidden.id
            );
        }

        const section = await api(
            master, 'get',
            `/api/sections/${privateSection.section.id}`
        );

        expect(section.status).toBe(200);
    });

    it('IT-16-129: запрет изменения видимости материала игроком', async () => {
        for (const kind of ['npcs', 'items', 'locations']) {
            const response = await api(
                player, 'patch',
                `/api/${kind}/${materials[kind].hidden.id}/visibility`
            ).send({
                visible_to_all: true,
                campaign_ids: []
            });

            expect(response.status).toBe(403);
        }
    });

    it('IT-16-130: запрет изменения видимости раздела игроком', async () => {
        const response = await api(
            player, 'patch',
            `/api/sections/${privateSection.section.id}/visibility`
        ).send({
            visible_to_all: true,
            user_ids: []
        });

        expect(response.status).toBe(403);
    });
});


describe('IT-16 — Расширенная проверка безопасности', () => {

    it('IT-16-131: запрет получения закрытых сведений о НПС по ID', async () => {
        const response = await api(
            player, 'get',
            `/api/npcs/${materials.npcs.public.id}`
        );

        expectDenied(response);
    });

    it('IT-16-132: запрет получения мастерского списка НПС', async () => {
        const response = await api(
            player, 'get',
            `/api/worlds/${world.id}/npcs`
        );

        expectDenied(response);
    });

    it('IT-16-133: запрет получения предмета через маршрут мастера', async () => {
        const response = await api(
            player, 'get',
            `/api/items/${materials.items.public.id}`
        );

        expectDenied(response);
    });

    it('IT-16-134: запрет получения мастерского списка предметов', async () => {
        const response = await api(
            player, 'get',
            `/api/worlds/${world.id}/items`
        );

        expectDenied(response);
    });

    it('IT-16-135: запрет получения локации через маршрут мастера', async () => {
        const response = await api(
            player, 'get',
            `/api/locations/${materials.locations.public.id}`
        );

        expectDenied(response);
    });

    it('IT-16-136: запрет получения мастерского списка локаций', async () => {
        const response = await api(
            player, 'get',
            `/api/worlds/${world.id}/locations`
        );

        expectDenied(response);
    });

    it('IT-16-137: запрет получения мастерского списка персонажей', async () => {
        const response = await api(
            player, 'get',
            `/api/worlds/${world.id}/characters`
        );

        expectDenied(response);
    });

    it('IT-16-138: запрет получения мастерского раздела через маршрут мастера', async () => {
        const response = await api(
            player, 'get',
            `/api/sections/${publicSection.section.id}`
        );

        expect(response.status).toBe(403);
    });

    it('IT-16-139: запрет получения мастерских заметок раздела через маршрут мастера', async () => {
        const response = await api(
            player, 'get',
            `/api/sections/${publicSection.section.id}/notes`
        );

        expect(response.status).toBe(403);
    });

    it('IT-16-140: запрет получения мастерского списка заметок кампании', async () => {
        const response = await api(
            player, 'get',
            `/api/campaigns/${campaign.id}/notes`
        );

        expect(response.status).toBe(403);
    });

    it.each([
        ['IT-16-141', 'npcs'],
        ['IT-16-142', 'items'],
        ['IT-16-143', 'locations']
    ])('%s: запрет изменения доступного материала', async (id, kind) => {
        const material = materials[kind].public;

        const before = await api(
            master, 'get',
            `/api/${kind}/${material.id}`
        );

        expect(before.status).toBe(200);

        const response = await api(
            player, 'put',
            `/api/${kind}/${material.id}`
        ).send({
            name: 'Unauthorized change'
        });

        expectDenied(response);

        const after = await api(
            master, 'get',
            `/api/${kind}/${material.id}`
        );

        expect(after.status).toBe(200);
        expect(after.body).toEqual(before.body);
    });

    it.each([
        ['IT-16-144', 'npcs'],
        ['IT-16-145', 'items'],
        ['IT-16-146', 'locations']
    ])('%s: запрет удаления доступного материала', async (id, kind) => {
        const material = materials[kind].public;

        const before = await api(
            master, 'get',
            `/api/${kind}/${material.id}`
        );

        expect(before.status).toBe(200);

        const response = await api(
            player, 'delete',
            `/api/${kind}/${material.id}`
        );

        expectDenied(response);

        const after = await api(
            master, 'get',
            `/api/${kind}/${material.id}`
        );

        expect(after.status).toBe(200);
        expect(after.body).toEqual(before.body);
    });

    it('IT-16-147: запрет удаления назначенного персонажа игроком', async () => {
        const character = await prepareCharacter();

        await assignCharacter(
            master, campaign, character, player
        );

        const response = await api(
            player, 'delete',
            `/api/characters/${character.id}`
        );

        expectDenied(response);

        const saved = await api(
            master, 'get',
            `/api/characters/${character.id}`
        );

        expect(saved.status).toBe(200);
        expect(saved.body.id).toBe(character.id);
    });

    it('IT-16-148: запрет изменения раздела мастера игроком', async () => {
        const response = await api(
            player, 'put',
            `/api/sections/${publicSection.section.id}`
        ).send({
            name: 'Unauthorized change'
        });

        expect(response.status).toBe(403);

        const saved = await api(
            master, 'get',
            `/api/sections/${publicSection.section.id}`
        );

        expect(saved.status).toBe(200);

        expect(saved.body.name)
            .toBe(publicSection.section.name);
    });

    it('IT-16-149: запрет удаления раздела мастера игроком', async () => {
        const response = await api(
            player, 'delete',
            `/api/sections/${publicSection.section.id}`
        );

        expect(response.status).toBe(403);

        const saved = await api(
            master, 'get',
            `/api/sections/${publicSection.section.id}`
        );

        expect(saved.status).toBe(200);
    });

    it('IT-16-150: запрет создания заметки в разделе мастера игроком', async () => {
        const before = await api(
            master, 'get',
            `/api/sections/${publicSection.section.id}/notes`
        );

        expect(before.status).toBe(200);

        const response = await api(
            player, 'post',
            `/api/sections/${publicSection.section.id}/notes`
        ).send({
            title: 'Unauthorized note',
            content: 'Unauthorized content'
        });

        expect(response.status).toBe(403);

        const after = await api(
            master, 'get',
            `/api/sections/${publicSection.section.id}/notes`
        );

        expect(after.status).toBe(200);
        expect(after.body).toEqual(before.body);
    });

    it.each([
        ['IT-16-151', 'npcs'],
        ['IT-16-152', 'items'],
        ['IT-16-153', 'locations']
    ])('%s: чтение доступного материала через RLS', async (id, table) => {
        const result = await queryAsUser(
            player.id,
            `SELECT id FROM ${table} WHERE id = $1`,
            [materials[table].public.id]
        );

        expect(result.rows).toHaveLength(1);
    });

    it.each([
        ['IT-16-154', 'npcs'],
        ['IT-16-155', 'items'],
        ['IT-16-156', 'locations']
    ])('%s: запрет чтения скрытого материала через RLS', async (id, table) => {
        const result = await queryAsUser(
            player.id,
            `SELECT id FROM ${table} WHERE id = $1`,
            [materials[table].hidden.id]
        );

        expect(result.rows).toEqual([]);
    });

    it.each([
        ['IT-16-157', 'npcs'],
        ['IT-16-158', 'items'],
        ['IT-16-159', 'locations']
    ])('%s: запрет чтения материала чужого мира через RLS', async (id, table) => {
        const result = await queryAsUser(
            player.id,
            `SELECT id FROM ${table} WHERE id = $1`,
            [materials[table].foreign.id]
        );

        expect(result.rows).toEqual([]);
    });

    it('IT-16-160: чтение назначенного персонажа через RLS', async () => {
        const result = await queryAsUser(
            player.id,
            'SELECT id FROM characters WHERE id = $1',
            [ownCharacter.id]
        );

        expect(result.rows).toHaveLength(1);
    });

    it('IT-16-161: запрет чтения чужого персонажа через RLS', async () => {
        const result = await queryAsUser(
            player.id,
            'SELECT id FROM characters WHERE id = $1',
            [otherCharacter.id]
        );

        expect(result.rows).toEqual([]);
    });

    it('IT-16-162: чтение доступной мастерской заметки через RLS', async () => {
        const result = await queryAsUser(
            player.id,
            'SELECT id FROM master_notes WHERE id = $1',
            [publicSection.first_note.id]
        );

        expect(result.rows).toHaveLength(1);
    });

    it('IT-16-163: запрет чтения скрытой мастерской заметки через RLS', async () => {
        const result = await queryAsUser(
            player.id,
            'SELECT id FROM master_notes WHERE id = $1',
            [privateSection.first_note.id]
        );

        expect(result.rows).toEqual([]);
    });

    it('IT-16-164: запрет чтения индивидуальной заметки другим игроком через RLS', async () => {
        const result = await queryAsUser(
            secondPlayer.id,
            'SELECT id FROM master_notes WHERE id = $1',
            [sharedSection.first_note.id]
        );

        expect(result.rows).toEqual([]);
    });

    it.each([
        ['IT-16-165', 'npcs'],
        ['IT-16-166', 'items'],
        ['IT-16-167', 'locations'],
        ['IT-16-168', 'characters'],
        ['IT-16-169', 'note_sections'],
        ['IT-16-170', 'master_notes']
    ])('%s: запрет изменения данных мастера через RLS', async (id, table) => {
        const targets = {
            npcs: materials.npcs.public.id,
            items: materials.items.public.id,
            locations: materials.locations.public.id,
            characters: ownCharacter.id,
            note_sections: publicSection.section.id,
            master_notes: publicSection.first_note.id
        };

        const targetId = targets[table];
        const field = table === 'master_notes'
            ? 'title'
            : 'name';

        const before = await queryAsUser(
            master.id,
            `SELECT * FROM ${table} WHERE id = $1`,
            [targetId]
        );

        expect(before.rows).toHaveLength(1);

        let affectedRows = 0;

        try {
            const result = await queryAsUser(
                player.id,
                `UPDATE ${table}
                 SET ${field} = $1
                 WHERE id = $2
                 RETURNING id`,
                ['Unauthorized change', targetId]
            );

            affectedRows = result.rowCount;
        } catch (err) {
            expect(err.code).toBe('42501');
        }

        expect(affectedRows).toBe(0);

        const after = await queryAsUser(
            master.id,
            `SELECT * FROM ${table} WHERE id = $1`,
            [targetId]
        );

        expect(after.rows).toEqual(before.rows);
    });

    it.each([
        ['IT-16-171', 'npcs'],
        ['IT-16-172', 'items'],
        ['IT-16-173', 'locations'],
        ['IT-16-174', 'characters'],
        ['IT-16-175', 'note_sections'],
        ['IT-16-176', 'master_notes']
    ])('%s: запрет удаления данных мастера через RLS', async (id, table) => {
        let targetId;

        if (table === 'characters') {
            const character = await prepareCharacter();

            await assignCharacter(
                master, campaign, character, player
            );

            targetId = character.id;
        } else if (table === 'note_sections' || table === 'master_notes') {
            const entry = await prepareSection();

            await setSectionVisibility(entry, true);

            targetId = table === 'note_sections'
                ? entry.section.id
                : entry.first_note.id;
        } else {
            const material = await prepareMaterial(table);

            await setMaterialVisibility(
                table, material, true
            );

            targetId = material.id;
        }

        const before = await queryAsUser(
            master.id,
            `SELECT * FROM ${table} WHERE id = $1`,
            [targetId]
        );

        expect(before.rows).toHaveLength(1);

        let affectedRows = 0;

        try {
            const result = await queryAsUser(
                player.id,
                `DELETE FROM ${table}
                 WHERE id = $1
                 RETURNING id`,
                [targetId]
            );

            affectedRows = result.rowCount;
        } catch (err) {
            expect(err.code).toBe('42501');
        }

        expect(affectedRows).toBe(0);

        const after = await queryAsUser(
            master.id,
            `SELECT * FROM ${table} WHERE id = $1`,
            [targetId]
        );

        expect(after.rows).toEqual(before.rows);
    });

    it('IT-16-177: прекращение доступа к назначенному персонажу после отзыва участия', async () => {
        await setParticipantStatus(
            master, campaign, player, 'rejected'
        );

        try {
            const result = await queryAsUser(
                player.id,
                'SELECT id FROM characters WHERE id = $1',
                [ownCharacter.id]
            );

            expect(result.rows).toEqual([]);
        } finally {
            await setParticipantStatus(
                master, campaign, player, 'approved'
            );
        }
    });

    it.each([
        ['IT-16-178', 'npcs'],
        ['IT-16-179', 'items'],
        ['IT-16-180', 'locations']
    ])('%s: прекращение доступа к материалу выбранной кампании через RLS', async (id, table) => {
        await setParticipantStatus(
            master, campaign, player, 'rejected'
        );

        try {
            const result = await queryAsUser(
                player.id,
                `SELECT id FROM ${table} WHERE id = $1`,
                [materials[table].selected.id]
            );

            expect(result.rows).toEqual([]);
        } finally {
            await setParticipantStatus(
                master, campaign, player, 'approved'
            );
        }
    });

    it('IT-16-181: прекращение доступа к мастерской заметке через RLS', async () => {
        await setParticipantStatus(
            master, campaign, player, 'rejected'
        );

        try {
            const result = await queryAsUser(
                player.id,
                'SELECT id FROM master_notes WHERE id = $1',
                [publicSection.first_note.id]
            );

            expect(result.rows).toEqual([]);
        } finally {
            await setParticipantStatus(
                master, campaign, player, 'approved'
            );
        }
    });

    it('IT-16-182: прекращение индивидуального доступа через RLS', async () => {
        await setSectionVisibility(
            sharedSection, false
        );

        try {
            const result = await queryAsUser(
                player.id,
                'SELECT id FROM master_notes WHERE id = $1',
                [sharedSection.first_note.id]
            );

            expect(result.rows).toEqual([]);
        } finally {
            await setSectionVisibility(
                sharedSection, false, [player.id]
            );
        }
    });

    it('IT-16-183: сохранение доступа к общим материалам при наличии другой одобренной кампании', async () => {
        await setParticipantStatus(
            master, campaign, player, 'rejected'
        );

        try {
            for (const table of ['npcs', 'items', 'locations']) {
                const result = await queryAsUser(
                    player.id,
                    `SELECT id FROM ${table} WHERE id = $1`,
                    [materials[table].public.id]
                );

                expect(result.rows).toHaveLength(1);
            }
        } finally {
            await setParticipantStatus(
                master, campaign, player, 'approved'
            );
        }
    });

    it('IT-16-184: восстановление доступа после повторного одобрения', async () => {
        const character = await queryAsUser(
            player.id,
            'SELECT id FROM characters WHERE id = $1',
            [ownCharacter.id]
        );

        expect(character.rows).toHaveLength(1);

        const note = await queryAsUser(
            player.id,
            'SELECT id FROM master_notes WHERE id = $1',
            [publicSection.first_note.id]
        );

        expect(note.rows).toHaveLength(1);

        for (const table of ['npcs', 'items', 'locations']) {
            const result = await queryAsUser(
                player.id,
                `SELECT id FROM ${table} WHERE id = $1`,
                [materials[table].selected.id]
            );

            expect(result.rows).toHaveLength(1);
        }
    });
});
