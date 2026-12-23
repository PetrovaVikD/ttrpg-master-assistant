import { expect, it, vi } from 'vitest';
import api from '../../src/services/api.js';
import { apiErrorMessage } from '../../src/utils/apiError.js';
import { setupFormValidation } from '../../src/utils/formValidation.js';

it.each([
    [401, 'Invalid credentials', 'Неверная почта или пароль'],
    [409, 'Email already exists', 'зарегистрирована'],
    [400, 'Invalid section name', '100 символов'],
    [400, 'Invalid note title', '200 символов'],
    [400, 'Текущие ХП — целое число от 0', 'Текущие ХП — целое число от 0'],
    [403, 'Access denied', 'Недостаточно прав']
])('Показывает подсказку для %s %s', (status, error, expected) => {
    expect(apiErrorMessage({ response: { status, data: { error } } })).toContain(expected);
});

it.each([
    { error: { code: '23505' } },
    { error: '{"text":"Ошибка"}' },
    { error: 'Ошибка SQL: SELECT * FROM users' },
    '<html>Bad request</html>',
    null
])('Скрывает технический ответ %#', data => {
    expect(apiErrorMessage({ response: { status: 400, data } })).toMatch(/^Проверьте введённые данные/);
});

it('Сохраняет статус ответа и скрывает внутреннюю ошибку сервера', async () => {
    const adapter = async () => {
        throw Object.assign(new Error('Request failed'), {
            response: { status: 500, data: { error: 'database failure' } }
        });
    };
    await expect(api.get('/test', { adapter })).rejects.toMatchObject({
        message: expect.stringMatching(/^Не удалось/),
        response: { status: 500, data: { error: expect.stringMatching(/^Не удалось/) } }
    });
});

it('Объясняет ошибку подключения', () => {
    expect(apiErrorMessage(new Error('Network Error'))).toContain('Нет связи');
});

it('Отклоняет пробелы в обязательном поле и позволяет исправить ввод', () => {
    const root = document.createElement('div');
    root.innerHTML = '<form><input required></form>';
    setupFormValidation(root);
    const field = root.querySelector('input');
    const submit = vi.fn();
    field.form.addEventListener('submit', submit);
    const send = () => field.form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    field.value = '   ';
    expect(send()).toBe(false);
    expect(submit).not.toHaveBeenCalled();
    field.value = 'Раздел';
    expect(send()).toBe(true);
    expect(submit).toHaveBeenCalledOnce();
});

it.each([
    ['text', '', 'Заполните'],
    ['email', 'mail', 'адрес'],
    ['number', '1.5', 'целое число']
])('Объясняет неверный ввод в поле %s', (type, value, hint) => {
    const root = document.createElement('div');
    setupFormValidation(root);
    const input = root.appendChild(document.createElement('input'));
    input.type = type;
    input.required = true;
    input.value = value;
    expect(input.checkValidity()).toBe(false);
    expect(input.validationMessage).toContain(hint);
});
