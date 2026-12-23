export const statInput = {
    type: 'number',
    step: 'any',
    onInvalid: event => event.target.setCustomValidity('Введите число'),
    onInput: event => event.target.setCustomValidity('')
};
