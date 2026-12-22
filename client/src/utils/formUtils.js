
export function parseStatValue(value) {
    return parseInt(value) || 0;
}

export function toggleSkill(skills, skill) {
    return skills.includes(skill)
        ? skills.filter(s => s !== skill)
        : [...skills, skill];
}

export function addAction(actions, action) {
    if (!action.name.trim()) {
        return actions;
    }

    return [...actions, { ...action }];
}

export function removeByIndex(items, index) {
    return items.filter((_, i) => i !== index);
}

export function parseTextArray(text) {
    return text
        .split(',')
        .map(s => s.trim())
        .filter(s => s);
}

export function addProperty(properties, property) {
    const normalized = property.trim();

    if (!normalized) {
        return properties;
    }

    return [...properties, normalized];
}
