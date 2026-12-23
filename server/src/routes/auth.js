
import { Router } from 'express';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import dotenv from 'dotenv';
import pool from '../db.js';
import { authMiddleware } from '../middleware/auth.js';
import { queryAsUser } from '../db.js';

dotenv.config();

const router = Router();

function isValidEmail(email) {
    return (
        typeof email === 'string' &&
        email.length <= 100 &&
        /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    );
}

function isValidPassword(password) {
    return (
        typeof password === 'string' &&
        password.trim().length > 0 &&
        Buffer.byteLength(password, 'utf8') <= 72
    );
}

// POST /api/auth/register - Регистрация пользователя
router.post('/register', async (req, res) => {
    const { email, password, role } = req.body ?? {};

    if (!['master', 'player'].includes(role)) {
        return res.status(400).json({
            error: 'Invalid role'
        });
    }

    if (!isValidEmail(email)) {
        return res.status(400).json({
            error: 'Invalid email'
        });
    }

    if (!isValidPassword(password)) {
        return res.status(400).json({
            error: 'Invalid password'
        });
    }

    try {
        const passwordHash = await bcrypt.hash(password, 10);

        const result = await pool.query(
            `INSERT INTO users (email, password_hash, role)
             VALUES ($1, $2, $3)
             RETURNING id, email, role`,
            [email, passwordHash, role]
        );

        res.status(201).json(result.rows[0]);

    } catch (err) {
        if (err.code === '23505') {
            return res.status(409).json({
                error: 'Email already exists'
            });
        }

        console.error('Registration error:', err);

        res.status(500).json({
            error: 'Internal server error'
        });
    }
});

// POST /api/auth/login - Вход в учётную запись
router.post('/login', async (req, res) => {
    const { email, password } = req.body ?? {};

    if (!isValidEmail(email)) {
        return res.status(400).json({
            error: 'Invalid email'
        });
    }

    if (!isValidPassword(password)) {
        return res.status(400).json({
            error: 'Invalid password'
        });
    }

    try {
        const result = await pool.query(
            `SELECT id, email, role, password_hash
             FROM users
             WHERE email = $1`,
            [email]
        );

        if (result.rows.length === 0) {
            return res.status(401).json({
                error: 'Invalid credentials'
            });
        }

        const user = result.rows[0];

        const valid = await bcrypt.compare(
            password,
            user.password_hash
        );

        if (!valid) {
            return res.status(401).json({
                error: 'Invalid credentials'
            });
        }

        const token = jwt.sign(
            {
                id: user.id,
                role: user.role
            },
            process.env.JWT_SECRET,
            { expiresIn: '7d' }
        );

        res.json({
            token,
            user: {
                id: user.id,
                email: user.email,
                role: user.role
            }
        });

    } catch (err) {
        console.error('Login error:', err);

        res.status(500).json({
            error: 'Internal server error'
        });
    }
});

// GET /api/auth/me - Получение данных текущего пользователя
router.get('/me', authMiddleware, async (req, res) => {
    try {
        const result = await queryAsUser(
            req.user.id,
            `SELECT id, email, role, created_at
             FROM users
             WHERE id = $1`,
            [req.user.id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                error: 'User not found'
            });
        }

        res.json(result.rows[0]);

    } catch (err) {
        console.error('Current user error:', err);

        res.status(500).json({
            error: 'Internal server error'
        });
    }
});

export default router;
