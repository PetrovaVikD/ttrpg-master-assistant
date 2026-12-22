import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import api from '../services/api.js';
import { formatAbilityModifier } from '../utils/characterUtils.js';

function HeartIcon() {
    return (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#d4c5b0" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
        </svg>
    );
}

function ShieldIcon() {
    return (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#d4c5b0" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
        </svg>
    );
}

export default function CampaignCharactersList({ isMaster }) {
    const { worldId, campaignId } = useParams();
    const [characters, setCharacters] = useState([]);
    const [loading, setLoading] = useState(true);
    const navigate = useNavigate();

    useEffect(() => {
        if (!campaignId) return;

        api.get(`/campaigns/${campaignId}/characters`)
            .then(res => setCharacters(res.data))
            .catch(err => console.error('Failed to load campaign characters:', err))
            .finally(() => setLoading(false));
    }, [campaignId]);

    if (loading) return <div style={{ padding: '2rem', color: 'var(--text-light)' }}>Загрузка персонажей...</div>;

    return (
        <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
                <h3 style={{ fontFamily: "'PT Serif', serif", margin: 0, color: 'var(--text-dark)', fontSize: '1.5rem' }}>
                    Персонажи кампании
                </h3>
                {isMaster && (
                    <button onClick={() => navigate(`/worlds/${worldId}/campaigns/${campaignId}/characters/new`)}>
                        + Создать персонажа
                    </button>
                )}
            </div>

            {characters.length === 0 ? (
                <div className="panel" style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-light)' }}>
                    На эту кампанию пока не назначено персонажей игроков
                </div>
            ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(400px, 1fr))', gap: '1rem' }}>
                    {characters.map(char => {
                        const stats = char.stats || {};
                        const hp = stats.hp || 0;
                        const ac = stats.ac || 0;

                        return (
                            <div key={char.id} className="panel" style={{ padding: '1rem' }}>
                                <div style={{ display: 'flex', gap: '1rem', marginBottom: '0.75rem' }}>
                                    {/* Изображение */}
                                    <div style={{
                                        width: '100px', height: '120px', borderRadius: '8px', flexShrink: 0,
                                        background: char.image_path ? `url(http://localhost:3001${char.image_path}) center top/cover` : '#4a3b32',
                                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                                        color: '#8b7b6f', fontSize: '3rem', fontFamily: "'PT Serif', serif"
                                    }}>
                                        {!char.image_path && char.name.charAt(0)}
                                    </div>

                                    <div style={{ flex: 1 }}>
                                        <h3 style={{ fontFamily: "'PT Serif', serif", margin: '0 0 0.25rem 0', fontSize: '1.2rem', color: 'var(--text-light)' }}>
                                            {char.name}
                                        </h3>
                                        <p style={{ fontSize: '0.85rem', opacity: 0.8, margin: '0 0 0.5rem 0', color: 'var(--text-light)' }}>
                                            {char.race || '—'} • {char.class || '—'} {char.level || '?'} уровня
                                        </p>

                                        <div style={{ display: 'flex', gap: '1rem', fontSize: '0.85rem', alignItems: 'center', marginBottom: '0.5rem', color: 'var(--text-light)' }}>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                                                <HeartIcon /> <span>{hp}</span>
                                            </div>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                                                <ShieldIcon /> <span>{ac}</span>
                                            </div>
                                        </div>

                                        {/* Информация об игроке */}
                                        <div style={{ fontSize: '0.8rem', opacity: 0.7, color: 'var(--text-light)' }}>
                                            Игрок: <strong>{char.player_email || 'Не назначен'}</strong>
                                        </div>
                                    </div>
                                </div>

                                {/* Характеристики */}
                                <div style={{
                                    display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: '0.5rem',
                                    marginBottom: '0.75rem', padding: '0.5rem', background: 'var(--panel-medium)', borderRadius: '6px'
                                }}>
                                    {['str', 'dex', 'con', 'int', 'wis', 'cha'].map(stat => (
                                        <div key={stat} style={{ textAlign: 'center' }}>
                                            <div style={{ fontSize: '0.7rem', opacity: 0.7, color: 'var(--text-light)' }}>
                                                {stat === 'str' ? 'СИЛ' : stat === 'dex' ? 'ЛОВ' : stat === 'con' ? 'ТЕЛ' : stat === 'int' ? 'ИНТ' : stat === 'wis' ? 'МДР' : 'ХАР'}
                                            </div>
                                            <div style={{ fontWeight: 'bold', fontSize: '0.9rem', color: 'var(--text-light)' }}>
                                                {formatAbilityModifier(stats[stat])}
                                            </div>
                                        </div>
                                    ))}
                                </div>

                                {isMaster && (
                                    <button
                                        onClick={() => navigate(`/worlds/${worldId}/characters/${char.id}/edit`, {
                                            state: { fromCampaign: campaignId }
                                        })}
                                        style={{
                                            width: '100%', padding: '0.5rem', borderRadius: '6px',
                                            border: '1px solid var(--border)', background: 'transparent',
                                            cursor: 'pointer', fontFamily: 'inherit', fontSize: '0.9rem', color: 'var(--text-light)'
                                        }}
                                    >
                                        Редактировать
                                    </button>
                                )}
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}