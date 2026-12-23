
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import dotenv from 'dotenv';
import path from 'path';

import uploadRouter from './routes/upload.js';
import authRouter from './routes/auth.js';
import worldsRouter from './routes/worlds.js';
import campaignsRouter from './routes/campaigns.js';
import gameSystemsRouter from './routes/gameSystems.js';
import notesRouter from './routes/notes.js';
import sectionsRouter from './routes/sections.js';
import locationsRouter from './routes/locations.js';
import npcsRouter from './routes/npcs.js';
import creaturesRouter from './routes/creatures.js';
import itemsRouter from './routes/items.js';
import charactersRouter from './routes/characters.js';
import playerCharactersRouter from './routes/playerCharacters.js';
import playerCampaignsRouter from './routes/playerCampaigns.js';
import diceRouter from './routes/dice.js';
import combatRouter from './routes/combat.js';
import mapsRouter from './routes/maps.js';
import masterMapTokensRouter from './routes/masterMapTokens.js';

dotenv.config();

const app = express();

const isDev =
    process.env.NODE_ENV !== 'production';


if (isDev) {
    app.use(helmet({
        contentSecurityPolicy: false
    }));
} else {
    app.use(helmet({
        contentSecurityPolicy: {
            directives: {
                defaultSrc: ["'self'"],
                scriptSrc: ["'self'"],
                styleSrc: [
                    "'self'",
                    "'unsafe-inline'"
                ],
                imgSrc: [
                    "'self'",
                    "data:",
                    "blob:"
                ],
                connectSrc: ["'self'"],
                fontSrc: ["'self'"]
            }
        }
    }));
}

app.use(cors({
    origin: 'http://localhost:5173',
    credentials: true
}));


app.use(express.json({ limit: '50mb' }));

app.use('/uploads', (req, res, next) => {
    res.setHeader(
        'Access-Control-Allow-Origin',
        '*'
    );

    res.setHeader(
        'Cross-Origin-Resource-Policy',
        'cross-origin'
    );

    next();
});

app.use(
    '/uploads',
    express.static(path.resolve('uploads'))
);

// GET /api/health - Проверка работоспособности сервера и подключения к базе данных
app.get('/api/health', async (req, res) => {
    try {
        const { Pool } = await import('pg');

        const pool = new Pool({
            connectionString:
                process.env.DATABASE_URL
        });

        const client = await pool.connect();

        await client.query('SELECT 1');

        client.release();

        await pool.end();

        res.json({
            status: 'ok',
            db: 'connected'
        });

    } catch (err) {
        res.status(500).json({
            status: 'error',
            message: err.message
        });
    }
});


app.use('/api/upload', uploadRouter);

app.use('/api/auth', authRouter);

app.use('/api/dice', diceRouter);

app.use('/api/worlds', worldsRouter);

app.use('/api/campaigns', campaignsRouter);

app.use('/api/game-systems', gameSystemsRouter);

app.use('/api/player', playerCampaignsRouter);


app.use('/api', notesRouter);

app.use('/api', sectionsRouter);

app.use('/api', locationsRouter);

app.use('/api', npcsRouter);

app.use('/api', creaturesRouter);

app.use('/api', itemsRouter);

app.use('/api', charactersRouter);

app.use('/api', playerCharactersRouter);



app.use('/api/campaigns', combatRouter);


app.use('/api/campaigns', mapsRouter);

app.use('/api', masterMapTokensRouter);

export default app;
