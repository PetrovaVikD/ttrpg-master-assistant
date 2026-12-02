import { useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import Header from '../components/Header.jsx';
import PlayerLobby from './PlayerLobby.jsx';
import PlayerWorkspace from './PlayerWorkspace.jsx';

export default function PlayerCampaign() {
    const { worldId, campaignId } = useParams();
    // Демо-состояние: запущена ли сессия мастером
    const [sessionActive] = useState(true);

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
                <Link to="/campaigns" style={{ color: 'var(--text-light)', textDecoration: 'none', marginRight: '1rem', display: 'flex', alignItems: 'center' }}>
                    ← Мои кампании
                </Link>
                <span style={{ color: '#d4c5b0', padding: '0.5rem 0', fontFamily: "'PT Serif', serif", fontSize: '1.05rem' }}>
                    Сокрытое в тенях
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

            {sessionActive ? <PlayerWorkspace worldId={worldId} campaignId={campaignId} /> : <PlayerLobby worldId={worldId} campaignId={campaignId} />}
        </>
    );
}