import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../services/api.js';
import Header from '../components/Header.jsx';

export default function Dashboard() {
    const [user, setUser] = useState(null);
    const [loading, setLoading] = useState(true);
    const navigate = useNavigate();

    useEffect(() => {
        const fetchUser = async () => {
            try {
                const { data } = await api.get('/auth/me');
                setUser(data);
            } catch (err) {
                console.error('Failed to fetch user:', err);
                // Если токен невалиден — выходим
                localStorage.removeItem('token');
                localStorage.removeItem('user');
                navigate('/login');
            } finally {
                setLoading(false);
            }
        };
        fetchUser();
    }, [navigate]);

    if (loading) return <div style={{ padding: '2rem' }}>Загрузка...</div>;

    return (
        <>
            <Header />
            <div style={{ padding: '2rem' }}>
                <h1>Добро пожаловать, {user.email}</h1>
                <p>Роль: {user.role === 'master' ? 'Мастер' : 'Игрок'}</p>
                <p style={{ marginTop: '1rem', color: 'var(--panel-medium)' }}>
                    Здесь будет список миров и кампаний (Спринт 2).
                </p>
            </div>
        </>
    );
}