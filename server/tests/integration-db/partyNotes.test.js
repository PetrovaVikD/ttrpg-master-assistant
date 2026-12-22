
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
import pool from '../../src/db.js';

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
        const updated = await api(
            owner, 'put',
            `/api/campaigns/${targetCampaign.id}/participants/${user.id}`
        ).send({ status });

        expect(updated.status).toBe(200);
    }
}

function playerUrl(campaignId, path) {
    return `/api/player/campaigns/${campaignId}/${path}`;
}

function sectionData(overrides = {}) {
    return {
        name: `Test section ${randomUUID()}`,
        sort_order: 0,
        ...overrides
    };
}

function noteData(overrides = {}) {
    return {
        title: `Test note ${randomUUID()}`,
        content: 'Содержимое заметки',
        ...overrides
    };
}

function createSection(user, campaignId, data) {
    return api(
        user, 'post',
        playerUrl(campaignId, 'party-note-sections')
    ).send(data);
}

function getSections(user, campaignId) {
    return api(
        user, 'get',
        playerUrl(campaignId, 'party-note-sections')
    );
}

async function prepareSection(
    user = player,
    targetCampaign = campaign,
    overrides = {}
) {
    const response = await createSection(
        user, targetCampaign.id,
        sectionData(overrides)
    );

    expect(
        response.status,
        JSON.stringify(response.body)
    ).toBe(201);

    return response.body;
}

function createNote(user, campaignId, data) {
    return api(
        user, 'post',
        playerUrl(campaignId, 'party-notes')
    ).send(data);
}

function createNoteInSection(user, campaignId, data) {
    return api(
        user, 'post',
        playerUrl(campaignId, 'notes')
    ).send(data);
}

async function prepareNote(
    user = player,
    targetCampaign = campaign,
    overrides = {}
) {
    const response = await createNote(
        user, targetCampaign.id,
        noteData(overrides)
    );

    expect(
        response.status,
        JSON.stringify(response.body)
    ).toBe(201);

    return response.body;
}

function getNotes(user, campaignId) {
    return api(
        user, 'get',
        playerUrl(campaignId, 'party-notes')
    );
}

function getAllNotes(user, campaignId) {
    return api(
        user, 'get',
        playerUrl(campaignId, 'notes')
    );
}

function updateNote(user, campaignId, noteId, data) {
    return api(
        user, 'patch',
        playerUrl(campaignId, `notes/${noteId}`)
    ).send(data);
}

function deleteNote(user, campaignId, noteId) {
    return api(
        user, 'delete',
        playerUrl(campaignId, `party-notes/${noteId}`)
    );
}

async function getSavedNote(
    note,
    user = player,
    targetCampaign = campaign
) {
    const response = await getNotes(
        user, targetCampaign.id
    );

    expect(response.status).toBe(200);

    const saved = response.body.find(x => x.id === note.id);

    expect(saved).toBeDefined();

    return saved;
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

describe('IT-15 — Групповые заметки', () => {

    it('IT-15-01: создание раздела одобренным игроком', async () => {
        const data = sectionData({
            name: 'Test section',
            sort_order: 3
        });

        const response = await createSection(
            player, campaign.id, data
        );

        expect(response.status).toBe(201);

        expect(response.body).toMatchObject({
            campaign_id: campaign.id,
            name: data.name,
            sort_order: 3
        });
    });

    it('IT-15-02: создание раздела без порядка сортировки', async () => {
        const response = await createSection(
            player, campaign.id,
            { name: 'Default order' }
        );

        expect(response.status).toBe(201);
        expect(response.body.sort_order).toBe(0);
    });

    it('IT-15-03: создание раздела без имени', async () => {
        const response = await createSection(
            player, campaign.id,
            { sort_order: 1 }
        );

        expect(response.status).toBe(400);
    });

    it('IT-15-04: создание раздела с пустым именем', async () => {
        const response = await createSection(
            player, campaign.id,
            sectionData({ name: '' })
        );

        expect(response.status).toBe(400);
    });

    it('IT-15-05: создание раздела ожидающим игроком', async () => {
        const response = await createSection(
            pendingPlayer, campaign.id, sectionData()
        );

        expect(response.status).toBe(403);
    });

    it('IT-15-06: создание раздела отклонённым игроком', async () => {
        const response = await createSection(
            rejectedPlayer, campaign.id, sectionData()
        );

        expect(response.status).toBe(403);
    });

    it('IT-15-07: создание раздела посторонним игроком', async () => {
        const response = await createSection(
            outsider, campaign.id, sectionData()
        );

        expect(response.status).toBe(403);
    });

    it('IT-15-08: создание раздела мастером через маршрут игрока', async () => {
        const response = await createSection(
            master, campaign.id, sectionData()
        );

        expect(response.status).toBe(403);
    });

    it('IT-15-09: создание раздела без авторизации', async () => {
        const response = await createSection(
            null, campaign.id, sectionData()
        );

        expect(response.status).toBe(401);
    });

    it('IT-15-10: получение собственных разделов кампании', async () => {
        const section = await prepareSection();

        const response = await getSections(
            player, campaign.id
        );

        expect(response.status).toBe(200);
        expect(response.body).toContainEqual(section);
    });

    it('IT-15-11: получение раздела другим участником', async () => {
        const section = await prepareSection();

        const response = await getSections(
            secondPlayer, campaign.id
        );

        expect(response.status).toBe(200);
        expect(response.body).toContainEqual(section);
    });

    it('IT-15-12: получение пустого списка разделов', async () => {
        const response = await getSections(
            player, emptyCampaign.id
        );

        expect(response.status).toBe(200);
        expect(response.body).toEqual([]);
    });

    it('IT-15-13: изоляция разделов разных кампаний', async () => {
        const first = await prepareSection();

        const second = await prepareSection(
            player, secondCampaign
        );

        const response = await getSections(
            player, campaign.id
        );

        expect(response.status).toBe(200);

        const ids = response.body.map(x => x.id);

        expect(ids).toContain(first.id);
        expect(ids).not.toContain(second.id);
    });

    it('IT-15-14: сортировка разделов', async () => {
        const last = await prepareSection(
            player, campaign, { sort_order: 10 }
        );

        const first = await prepareSection(
            player, campaign, { sort_order: 1 }
        );

        const response = await getSections(
            player, campaign.id
        );

        expect(response.status).toBe(200);

        const ids = response.body.map(x => x.id);

        expect(ids.indexOf(first.id))
            .toBeLessThan(ids.indexOf(last.id));
    });

    it.each([
        ['IT-15-15', () => pendingPlayer],
        ['IT-15-16', () => rejectedPlayer],
        ['IT-15-17', () => outsider]
    ])('%s: запрет получения разделов без участия', async (id, getUser) => {
        const response = await getSections(
            getUser(), campaign.id
        );

        expect(response.status).toBe(403);
    });

    it('IT-15-18: получение разделов мастером', async () => {
        const response = await getSections(
            master, campaign.id
        );

        expect(response.status).toBe(403);
    });

    it('IT-15-19: получение разделов без авторизации', async () => {
        const response = await getSections(
            null, campaign.id
        );

        expect(response.status).toBe(401);
    });

    it('IT-15-20: создание текстовой групповой заметки', async () => {
        const data = noteData();

        const response = await createNote(
            player, campaign.id, data
        );

        expect(response.status).toBe(201);

        expect(response.body).toMatchObject({
            title: data.title,
            content: data.content,
            author_id: player.id
        });
    });

    it('IT-15-21: создание раздела Общее', async () => {
        const note = await prepareNote(
            player, emptyCampaign
        );

        const sections = await getSections(
            player, emptyCampaign.id
        );

        expect(sections.status).toBe(200);
        expect(sections.body).toHaveLength(1);
        expect(sections.body[0].name).toBe('Общее');

        const notes = await getAllNotes(
            player, emptyCampaign.id
        );

        expect(notes.status).toBe(200);

        const saved = notes.body.party_notes.find(
            x => x.id === note.id
        );

        expect(saved).toBeDefined();
        expect(saved.section_id).toBe(sections.body[0].id);
    });

    it('IT-15-22: повторное использование раздела Общее', async () => {
        await prepareNote(player, emptyCampaign);

        const response = await getSections(
            player, emptyCampaign.id
        );

        expect(response.status).toBe(200);
        expect(response.body).toHaveLength(1);
        expect(response.body[0].name).toBe('Общее');
    });

    it('IT-15-23: сохранение структурированного содержимого', async () => {
        const content = {
            text: 'Quest description',
            completed: false,
            objectives: ['First', 'Second']
        };

        const note = await prepareNote(
            player, campaign, { content }
        );

        expect(note.content).toEqual(content);
        expect((await getSavedNote(note)).content)
            .toEqual(content);
    });

    it('IT-15-24: создание заметки без содержимого', async () => {
        const response = await createNote(
            player, campaign.id,
            { title: 'Empty note' }
        );

        expect(response.status).toBe(201);
        expect(response.body.content).toBeNull();
    });

    it('IT-15-25: сохранение пустой строки', async () => {
        const note = await prepareNote(
            player, campaign, { content: '' }
        );

        expect(note.content).toBe('');
    });

    it('IT-15-26: создание заметки без заголовка', async () => {
        const response = await createNote(
            player, campaign.id,
            { content: 'Test content' }
        );

        expect(response.status).toBe(400);
    });

    it('IT-15-27: создание заметки с пустым заголовком', async () => {
        const response = await createNote(
            player, campaign.id,
            noteData({ title: '' })
        );

        expect(response.status).toBe(400);
    });

    it.each([
        ['IT-15-28', () => pendingPlayer],
        ['IT-15-29', () => rejectedPlayer],
        ['IT-15-30', () => outsider]
    ])('%s: запрет создания заметки без участия', async (id, getUser) => {
        const response = await createNote(
            getUser(), campaign.id, noteData()
        );

        expect(response.status).toBe(403);
    });

    it('IT-15-31: создание групповой заметки мастером', async () => {
        const response = await createNote(
            master, campaign.id, noteData()
        );

        expect(response.status).toBe(403);
    });

    it('IT-15-32: создание заметки без авторизации', async () => {
        const response = await createNote(
            null, campaign.id, noteData()
        );

        expect(response.status).toBe(401);
    });

    it('IT-15-33: создание текстовой заметки в указанном разделе', async () => {
        const section = await prepareSection();

        const data = noteData({
            section_id: section.id
        });

        const response = await createNoteInSection(
            player, campaign.id, data
        );

        expect(response.status).toBe(201);
        expect(response.body.content).toBe(data.content);

        const notes = await getAllNotes(
            player, campaign.id
        );

        expect(notes.status).toBe(200);

        const saved = notes.body.party_notes.find(
            x => x.id === response.body.id
        );

        expect(saved).toBeDefined();
        expect(saved.section_id).toBe(section.id);
    });

    it('IT-15-34: создание структурированной заметки в разделе', async () => {
        const section = await prepareSection();

        const content = {
            text: 'Test content',
            completed: true
        };

        const response = await createNoteInSection(
            player, campaign.id,
            noteData({
                section_id: section.id,
                content
            })
        );

        expect(response.status).toBe(201);
        expect(response.body.content).toEqual(content);
    });

    it('IT-15-35: создание заметки без указания раздела', async () => {
        const targetCampaign = await prepareCampaign(
            master, world
        );

        await prepareParticipant(
            player, targetCampaign, 'approved'
        );

        const response = await createNoteInSection(
            player, targetCampaign.id, noteData()
        );

        expect(response.status).toBe(201);

        const sections = await getSections(
            player, targetCampaign.id
        );

        expect(sections.status).toBe(200);
        expect(sections.body).toHaveLength(1);
        expect(sections.body[0].name).toBe('Общее');
    });

    it('IT-15-36: автоматический выбор существующего раздела Общее', async () => {
        const targetCampaign = await prepareCampaign(
            master, world
        );

        await prepareParticipant(
            player, targetCampaign, 'approved'
        );

        const section = await prepareSection(
            player, targetCampaign,
            { name: 'Общее' }
        );

        const response = await createNoteInSection(
            player, targetCampaign.id,
            noteData({ section_id: null })
        );

        expect(response.status).toBe(201);

        const sections = await getSections(
            player, targetCampaign.id
        );

        expect(sections.status).toBe(200);
        expect(sections.body).toEqual([section]);
    });

    it('IT-15-37: запрет создания заметки в разделе другой доступной кампании', async () => {
        const section = await prepareSection(
            player, secondCampaign
        );

        const before = await getNotes(
            player, secondCampaign.id
        );

        expect(before.status).toBe(200);

        const response = await createNoteInSection(
            player, campaign.id,
            noteData({
                section_id: section.id,
                content: { text: 'Test content' }
            })
        );

        expect(response.status).toBe(400);

        const after = await getNotes(
            player, secondCampaign.id
        );

        expect(after.status).toBe(200);
        expect(after.body).toEqual(before.body);
    });

    it('IT-15-38: создание заметки в недоступном разделе', async () => {
        const section = await prepareSection(
            outsider, foreignCampaign
        );

        const response = await createNoteInSection(
            player, campaign.id,
            noteData({
                section_id: section.id,
                content: { text: 'Test content' }
            })
        );

        expectDenied(response);
    });

    it('IT-15-39: создание заметки в несуществующем разделе', async () => {
        const response = await createNoteInSection(
            player, campaign.id,
            noteData({
                section_id: 2147483647,
                content: { text: 'Test content' }
            })
        );

        expect(response.status).toBe(404);
    });

    it('IT-15-40: создание заметки ожидающим игроком через маршрут раздела', async () => {
        const section = await prepareSection();

        const response = await createNoteInSection(
            pendingPlayer, campaign.id,
            noteData({
                section_id: section.id,
                content: { text: 'Test content' }
            })
        );

        expect(response.status).toBe(403);
    });

    it('IT-15-41: получение списка групповых заметок', async () => {
        const note = await prepareNote();

        const response = await getNotes(
            player, campaign.id
        );

        expect(response.status).toBe(200);

        expect(response.body.map(x => x.id))
            .toContain(note.id);
    });

    it('IT-15-42: получение заметки другим одобренным игроком', async () => {
        const note = await prepareNote();

        const saved = await getSavedNote(
            note, secondPlayer
        );

        expect(saved.title).toBe(note.title);
        expect(saved.content).toEqual(note.content);
        expect(saved.author_id).toBe(player.id);
    });

    it('IT-15-43: получение информации об авторе', async () => {
        const note = await prepareNote();

        const saved = await getSavedNote(
            note, secondPlayer
        );

        expect(saved.author_email).toBe(player.email);
    });

    it('IT-15-44: получение групповой заметки через общий маршрут', async () => {
        const note = await prepareNote();

        const response = await getAllNotes(
            player, campaign.id
        );

        expect(response.status).toBe(200);

        expect(Array.isArray(response.body.party_notes))
            .toBe(true);

        const saved = response.body.party_notes.find(
            x => x.id === note.id
        );

        expect(saved).toBeDefined();

        expect(saved).toMatchObject({
            title: note.title,
            content: note.content,
            author_id: player.id,
            source: 'party',
            section_name: 'Общее'
        });
    });

    it('IT-15-45: изоляция заметок разных кампаний', async () => {
        const first = await prepareNote();

        const second = await prepareNote(
            player, secondCampaign
        );

        const response = await getNotes(
            player, campaign.id
        );

        expect(response.status).toBe(200);

        const ids = response.body.map(x => x.id);

        expect(ids).toContain(first.id);
        expect(ids).not.toContain(second.id);
    });

    it.each([
        ['IT-15-46', () => pendingPlayer],
        ['IT-15-47', () => rejectedPlayer],
        ['IT-15-48', () => outsider]
    ])('%s: запрет получения заметок без участия', async (id, getUser) => {
        const response = await getNotes(
            getUser(), campaign.id
        );

        expect(response.status).toBe(403);
    });

    it('IT-15-49: запрет общего списка заметок постороннему игроку', async () => {
        const response = await getAllNotes(
            outsider, campaign.id
        );

        expect(response.status).toBe(403);
    });

    it('IT-15-50: получение заметок без авторизации', async () => {
        const response = await getNotes(
            null, campaign.id
        );

        expect(response.status).toBe(401);
    });

    it('IT-15-51: обновление собственной заметки', async () => {
        const note = await prepareNote();

        const response = await updateNote(
            player, campaign.id, note.id,
            {
                title: 'Updated title',
                content: 'Updated content'
            }
        );

        expect(response.status).toBe(200);

        expect(response.body).toMatchObject({
            id: note.id,
            title: 'Updated title',
            content: 'Updated content',
            author_id: player.id
        });
    });

    it('IT-15-52: обновление только заголовка', async () => {
        const note = await prepareNote();

        const response = await updateNote(
            player, campaign.id, note.id,
            { title: 'Renamed note' }
        );

        expect(response.status).toBe(200);
        expect(response.body.title).toBe('Renamed note');
        expect(response.body.content).toEqual(note.content);
    });

    it('IT-15-53: обновление только содержимого', async () => {
        const note = await prepareNote();

        const content = {
            text: 'Updated quest',
            completed: true
        };

        const response = await updateNote(
            player, campaign.id, note.id,
            { content }
        );

        expect(response.status).toBe(200);
        expect(response.body.title).toBe(note.title);
        expect(response.body.content).toEqual(content);
    });

    it('IT-15-54: очистка содержимого пустой строкой', async () => {
        const note = await prepareNote();

        const response = await updateNote(
            player, campaign.id, note.id,
            { content: '' }
        );

        expect(response.status).toBe(200);
        expect(response.body.content).toBe('');
    });

    it('IT-15-55: очистка содержимого значением null', async () => {
        const note = await prepareNote();

        const response = await updateNote(
            player, campaign.id, note.id,
            { content: null }
        );

        expect(response.status).toBe(200);
        expect(response.body.content).toBeNull();
    });

    it('IT-15-56: запрет изменения заметки другого участника', async () => {
        const note = await prepareNote();
        const before = await getSavedNote(note);

        const response = await updateNote(
            secondPlayer, campaign.id, note.id,
            { title: 'Unauthorized change' }
        );

        expectDenied(response);
        expect(await getSavedNote(note)).toEqual(before);
    });

    it('IT-15-57: запрет изменения заметки через ID другой кампании', async () => {
        const note = await prepareNote();
        const before = await getSavedNote(note);

        const response = await updateNote(
            player, secondCampaign.id, note.id,
            { title: 'Unauthorized change' }
        );

        expect(response.status).toBe(404);
        expect(await getSavedNote(note)).toEqual(before);
    });

    it('IT-15-58: обновление заметки посторонним игроком', async () => {
        const note = await prepareNote();
        const before = await getSavedNote(note);

        const response = await updateNote(
            outsider, campaign.id, note.id,
            { title: 'Unauthorized change' }
        );

        expect(response.status).toBe(403);
        expect(await getSavedNote(note)).toEqual(before);
    });

    it('IT-15-59: обновление несуществующей заметки', async () => {
        const response = await updateNote(
            player, campaign.id, 2147483647,
            { title: 'Changed title' }
        );

        expect(response.status).toBe(404);
    });

    it('IT-15-60: обновление заметки без авторизации', async () => {
        const note = await prepareNote();

        const response = await updateNote(
            null, campaign.id, note.id,
            { title: 'Unauthorized change' }
        );

        expect(response.status).toBe(401);
    });

    it('IT-15-61: удаление собственной заметки', async () => {
        const note = await prepareNote();

        const response = await deleteNote(
            player, campaign.id, note.id
        );

        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);

        const notes = await getNotes(
            player, campaign.id
        );

        expect(notes.status).toBe(200);

        expect(notes.body.map(x => x.id))
            .not.toContain(note.id);
    });

    it('IT-15-62: повторное удаление заметки', async () => {
        const note = await prepareNote();

        const first = await deleteNote(
            player, campaign.id, note.id
        );

        expect(first.status).toBe(200);

        const second = await deleteNote(
            player, campaign.id, note.id
        );

        expect(second.status).toBe(404);
    });

    it('IT-15-63: запрет удаления заметки другого участника', async () => {
        const note = await prepareNote();
        const before = await getSavedNote(note);

        const response = await deleteNote(
            secondPlayer, campaign.id, note.id
        );

        expectDenied(response);
        expect(await getSavedNote(note)).toEqual(before);
    });

    it('IT-15-64: запрет удаления через ID другой кампании', async () => {
        const note = await prepareNote();
        const before = await getSavedNote(note);

        const response = await deleteNote(
            player, secondCampaign.id, note.id
        );

        expect(response.status).toBe(404);
        expect(await getSavedNote(note)).toEqual(before);
    });

    it('IT-15-65: удаление заметки посторонним игроком', async () => {
        const note = await prepareNote();

        const response = await deleteNote(
            outsider, campaign.id, note.id
        );

        expect(response.status).toBe(403);
        expect(await getSavedNote(note)).toBeDefined();
    });

    it('IT-15-66: удаление заметки мастером', async () => {
        const note = await prepareNote();

        const response = await deleteNote(
            master, campaign.id, note.id
        );

        expect(response.status).toBe(403);
        expect(await getSavedNote(note)).toBeDefined();
    });

    it('IT-15-67: удаление заметки без авторизации', async () => {
        const note = await prepareNote();

        const response = await deleteNote(
            null, campaign.id, note.id
        );

        expect(response.status).toBe(401);
    });

    it('IT-15-68: удаление несуществующей заметки', async () => {
        const response = await deleteNote(
            player, campaign.id, 2147483647
        );

        expect(response.status).toBe(404);
    });

    it.each([
        ['IT-15-69', '   '],
        ['IT-15-70', 123],
        ['IT-15-71', 'Я'.repeat(101)]
    ])('%s: некорректное имя раздела', async (id, name) => {
        const response = await createSection(
            player, campaign.id,
            sectionData({ name })
        );

        expect(response.status).toBe(400);
    });

    it.each([
        ['IT-15-72', '   '],
        ['IT-15-73', 123],
        ['IT-15-74', 'Я'.repeat(201)]
    ])('%s: некорректный заголовок заметки', async (id, title) => {
        const response = await createNote(
            player, campaign.id,
            noteData({ title })
        );

        expect(response.status).toBe(400);
    });

    it.each([
        ['IT-15-75', ''],
        ['IT-15-76', '   '],
        ['IT-15-77', 123]
    ])('%s: некорректный заголовок при обновлении', async (id, title) => {
        const note = await prepareNote();
        const before = await getSavedNote(note);

        const response = await updateNote(
            player, campaign.id, note.id,
            { title }
        );

        expect(response.status).toBe(400);
        expect(await getSavedNote(note)).toEqual(before);
    });

    it('IT-15-78: некорректный строковый ID кампании', async () => {
        const response = await createSection(
            player, `${campaign.id}abc`, sectionData()
        );

        expect(response.status).toBe(400);
    });

    it('IT-15-79: некорректный строковый ID раздела', async () => {
        const section = await prepareSection();

        const response = await createNoteInSection(
            player, campaign.id,
            noteData({
                section_id: `${section.id}abc`,
                content: { text: 'Test content' }
            })
        );

        expect(response.status).toBe(400);
    });

    it('IT-15-80: некорректный строковый ID заметки', async () => {
        const note = await prepareNote();
        const before = await getSavedNote(note);

        const response = await updateNote(
            player, campaign.id, `${note.id}abc`,
            { title: 'Changed title' }
        );

        expect(response.status).toBe(400);
        expect(await getSavedNote(note)).toEqual(before);
    });

    it('IT-15-81: недопустимый порядок сортировки раздела', async () => {
        const response = await createSection(
            player, campaign.id,
            sectionData({ sort_order: 32768 })
        );

        expect(response.status).toBe(400);
    });

    it('IT-15-82: дробный порядок сортировки раздела', async () => {
        const response = await createSection(
            player, campaign.id,
            sectionData({ sort_order: 1.5 })
        );

        expect(response.status).toBe(400);
    });

    it('IT-15-83: игнорирование подмены автора при создании', async () => {
        const response = await createNote(
            player, campaign.id,
            noteData({ author_id: secondPlayer.id })
        );

        expect(response.status).toBe(201);
        expect(response.body.author_id).toBe(player.id);
    });

    it('IT-15-84: игнорирование подмены автора при обновлении', async () => {
        const note = await prepareNote();

        const response = await updateNote(
            player, campaign.id, note.id,
            {
                title: 'Updated title',
                author_id: secondPlayer.id
            }
        );

        expect(response.status).toBe(200);
        expect(response.body.author_id).toBe(player.id);
    });

    it('IT-15-85: запрет доступа после отзыва участия', async () => {
        const note = await prepareNote(secondPlayer);

        const revoked = await api(
            master, 'put',
            `/api/campaigns/${campaign.id}/participants/${secondPlayer.id}`
        ).send({
            status: 'rejected'
        });

        expect(revoked.status).toBe(200);

        try {
            const sections = await getSections(
                secondPlayer, campaign.id
            );

            const notes = await getNotes(
                secondPlayer, campaign.id
            );

            const updated = await updateNote(
                secondPlayer, campaign.id, note.id,
                { title: 'Unauthorized change' }
            );

            const deleted = await deleteNote(
                secondPlayer, campaign.id, note.id
            );

            expect(sections.status).toBe(403);
            expect(notes.status).toBe(403);
            expect(updated.status).toBe(403);
            expect(deleted.status).toBe(403);
        } finally {
            const restored = await api(
                master, 'put',
                `/api/campaigns/${campaign.id}/participants/${secondPlayer.id}`
            ).send({
                status: 'approved'
            });

            expect(restored.status).toBe(200);
        }
    });
});


describe('IT-15 — Дополнительные проверки', () => {

    it.each([
        ['IT-15-86', true],
        ['IT-15-87', null],
        ['IT-15-88', ['Name']],
        ['IT-15-89', {}]
    ])('%s: некорректный тип имени раздела', async (id, name) => {
        const response = await createSection(
            player, campaign.id,
            sectionData({ name })
        );

        expect(response.status).toBe(400);
    });

    it.each([
        ['IT-15-90', 'Я'],
        ['IT-15-91', 'Я'.repeat(99)],
        ['IT-15-92', 'Я'.repeat(100)]
    ])('%s: допустимая длина имени раздела', async (id, name) => {
        const section = await prepareSection(
            player, campaign, { name }
        );

        expect(section.name).toBe(name);
    });

    it('IT-15-93: удаление пробелов по краям имени раздела', async () => {
        const section = await prepareSection(
            player, campaign,
            { name: '  Test section  ' }
        );

        expect(section.name).toBe('Test section');
    });

    it.each([
        ['IT-15-94', -32768, -32768],
        ['IT-15-95', -1, -1],
        ['IT-15-96', 0, 0],
        ['IT-15-97', 32767, 32767],
        ['IT-15-98', '15', 15],
        ['IT-15-99', null, 0]
    ])('%s: допустимый порядок сортировки', async (id, sortOrder, expected) => {
        const section = await prepareSection(
            player, campaign,
            { sort_order: sortOrder }
        );

        expect(section.sort_order).toBe(expected);
    });

    it.each([
        ['IT-15-100', -32769],
        ['IT-15-101', '1.5'],
        ['IT-15-102', '15abc'],
        ['IT-15-103', true],
        ['IT-15-104', []],
        ['IT-15-105', {}],
        ['IT-15-106', '']
    ])('%s: некорректный порядок сортировки', async (id, sortOrder) => {
        const response = await createSection(
            player, campaign.id,
            sectionData({ sort_order: sortOrder })
        );

        expect(response.status).toBe(400);
    });

    it.each([
        ['IT-15-107', true],
        ['IT-15-108', null],
        ['IT-15-109', ['Title']],
        ['IT-15-110', {}]
    ])('%s: некорректный тип заголовка', async (id, title) => {
        const response = await createNote(
            player, campaign.id,
            noteData({ title })
        );

        expect(response.status).toBe(400);
    });

    it.each([
        ['IT-15-111', 'Я'],
        ['IT-15-112', 'Я'.repeat(199)],
        ['IT-15-113', 'Я'.repeat(200)]
    ])('%s: допустимая длина заголовка', async (id, title) => {
        const note = await prepareNote(
            player, campaign, { title }
        );

        expect(note.title).toBe(title);
        expect((await getSavedNote(note)).title)
            .toBe(title);
    });

    it('IT-15-114: удаление пробелов по краям заголовка', async () => {
        const note = await prepareNote(
            player, campaign,
            { title: '  Test title  ' }
        );

        expect(note.title).toBe('Test title');
    });

    it.each([
        ['IT-15-115', undefined],
        ['IT-15-116', ''],
        ['IT-15-117', '   '],
        ['IT-15-118', 123],
        ['IT-15-119', null],
        ['IT-15-120', 'Я'.repeat(201)]
    ])('%s: некорректный заголовок заметки в разделе', async (id, title) => {
        const section = await prepareSection();

        const response = await createNoteInSection(
            player, campaign.id,
            noteData({
                section_id: section.id,
                title
            })
        );

        expect(response.status).toBe(400);
    });

    it('IT-15-121: заголовок заметки в разделе длиной 200 символов', async () => {
        const section = await prepareSection();
        const title = 'Я'.repeat(200);

        const response = await createNoteInSection(
            player, campaign.id,
            noteData({
                section_id: section.id,
                title
            })
        );

        expect(response.status).toBe(201);
        expect(response.body.title).toBe(title);
    });

    it.each([
        ['IT-15-122', true],
        ['IT-15-123', null],
        ['IT-15-124', ['Title']],
        ['IT-15-125', {}],
        ['IT-15-126', 'Я'.repeat(201)]
    ])('%s: некорректный заголовок при обновлении', async (id, title) => {
        const note = await prepareNote();
        const before = await getSavedNote(note);

        const response = await updateNote(
            player, campaign.id, note.id,
            {
                title,
                content: 'Unauthorized change'
            }
        );

        expect(response.status).toBe(400);
        expect(await getSavedNote(note)).toEqual(before);
    });

    it('IT-15-127: обновление заголовка до 200 символов', async () => {
        const note = await prepareNote();
        const title = 'Я'.repeat(200);

        const response = await updateNote(
            player, campaign.id, note.id,
            { title }
        );

        expect(response.status).toBe(200);
        expect(response.body.title).toBe(title);
        expect(response.body.content).toEqual(note.content);
    });

    it('IT-15-128: удаление пробелов при обновлении заголовка', async () => {
        const note = await prepareNote();

        const response = await updateNote(
            player, campaign.id, note.id,
            { title: '  Updated title  ' }
        );

        expect(response.status).toBe(200);
        expect(response.body.title).toBe('Updated title');
    });

    it.each([
        ['IT-15-129', 0],
        ['IT-15-130', -1],
        ['IT-15-131', 1.5],
        ['IT-15-132', ''],
        ['IT-15-133', true],
        ['IT-15-134', [1]],
        ['IT-15-135', {}],
        ['IT-15-136', 2147483648]
    ])('%s: некорректный ID раздела', async (id, sectionId) => {
        const before = await getNotes(
            player, campaign.id
        );

        expect(before.status).toBe(200);

        const response = await createNoteInSection(
            player, campaign.id,
            noteData({ section_id: sectionId })
        );

        expect(response.status).toBe(400);

        const after = await getNotes(
            player, campaign.id
        );

        expect(after.status).toBe(200);
        expect(after.body).toEqual(before.body);
    });

    it('IT-15-137: допустимый строковый ID раздела', async () => {
        const section = await prepareSection();

        const response = await createNoteInSection(
            player, campaign.id,
            noteData({
                section_id: String(section.id)
            })
        );

        expect(response.status).toBe(201);

        const notes = await getAllNotes(
            player, campaign.id
        );

        expect(notes.status).toBe(200);

        const saved = notes.body.party_notes.find(
            x => x.id === response.body.id
        );

        expect(saved).toBeDefined();
        expect(saved.section_id).toBe(section.id);
    });

    it.each([
        ['IT-15-138', 0],
        ['IT-15-139', -1],
        ['IT-15-140', 1.5],
        ['IT-15-141', 'abc'],
        ['IT-15-142', 2147483648]
    ])('%s: некорректный ID кампании', async (id, campaignId) => {
        const responses = [
            await getSections(player, campaignId),
            await getNotes(player, campaignId),
            await getAllNotes(player, campaignId),
            await createSection(
                player, campaignId, sectionData()
            ),
            await createNote(
                player, campaignId, noteData()
            ),
            await createNoteInSection(
                player, campaignId, noteData()
            )
        ];

        for (const response of responses) {
            expect(response.status).toBe(400);
        }
    });

    it.each([
        ['IT-15-143', 0],
        ['IT-15-144', -1],
        ['IT-15-145', 1.5],
        ['IT-15-146', 'abc'],
        ['IT-15-147', 2147483648]
    ])('%s: некорректный ID заметки', async (id, noteId) => {
        const updated = await updateNote(
            player, campaign.id, noteId,
            { title: 'Changed title' }
        );

        const deleted = await deleteNote(
            player, campaign.id, noteId
        );

        expect(updated.status).toBe(400);
        expect(deleted.status).toBe(400);
    });

    it.each([
        ['IT-15-148', 0],
        ['IT-15-149', false],
        ['IT-15-150', true],
        ['IT-15-151', []],
        ['IT-15-152', {}],
        ['IT-15-153', ['First', 'Second']],
        ['IT-15-154', ''],
        ['IT-15-155', null],
        ['IT-15-156', 'Строка\n"Цитата"']
    ])('%s: согласованная сериализация содержимого', async (id, content) => {
        const section = await prepareSection();

        const first = await createNote(
            player, campaign.id,
            noteData({ content })
        );

        expect(first.status).toBe(201);
        expect(first.body.content).toEqual(content);

        const second = await createNoteInSection(
            player, campaign.id,
            noteData({
                section_id: section.id,
                content
            })
        );

        expect(second.status).toBe(201);
        expect(second.body.content).toEqual(content);

        expect((await getSavedNote(first.body)).content)
            .toEqual(content);

        expect((await getSavedNote(second.body)).content)
            .toEqual(content);
    });

    it.each([
        ['IT-15-157', 0],
        ['IT-15-158', false],
        ['IT-15-159', true],
        ['IT-15-160', []],
        ['IT-15-161', {}]
    ])('%s: сериализация содержимого при обновлении', async (id, content) => {
        const note = await prepareNote();

        const response = await updateNote(
            player, campaign.id, note.id,
            { content }
        );

        expect(response.status).toBe(200);
        expect(response.body.content).toEqual(content);
        expect(response.body.title).toBe(note.title);

        expect((await getSavedNote(note)).content)
            .toEqual(content);
    });

    it('IT-15-162: некорректный заголовок не создаёт раздел Общее', async () => {
        const targetCampaign = await prepareCampaign(
            master, world
        );

        await prepareParticipant(
            player, targetCampaign, 'approved'
        );

        const first = await createNote(
            player, targetCampaign.id,
            noteData({ title: '   ' })
        );

        const second = await createNoteInSection(
            player, targetCampaign.id,
            noteData({ title: '' })
        );

        expect(first.status).toBe(400);
        expect(second.status).toBe(400);

        const sections = await getSections(
            player, targetCampaign.id
        );

        expect(sections.status).toBe(200);
        expect(sections.body).toEqual([]);
    });

    it('IT-15-163: обновление без полей сохраняет данные заметки', async () => {
        const note = await prepareNote();

        const response = await updateNote(
            player, campaign.id, note.id, {}
        );

        expect(response.status).toBe(200);
        expect(response.body.title).toBe(note.title);
        expect(response.body.content).toEqual(note.content);
        expect(response.body.author_id).toBe(note.author_id);
    });

    it('IT-15-164: удаление заметки сохраняет остальные заметки', async () => {
        const first = await prepareNote();
        const second = await prepareNote();

        const before = await getSavedNote(second);

        const response = await deleteNote(
            player, campaign.id, first.id
        );

        expect(response.status).toBe(200);
        expect(await getSavedNote(second)).toEqual(before);
    });

    it('IT-15-165: удаление последней заметки сохраняет раздел', async () => {
        const targetCampaign = await prepareCampaign(
            master, world
        );

        await prepareParticipant(
            player, targetCampaign, 'approved'
        );

        const note = await prepareNote(
            player, targetCampaign
        );

        const before = await getSections(
            player, targetCampaign.id
        );

        expect(before.status).toBe(200);
        expect(before.body).toHaveLength(1);

        const response = await deleteNote(
            player, targetCampaign.id, note.id
        );

        expect(response.status).toBe(200);

        const after = await getSections(
            player, targetCampaign.id
        );

        expect(after.status).toBe(200);
        expect(after.body).toEqual(before.body);

        const notes = await getNotes(
            player, targetCampaign.id
        );

        expect(notes.status).toBe(200);
        expect(notes.body).toEqual([]);
    });

    it('IT-15-166: повторное использование раздела двумя маршрутами', async () => {
        const targetCampaign = await prepareCampaign(
            master, world
        );

        await prepareParticipant(
            player, targetCampaign, 'approved'
        );

        const first = await createNote(
            player, targetCampaign.id, noteData()
        );

        const second = await createNoteInSection(
            player, targetCampaign.id, noteData()
        );

        expect(first.status).toBe(201);
        expect(second.status).toBe(201);

        const sections = await getSections(
            player, targetCampaign.id
        );

        expect(sections.status).toBe(200);
        expect(sections.body).toHaveLength(1);
        expect(sections.body[0].name).toBe('Общее');

        const notes = await getAllNotes(
            player, targetCampaign.id
        );

        expect(notes.status).toBe(200);
        expect(notes.body.party_notes).toHaveLength(2);

        for (const note of notes.body.party_notes) {
            expect(note.section_id).toBe(sections.body[0].id);
        }
    });

    it('IT-15-167: игнорирование подмены кампании при создании раздела', async () => {
        const section = await prepareSection(
            player, campaign,
            { campaign_id: foreignCampaign.id }
        );

        expect(section.campaign_id).toBe(campaign.id);
    });

    it('IT-15-168: игнорирование подмены раздела при обновлении заметки', async () => {
        const note = await prepareNote();

        const section = await prepareSection(
            player, secondCampaign
        );

        const before = await getAllNotes(
            player, campaign.id
        );

        expect(before.status).toBe(200);

        const original = before.body.party_notes.find(
            x => x.id === note.id
        );

        expect(original).toBeDefined();

        const response = await updateNote(
            player, campaign.id, note.id,
            {
                section_id: section.id,
                title: 'Updated title'
            }
        );

        expect(response.status).toBe(200);

        const after = await getAllNotes(
            player, campaign.id
        );

        expect(after.status).toBe(200);

        const saved = after.body.party_notes.find(
            x => x.id === note.id
        );

        expect(saved).toBeDefined();
        expect(saved.section_id).toBe(original.section_id);
    });

    it('IT-15-169: игнорирование подмены автора при создании заметки в разделе', async () => {
        const section = await prepareSection();

        const response = await createNoteInSection(
            player, campaign.id,
            noteData({
                section_id: section.id,
                author_id: secondPlayer.id
            })
        );

        expect(response.status).toBe(201);
        expect(response.body.author_id).toBe(player.id);
    });

    it('IT-15-170: запрет доступа к несуществующей кампании', async () => {
        const responses = [
            await getSections(player, 2147483647),
            await getNotes(player, 2147483647),
            await getAllNotes(player, 2147483647),
            await createSection(
                player, 2147483647, sectionData()
            ),
            await createNote(
                player, 2147483647, noteData()
            )
        ];

        for (const response of responses) {
            expect(response.status).toBe(403);
        }
    });
});
