import { Pool } from 'pg';
import dotenv from 'dotenv';
dotenv.config();

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

export async function queryAsUser(userId, text, params = []) {
    const client = await pool.connect();
    try {
        await client.query('SET LOCAL app.user_id = $1', [userId]);
        const result = await client.query(text, params);
        return result;
    } finally {
        client.release();
    }
}

export default pool;