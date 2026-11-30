import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../services/api.js';
import Header from '../components/Header.jsx';

export default function Dashboard() {
    const [user, setUser] = useState(null);
    const [worlds, setWorlds] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const navigate = useNavigate();

    useEffect(() => {
        const fetchData = async () => {
            try {
                setError('');
                const [userRes, worldsRes] = await Promise.all([
                    api.get('/auth/me'),
                    api.get('/worlds'),
                ]);
                setUser(userRes.data);
                setWorlds(worldsRes.data);
            } catch (err) {
                setError(err.response?.data?.error || 'Ошибка загрузки');
                if (err.response?.status === 401) navigate('/login');
            } finally {
                setLoading(false);
            }
        };
        fetchData();
    }, [navigate]);

    const handleDelete = async (e, id, name) => {
        e.stopPropagation();
        if (!confirm(`Удалить мир "${name}"?`)) return;
        try {
            await api.delete(`/worlds/${id}`);
            setWorlds(worlds.filter(w => w.id !== id));
        } catch (err) {
            alert('Ошибка удаления: ' + (err.response?.data?.error || err.message));
        }
    };

    if (loading) return <div style={{ padding: '2rem' }}>Загрузка...</div>;

    if (error) {
        return (
            <>
                <Header />
                <div style={{ padding: '2rem' }}>
                    <div className="panel">
                        <h2>Ошибка загрузки</h2>
                        <p>{error}</p>
                        <button onClick={() => window.location.reload()} style={{ marginTop: '1rem' }}>
                            Попробовать снова
                        </button>
                    </div>
                </div>
            </>
        );
    }

    const isMaster = user.role === 'master';

    return (
        <>
            <Header />
            <div style={{ padding: '2rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
                    <h1>Мои миры</h1>
                    {isMaster && (
                        <button onClick={() => navigate('/worlds/new')}>+ Создать мир</button>
                    )}
                </div>

                {worlds.length === 0 ? (
                    <div className="panel" style={{ textAlign: 'center', padding: '2rem' }}>
                        {isMaster ? 'У вас пока нет миров. Создайте первый!' : 'Вы пока не участвуете ни в одном мире.'}
                    </div>
                ) : (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '1rem' }}>
                        {worlds.map(world => (
                            <div
                                key={world.id}
                                className="panel"
                                onClick={() => navigate(`/worlds/${world.id}`)}
                                style={{ cursor: 'pointer', transition: 'transform 0.2s' }}
                                onMouseEnter={(e) => e.currentTarget.style.transform = 'translateY(-2px)'}
                                onMouseLeave={(e) => e.currentTarget.style.transform = 'translateY(0)'}
                            >
                                <h3>{world.name}</h3>
                                <p style={{ margin: '0.5rem 0', fontSize: '0.9rem', opacity: 0.8 }}>
                                    {world.game_system_name || 'Без ролевой системы'}
                                </p>
                                <p style={{ fontSize: '0.9rem', marginBottom: '1rem' }}>
                                    {world.description || 'Нет описания'}
                                </p>
                                {isMaster && (
                                    <button
                                        onClick={(e) => handleDelete(e, world.id, world.name)}
                                        style={{ background: '#8b0000', fontSize: '0.8rem' }}
                                    >
                                        Удалить
                                    </button>
                                )}
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </>
    );
}