const messages = new Map(Object.entries({
    'Invalid credentials': 'Неверная почта или пароль.',
    'Invalid email': 'Введите корректный адрес электронной почты.',
    'Invalid password': 'Введите пароль. Он не должен состоять только из пробелов или превышать 72 байта.',
    'Email already exists': 'Эта почта уже зарегистрирована. Войдите в аккаунт или укажите другую почту.',
    'Invalid role': 'Выберите роль мастера или игрока.',
    'Invalid name': 'Введите название.',
    'Некорректное имя персонажа': 'Введите имя персонажа длиной от 1 до 100 символов.',
    'Invalid creature data': 'Проверьте название и характеристики существа.',
    'Invalid location data': 'Проверьте название и уровень локации.',
    'Invalid item data': 'Проверьте название, тип и редкость предмета.',
    'Invalid campaign for this NPC': 'Выберите кампанию из мира этого персонажа.',
    'Name is required': 'Введите название.',
    'name and level are required': 'Введите название и выберите уровень локации.',
    'name and rarity are required': 'Введите название предмета и выберите редкость.',
    'name and type are required': 'Укажите имя и тип персонажа.',
    'world_id and name are required': 'Выберите мир и введите название кампании.',
    'access_code is required': 'Введите шестизначный код кампании.',
    'Invalid section name': 'Введите название раздела длиной от 1 до 100 символов.',
    'Invalid note title': 'Введите заголовок длиной от 1 до 200 символов.',
    'Invalid section ID': 'Выберите раздел из списка.',
    'Invalid tags': 'Проверьте теги. Удалите пустые и слишком длинные значения.',
    'Invalid note data': 'Проверьте заголовок и содержимое заметки.',
    'Invalid section data': 'Проверьте название и параметры раздела.',
    'Section belongs to another campaign': 'Выберите раздел текущей кампании.',
    'Invalid participant selection': 'Выберите участников этой кампании.',
    'Invalid campaign selection': 'Выберите кампанию из списка.',
    'Invalid character type': 'Выберите тип персонажа.',
    'Character belongs to another world': 'Выберите персонажа из мира этой кампании.',
    'Character can only be assigned to a player': 'Назначить персонажа можно только игроку.',
    'Only player characters can be assigned': 'Выберите игрового персонажа для назначения.',
    'Player is not an approved participant': 'Сначала подтвердите участие игрока в кампании.',
    'Invalid location level': 'Выберите уровень локации из списка.',
    'Invalid rarity': 'Выберите редкость предмета из списка.',
    'Combat is already active': 'Бой уже идёт. Завершите его перед началом нового.',
    'Access denied': 'Недостаточно прав для этого действия.',
    'Access denied: master only': 'Это действие доступно только мастеру.',
    'Access denied: masters only': 'Это действие доступно только мастеру.',
    'Access denied: players only': 'Это действие доступно только игрокам.',
    'Section not found': 'Раздел не найден. Обновите список разделов.',
    'Note not found': 'Заметка или выбранный раздел недоступны. Обновите список.',
    'Campaign not found': 'Кампания не найдена. Проверьте код или обновите список кампаний.'
}));

export function apiErrorMessage(error) {
    const { response, code } = error;
    if (code === 'ECONNABORTED' || code === 'ETIMEDOUT') {
        return 'Сервер не ответил вовремя. Повторите попытку.';
    }
    if (!response) return 'Нет связи с сервером. Проверьте подключение и повторите попытку.';

    const { status, data } = response;
    if (status >= 500) return 'Не удалось выполнить запрос. Попробуйте ещё раз позже.';
    const message = typeof data === 'string' ? data.trim() : data?.error;
    if (messages.has(message)) return messages.get(message);
    if (typeof message === 'string' && /^[А-Яа-яЁё][А-Яа-яЁё0-9 .,!?«»"():/—–-]{0,299}$/u.test(message)) {
        return message;
    }

    switch (status) {
        case 400:
        case 422: return 'Проверьте введённые данные и заполните обязательные поля.';
        case 401: return 'Войдите в аккаунт повторно.';
        case 403: return 'Недостаточно прав для этого действия.';
        case 404: return 'Запись не найдена или больше недоступна. Обновите страницу.';
        case 409: return 'Данные изменились или такая запись уже существует. Обновите список.';
        case 413: return 'Файл слишком большой. Выберите файл меньшего размера.';
        case 415: return 'Формат файла не поддерживается.';
        case 429: return 'Слишком много попыток. Подождите немного и попробуйте снова.';
        default: return 'Не удалось выполнить действие. Повторите попытку.';
    }
}
