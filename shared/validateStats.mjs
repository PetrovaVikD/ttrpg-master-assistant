function validRating(value) {
    if (typeof value === 'number') return Number.isFinite(value) && value >= 0;
    if (typeof value !== 'string') return false;

    const rating = value.trim().replace(',', '.');
    if (/^\d+\/\d+$/.test(rating)) {
        const [numerator, denominator] = rating.split('/').map(Number);
        return Number.isFinite(numerator) && Number.isFinite(denominator) && denominator > 0;
    }
    return /^(?:\d+(?:\.\d+)?|\.\d+)$/.test(rating) && Number.isFinite(Number(rating));
}

export function validateStats(stats, kind, level) {
    if (stats != null && (typeof stats !== 'object' || Array.isArray(stats))) {
        return 'Некорректные характеристики';
    }

    const creature = kind === 'creature';
    const party = kind === 'party';
    const limit = party ? 32767 : Number.MAX_SAFE_INTEGER;
    const fields = [
        ['Класс брони', 0, limit, stats?.ac, stats?.armor_class],
        ['Максимальные ХП', 1, limit, party ? undefined : stats?.hp, stats?.hit_points, stats?.max_hp, stats?.maxHp],
        ['Текущие ХП', 0, limit, party ? stats?.hp : undefined, stats?.current_hp, stats?.currentHp],
        ['Опыт', 0, limit, stats?.xp, stats?.experience]
    ];
    if (!creature) fields.push(['Уровень персонажа', 1, 2147483647, level, stats?.level]);

    for (const [label, min, max, ...values] of fields) {
        for (const value of values) {
            if (value === undefined) continue;
            const number = typeof value === 'string' && /^\d+$/.test(value)
                ? Number(value) : value;
            if (!Number.isSafeInteger(number) || number < min || number > max) {
                return label + ' — целое число от ' + min + (max === Number.MAX_SAFE_INTEGER ? '' : ' до ' + max);
            }
        }
    }

    if (creature && [stats?.cr, stats?.level, level].some(v => v !== undefined && !validRating(v))) {
        return 'Показатель опасности должен быть неотрицательным числом, например 0, 1/4 или 2.';
    }
    return null;
}
