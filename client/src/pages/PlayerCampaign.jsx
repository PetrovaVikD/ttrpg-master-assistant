import { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import Header from '../components/Header.jsx';
import api from '../services/api.js';
import PlayerLobby from './PlayerLobby.jsx';
import PlayerWorkspace from './PlayerWorkspace.jsx';

export default function PlayerCampaign() {
    const { worldId, campaignId } = useParams();
    const [status, setStatus] = useState(null);  
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    useEffect(() => {
        api.get(`/player/campaigns/${campaignId}/session-status`)
            .then(res => setStatus(res.data))
            .catch(err => {
                console.error(err);
                setError(err.response?.data?.error || 'Не удалось загрузить кампанию');
            })
            .finally(() => setLoading(false));
    }, [campaignId]);

    if (loading) return <><Header /><div style={{ padding: '2rem' }}>Загрузка…</div></>;
    if (error || !status) return (
        <>
            <Header />
            <div style={{ padding: '2rem' }}>
                <div className="panel" style={{ textAlign: 'center', padding: '2rem' }}>
                    {error || 'Кампания не найдена или у вас нет доступа'}
                </div>
            </div>
        </>
    );

    const sessionActive = !!status.is_session_active;

    return (
        <>
            <Header />
            <nav style={{
                background: 'var(--panel-dark)',
                padding: '0.5rem 2rem',
                display: 'flex',
                gap: '0.5rem',
                borderBottom: '2px solid var(--border)',
                flexWrap: 'wrap'
            }}>
                <Link to="/player/campaigns" style={{ color: 'var(--text-light)', textDecoration: 'none', marginRight: '1rem', display: 'flex', alignItems: 'center' }}>
                    ← Мои кампании
                </Link>
                <span style={{ color: '#d4c5b0', padding: '0.5rem 0', fontFamily: "'PT Serif', serif", fontSize: '1.05rem' }}>
                    {status.campaign_name}
                </span>
                <span style={{
                    marginLeft: 'auto',
                    alignSelf: 'center',
                    fontSize: '0.8rem',
                    padding: '0.3rem 0.75rem',
                    borderRadius: '4px',
                    background: sessionActive ? 'rgba(74, 124, 89, 0.3)' : 'rgba(139, 0, 0, 0.3)',
                    color: sessionActive ? '#90ee90' : '#ff8a80',
                    border: '1px solid ' + (sessionActive ? '#4a7c59' : '#8b0000')
                }}>
                    {sessionActive ? 'Сессия идёт' : 'Сессия не запущена'}
                </span>
            </nav>

            {sessionActive
                ? <PlayerWorkspace worldId={worldId} campaignId={campaignId} campaignName={status.campaign_name} />
                : <PlayerLobby campaignName={status.campaign_name} />}
        </>
    );
}