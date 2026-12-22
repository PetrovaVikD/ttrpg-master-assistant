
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
let foreignCampaign;
let emptyCampaign;

let gameSystemId;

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
    const response = await api(owner, 'post', '/api/worlds').send({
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
    const response = await api(owner, 'post', '/api/campaigns').send({
        world_id: targetWorld.id,
        name: `Test campaign ${randomUUID()}`
    });

    expect(response.status).toBe(201);

    return response.body;
}

async function prepareParticipant(user, targetCampaign, status) {
    const joined = await api(
        user, 'post', '/api/campaigns/join'
    ).send({
        access_code: targetCampaign.access_code
    });

    expect(joined.status).toBe(200);

    if (status !== 'pending') {
        const response = await api(
            master,
            'put',
            `/api/campaigns/${targetCampaign.id}/participants/${user.id}`
        ).send({ status });

        expect(response.status).toBe(200);
    }
}

function sectionData(overrides = {}) {
    return {
        name: `Test section ${randomUUID()}`,
        content: 'Содержимое первой заметки',
        tags: ['Сюжет', 'Квест'],
        ...overrides
    };
}

function createSection(user, campaignId, data) {
    return api(user, 'post',
        `/api/campaigns/${campaignId}/sections`
    ).send(data);
}

async function prepareSection(
    owner = master,
    targetCampaign = campaign,
    overrides = {}
) {
    const response = await createSection(
        owner,
        targetCampaign.id,
        sectionData(overrides)
    );

    expect(
        response.status,
        JSON.stringify(response.body)
    ).toBe(201);

    return response.body;
}

function getSections(user, campaignId) {
    return api(user, 'get',
        `/api/campaigns/${campaignId}/sections`
    );
}

function getSection(user, id) {
    return api(user, 'get', `/api/sections/${id}`);
}

function getSectionNotes(user, id) {
    return api(user, 'get', `/api/sections/${id}/notes`);
}

function updateSection(user, id, data) {
    return api(user, 'put',
        `/api/sections/${id}`
    ).send(data);
}

function deleteSection(user, id) {
    return api(user, 'delete', `/api/sections/${id}`);
}

function setVisibility(user, id, data) {
    return api(user, 'patch',
        `/api/sections/${id}/visibility`
    ).send(data);
}

async function getSavedSection(id, owner = master) {
    const response = await getSection(owner, id);
    expect(response.status).toBe(200);

    return response.body;
}

// Получение настроек видимости раздела
async function getVisibility(id, owner = master) {
    const section = await getSavedSection(id, owner);

    const result = await queryAsUser(
        owner.id,
        `SELECT user_id FROM shared_section_access
         WHERE section_id = $1
         ORDER BY user_id`,
        [id]
    );

    return {
        visibility: section.visibility,
        user_ids: result.rows.map(row => row.user_id)
    };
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

    await prepareParticipant(player, campaign, 'approved');
    await prepareParticipant(secondPlayer, campaign, 'approved');
    await prepareParticipant(pendingPlayer, campaign, 'pending');
    await prepareParticipant(rejectedPlayer, campaign, 'rejected');

    await prepareParticipant(outsider, secondCampaign, 'approved');
});

afterAll(async () => {
    try {
        const db = await pool.query(
            'SELECT current_database() AS name'
        );

        expect(db.rows[0].name).toBe('ttrpg_test');

        for (const entry of worlds) {
            const response = await api(
                entry.owner,
                'delete',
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

describe('IT-13 — Разделы заметок', () => {

    it('IT-13-01: создание раздела со всеми полями', async () => {
        const data = sectionData();

        const response = await createSection(
            master, campaign.id, data
        );

        expect(response.status).toBe(201);

        expect(response.body.section).toMatchObject({
            campaign_id: campaign.id,
            name: data.name,
            tags: data.tags,
            visibility: 'private'
        });

        expect(
            await getSavedSection(response.body.section.id)
        ).toEqual(response.body.section);
    });

    it('IT-13-02: автоматическое создание первой подзаметки', async () => {
        const data = sectionData();

        const response = await createSection(
            master, campaign.id, data
        );

        expect(response.status).toBe(201);

        const { section, first_note } = response.body;

        expect(first_note).toMatchObject({
            section_id: section.id,
            title: data.name,
            content: { text: data.content }
        });

        const notes = await getSectionNotes(master, section.id);

        expect(notes.status).toBe(200);
        expect(notes.body).toEqual([first_note]);
    });

    it('IT-13-03: создание раздела с минимальным набором полей', async () => {
        const response = await createSection(master, campaign.id, {
            name: 'Minimal section'
        });

        expect(response.status).toBe(201);

        expect(response.body.section).toMatchObject({
            name: 'Minimal section',
            tags: [],
            visibility: 'private'
        });

        expect(response.body.first_note.content).toEqual({
            text: ''
        });
    });

    it('IT-13-04: создание раздела без имени', async () => {
        const response = await createSection(master, campaign.id, {
            content: 'Test content'
        });

        expect(response.status).toBe(400);
    });

    it('IT-13-05: создание раздела с пустым именем', async () => {
        const response = await createSection(master, campaign.id,
            sectionData({ name: '' })
        );

        expect(response.status).toBe(400);
    });

    it('IT-13-06: создание раздела в чужой кампании', async () => {
        const response = await createSection(
            master, foreignCampaign.id, sectionData()
        );

        expectDenied(response);
    });

    it('IT-13-07: создание раздела игроком', async () => {
        const response = await createSection(
            player, campaign.id, sectionData()
        );

        expect(response.status).toBe(403);
    });

    it('IT-13-08: создание раздела без авторизации', async () => {
        const response = await createSection(
            null, campaign.id, sectionData()
        );

        expect(response.status).toBe(401);
    });

    it('IT-13-09: автоматическое увеличение sort_order', async () => {
        const first = await prepareSection();
        const second = await prepareSection();

        expect(second.section.sort_order)
            .toBe(first.section.sort_order + 1);
    });

    it('IT-13-10: сохранение тегов в JSONB', async () => {
        const tags = ['НПС', 'Сюжет', 'Важное'];

        const { section } = await prepareSection(
            master, campaign, { tags }
        );

        expect(section.tags).toEqual(tags);

        const saved = await getSavedSection(section.id);

        expect(saved.tags).toEqual(tags);
    });

    it('IT-13-11: получение списка разделов кампании', async () => {
        const { section } = await prepareSection();

        const response = await getSections(master, campaign.id);

        expect(response.status).toBe(200);

        expect(
            response.body.map(x => x.id)
        ).toContain(section.id);
    });

    it('IT-13-12: получение пустого списка разделов', async () => {
        const response = await getSections(
            master, emptyCampaign.id
        );

        expect(response.status).toBe(200);
        expect(response.body).toEqual([]);
    });

    it('IT-13-13: изоляция разделов разных кампаний одного мастера', async () => {
        const own = await prepareSection();

        const another = await prepareSection(
            master, secondCampaign
        );

        const response = await getSections(master, campaign.id);

        expect(response.status).toBe(200);

        const ids = response.body.map(x => x.id);

        expect(ids).toContain(own.section.id);
        expect(ids).not.toContain(another.section.id);
    });

    it('IT-13-14: изоляция разделов разных мастеров', async () => {
        const foreign = await prepareSection(
            otherMaster, foreignCampaign
        );

        const response = await getSections(master, campaign.id);

        expect(response.status).toBe(200);

        expect(
            response.body.map(x => x.id)
        ).not.toContain(foreign.section.id);
    });

    it('IT-13-15: получение списка чужой кампании', async () => {
        const response = await getSections(
            master, foreignCampaign.id
        );

        expect(response.status).toBe(200);
        expect(response.body).toEqual([]);
    });

    it('IT-13-16: сортировка разделов', async () => {
        await prepareSection();
        await prepareSection();

        const response = await getSections(master, campaign.id);

        expect(response.status).toBe(200);

        const orders = response.body.map(x => x.sort_order);

        expect(orders).toEqual(
            [...orders].sort((a, b) => a - b)
        );
    });

    it('IT-13-17: получение данных первой подзаметки в списке', async () => {
        const { section, first_note } = await prepareSection();

        const response = await getSections(master, campaign.id);

        expect(response.status).toBe(200);

        const saved = response.body.find(x => x.id === section.id);

        expect(saved).toBeDefined();
        expect(Number(saved.notes_count)).toBe(1);
        expect(saved.first_note_id).toBe(first_note.id);
        expect(saved.first_note_content).toBe(first_note.content.text);
        expect(saved.first_note_tags).toEqual(section.tags);
        expect(saved.visible_user_ids).toEqual([]);
    });

    it('IT-13-18: получение раздела по ID', async () => {
        const { section } = await prepareSection();

        expect(await getSavedSection(section.id)).toEqual(section);
    });

    it('IT-13-19: получение чужого раздела', async () => {
        const { section } = await prepareSection(
            otherMaster, foreignCampaign
        );

        const response = await getSection(master, section.id);

        expect(response.status).toBe(404);
    });

    it('IT-13-20: получение несуществующего раздела', async () => {
        const response = await getSection(master, -1);

        expect(response.status).toBe(404);
    });

    it('IT-13-21: получение списка разделов игроком', async () => {
        const response = await getSections(player, campaign.id);

        expect(response.status).toBe(403);
    });

    it('IT-13-22: получение раздела игроком', async () => {
        const { section } = await prepareSection();

        const response = await getSection(player, section.id);

        expect(response.status).toBe(403);
    });

    it('IT-13-23: получение списка без авторизации', async () => {
        const response = await getSections(null, campaign.id);

        expect(response.status).toBe(401);
    });

    it('IT-13-24: обновление имени и тегов раздела', async () => {
        const { section } = await prepareSection();

        const changes = {
            name: 'Updated section',
            tags: ['Новый тег']
        };

        const response = await updateSection(
            master, section.id, changes
        );

        expect(response.status).toBe(200);
        expect(response.body).toMatchObject(changes);

        expect(await getSavedSection(section.id))
            .toMatchObject(changes);
    });

    it('IT-13-25: сохранение тегов при обновлении имени', async () => {
        const { section } = await prepareSection();

        const response = await updateSection(master, section.id, {
            name: 'Renamed section'
        });

        expect(response.status).toBe(200);
        expect(response.body.tags).toEqual(section.tags);
    });

    it('IT-13-26: очистка списка тегов', async () => {
        const { section } = await prepareSection();

        const response = await updateSection(master, section.id, {
            name: section.name,
            tags: []
        });

        expect(response.status).toBe(200);
        expect(response.body.tags).toEqual([]);
    });

    it('IT-13-27: обновление без имени', async () => {
        const { section } = await prepareSection();

        const response = await updateSection(master, section.id, {
            tags: ['Новый тег']
        });

        expect(response.status).toBe(400);
        expect(await getSavedSection(section.id)).toEqual(section);
    });

    it('IT-13-28: обновление чужого раздела', async () => {
        const { section } = await prepareSection(
            otherMaster, foreignCampaign
        );

        const response = await updateSection(master, section.id, {
            name: 'Unauthorized change'
        });

        expectDenied(response);

        expect(await getSavedSection(section.id, otherMaster))
            .toEqual(section);
    });

    it('IT-13-29: обновление раздела игроком', async () => {
        const { section } = await prepareSection();

        const response = await updateSection(player, section.id, {
            name: 'Unauthorized change'
        });

        expect(response.status).toBe(403);
        expect(await getSavedSection(section.id)).toEqual(section);
    });

    it('IT-13-30: обновление без авторизации', async () => {
        const { section } = await prepareSection();

        const response = await updateSection(null, section.id, {
            name: 'Unauthorized change'
        });

        expect(response.status).toBe(401);
    });

    it('IT-13-31: сохранение подзаметок при обновлении раздела', async () => {
        const { section, first_note } = await prepareSection();

        const response = await updateSection(master, section.id, {
            name: 'Renamed section'
        });

        expect(response.status).toBe(200);

        const notes = await getSectionNotes(master, section.id);

        expect(notes.status).toBe(200);
        expect(notes.body).toEqual([first_note]);
    });

    it('IT-13-32: удаление раздела', async () => {
        const { section } = await prepareSection();

        const response = await deleteSection(master, section.id);

        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);

        expect(
            (await getSection(master, section.id)).status
        ).toBe(404);
    });

    it('IT-13-33: удаление раздела вместе с подзаметками', async () => {
        const { section } = await prepareSection();

        const added = await api(
            master, 'post',
            `/api/sections/${section.id}/notes`
        ).send({
            title: 'Second note',
            content: 'Test content'
        });

        expect(added.status).toBe(201);

        const before = await getSectionNotes(master, section.id);

        expect(before.status).toBe(200);
        expect(before.body).toHaveLength(2);

        const response = await deleteSection(master, section.id);

        expect(response.status).toBe(200);

        const result = await queryAsUser(
            master.id,
            `SELECT id FROM master_notes WHERE section_id = $1`,
            [section.id]
        );

        expect(result.rows).toHaveLength(0);
    });

    it('IT-13-34: повторное удаление раздела', async () => {
        const { section } = await prepareSection();

        const first = await deleteSection(master, section.id);
        expect(first.status).toBe(200);

        const second = await deleteSection(master, section.id);
        expect(second.status).toBe(404);
    });

    it('IT-13-35: удаление чужого раздела', async () => {
        const { section, first_note } = await prepareSection(
            otherMaster, foreignCampaign
        );

        const response = await deleteSection(master, section.id);

        expectDenied(response);

        expect(await getSavedSection(section.id, otherMaster))
            .toEqual(section);

        const notes = await getSectionNotes(otherMaster, section.id);

        expect(notes.status).toBe(200);
        expect(notes.body).toEqual([first_note]);
    });

    it('IT-13-36: удаление раздела игроком', async () => {
        const { section } = await prepareSection();

        const response = await deleteSection(player, section.id);

        expect(response.status).toBe(403);
        expect(await getSavedSection(section.id)).toEqual(section);
    });

    it('IT-13-37: удаление раздела без авторизации', async () => {
        const { section } = await prepareSection();

        const response = await deleteSection(null, section.id);

        expect(response.status).toBe(401);
    });

    it('IT-13-38: предоставление доступа всем игрокам', async () => {
        const { section } = await prepareSection();

        const response = await setVisibility(master, section.id, {
            visible_to_all: true,
            user_ids: []
        });

        expect(response.status).toBe(200);

        expect(await getVisibility(section.id)).toEqual({
            visibility: 'all_players',
            user_ids: []
        });
    });

    it('IT-13-39: предоставление доступа одному игроку', async () => {
        const { section } = await prepareSection();

        const response = await setVisibility(master, section.id, {
            visible_to_all: false,
            user_ids: [player.id]
        });

        expect(response.status).toBe(200);

        expect(await getVisibility(section.id)).toEqual({
            visibility: 'private',
            user_ids: [player.id]
        });
    });

    it('IT-13-40: предоставление доступа нескольким игрокам', async () => {
        const { section } = await prepareSection();

        const response = await setVisibility(master, section.id, {
            visible_to_all: false,
            user_ids: [player.id, secondPlayer.id]
        });

        expect(response.status).toBe(200);

        expect(await getVisibility(section.id)).toEqual({
            visibility: 'private',
            user_ids: [player.id, secondPlayer.id].sort((a, b) => a - b)
        });
    });

    it('IT-13-41: отзыв индивидуального доступа', async () => {
        const { section } = await prepareSection();

        const first = await setVisibility(master, section.id, {
            visible_to_all: false,
            user_ids: [player.id]
        });

        expect(first.status).toBe(200);

        const second = await setVisibility(master, section.id, {
            visible_to_all: false,
            user_ids: []
        });

        expect(second.status).toBe(200);

        expect(await getVisibility(section.id)).toEqual({
            visibility: 'private',
            user_ids: []
        });
    });

    it('IT-13-42: общий доступ удаляет индивидуальные настройки', async () => {
        const { section } = await prepareSection();

        const first = await setVisibility(master, section.id, {
            visible_to_all: false,
            user_ids: [player.id]
        });

        expect(first.status).toBe(200);

        const second = await setVisibility(master, section.id, {
            visible_to_all: true,
            user_ids: []
        });

        expect(second.status).toBe(200);

        expect(await getVisibility(section.id)).toEqual({
            visibility: 'all_players',
            user_ids: []
        });
    });

    it('IT-13-43: изменение видимости чужого раздела', async () => {
        const { section } = await prepareSection(
            otherMaster, foreignCampaign
        );

        const before = await getVisibility(section.id, otherMaster);

        const response = await setVisibility(master, section.id, {
            visible_to_all: true,
            user_ids: []
        });

        expectDenied(response);

        expect(await getVisibility(section.id, otherMaster))
            .toEqual(before);
    });

    it('IT-13-44: изменение видимости игроком', async () => {
        const { section } = await prepareSection();

        const before = await getVisibility(section.id);

        const response = await setVisibility(player, section.id, {
            visible_to_all: true,
            user_ids: []
        });

        expect(response.status).toBe(403);
        expect(await getVisibility(section.id)).toEqual(before);
    });

    it('IT-13-45: изменение видимости без авторизации', async () => {
        const { section } = await prepareSection();

        const response = await setVisibility(null, section.id, {
            visible_to_all: true,
            user_ids: []
        });

        expect(response.status).toBe(401);
    });

    it('IT-13-46: изменение видимости несуществующего раздела', async () => {
        const response = await setVisibility(master, -1, {
            visible_to_all: true,
            user_ids: []
        });

        expect(response.status).toBe(404);
    });

    it('IT-13-47: запрет доступа игроку с ожидающей заявкой', async () => {
        const { section } = await prepareSection();

        const before = await getVisibility(section.id);

        const response = await setVisibility(master, section.id, {
            visible_to_all: false,
            user_ids: [pendingPlayer.id]
        });

        expect(response.status).toBe(400);
        expect(await getVisibility(section.id)).toEqual(before);
    });

    it('IT-13-48: запрет доступа игроку с отклонённой заявкой', async () => {
        const { section } = await prepareSection();

        const before = await getVisibility(section.id);

        const response = await setVisibility(master, section.id, {
            visible_to_all: false,
            user_ids: [rejectedPlayer.id]
        });

        expect(response.status).toBe(400);
        expect(await getVisibility(section.id)).toEqual(before);
    });

    it('IT-13-49: запрет доступа игроку другой кампании', async () => {
        const { section } = await prepareSection();

        const before = await getVisibility(section.id);

        const response = await setVisibility(master, section.id, {
            visible_to_all: false,
            user_ids: [outsider.id]
        });

        expect(response.status).toBe(400);
        expect(await getVisibility(section.id)).toEqual(before);
    });

    it('IT-13-50: запрет назначения индивидуального доступа мастеру', async () => {
        const { section } = await prepareSection();

        const response = await setVisibility(master, section.id, {
            visible_to_all: false,
            user_ids: [otherMaster.id]
        });

        expect(response.status).toBe(400);

        expect(await getVisibility(section.id)).toEqual({
            visibility: 'private',
            user_ids: []
        });
    });

    it('IT-13-51: несуществующий пользователь', async () => {
        const { section } = await prepareSection();

        const response = await setVisibility(master, section.id, {
            visible_to_all: false,
            user_ids: [-1]
        });

        expect(response.status).toBe(400);
    });

    it('IT-13-52: повторяющиеся идентификаторы игроков', async () => {
        const { section } = await prepareSection();

        const response = await setVisibility(master, section.id, {
            visible_to_all: false,
            user_ids: [player.id, player.id]
        });

        expect(response.status).toBe(200);

        expect(await getVisibility(section.id)).toEqual({
            visibility: 'private',
            user_ids: [player.id]
        });
    });

    it('IT-13-53: получение списка игроков с индивидуальным доступом', async () => {
        const { section } = await prepareSection();

        const visibility = await setVisibility(master, section.id, {
            visible_to_all: false,
            user_ids: [player.id, secondPlayer.id]
        });

        expect(visibility.status).toBe(200);

        const response = await getSections(master, campaign.id);

        expect(response.status).toBe(200);

        const saved = response.body.filter(x => x.id === section.id);

        expect(saved).toHaveLength(1);

        expect(
            [...saved[0].visible_user_ids].sort((a, b) => a - b)
        ).toEqual(
            [player.id, secondPlayer.id].sort((a, b) => a - b)
        );

        expect(Number(saved[0].notes_count)).toBe(1);
    });

    it('IT-13-54: удаление индивидуальных доступов вместе с разделом', async () => {
        const { section } = await prepareSection();

        const visibility = await setVisibility(master, section.id, {
            visible_to_all: false,
            user_ids: [player.id]
        });

        expect(visibility.status).toBe(200);

        const response = await deleteSection(master, section.id);

        expect(response.status).toBe(200);

        const result = await queryAsUser(
            master.id,
            `SELECT user_id FROM shared_section_access
             WHERE section_id = $1`,
            [section.id]
        );

        expect(result.rows).toHaveLength(0);
    });

    it('IT-13-55: имя раздела длиной 100 символов', async () => {
        const name = 'A'.repeat(100);

        const { section } = await prepareSection(
            master, campaign, { name }
        );

        expect(section.name).toBe(name);
    });

    it('IT-13-56: имя раздела длиной 101 символ', async () => {
        const response = await createSection(master, campaign.id,
            sectionData({ name: 'A'.repeat(101) })
        );

        expect(response.status).toBe(400);
    });

    it('IT-13-57: имя раздела состоит из пробелов', async () => {
        const response = await createSection(master, campaign.id,
            sectionData({ name: '   ' })
        );

        expect(response.status).toBe(400);
    });

    it('IT-13-58: теги не являются массивом', async () => {
        const response = await createSection(master, campaign.id,
            sectionData({ tags: 'Сюжет' })
        );

        expect(response.status).toBe(400);
    });

    it('IT-13-59: некорректный идентификатор игрока', async () => {
        const { section } = await prepareSection();

        const response = await setVisibility(master, section.id, {
            visible_to_all: false,
            user_ids: [`${player.id}abc`]
        });

        expect(response.status).toBe(400);

        expect(await getVisibility(section.id)).toEqual({
            visibility: 'private',
            user_ids: []
        });
    });

    it('IT-13-60: некорректное значение общей видимости', async () => {
        const { section } = await prepareSection();

        const response = await setVisibility(master, section.id, {
            visible_to_all: 'false',
            user_ids: []
        });

        expect(response.status).toBe(400);

        expect(await getVisibility(section.id)).toEqual({
            visibility: 'private',
            user_ids: []
        });
    });
});


describe('IT-13 — Дополнительные проверки', () => {

    it.each([
        ['IT-13-61', 123],
        ['IT-13-62', true],
        ['IT-13-63', null],
        ['IT-13-64', ['Section']],
        ['IT-13-65', {}]
    ])('%s: некорректный тип имени', async (id, name) => {
        const response = await createSection(
            master, campaign.id,
            sectionData({ name })
        );

        expect(response.status).toBe(400);
    });

    it('IT-13-66: имя длиной один символ', async () => {
        const { section } = await prepareSection(
            master, campaign, { name: 'A' }
        );

        expect(section.name).toBe('A');
    });

    it('IT-13-67: удаление пробелов по краям имени', async () => {
        const { section, first_note } = await prepareSection(
            master, campaign, { name: '  Test section  ' }
        );

        expect(section.name).toBe('Test section');
        expect(first_note.title).toBe('Test section');
    });

    it('IT-13-68: обновление имени до 100 символов', async () => {
        const { section } = await prepareSection();
        const name = 'Я'.repeat(100);

        const response = await updateSection(master, section.id, {
            name
        });

        expect(response.status).toBe(200);
        expect(response.body.name).toBe(name);
    });

    it.each([
        ['IT-13-69', 'Я'.repeat(101)],
        ['IT-13-70', '   '],
        ['IT-13-71', ''],
        ['IT-13-72', 123],
        ['IT-13-73', null]
    ])('%s: некорректное имя при обновлении', async (id, name) => {
        const { section } = await prepareSection();

        const response = await updateSection(master, section.id, {
            name
        });

        expect(response.status).toBe(400);
        expect(await getSavedSection(section.id)).toEqual(section);
    });

    it.each([
        ['IT-13-74', null],
        ['IT-13-75', {}],
        ['IT-13-76', 123],
        ['IT-13-77', true],
        ['IT-13-78', [123]],
        ['IT-13-79', ['Сюжет', null]],
        ['IT-13-80', [['Сюжет']]],
        ['IT-13-81', [{ name: 'Сюжет' }]]
    ])('%s: некорректные теги при создании', async (id, tags) => {
        const response = await createSection(
            master, campaign.id,
            sectionData({ tags })
        );

        expect(response.status).toBe(400);
    });

    it.each([
        ['IT-13-82', 'Сюжет'],
        ['IT-13-83', null],
        ['IT-13-84', [123]],
        ['IT-13-85', ['Сюжет', false]]
    ])('%s: некорректные теги при обновлении', async (id, tags) => {
        const { section } = await prepareSection();

        const response = await updateSection(master, section.id, {
            name: 'Changed name',
            tags
        });

        expect(response.status).toBe(400);
        expect(await getSavedSection(section.id)).toEqual(section);
    });

    it('IT-13-86: создание раздела с пустым массивом тегов', async () => {
        const { section } = await prepareSection(
            master, campaign, { tags: [] }
        );

        expect(section.tags).toEqual([]);
    });

    it('IT-13-87: сохранение специальных символов в тегах', async () => {
        const tags = [
            'Квест №1',
            'НПС: "Маг"',
            'Мир, история',
            'Тег с пробелами'
        ];

        const { section } = await prepareSection(
            master, campaign, { tags }
        );

        expect(section.tags).toEqual(tags);
        expect((await getSavedSection(section.id)).tags)
            .toEqual(tags);
    });

    it.each([
        ['IT-13-88', 'true'],
        ['IT-13-89', 1],
        ['IT-13-90', 0],
        ['IT-13-91', null],
        ['IT-13-92', undefined]
    ])('%s: некорректная общая видимость', async (id, value) => {
        const { section } = await prepareSection();
        const before = await getVisibility(section.id);

        const response = await setVisibility(master, section.id, {
            visible_to_all: value,
            user_ids: []
        });

        expect(response.status).toBe(400);
        expect(await getVisibility(section.id)).toEqual(before);
    });

    it.each([
        ['IT-13-93', null],
        ['IT-13-94', undefined],
        ['IT-13-95', '1'],
        ['IT-13-96', 1],
        ['IT-13-97', {}]
    ])('%s: список пользователей не является массивом', async (id, value) => {
        const { section } = await prepareSection();
        const before = await getVisibility(section.id);

        const response = await setVisibility(master, section.id, {
            visible_to_all: false,
            user_ids: value
        });

        expect(response.status).toBe(400);
        expect(await getVisibility(section.id)).toEqual(before);
    });

    it.each([
        ['IT-13-98', 0],
        ['IT-13-99', -1],
        ['IT-13-100', 1.5],
        ['IT-13-101', true],
        ['IT-13-102', null],
        ['IT-13-103', [1]],
        ['IT-13-104', {}],
        ['IT-13-105', 2147483648],
        ['IT-13-106', 'abc'],
        ['IT-13-107', '']
    ])('%s: некорректный ID пользователя', async (id, userId) => {
        const { section } = await prepareSection();
        const before = await getVisibility(section.id);

        const response = await setVisibility(master, section.id, {
            visible_to_all: false,
            user_ids: [userId]
        });

        expect(response.status).toBe(400);
        expect(await getVisibility(section.id)).toEqual(before);
    });

    it('IT-13-108: строковый идентификатор пользователя', async () => {
        const { section } = await prepareSection();

        const response = await setVisibility(master, section.id, {
            visible_to_all: false,
            user_ids: [String(player.id)]
        });

        expect(response.status).toBe(200);

        expect(await getVisibility(section.id)).toEqual({
            visibility: 'private',
            user_ids: [player.id]
        });
    });

    it('IT-13-109: одинаковые числовой и строковый ID пользователя', async () => {
        const { section } = await prepareSection();

        const response = await setVisibility(master, section.id, {
            visible_to_all: false,
            user_ids: [player.id, String(player.id)]
        });

        expect(response.status).toBe(200);

        expect(await getVisibility(section.id)).toEqual({
            visibility: 'private',
            user_ids: [player.id]
        });
    });

    it('IT-13-110: сохранение доступа при выборе игрока другой кампании', async () => {
        const { section } = await prepareSection();

        const initial = await setVisibility(master, section.id, {
            visible_to_all: false,
            user_ids: [player.id]
        });

        expect(initial.status).toBe(200);

        const before = await getVisibility(section.id);

        const response = await setVisibility(master, section.id, {
            visible_to_all: false,
            user_ids: [secondPlayer.id, outsider.id]
        });

        expect(response.status).toBe(400);
        expect(await getVisibility(section.id)).toEqual(before);
    });

    it('IT-13-111: сохранение доступа при выборе неодобренного игрока', async () => {
        const { section } = await prepareSection();

        const initial = await setVisibility(master, section.id, {
            visible_to_all: false,
            user_ids: [player.id]
        });

        expect(initial.status).toBe(200);

        const before = await getVisibility(section.id);

        const response = await setVisibility(master, section.id, {
            visible_to_all: false,
            user_ids: [secondPlayer.id, pendingPlayer.id]
        });

        expect(response.status).toBe(400);
        expect(await getVisibility(section.id)).toEqual(before);
    });

    it('IT-13-112: сохранение общей видимости при некорректном выборе', async () => {
        const { section } = await prepareSection();

        const initial = await setVisibility(master, section.id, {
            visible_to_all: true,
            user_ids: []
        });

        expect(initial.status).toBe(200);

        const before = await getVisibility(section.id);

        const response = await setVisibility(master, section.id, {
            visible_to_all: false,
            user_ids: [outsider.id]
        });

        expect(response.status).toBe(400);
        expect(await getVisibility(section.id)).toEqual(before);
    });

    it('IT-13-113: повторное назначение одинакового доступа', async () => {
        const { section } = await prepareSection();

        const data = {
            visible_to_all: false,
            user_ids: [player.id, secondPlayer.id]
        };

        const first = await setVisibility(master, section.id, data);
        expect(first.status).toBe(200);

        const before = await getVisibility(section.id);

        const second = await setVisibility(master, section.id, data);
        expect(second.status).toBe(200);

        expect(await getVisibility(section.id)).toEqual(before);
    });

    it('IT-13-114: замена списка игроков с индивидуальным доступом', async () => {
        const { section } = await prepareSection();

        const first = await setVisibility(master, section.id, {
            visible_to_all: false,
            user_ids: [player.id]
        });

        expect(first.status).toBe(200);

        const second = await setVisibility(master, section.id, {
            visible_to_all: false,
            user_ids: [secondPlayer.id]
        });

        expect(second.status).toBe(200);

        expect(await getVisibility(section.id)).toEqual({
            visibility: 'private',
            user_ids: [secondPlayer.id]
        });
    });

    it('IT-13-115: сохранение доступа при переименовании раздела', async () => {
        const { section } = await prepareSection();

        const visibility = await setVisibility(master, section.id, {
            visible_to_all: false,
            user_ids: [player.id]
        });

        expect(visibility.status).toBe(200);

        const before = await getVisibility(section.id);

        const response = await updateSection(master, section.id, {
            name: 'Renamed section',
            tags: ['Updated']
        });

        expect(response.status).toBe(200);
        expect(await getVisibility(section.id)).toEqual(before);
    });

    it('IT-13-116: изменение видимости не изменяет содержимое подзаметок', async () => {
        const { section, first_note } = await prepareSection();

        const response = await setVisibility(master, section.id, {
            visible_to_all: true,
            user_ids: []
        });

        expect(response.status).toBe(200);

        const notes = await getSectionNotes(master, section.id);

        expect(notes.status).toBe(200);
        expect(notes.body).toEqual([first_note]);
    });

    it('IT-13-117: запрет изменения принадлежности раздела кампании', async () => {
        const { section } = await prepareSection();

        const response = await updateSection(master, section.id, {
            name: section.name,
            campaign_id: secondCampaign.id
        });

        expect(response.status).toBe(200);
        expect(response.body.campaign_id).toBe(campaign.id);

        const saved = await getSavedSection(section.id);
        expect(saved.campaign_id).toBe(campaign.id);
    });

    it('IT-13-118: запрет установки видимости через обновление раздела', async () => {
        const { section } = await prepareSection();

        const response = await updateSection(master, section.id, {
            name: section.name,
            visibility: 'all_players'
        });

        expect(response.status).toBe(200);

        expect(await getVisibility(section.id)).toEqual({
            visibility: 'private',
            user_ids: []
        });
    });

    it('IT-13-119: приватная видимость нового раздела независимо от тела запроса', async () => {
        const { section } = await prepareSection(
            master, campaign, {
            visibility: 'all_players'
        }
        );

        expect(section.visibility).toBe('private');
    });

    it('IT-13-120: отклонённое создание не оставляет лишних разделов', async () => {
        const before = await getSections(master, campaign.id);

        expect(before.status).toBe(200);

        const response = await createSection(
            master, campaign.id,
            sectionData({ tags: [123] })
        );

        expect(response.status).toBe(400);

        const after = await getSections(master, campaign.id);

        expect(after.status).toBe(200);
        expect(after.body).toEqual(before.body);
    });
});
