import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import api from '../services/api.js';

export default function Register() {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [role, setRole] = useState('player');
    const [error, setError] = useState('');
    const navigate = useNavigate();

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');
        try {
            await api.post('/auth/register', { email, password, role });
            navigate('/login');
        } catch (err) {
            setError(err.response?.data?.error || 'Ошибка регистрации');
        }
    };

    return (
        <div style={{ maxWidth: 400, margin: '100px auto' }}>
            <div className="panel">
                <h2>Регистрация</h2>
                <form onSubmit={handleSubmit} style={{ marginTop: '1rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                    <input type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} required />
                    <input type="password" placeholder="Пароль" value={password} onChange={(e) => setPassword(e.target.value)} required />
                    <select value={role} onChange={(e) => setRole(e.target.value)} style={{ padding: '0.5rem' }}>
                        <option value="player">Игрок</option>
                        <option value="master">Мастер</option>
                    </select>
                    {error && <div style={{ color: '#ff8a80' }}>{error}</div>}
                    <button type="submit">Зарегистрироваться</button>
                    <Link to="/login" style={{ color: 'var(--text-light)', textAlign: 'center' }}>
                        Уже есть аккаунт? Войти
                    </Link>
                </form>
            </div>
        </div>
    );
}