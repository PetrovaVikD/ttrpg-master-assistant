import { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import api from '../services/api.js';
import Header from '../components/Header.jsx';

export default function CampaignsDashboard() {
    const [user, setUser] = useState(null);
    const [campaigns, setCampaigns] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const navigate = useNavigate();

    useEffect(() => {
        const fetchData = async () => {
            try {
                setError('');
                const [userRes, campaignsRes] = await Promise.all([
                    api.get('/auth/me'),
                    api.get('/campaigns'),
                ]);
                setUser(userRes.data);
                setCampaigns(campaignsRes.data);
            } catch (err) {
                setError(err.response?.data?.error || 'Ошибка загрузки');
                if (err.response?.status === 401) navigate('/login');
            } finally {
                setLoading(false);
            }
        };

        fetchData();
    }, [navigate, user?.role]);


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

    return (
        <>
            <Header />
            <div style={{ padding: '2rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
                    <h1>Мои кампании</h1>
                    <button onClick={() => {
                         api.get('/campaigns')
                         .then(res => setCampaigns(res.data))
                         .catch(() => { });
                    }}>
                         Обновить
                    </button>
                </div>

                {campaigns.length === 0 ? (
                    <div className="panel" style={{ textAlign: 'center', padding: '2rem' }}>
                        У вас пока нет кампаний.
                    </div>
                ) : (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '1rem' }}>
                        {campaigns.map(campaign => (
                            <div
                                key={campaign.id}
                                className="panel"
                                onClick={() => navigate(`/worlds/${campaign.world_id}/campaigns/${campaign.id}`)}
                                style={{ cursor: 'pointer', transition: 'transform 0.2s' }}
                                onMouseEnter={(e) => e.currentTarget.style.transform = 'translateY(-2px)'}
                                onMouseLeave={(e) => e.currentTarget.style.transform = 'translateY(0)'}
                            >
                                <h3>{campaign.name}</h3>
                                <p style={{ margin: '0.5rem 0', fontSize: '0.9rem', opacity: 0.8 }}>
                                    Мир: {campaign.world_name}
                                </p>
                                <p style={{ fontSize: '0.9rem', marginBottom: '1rem' }}>
                                    {campaign.description || 'Нет описания'}
                                </p>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </>
    );
}