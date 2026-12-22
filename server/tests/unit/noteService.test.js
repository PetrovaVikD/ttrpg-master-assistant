
import {
    describe,
    it,
    expect,
    vi,
    beforeEach
} from 'vitest';

vi.mock('../../src/db.js', () => ({
    queryAsUser: vi.fn()
}));

import { queryAsUser } from '../../src/db.js';

import {
    toContentJson,
    ensureSection
} from '../../src/services/noteService.js';

beforeEach(() => {
    vi.resetAllMocks();
});

describe('UT-14. Преобразование содержимого заметки', () => {

    it.each([
        [
            'UT-14-01. Обычный текст',
            'Описание приключения',
            { text: 'Описание приключения' }
        ],
        [
            'UT-14-02. Пустая строка',
            '', { text: '' }
        ],
        [
            'UT-14-03. Значение null',
            null, { text: '' }
        ],
        [
            'UT-14-04. Значение undefined',
            undefined, { text: '' }
        ],
        [
            'UT-14-05. Объект',
            { text: 'Заметка' },
            { text: 'Заметка' }
        ],
        [
            'UT-14-06. Вложенный объект',
            { content: { text: 'Заметка' } },
            { content: { text: 'Заметка' } }
        ],
        [
            'UT-14-07. Массив',
            ['Первая', 'Вторая'],
            ['Первая', 'Вторая']
        ],
        [
            'UT-14-08. Числовое значение',
            0, { text: 0 }
        ],
        [
            'UT-14-09. Логическое значение',
            false, { text: false }
        ],
        [
            'UT-14-10. Специальные символы',
            'Текст "заметки"\nНовая строка\\',
            { text: 'Текст "заметки"\nНовая строка\\' }
        ]
    ])('%s', (name, input, expected) => {
        const result = toContentJson(input);

        expect(typeof result).toBe('string');
        expect(JSON.parse(result)).toEqual(expected);
    });
});

describe('UT-15. Определение раздела заметки', () => {

    const USER_ID = 1;
    const CAMPAIGN_ID = 10;

    it('UT-15-01. Передан идентификатор раздела', async () => {
        const result = await ensureSection(
            USER_ID, CAMPAIGN_ID, 5
        );

        expect(result).toBe(5);
        expect(queryAsUser).not.toHaveBeenCalled();
    });

    it('UT-15-02. Найден существующий раздел', async () => {
        queryAsUser.mockResolvedValueOnce({
            rows: [{ id: 7 }]
        });

        const result = await ensureSection(
            USER_ID, CAMPAIGN_ID
        );

        expect(result).toBe(7);

        expect(queryAsUser).toHaveBeenCalledTimes(1);

        expect(queryAsUser).toHaveBeenCalledWith(
            USER_ID,
            expect.stringContaining(
                'SELECT id FROM note_sections'
            ),
            [CAMPAIGN_ID]
        );
    });

    it('UT-15-03. Создание нового раздела', async () => {
        queryAsUser
            .mockResolvedValueOnce({ rows: [] })
            .mockResolvedValueOnce({
                rows: [{ id: 8 }]
            });

        const result = await ensureSection(
            USER_ID, CAMPAIGN_ID
        );

        expect(result).toBe(8);

        expect(queryAsUser).toHaveBeenCalledTimes(2);

        expect(queryAsUser).toHaveBeenNthCalledWith(
            1,
            USER_ID,
            expect.stringContaining(
                'SELECT id FROM note_sections'
            ),
            [CAMPAIGN_ID]
        );

        expect(queryAsUser).toHaveBeenNthCalledWith(
            2,
            USER_ID,
            expect.stringContaining(
                "VALUES ($1, 'Основное', 0)"
            ),
            [CAMPAIGN_ID]
        );
    });

    it('UT-15-04. Использование первой записи', async () => {
        queryAsUser.mockResolvedValueOnce({
            rows: [{ id: 3 }, { id: 4 }]
        });

        const result = await ensureSection(
            USER_ID, CAMPAIGN_ID
        );

        expect(result).toBe(3);

        expect(queryAsUser).toHaveBeenCalledTimes(1);
    });

    it('UT-15-05. Ошибка поиска раздела', async () => {
        const error = new Error('Search failed');

        queryAsUser.mockRejectedValueOnce(error);

        await expect(
            ensureSection(USER_ID, CAMPAIGN_ID)
        ).rejects.toBe(error);

        expect(queryAsUser).toHaveBeenCalledTimes(1);
    });

    it('UT-15-06. Ошибка создания раздела', async () => {
        const error = new Error('Insert failed');

        queryAsUser
            .mockResolvedValueOnce({ rows: [] })
            .mockRejectedValueOnce(error);

        await expect(
            ensureSection(USER_ID, CAMPAIGN_ID)
        ).rejects.toBe(error);

        expect(queryAsUser).toHaveBeenCalledTimes(2);
    });

    it('UT-15-07. Идентификатор раздела null', async () => {
        queryAsUser.mockResolvedValueOnce({
            rows: [{ id: 9 }]
        });

        const result = await ensureSection(
            USER_ID, CAMPAIGN_ID, null
        );

        expect(result).toBe(9);

        expect(queryAsUser).toHaveBeenCalledTimes(1);
    });
});
