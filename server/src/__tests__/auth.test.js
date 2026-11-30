import { describe, it, expect } from 'vitest';
import bcrypt from 'bcrypt';

describe('Auth functions', () => {
    it('should hash password correctly', async () => {
        const password = 'test123';
        const hash = await bcrypt.hash(password, 10);

        expect(hash).toBeDefined();
        expect(hash).not.toBe(password);
        expect(hash.length).toBe(60); // bcrypt hash length
    });

    it('should verify password correctly', async () => {
        const password = 'test123';
        const hash = await bcrypt.hash(password, 10);

        const isValid = await bcrypt.compare(password, hash);
        expect(isValid).toBe(true);

        const isInvalid = await bcrypt.compare('wrong', hash);
        expect(isInvalid).toBe(false);
    });
});