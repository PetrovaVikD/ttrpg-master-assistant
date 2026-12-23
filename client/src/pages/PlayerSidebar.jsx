import { noteText } from '../utils/noteText.js';
import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../services/api.js';
import { calculateAbilityModifier, formatAbilityModifier} from '../utils/characterUtils.js';
import { buildTree } from '../utils/locationUtils.js';

const SERVER_ORIGIN = 'http://localhost:3001';

function resolveImageUrl(path) {
    if (!path) return '';
    if (/^https?:\/\//.test(path)) return path;
    return SERVER_ORIGIN + (path.startsWith('/') ? path : '/' + path);
}

function EntityImage({ path, name, height = '150px', position = 'center' }) {
    if (!path) return null;

    const url = resolveImageUrl(path);

    return (
        <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            title="Нажмите для просмотра в полном размере"
            style={{
                display: 'block',
                margin: '0.5rem 0'
            }}
        >
            <img
                src={url}
                alt={name}
                style={{
                    display: 'block',
                    width: '100%',
                    height,
                    objectFit: 'cover',
                    objectPosition: position,
                    borderRadius: '6px',
                    border: '1px solid var(--border)',
                    boxSizing: 'border-box',
                    cursor: 'pointer'
                }}
            />
        </a>
    );
}

function LocationNode({ location, depth = 0 }) {
    const [expanded, setExpanded] = useState(true);
    const hasChildren = location.children?.length > 0;

    const levelColors = {
        country: '#8b5a2b',
        region: '#6b7c59',
        city: '#5a6b7c',
        location: '#7c5a6b'
    };

    const levelLabels = {
        country: 'Страна',
        region: 'Регион',
        city: 'Город',
        location: 'Локация'
    };

    return (
        <div style={{ minWidth: 0 }}>
            <div
                className="panel"
                style={{
                    padding: '0.75rem',
                    marginBottom: '0.5rem',
                    border: '1px solid var(--border)',
                    borderRadius: '8px',
                    background: 'var(--panel-medium)',
                    borderLeft: `4px solid ${levelColors[location.level] || '#666'}`,
                    boxSizing: 'border-box'
                }}
            >
                <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: '0.4rem',
                    marginBottom: '0.25rem'
                }}>
                    {hasChildren && (
                        <button
                            onClick={() => setExpanded(prev => !prev)}
                            title={expanded
                                ? 'Свернуть'
                                : 'Развернуть'}
                            aria-expanded={expanded}
                            style={{
                                background: 'transparent',
                                border: 'none',
                                cursor: 'pointer',
                                fontSize: '0.85rem',
                                padding: '0.2rem',
                                color: '#d4c5b0',
                                flexShrink: 0
                            }}
                        >
                            {expanded ? '▼' : '▶'}
                        </button>
                    )}

                    <h3 style={{
                        fontFamily: "'PT Serif', serif",
                        margin: 0,
                        fontSize: depth === 0 ? '1.1rem' : '1rem',
                        color: '#d4c5b0',
                        overflowWrap: 'anywhere'
                    }}>
                        {location.name}
                    </h3>

                    <span style={{
                        fontSize: '0.7rem',
                        padding: '0.15rem 0.4rem',
                        borderRadius: '4px',
                        background: levelColors[location.level] || '#666',
                        color: 'white',
                        textTransform: 'uppercase'
                    }}>
                        {levelLabels[location.level] || location.level}
                    </span>
                </div>

                <EntityImage
                    path={location.image_path}
                    name={location.name}
                />

                {location.description && (
                    <p style={{
                        fontSize: '0.85rem',
                        lineHeight: '1.4',
                        margin: '0.5rem 0 0 0',
                        color: '#d4c5b0',
                        overflowWrap: 'anywhere'
                    }}>
                        {location.description}
                    </p>
                )}
            </div>

            {hasChildren && expanded && (
                <div style={{
                    marginLeft: depth < 3 ? '12px' : 0
                }}>
                    {location.children.map(child => (
                        <LocationNode
                            key={child.id}
                            location={child}
                            depth={depth + 1}
                        />
                    ))}
                </div>
            )}
        </div>
    );
}

const TABS = [
    { id: 'characters', label: 'Персонажи' },
    { id: 'npcs', label: 'НПС' },
    { id: 'locations', label: 'Локации' },
    { id: 'items', label: 'Предметы' },
    { id: 'creatures', label: 'Бестиарий' },
    { id: 'notes', label: 'Заметки' },
];


export default function PlayerSidebar({ campaignId, worldId }) {
    const [activeTab, setActiveTab] = useState('characters');
    const [data, setData] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const navigate = useNavigate();

    const [notesMode, setNotesMode] = useState('list');
    const [partySectionId, setPartySectionId] = useState(null);
    const [targetSectionId, setTargetSectionId] = useState(null);
    const [sectionName, setSectionName] = useState('');
    const [revision, setRevision] = useState(0);
    const [saving, setSaving] = useState(false);
    const partyBase = `/player/campaigns/${campaignId}`;
    const refreshNotes = () => setRevision(value => value + 1);
    const [selectedSection, setSelectedSection] = useState(null);
    const [sectionNotes, setSectionNotes] = useState([]);
    const [newNoteTitle, setNewNoteTitle] = useState('');
    const [newNoteContent, setNewNoteContent] = useState('');
    const [editingNoteId, setEditingNoteId] = useState(null);
    const [editTitle, setEditTitle] = useState('');
    const [editContent, setEditContent] = useState('');

    // Сброс состояния заметок при смене вкладки или кампании
    useEffect(() => {
        setNotesMode('list');
        setSelectedSection(null);
        setPartySectionId(null);
        setEditingNoteId(null);
        setNewNoteTitle('');
        setNewNoteContent('');
    }, [activeTab, campaignId]);

    useEffect(() => {
        let cancelled = false;

        const fetchData = async () => {
            setLoading(true);
            setError('');
            try {
                let endpoint = '';
                switch (activeTab) {
                    case 'characters': endpoint = `/player/campaigns/${campaignId}/characters`; break;
                    case 'npcs': endpoint = `/player/campaigns/${campaignId}/npcs`; break;
                    case 'locations': endpoint = `/player/campaigns/${campaignId}/locations`; break;
                    case 'items': endpoint = `/player/campaigns/${campaignId}/items`; break;
                    case 'creatures': endpoint = `/player/campaigns/${campaignId}/party-creatures`; break;
                    case 'notes': {
                        const [sections, notes] = await Promise.all([
                            api.get(partyBase + '/party-note-sections'),
                            api.get(partyBase + '/notes')
                        ]);
                        if (!cancelled) setData({ ...notes.data, sections: sections.data });
                        return;
                    }
                    default: return;
                }
                const { data } = await api.get(endpoint);
                if (!cancelled) setData(data);
            } catch (err) {
                if (!cancelled) setError(err.response?.data?.error || 'Ошибка загрузки');
            } finally {
                if (!cancelled) setLoading(false);
            }
        };

        if (campaignId) fetchData();
        return () => { cancelled = true; };
    }, [activeTab, campaignId, partyBase, revision]);

    const saveSection = async (event) => {
        event.preventDefault();
        if (saving) return;
        if (!sectionName.trim()) return alert('Введите название раздела.');
        setSaving(true);
        try {
            const url = partyBase + '/party-note-sections';
            const payload = { name: sectionName.trim() };
            const response = partySectionId
                ? await api.patch(url + '/' + partySectionId, payload)
                : await api.post(url, payload);
            setPartySectionId(response.data.id);
            setNotesMode('list');
            refreshNotes();
        } catch (err) {
            alert(err.response?.data?.error || 'Не удалось сохранить раздел');
        } finally {
            setSaving(false);
        }
    };

    const deleteSection = async () => {
        if (!confirm('Удалить пустой раздел группы?')) return;
        try {
            await api.delete(partyBase + '/party-note-sections/' + partySectionId);
            setPartySectionId(null);
        } catch (err) {
            alert(err.response?.data?.error || 'Не удалось удалить раздел');
        }
        refreshNotes();
    };

    const handleStartEdit = (note) => {
        setTargetSectionId(note.section_id);
        setEditingNoteId(note.id);
        setEditTitle(note.title);
        setEditContent(noteText(note.content));
    };

    const handleSaveEdit = async (noteId) => {
        if (!editTitle.trim()) return alert('Введите заголовок заметки.');
        try {
            await api.patch(`/player/campaigns/${campaignId}/notes/${noteId}`, {
                title: editTitle,
                content: editContent,
                target_section_id: targetSectionId !== partySectionId ? targetSectionId : undefined
            });
            setPartySectionId(targetSectionId);
            setEditingNoteId(null);
            setEditTitle('');
            setEditContent('');
            refreshNotes();
        } catch (err) {
            alert('Ошибка: ' + (err.response?.data?.error || err.message));
        }
    };

    const handleCancelEdit = () => {
        setEditingNoteId(null);
        setEditTitle('');
        setEditContent('');
    };

    const openMasterSection = async (section) => {
        setSelectedSection(section);
        setNotesMode('master-section');
        setLoading(true);
        try {
            const { data } = await api.get(`/player/campaigns/${campaignId}/notes/${section.section_id || section.id}`);
            setSectionNotes(data.notes || []);
        } catch (err) {
            console.error(err);
        } finally {
            setLoading(false);
        }
    };

    const handleAddPartyNote = async (e) => {
        e.preventDefault();
        if (!newNoteTitle.trim()) return alert('Введите заголовок заметки.');
        try {
            await api.post(partyBase + '/notes', {
                section_id: partySectionId,
                title: newNoteTitle,
                content: newNoteContent
            });
            setNewNoteTitle('');
            setNewNoteContent('');
            setNotesMode('list');
            refreshNotes();
        } catch (err) {
            alert('Ошибка: ' + (err.response?.data?.error || err.message));
        }
    };

    const handleDeletePartyNote = async (noteId) => {
        if (!confirm('Удалить заметку?')) return;
        try {
            await api.delete(`/player/campaigns/${campaignId}/party-notes/${noteId}`);
            handleCancelEdit();
            refreshNotes();
        } catch (err) {
            alert('Ошибка: ' + (err.response?.data?.error || err.message));
        }
    };

    const renderContent = () => {
        if (loading) return <div style={{ padding: '2rem', textAlign: 'center', color: '#d4c5b0' }}>Загрузка...</div>;
        if (error) return <div style={{ padding: '2rem', textAlign: 'center', color: '#ff8a80' }}>{error}</div>;

        switch (activeTab) {
            case 'characters': return renderCharacters();
            case 'npcs': return renderNpcs();
            case 'locations': return renderLocations();
            case 'items': return renderItems();
            case 'creatures': return renderCreatures();
            case 'notes': return <div className="player-notes">{renderNotes()}</div>;
            default: return null;
        }
    };

    const renderCharacters = () => {
        const characters = Array.isArray(data) ? data : [];
        if (characters.length === 0) {
            return <div style={{ padding: '1rem', textAlign: 'center', color: '#d4c5b0', opacity: 0.7 }}>У вас нет назначенных персонажей</div>;
        }
        return characters.map(char => {
            const s = char.stats || {};
            return (
                <div key={char.id} className="panel" style={{ padding: '1rem', border: '1px solid var(--border)', borderRadius: '8px', background: 'var(--panel-medium)', marginBottom: '0.75rem' }}>
                    <h3 style={{ fontFamily: "'PT Serif', serif", margin: '0 0 0.25rem 0', fontSize: '1.1rem', color: '#d4c5b0' }}>{char.name}</h3>
                    <EntityImage
                        path={char.image_path}
                        name={char.name}
                        height="200px"
                        position="center top"
                    />

                    <button
                        type="button"
                        onClick={() => navigate(
                            `/player/campaigns/${campaignId}/characters/${char.id}/edit`
                        )}
                        style={{
                            width: '100%',
                            marginTop: '0.75rem',
                            padding: '0.6rem',
                            borderRadius: '6px',
                            border: '1px solid var(--border)',
                            background: 'var(--accent)',
                            color: 'white',
                            cursor: 'pointer',
                            fontFamily: 'inherit',
                            fontSize: '0.9rem'
                        }}
                    >
                        Редактировать персонажа
                    </button>

                    {(s.race || s.class) && (
                        <p style={{ fontSize: '0.85rem', opacity: 0.8, margin: '0 0 0.5rem 0' }}>
                            {s.race}{s.class ? ` • ${s.class}` : ''}{s.level ? ` ${s.level} уровня` : ''}
                        </p>
                    )}
                    {Object.keys(s).length > 0 && (
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: '0.4rem', background: 'rgba(0,0,0,0.2)', padding: '0.5rem', borderRadius: '6px', marginTop: '0.5rem' }}>
                            {['str', 'dex', 'con', 'int', 'wis', 'cha'].map(stat => {
                                const val = s[stat];
                                const mod = calculateAbilityModifier(val);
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
                    )}
                </div>
            );
        });
    };

    const renderNpcs = () => {
        const npcs = Array.isArray(data) ? data : [];
        if (npcs.length === 0) {
            return <div style={{ padding: '1rem', textAlign: 'center', color: '#d4c5b0', opacity: 0.7 }}>Нет доступных НПС</div>;
        }
        return npcs.map(npc => (
            <div key={npc.id} className="panel" style={{ padding: '1rem', border: '1px solid var(--border)', borderRadius: '8px', background: 'var(--panel-medium)', marginBottom: '0.75rem' }}>
                <h3 style={{ fontFamily: "'PT Serif', serif", margin: '0 0 0.5rem 0', fontSize: '1.05rem', color: '#d4c5b0' }}>{npc.name}</h3>
                <EntityImage
                    path={npc.image_path}
                    name={npc.name}
                    height="200px"
                    position="center top"
                />
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', marginBottom: '0.5rem' }}>
                    {npc.race && <span style={{ background: 'rgba(212, 197, 176, 0.15)', padding: '0.15rem 0.4rem', borderRadius: '4px', fontSize: '0.8rem', color: '#d4c5b0', border: '1px solid rgba(212, 197, 176, 0.3)' }}>{npc.race}</span>}
                    {npc.gender && <span style={{ background: 'rgba(212, 197, 176, 0.15)', padding: '0.15rem 0.4rem', borderRadius: '4px', fontSize: '0.8rem', color: '#d4c5b0', border: '1px solid rgba(212, 197, 176, 0.3)' }}>{npc.gender === 'male' ? 'Мужской' : npc.gender === 'female' ? 'Женский' : 'Другой'}</span>}
                    {npc.occupation && <span style={{ background: 'rgba(212, 197, 176, 0.15)', padding: '0.15rem 0.4rem', borderRadius: '4px', fontSize: '0.8rem', color: '#d4c5b0', border: '1px solid rgba(212, 197, 176, 0.3)' }}>{npc.occupation}</span>}
                    {npc.residence && <span style={{ background: 'rgba(212, 197, 176, 0.15)', padding: '0.15rem 0.4rem', borderRadius: '4px', fontSize: '0.8rem', color: '#d4c5b0', border: '1px solid rgba(212, 197, 176, 0.3)' }}>{npc.residence}</span>}
                </div>
                {npc.description && <p style={{ fontSize: '0.85rem', lineHeight: '1.4', margin: 0, color: '#d4c5b0' }}>{npc.description}</p>}
            </div>
        ));
    };

    const renderLocations = () => {
        const locations = Array.isArray(data) ? data : [];

        if (locations.length === 0) {
            return <div style={{ padding: '1rem', textAlign: 'center', color: '#d4c5b0', opacity: 0.7 }}>Нет доступных локаций</div>;
        }

        const tree = buildTree(locations);

        return tree.map(location => (
            <LocationNode
                key={location.id}
                location={location}
            />
        ));
    };

    const renderItems = () => {
        const items = Array.isArray(data) ? data : [];
        if (items.length === 0) {
            return <div style={{ padding: '1rem', textAlign: 'center', color: '#d4c5b0', opacity: 0.7 }}>Нет доступных предметов</div>;
        }
        return items.map(item => (
            <div key={item.id} className="panel" style={{ padding: '1rem', border: '1px solid var(--border)', borderRadius: '8px', background: 'var(--panel-medium)', marginBottom: '0.75rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.5rem' }}>
                    <h3 style={{ fontFamily: "'PT Serif', serif", margin: 0, fontSize: '1.05rem', color: '#d4c5b0', flex: 1 }}>{item.name}</h3>
                    {item.rarity && <span style={{ fontSize: '0.75rem', padding: '0.15rem 0.5rem', borderRadius: '4px', background: item.rarity === 'Обычный' ? '#9e9e9e' : '#7c5a9c', color: 'white' }}>{item.rarity}</span>}
                </div>
                {item.description && <p style={{ fontSize: '0.85rem', lineHeight: '1.4', margin: '0 0 0.5rem 0', color: '#d4c5b0' }}>{item.description}</p>}
                <EntityImage
                    path={item.image_path}
                    name={item.name}
                />
            </div>
        ));
    };

    const renderCreatures = () => {
        const creatures = Array.isArray(data) ? data : [];
        return (
            <>
                <button
                    onClick={() => navigate(`/worlds/${worldId}/campaigns/${campaignId}/party-creatures/new`)}
                    style={{ width: '100%', marginBottom: '1rem', padding: '0.6rem', background: 'var(--accent)', color: 'white', border: 'none', borderRadius: '6px', cursor: 'pointer', fontFamily: 'inherit', fontSize: '0.9rem' }}
                >
                    + Добавить в групповой бестиарий
                </button>
                {creatures.length === 0 ? (
                    <div style={{ padding: '1rem', textAlign: 'center', color: '#d4c5b0', opacity: 0.7 }}>Групповой бестиарий пуст</div>
                ) : (
                    creatures.map(cr => (
                        <div key={cr.id} className="panel" style={{ padding: '1rem', border: '1px solid var(--border)', borderRadius: '8px', background: 'var(--panel-medium)', marginBottom: '0.75rem' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: '0.25rem' }}>
                                <h3 style={{ fontFamily: "'PT Serif', serif", margin: 0, fontSize: '1.05rem', color: '#d4c5b0' }}>{cr.name}</h3>
                                {cr.type && <span style={{ fontSize: '0.8rem', opacity: 0.8, color: '#b8a89a' }}>{cr.type}</span>}
                            </div>
                            <div style={{ fontSize: '0.85rem', color: '#d4c5b0', marginBottom: '0.5rem' }}>
                                {cr.ac != null && <span>КБ {cr.ac}</span>}
                                {cr.hp != null && <span> • {cr.hp} ОЗ</span>}
                            </div>
                            {cr.vulnerabilities && <div style={{ fontSize: '0.8rem', color: '#d4c5b0', marginBottom: '0.25rem' }}><strong>Уязвимости:</strong> {cr.vulnerabilities}</div>}
                            {cr.resistances && <div style={{ fontSize: '0.8rem', color: '#d4c5b0', marginBottom: '0.25rem' }}><strong>Сопротивления:</strong> {cr.resistances}</div>}
                            {cr.description && <p style={{ fontSize: '0.85rem', lineHeight: '1.4', margin: '0.5rem 0 0 0', color: '#d4c5b0' }}>{cr.description}</p>}
                            <button
                                onClick={() => navigate(`/worlds/${worldId}/campaigns/${campaignId}/party-creatures/${cr.id}/edit`)}
                                style={{ width: '100%', marginTop: '0.75rem', padding: '0.5rem', borderRadius: '6px', border: '1px solid var(--border)', background: 'transparent', color: '#d4c5b0', cursor: 'pointer', fontFamily: 'inherit', fontSize: '0.9rem' }}
                            >
                                Редактировать
                            </button>
                        </div>
                    ))
                )}
            </>
        );
    };

    const renderNotes = () => {
        const sections = data?.sections ?? [];
        const section = sections.find(item => item.id === partySectionId);
        const allNotes = data?.party_notes ?? [];
        const partyNotes = allNotes.filter(note => note.section_id === section?.id);
        const button = {
            padding: '0.5rem', background: 'transparent', border: '1px solid var(--border)',
            color: '#d4c5b0', borderRadius: '6px', cursor: 'pointer', fontFamily: 'inherit', fontSize: '0.9rem'
        };
        const primary = { ...button, background: 'var(--accent)', color: 'white', border: 'none' };
        const field = { ...button, background: 'var(--panel-dark)', cursor: 'auto', width: '100%', marginBottom: '0.5rem' };
        const masterNotes = Array.isArray(data?.master_notes) ? data.master_notes : [];

        if (notesMode === 'master-section' && selectedSection) {
            return (
                <div>
                    <button
                        onClick={() => { setNotesMode('list'); setSelectedSection(null); }}
                        style={{ width: '100%', marginBottom: '1rem', padding: '0.5rem', background: 'transparent', border: '1px solid var(--border)', color: '#d4c5b0', borderRadius: '6px', cursor: 'pointer', fontFamily: 'inherit', fontSize: '0.9rem' }}
                    >
                        ← Назад к списку
                    </button>
                    <h4 style={{ fontFamily: "'PT Serif', serif", color: '#d4c5b0', margin: '0 0 1rem 0', fontSize: '1.1rem' }}>
                        {selectedSection.section_name || selectedSection.title}
                    </h4>
                    {sectionNotes.length === 0 ? (
                        <div style={{ padding: '1rem', textAlign: 'center', color: '#d4c5b0', opacity: 0.7 }}>Внутри этой сессии пока нет заметок</div>
                    ) : (
                        sectionNotes.map(note => (
                            <div key={note.id} className="panel" style={{ padding: '1rem', border: '1px solid var(--border)', borderRadius: '8px', background: 'var(--panel-medium)', marginBottom: '0.75rem' }}>
                                <h3 style={{ fontFamily: "'PT Serif', serif", margin: '0 0 0.5rem 0', fontSize: '1.05rem', color: '#d4c5b0' }}>{note.title}</h3>
                                <p style={{ fontSize: '0.85rem', lineHeight: '1.5', margin: '0 0 0.5rem 0', whiteSpace: 'pre-wrap', color: '#d4c5b0' }}>
                                    {noteText(note.content)}
                                </p>
                                <div style={{ fontSize: '0.8rem', color: '#e2c7a6' }}>
                                    {new Date(note.created_at).toLocaleDateString('ru-RU')}
                                </div>
                            </div>
                        ))
                    )}
                </div>
            );
        }

        if (notesMode === 'section-form') {
            return (
                <form onSubmit={saveSection} className="note-section-form">
                    <h4>{section ? 'Переименовать раздел' : 'Новый раздел группы'}</h4>
                    <input autoFocus required maxLength={100} placeholder="Название раздела"
                        aria-label="Название раздела" value={sectionName}
                        onChange={event => setSectionName(event.target.value)} />
                    <div className="note-section-actions">
                        <button style={primary} disabled={saving}>
                            {section ? 'Сохранить' : 'Создать'}
                        </button>
                        <button type="button" style={button} disabled={saving}
                            onClick={() => setNotesMode('list')}>Отмена</button>
                    </div>
                </form>
            );
        }

        if (notesMode === 'add-party') {
            return (
                <div>
                    <button
                        onClick={() => { setNotesMode('list'); setNewNoteTitle(''); setNewNoteContent(''); }}
                        style={{ width: '100%', marginBottom: '1rem', padding: '0.5rem', background: 'transparent', border: '1px solid var(--border)', color: '#d4c5b0', borderRadius: '6px', cursor: 'pointer', fontFamily: 'inherit', fontSize: '0.9rem' }}
                    >
                        ← Отмена
                    </button>
                    <h4 style={{ fontFamily: "'PT Serif', serif", color: '#d4c5b0', margin: '0 0 1rem 0', fontSize: '1.1rem' }}>Новая заметка · {section?.name ?? 'Общее'}</h4>
                    <form onSubmit={handleAddPartyNote} style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                        <input
                            type="text"
                            maxLength={200}
                            placeholder="Заголовок"
                            value={newNoteTitle}
                            onChange={(e) => setNewNoteTitle(e.target.value)}
                            required
                            style={{ padding: '0.5rem', fontFamily: 'inherit', borderRadius: '4px', border: '1px solid var(--border)', background: 'var(--panel-medium)', color: '#d4c5b0' }}
                        />
                        <textarea
                            placeholder="Содержание заметки"
                            value={newNoteContent}
                            onChange={(e) => setNewNoteContent(e.target.value)}
                            rows={5}
                            style={{ padding: '0.5rem', fontFamily: 'inherit', resize: 'vertical', borderRadius: '4px', border: '1px solid var(--border)', background: 'var(--panel-medium)', color: '#d4c5b0' }}
                        />
                        <button type="submit" style={{ padding: '0.6rem', background: 'var(--accent)', color: 'white', border: 'none', borderRadius: '6px', cursor: 'pointer', fontFamily: 'inherit', fontSize: '0.9rem' }}>
                            Создать
                        </button>
                    </form>
                </div>
            );
        }

        return (
            <div>
                {!section && masterNotes.length > 0 && (
                    <div style={{ marginBottom: '1.5rem' }}>
                        <h4 style={{ fontFamily: "'PT Serif', serif", color: '#d4c5b0', margin: '0 0 0.75rem 0', fontSize: '0.95rem', opacity: 0.8 }}>Заметки мастера</h4>
                        {masterNotes.map(note => (
                            <div
                                key={note.id}
                                className="panel"
                                style={{ padding: '1rem', border: '1px solid var(--border)', borderRadius: '8px', background: 'var(--panel-medium)', marginBottom: '0.75rem', cursor: 'pointer' }}
                                onClick={() => openMasterSection(note)}
                            >
                                <h3 style={{ fontFamily: "'PT Serif', serif", margin: '0 0 0.5rem 0', fontSize: '1.05rem', color: '#d4c5b0' }}>{note.title}</h3>
                                <div style={{ fontSize: '0.75rem', opacity: 0.7, color: '#b8a89a' }}>
                                    {note.section_name && <span>{note.section_name} • </span>}
                                    {new Date(note.updated_at).toLocaleDateString('ru-RU')}
                                </div>
                            </div>
                        ))}
                    </div>
                )}

                {!section ? (
                    <>
                        <h4 style={{ color: '#d4c5b0', margin: '0 0 0.75rem' }}>Групповые заметки</h4>
                        <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '0.75rem' }}>
                            <button style={primary} onClick={() => {
                                setPartySectionId(null);
                                setSectionName('');
                                setNotesMode('section-form');
                            }}>+ Раздел</button>
                            {!sections.length && <button style={button} onClick={() => setNotesMode('add-party')}>
                                + Заметка в «Общее»
                            </button>}
                        </div>
                        {sections.map(item => {
                            const notes = allNotes.filter(note => note.section_id === item.id);
                            return (
                                <button key={item.id} className="panel" onClick={() => setPartySectionId(item.id)}
                                    style={{ ...button, width: '100%', textAlign: 'left', padding: '1rem',
                                        background: 'var(--panel-medium)', marginBottom: '0.75rem', overflowWrap: 'anywhere' }}>
                                    <strong style={{ fontSize: '1.05rem' }}>{item.name}</strong>
                                    <div style={{ color: '#e2c7a6', marginTop: '0.35rem', fontSize: '0.8rem' }}>
                                        Заметок: {notes.length}
                                    </div>
                                    {notes.length > 0 && <div style={{ marginTop: '0.5rem' }}>{notes[0].title}</div>}
                                </button>
                            );
                        })}
                        {!sections.length && <p>У группы пока нет разделов.</p>}
                    </>
                ) : (
                    <>
                        <button style={{ ...button, width: '100%' }} onClick={() => {
                            handleCancelEdit();
                            setPartySectionId(null);
                            refreshNotes();
                        }}>← К разделам</button>
                        <h4 style={{ margin: '1rem 0 0.75rem' }}>{section.name}</h4>
                        <div className="note-section-actions" style={{ marginBottom: '1rem' }}>
                            <button style={primary} onClick={() => {
                                handleCancelEdit();
                                setNotesMode('add-party');
                            }}>+ Заметка</button>
                            <button style={button} onClick={() => {
                                handleCancelEdit();
                                setSectionName(section.name);
                                setNotesMode('section-form');
                            }}>Переименовать</button>
                            {!partyNotes.length && <button style={button} onClick={deleteSection}>Удалить раздел</button>}
                        </div>
                        {!partyNotes.length && <p>В этом разделе пока нет заметок.</p>}
                    </>
                )}

                {section && partyNotes.map(note => {
                        // Режим редактирования
                        if (editingNoteId === note.id) {
                            return (
                                <div key={note.id} className="panel" style={{ padding: '1rem', border: '1px solid var(--border)', borderRadius: '8px', background: 'var(--panel-medium)', marginBottom: '0.75rem' }}>
                                    <input
                                        type="text"
                                        maxLength={200}
                                        value={editTitle}
                                        onChange={(e) => setEditTitle(e.target.value)}
                                        style={{ width: '100%', padding: '0.5rem', fontFamily: 'inherit', borderRadius: '4px', border: '1px solid var(--border)', background: 'var(--panel-dark)', color: '#d4c5b0', marginBottom: '0.5rem' }}
                                    />
                                    {sections.length > 1 && (
                                        <select aria-label="Раздел заметки" style={field} value={targetSectionId}
                                            onChange={event => setTargetSectionId(Number(event.target.value))}>
                                            {sections.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
                                        </select>
                                    )}
                                    <textarea
                                        value={editContent}
                                        onChange={(e) => setEditContent(e.target.value)}
                                        rows={4}
                                        style={{ width: '100%', padding: '0.5rem', fontFamily: 'inherit', resize: 'vertical', borderRadius: '4px', border: '1px solid var(--border)', background: 'var(--panel-dark)', color: '#d4c5b0', marginBottom: '0.5rem' }}
                                    />
                                    <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.5rem' }}>
                                        <button
                                            onClick={() => handleSaveEdit(note.id)}
                                            style={{ flex: 1, padding: '0.5rem', background: 'var(--accent)', color: 'white', border: 'none', borderRadius: '6px', cursor: 'pointer', fontFamily: 'inherit', fontSize: '0.9rem' }}
                                        >
                                            Сохранить
                                        </button>
                                        <button
                                            onClick={handleCancelEdit}
                                            style={{ flex: 1, padding: '0.5rem', background: 'transparent', border: '1px solid var(--border)', color: '#d4c5b0', borderRadius: '6px', cursor: 'pointer', fontFamily: 'inherit', fontSize: '0.9rem' }}
                                        >
                                            Отмена
                                        </button>
                                        <button
                                            onClick={() => handleDeletePartyNote(note.id)}
                                            style={{ flex: 1, padding: '0.5rem', background: '#8b0000', color: 'white', border: 'none', borderRadius: '6px', cursor: 'pointer', fontFamily: 'inherit', fontSize: '0.9rem' }}
                                        >
                                            Удалить
                                        </button>
                                    </div>
                                </div>
                            );
                        }

                        // Обычный режим
                        return (
                            <div key={note.id} className="panel" style={{ padding: '1rem', border: '1px solid var(--border)', borderRadius: '8px', background: 'var(--panel-medium)', marginBottom: '0.75rem' }}>
                                <h3 style={{ fontFamily: "'PT Serif', serif", margin: '0 0 0.5rem 0', fontSize: '1.05rem', color: '#d4c5b0' }}>{note.title}</h3>
                                <p style={{ fontSize: '0.85rem', lineHeight: '1.5', margin: '0 0 0.5rem 0', whiteSpace: 'pre-wrap', color: '#d4c5b0' }}>
                                    {noteText(note.content)}
                                </p>
                                <div style={{ fontSize: '0.8rem', color: '#e2c7a6', marginBottom: '0.75rem' }}>
                                    {note.author_email || 'Неизвестно'} • {new Date(note.created_at).toLocaleDateString('ru-RU')}
                                </div>
                                {note.can_edit && <button
                                    onClick={() => handleStartEdit(note)}
                                    style={{ width: '100%', padding: '0.5rem', borderRadius: '6px', border: '1px solid var(--border)', background: 'transparent', color: '#d4c5b0', cursor: 'pointer', fontFamily: 'inherit', fontSize: '0.9rem' }}
                                >
                                    Редактировать
                                </button>}
                            </div>
                        );
                    })}
            </div>
        );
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
            <div className="sidebar-scroll" style={{ flex: 1, overflowY: 'auto', padding: '0.75rem', display: 'flex', flexDirection: 'column' }}>
                {renderContent()}
            </div>
        </div>
    );
}
