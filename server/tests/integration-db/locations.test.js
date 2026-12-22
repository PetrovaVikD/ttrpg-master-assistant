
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

function locationData(overrides = {}) {
    return {
        name: `Test location ${randomUUID()}`,
        level: 'location',
        description: 'Описание тестовой локации',
        ...overrides
    };
}

function createLocation(user, worldId, data) {
    return api(user, 'post',
        `/api/worlds/${worldId}/locations`
    ).send(data);
}

async function prepareLocation(
    owner = master,
    targetWorld = world,
    overrides = {}
) {
    const response = await createLocation(
        owner,
        targetWorld.id,
        locationData(overrides)
    );

    expect(
        response.status,
        JSON.stringify(response.body)
    ).toBe(201);

    return response.body;
}

function getLocation(user, id) {
    return api(user, 'get', `/api/locations/${id}`);
}

function getLocations(user, worldId) {
    return api(user, 'get',
        `/api/worlds/${worldId}/locations`
    );
}

function updateLocation(user, id, data) {
    return api(user, 'put',
        `/api/locations/${id}`
    ).send(data);
}

function deleteLocation(user, id) {
    return api(user, 'delete', `/api/locations/${id}`);
}

function setVisibility(user, id, data) {
    return api(user, 'patch',
        `/api/locations/${id}/visibility`
    ).send(data);
}

async function getSavedLocation(id, owner = master) {
    const response = await getLocation(owner, id);
    expect(response.status).toBe(200);

    return response.body;
}

// Получение настроек видимости непосредственно из БД
async function getVisibility(id, owner = master) {
    const location = await getSavedLocation(id, owner);

    const result = await queryAsUser(
        owner.id,
        `SELECT campaign_id
         FROM campaign_visible_locations
         WHERE location_id = $1
         ORDER BY campaign_id`,
        [id]
    );

    return {
        visible_to_all: location.is_visible_to_players,
        campaign_ids: result.rows.map(row => row.campaign_id)
    };
}

function expectDenied(response) {
    expect(
        [403, 404],
        JSON.stringify(response.body)
    ).toContain(response.status);
}

// Подготовка иерархии из четырёх уровней
async function prepareHierarchy() {
    const country = await prepareLocation(master, world, {
        level: 'country'
    });

    const region = await prepareLocation(master, world, {
        level: 'region',
        parent_id: country.id
    });

    const city = await prepareLocation(master, world, {
        level: 'city',
        parent_id: region.id
    });

    const location = await prepareLocation(master, world, {
        level: 'location',
        parent_id: city.id
    });

    return { country, region, city, location };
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

    foreignCampaign = await prepareCampaign(
        otherMaster,
        foreignWorld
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

describe('IT-12 — Локации', () => {

    it('IT-12-01: создание страны', async () => {
        const data = locationData({
            level: 'country'
        });

        const response = await createLocation(
            master, world.id, data
        );

        expect(response.status).toBe(201);

        expect(response.body).toMatchObject({
            ...data,
            world_id: world.id,
            parent_id: null,
            is_visible_to_players: false
        });

        expect(
            await getSavedLocation(response.body.id)
        ).toEqual(response.body);
    });

    it('IT-12-02: создание региона внутри страны', async () => {
        const country = await prepareLocation(master, world, {
            level: 'country'
        });

        const region = await prepareLocation(master, world, {
            level: 'region',
            parent_id: country.id
        });

        expect(region.parent_id).toBe(country.id);
    });

    it('IT-12-03: создание города внутри региона', async () => {
        const region = await prepareLocation(master, world, {
            level: 'region'
        });

        const city = await prepareLocation(master, world, {
            level: 'city',
            parent_id: region.id
        });

        expect(city.parent_id).toBe(region.id);
    });

    it('IT-12-04: создание локации внутри города', async () => {
        const city = await prepareLocation(master, world, {
            level: 'city'
        });

        const location = await prepareLocation(master, world, {
            parent_id: city.id
        });

        expect(location.parent_id).toBe(city.id);
    });

    it('IT-12-05: создание полной иерархии', async () => {
        const tree = await prepareHierarchy();

        expect(tree.country.parent_id).toBeNull();
        expect(tree.region.parent_id).toBe(tree.country.id);
        expect(tree.city.parent_id).toBe(tree.region.id);
        expect(tree.location.parent_id).toBe(tree.city.id);
    });

    it('IT-12-06: минимальный набор полей', async () => {
        const response = await createLocation(master, world.id, {
            name: 'Minimal location',
            level: 'location'
        });

        expect(response.status).toBe(201);

        expect(response.body).toMatchObject({
            name: 'Minimal location',
            level: 'location',
            parent_id: null,
            description: null,
            image_path: null,
            is_visible_to_players: false
        });
    });

    it('IT-12-07: создание без имени', async () => {
        const response = await createLocation(master, world.id, {
            level: 'country'
        });

        expect(response.status).toBe(400);
    });

    it('IT-12-08: создание без уровня', async () => {
        const response = await createLocation(master, world.id, {
            name: 'Test location'
        });

        expect(response.status).toBe(400);
    });

    it('IT-12-09: недопустимый уровень', async () => {
        const response = await createLocation(master, world.id,
            locationData({ level: 'invalid' })
        );

        expect(response.status).toBe(400);
    });

    it('IT-12-10: создание в чужом мире', async () => {
        const response = await createLocation(
            master, foreignWorld.id, locationData()
        );

        expectDenied(response);
    });

    it('IT-12-11: создание локации игроком', async () => {
        const response = await createLocation(
            player, world.id, locationData()
        );

        expect(response.status).toBe(403);
    });

    it('IT-12-12: создание без авторизации', async () => {
        const response = await createLocation(
            null, world.id, locationData()
        );

        expect(response.status).toBe(401);
    });

    it('IT-12-13: страна не имеет родителя', async () => {
        const parent = await prepareLocation(master, world, {
            level: 'country'
        });

        const country = await prepareLocation(master, world, {
            level: 'country',
            parent_id: parent.id
        });

        expect(country.parent_id).toBeNull();
    });

    it('IT-12-14: вложенность регионов', async () => {
        const parent = await prepareLocation(master, world, {
            level: 'region'
        });

        const child = await prepareLocation(master, world, {
            level: 'region',
            parent_id: parent.id
        });

        expect(child.parent_id).toBe(parent.id);
    });

    it('IT-12-15: вложенность городов', async () => {
        const parent = await prepareLocation(master, world, {
            level: 'city'
        });

        const child = await prepareLocation(master, world, {
            level: 'city',
            parent_id: parent.id
        });

        expect(child.parent_id).toBe(parent.id);
    });

    it('IT-12-16: вложенность обычных локаций', async () => {
        const parent = await prepareLocation();

        const child = await prepareLocation(master, world, {
            parent_id: parent.id
        });

        expect(child.parent_id).toBe(parent.id);
    });

    it('IT-12-17: город непосредственно внутри страны', async () => {
        const country = await prepareLocation(master, world, {
            level: 'country'
        });

        const city = await prepareLocation(master, world, {
            level: 'city',
            parent_id: country.id
        });

        expect(city.parent_id).toBe(country.id);
    });

    it('IT-12-18: регион без родителя', async () => {
        const region = await prepareLocation(master, world, {
            level: 'region'
        });

        expect(region.parent_id).toBeNull();
    });

    it('IT-12-19: город без родителя', async () => {
        const city = await prepareLocation(master, world, {
            level: 'city'
        });

        expect(city.parent_id).toBeNull();
    });

    it('IT-12-20: запрет размещения региона внутри города', async () => {
        const city = await prepareLocation(master, world, {
            level: 'city'
        });

        const response = await createLocation(master, world.id,
            locationData({
                level: 'region',
                parent_id: city.id
            })
        );

        expect(response.status).toBe(400);
    });

    it('IT-12-21: запрет размещения города внутри обычной локации', async () => {
        const parent = await prepareLocation();

        const response = await createLocation(master, world.id,
            locationData({
                level: 'city',
                parent_id: parent.id
            })
        );

        expect(response.status).toBe(400);
    });

    it('IT-12-22: несуществующий родитель', async () => {
        const response = await createLocation(master, world.id,
            locationData({ parent_id: -1 })
        );

        expect(response.status).toBe(400);
    });

    it('IT-12-23: родитель из чужого мира', async () => {
        const parent = await prepareLocation(
            otherMaster, foreignWorld
        );

        const response = await createLocation(master, world.id,
            locationData({ parent_id: parent.id })
        );

        expect(response.status).toBe(400);
    });

    it('IT-12-24: родитель из другого собственного мира', async () => {
        const anotherWorld = await prepareWorld(master);

        const parent = await prepareLocation(
            master, anotherWorld
        );

        const response = await createLocation(master, world.id,
            locationData({ parent_id: parent.id })
        );

        expect(response.status).toBe(400);
    });

    it('IT-12-25: строковый идентификатор родителя', async () => {
        const parent = await prepareLocation();

        const child = await prepareLocation(master, world, {
            parent_id: String(parent.id)
        });

        expect(child.parent_id).toBe(parent.id);
    });

    it('IT-12-26: некорректный идентификатор родителя', async () => {
        const parent = await prepareLocation();

        const response = await createLocation(master, world.id,
            locationData({
                parent_id: `${parent.id}abc`
            })
        );

        expect(response.status).toBe(400);
    });

    it('IT-12-27: получение списка локаций', async () => {
        const tree = await prepareHierarchy();

        const response = await getLocations(master, world.id);
        expect(response.status).toBe(200);

        const ids = response.body.map(x => x.id);

        for (const location of Object.values(tree)) {
            expect(ids).toContain(location.id);
        }
    });

    it('IT-12-28: сортировка по уровням', async () => {
        await prepareHierarchy();

        const response = await getLocations(master, world.id);
        expect(response.status).toBe(200);

        const levels = {
            country: 1,
            region: 2,
            city: 3,
            location: 4
        };

        const actual = response.body.map(x => levels[x.level]);

        expect(actual).toEqual(
            [...actual].sort((a, b) => a - b)
        );
    });

    it('IT-12-29: изоляция локаций разных миров', async () => {
        const own = await prepareLocation();

        const foreign = await prepareLocation(
            otherMaster, foreignWorld
        );

        const response = await getLocations(master, world.id);
        expect(response.status).toBe(200);

        const ids = response.body.map(x => x.id);

        expect(ids).toContain(own.id);
        expect(ids).not.toContain(foreign.id);
    });

    it('IT-12-30: получение локации по ID', async () => {
        const location = await prepareLocation();

        expect(
            await getSavedLocation(location.id)
        ).toEqual(location);
    });

    it('IT-12-31: получение чужой локации', async () => {
        const location = await prepareLocation(
            otherMaster, foreignWorld
        );

        const response = await getLocation(master, location.id);

        expect(response.status).toBe(404);
    });

    it('IT-12-32: получение несуществующей локации', async () => {
        const response = await getLocation(master, -1);

        expect(response.status).toBe(404);
    });

    it('IT-12-33: получение списка без авторизации', async () => {
        const response = await getLocations(null, world.id);

        expect(response.status).toBe(401);
    });

    it('IT-12-34: обновление основных полей', async () => {
        const location = await prepareLocation();

        const changes = {
            name: 'Updated location',
            description: 'Новое описание',
            is_visible_to_players: true
        };

        const response = await updateLocation(
            master, location.id, changes
        );

        expect(response.status).toBe(200);
        expect(response.body).toMatchObject(changes);

        expect(
            await getSavedLocation(location.id)
        ).toMatchObject(changes);
    });

    it('IT-12-35: сохранение родителя при частичном обновлении', async () => {
        const tree = await prepareHierarchy();

        const response = await updateLocation(
            master, tree.city.id,
            { name: 'Renamed city' }
        );

        expect(response.status).toBe(200);

        expect(response.body.parent_id).toBe(tree.region.id);
        expect(response.body.level).toBe('city');
    });

    it('IT-12-36: перенос локации к другому родителю', async () => {
        const tree = await prepareHierarchy();

        const newCity = await prepareLocation(master, world, {
            level: 'city'
        });

        const response = await updateLocation(
            master, tree.location.id,
            { parent_id: newCity.id }
        );

        expect(response.status).toBe(200);
        expect(response.body.parent_id).toBe(newCity.id);
    });

    it('IT-12-37: явное удаление родительской связи', async () => {
        const tree = await prepareHierarchy();

        const response = await updateLocation(
            master, tree.city.id,
            { parent_id: null }
        );

        expect(response.status).toBe(200);
        expect(response.body.parent_id).toBeNull();
    });

    it('IT-12-38: изменение уровня на country', async () => {
        const tree = await prepareHierarchy();

        const response = await updateLocation(
            master, tree.location.id,
            { level: 'country' }
        );

        expect(response.status).toBe(200);
        expect(response.body.level).toBe('country');
        expect(response.body.parent_id).toBeNull();
    });

    it('IT-12-39: недопустимый уровень при обновлении', async () => {
        const location = await prepareLocation();

        const response = await updateLocation(
            master, location.id,
            { level: 'invalid' }
        );

        expect(response.status).toBe(400);

        expect(
            await getSavedLocation(location.id)
        ).toEqual(location);
    });

    it('IT-12-40: недопустимый уровень родителя при обновлении', async () => {
        const region = await prepareLocation(master, world, {
            level: 'region'
        });

        const city = await prepareLocation(master, world, {
            level: 'city'
        });

        const response = await updateLocation(
            master, region.id,
            { parent_id: city.id }
        );

        expect(response.status).toBe(400);

        expect(
            await getSavedLocation(region.id)
        ).toEqual(region);
    });

    it('IT-12-41: перенос к родителю из чужого мира', async () => {
        const location = await prepareLocation();

        const foreign = await prepareLocation(
            otherMaster, foreignWorld
        );

        const response = await updateLocation(
            master, location.id,
            { parent_id: foreign.id }
        );

        expect(response.status).toBe(400);

        expect(
            await getSavedLocation(location.id)
        ).toEqual(location);
    });

    it('IT-12-42: обновление чужой локации', async () => {
        const location = await prepareLocation(
            otherMaster, foreignWorld
        );

        const response = await updateLocation(
            master, location.id,
            { name: 'Unauthorized change' }
        );

        expectDenied(response);

        expect(
            await getSavedLocation(location.id, otherMaster)
        ).toEqual(location);
    });

    it('IT-12-43: обновление локации игроком', async () => {
        const location = await prepareLocation();

        const response = await updateLocation(
            player, location.id,
            { name: 'Unauthorized change' }
        );

        expect(response.status).toBe(403);

        expect(
            await getSavedLocation(location.id)
        ).toEqual(location);
    });

    it('IT-12-44: обновление без авторизации', async () => {
        const location = await prepareLocation();

        const response = await updateLocation(
            null, location.id,
            { name: 'Unauthorized change' }
        );

        expect(response.status).toBe(401);

        expect(
            await getSavedLocation(location.id)
        ).toEqual(location);
    });

    it('IT-12-45: удаление отдельной локации', async () => {
        const location = await prepareLocation();

        const response = await deleteLocation(master, location.id);

        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);
        expect(response.body.deleted_count).toBe(1);

        const saved = await getLocation(master, location.id);
        expect(saved.status).toBe(404);
    });

    it('IT-12-46: удаление всей иерархии', async () => {
        const tree = await prepareHierarchy();

        const response = await deleteLocation(
            master, tree.country.id
        );

        expect(response.status).toBe(200);
        expect(response.body.deleted_count).toBe(4);

        for (const location of Object.values(tree)) {
            const saved = await getLocation(master, location.id);
            expect(saved.status).toBe(404);
        }
    });

    it('IT-12-47: удаление части иерархии', async () => {
        const tree = await prepareHierarchy();

        const response = await deleteLocation(
            master, tree.city.id
        );

        expect(response.status).toBe(200);
        expect(response.body.deleted_count).toBe(2);

        expect(
            (await getLocation(master, tree.city.id)).status
        ).toBe(404);

        expect(
            (await getLocation(master, tree.location.id)).status
        ).toBe(404);

        expect(
            (await getLocation(master, tree.region.id)).status
        ).toBe(200);

        expect(
            (await getLocation(master, tree.country.id)).status
        ).toBe(200);
    });

    it('IT-12-48: сохранение соседних ветвей при удалении', async () => {
        const tree = await prepareHierarchy();

        const anotherCity = await prepareLocation(master, world, {
            level: 'city',
            parent_id: tree.region.id
        });

        const response = await deleteLocation(
            master, tree.city.id
        );

        expect(response.status).toBe(200);
        expect(response.body.deleted_count).toBe(2);

        expect(
            await getSavedLocation(anotherCity.id)
        ).toEqual(anotherCity);
    });

    it('IT-12-49: повторное удаление', async () => {
        const location = await prepareLocation();

        const first = await deleteLocation(master, location.id);
        expect(first.status).toBe(200);

        const second = await deleteLocation(master, location.id);
        expect(second.status).toBe(404);
    });

    it('IT-12-50: удаление чужой локации', async () => {
        const location = await prepareLocation(
            otherMaster, foreignWorld
        );

        const response = await deleteLocation(master, location.id);

        expectDenied(response);

        expect(
            await getSavedLocation(location.id, otherMaster)
        ).toEqual(location);
    });

    it('IT-12-51: удаление локации игроком', async () => {
        const location = await prepareLocation();

        const response = await deleteLocation(player, location.id);

        expect(response.status).toBe(403);

        expect(
            await getSavedLocation(location.id)
        ).toEqual(location);
    });

    it('IT-12-52: удаление без авторизации', async () => {
        const location = await prepareLocation();

        const response = await deleteLocation(null, location.id);

        expect(response.status).toBe(401);

        expect(
            await getSavedLocation(location.id)
        ).toEqual(location);
    });

    it('IT-12-53: включение глобальной видимости', async () => {
        const location = await prepareLocation();

        const response = await setVisibility(master, location.id, {
            visible_to_all: true,
            campaign_ids: []
        });

        expect(response.status).toBe(200);

        expect(await getVisibility(location.id)).toEqual({
            visible_to_all: true,
            campaign_ids: []
        });
    });

    it('IT-12-54: видимость для одной кампании', async () => {
        const location = await prepareLocation();

        const response = await setVisibility(master, location.id, {
            visible_to_all: false,
            campaign_ids: [campaign.id]
        });

        expect(response.status).toBe(200);

        expect(await getVisibility(location.id)).toEqual({
            visible_to_all: false,
            campaign_ids: [campaign.id]
        });
    });

    it('IT-12-55: видимость для нескольких кампаний', async () => {
        const location = await prepareLocation();

        const response = await setVisibility(master, location.id, {
            visible_to_all: false,
            campaign_ids: [campaign.id, secondCampaign.id]
        });

        expect(response.status).toBe(200);

        const saved = await getVisibility(location.id);

        expect(saved.visible_to_all).toBe(false);

        expect(saved.campaign_ids).toEqual(
            [campaign.id, secondCampaign.id].sort((a, b) => a - b)
        );
    });

    it('IT-12-56: отключение видимости', async () => {
        const location = await prepareLocation();

        const first = await setVisibility(master, location.id, {
            visible_to_all: false,
            campaign_ids: [campaign.id]
        });

        expect(first.status).toBe(200);

        const second = await setVisibility(master, location.id, {
            visible_to_all: false,
            campaign_ids: []
        });

        expect(second.status).toBe(200);

        expect(await getVisibility(location.id)).toEqual({
            visible_to_all: false,
            campaign_ids: []
        });
    });

    it('IT-12-57: глобальная видимость удаляет отдельные связи', async () => {
        const location = await prepareLocation();

        const first = await setVisibility(master, location.id, {
            visible_to_all: false,
            campaign_ids: [campaign.id]
        });

        expect(first.status).toBe(200);

        const second = await setVisibility(master, location.id, {
            visible_to_all: true,
            campaign_ids: []
        });

        expect(second.status).toBe(200);

        expect(await getVisibility(location.id)).toEqual({
            visible_to_all: true,
            campaign_ids: []
        });
    });

    it('IT-12-58: изменение видимости чужой локации', async () => {
        const location = await prepareLocation(
            otherMaster, foreignWorld
        );

        const before = await getVisibility(
            location.id, otherMaster
        );

        const response = await setVisibility(master, location.id, {
            visible_to_all: true,
            campaign_ids: []
        });

        expectDenied(response);

        expect(
            await getVisibility(location.id, otherMaster)
        ).toEqual(before);
    });

    it('IT-12-59: изменение видимости игроком', async () => {
        const location = await prepareLocation();
        const before = await getVisibility(location.id);

        const response = await setVisibility(player, location.id, {
            visible_to_all: true,
            campaign_ids: []
        });

        expect(response.status).toBe(403);

        expect(
            await getVisibility(location.id)
        ).toEqual(before);
    });

    it('IT-12-60: изменение видимости без авторизации', async () => {
        const location = await prepareLocation();

        const response = await setVisibility(null, location.id, {
            visible_to_all: true,
            campaign_ids: []
        });

        expect(response.status).toBe(401);
    });

    it('IT-12-61: изменение видимости несуществующей локации', async () => {
        const response = await setVisibility(master, -1, {
            visible_to_all: true,
            campaign_ids: []
        });

        expect(response.status).toBe(404);
    });

    it('IT-12-62: назначение видимости чужой кампании', async () => {
        const location = await prepareLocation();
        const before = await getVisibility(location.id);

        const response = await setVisibility(master, location.id, {
            visible_to_all: false,
            campaign_ids: [foreignCampaign.id]
        });

        expect(response.status).toBe(400);

        expect(
            await getVisibility(location.id)
        ).toEqual(before);
    });

    it('IT-12-63: отсутствие дублирования локаций в списке', async () => {
        const location = await prepareLocation();

        const response = await setVisibility(master, location.id, {
            visible_to_all: false,
            campaign_ids: [campaign.id, secondCampaign.id]
        });

        expect(response.status).toBe(200);

        const list = await getLocations(master, world.id);
        expect(list.status).toBe(200);

        expect(
            list.body.filter(x => x.id === location.id)
        ).toHaveLength(1);
    });

    it('IT-12-64: повторяющиеся идентификаторы кампаний', async () => {
        const location = await prepareLocation();

        const response = await setVisibility(master, location.id, {
            visible_to_all: false,
            campaign_ids: [campaign.id, campaign.id]
        });

        expect(response.status).toBe(200);

        const saved = await getVisibility(location.id);

        expect(saved.campaign_ids).toEqual([campaign.id]);
    });

    it('IT-12-65: невозможность переноса локации в другой мир', async () => {
        const location = await prepareLocation();

        const response = await updateLocation(
            master, location.id,
            { world_id: foreignWorld.id }
        );

        expect(response.status).toBe(200);
        expect(response.body.world_id).toBe(world.id);
    });
});


describe('IT-12 — Дополнительные проверки', () => {

    it('IT-12-66: запрет назначения самой себя родителем', async () => {
        const location = await prepareLocation();

        try {
            const response = await updateLocation(
                master, location.id,
                { parent_id: location.id }
            );

            expect(response.status).toBe(400);
            expect(await getSavedLocation(location.id)).toEqual(location);
        } finally {
            await queryAsUser(
                master.id,
                `UPDATE locations SET parent_id = NULL WHERE id = $1`,
                [location.id]
            );
        }
    });

    it('IT-12-67: запрет назначения непосредственного потомка родителем', async () => {
        const parent = await prepareLocation();

        const child = await prepareLocation(master, world, {
            parent_id: parent.id
        });

        try {
            const response = await updateLocation(
                master, parent.id,
                { parent_id: child.id }
            );

            expect(response.status).toBe(400);
            expect(await getSavedLocation(parent.id)).toEqual(parent);
            expect(await getSavedLocation(child.id)).toEqual(child);
        } finally {
            await queryAsUser(
                master.id,
                `UPDATE locations SET parent_id = NULL WHERE id = $1`,
                [parent.id]
            );
        }
    });

    it('IT-12-68: запрет циклической связи через несколько уровней вложенности', async () => {
        const first = await prepareLocation();

        const second = await prepareLocation(master, world, {
            parent_id: first.id
        });

        const third = await prepareLocation(master, world, {
            parent_id: second.id
        });

        try {
            const response = await updateLocation(
                master, first.id,
                { parent_id: third.id }
            );

            expect(response.status).toBe(400);
            expect(await getSavedLocation(first.id)).toEqual(first);
            expect(await getSavedLocation(second.id)).toEqual(second);
            expect(await getSavedLocation(third.id)).toEqual(third);
        } finally {
            await queryAsUser(
                master.id,
                `UPDATE locations SET parent_id = NULL WHERE id = $1`,
                [first.id]
            );
        }
    });

    it('IT-12-69: запрет изменения уровня с нарушением иерархии детей', async () => {
        const tree = await prepareHierarchy();

        const response = await updateLocation(
            master, tree.country.id,
            { level: 'city' }
        );

        expect(response.status).toBe(400);

        expect(await getSavedLocation(tree.country.id))
            .toEqual(tree.country);

        expect(await getSavedLocation(tree.region.id))
            .toEqual(tree.region);
    });

    it('IT-12-70: допустимое изменение уровня при наличии детей', async () => {
        const parent = await prepareLocation(master, world, {
            level: 'region'
        });

        const child = await prepareLocation(master, world, {
            level: 'location',
            parent_id: parent.id
        });

        const response = await updateLocation(
            master, parent.id,
            { level: 'city' }
        );

        expect(response.status).toBe(200);
        expect(response.body.level).toBe('city');
        expect(await getSavedLocation(child.id)).toEqual(child);
    });

    it('IT-12-71: запрет изменения уровня при недопустимом прежнем родителе', async () => {
        const tree = await prepareHierarchy();

        const response = await updateLocation(
            master, tree.location.id,
            { level: 'region' }
        );

        expect(response.status).toBe(400);

        expect(await getSavedLocation(tree.location.id))
            .toEqual(tree.location);
    });

    it('IT-12-72: одновременное изменение уровня и родителя', async () => {
        const tree = await prepareHierarchy();

        const response = await updateLocation(
            master, tree.location.id,
            {
                level: 'region',
                parent_id: tree.country.id
            }
        );

        expect(response.status).toBe(200);
        expect(response.body.level).toBe('region');
        expect(response.body.parent_id).toBe(tree.country.id);
    });

    it('IT-12-73: удаление родительской связи пустой строкой', async () => {
        const tree = await prepareHierarchy();

        const response = await updateLocation(
            master, tree.location.id,
            { parent_id: '' }
        );

        expect(response.status).toBe(200);
        expect(response.body.parent_id).toBeNull();
    });

    it.each([
        ['IT-12-74', 0],
        ['IT-12-75', -1],
        ['IT-12-76', 1.5],
        ['IT-12-77', true],
        ['IT-12-78', [1]],
        ['IT-12-79', {}],
        ['IT-12-80', 2147483648],
        ['IT-12-81', 'abc']
    ])('%s: некорректный ID родителя', async (id, parentId) => {
        const response = await createLocation(master, world.id,
            locationData({ parent_id: parentId })
        );

        expect(response.status).toBe(400);
    });

    it('IT-12-82: некорректный ID родителя при обновлении', async () => {
        const tree = await prepareHierarchy();

        const response = await updateLocation(
            master, tree.location.id,
            { parent_id: `${tree.city.id}abc` }
        );

        expect(response.status).toBe(400);

        expect(await getSavedLocation(tree.location.id))
            .toEqual(tree.location);
    });

    it('IT-12-83: перенос к родителю из другого собственного мира', async () => {
        const anotherWorld = await prepareWorld(master);

        const parent = await prepareLocation(
            master, anotherWorld
        );

        const location = await prepareLocation();

        const response = await updateLocation(
            master, location.id,
            { parent_id: parent.id }
        );

        expect(response.status).toBe(400);
        expect(await getSavedLocation(location.id)).toEqual(location);
    });

    it.each([
        ['IT-12-84', '   '],
        ['IT-12-85', 123],
        ['IT-12-86', true],
        ['IT-12-87', null]
    ])('%s: некорректное имя локации', async (id, name) => {
        const response = await createLocation(master, world.id,
            locationData({ name })
        );

        expect(response.status).toBe(400);
    });

    it('IT-12-88: удаление пробелов по краям имени', async () => {
        const location = await prepareLocation(master, world, {
            name: '  Test location  '
        });

        expect(location.name).toBe('Test location');
    });

    it('IT-12-89: запрет обновления имени до пустого значения', async () => {
        const location = await prepareLocation();

        const response = await updateLocation(
            master, location.id,
            { name: '   ' }
        );

        expect(response.status).toBe(400);
        expect(await getSavedLocation(location.id)).toEqual(location);
    });

    it.each([
        ['IT-12-90', 'Country'],
        ['IT-12-91', 1],
        ['IT-12-92', true],
        ['IT-12-93', 'constructor'],
        ['IT-12-94', 'toString']
    ])('%s: некорректный уровень локации', async (id, level) => {
        const response = await createLocation(master, world.id,
            locationData({ level })
        );

        expect(response.status).toBe(400);
    });

    it.each([
        ['IT-12-95', 'true'],
        ['IT-12-96', 1],
        ['IT-12-97', null],
        ['IT-12-98', undefined]
    ])('%s: некорректная глобальная видимость', async (id, value) => {
        const location = await prepareLocation();
        const before = await getVisibility(location.id);

        const response = await setVisibility(master, location.id, {
            visible_to_all: value,
            campaign_ids: []
        });

        expect(response.status).toBe(400);
        expect(await getVisibility(location.id)).toEqual(before);
    });

    it('IT-12-99: список кампаний не является массивом', async () => {
        const location = await prepareLocation();

        const response = await setVisibility(master, location.id, {
            visible_to_all: false,
            campaign_ids: campaign.id
        });

        expect(response.status).toBe(400);
    });

    it.each([
        ['IT-12-100', 0],
        ['IT-12-101', -1],
        ['IT-12-102', 1.5],
        ['IT-12-103', '15abc'],
        ['IT-12-104', true],
        ['IT-12-105', null],
        ['IT-12-106', [1]],
        ['IT-12-107', 2147483648]
    ])('%s: некорректный ID кампании', async (id, campaignId) => {
        const location = await prepareLocation();
        const before = await getVisibility(location.id);

        const response = await setVisibility(master, location.id, {
            visible_to_all: false,
            campaign_ids: [campaignId]
        });

        expect(response.status).toBe(400);
        expect(await getVisibility(location.id)).toEqual(before);
    });

    it('IT-12-108: строковый идентификатор кампании', async () => {
        const location = await prepareLocation();

        const response = await setVisibility(master, location.id, {
            visible_to_all: false,
            campaign_ids: [String(campaign.id)]
        });

        expect(response.status).toBe(200);

        expect(await getVisibility(location.id)).toEqual({
            visible_to_all: false,
            campaign_ids: [campaign.id]
        });
    });

    it('IT-12-109: одинаковые числовой и строковый ID кампании', async () => {
        const location = await prepareLocation();

        const response = await setVisibility(master, location.id, {
            visible_to_all: false,
            campaign_ids: [campaign.id, String(campaign.id)]
        });

        expect(response.status).toBe(200);

        expect(await getVisibility(location.id)).toEqual({
            visible_to_all: false,
            campaign_ids: [campaign.id]
        });
    });

    it('IT-12-110: сохранение прежних связей при некорректном выборе кампаний', async () => {
        const location = await prepareLocation();

        const initial = await setVisibility(master, location.id, {
            visible_to_all: false,
            campaign_ids: [campaign.id]
        });

        expect(initial.status).toBe(200);

        const before = await getVisibility(location.id);

        const response = await setVisibility(master, location.id, {
            visible_to_all: false,
            campaign_ids: [secondCampaign.id, foreignCampaign.id]
        });

        expect(response.status).toBe(400);
        expect(await getVisibility(location.id)).toEqual(before);
    });

    it('IT-12-111: сохранение глобальной видимости при ошибке', async () => {
        const location = await prepareLocation(master, world, {
            is_visible_to_players: true
        });

        const before = await getVisibility(location.id);

        const response = await setVisibility(master, location.id, {
            visible_to_all: false,
            campaign_ids: [foreignCampaign.id]
        });

        expect(response.status).toBe(400);
        expect(await getVisibility(location.id)).toEqual(before);
    });

    it('IT-12-112: повторное назначение одинаковой видимости', async () => {
        const location = await prepareLocation();

        const data = {
            visible_to_all: false,
            campaign_ids: [campaign.id]
        };

        const first = await setVisibility(master, location.id, data);
        expect(first.status).toBe(200);

        const before = await getVisibility(location.id);

        const second = await setVisibility(master, location.id, data);
        expect(second.status).toBe(200);

        expect(await getVisibility(location.id)).toEqual(before);
    });

    it.each([
        ['IT-12-113', 'true'],
        ['IT-12-114', 1],
        ['IT-12-115', []]
    ])('%s: некорректная видимость при создании', async (id, value) => {
        const response = await createLocation(master, world.id,
            locationData({ is_visible_to_players: value })
        );

        expect(response.status).toBe(400);
    });

    it('IT-12-116: некорректная видимость при обновлении', async () => {
        const location = await prepareLocation();

        const response = await updateLocation(
            master, location.id,
            { is_visible_to_players: 'true' }
        );

        expect(response.status).toBe(400);
        expect(await getSavedLocation(location.id)).toEqual(location);
    });

    it('IT-12-117: удаление связей с кампаниями', async () => {
        const location = await prepareLocation();

        const visibility = await setVisibility(master, location.id, {
            visible_to_all: false,
            campaign_ids: [campaign.id, secondCampaign.id]
        });

        expect(visibility.status).toBe(200);

        const response = await deleteLocation(master, location.id);

        expect(response.status).toBe(200);

        const result = await queryAsUser(
            master.id,
            `SELECT campaign_id
             FROM campaign_visible_locations
             WHERE location_id = $1`,
            [location.id]
        );

        expect(result.rows).toHaveLength(0);
    });

    it('IT-12-118: удаление иерархии с настройками видимости', async () => {
        const tree = await prepareHierarchy();

        for (const location of Object.values(tree)) {
            const response = await setVisibility(master, location.id, {
                visible_to_all: false,
                campaign_ids: [campaign.id]
            });

            expect(response.status).toBe(200);
        }

        const response = await deleteLocation(
            master, tree.country.id
        );

        expect(response.status).toBe(200);
        expect(response.body.deleted_count).toBe(4);

        for (const location of Object.values(tree)) {
            const saved = await getLocation(master, location.id);
            expect(saved.status).toBe(404);
        }

        const ids = Object.values(tree).map(x => x.id);

        const result = await queryAsUser(
            master.id,
            `SELECT location_id
             FROM campaign_visible_locations
             WHERE location_id = ANY($1::integer[])`,
            [ids]
        );

        expect(result.rows).toHaveLength(0);
    });

    it('IT-12-119: изменение видимости не нарушает иерархию', async () => {
        const tree = await prepareHierarchy();

        const response = await setVisibility(master, tree.location.id, {
            visible_to_all: true,
            campaign_ids: []
        });

        expect(response.status).toBe(200);

        const saved = await getSavedLocation(tree.location.id);

        expect(saved.parent_id).toBe(tree.city.id);
        expect(saved.level).toBe('location');
        expect(saved.is_visible_to_players).toBe(true);
    });

    it('IT-12-120: частичное обновление сохраняет настройки видимости', async () => {
        const location = await prepareLocation();

        const visibility = await setVisibility(master, location.id, {
            visible_to_all: false,
            campaign_ids: [campaign.id]
        });

        expect(visibility.status).toBe(200);

        const before = await getVisibility(location.id);

        const response = await updateLocation(
            master, location.id,
            { name: 'Renamed location' }
        );

        expect(response.status).toBe(200);
        expect(await getVisibility(location.id)).toEqual(before);
    });
});
