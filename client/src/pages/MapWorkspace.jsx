import { useState } from 'react';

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
function Icon({ path, size = 22, color = '#d4c5b0' }) {
    return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            {path}
        </svg>
    );
}

const ICONS = {
    battle: <path d="M14.5 17.5L3 6V3h3l11.5 11.5M13 19l6-6M16 16l4 4M19 21l2-2" />,
    dice: <><rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="8.5" cy="8.5" r="1" fill="currentColor" /><circle cx="15.5" cy="15.5" r="1" fill="currentColor" /><circle cx="15.5" cy="8.5" r="1" fill="currentColor" /><circle cx="8.5" cy="15.5" r="1" fill="currentColor" /><circle cx="12" cy="12" r="1" fill="currentColor" /></>,
    upload: <><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="17 8 12 3 7 8" /><line x1="12" y1="3" x2="12" y2="15" /></>,
    token: <><circle cx="12" cy="12" r="10" /><circle cx="12" cy="12" r="3" fill="currentColor" /></>,
    fog: <><path d="M2 12s4-8 10-8 10 8 10 8-4 8-11 8-11-8-11-8z" /><path d="M4 4l16 16" /></>,
    brush: <><path d="M9.06 11.9l8.07-8.06a2.85 2.85 0 1 1 4.03 4.03l-8.06 8.08" /><path d="M7.07 14.94c-1.66 0-3 1.35-3 3.02 0 1.33-2.5 1.52-2 2.02 1.08 1.1 2.49 2.02 4 2.02 2.2 0 4-1.8 4-4.04a3.01 3.01 0 0 0-3-3.02z" /></>,
    layers: <><polygon points="12 2 2 7 12 12 22 7 12 2" /><polyline points="2 17 12 22 22 17" /><polyline points="2 12 12 17 22 12" /></>,
    finishTurn: <><polyline points="13 17 18 12 13 7" /><polyline points="6 17 11 12 6 7" /></>,
    timer: <><circle cx="12" cy="13" r="8" /><polyline points="12 9 12 13 14 15" /><line x1="10" y1="2" x2="14" y2="2" /></>,
    close: <><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></>,
    map: <><polygon points="1 6 1 22 8 18 16 22 23 18 23 2 16 6 8 2 1 6" /><line x1="8" y1="2" x2="8" y2="18" /><line x1="16" y1="6" x2="16" y2="22" /></>,
    chevronRight: <polyline points="9 18 15 12 9 6" />,
    chevronLeft: <polyline points="15 18 9 12 15 6" />,
};

const DEMO_MAPS = [
    { id: 1, name: 'Таверна "Пьяный грифон"', is_active: true },
    { id: 2, name: 'Подвалы Академии Квиоф', is_active: false },
    { id: 3, name: 'Портовый квартал', is_active: false },
];

const DEMO_TOKENS = [
    { id: 1, label: 'Элара', x: 35, y: 45, color: '#4a7c59', size: 40, visible: true },
    { id: 2, label: 'Торин', x: 38, y: 48, color: '#4a7c59', size: 40, visible: true },
    { id: 3, label: 'Мира', x: 32, y: 47, color: '#4a7c59', size: 40, visible: true },
    { id: 4, label: 'Гоблин 1', x: 65, y: 30, color: '#8b0000', size: 36, visible: true },
    { id: 5, label: 'Гоблин 2', x: 68, y: 35, color: '#8b0000', size: 36, visible: false },
    { id: 6, label: 'Сундук', x: 72, y: 55, color: '#8b5a2b', size: 32, visible: true },
];

const DEMO_INITIATIVE = [
    { id: 1, name: 'Элара', initiative: 18, hp: 38, maxHp: 38, isCurrent: true },
    { id: 4, name: 'Гоблин 1', initiative: 15, hp: 7, maxHp: 7, isCurrent: false },
    { id: 2, name: 'Торин', initiative: 12, hp: 52, maxHp: 52, isCurrent: false },
    { id: 5, name: 'Гоблин 2', initiative: 9, hp: 7, maxHp: 7, isCurrent: false },
    { id: 3, name: 'Мира', initiative: 7, hp: 34, maxHp: 34, isCurrent: false },
];

const DEMO_SIDEBAR_NPCS = [
    { id: 1, name: 'Алдерик Квиоф', role: 'Ректор Академии' },
    { id: 2, name: 'Лира Теневая', role: 'Торговка информацией' },
    { id: 3, name: 'Гаррет Железный', role: 'Капитан стражи' },
];

const DEMO_SIDEBAR_LOCATIONS = [
    { id: 1, name: 'Академия Квиоф' },
    { id: 2, name: 'Портовый квартал' },
    { id: 3, name: 'Таверна "Пьяный грифон"' },
];

const DEMO_SIDEBAR_CREATURES = [
    {
        id: 1,
        name: 'Гоблин',
        type: 'Гуманоид',
        size: 'Маленький',
        alignment: 'Нейтрально-злой',
        hp: 7,
        ac: 15,
        speed: '30 фт.',
        cr: '1/4',
        xp: 50,
        image_path: null,
        stats: { str: 8, dex: 14, con: 10, int: 10, wis: 8, cha: 8 },
        skills: ['Скрытность +6'],
        actions: [
            { name: 'Скимитар', type: 'Ближняя атака', description: 'Попадание: +4 к попаданию, досягаемость 5 фт. Урон: 1к6+2 рубящего урона.' }
        ],
    },
    {
        id: 2,
        name: 'Скелет',
        type: 'Нежить',
        size: 'Средний',
        alignment: 'Законно-злой',
        hp: 13,
        ac: 13,
        speed: '30 фт.',
        cr: '1/4',
        xp: 50,
        image_path: 'https://i.pinimg.com/1200x/8c/f9/38/8cf9388b7486c01aee6072c7cef8f424.jpg',
        stats: { str: 10, dex: 14, con: 15, int: 6, wis: 8, cha: 5 },
        skills: ['Восприятие +1'],
        vulnerabilities: ['Дробящий урон'],
        immunities: ['Усталость', 'Отравление'],
        actions: [
            { name: 'Короткий меч', type: 'Ближняя атака', description: 'Попадание: +4 к попаданию, досягаемость 5 фт. Урон: 1к6+2 колющего урона.' },
            { name: 'Короткий лук', type: 'Дальняя атака', description: 'Попадание: +4 к попаданию, дистанция 80/320 фт. Урон: 1к6+2 колющего урона.' }
        ],
    },
];
const DEMO_SIDEBAR_MPS = [
    { id: 15, name: 'Теневой клинок', class: 'Плут 8 уровня' },
    { id: 22, name: 'Стальной щит', class: 'Воин 10 уровня' },
    { id: 8, name: 'Лунный странник', class: 'Следопыт 7 уровня' },
];

export default function MapWorkspace({ campaignId, isMaster }) {
    const [activeTool, setActiveTool] = useState('select');
    const [activeLayer, setActiveLayer] = useState('tokens');
    const [layersDropdownOpen, setLayersDropdownOpen] = useState(false);
    const [battleMode, setBattleMode] = useState(false);
    const [trackerVisible, setTrackerVisible] = useState(false);
    const [tokens] = useState(DEMO_TOKENS);
    const [initiative] = useState(DEMO_INITIATIVE);
    const [round, setRound] = useState(1);
    const [maps] = useState(DEMO_MAPS);
    const [mapsDropdownOpen, setMapsDropdownOpen] = useState(false);
    const [activeMap, setActiveMap] = useState(DEMO_MAPS[0]);
    const [sidebarOpen, setSidebarOpen] = useState(true);
    const [sidebarTab, setSidebarTab] = useState('npcs');

    const tools = [
        { id: 'battle', icon: ICONS.battle, label: 'Режим боя', active: battleMode, onClick: () => { setBattleMode(!battleMode); setTrackerVisible(!battleMode); } },
        { id: 'dice', icon: ICONS.dice, label: 'Бросок кубиков' },
        { id: 'upload', icon: ICONS.upload, label: 'Загрузить карту' },
        { id: 'token', icon: ICONS.token, label: 'Добавить токен', active: activeTool === 'token', onClick: () => setActiveTool(activeTool === 'token' ? 'select' : 'token') },
        { id: 'fog', icon: ICONS.fog, label: 'Туман войны', active: activeTool === 'fog', onClick: () => setActiveTool(activeTool === 'fog' ? 'select' : 'fog') },
        { id: 'brush', icon: ICONS.brush, label: 'Кисть', active: activeTool === 'brush', onClick: () => setActiveTool(activeTool === 'brush' ? 'select' : 'brush') },
    ];

    const layers = [
        { id: 'bg', label: 'Фон' },
        { id: 'master', label: 'Слой мастера' },
        { id: 'tokens', label: 'Слой токенов' },
    ];

    const sidebarTabs = [
        { id: 'npcs', label: 'НПС', items: DEMO_SIDEBAR_NPCS },
        { id: 'mps', label: 'МПС', items: DEMO_SIDEBAR_MPS },
        { id: 'locations', label: 'Локации', items: DEMO_SIDEBAR_LOCATIONS },
        { id: 'creatures', label: 'Бестиарий', items: DEMO_SIDEBAR_CREATURES },
        { id: 'items', label: 'Предметы', items: [] },
    ];

    const currentSidebarTab = sidebarTabs.find(t => t.id === sidebarTab);

    // Кастомный скроллбар для боковой панели
    const scrollbarStyles = `
  .sidebar-scroll::-webkit-scrollbar {
    width: 8px;
  }
  .sidebar-scroll::-webkit-scrollbar-track {
    background: var(--panel-dark);
  }
  .sidebar-scroll::-webkit-scrollbar-thumb {
    background: var(--border);
    border-radius: 4px;
  }
  .sidebar-scroll::-webkit-scrollbar-thumb:hover {
    background: var(--accent);
  }
  .sidebar-scroll {
    scrollbar-width: thin;
    scrollbar-color: var(--border) var(--panel-dark);
  }
`;

    return (
        <div style={{ display: 'flex', height: 'calc(100vh - 121px)', minHeight: '500px', position: 'relative' }}>
            <style>{scrollbarStyles}</style>
            {/* ЛЕВАЯ ПАНЕЛЬ ИНСТРУМЕНТОВ */}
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
                {/* Кнопка переключения карт */}
                <div style={{ position: 'relative', width: '100%', display: 'flex', justifyContent: 'center' }}>
                    <button
                        onClick={() => setMapsDropdownOpen(!mapsDropdownOpen)}
                        title={`Карта: ${activeMap.name}`}
                        style={{
                            width: '48px',
                            height: '48px',
                            borderRadius: '8px',
                            border: mapsDropdownOpen ? '2px solid var(--accent)' : '1px solid var(--border)',
                            background: mapsDropdownOpen ? 'rgba(139, 90, 43, 0.3)' : 'transparent',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            color: '#d4c5b0'
                        }}
                    >
                        <Icon path={ICONS.map} />
                    </button>

                    {mapsDropdownOpen && (
                        <div style={{
                            position: 'absolute',
                            left: '56px',
                            top: 0,
                            background: 'var(--panel-dark)',
                            border: '1px solid var(--border)',
                            borderRadius: '6px',
                            padding: '0.5rem',
                            minWidth: '220px',
                            zIndex: 100,
                            boxShadow: '0 4px 12px rgba(0,0,0,0.5)'
                        }}>
                            <div style={{ fontSize: '0.75rem', opacity: 0.7, marginBottom: '0.5rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Карты кампании</div>
                            {maps.map(map => (
                                <button
                                    key={map.id}
                                    onClick={() => { setActiveMap(map); setMapsDropdownOpen(false); }}
                                    style={{
                                        display: 'block',
                                        width: '100%',
                                        padding: '0.5rem',
                                        marginBottom: '0.25rem',
                                        borderRadius: '4px',
                                        border: activeMap.id === map.id ? '1px solid var(--accent)' : '1px solid transparent',
                                        background: activeMap.id === map.id ? 'rgba(139, 90, 43, 0.2)' : 'transparent',
                                        color: '#d4c5b0',
                                        cursor: 'pointer',
                                        textAlign: 'left',
                                        fontFamily: 'inherit',
                                        fontSize: '0.9rem'
                                    }}
                                >
                                    {map.name}
                                </button>
                            ))}
                        </div>
                    )}
                </div>

                <div style={{ width: '40px', height: '1px', background: 'var(--border)', margin: '0.25rem 0' }} />

                {/* Основные инструменты */}
                {tools.map(tool => (
                    <button
                        key={tool.id}
                        onClick={tool.onClick}
                        title={tool.label}
                        style={{
                            width: '48px',
                            height: '48px',
                            borderRadius: '8px',
                            border: tool.active ? '2px solid var(--accent)' : '1px solid var(--border)',
                            background: tool.active ? 'rgba(139, 90, 43, 0.3)' : 'transparent',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            color: tool.active ? '#fff' : '#d4c5b0',
                            transition: 'all 0.2s'
                        }}
                    >
                        <Icon path={tool.icon} />
                    </button>
                ))}

                <div style={{ width: '40px', height: '1px', background: 'var(--border)', margin: '0.25rem 0' }} />

                {/* Кнопка слоёв с выпадающим списком */}
                <div style={{ position: 'relative', width: '100%', display: 'flex', justifyContent: 'center' }}>
                    <button
                        onClick={() => setLayersDropdownOpen(!layersDropdownOpen)}
                        title={`Слой: ${layers.find(l => l.id === activeLayer)?.label}`}
                        style={{
                            width: '48px',
                            height: '48px',
                            borderRadius: '8px',
                            border: layersDropdownOpen || activeLayer !== 'bg' ? '2px solid var(--accent)' : '1px solid var(--border)',
                            background: layersDropdownOpen ? 'rgba(139, 90, 43, 0.3)' : 'transparent',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            color: layersDropdownOpen ? '#fff' : '#d4c5b0'
                        }}
                    >
                        <Icon path={ICONS.layers} />
                    </button>

                    {layersDropdownOpen && (
                        <div style={{
                            position: 'absolute',
                            left: '56px',
                            top: 0,
                            background: 'var(--panel-dark)',
                            border: '1px solid var(--border)',
                            borderRadius: '6px',
                            padding: '0.5rem',
                            minWidth: '200px',
                            zIndex: 100,
                            boxShadow: '0 4px 12px rgba(0,0,0,0.5)'
                        }}>
                            <div style={{ fontSize: '0.75rem', opacity: 0.7, marginBottom: '0.5rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Слои карты</div>
                            {layers.map(layer => (
                                <button
                                    key={layer.id}
                                    onClick={() => { setActiveLayer(layer.id); setLayersDropdownOpen(false); }}
                                    style={{
                                        display: 'block',
                                        width: '100%',
                                        padding: '0.5rem',
                                        marginBottom: '0.25rem',
                                        borderRadius: '4px',
                                        border: activeLayer === layer.id ? '1px solid var(--accent)' : '1px solid transparent',
                                        background: activeLayer === layer.id ? 'rgba(139, 90, 43, 0.2)' : 'transparent',
                                        color: '#d4c5b0',
                                        cursor: 'pointer',
                                        textAlign: 'left',
                                        fontFamily: 'inherit',
                                        fontSize: '0.9rem'
                                    }}
                                >
                                    {layer.label}
                                </button>
                            ))}
                        </div>
                    )}
                </div>

                {/* Дополнительные кнопки боя */}
                {battleMode && (
                    <>
                        <div style={{ width: '40px', height: '1px', background: 'var(--border)', margin: '0.25rem 0' }} />
                        <button
                            title="Завершить ход"
                            style={{
                                width: '48px',
                                height: '48px',
                                borderRadius: '8px',
                                border: '1px solid var(--border)',
                                background: '#2e7d32',
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                color: 'white'
                            }}
                        >
                            <Icon path={ICONS.finishTurn} color="white" />
                        </button>
                        <button
                            title="Добавить таймер"
                            style={{
                                width: '48px',
                                height: '48px',
                                borderRadius: '8px',
                                border: '1px solid var(--border)',
                                background: 'transparent',
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                color: '#d4c5b0'
                            }}
                        >
                            <Icon path={ICONS.timer} />
                        </button>
                    </>
                )}

                {/* Кнопка сворачивания правой панели */}
                <div style={{ marginTop: 'auto', width: '40px', height: '1px', background: 'var(--border)', margin: '0.25rem 0' }} />
                <button
                    onClick={() => setSidebarOpen(!sidebarOpen)}
                    title={sidebarOpen ? 'Скрыть панель' : 'Показать панель'}
                    style={{
                        width: '48px',
                        height: '40px',
                        borderRadius: '6px',
                        border: '1px solid var(--border)',
                        background: 'transparent',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: '#d4c5b0'
                    }}
                >
                    <Icon path={sidebarOpen ? ICONS.chevronRight : ICONS.chevronLeft} size={18} />
                </button>
            </div>

            {/* КАРТА (основная часть) */}
            <div style={{ flex: 1, position: 'relative', overflow: 'hidden' }}>
                <div style={{
                    position: 'absolute',
                    inset: 0,
                    backgroundImage: 'url(https://i.pinimg.com/736x/c5/b9/c8/c5b9c8585339876309aece41b5212c9b.jpg)',
                    backgroundSize: 'cover',
                    backgroundPosition: 'center',
                    filter: 'brightness(0.85)'
                }} />

                {activeLayer === 'master' && (
                    <div style={{
                        position: 'absolute',
                        inset: 0,
                        background: 'repeating-linear-gradient(45deg, transparent, transparent 20px, rgba(139, 0, 0, 0.1) 20px, rgba(139, 0, 0, 0.1) 40px)',
                        pointerEvents: 'none'
                    }} />
                )}

                {tokens.filter(t => t.visible || isMaster).map(token => (
                    <div
                        key={token.id}
                        style={{
                            position: 'absolute',
                            left: `${token.x}%`,
                            top: `${token.y}%`,
                            width: `${token.size}px`,
                            height: `${token.size}px`,
                            transform: 'translate(-50%, -50%)',
                            borderRadius: '50%',
                            background: token.color,
                            border: '2px solid white',
                            boxShadow: '0 2px 8px rgba(0,0,0,0.5)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            color: 'white',
                            fontSize: '0.7rem',
                            fontWeight: 'bold',
                            cursor: 'pointer',
                            opacity: token.visible ? 1 : 0.5
                        }}
                        title={token.label}
                    >
                        {token.label.charAt(0)}
                    </div>
                ))}

                {/* Индикаторы вверху карты */}
                <div style={{
                    position: 'absolute',
                    top: '1rem',
                    left: '1rem',
                    display: 'flex',
                    gap: '0.5rem',
                    zIndex: 10
                }}>
                    {battleMode && (
                        <div style={{
                            background: '#8b0000',
                            color: 'white',
                            padding: '0.4rem 0.8rem',
                            borderRadius: '6px',
                            fontSize: '0.85rem',
                            fontWeight: 'bold',
                            fontFamily: "'PT Serif', serif"
                        }}>
                            БОЙ • Раунд {round}
                        </div>
                    )}
                    <div style={{
                        background: 'var(--panel-dark)',
                        color: '#d4c5b0',
                        padding: '0.4rem 0.8rem',
                        borderRadius: '6px',
                        fontSize: '0.85rem',
                        border: '1px solid var(--border)'
                    }}>
                        {activeMap.name} • Слой: {layers.find(l => l.id === activeLayer)?.label}
                    </div>
                </div>

                {/* Трекер инициативы */}
                {battleMode && trackerVisible && (
                    <div style={{
                        position: 'absolute',
                        bottom: 0,
                        left: 0,
                        right: 0,
                        background: 'var(--panel-dark)',
                        borderTop: '2px solid var(--border)',
                        zIndex: 10,
                        maxHeight: '180px',
                        overflow: 'hidden'
                    }}>
                        <div style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            padding: '0.5rem 1rem',
                            borderBottom: '1px solid var(--border)'
                        }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                                <strong style={{ fontFamily: "'PT Serif', serif", color: '#d4c5b0', fontSize: '1rem' }}>Трекер инициативы</strong>
                                <span style={{ fontSize: '0.85rem', opacity: 0.7 }}>Раунд {round}</span>
                            </div>
                            <div style={{ display: 'flex', gap: '0.5rem' }}>
                                <button
                                    onClick={() => setRound(r => r + 1)}
                                    style={{ padding: '0.3rem 0.75rem', borderRadius: '4px', border: '1px solid var(--border)', background: 'transparent', color: '#d4c5b0', cursor: 'pointer', fontFamily: 'inherit', fontSize: '0.85rem' }}
                                >
                                    След. раунд
                                </button>
                                <button
                                    onClick={() => setTrackerVisible(false)}
                                    style={{ padding: '0.3rem 0.5rem', borderRadius: '4px', border: 'none', background: 'transparent', color: '#d4c5b0', cursor: 'pointer' }}
                                >
                                    <Icon path={ICONS.close} size={16} />
                                </button>
                            </div>
                        </div>

                        <div style={{ display: 'flex', gap: '0.5rem', padding: '0.5rem 1rem', overflowX: 'auto' }}>
                            {initiative.map(p => (
                                <div
                                    key={p.id}
                                    style={{
                                        minWidth: '140px',
                                        padding: '0.5rem',
                                        borderRadius: '6px',
                                        border: p.isCurrent ? '2px solid var(--accent)' : '1px solid var(--border)',
                                        background: p.isCurrent ? 'rgba(139, 90, 43, 0.3)' : 'var(--panel-medium)',
                                        position: 'relative'
                                    }}
                                >
                                    {p.isCurrent && (
                                        <div style={{
                                            position: 'absolute',
                                            top: '-6px',
                                            right: '-6px',
                                            width: '16px',
                                            height: '16px',
                                            borderRadius: '50%',
                                            background: 'var(--accent)',
                                            border: '2px solid white'
                                        }} />
                                    )}
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: '0.25rem' }}>
                                        <strong style={{ fontSize: '0.9rem', color: '#d4c5b0' }}>{p.name}</strong>
                                        <span style={{ fontSize: '0.75rem', opacity: 0.7 }}>#{p.initiative}</span>
                                    </div>
                                    <div style={{ fontSize: '0.75rem', opacity: 0.8 }}>ОЗ: {p.hp}/{p.maxHp}</div>
                                    <div style={{ height: '4px', background: 'var(--border)', borderRadius: '2px', marginTop: '0.25rem', overflow: 'hidden' }}>
                                        <div style={{
                                            height: '100%',
                                            width: `${(p.hp / p.maxHp) * 100}%`,
                                            background: p.hp / p.maxHp > 0.5 ? '#4a7c59' : p.hp / p.maxHp > 0.25 ? '#c09030' : '#8b0000'
                                        }} />
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                )}
            </div>

            {/* ПРАВАЯ БОКОВАЯ ПАНЕЛЬ */}
            {sidebarOpen && (
                <div style={{
                    width: '33%',
                    minWidth: '320px',
                    background: 'var(--panel-dark)',
                    borderLeft: '2px solid var(--border)',
                    display: 'flex',
                    flexDirection: 'column',
                    flexShrink: 0,
                    zIndex: 10
                }}>
                    {/* Вкладки — только текст, без иконок */}
                    <div style={{
                        display: 'flex',
                        borderBottom: '2px solid var(--border)',
                        background: 'rgba(0,0,0,0.2)'
                    }}>
                        {sidebarTabs.map(tab => (
                            <button
                                key={tab.id}
                                onClick={() => setSidebarTab(tab.id)}
                                style={{
                                    flex: 1,
                                    padding: '0.9rem 0.5rem',
                                    background: sidebarTab === tab.id ? 'var(--panel-medium)' : 'transparent',
                                    border: 'none',
                                    borderBottom: sidebarTab === tab.id ? '3px solid var(--accent)' : 'none',
                                    color: sidebarTab === tab.id ? '#fff' : '#d4c5b0',
                                    cursor: 'pointer',
                                    fontFamily: 'inherit',
                                    fontSize: '0.95rem'
                                }}
                            >
                                {tab.label}
                            </button>
                        ))}
                    </div>

                    <div className="sidebar-scroll" style={{ flex: 1, overflowY: 'auto', padding: '0.75rem' }}>
                        <h3 style={{ fontFamily: "'PT Serif', serif", margin: '0 0 0.75rem 0', fontSize: '1rem', color: '#d4c5b0' }}>
                            {currentSidebarTab.label}
                        </h3>

                        {currentSidebarTab.items.length === 0 ? (
                            <div style={{ textAlign: 'center', padding: '2rem', opacity: 0.6, fontSize: '0.9rem' }}>
                                Пусто
                            </div>
                        ) : (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                                    {currentSidebarTab.id === 'creatures' ? (
                                        // Карточки бестиария (стиль BestiaryList)
                                        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                                            {currentSidebarTab.items.map(creature => (
                                                <div key={creature.id} style={{ background: 'var(--panel-medium)', borderRadius: '8px', border: '1px solid var(--border)', overflow: 'hidden', color: '#d4c5b0' }}>
                                                    {/* Фото + основная инфо */}
                                                    <div style={{ display: 'flex', gap: '0.75rem', padding: '0.75rem' }}>
                                                        <div style={{
                                                            width: '80px', height: '100px', borderRadius: '6px', flexShrink: 0,
                                                            background: creature.image_path ? `url(${creature.image_path}) center/cover` : '#4a3b32',
                                                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                                                            color: '#8b7b6f', fontSize: '2rem', fontFamily: "'PT Serif', serif"
                                                        }}>
                                                            {creature.image_path ? null : creature.name.charAt(0)}
                                                        </div>
                                                        <div style={{ flex: 1, minWidth: 0 }}>
                                                            <h4 style={{ fontFamily: "'PT Serif', serif", margin: '0 0 0.25rem 0', fontSize: '1.05rem', color: '#d4c5b0' }}>
                                                                {creature.name}
                                                            </h4>
                                                            <p style={{ fontSize: '0.8rem', margin: '0 0 0.5rem 0', color: '#b8a89a' }}>
                                                                {creature.size} {creature.type}, {creature.alignment}
                                                            </p>
                                                            <div style={{ display: 'flex', gap: '0.75rem', fontSize: '0.8rem', alignItems: 'center', color: '#d4c5b0' }}>
                                                                <span>КБ {creature.ac}</span>
                                                                <span>{creature.hp} хитов</span>
                                                            </div>
                                                            <div style={{ fontSize: '0.75rem', marginTop: '0.25rem', color: '#b8a89a' }}>
                                                                Скорость: {creature.speed}
                                                            </div>
                                                        </div>
                                                    </div>

                                                    {/* Характеристики */}
                                                    <div style={{
                                                        display: 'grid',
                                                        gridTemplateColumns: 'repeat(6, 1fr)',
                                                        gap: '0.25rem',
                                                        padding: '0.5rem 0.75rem',
                                                        background: 'rgba(0,0,0,0.2)',
                                                        borderTop: '1px solid var(--border)',
                                                        borderBottom: '1px solid var(--border)'
                                                    }}>
                                                        {['str', 'dex', 'con', 'int', 'wis', 'cha'].map(stat => {
                                                            const value = creature.stats[stat];
                                                            const modifier = Math.floor((value - 10) / 2);
                                                            const modifierStr = modifier >= 0 ? `+${modifier}` : `${modifier}`;
                                                            return (
                                                                <div key={stat} style={{ textAlign: 'center', padding: '0.25rem 0' }}>
                                                                    <div style={{ fontSize: '0.65rem', textTransform: 'uppercase', color: '#b8a89a' }}>
                                                                        {stat === 'str' ? 'СИЛ' : stat === 'dex' ? 'ЛОВ' : stat === 'con' ? 'ТЕЛ' : stat === 'int' ? 'ИНТ' : stat === 'wis' ? 'МДР' : 'ХАР'}
                                                                    </div>
                                                                    <div style={{ fontWeight: 'bold', fontSize: '0.9rem', color: '#d4c5b0' }}>{modifierStr}</div>
                                                                </div>
                                                            );
                                                        })}
                                                    </div>

                                                    {/* Навыки */}
                                                    {creature.skills && creature.skills.length > 0 && (
                                                        <div style={{ padding: '0.5rem 0.75rem', borderBottom: '1px solid var(--border)' }}>
                                                            <div style={{ fontSize: '0.75rem', fontWeight: 'bold', marginBottom: '0.35rem', color: '#fff', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                                                                Навыки
                                                            </div>
                                                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                                                                {creature.skills.map((skill, i) => (
                                                                    <span
                                                                        key={i}
                                                                        style={{
                                                                            background: 'rgba(255, 255, 255, 0.1)',
                                                                            padding: '0.2rem 0.5rem',
                                                                            borderRadius: '4px',
                                                                            fontSize: '0.8rem',
                                                                            color: '#d4c5b0',
                                                                            border: '1px solid rgba(255, 255, 255, 0.3)'
                                                                        }}
                                                                    >
                                                                        {skill}
                                                                    </span>
                                                                ))}
                                                            </div>
                                                        </div>
                                                    )}

                                                    {/* Уровень опасности */}
                                                    <div style={{ padding: '0.5rem 0.75rem', fontSize: '0.8rem', borderBottom: '1px solid var(--border)', color: '#d4c5b0' }}>
                                                        <strong>Опасность:</strong> {creature.cr} ({creature.xp} опыта)
                                                    </div>

                                                    {/* Действия */}
                                                    {creature.actions && creature.actions.length > 0 && (
                                                        <div style={{ padding: '0.5rem 0.75rem 0.75rem 0.75rem' }}>
                                                            <div style={{ fontSize: '0.75rem', fontWeight: 'bold', marginBottom: '0.5rem', color: '#fff', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                                                                Действия
                                                            </div>
                                                            {creature.actions.map((action, i) => (
                                                                <div key={i} style={{ marginBottom: i < creature.actions.length - 1 ? '0.5rem' : 0 }}>
                                                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                                                                        <strong style={{ fontFamily: "'PT Serif', serif", fontSize: '0.85rem', color: '#d4c5b0' }}>{action.name}.</strong>
                                                                        <span style={{ fontSize: '0.7rem', fontStyle: 'italic', color: '#b8a89a' }}>{action.type}</span>
                                                                    </div>
                                                                    <p style={{ fontSize: '0.8rem', margin: '0.15rem 0 0 0', lineHeight: '1.3', color: '#d4c5b0' }}>
                                                                        {action.description}
                                                                    </p>
                                                                </div>
                                                            ))}
                                                        </div>
                                                    )}
                                                </div>
                                            ))}
                                        </div>
                                    ) : currentSidebarTab.items.length === 0 ? (
                                        <div style={{ textAlign: 'center', padding: '2rem', opacity: 0.6, fontSize: '0.9rem' }}>
                                            Пусто
                                        </div>
                                    ) : (
                                        // Обычный список для остальных вкладок
                                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                                            {currentSidebarTab.items.map(item => (
                                                <div
                                                    key={item.id}
                                                    style={{
                                                        padding: '0.75rem',
                                                        background: 'var(--panel-medium)',
                                                        borderRadius: '6px',
                                                        border: '1px solid var(--border)',
                                                        cursor: 'pointer',
                                                        transition: 'all 0.2s'
                                                    }}
                                                    onMouseEnter={(e) => e.currentTarget.style.borderColor = 'var(--accent)'}
                                                    onMouseLeave={(e) => e.currentTarget.style.borderColor = 'var(--border)'}
                                                >
                                                    <div style={{ fontWeight: 'bold', fontSize: '0.95rem', color: '#d4c5b0', marginBottom: '0.25rem' }}>
                                                        {item.name}
                                                    </div>
                                                    {item.role && <div style={{ fontSize: '0.8rem', opacity: 0.7, fontStyle: 'italic' }}>{item.role}</div>}
                                                    {item.class && <div style={{ fontSize: '0.8rem', opacity: 0.7 }}>{item.class}</div>}
                                                    {item.type && <div style={{ fontSize: '0.8rem', opacity: 0.7 }}>{item.type}</div>}
                                                </div>
                                            ))}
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