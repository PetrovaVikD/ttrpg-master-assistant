import { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';

const DEMO_CREATURES = [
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
        senses: 'Тёмное зрение 60 фт.',
        languages: 'Общий, Гоблинский',
        actions: [
            { name: 'Скимитар', type: 'Ближняя атака', description: 'Попадание: +4 к попаданию, досягаемость 5 фт. Урон: 1к6+2 рубящего урона.' }
        ],
        is_builtin: true,
        description: 'Мелкий зеленокожий гуманоид. Любит грабежи, засады и всё блестящее. Труслив, но опасен в группе.'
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
        vulnerabilities: ['Дробящий урон'],
        immunities: ['Усталость', 'Отравление'],
        senses: 'Тёмное зрение 60 фт.',
        languages: 'Понимает языки, которые знал при жизни, но не может говорить',
        actions: [
            { name: 'Короткий меч', type: 'Ближняя атака', description: 'Попадание: +4 к попаданию, досягаемость 5 фт. Урон: 1к6+2 колющего урона.' },
            { name: 'Короткий лук', type: 'Дальняя атака', description: 'Попадание: +4 к попаданию, дистанция 80/320 фт. Урон: 1к6+2 колющего урона.' }
        ],
        is_builtin: true,
        description: 'Оживлённые магической силой кости. Не знают страха и усталости, выполняют приказы создателя.'
    },
    {
        id: 3,
        name: 'Теневой ужас',
        type: 'Аберрация',
        size: 'Большой',
        alignment: 'Хаотично-злой',
        hp: 45,
        ac: 14,
        speed: '40 фт., лазание 40 фт.',
        cr: '2',
        xp: 450,
        image_path: null,
        stats: { str: 16, dex: 14, con: 14, int: 12, wis: 13, cha: 11 },
        skills: ['Скрытность +5', 'Восприятие +4'],
        resistances: ['Холод', 'Некротический урон'],
        immunities: ['Психический урон'],
        senses: 'Тёмное зрение 120 фт., пассивное Восприятие 14',
        languages: 'Глубинная речь, телепатия 60 фт.',
        actions: [
            { name: 'Мультиатака', type: 'Особое', description: 'Существо совершает две атаки когтями.' },
            { name: 'Когти', type: 'Ближняя атака', description: 'Попадание: +5 к попаданию, досягаемость 10 фт. Урон: 2к6+3 рубящего урона плюс 1к6 некротического урона.' }
        ],
        is_builtin: false,
        description: 'Аберрация из глубин Бездны. Питается страхом и памятью жертв. Оставляет за собой следы инея.'
    },
];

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

export default function BestiaryList({ worldId, isMaster }) {
    const [filter, setFilter] = useState('all'); // 'all', 'builtin', 'custom'
    const [creatures] = useState(DEMO_CREATURES);
    const navigate = useNavigate();

    const filteredCreatures = filter === 'all'
        ? creatures
        : filter === 'builtin'
            ? creatures.filter(c => c.is_builtin)
            : creatures.filter(c => !c.is_builtin);

    return (
        <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
                <h2 style={{ fontFamily: "'PT Serif', serif", margin: 0 }}>Бестиарий</h2>
                <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                    {/* Фильтр */}
                    <select
                        value={filter}
                        onChange={(e) => setFilter(e.target.value)}
                        style={{ padding: '0.4rem 0.75rem', borderRadius: '6px', border: '1px solid var(--border)', background: 'transparent', fontFamily: 'inherit', fontSize: '0.9rem' }}
                    >
                        <option value="all">Все существа</option>
                        <option value="builtin">Встроенный бестиарий</option>
                        <option value="custom">Пользовательский бестиарий</option>
                    </select>
                    {isMaster && (
                        <button onClick={() => navigate(`/worlds/${worldId}/bestiary/new`)}>
                            + Создать существо
                        </button>
                    )}
                </div>
            </div>

            {filteredCreatures.length === 0 ? (
                <div className="panel" style={{ textAlign: 'center', padding: '2rem' }}>
                    {filter === 'builtin' ? 'Встроенный бестиарий пуст' : filter === 'custom' ? 'Пользовательский бестиарий пуст' : 'В этом мире пока нет существ'}
                </div>
            ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(400px, 1fr))', gap: '1rem' }}>
                    {filteredCreatures.map(creature => (
                        <div key={creature.id} className="panel" style={{ padding: '1rem' }}>
                            {/* Изображение + основная инфо */}
                            <div style={{ display: 'flex', gap: '1rem', marginBottom: '0.75rem' }}>
                                <div style={{
                                    width: '100px',
                                    height: '120px',
                                    borderRadius: '8px',
                                    background: creature.image_path ? `url(${creature.image_path}) center/cover` : '#4a3b32',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    color: '#8b7b6f',
                                    fontSize: '3rem',
                                    fontFamily: "'PT Serif', serif",
                                    flexShrink: 0
                                }}>
                                    {creature.image_path ? null : creature.name.charAt(0)}
                                </div>
                                <div style={{ flex: 1 }}>
                                    <h3 style={{ fontFamily: "'PT Serif', serif", margin: '0 0 0.25rem 0', fontSize: '1.2rem' }}>
                                        {creature.name}
                                    </h3>
                                    <p style={{ fontSize: '0.85rem', opacity: 0.8, margin: '0 0 0.25rem 0' }}>
                                        {creature.size} {creature.type}, {creature.alignment}
                                    </p>
                                    <div style={{ display: 'flex', gap: '1rem', fontSize: '0.85rem', alignItems: 'center', marginBottom: '0.5rem' }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                                            <ShieldIcon />
                                            <span>КБ {creature.ac}</span>
                                        </div>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                                            <HeartIcon />
                                            <span>{creature.hp} хитов</span>
                                        </div>
                                    </div>
                                    <div style={{ fontSize: '0.8rem', opacity: 0.7 }}>
                                        Скорость: {creature.speed}
                                    </div>
                                    {creature.is_builtin && (
                                        <span style={{
                                            display: 'inline-block',
                                            marginTop: '0.5rem',
                                            fontSize: '0.75rem',
                                            padding: '0.2rem 0.5rem',
                                            borderRadius: '4px',
                                            background: 'var(--panel-medium)',
                                            opacity: 0.8
                                        }}>
                                            Встроенный
                                        </span>
                                    )}
                                </div>
                            </div>

                            {/* Характеристики */}
                            <div style={{
                                display: 'grid',
                                gridTemplateColumns: 'repeat(6, 1fr)',
                                gap: '0.5rem',
                                marginBottom: '0.75rem',
                                padding: '0.5rem',
                                background: 'var(--panel-medium)',
                                borderRadius: '6px'
                            }}>
                                {['str', 'dex', 'con', 'int', 'wis', 'cha'].map(stat => (
                                    <div key={stat} style={{ textAlign: 'center' }}>
                                        <div style={{ fontSize: '0.7rem', opacity: 0.7 }}>
                                            {stat === 'str' ? 'СИЛ' : stat === 'dex' ? 'ЛОВ' : stat === 'con' ? 'ТЕЛ' : stat === 'int' ? 'ИНТ' : stat === 'wis' ? 'МДР' : 'ХАР'}
                                        </div>
                                        <div style={{ fontWeight: 'bold' }}>{creature.stats[stat]}</div>
                                    </div>
                                ))}
                            </div>

                            {/* Уровень опасности */}
                            <div style={{ fontSize: '0.85rem', marginBottom: '0.75rem' }}>
                                <strong>Уровень опасности:</strong> {creature.cr} ({creature.xp} опыта)
                            </div>

                            {/* Чувства и языки */}
                            <div style={{ fontSize: '0.85rem', marginBottom: '0.75rem', lineHeight: '1.5' }}>
                                {creature.senses && <div><strong>Чувства:</strong> {creature.senses}</div>}
                                {creature.languages && <div><strong>Языки:</strong> {creature.languages}</div>}
                            </div>

                            {/* Уязвимости/Сопротивления/Иммунитеты */}
                            {(creature.vulnerabilities || creature.resistances || creature.immunities) && (
                                <div style={{ fontSize: '0.85rem', marginBottom: '0.75rem', lineHeight: '1.5' }}>
                                    {creature.vulnerabilities && (
                                        <div style={{ color: '#c0392b' }}><strong>Уязвимости:</strong> {creature.vulnerabilities.join(', ')}</div>
                                    )}
                                    {creature.resistances && (
                                        <div><strong>Сопротивления:</strong> {creature.resistances.join(', ')}</div>
                                    )}
                                    {creature.immunities && (
                                        <div><strong>Иммунитеты:</strong> {creature.immunities.join(', ')}</div>
                                    )}
                                </div>
                            )}

                            {/* Навыки */}
                            {creature.skills && creature.skills.length > 0 && (
                                <div style={{ marginBottom: '0.75rem' }}>
                                    <h4 style={{ fontFamily: "'PT Serif', serif", margin: '0 0 0.5rem 0', fontSize: '1rem', color: '#c0392b' }}>
                                        Навыки
                                    </h4>
                                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
                                        {creature.skills.map((skill, i) => (
                                            <span key={i} style={{ background: 'var(--panel-medium)', padding: '0.25rem 0.5rem', borderRadius: '4px', fontSize: '0.85rem' }}>
                                                {skill}
                                            </span>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {/* Действия */}
                            {creature.actions && creature.actions.length > 0 && (
                                <div style={{ marginBottom: '0.75rem' }}>
                                    <h4 style={{ fontFamily: "'PT Serif', serif", margin: '0 0 0.5rem 0', fontSize: '1rem', color: '#c0392b' }}>
                                        Действия
                                    </h4>
                                    {creature.actions.map((action, i) => (
                                        <div key={i} style={{ marginBottom: '0.5rem', paddingBottom: '0.5rem', borderBottom: i < creature.actions.length - 1 ? '1px solid var(--border)' : 'none' }}>
                                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                                                <strong style={{ fontFamily: "'PT Serif', serif", fontSize: '0.95rem' }}>{action.name}.</strong>
                                                <span style={{ fontSize: '0.75rem', opacity: 0.7, fontStyle: 'italic' }}>{action.type}</span>
                                            </div>
                                            <p style={{ fontSize: '0.85rem', margin: '0.25rem 0 0 0', lineHeight: '1.4' }}>{action.description}</p>
                                        </div>
                                    ))}
                                </div>
                            )}

                            {creature.description && (
                                <>
                                    <hr style={{ border: 'none', borderTop: '1px solid var(--border)', margin: '1rem 0' }} />
                                    <p style={{
                                        fontSize: '0.9rem',
                                        lineHeight: '1.4',
                                        margin: 0,
                                        fontStyle: 'italic',
                                        opacity: 0.7
                                    }}>
                                        {creature.description}
                                    </p>
                                </>
                            )}

                            {/* Кнопка редактирования (только для пользовательских существ и только для мастера) */}
                            {isMaster && !creature.is_builtin && (
                                <button
                                    onClick={() => navigate(`/worlds/${worldId}/bestiary/${creature.id}/edit`)}
                                    style={{ width: '100%', padding: '0.5rem', borderRadius: '6px', border: '1px solid var(--border)', background: 'transparent', cursor: 'pointer', fontFamily: 'inherit', fontSize: '0.9rem' }}
                                >
                                    Редактировать
                                </button>
                            )}
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}