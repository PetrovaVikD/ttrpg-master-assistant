
import { queryAsUser } from '../db.js';

export function toContentJson(content) {
    if (content && typeof content === 'object') {
        return JSON.stringify(content);
    }

    return JSON.stringify({
        text: content ?? ''
    });
}

export async function ensureSection(
    userId,
    campaignId,
    sectionId
) {
    if (sectionId) return sectionId;

    const found = await queryAsUser(
        userId,
        `SELECT id FROM note_sections
         WHERE campaign_id = $1
         ORDER BY sort_order, id
         LIMIT 1`,
        [campaignId]
    );

    if (found.rows.length) {
        return found.rows[0].id;
    }

    const created = await queryAsUser(
        userId,
        `INSERT INTO note_sections (campaign_id, name, sort_order)
         VALUES ($1, 'Основное', 0)
         RETURNING id`,
        [campaignId]
    );

    return created.rows[0].id;
}
