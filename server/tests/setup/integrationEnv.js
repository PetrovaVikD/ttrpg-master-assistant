
import dotenv from 'dotenv';
import path from 'node:path';

const result = dotenv.config({
    path: path.resolve('.env.test'),
    override: true
});

if (result.error) {
    throw new Error('Не удалось загрузить .env.test');
}

if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL не задан');
}

const databaseUrl = new URL(process.env.DATABASE_URL);

if (databaseUrl.pathname !== '/ttrpg_test') {
    throw new Error(
        'Интеграционные тесты разрешены только в базе ttrpg_test'
    );
}

if (process.env.NODE_ENV !== 'test') {
    throw new Error('NODE_ENV должен иметь значение test');
}
