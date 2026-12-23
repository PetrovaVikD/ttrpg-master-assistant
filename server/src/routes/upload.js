import { Router } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { authMiddleware } from '../middleware/auth.js';

const router = Router();
router.use(authMiddleware);

const VALID_TYPES = ['locations', 'npcs', 'characters', 'creatures', 'items', 'maps', 'tokens'];

const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        const type = req.query.type || 'locations';
        if (!VALID_TYPES.includes(type)) {
            return cb(new Error('Invalid upload type'));
        }
        const uploadDir = path.resolve('uploads', type);
        if (!fs.existsSync(uploadDir)) {
            fs.mkdirSync(uploadDir, { recursive: true });
        }
        cb(null, uploadDir);
    },
    filename: (req, file, cb) => {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        const ext = path.extname(file.originalname);
        cb(null, uniqueSuffix + ext);
    }
});

const upload = multer({
    storage,
    limits: { fileSize: 5 * 1024 * 1024 },
    fileFilter: (req, file, cb) => {
        if (file.mimetype.startsWith('image/')) {
            cb(null, true);
        } else {
            cb(new Error('Только изображения'));
        }
    }
});

// POST /api/upload - Загрузка изображения на сервер
router.post('/', upload.single('file'), (req, res) => {
    if (!req.file) {
        return res.status(400).json({ error: 'Файл не загружен' });
    }
    const type = req.query.type || 'locations';
    const filePath = `/uploads/${type}/${req.file.filename}`;
    res.json({ path: filePath });
});

export default router;