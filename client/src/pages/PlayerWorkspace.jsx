import { useState } from 'react';
import PlayerSidebar from './PlayerSidebar.jsx';

function Icon({ path, size = 22, color = '#d4c5b0' }) {
    return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            {path}
        </svg>
    );
}

const ICONS = {
    dice: <><rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="8.5" cy="8.5" r="1" fill="currentColor" /><circle cx="15.5" cy="15.5" r="1" fill="currentColor" /><circle cx="15.5" cy="8.5" r="1" fill="currentColor" /><circle cx="8.5" cy="15.5" r="1" fill="currentColor" /><circle cx="12" cy="12" r="1" fill="currentColor" /></>,
    brush: <><path d="M9.06 11.9l8.07-8.06a2.85 2.85 0 1 1 4.03 4.03l-8.06 8.08" /><path d="M7.07 14.94c-1.66 0-3 1.35-3 3.02 0 1.33-2.5 1.52-2 2.02 1.08 1.1 2.49 2.02 4 2.02 2.2 0 4-1.8 4-4.04a3.01 3.01 0 0 0-3-3.02z" /></>,
    close: <><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></>,
};

// Токены: свои (можно двигать) и общие видимые. Скрытые мастером — не видны
const MY_TOKENS = [
    { id: 1, label: 'Элара', x: 35, y: 45, color: '#4a7c59', size: 40, mine: true },
    { id: 4, label: 'Кадар', x: 38, y: 48, color: '#4a7c59', size: 40, mine: true },
];
const OTHER_TOKENS = [
    { id: 2, label: 'Торин', x: 32, y: 47, color: '#4a7c59', size: 40, mine: false },
    { id: 3, label: 'Гоблин', x: 65, y: 30, color: '#8b0000', size: 36, mine: false },
];

const INITIATIVE = [
    { id: 1, name: 'Элара', initiative: 18, hp: 38, maxHp: 38, isCurrent: true },
    { id: 3, name: 'Гоблин', initiative: 15, hp: 7, maxHp: 7, isCurrent: false },
    { id: 2, name: 'Торин', initiative: 12, hp: 52, maxHp: 52, isCurrent: false },
    { id: 4, name: 'Кадар', initiative: 7, hp: 36, maxHp: 36, isCurrent: false },
];

const DICE_TYPES = [4, 6, 8, 10, 12, 20, 100];

export default function PlayerWorkspace() {
    const [activeTool, setActiveTool] = useState('select');
    const [sidebarOpen, setSidebarOpen] = useState(true);
    const [round] = useState(1);
    const [diceModalOpen, setDiceModalOpen] = useState(false);
    const [diceType, setDiceType] = useState(20);
    const [diceCount, setDiceCount] = useState(1);
    const [diceResult, setDiceResult] = useState(null);

    const handleRollDice = () => {
        const rolls = Array.from({ length: diceCount }, () => Math.floor(Math.random() * diceType) + 1);
        const total = rolls.reduce((a, b) => a + b, 0);
        setDiceResult({ rolls, total });
    };

    return (
        <div style={{ display: 'flex', height: 'calc(100vh - 121px)', minHeight: '500px', position: 'relative' }}>

            {/* ЛЕВАЯ ПАНЕЛЬ ИНСТРУМЕНТОВ ИГРОКА */}
            <div style={{
                width: '64px',
                background: 'var(--panel-dark)',
                borderRight: '2px solid var(--border)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                padding: '0.75rem 0',
                gap: '0.5rem',
                flexShrink: 0,
                zIndex: 10
            }}>
                <button
                    onClick={() => setDiceModalOpen(true)}
                    title="Бросок кубиков"
                    style={{
                        width: '48px', height: '48px', borderRadius: '8px',
                        border: '1px solid var(--border)', background: 'transparent',
                        cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#d4c5b0'
                    }}
                >
                    <Icon path={ICONS.dice} />
                </button>
                <button
                    onClick={() => setActiveTool(activeTool === 'brush' ? 'select' : 'brush')}
                    title="Кисть (рисование на общем слое)"
                    style={{
                        width: '48px', height: '48px', borderRadius: '8px',
                        border: activeTool === 'brush' ? '2px solid var(--accent)' : '1px solid var(--border)',
                        background: activeTool === 'brush' ? 'rgba(139, 90, 43, 0.3)' : 'transparent',
                        cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: activeTool === 'brush' ? '#fff' : '#d4c5b0'
                    }}
                >
                    <Icon path={ICONS.brush} />
                </button>

                <div style={{ marginTop: 'auto', width: '40px', height: '1px', background: 'var(--border)', margin: '0.25rem 0' }} />
                <button
                    onClick={() => setSidebarOpen(!sidebarOpen)}
                    title={sidebarOpen ? 'Скрыть панель' : 'Показать панель'}
                    style={{
                        width: '48px', height: '40px', borderRadius: '6px', border: '1px solid var(--border)',
                        background: 'transparent', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#d4c5b0'
                    }}
                >
                    <Icon path={<polyline points={sidebarOpen ? '9 18 15 12 9 6' : '15 18 9 12 15 6'} />} size={18} />
                </button>
            </div>

            {/* КАРТА */}
            <div style={{ flex: 1, position: 'relative', overflow: 'hidden' }}>
                <div style={{
                    position: 'absolute', inset: 0,
                    backgroundImage: 'url(https://i.pinimg.com/736x/c5/b9/c8/c5b9c8585339876309aece41b5212c9b.jpg)',
                    backgroundSize: 'cover', backgroundPosition: 'center', filter: 'brightness(0.85)'
                }} />

                {/* Туман войны — скрытые области (демо: правый верхний угол) */}
                <div style={{
                    position: 'absolute', top: 0, right: 0, width: '35%', height: '30%',
                    background: '#000', pointerEvents: 'none'
                }} />

                {/* Свои токены (выделены, двигаются) */}
                {MY_TOKENS.map(token => (
                    <div
                        key={token.id}
                        style={{
                            position: 'absolute', left: `${token.x}%`, top: `${token.y}%`,
                            width: `${token.size}px`, height: `${token.size}px`, transform: 'translate(-50%, -50%)',
                            borderRadius: '50%', background: token.color, border: '2px solid #fff',
                            boxShadow: '0 0 0 3px var(--accent), 0 2px 8px rgba(0,0,0,0.5)',
                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                            color: 'white', fontSize: '0.7rem', fontWeight: 'bold', cursor: 'move'
                        }}
                        title={`${token.label} (ваш персонаж)`}
                    >
                        {token.label.charAt(0)}
                    </div>
                ))}

                {/* Чужие токены (только просмотр) */}
                {OTHER_TOKENS.map(token => (
                    <div
                        key={token.id}
                        style={{
                            position: 'absolute', left: `${token.x}%`, top: `${token.y}%`,
                            width: `${token.size}px`, height: `${token.size}px`, transform: 'translate(-50%, -50%)',
                            borderRadius: '50%', background: token.color, border: '2px solid white',
                            boxShadow: '0 2px 8px rgba(0,0,0,0.5)',
                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                            color: 'white', fontSize: '0.7rem', fontWeight: 'bold', cursor: 'default', opacity: 0.85
                        }}
                        title={token.label}
                    >
                        {token.label.charAt(0)}
                    </div>
                ))}

                {/* Индикаторы */}
                <div style={{ position: 'absolute', top: '1rem', left: '1rem', display: 'flex', gap: '0.5rem', zIndex: 10 }}>
                    <div style={{
                        background: 'var(--panel-dark)', color: '#d4c5b0', padding: '0.4rem 0.8rem',
                        borderRadius: '6px', fontSize: '0.85rem', border: '1px solid var(--border)'
                    }}>
                        Таверна "Пьяный грифон" • Раунд {round}
                    </div>
                </div>

                {/* Трекер инициативы (только просмотр) */}
                <div style={{
                    position: 'absolute', bottom: 0, left: 0, right: 0,
                    background: 'var(--panel-dark)', borderTop: '2px solid var(--border)', zIndex: 10, maxHeight: '180px'
                }}>
                    <div style={{
                        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                        padding: '0.5rem 1rem', borderBottom: '1px solid var(--border)'
                    }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                            <strong style={{ fontFamily: "'PT Serif', serif", color: '#d4c5b0', fontSize: '1rem' }}>Трекер инициативы</strong>
                            <span style={{ fontSize: '0.85rem', opacity: 0.7 }}>Раунд {round}</span>
                        </div>
                    </div>

                    <div style={{ display: 'flex', gap: '0.5rem', padding: '0.5rem 1rem', overflowX: 'auto' }}>
                        {INITIATIVE.map(p => (
                            <div key={p.id} style={{
                                minWidth: '120px', padding: '0.75rem', borderRadius: '6px',
                                border: p.isCurrent ? '2px solid var(--accent)' : '1px solid var(--border)',
                                background: p.isCurrent ? 'rgba(139, 90, 43, 0.3)' : 'var(--panel-medium)',
                                position: 'relative', textAlign: 'center'
                            }}>
                                {p.isCurrent && (
                                    <div style={{
                                        position: 'absolute', top: '-6px', right: '-6px', width: '16px', height: '16px',
                                        borderRadius: '50%', background: 'var(--accent)', border: '2px solid white'
                                    }} />
                                )}
                                <strong style={{ fontSize: '0.95rem', color: '#d4c5b0', fontFamily: "'PT Serif', serif" }}>{p.name}</strong>
                            </div>
                        ))}
                    </div>
                </div>
            </div>

            {/* ПРАВАЯ БОКОВАЯ ПАНЕЛЬ */}
            {sidebarOpen && <PlayerSidebar />}

            {/* МОДАЛКА БРОСКА КУБИКОВ */}
            {diceModalOpen && (
                <div style={{
                    position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000
                }} onClick={() => { setDiceModalOpen(false); setDiceResult(null); }}>
                    <div className="panel" style={{ maxWidth: '400px', width: '90%', padding: '1.5rem' }} onClick={(e) => e.stopPropagation()}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                            <h3 style={{ fontFamily: "'PT Serif', serif", margin: 0 }}>Бросок кубиков</h3>
                            <button onClick={() => { setDiceModalOpen(false); setDiceResult(null); }} style={{ background: 'transparent', border: 'none', color: '#d4c5b0', cursor: 'pointer', fontSize: '1.2rem' }}>
                                <Icon path={ICONS.close} size={18} />
                            </button>
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '0.5rem', marginBottom: '1rem' }}>
                            {DICE_TYPES.map(d => (
                                <button
                                    key={d}
                                    onClick={() => setDiceType(d)}
                                    style={{
                                        padding: '0.6rem', borderRadius: '6px',
                                        border: diceType === d ? '2px solid var(--accent)' : '1px solid var(--border)',
                                        background: diceType === d ? 'rgba(139, 90, 43, 0.3)' : 'transparent',
                                        color: diceType === d ? '#fff' : '#d4c5b0', cursor: 'pointer', fontFamily: 'inherit', fontSize: '0.9rem'
                                    }}
                                >
                                    d{d}
                                </button>
                            ))}
                        </div>

                        <div style={{ marginBottom: '1rem' }}>
                            <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 'bold', fontSize: '0.9rem' }}>Количество кубиков</label>
                            <input
                                type="number" min="1" max="10" value={diceCount}
                                onChange={(e) => setDiceCount(parseInt(e.target.value) || 1)}
                                style={{ width: '80px', padding: '0.5rem', fontFamily: 'inherit' }}
                            />
                        </div>

                        <button onClick={handleRollDice} style={{ width: '100%', padding: '0.75rem', background: 'var(--accent)', color: 'white', border: 'none', borderRadius: '6px', cursor: 'pointer', fontFamily: 'inherit', fontSize: '1rem' }}>
                            Бросить {diceCount}d{diceType}
                        </button>

                        {diceResult && (
                            <div style={{ marginTop: '1rem', padding: '1rem', background: 'var(--panel-medium)', borderRadius: '6px', textAlign: 'center' }}>
                                <div style={{ fontSize: '0.8rem', opacity: 0.7, marginBottom: '0.5rem' }}>Результат (приватный бросок)</div>
                                <div style={{ fontSize: '2rem', fontFamily: "'PT Serif', serif", fontWeight: 'bold', color: '#fff' }}>{diceResult.total}</div>
                                {diceResult.rolls.length > 1 && (
                                    <div style={{ fontSize: '0.85rem', opacity: 0.8, marginTop: '0.25rem' }}>
                                        {diceResult.rolls.join(' + ')}
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}