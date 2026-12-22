import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import api from '../services/api.js';

export default function Login() {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const navigate = useNavigate();

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');
        try {
            const { data } = await api.post('/auth/login', { email, password });
            localStorage.setItem('token', data.token);
            localStorage.setItem('user', JSON.stringify(data.user));
            const redirectPath = data.user.role === 'master' ? '/dashboard' : '/player/campaigns';
            navigate(redirectPath);
        } catch (err) {
            setError(err.response?.data?.error || 'Ошибка входа');
        }
    };

    return (
        <div style={{ maxWidth: 400, margin: '100px auto' }}>
            <div className="panel">
                <h2>Вход в систему</h2>
                <form onSubmit={handleSubmit} style={{ marginTop: '1rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                    <input type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} required />
                    <input type="password" placeholder="Пароль" value={password} onChange={(e) => setPassword(e.target.value)} required />
                    {error && <div style={{ color: '#ff8a80' }}>{error}</div>}
                    <button type="submit">Войти</button>
                    <Link to="/register" style={{ color: 'var(--text-light)', textAlign: 'center' }}>
                        Нет аккаунта? Зарегистрироваться
                    </Link>
                </form>
            </div>
        </div>
    );
}