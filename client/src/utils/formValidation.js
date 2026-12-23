function fieldMessage(field) {
    const validity = field.validity;
    if (validity.badInput) return 'Введите число.';
    if (validity.valueMissing) {
        if (field.tagName === 'SELECT') return 'Выберите значение из списка.';
        if (field.type === 'email') return 'Введите адрес электронной почты.';
        if (field.type === 'password') return 'Введите пароль.';
        return 'Заполните это поле.';
    }
    if (validity.typeMismatch && field.type === 'email') return 'Введите адрес в формате name@example.ru.';
    if (validity.rangeUnderflow) return 'Минимальное значение — ' + field.min + '.';
    if (validity.rangeOverflow) return 'Максимальное значение — ' + field.max + '.';
    if (validity.stepMismatch && field.type === 'number' && (!field.step || field.step === '1')) {
        return 'Введите целое число.';
    }
    return '';
}

export function setupFormValidation(root) {
    root.addEventListener('invalid', event => {
        const field = event.target;
        if (field.validity.customError) return;
        const message = fieldMessage(field);
        if (!message) return;
        field.setCustomValidity(message);
        setTimeout(() => field.setCustomValidity(''), 0);
    }, true);

    root.addEventListener('submit', event => {
        const form = event.target;
        if (form.noValidate || event.submitter?.formNoValidate) return;
        for (const field of form.elements) {
            if (!field.required || !field.willValidate || !['text', 'textarea', 'password'].includes(field.type)) continue;
            if (field.value.trim()) continue;
            event.preventDefault();
            event.stopPropagation();
            field.setCustomValidity('Заполните поле. Одних пробелов недостаточно.');
            field.reportValidity();
            field.setCustomValidity('');
            return;
        }
    }, true);
}
