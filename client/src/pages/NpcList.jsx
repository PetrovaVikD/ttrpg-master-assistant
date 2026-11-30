import { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import ListPage from '../components/ListPage.jsx';

const DEMO_NPCS = [
    { id: 1, name: 'Алдерик Квиоф', description: 'Ректор Академии Квиоф. Строгий, но справедливый маг.', role: 'NPC' },
    { id: 2, name: 'Лира Теневая', description: 'Торговка информацией в портовом квартале.', role: 'NPC' },
    { id: 3, name: 'Гаррет Железный', description: 'Капитан городской стражи. Подозревает неладное.', role: 'NPC' },
];

export default function NpcsList() {
    const { worldId } = useParams();
    const [npcs, setNpcs] = useState(DEMO_NPCS);

    return (
        <ListPage
            title="НПС"
            items={npcs}
            createPath={`/worlds/${worldId}/npcs/new`}
            createLabel="+ Добавить НПС"
            emptyText="В этом мире пока нет НПС"
            renderCard={(npc) => (
                <>
                    <h3>{npc.name}</h3>
                    <p style={{ fontSize: '0.85rem', opacity: 0.7, margin: '0.25rem 0' }}>{npc.role}</p>
                    <p style={{ fontSize: '0.9rem' }}>{npc.description}</p>
                </>
            )}
        />
    );
}