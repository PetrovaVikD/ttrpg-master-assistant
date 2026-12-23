export function noteText(content) {
    let value = content;
    while (value != null) {
        if (typeof value === 'object') {
            value = value.text;
        } else if (typeof value === 'string' && value.trimStart().startsWith('{')) {
            try {
                const parsed = JSON.parse(value);
                if (!Object.hasOwn(parsed, 'text')) return value;
                value = parsed.text;
            } catch {
                return value;
            }
        } else {
            return String(value);
        }
    }
    return '';
}
