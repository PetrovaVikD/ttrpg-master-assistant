import { Pool } from 'pg';
import dotenv from 'dotenv';
dotenv.config();

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

export async function queryAsUser(userId, text, params = []) {
    if (!userId) {
        throw new Error('queryAsUser: userId is required');
    }

    const userIdNum = parseInt(userId, 10);
    if (isNaN(userIdNum)) {
        throw new Error('queryAsUser: userId must be a number');
    }

    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        await client.query(`SET LOCAL app.user_id = '${userIdNum}'`);
        const result = await client.query(text, params);
        await client.query('COMMIT');
        return result;
    } catch (err) {
        await client.query('ROLLBACK');
        throw err;
    } finally {
        client.release();
    }
}

export default pool;