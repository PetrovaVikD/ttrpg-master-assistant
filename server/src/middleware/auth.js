import jwt from 'jsonwebtoken';
import dotenv from 'dotenv';
dotenv.config();

export function authMiddleware(req, res, next) {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({ error: 'No token provided' });
    }

    const token = authHeader.replace('Bearer ', '');

    try {

        const decoded = jwt.verify(token, process.env.JWT_SECRET);

        const rawId = decoded.id;

        const validIdFormat =
            typeof rawId === 'number' ||
            (typeof rawId === 'string' && /^\d+$/.test(rawId));

        const userId = Number(rawId);

        if (
            !validIdFormat ||
            !Number.isSafeInteger(userId) ||
            userId <= 0 ||
            !['master', 'player'].includes(decoded.role)
        ) {
            return res.status(401).json({
                error: 'Invalid token payload'
            });
        }

        req.user = {
            id: userId,
            role: decoded.role
        };

        next();

    } catch (err) {
        return res.status(401).json({ error: 'Invalid or expired token' });
    }
}

export function masterOnly(req, res, next) {
    if (req.user.role !== 'master') {
        return res.status(403).json({ error: 'Access denied: masters only' });
    }
    next();
}

export function playerOnly(req, res, next) {
    if (req.user.role !== 'player') {
        return res.status(403).json({ error: 'Access denied: players only' });
    }
    next();
}