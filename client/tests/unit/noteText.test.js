import { expect, it } from 'vitest';
import { noteText } from '../../src/utils/noteText.js';

const text = 'Третий этаж.\nЖду «у входа».';
it.each([
    [text], [{ text }], [JSON.stringify({ text })], [{ text: JSON.stringify({ text }) }]
])('Сохраняет текст и переносы строк, вариант %#', content => {
    expect(noteText(content)).toBe(text);
});

it('Обрабатывает пустые заметки и фигурные скобки в тексте', () => {
    expect(noteText(null)).toBe('');
    expect(noteText({ text: '' })).toBe('');
    expect(noteText('{черновик}')).toBe('{черновик}');
});
