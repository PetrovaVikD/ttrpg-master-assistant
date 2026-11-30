import { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import api from '../services/api.js';
import Header from '../components/Header.jsx';

const NAV_TABS = [
    { id: 'campaigns', label: 'Кампании' }, // Пока сделаем кампании первым разделом
    { id: 'notes', label: 'Заметки' },
    { id: 'npcs', label: 'НПС' },
    { id: 'characters', label: 'Персонажи' },
    { id: 'locations', label: 'Локации' },
    { id: 'bestiary', label: 'Бестиарий' },
    { id: 'items', label: 'Предметы' },
    { id: 'map', label: 'Карта' },
];

export default function WorldWorkspace() {
    const { id } = useParams();
    const navigate = useNavigate();
    const [world, setWorld] = useState(null);
    const [activeTab, setActiveTab] = useState('campaigns');
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        api.get(`/worlds/${id}`)
            .then(res => setWorld(res.data))
            .catch((err) => {
                console.error('Ошибка загрузки мира:', err);
                alert('Ошибка: ' + (err.response?.data?.error || err.message));
                // НЕ перенаправляем, просто показываем ошибку
            })
            .finally(() => setLoading(false));
    }, [id, navigate]);

    if (loading) return <div style={{ padding: '2rem' }}>Загрузка...</div>;

    return (
        <>
            <Header />
            {/* Панель навигации по разделам мира */}
            <nav style={{
                background: 'var(--panel-dark)',
                padding: '0.5rem 2rem',
                display: 'flex',
                gap: '0.5rem',
                borderBottom: '2px solid var(--border)'
            }}>
                <Link to="/dashboard" style={{ color: 'var(--text-light)', textDecoration: 'none', marginRight: '1rem', display: 'flex', alignItems: 'center' }}>
                    ← Назад к мирам
                </Link>
                {NAV_TABS.map(tab => (
                    <button
                        key={tab.id}
                        onClick={() => setActiveTab(tab.id)}
                        style={{
                            background: activeTab === tab.id ? 'var(--accent)' : 'transparent',
                            color: 'var(--text-light)',
                            border: 'none',
                            padding: '0.5rem 1rem',
                            cursor: 'pointer',
                            fontFamily: 'inherit'
                        }}
                    >
                        {tab.label}
                    </button>
                ))}
            </nav>

            {/* Основной контент раздела */}
            <div style={{ padding: '2rem' }}>
                <h2 style={{ marginBottom: '1rem' }}>{world.name} — {NAV_TABS.find(t => t.id === activeTab)?.label}</h2>

                {/* Пока рендерим только кампании, остальные разделы добавим в следующих шагах */}
                {activeTab === 'campaigns' && <CampaignsList worldId={id} isMaster={world.owner_id === JSON.parse(localStorage.getItem('user')).id} />}
                {activeTab !== 'campaigns' && (
                    <div className="panel" style={{ textAlign: 'center', padding: '2rem' }}>
                        Раздел "{NAV_TABS.find(t => t.id === activeTab)?.label}" будет реализован в следующем шаге.
                    </div>
                )}
            </div>
        </>
    );
}

// Вложенный компонент списка кампаний внутри мира
function CampaignsList({ worldId, isMaster }) {
    const [campaigns, setCampaigns] = useState([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        // Фильтруем кампании по world_id
        api.get(`/campaigns?world_id=${worldId}`)
            .then(res => setCampaigns(res.data))
            .catch(() => { })
            .finally(() => setLoading(false));
    }, [worldId]);

    const handleDelete = async (id, name) => {
        if (!confirm(`Удалить кампанию "${name}"?`)) return;
        try {
            await api.delete(`/campaigns/${id}`);
            setCampaigns(campaigns.filter(c => c.id !== id));
        } catch (err) {
            alert('Ошибка удаления');
        }
    };

    if (loading) return <div>Загрузка кампаний...</div>;

    return (
        <div>
            {isMaster && (
                <Link to={`/worlds/${worldId}/campaigns/new`}>
                    <button style={{ marginBottom: '1rem' }}>+ Создать кампанию</button>
                </Link>
            )}

            {campaigns.length === 0 ? (
                <div className="panel" style={{ textAlign: 'center', padding: '2rem' }}>
                    В этом мире пока нет кампаний.
                </div>
            ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '1rem' }}>
                    {campaigns.map(c => (
                        <div key={c.id} className="panel">
                            <h3>{c.name}</h3>
                            <p style={{ fontSize: '0.9rem', marginBottom: '1rem' }}>
                                {c.description || 'Нет описания'}
                            </p>
                            <div style={{ display: 'flex', gap: '0.5rem' }}>
                                <Link to={`/worlds/${worldId}/campaigns/${c.id}`}>
                                    <button>Открыть</button>
                                </Link>
                                {isMaster && (
                                    <button onClick={() => handleDelete(c.id, c.name)} style={{ background: '#8b0000' }}>
                                        Удалить
                                    </button>
                                )}
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}