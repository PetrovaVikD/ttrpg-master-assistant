import { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import api from '../services/api.js';
import Header from '../components/Header.jsx';
import NpcsList from './NpcsList.jsx';
import LocationsList from './LocationsList.jsx';
import CharactersList from './CharactersList.jsx';
import BestiaryList from './BestiaryList.jsx';
import ItemsList from './ItemsList.jsx';
import { useSearchParams } from 'react-router-dom';

const NAV_TABS = [
    { id: 'campaigns', label: 'Кампании' },
    { id: 'npcs', label: 'НПС' },
    { id: 'characters', label: 'Персонажи' },
    { id: 'locations', label: 'Локации' },
    { id: 'bestiary', label: 'Бестиарий' },
    { id: 'items', label: 'Предметы' },
];

export default function WorldWorkspace() {
    const { id } = useParams();
    const navigate = useNavigate();
    const [world, setWorld] = useState(null);
    const [searchParams] = useSearchParams();
    const [activeTab, setActiveTab] = useState(searchParams.get('tab') || 'info');
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        api.get(`/worlds/${id}`)
            .then(res => setWorld(res.data))
            .catch((err) => {
                console.error('Ошибка загрузки мира:', err);
                alert('Ошибка: ' + (err.response?.data?.error || err.message));
            })
            .finally(() => setLoading(false));
    }, [id, navigate]);

    if (loading) return <div style={{ padding: '2rem' }}>Загрузка...</div>;
    if (!world) return <div style={{ padding: '2rem' }}>Мир не найден</div>;

    const user = JSON.parse(localStorage.getItem('user') || '{}');
    const isMaster = world.owner_id === user.id;

    return (
        <>
            <Header />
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

            <div style={{ padding: '2rem' }}>

                {activeTab === 'campaigns' && <CampaignsList worldId={id} isMaster={isMaster} />}
                {activeTab === 'npcs' && <NpcsList worldId={id} isMaster={isMaster} />}
                {activeTab === 'characters' && <CharactersList worldId={id} isMaster={isMaster} />}
                {activeTab === 'locations' && <LocationsList worldId={id} isMaster={isMaster} />}
                {activeTab === 'bestiary' && <BestiaryList worldId={id} isMaster={isMaster} />}
                {activeTab === 'items' && <ItemsList worldId={id} isMaster={isMaster} />}
            </div>
        </>
    );
}

function CampaignsList({ worldId, isMaster }) {
    const [campaigns, setCampaigns] = useState([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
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