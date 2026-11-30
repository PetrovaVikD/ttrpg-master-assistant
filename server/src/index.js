import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import dotenv from 'dotenv';
import authRouter from './routes/auth.js';
import worldsRouter from './routes/worlds.js';
import campaignsRouter from './routes/campaigns.js';
import gameSystemsRouter from './routes/gameSystems.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3001;
const isDev = process.env.NODE_ENV !== 'production';

// Helmet без CSP в dev-режиме
if (isDev) {
    app.use(helmet({
        contentSecurityPolicy: false, // отключаем CSP в разработке
    }));
} else {
    app.use(helmet({
        contentSecurityPolicy: {
            directives: {
                defaultSrc: ["'self'"],
                scriptSrc: ["'self'"], // в production unsafe-eval не нужен
                styleSrc: ["'self'", "'unsafe-inline'"],
                imgSrc: ["'self'", "data:", "blob:"],
                connectSrc: ["'self'"],
                fontSrc: ["'self'"],
            },
        },
    }));
}

app.use(cors({
    origin: 'http://localhost:5173',
    credentials: true,
}));

app.use(express.json());

app.get('/api/health', async (req, res) => {
    try {
        const { Pool } = await import('pg');
        const pool = new Pool({ connectionString: process.env.DATABASE_URL });
        const client = await pool.connect();
        await client.query('SELECT 1');
        client.release();
        await pool.end();
        res.json({ status: 'ok', db: 'connected' });
    } catch (err) {
        res.status(500).json({ status: 'error', message: err.message });
    }
});

app.use('/api/auth', authRouter);
app.use('/api/worlds', worldsRouter);
app.use('/api/campaigns', campaignsRouter);
app.use('/api/game-systems', gameSystemsRouter);

app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
});