import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { BrowserRouter } from 'react-router-dom';
import Login from '../pages/Login.jsx';

describe('Login page', () => {
    it('should render login form', () => {
        render(
            <BrowserRouter>
                <Login />
            </BrowserRouter>
        );

        expect(screen.getByPlaceholderText('Email')).toBeDefined();
        expect(screen.getByPlaceholderText('Пароль')).toBeDefined();
        expect(screen.getByText('Войти')).toBeDefined();
    });

    it('should show error on invalid credentials', async () => {
        render(
            <BrowserRouter>
                <Login />
            </BrowserRouter>
        );

        await userEvent.type(screen.getByPlaceholderText('Email'), 'wrong@test.ru');
        await userEvent.type(screen.getByPlaceholderText('Пароль'), 'wrongpass');
        await userEvent.click(screen.getByText('Войти'));

        // Ждём появления ошибки (мокаем API в реальном тесте)
        expect(screen.getByText(/ошибка/i)).toBeDefined();
    });
});