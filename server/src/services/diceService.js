
import { randomInt } from 'node:crypto';

const DICE_TYPES = [4, 6, 8, 10, 12, 20, 100];

const ROLL_MODES = [
    'normal',
    'advantage',
    'disadvantage'
];

export function rollDice(
    {
        sides,
        count = 1,
        mode = 'normal'
    },
    random = randomInt
) {
    if (!DICE_TYPES.includes(sides)) {
        throw new RangeError('Invalid dice type');
    }

    if (
        !Number.isInteger(count) ||
        count < 1 ||
        count > 10
    ) {
        throw new RangeError('Invalid dice count');
    }

    if (!ROLL_MODES.includes(mode)) {
        throw new RangeError('Invalid roll mode');
    }

    if (
        mode !== 'normal' &&
        (sides !== 20 || count !== 1)
    ) {
        throw new RangeError(
            'Advantage and disadvantage require one d20'
        );
    }

    const rollCount = mode === 'normal'
        ? count
        : 2;

    const rolls = Array.from(
        { length: rollCount },
        () => random(1, sides + 1)
    );

    let total;

    switch (mode) {
        case 'advantage':
            total = Math.max(...rolls);
            break;

        case 'disadvantage':
            total = Math.min(...rolls);
            break;

        default:
            total = rolls.reduce(
                (sum, value) => sum + value,
                0
            );
    }

    return {
        sides,
        count,
        mode,
        rolls,
        total
    };
}
