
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

async function prepareSection(
    owner = master,
    targetCampaign = campaign
) {
    const response = await api(
        owner, 'post',
        `/api/campaigns/${targetCampaign.id}/sections`
    ).send({
        name: `Test section ${randomUUID()}`,
        content: 'First note',
        tags: ['Сюжет']
    });

    expect(response.status).toBe(201);

    return response.body;
}

function noteData(overrides = {}) {
    return {
        title: `Test note ${randomUUID()}`,
        content: 'Содержимое заметки',
        ...overrides
    };
}

function createNote(user, campaignId, data) {
    return api(user, 'post',
        `/api/campaigns/${campaignId}/notes`
    ).send(data);
}

function createSectionNote(user, sectionId, data) {
    return api(user, 'post',
        `/api/sections/${sectionId}/notes`
    ).send(data);
}

async function prepareNote(
    owner = master,
    targetCampaign = campaign,
    overrides = {}
) {
    const { section } = await prepareSection(
        owner, targetCampaign
    );

    const response = await createNote(
        owner, targetCampaign.id,
        noteData({
            section_id: section.id,
            ...overrides
        })
    );

    expect(
        response.status,
        JSON.stringify(response.body)
    ).toBe(201);

    return response.body;
}

function getNotes(user, campaignId) {
    return api(user, 'get',
        `/api/campaigns/${campaignId}/notes`
    );
}

function getSectionNotes(user, sectionId) {
    return api(user, 'get',
        `/api/sections/${sectionId}/notes`
    );
}

function getSections(user, campaignId) {
    return api(user, 'get',
        `/api/campaigns/${campaignId}/sections`
    );
}

function updateNote(user, noteId, data) {
    return api(user, 'put',
        `/api/notes/${noteId}`
    ).send(data);
}

function deleteNote(user, noteId) {
    return api(user, 'delete',
        `/api/notes/${noteId}`
    );
}

async function getSavedNote(note, owner = master) {
    const response = await getSectionNotes(
        owner, note.section_id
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

    world = await prepareWorld(master);
    foreignWorld = await prepareWorld(otherMaster);

    campaign = await prepareCampaign(master, world);
    secondCampaign = await prepareCampaign(master, world);
    emptyCampaign = await prepareCampaign(master, world);

    foreignCampaign = await prepareCampaign(
        otherMaster, foreignWorld
    );

    const joined = await api(
        player, 'post', '/api/campaigns/join'
    ).send({
        access_code: campaign.access_code
    });

    expect(joined.status).toBe(200);

    const approved = await api(
        master, 'put',
        `/api/campaigns/${campaign.id}/participants/${player.id}`
    ).send({
        status: 'approved'
    });

    expect(approved.status).toBe(200);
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

describe('IT-14 — Заметки мастера', () => {

    it('IT-14-01: создание заметки в указанном разделе', async () => {
        const { section } = await prepareSection();

        const data = noteData({
            section_id: section.id
        });

        const response = await createNote(
            master, campaign.id, data
        );

        expect(response.status).toBe(201);

        expect(response.body).toMatchObject({
            section_id: section.id,
            title: data.title,
            content: { text: data.content }
        });

        expect(await getSavedNote(response.body))
            .toEqual(response.body);
    });

    it('IT-14-02: сохранение структурированного содержимого JSONB', async () => {
        const content = {
            text: 'Описание квеста',
            completed: false,
            objectives: ['Найти ключ', 'Открыть дверь'],
            metadata: {
                difficulty: 3
            }
        };

        const note = await prepareNote(
            master, campaign, { content }
        );

        expect(note.content).toEqual(content);
        expect((await getSavedNote(note)).content)
            .toEqual(content);
    });

    it('IT-14-03: создание заметки без содержимого', async () => {
        const { section } = await prepareSection();

        const response = await createNote(master, campaign.id, {
            title: 'Empty note',
            section_id: section.id
        });

        expect(response.status).toBe(201);
        expect(response.body.content).toEqual({ text: '' });
    });

    it('IT-14-04: создание заметки с пустым содержимым', async () => {
        const note = await prepareNote(
            master, campaign, { content: '' }
        );

        expect(note.content).toEqual({ text: '' });
    });

    it('IT-14-05: создание заметки с null в содержимом', async () => {
        const note = await prepareNote(
            master, campaign, { content: null }
        );

        expect(note.content).toEqual({ text: '' });
    });

    it('IT-14-06: создание заметки без заголовка', async () => {
        const { section } = await prepareSection();

        const response = await createNote(master, campaign.id, {
            section_id: section.id,
            content: 'Test content'
        });

        expect(response.status).toBe(400);
    });

    it('IT-14-07: создание заметки с пустым заголовком', async () => {
        const { section } = await prepareSection();

        const response = await createNote(
            master, campaign.id,
            noteData({
                title: '',
                section_id: section.id
            })
        );

        expect(response.status).toBe(400);
    });

    it('IT-14-08: создание заметки в чужой кампании', async () => {
        const { section } = await prepareSection(
            otherMaster, foreignCampaign
        );

        const response = await createNote(
            master, foreignCampaign.id,
            noteData({ section_id: section.id })
        );

        expectDenied(response);
    });

    it('IT-14-09: создание заметки игроком', async () => {
        const { section } = await prepareSection();

        const response = await createNote(
            player, campaign.id,
            noteData({ section_id: section.id })
        );

        expect(response.status).toBe(403);
    });

    it('IT-14-10: создание заметки без авторизации', async () => {
        const { section } = await prepareSection();

        const response = await createNote(
            null, campaign.id,
            noteData({ section_id: section.id })
        );

        expect(response.status).toBe(401);
    });

    it('IT-14-11: создание заметки в разделе другой собственной кампании', async () => {
        const { section } = await prepareSection(
            master, secondCampaign
        );

        const before = await getSectionNotes(master, section.id);
        expect(before.status).toBe(200);

        const response = await createNote(
            master, campaign.id,
            noteData({ section_id: section.id })
        );

        expect(response.status).toBe(400);

        const after = await getSectionNotes(master, section.id);
        expect(after.status).toBe(200);
        expect(after.body).toEqual(before.body);
    });

    it('IT-14-12: создание заметки в чужом разделе', async () => {
        const { section } = await prepareSection(
            otherMaster, foreignCampaign
        );

        const before = await getSectionNotes(
            otherMaster, section.id
        );

        expect(before.status).toBe(200);

        const response = await createNote(
            master, campaign.id,
            noteData({ section_id: section.id })
        );

        expectDenied(response);

        const after = await getSectionNotes(
            otherMaster, section.id
        );

        expect(after.status).toBe(200);
        expect(after.body).toEqual(before.body);
    });

    it('IT-14-13: создание заметки в несуществующем разделе', async () => {
        const response = await createNote(
            master, campaign.id,
            noteData({ section_id: 2147483647 })
        );

        expect(response.status).toBe(404);
    });

    it('IT-14-14: создание заметки в несуществующей кампании', async () => {
        const response = await createNote(
            master, 2147483647, noteData()
        );

        expectDenied(response);
    });

    it('IT-14-15: автоматическое создание раздела Основное', async () => {
        const before = await getSections(
            master, emptyCampaign.id
        );

        expect(before.status).toBe(200);
        expect(before.body).toEqual([]);

        const response = await createNote(
            master, emptyCampaign.id, noteData()
        );

        expect(response.status).toBe(201);

        const sections = await getSections(
            master, emptyCampaign.id
        );

        expect(sections.status).toBe(200);
        expect(sections.body).toHaveLength(1);

        expect(sections.body[0]).toMatchObject({
            id: response.body.section_id,
            name: 'Основное',
            sort_order: 0,
            visibility: 'private'
        });

        const notes = await getSectionNotes(
            master, response.body.section_id
        );

        expect(notes.status).toBe(200);
        expect(notes.body).toEqual([response.body]);
    });

    it('IT-14-16: автоматический выбор первого существующего раздела', async () => {
        const targetCampaign = await prepareCampaign(
            master, world
        );

        const first = await prepareSection(
            master, targetCampaign
        );

        await prepareSection(master, targetCampaign);

        const response = await createNote(
            master, targetCampaign.id, noteData()
        );

        expect(response.status).toBe(201);
        expect(response.body.section_id).toBe(first.section.id);

        const sections = await getSections(
            master, targetCampaign.id
        );

        expect(sections.status).toBe(200);
        expect(sections.body).toHaveLength(2);
    });

    it('IT-14-17: повторное создание заметки без указания раздела', async () => {
        const targetCampaign = await prepareCampaign(
            master, world
        );

        const first = await createNote(
            master, targetCampaign.id, noteData()
        );

        expect(first.status).toBe(201);

        const second = await createNote(
            master, targetCampaign.id, noteData()
        );

        expect(second.status).toBe(201);
        expect(second.body.section_id).toBe(first.body.section_id);

        const sections = await getSections(
            master, targetCampaign.id
        );

        expect(sections.status).toBe(200);
        expect(sections.body).toHaveLength(1);
    });

    it('IT-14-18: null вместо идентификатора раздела', async () => {
        const targetCampaign = await prepareCampaign(
            master, world
        );

        const { section } = await prepareSection(
            master, targetCampaign
        );

        const response = await createNote(
            master, targetCampaign.id,
            noteData({ section_id: null })
        );

        expect(response.status).toBe(201);
        expect(response.body.section_id).toBe(section.id);
    });

    it('IT-14-19: запрет автоматического создания раздела в чужой кампании', async () => {
        const targetCampaign = await prepareCampaign(
            otherMaster, foreignWorld
        );

        const response = await createNote(
            master, targetCampaign.id, noteData()
        );

        expectDenied(response);

        const sections = await getSections(
            otherMaster, targetCampaign.id
        );

        expect(sections.status).toBe(200);
        expect(sections.body).toEqual([]);
    });

    it('IT-14-20: создание подзаметки непосредственно в разделе', async () => {
        const { section } = await prepareSection();

        const data = noteData();

        const response = await createSectionNote(
            master, section.id, data
        );

        expect(response.status).toBe(201);

        expect(response.body).toMatchObject({
            section_id: section.id,
            title: data.title,
            content: { text: data.content }
        });

        expect(await getSavedNote(response.body))
            .toEqual(response.body);
    });

    it('IT-14-21: создание подзаметки без содержимого', async () => {
        const { section } = await prepareSection();

        const response = await createSectionNote(
            master, section.id,
            { title: 'Empty note' }
        );

        expect(response.status).toBe(201);
        expect(response.body.content).toEqual({ text: '' });
    });

    it('IT-14-22: создание подзаметки без заголовка', async () => {
        const { section } = await prepareSection();

        const response = await createSectionNote(
            master, section.id,
            { content: 'Test content' }
        );

        expect(response.status).toBe(400);
    });

    it('IT-14-23: создание подзаметки в чужом разделе', async () => {
        const { section } = await prepareSection(
            otherMaster, foreignCampaign
        );

        const response = await createSectionNote(
            master, section.id, noteData()
        );

        expectDenied(response);
    });

    it('IT-14-24: создание подзаметки в несуществующем разделе', async () => {
        const response = await createSectionNote(
            master, 2147483647, noteData()
        );

        expect(response.status).toBe(404);
    });

    it('IT-14-25: создание подзаметки игроком', async () => {
        const { section } = await prepareSection();

        const response = await createSectionNote(
            player, section.id, noteData()
        );

        expect(response.status).toBe(403);
    });

    it('IT-14-26: создание подзаметки без авторизации', async () => {
        const { section } = await prepareSection();

        const response = await createSectionNote(
            null, section.id, noteData()
        );

        expect(response.status).toBe(401);
    });

    it('IT-14-27: согласованное сохранение структурированного содержимого', async () => {
        const { section } = await prepareSection();

        const content = {
            text: 'Test content',
            completed: true
        };

        const response = await createSectionNote(
            master, section.id,
            noteData({ content })
        );

        expect(response.status).toBe(201);
        expect(response.body.content).toEqual(content);
    });

    it('IT-14-28: получение списка заметок кампании', async () => {
        const note = await prepareNote();

        const response = await getNotes(master, campaign.id);

        expect(response.status).toBe(200);

        expect(
            response.body.map(x => x.id)
        ).toContain(note.id);
    });

    it('IT-14-29: получение пустого списка заметок', async () => {
        const targetCampaign = await prepareCampaign(
            master, world
        );

        const response = await getNotes(
            master, targetCampaign.id
        );

        expect(response.status).toBe(200);
        expect(response.body).toEqual([]);
    });

    it('IT-14-30: получение информации о разделе заметки', async () => {
        const { section } = await prepareSection();

        const created = await createNote(
            master, campaign.id,
            noteData({ section_id: section.id })
        );

        expect(created.status).toBe(201);

        const response = await getNotes(master, campaign.id);

        expect(response.status).toBe(200);

        const note = response.body.find(
            x => x.id === created.body.id
        );

        expect(note).toBeDefined();

        expect(note).toMatchObject({
            section_id: section.id,
            section_name: section.name,
            title: created.body.title,
            content: created.body.content
        });
    });

    it('IT-14-31: изоляция заметок разных кампаний', async () => {
        const own = await prepareNote();

        const another = await prepareNote(
            master, secondCampaign
        );

        const response = await getNotes(master, campaign.id);

        expect(response.status).toBe(200);

        const ids = response.body.map(x => x.id);

        expect(ids).toContain(own.id);
        expect(ids).not.toContain(another.id);
    });

    it('IT-14-32: получение заметок чужой кампании', async () => {
        await prepareNote(otherMaster, foreignCampaign);

        const response = await getNotes(
            master, foreignCampaign.id
        );

        expect(response.status).toBe(200);
        expect(response.body).toEqual([]);
    });

    it('IT-14-33: получение заметок кампании игроком через маршрут мастера', async () => {
        const response = await getNotes(player, campaign.id);

        expect(response.status).toBe(403);
    });

    it('IT-14-34: получение заметок без авторизации', async () => {
        const response = await getNotes(null, campaign.id);

        expect(response.status).toBe(401);
    });

    it('IT-14-35: получение всех подзаметок раздела', async () => {
        const { section, first_note } = await prepareSection();

        const second = await createSectionNote(
            master, section.id, noteData()
        );

        expect(second.status).toBe(201);

        const response = await getSectionNotes(
            master, section.id
        );

        expect(response.status).toBe(200);

        expect(response.body).toEqual([
            first_note,
            second.body
        ]);
    });

    it('IT-14-36: изоляция подзаметок разных разделов', async () => {
        const first = await prepareSection();
        const second = await prepareSection();

        const response = await getSectionNotes(
            master, first.section.id
        );

        expect(response.status).toBe(200);
        expect(response.body).toEqual([first.first_note]);

        expect(
            response.body.map(x => x.id)
        ).not.toContain(second.first_note.id);
    });

    it('IT-14-37: получение подзаметок чужого раздела', async () => {
        const { section } = await prepareSection(
            otherMaster, foreignCampaign
        );

        const response = await getSectionNotes(
            master, section.id
        );

        expect(response.status).toBe(200);
        expect(response.body).toEqual([]);
    });

    it('IT-14-38: получение подзаметок несуществующего раздела', async () => {
        const response = await getSectionNotes(master, -1);

        expect(response.status).toBe(200);
        expect(response.body).toEqual([]);
    });

    it('IT-14-39: получение подзаметок игроком через маршрут мастера', async () => {
        const { section } = await prepareSection();

        const response = await getSectionNotes(
            player, section.id
        );

        expect(response.status).toBe(403);
    });

    it('IT-14-40: сортировка заметок по порядку разделов', async () => {
        const targetCampaign = await prepareCampaign(
            master, world
        );

        const first = await prepareSection(
            master, targetCampaign
        );

        const second = await prepareSection(
            master, targetCampaign
        );

        const response = await getNotes(
            master, targetCampaign.id
        );

        expect(response.status).toBe(200);

        expect(response.body.map(x => x.section_id)).toEqual([
            first.section.id,
            second.section.id
        ]);
    });

    it('IT-14-41: обновление заголовка и содержимого', async () => {
        const note = await prepareNote();

        const response = await updateNote(master, note.id, {
            title: 'Updated note',
            content: 'Updated content'
        });

        expect(response.status).toBe(200);

        expect(response.body).toMatchObject({
            id: note.id,
            section_id: note.section_id,
            title: 'Updated note',
            content: { text: 'Updated content' }
        });

        expect(await getSavedNote(note)).toEqual(response.body);
    });

    it('IT-14-42: обновление только заголовка', async () => {
        const note = await prepareNote();

        const response = await updateNote(master, note.id, {
            title: 'Renamed note'
        });

        expect(response.status).toBe(200);
        expect(response.body.title).toBe('Renamed note');
        expect(response.body.content).toEqual(note.content);
    });

    it('IT-14-43: обновление только содержимого', async () => {
        const note = await prepareNote();

        const response = await updateNote(master, note.id, {
            content: 'Changed content'
        });

        expect(response.status).toBe(200);
        expect(response.body.title).toBe(note.title);

        expect(response.body.content).toEqual({
            text: 'Changed content'
        });
    });

    it('IT-14-44: очистка содержимого пустой строкой', async () => {
        const note = await prepareNote();

        const response = await updateNote(master, note.id, {
            content: ''
        });

        expect(response.status).toBe(200);
        expect(response.body.content).toEqual({ text: '' });
    });

    it('IT-14-45: очистка содержимого значением null', async () => {
        const note = await prepareNote();

        const response = await updateNote(master, note.id, {
            content: null
        });

        expect(response.status).toBe(200);
        expect(response.body.content).toEqual({ text: '' });
    });

    it('IT-14-46: обновление структурированного содержимого', async () => {
        const note = await prepareNote();

        const content = {
            text: 'Updated quest',
            completed: true,
            objectives: ['Objective 1', 'Objective 2']
        };

        const response = await updateNote(master, note.id, {
            content
        });

        expect(response.status).toBe(200);
        expect(response.body.content).toEqual(content);
    });

    it('IT-14-47: обновление времени изменения заметки', async () => {
        const note = await prepareNote();

        await queryAsUser(
            master.id,
            `UPDATE master_notes
             SET updated_at = '2000-01-01 00:00:00'
             WHERE id = $1`,
            [note.id]
        );

        const before = await getSavedNote(note);

        const response = await updateNote(master, note.id, {
            title: 'Changed title'
        });

        expect(response.status).toBe(200);

        expect(
            new Date(response.body.updated_at).getTime()
        ).toBeGreaterThan(
            new Date(before.updated_at).getTime()
        );

        expect(response.body.created_at).toBe(note.created_at);
    });

    it('IT-14-48: обновление чужой заметки', async () => {
        const note = await prepareNote(
            otherMaster, foreignCampaign
        );

        const response = await updateNote(master, note.id, {
            title: 'Unauthorized change'
        });

        expectDenied(response);

        expect(await getSavedNote(note, otherMaster))
            .toEqual(note);
    });

    it('IT-14-49: обновление заметки игроком', async () => {
        const note = await prepareNote();

        const response = await updateNote(player, note.id, {
            title: 'Unauthorized change'
        });

        expect(response.status).toBe(403);
        expect(await getSavedNote(note)).toEqual(note);
    });

    it('IT-14-50: обновление без авторизации', async () => {
        const note = await prepareNote();

        const response = await updateNote(null, note.id, {
            title: 'Unauthorized change'
        });

        expect(response.status).toBe(401);
    });

    it('IT-14-51: обновление несуществующей заметки', async () => {
        const response = await updateNote(master, -1, {
            title: 'Changed title'
        });

        expect(response.status).toBe(404);
    });

    it('IT-14-52: запрет изменения принадлежности заметки разделу', async () => {
        const note = await prepareNote();
        const another = await prepareSection();

        const response = await updateNote(master, note.id, {
            section_id: another.section.id,
            title: 'Changed title'
        });

        expect(response.status).toBe(200);
        expect(response.body.section_id).toBe(note.section_id);
    });

    it('IT-14-53: удаление заметки', async () => {
        const note = await prepareNote();

        const response = await deleteNote(master, note.id);

        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);

        const notes = await getSectionNotes(
            master, note.section_id
        );

        expect(notes.status).toBe(200);

        expect(notes.body.map(x => x.id))
            .not.toContain(note.id);
    });

    it('IT-14-54: удаление заметки не удаляет другие подзаметки', async () => {
        const { section, first_note } = await prepareSection();

        const second = await createSectionNote(
            master, section.id, noteData()
        );

        expect(second.status).toBe(201);

        const response = await deleteNote(
            master, second.body.id
        );

        expect(response.status).toBe(200);

        const notes = await getSectionNotes(
            master, section.id
        );

        expect(notes.status).toBe(200);
        expect(notes.body).toEqual([first_note]);
    });

    it('IT-14-55: удаление последней заметки сохраняет раздел', async () => {
        const { section, first_note } = await prepareSection();

        const response = await deleteNote(
            master, first_note.id
        );

        expect(response.status).toBe(200);

        const saved = await api(
            master, 'get',
            `/api/sections/${section.id}`
        );

        expect(saved.status).toBe(200);
        expect(saved.body.id).toBe(section.id);

        const notes = await getSectionNotes(
            master, section.id
        );

        expect(notes.status).toBe(200);
        expect(notes.body).toEqual([]);
    });

    it('IT-14-56: повторное удаление заметки', async () => {
        const note = await prepareNote();

        const first = await deleteNote(master, note.id);
        expect(first.status).toBe(200);

        const second = await deleteNote(master, note.id);
        expect(second.status).toBe(404);
    });

    it('IT-14-57: удаление чужой заметки', async () => {
        const note = await prepareNote(
            otherMaster, foreignCampaign
        );

        const response = await deleteNote(master, note.id);

        expectDenied(response);

        expect(await getSavedNote(note, otherMaster))
            .toEqual(note);
    });

    it('IT-14-58: удаление заметки игроком', async () => {
        const note = await prepareNote();

        const response = await deleteNote(player, note.id);

        expect(response.status).toBe(403);
        expect(await getSavedNote(note)).toEqual(note);
    });

    it('IT-14-59: удаление заметки без авторизации', async () => {
        const note = await prepareNote();

        const response = await deleteNote(null, note.id);

        expect(response.status).toBe(401);
    });

    it('IT-14-60: удаление несуществующей заметки', async () => {
        const response = await deleteNote(master, -1);

        expect(response.status).toBe(404);
    });

    it('IT-14-61: заголовок состоит из пробелов', async () => {
        const { section } = await prepareSection();

        const response = await createNote(
            master, campaign.id,
            noteData({
                section_id: section.id,
                title: '   '
            })
        );

        expect(response.status).toBe(400);
    });

    it('IT-14-62: заголовок является числом', async () => {
        const { section } = await prepareSection();

        const response = await createNote(
            master, campaign.id,
            noteData({
                section_id: section.id,
                title: 123
            })
        );

        expect(response.status).toBe(400);
    });

    it('IT-14-63: подзаметка с пробельным заголовком', async () => {
        const { section } = await prepareSection();

        const response = await createSectionNote(
            master, section.id,
            noteData({ title: '   ' })
        );

        expect(response.status).toBe(400);
    });

    it('IT-14-64: подзаметка с числовым заголовком', async () => {
        const { section } = await prepareSection();

        const response = await createSectionNote(
            master, section.id,
            noteData({ title: 123 })
        );

        expect(response.status).toBe(400);
    });

    it('IT-14-65: обновление заголовка до пустой строки', async () => {
        const note = await prepareNote();

        const response = await updateNote(master, note.id, {
            title: ''
        });

        expect(response.status).toBe(400);
        expect(await getSavedNote(note)).toEqual(note);
    });

    it('IT-14-66: обновление заголовка до пробельной строки', async () => {
        const note = await prepareNote();

        const response = await updateNote(master, note.id, {
            title: '   '
        });

        expect(response.status).toBe(400);
        expect(await getSavedNote(note)).toEqual(note);
    });

    it('IT-14-67: обновление заголовка до числового значения', async () => {
        const note = await prepareNote();

        const response = await updateNote(master, note.id, {
            title: 123
        });

        expect(response.status).toBe(400);
        expect(await getSavedNote(note)).toEqual(note);
    });

    it('IT-14-68: некорректный строковый ID раздела', async () => {
        const { section } = await prepareSection();

        const response = await createNote(
            master, campaign.id,
            noteData({
                section_id: `${section.id}abc`
            })
        );

        expect(response.status).toBe(400);
    });

    it('IT-14-69: нулевой ID раздела не запускает автоматический выбор', async () => {
        const targetCampaign = await prepareCampaign(
            master, world
        );

        const response = await createNote(
            master, targetCampaign.id,
            noteData({ section_id: 0 })
        );

        expect(response.status).toBe(400);

        const sections = await getSections(
            master, targetCampaign.id
        );

        expect(sections.status).toBe(200);
        expect(sections.body).toEqual([]);
    });

    it('IT-14-70: логическое значение вместо ID раздела', async () => {
        const response = await createNote(
            master, campaign.id,
            noteData({ section_id: true })
        );

        expect(response.status).toBe(400);
    });

    it('IT-14-71: отрицательный ID раздела', async () => {
        const response = await createNote(
            master, campaign.id,
            noteData({ section_id: -1 })
        );

        expect(response.status).toBe(400);
    });

    it('IT-14-72: строковый числовой ID раздела', async () => {
        const { section } = await prepareSection();

        const response = await createNote(
            master, campaign.id,
            noteData({
                section_id: String(section.id)
            })
        );

        expect(response.status).toBe(201);
        expect(response.body.section_id).toBe(section.id);
    });

    it('IT-14-73: увеличение счётчика подзаметок', async () => {
        const { section } = await prepareSection();

        const response = await createSectionNote(
            master, section.id, noteData()
        );

        expect(response.status).toBe(201);

        const sections = await getSections(
            master, campaign.id
        );

        expect(sections.status).toBe(200);

        const saved = sections.body.find(
            x => x.id === section.id
        );

        expect(saved).toBeDefined();
        expect(Number(saved.notes_count)).toBe(2);
    });

    it('IT-14-74: уменьшение счётчика подзаметок', async () => {
        const { section } = await prepareSection();

        const created = await createSectionNote(
            master, section.id, noteData()
        );

        expect(created.status).toBe(201);

        const deleted = await deleteNote(
            master, created.body.id
        );

        expect(deleted.status).toBe(200);

        const sections = await getSections(
            master, campaign.id
        );

        expect(sections.status).toBe(200);

        const saved = sections.body.find(
            x => x.id === section.id
        );

        expect(saved).toBeDefined();
        expect(Number(saved.notes_count)).toBe(1);
    });

    it('IT-14-75: обновление содержимого первой подзаметки в списке разделов', async () => {
        const { section, first_note } = await prepareSection();

        const updated = await updateNote(
            master, first_note.id,
            { content: 'Updated preview' }
        );

        expect(updated.status).toBe(200);

        const sections = await getSections(
            master, campaign.id
        );

        expect(sections.status).toBe(200);

        const saved = sections.body.find(
            x => x.id === section.id
        );

        expect(saved).toBeDefined();
        expect(saved.first_note_id).toBe(first_note.id);
        expect(saved.first_note_content).toBe('Updated preview');
    });

    it('IT-14-76: изменение первой подзаметки после удаления прежней', async () => {
        const { section, first_note } = await prepareSection();

        const second = await createSectionNote(
            master, section.id,
            noteData({ content: 'Second preview' })
        );

        expect(second.status).toBe(201);

        const deleted = await deleteNote(
            master, first_note.id
        );

        expect(deleted.status).toBe(200);

        const sections = await getSections(
            master, campaign.id
        );

        expect(sections.status).toBe(200);

        const saved = sections.body.find(
            x => x.id === section.id
        );

        expect(saved).toBeDefined();
        expect(saved.first_note_id).toBe(second.body.id);
        expect(saved.first_note_content).toBe('Second preview');
        expect(Number(saved.notes_count)).toBe(1);
    });

    it('IT-14-77: отсутствие первой подзаметки в пустом разделе', async () => {
        const { section, first_note } = await prepareSection();

        const deleted = await deleteNote(
            master, first_note.id
        );

        expect(deleted.status).toBe(200);

        const sections = await getSections(
            master, campaign.id
        );

        expect(sections.status).toBe(200);

        const saved = sections.body.find(
            x => x.id === section.id
        );

        expect(saved).toBeDefined();
        expect(Number(saved.notes_count)).toBe(0);
        expect(saved.first_note_id).toBeNull();
        expect(saved.first_note_content).toBeNull();
    });

    it('IT-14-78: сохранение настроек видимости при изменении заметки', async () => {
        const { section, first_note } = await prepareSection();

        const visibility = await api(
            master, 'patch',
            `/api/sections/${section.id}/visibility`
        ).send({
            visible_to_all: false,
            user_ids: [player.id]
        });

        expect(visibility.status).toBe(200);

        const updated = await updateNote(
            master, first_note.id,
            {
                title: 'Updated title',
                content: 'Updated content'
            }
        );

        expect(updated.status).toBe(200);

        const sections = await getSections(
            master, campaign.id
        );

        expect(sections.status).toBe(200);

        const saved = sections.body.find(
            x => x.id === section.id
        );

        expect(saved).toBeDefined();
        expect(saved.visibility).toBe('private');
        expect(saved.visible_user_ids).toEqual([player.id]);
    });
});


describe('IT-14 — Дополнительные проверки', () => {

    it.each([
        ['IT-14-79', true],
        ['IT-14-80', null],
        ['IT-14-81', ['Title']],
        ['IT-14-82', {}]
    ])('%s: некорректный тип заголовка', async (id, title) => {
        const { section } = await prepareSection();

        const response = await createNote(
            master, campaign.id,
            noteData({
                section_id: section.id,
                title
            })
        );

        expect(response.status).toBe(400);
    });

    it.each([
        ['IT-14-83', 'Я'],
        ['IT-14-84', 'Я'.repeat(199)],
        ['IT-14-85', 'Я'.repeat(200)]
    ])('%s: допустимая длина заголовка', async (id, title) => {
        const note = await prepareNote(
            master, campaign, { title }
        );

        expect(note.title).toBe(title);
        expect((await getSavedNote(note)).title).toBe(title);
    });

    it('IT-14-86: заголовок длиной 201 символ', async () => {
        const { section } = await prepareSection();

        const response = await createNote(
            master, campaign.id,
            noteData({
                section_id: section.id,
                title: 'Я'.repeat(201)
            })
        );

        expect(response.status).toBe(400);
    });

    it('IT-14-87: удаление пробелов по краям заголовка', async () => {
        const note = await prepareNote(
            master, campaign,
            { title: '  Test title  ' }
        );

        expect(note.title).toBe('Test title');
    });

    it.each([
        ['IT-14-88', true],
        ['IT-14-89', null],
        ['IT-14-90', ['Title']],
        ['IT-14-91', {}],
        ['IT-14-92', 'Я'.repeat(201)]
    ])('%s: некорректный заголовок подзаметки', async (id, title) => {
        const { section } = await prepareSection();

        const response = await createSectionNote(
            master, section.id,
            noteData({ title })
        );

        expect(response.status).toBe(400);
    });

    it('IT-14-93: заголовок подзаметки длиной 200 символов', async () => {
        const { section } = await prepareSection();
        const title = 'Я'.repeat(200);

        const response = await createSectionNote(
            master, section.id,
            noteData({ title })
        );

        expect(response.status).toBe(201);
        expect(response.body.title).toBe(title);
    });

    it('IT-14-94: удаление пробелов из заголовка подзаметки', async () => {
        const { section } = await prepareSection();

        const response = await createSectionNote(
            master, section.id,
            noteData({ title: '  Test title  ' })
        );

        expect(response.status).toBe(201);
        expect(response.body.title).toBe('Test title');
    });

    it.each([
        ['IT-14-95', true],
        ['IT-14-96', null],
        ['IT-14-97', ['Title']],
        ['IT-14-98', {}],
        ['IT-14-99', 'Я'.repeat(201)]
    ])('%s: некорректный заголовок при обновлении', async (id, title) => {
        const note = await prepareNote();

        const response = await updateNote(master, note.id, {
            title,
            content: 'Unauthorized change'
        });

        expect(response.status).toBe(400);
        expect(await getSavedNote(note)).toEqual(note);
    });

    it('IT-14-100: обновление заголовка до 200 символов', async () => {
        const note = await prepareNote();
        const title = 'Я'.repeat(200);

        const response = await updateNote(master, note.id, {
            title
        });

        expect(response.status).toBe(200);
        expect(response.body.title).toBe(title);
        expect(response.body.content).toEqual(note.content);
    });

    it('IT-14-101: удаление пробелов при обновлении заголовка', async () => {
        const note = await prepareNote();

        const response = await updateNote(master, note.id, {
            title: '  Updated title  '
        });

        expect(response.status).toBe(200);
        expect(response.body.title).toBe('Updated title');
    });

    it.each([
        ['IT-14-102', 1.5],
        ['IT-14-103', ''],
        ['IT-14-104', 'abc'],
        ['IT-14-105', [1]],
        ['IT-14-106', {}],
        ['IT-14-107', 2147483648],
        ['IT-14-108', false]
    ])('%s: некорректный ID раздела', async (id, sectionId) => {
        const targetCampaign = await prepareCampaign(
            master, world
        );

        const response = await createNote(
            master, targetCampaign.id,
            noteData({ section_id: sectionId })
        );

        expect(response.status).toBe(400);

        const sections = await getSections(
            master, targetCampaign.id
        );

        expect(sections.status).toBe(200);
        expect(sections.body).toEqual([]);
    });

    it.each([
        ['IT-14-109', 0],
        ['IT-14-110', -1],
        ['IT-14-111', 1.5],
        ['IT-14-112', '15abc'],
        ['IT-14-113', 'abc'],
        ['IT-14-114', 2147483648]
    ])('%s: некорректный ID кампании', async (id, campaignId) => {
        const response = await createNote(
            master, campaignId, noteData()
        );

        expect(response.status).toBe(400);
    });

    it.each([
        ['IT-14-115', 0],
        ['IT-14-116', -1],
        ['IT-14-117', 1.5],
        ['IT-14-118', '15abc'],
        ['IT-14-119', 'abc'],
        ['IT-14-120', 2147483648]
    ])('%s: некорректный ID раздела в маршруте подзаметок', async (id, sectionId) => {
        const response = await createSectionNote(
            master, sectionId, noteData()
        );

        expect(response.status).toBe(400);
    });

    it.each([
        ['IT-14-121', 0, { text: 0 }],
        ['IT-14-122', false, { text: false }],
        ['IT-14-123', [], []],
        ['IT-14-124', {}, {}],
        ['IT-14-125', ['First', 'Second'], ['First', 'Second']],
        ['IT-14-126', null, { text: '' }],
        ['IT-14-127', '', { text: '' }],
        ['IT-14-128', 'Строка\n"Цитата"', { text: 'Строка\n"Цитата"' }]
    ])('%s: согласованная сериализация содержимого', async (id, content, expected) => {
        const { section } = await prepareSection();

        const first = await createNote(
            master, campaign.id,
            noteData({
                section_id: section.id,
                content
            })
        );

        expect(first.status).toBe(201);
        expect(first.body.content).toEqual(expected);

        const second = await createSectionNote(
            master, section.id,
            noteData({ content })
        );

        expect(second.status).toBe(201);
        expect(second.body.content).toEqual(expected);

        expect((await getSavedNote(first.body)).content)
            .toEqual(expected);

        expect((await getSavedNote(second.body)).content)
            .toEqual(expected);
    });

    it.each([
        ['IT-14-129', 0, { text: 0 }],
        ['IT-14-130', false, { text: false }],
        ['IT-14-131', [], []],
        ['IT-14-132', {}, {}]
    ])('%s: сериализация содержимого при обновлении', async (id, content, expected) => {
        const note = await prepareNote();

        const response = await updateNote(master, note.id, {
            content
        });

        expect(response.status).toBe(200);
        expect(response.body.content).toEqual(expected);
        expect(response.body.title).toBe(note.title);

        expect((await getSavedNote(note)).content)
            .toEqual(expected);
    });

    it('IT-14-133: некорректный заголовок не создаёт раздел Основное', async () => {
        const targetCampaign = await prepareCampaign(
            master, world
        );

        const response = await createNote(
            master, targetCampaign.id,
            noteData({ title: '   ' })
        );

        expect(response.status).toBe(400);

        const sections = await getSections(
            master, targetCampaign.id
        );

        expect(sections.status).toBe(200);
        expect(sections.body).toEqual([]);
    });

    it('IT-14-134: некорректный заголовок не создаёт лишнюю подзаметку', async () => {
        const { section } = await prepareSection();

        const before = await getSectionNotes(
            master, section.id
        );

        expect(before.status).toBe(200);

        const response = await createSectionNote(
            master, section.id,
            noteData({ title: 'Я'.repeat(201) })
        );

        expect(response.status).toBe(400);

        const after = await getSectionNotes(
            master, section.id
        );

        expect(after.status).toBe(200);
        expect(after.body).toEqual(before.body);
    });

    it('IT-14-135: чужая кампания не позволяет создать заметку в собственном разделе', async () => {
        const { section } = await prepareSection();

        const before = await getSectionNotes(
            master, section.id
        );

        expect(before.status).toBe(200);

        const response = await createNote(
            master, foreignCampaign.id,
            noteData({ section_id: section.id })
        );

        expectDenied(response);

        const after = await getSectionNotes(
            master, section.id
        );

        expect(after.status).toBe(200);
        expect(after.body).toEqual(before.body);
    });

    it('IT-14-136: обновление без полей сохраняет заголовок и содержимое', async () => {
        const note = await prepareNote();

        const response = await updateNote(
            master, note.id, {}
        );

        expect(response.status).toBe(200);
        expect(response.body.title).toBe(note.title);
        expect(response.body.content).toEqual(note.content);
        expect(response.body.section_id).toBe(note.section_id);
    });

    it('IT-14-137: запрет изменения ID заметки', async () => {
        const note = await prepareNote();
        const another = await prepareNote();

        const response = await updateNote(master, note.id, {
            id: another.id,
            title: 'Updated title'
        });

        expect(response.status).toBe(200);
        expect(response.body.id).toBe(note.id);
        expect(await getSavedNote(another)).toEqual(another);
    });

    it('IT-14-138: сохранение специальных символов в заголовке', async () => {
        const title = 'Квест №1: "Тайна мага"';

        const note = await prepareNote(
            master, campaign, { title }
        );

        expect(note.title).toBe(title);
        expect((await getSavedNote(note)).title).toBe(title);
    });
});
