import { useParams, useNavigate } from 'react-router-dom';
import FormPage from '../components/FormPage.jsx';

export default function NpcForm() {
    const { worldId } = useParams();
    const navigate = useNavigate();

    const handleSubmit = (data) => {
        alert('НПС сохранён: ' + data.name);
        navigate(`/worlds/${worldId}`);
    };

    return (
        <FormPage
            title="Новый НПС"
            backPath={`/worlds/${worldId}`}
            onSubmit={handleSubmit}
            fields={[
                { name: 'name', label: 'Имя', required: true },
                { name: 'role', label: 'Роль / Должность' },
                { name: 'description', label: 'Описание', type: 'textarea', rows: 5 },
                { name: 'appearance', label: 'Внешность', type: 'textarea', rows: 3 },
                { name: 'notes', label: 'Заметки мастера', type: 'textarea', rows: 4 },
            ]}
        />
    );
}