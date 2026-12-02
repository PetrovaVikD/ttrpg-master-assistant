import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

const DEMO_MY_CHARACTERS = [
    {
        id: 101, name: 'Элара Лунный Свет', race: 'Эльф', class: 'Следопыт', level: 5, hp: 38, ac: 15,
        stats: { str: 10, dex: 16, con: 12, int: 11, wis: 14, cha: 10 },
        skills: ['Природа +4', 'Выживание +6', 'Скрытность +7']
    },
    {
        id: 104, name: 'Кадар Теневой Клинок', race: 'Тифлинг', class: 'Плут', level: 5, hp: 36, ac: 15,
        stats: { str: 10, dex: 18, con: 12, int: 13, wis: 11, cha: 14 },
        skills: ['Скрытность +8', 'Ловкость рук +8', 'Обман +6']
    },
];

const DEMO_NPCS = [
    {
        id: 1, name: 'Алдерик Квиоф', gender: 'Мужской', race: 'Человек', occupation: 'Ректор Академии', residence: 'Кариaд',
        image_path: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=400&h=500&fit=crop&crop=face',
        description: 'Строгий, но справедливый маг. Хранит тайну возрождения Маска.'
    },
    {
        id: 3, name: 'Гаррет Железный', gender: 'Мужской', race: 'Дварф', occupation: 'Капитан городской стражи', residence: 'Кариaд',
        image_path: 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=400&h=500&fit=crop&crop=face',
        description: 'Подозревает неладное в Академии. Ищет союзников среди искателей приключений.'
    },
];

const DEMO_LOCATIONS = [
    { id: 1, name: 'Город Кариaд', level: 'city', description: 'Столица королевства. Крупный торговый и политический центр.' },
    { id: 2, name: 'Академия Квиоф', level: 'location', description: 'Древняя академия магии в центре Кариaда.' },
    { id: 3, name: 'Портовый квартал', level: 'location', description: 'Шумный район у реки. Таверны, рынки, притоны.' },
];

const DEMO_ITEMS = [
    { id: 2, name: 'Зелье лечения', type: 'Зелье', rarity: 'Обычный', description: 'Восстанавливает 2к4+2 хитов.' },
    { id: 5, name: 'Перчатки тенехода', type: 'Чудодейственный предмет', rarity: 'Очень редкий', description: 'Позволяют проходить сквозь тени как сквозь двери.' },
];

const DEMO_PARTY_CREATURES = [
    { id: 1, name: 'Гоблин', type: 'Гуманоид', hp: 7, ac: 15, vulnerabilities: '', resistances: '', description: 'Мелкий зеленокожий враг, опасен в группе.' },
    { id: 2, name: 'Скелет', type: 'Нежить', hp: 13, ac: 13, vulnerabilities: 'Дробящий', resistances: '', description: 'Оживлённые кости, не знают страха.' },
];

const DEMO_PARTY_NOTES = [
    { id: 1, title: 'Подозрения группы', content: 'Считаем, что ректор Алдерик связан с культом. Планируем обыскать его кабинет во время фестиваля.', author: 'user2@test.ru', created_at: '2026-11-30' },
    { id: 2, title: 'Найденные предметы', content: '- Зелье лечения (2 шт.)\n- Свиток "Обнаружение магии"\n- 150 золотых монет', author: 'user2@test.ru', created_at: '2026-11-30' },
];

const TABS = [
    { id: 'characters', label: 'Персонажи' },
    { id: 'npcs', label: 'НПС' },
    { id: 'locations', label: 'Локации' },
    { id: 'items', label: 'Предметы' },
    { id: 'creatures', label: 'Бестиарий' },
    { id: 'notes', label: 'Заметки' },
];

export default function PlayerSidebar() {
    const [activeTab, setActiveTab] = useState('characters');
    const navigate = useNavigate();

    const renderContent = () => {
        switch (activeTab) {
            case 'characters':
                return DEMO_MY_CHARACTERS.map(char => (
                    <div key={char.id} className="panel" style={{ padding: '1rem', border: '1px solid var(--border)', borderRadius: '8px', background: 'var(--panel-medium)' }}>
                        <h3 style={{ fontFamily: "'PT Serif', serif", margin: '0 0 0.25rem 0', fontSize: '1.1rem', color: '#d4c5b0' }}>{char.name}</h3>
                        <p style={{ fontSize: '0.85rem', opacity: 0.8, margin: '0 0 0.5rem 0' }}>{char.race} • {char.class} {char.level} уровня</p>
                        <div style={{ fontSize: '0.85rem', marginBottom: '0.75rem', color: '#d4c5b0' }}>
                            <span>КБ {char.ac}</span> • <span>{char.hp} ОЗ</span>
                        </div>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: '0.4rem', background: 'rgba(0,0,0,0.2)', padding: '0.5rem', borderRadius: '6px', marginBottom: '0.75rem' }}>
                            {['str', 'dex', 'con', 'int', 'wis', 'cha'].map(stat => {
                                const mod = Math.floor((char.stats[stat] - 10) / 2);
                                return (
                                    <div key={stat} style={{ textAlign: 'center' }}>
                                        <div style={{ fontSize: '0.65rem', color: '#b8a89a', textTransform: 'uppercase' }}>
                                            {stat === 'str' ? 'СИЛ' : stat === 'dex' ? 'ЛОВ' : stat === 'con' ? 'ТЕЛ' : stat === 'int' ? 'ИНТ' : stat === 'wis' ? 'МДР' : 'ХАР'}
                                        </div>
                                        <div style={{ fontWeight: 'bold', color: '#d4c5b0' }}>{mod >= 0 ? `+${mod}` : mod}</div>
                                    </div>
                                );
                            })}
                        </div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', marginBottom: '0.75rem' }}>
                            {char.skills.map((s, i) => (
                                <span key={i} style={{ background: 'rgba(212, 197, 176, 0.15)', padding: '0.2rem 0.5rem', borderRadius: '4px', fontSize: '0.8rem', color: '#d4c5b0', border: '1px solid rgba(212, 197, 176, 0.3)' }}>{s}</span>
                            ))}
                        </div>
                        <button style={{ width: '100%', padding: '0.5rem', borderRadius: '6px', border: '1px solid var(--border)', background: 'transparent', color: '#d4c5b0', cursor: 'pointer', fontFamily: 'inherit', fontSize: '0.9rem' }}>
                            Редактировать лист
                        </button>
                    </div>
                ));

            case 'npcs':
                return DEMO_NPCS.map(npc => (
                    <div key={npc.id} className="panel" style={{ padding: '1rem', border: '1px solid var(--border)', borderRadius: '8px', background: 'var(--panel-medium)' }}>
                        <div style={{ display: 'flex', gap: '0.75rem', marginBottom: '0.75rem' }}>
                            <div style={{
                                width: '70px', height: '90px', borderRadius: '6px', flexShrink: 0,
                                background: `url(${npc.image_path}) center/cover`
                            }} />
                            <div style={{ flex: 1 }}>
                                <h3 style={{ fontFamily: "'PT Serif', serif", margin: '0 0 0.25rem 0', fontSize: '1.05rem', color: '#d4c5b0' }}>{npc.name}</h3>
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', fontSize: '0.8rem' }}>
                                    <span style={{ background: 'rgba(212, 197, 176, 0.15)', padding: '0.15rem 0.4rem', borderRadius: '4px', color: '#d4c5b0', border: '1px solid rgba(212, 197, 176, 0.3)' }}>{npc.race}</span>
                                    <span style={{ background: 'rgba(212, 197, 176, 0.15)', padding: '0.15rem 0.4rem', borderRadius: '4px', color: '#d4c5b0', border: '1px solid rgba(212, 197, 176, 0.3)' }}>{npc.gender}</span>
                                    <span style={{ background: 'rgba(212, 197, 176, 0.15)', padding: '0.15rem 0.4rem', borderRadius: '4px', color: '#d4c5b0', border: '1px solid rgba(212, 197, 176, 0.3)' }}>{npc.occupation}</span>
                                    <span style={{ background: 'rgba(212, 197, 176, 0.15)', padding: '0.15rem 0.4rem', borderRadius: '4px', color: '#d4c5b0', border: '1px solid rgba(212, 197, 176, 0.3)' }}>{npc.residence}</span>
                                </div>
                            </div>
                        </div>
                        <p style={{ fontSize: '0.85rem', lineHeight: '1.4', margin: 0, color: '#d4c5b0' }}>{npc.description}</p>
                    </div>
                ));

            case 'locations':
                return DEMO_LOCATIONS.map(loc => (
                    <div key={loc.id} className="panel" style={{ padding: '1rem', border: '1px solid var(--border)', borderRadius: '8px', background: 'var(--panel-medium)', borderLeft: '4px solid #5a6b7c' }}>
                        <h3 style={{ fontFamily: "'PT Serif', serif", margin: '0 0 0.25rem 0', fontSize: '1.05rem', color: '#d4c5b0' }}>{loc.name}</h3>
                        <p style={{ fontSize: '0.85rem', lineHeight: '1.4', margin: 0, color: '#d4c5b0' }}>{loc.description}</p>
                    </div>
                ));

            case 'items':
                return DEMO_ITEMS.map(item => (
                    <div key={item.id} className="panel" style={{ padding: '1rem', border: '1px solid var(--border)', borderRadius: '8px', background: 'var(--panel-medium)' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.5rem' }}>
                            <h3 style={{ fontFamily: "'PT Serif', serif", margin: 0, fontSize: '1.05rem', color: '#d4c5b0', flex: 1 }}>{item.name}</h3>
                            <span style={{ fontSize: '0.75rem', padding: '0.15rem 0.5rem', borderRadius: '4px', background: item.rarity === 'Обычный' ? '#9e9e9e' : '#7c5a9c', color: 'white' }}>{item.rarity}</span>
                        </div>
                        <p style={{ fontSize: '0.85rem', lineHeight: '1.4', margin: '0 0 0.5rem 0', color: '#d4c5b0' }}>{item.description}</p>
                        <div style={{ fontSize: '0.8rem', opacity: 0.8, color: '#b8a89a' }}>{item.type}</div>
                    </div>
                ));

            case 'creatures':
                return (
                    <>
                        <button onClick={() => navigate(`/worlds/2/campaigns/4/party-creatures/new`)} style={{ width: '100%', marginBottom: '1rem', padding: '0.6rem', background: 'var(--accent)', color: 'white', border: 'none', borderRadius: '6px', cursor: 'pointer', fontFamily: 'inherit', fontSize: '0.9rem' }}>
                            + Добавить в групповой бестиарий
                        </button>
                        {DEMO_PARTY_CREATURES.map(cr => (
                            <div key={cr.id} className="panel" style={{ padding: '1rem', border: '1px solid var(--border)', borderRadius: '8px', background: 'var(--panel-medium)' }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: '0.25rem' }}>
                                    <h3 style={{ fontFamily: "'PT Serif', serif", margin: 0, fontSize: '1.05rem', color: '#d4c5b0' }}>{cr.name}</h3>
                                    <span style={{ fontSize: '0.8rem', opacity: 0.8, color: '#b8a89a' }}>{cr.type}</span>
                                </div>
                                <div style={{ fontSize: '0.85rem', color: '#d4c5b0', marginBottom: '0.5rem' }}>
                                    <span>КБ {cr.ac}</span> • <span>{cr.hp} ОЗ</span>
                                </div>
                                {cr.vulnerabilities && <div style={{ fontSize: '0.8rem', color: '#d4c5b0', marginBottom: '0.25rem' }}><strong>Уязвимости:</strong> {cr.vulnerabilities}</div>}
                                {cr.resistances && <div style={{ fontSize: '0.8rem', color: '#d4c5b0', marginBottom: '0.25rem' }}><strong>Сопротивления:</strong> {cr.resistances}</div>}
                                <p style={{ fontSize: '0.85rem', lineHeight: '1.4', margin: '0.5rem 0 0 0', color: '#d4c5b0' }}>{cr.description}</p>
                                <button style={{ width: '100%', marginTop: '0.75rem', padding: '0.5rem', borderRadius: '6px', border: '1px solid var(--border)', background: 'transparent', color: '#d4c5b0', cursor: 'pointer', fontFamily: 'inherit', fontSize: '0.9rem' }}>
                                    Редактировать
                                </button>
                            </div>
                        ))}
                    </>
                );

            case 'notes':
                return (
                    <>
                        <button style={{ width: '100%', marginBottom: '1rem', padding: '0.6rem', background: 'var(--accent)', color: 'white', border: 'none', borderRadius: '6px', cursor: 'pointer', fontFamily: 'inherit', fontSize: '0.9rem' }}>+ Новая заметка</button>
                        {DEMO_PARTY_NOTES.map(note => (
                            <div key={note.id} className="panel" style={{ padding: '1rem', border: '1px solid var(--border)', borderRadius: '8px', background: 'var(--panel-medium)' }}>
                                <h3 style={{ fontFamily: "'PT Serif', serif", margin: '0 0 0.5rem 0', fontSize: '1.05rem', color: '#d4c5b0' }}>{note.title}</h3>
                                <p style={{ fontSize: '0.85rem', lineHeight: '1.5', margin: '0 0 0.5rem 0', whiteSpace: 'pre-wrap', color: '#d4c5b0' }}>{note.content}</p>
                                <div style={{ fontSize: '0.75rem', opacity: 0.7, color: '#b8a89a', marginBottom: '0.75rem' }}>
                                    {note.author} • {new Date(note.created_at).toLocaleDateString('ru-RU')}
                                </div>
                                <button style={{ width: '100%', padding: '0.5rem', borderRadius: '6px', border: '1px solid var(--border)', background: 'transparent', color: '#d4c5b0', cursor: 'pointer', fontFamily: 'inherit', fontSize: '0.9rem' }}>
                                    Редактировать
                                </button>
                            </div>
                        ))}
                    </>
                );

            default:
                return null;
        }
    };

    return (
        <div style={{
            width: '33%', minWidth: '320px', background: 'var(--panel-dark)',
            borderLeft: '2px solid var(--border)', display: 'flex', flexDirection: 'column', flexShrink: 0, zIndex: 10
        }}>
            <div style={{ display: 'flex', borderBottom: '2px solid var(--border)', background: 'rgba(0,0,0,0.2)', flexWrap: 'wrap' }}>
                {TABS.map(tab => (
                    <button
                        key={tab.id}
                        onClick={() => setActiveTab(tab.id)}
                        style={{
                            flex: '1 0 auto', padding: '0.9rem 0.4rem',
                            background: activeTab === tab.id ? 'var(--panel-medium)' : 'transparent',
                            border: 'none', borderBottom: activeTab === tab.id ? '3px solid var(--accent)' : 'none',
                            color: activeTab === tab.id ? '#fff' : '#d4c5b0', cursor: 'pointer', fontFamily: 'inherit', fontSize: '0.85rem'
                        }}
                    >
                        {tab.label}
                    </button>
                ))}
            </div>
            <div className="sidebar-scroll" style={{ flex: 1, overflowY: 'auto', padding: '0.75rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                {renderContent()}
            </div>
        </div>
    );
}