
const SOURCE_TYPES = [
    'character',
    'npc',
    'creature'
];

function requireActiveCombat(state) {
    if (!state?.active) {
        throw new Error('Combat is not active');
    }
}

function validateInitiative(initiative) {
    if (!Number.isSafeInteger(initiative)) {
        throw new RangeError('Invalid initiative');
    }
}

function validId(id) {
    return typeof id === 'string' &&
        id.trim().length > 0;
}

function sortParticipants(participants) {
    return [...participants].sort(
        (a, b) => b.initiative - a.initiative
    );
}


export function startCombat(participants) {
    if (
        !Array.isArray(participants) ||
        participants.length === 0
    ) {
        throw new RangeError(
            'Combat requires participants'
        );
    }

    const ids = new Set();

    for (const participant of participants) {
        if (
            !participant ||
            !validId(participant.id) ||
            typeof participant.name !== 'string' ||
            !participant.name.trim() ||
            !SOURCE_TYPES.includes(participant.sourceType) ||
            !Number.isSafeInteger(participant.sourceId) ||
            participant.sourceId <= 0
        ) {
            throw new RangeError('Invalid participant');
        }

        if (ids.has(participant.id)) {
            throw new RangeError(
                'Duplicate participant id'
            );
        }

        ids.add(participant.id);

        validateInitiative(participant.initiative);
    }

    return {
        active: true,
        round: 1,
        currentTurnIndex: 0,
        participants: sortParticipants(
            participants.map(p => ({ ...p }))
        ),
        timers: []
    };
}


export function endCombat(state) {
    return {
        active: false,
        round: 0,
        currentTurnIndex: -1,
        participants: [],
        timers: []
    };
}


export function setInitiative(
    state,
    participantId,
    initiative
) {
    requireActiveCombat(state);

    validateInitiative(initiative);

    const participantExists = state.participants.some(
        p => p.id === participantId
    );

    if (!participantExists) {
        throw new RangeError('Participant not found');
    }

    const activeParticipantId =
        state.participants[state.currentTurnIndex].id;

    const participants = sortParticipants(
        state.participants.map(p =>
            p.id === participantId
                ? { ...p, initiative }
                : { ...p }
        )
    );

    const currentTurnIndex = participants.findIndex(
        p => p.id === activeParticipantId
    );

    return {
        ...state,
        participants,
        currentTurnIndex
    };
}


export function nextTurn(state) {
    requireActiveCombat(state);

    const nextIndex = state.currentTurnIndex + 1;

    const newRound =
        nextIndex >= state.participants.length;

    return {
        ...state,
        round: newRound
            ? state.round + 1
            : state.round,
        currentTurnIndex: newRound
            ? 0
            : nextIndex,
        timers: tickTimers(state.timers)
    };
}


export function addTimer(state, timer) {
    requireActiveCombat(state);

    if (
        !timer ||
        !validId(timer.id) ||
        typeof timer.name !== 'string' ||
        !timer.name.trim() ||
        typeof timer.color !== 'string' ||
        !/^#[0-9a-fA-F]{6}$/.test(timer.color)
    ) {
        throw new RangeError('Invalid timer');
    }

    if (
        !Number.isSafeInteger(timer.remainingTurns) ||
        timer.remainingTurns < 1
    ) {
        throw new RangeError(
            'Invalid timer duration'
        );
    }

    if (state.timers.some(t => t.id === timer.id)) {
        throw new RangeError('Duplicate timer id');
    }

    return {
        ...state,
        timers: [
            ...state.timers,
            {
                ...timer,
                name: timer.name.trim()
            }
        ]
    };
}


export function tickTimers(timers) {
    return timers
        .map(timer => ({
            ...timer,
            remainingTurns: timer.remainingTurns - 1
        }))
        .filter(timer => timer.remainingTurns > 0);
}
