export function calculateAbilityModifier(value) {
    const score = Number(value);

    if (
        value === null ||
        value === undefined ||
        value === '' ||
        !Number.isFinite(score)
    ) {
        return 0;
    }

    return Math.floor((score - 10) / 2);
}

export function formatAbilityModifier(value) {
    const modifier = calculateAbilityModifier(value);

    return modifier >= 0
        ? `+${modifier}`
        : `${modifier}`;
}
