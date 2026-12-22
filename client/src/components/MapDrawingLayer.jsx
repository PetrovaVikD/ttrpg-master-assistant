import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import api from '../services/api.js';

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

function asArray(value) {
    if (Array.isArray(value)) return value;
    if (typeof value === 'string') {
        try {
            const parsed = JSON.parse(value);
            return Array.isArray(parsed) ? parsed : [];
        } catch {
            return [];
        }
    }
    return [];
}

function pathFor(stroke) {
    return (stroke.points || []).map((point, index) =>
        `${index ? 'L' : 'M'} ${point.x} ${point.y}`
    ).join(' ');
}

function ToolIcon({ type, size = 18 }) {
    let paths;
    if (type === 'eraser') {
        paths = <><path d="m7 7 6-5 8 8-7 7H8l-5-5z" /><path d="m10 17 6-6" /></>;
    } else if (type === 'fog') {
        // Точная иконка видимости из ICONS.fog в MapWorkspace.jsx.
        paths = <><path d="M2 12s4-8 10-8 10 8 10 8-4 8-11 8-11-8-11-8z" /><path d="M4 4l16 16" /></>;
    } else {
        // Точная иконка кисти из ICONS.brush в MapWorkspace.jsx.
        paths = <><path d="M9.06 11.9l8.07-8.06a2.85 2.85 0 1 1 4.03 4.03l-8.06 8.08" /><path d="M7.07 14.94c-1.66 0-3 1.35-3 3.02 0 1.33-2.5 1.52-2 2.02 1.08 1.1 2.49 2.02 4 2.02 2.2 0 4-1.8 4-4.04a3.01 3.01 0 0 0-3-3.02z" /></>;
    }
    return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths}</svg>;
}

function renderPaths(items, colorFor) {
    return items.map(stroke => {
        if (!stroke.points?.length) return null;
        return <path key={stroke.id} d={pathFor(stroke)} fill="none"
            stroke={colorFor(stroke)} strokeWidth={stroke.width || 0.65}
            strokeLinecap="round" strokeLinejoin="round" />;
    });
}

export default function MapDrawingLayer({
    map,
    campaignId,
    activeTool,
    activeLayer = 'tokens',
    isMaster = false,
    readOnly = false,
    onSaved,
    onClose
}) {
    const [drawing, setDrawing] = useState([]);
    const [master, setMaster] = useState([]);
    const [fog, setFog] = useState([]);
    const [color, setColor] = useState('#8d6e63');
    const [brushSize, setBrushSize] = useState(0.65);
    const [fogSize, setFogSize] = useState(13.3);
    const [mode, setMode] = useState('draw');
    const [paletteOpen, setPaletteOpen] = useState(false);
    const [panelOpen, setPanelOpen] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const [panelPos, setPanelPos] = useState({ left: 100, top: 100 });

    const svgRef = useRef(null);
    const strokeRef = useRef(null);
    const dataRef = useRef({ drawing: [], master: [], fog: [] });
    const saveQueueRef = useRef(Promise.resolve());

    const active = activeTool === 'brush' || activeTool === 'fog';

    useEffect(() => {
        if (active) setPanelOpen(true);
        else setPanelOpen(false);
    }, [activeTool]);
    const canDraw = Boolean(map?.id && !readOnly && active && (isMaster || activeTool === 'brush')); 
    const maskId = useMemo(() => `map-fog-${String(map?.id || 'none')}`, [map?.id]);

    useEffect(() => {
        const next = {
            drawing: asArray(map?.drawing_layer),
            master: asArray(map?.master_layer),
            fog: asArray(map?.fog_of_war)
        };
        dataRef.current = next;
        setDrawing(next.drawing);
        setMaster(next.master);
        setFog(next.fog);
        setError('');
    }, [map?.id, map?.drawing_layer, map?.master_layer, map?.fog_of_war]);

    useEffect(() => {
        if (!active || typeof document === 'undefined') return undefined;
        const updatePosition = () => {
            const title = activeTool === 'brush' ? 'Кисть' : 'Туман войны';
            const button = Array.from(document.querySelectorAll('button[title]'))
                .find(item => {
                    const value = item.getAttribute('title') || '';
                    return value === title || (activeTool === 'brush' && value.startsWith('Кисть'));
                });
            if (!button) return;
            const rect = button.getBoundingClientRect();
            const panelWidth = 148;
            const left = clamp(rect.right + 9, 8, window.innerWidth - panelWidth - 8);
            const top = clamp(rect.top - 2, 8, window.innerHeight - (activeTool === 'brush' ? 270 : 190));
            setPanelPos({ left, top });
        };
        updatePosition();
        window.addEventListener('resize', updatePosition);
        window.addEventListener('scroll', updatePosition, true);
        return () => {
            window.removeEventListener('resize', updatePosition);
            window.removeEventListener('scroll', updatePosition, true);
        };
    }, [active, activeTool]);

    const save = useCallback(async stroke => {
        if (!map?.id || !campaignId) return;

        // Игрок может изменять только общий слой рисунка.
        // Сервер принимает отдельный штрих и добавляет его атомарно,
        // чтобы параллельные действия игроков не затирали друг друга.
        if (!isMaster) {
            if (!stroke || activeTool !== 'brush') return;
            saveQueueRef.current = saveQueueRef.current.then(async () => {
                setSaving(true);
                setError('');
                try {
                    const { data } = await api.post(
                        `/player/campaigns/${campaignId}/maps/${map.id}/drawing`,
                        { stroke }
                    );
                    const savedDrawing = asArray(data?.drawing_layer ?? data?.map?.drawing_layer);
                    if (savedDrawing.length) {
                        const next = { ...dataRef.current, drawing: savedDrawing };
                        dataRef.current = next;
                        setDrawing(savedDrawing);
                    }
                    onSaved?.(data);
                } catch (err) {
                    setError(err.response?.data?.error || 'Не удалось сохранить рисунок');
                } finally {
                    setSaving(false);
                }
            });
            await saveQueueRef.current;
            return;
        }

        const snapshot = {
            drawing_layer: asArray(dataRef.current.drawing),
            master_layer: asArray(dataRef.current.master),
            fog_of_war: asArray(dataRef.current.fog)
        };

        saveQueueRef.current = saveQueueRef.current.then(async () => {
            setSaving(true);
            setError('');
            try {
                const { data } = await api.patch(
                    `/campaigns/${campaignId}/maps/${map.id}/layers`,
                    snapshot
                );
                const saved = {
                    drawing: asArray(data?.drawing_layer ?? snapshot.drawing_layer),
                    master: asArray(data?.master_layer ?? snapshot.master_layer),
                    fog: asArray(data?.fog_of_war ?? snapshot.fog_of_war)
                };
                dataRef.current = saved;
                setDrawing(saved.drawing);
                setMaster(saved.master);
                setFog(saved.fog);
                onSaved?.(data);
            } catch (err) {
                setError(err.response?.data?.error || 'Не удалось сохранить изменения');
            } finally {
                setSaving(false);
            }
        });
        await saveQueueRef.current;
    }, [activeTool, campaignId, isMaster, map?.id, onSaved]);

    const pointFromEvent = event => {
        const rect = svgRef.current?.getBoundingClientRect();
        if (!rect?.width || !rect?.height) return null;
        return {
            x: clamp((event.clientX - rect.left) / rect.width * 100, 0, 100),
            y: clamp((event.clientY - rect.top) / rect.height * 100, 0, 100)
        };
    };

    const updateData = (key, updater) => {
        const next = { ...dataRef.current, [key]: updater(dataRef.current[key]) };
        dataRef.current = next;
        if (key === 'drawing') setDrawing(next.drawing);
        if (key === 'master') setMaster(next.master);
        if (key === 'fog') setFog(next.fog);
    };

    const startStroke = event => {
        if (!canDraw || event.button !== 0 || !svgRef.current) return;
        const point = pointFromEvent(event);
        if (!point) return;
        event.preventDefault();
        event.stopPropagation();
        try { svgRef.current.setPointerCapture(event.pointerId); } catch { /* браузер мог не поддержать capture */ }

        const isFog = activeTool === 'fog';
        const stroke = {
            id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
            color: isFog ? '#000000' : color,
            width: isFog ? fogSize : brushSize,
            mode: isFog ? (mode === 'erase' ? 'reveal' : 'hide') : (mode === 'erase' ? 'erase' : 'draw'),
            points: [point]
        };
        strokeRef.current = stroke;
        const key = isFog ? 'fog' : (isMaster && activeLayer === 'master') ? 'master' : 'drawing';
        updateData(key, list => [...list, stroke]);
    };

    const continueStroke = event => {
        if (!strokeRef.current) return;
        event.preventDefault();
        event.stopPropagation();
        const point = pointFromEvent(event);
        if (!point) return;
        const updated = { ...strokeRef.current, points: [...strokeRef.current.points, point] };
        strokeRef.current = updated;
        const key = activeTool === 'fog' ? 'fog' : (isMaster && activeLayer === 'master') ? 'master' : 'drawing';
        updateData(key, list => list.map(item => item.id === updated.id ? updated : item));
    };

    const finishStroke = async event => {
        if (!strokeRef.current) return;
        event?.preventDefault?.();
        event?.stopPropagation?.();
        const completedStroke = strokeRef.current;
        strokeRef.current = null;
        try {
            if (event?.pointerId != null && svgRef.current?.hasPointerCapture(event.pointerId)) {
                svgRef.current.releasePointerCapture(event.pointerId);
            }
        } catch { /* capture мог быть снят браузером */ }
        await save(completedStroke);
    };

    const panel = active && panelOpen && typeof document !== 'undefined' ? createPortal(
        <section aria-label={activeTool === 'brush' ? 'Настройки кисти' : 'Настройки тумана войны'} style={{
            position: 'fixed', zIndex: 10000, left: panelPos.left, top: panelPos.top,
            width: 148, boxSizing: 'border-box', padding: '10px 10px 11px',
            borderRadius: 8, border: '1px solid var(--border, #6d4c41)',
            background: 'var(--panel-dark, #3e2723)', color: 'var(--text-light, #f5ebdc)',
            boxShadow: '0 5px 18px rgba(0,0,0,.38)', fontFamily: 'Georgia, serif'
        }}>
            <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 5, marginBottom: 10 }}>
                <span style={{ fontFamily: "'PT Serif', Georgia, serif", fontSize: 15, lineHeight: 1.1, fontWeight: 700 }}>
                    {activeTool === 'brush' ? 'Кисть' : 'Туман войны'}
                </span>
                <button type="button" title="Закрыть инструмент" aria-label="Закрыть инструмент"
                    onClick={() => { setPaletteOpen(false); setPanelOpen(false); }}
                    style={{ width: 22, height: 22, padding: 0, display: 'grid', placeItems: 'center', border: 0, borderRadius: 4, background: 'transparent', color: 'var(--text-light, #f5ebdc)', fontSize: 19, lineHeight: 1, cursor: 'pointer' }}>
                    ×
                </button>
            </header>

            <div style={{ display: 'flex', gap: 5, marginBottom: activeTool === 'brush' ? 11 : 12 }}>
                <button type="button" title={activeTool === 'fog' ? 'Добавить туман' : 'Рисование'} aria-pressed={mode === 'draw'}
                    onClick={() => setMode('draw')}
                    style={{ width: 41, height: 34, padding: 0, display: 'grid', placeItems: 'center', borderRadius: 5,
                        border: `1px solid ${mode === 'draw' ? 'var(--accent, #8d6e63)' : 'var(--border, #6d4c41)'}`,
                        color: 'var(--text-light, #f5ebdc)', background: mode === 'draw' ? 'var(--accent, #8d6e63)' : 'var(--panel-medium, #5d4037)', cursor: 'pointer' }}>
                    <ToolIcon type={activeTool === 'fog' ? 'fog' : 'brush'} />
                </button>
                <button type="button" title={activeTool === 'fog' ? 'Стереть туман' : 'Ластик'} aria-pressed={mode === 'erase'}
                    onClick={() => setMode('erase')}
                    style={{ width: 41, height: 34, padding: 0, display: 'grid', placeItems: 'center', borderRadius: 5,
                        border: `1px solid ${mode === 'erase' ? 'var(--accent, #8d6e63)' : 'var(--border, #6d4c41)'}`,
                        color: 'var(--text-light, #f5ebdc)', background: mode === 'erase' ? 'var(--accent, #8d6e63)' : 'var(--panel-medium, #5d4037)', cursor: 'pointer' }}>
                    <ToolIcon type="eraser" />
                </button>
            </div>

            {activeTool === 'brush' && <div style={{ marginBottom: 10 }}>
                <div style={{ fontSize: 12, marginBottom: 6, color: 'var(--text-light, #f5ebdc)' }}>Цвет</div>
                <div style={{ position: 'relative', width: 31, height: 31 }}>
                    <button type="button" aria-label="Выбрать цвет кисти" aria-expanded={paletteOpen}
                        onClick={() => setPaletteOpen(value => !value)}
                        style={{ width: 31, height: 31, padding: 0, borderRadius: '50%', border: '2px solid var(--accent, #8d6e63)', background: color, cursor: 'pointer' }} />
                    {paletteOpen && <div style={{ position: 'absolute', top: 35, left: 0, zIndex: 2, padding: 5, width: 118, borderRadius: 6, border: '1px solid var(--border, #6d4c41)', background: 'var(--panel-medium, #5d4037)', boxShadow: '0 4px 12px #0006' }}>
                        <input type="color" aria-label="Спектр цвета" value={color}
                            onChange={event => setColor(event.target.value)}
                            style={{ display: 'block', width: '100%', height: 28, padding: 2, border: '1px solid var(--border, #6d4c41)', borderRadius: 4, background: 'var(--bg-light, #f5ebdc)', cursor: 'pointer' }} />
                    </div>}
                </div>
            </div>}

            <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 4, fontSize: 12, marginBottom: 4 }}>
                    <span>Размер</span>
                    <span style={{ whiteSpace: 'nowrap', color: 'var(--text-light, #f5ebdc)' }}>
                        {activeTool === 'brush' ? `${Math.max(1, Math.round(brushSize * 6))} px` : `${Math.max(1, Math.round(fogSize * 6))} px`}
                    </span>
                </div>
                <input aria-label="Размер инструмента" type="range"
                    min={activeTool === 'brush' ? 0.25 : 2} max={activeTool === 'brush' ? 2.5 : 20} step="0.05"
                    value={activeTool === 'brush' ? brushSize : fogSize}
                    onChange={event => activeTool === 'brush' ? setBrushSize(Number(event.target.value)) : setFogSize(Number(event.target.value))}
                    style={{ display: 'block', width: '100%', height: 18, margin: 0, padding: 0, accentColor: 'var(--accent, #8d6e63)', cursor: 'pointer' }} />
            </div>
            {(saving || error) && <div role="status" style={{ fontSize: 10, lineHeight: 1.25, marginTop: 6, color: error ? '#e7a39a' : 'var(--text-light, #f5ebdc)' }}>{error || 'Сохранение…'}</div>}
        </section>, document.body
    ) : null;

    if (!map) return null;
    return <>
        <svg ref={svgRef} viewBox="0 0 100 100" preserveAspectRatio="none"
            style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', zIndex: 4,
                pointerEvents: canDraw ? 'auto' : 'none', touchAction: 'none', cursor: canDraw ? 'crosshair' : 'default' }}
            onPointerDown={startStroke} onPointerMove={continueStroke}
            onPointerUp={finishStroke} onPointerCancel={finishStroke} onLostPointerCapture={finishStroke}>
            <defs>
                {/* Маска тумана: каждый следующий штрих меняет состояние области. */}
                <mask id={maskId} maskUnits="userSpaceOnUse" x="0" y="0" width="100" height="100">
                    <rect width="100" height="100" fill="black" />
                    {fog.map(stroke => stroke.points?.length ? (
                        <path key={stroke.id} d={pathFor(stroke)} fill="none"
                            stroke={stroke.mode === 'reveal' ? 'black' : 'white'}
                            strokeWidth={stroke.width || 13.3} strokeLinecap="round" strokeLinejoin="round" />
                    ) : null)}
                </mask>
                {/* Для каждого штриха стирание действует только на штрихи,
                    нарисованные ДО него. Новые линии больше не вырезаются старым ластиком. */}
                {drawing.map((stroke, index) => stroke.mode !== 'erase' ? (
                    <mask key={`drawing-mask-${stroke.id}`} id={`${maskId}-d-${String(stroke.id).replace(/[^a-zA-Z0-9_-]/g, '-')}`}
                        maskUnits="userSpaceOnUse" x="0" y="0" width="100" height="100">
                        <rect width="100" height="100" fill="white" />
                        {drawing.slice(index + 1).filter(item => item.mode === 'erase').map(eraser => (
                            <path key={eraser.id} d={pathFor(eraser)} fill="none" stroke="black"
                                strokeWidth={eraser.width || 0.65} strokeLinecap="round" strokeLinejoin="round" />
                        ))}
                    </mask>
                ) : null)}
                {isMaster && master.map((stroke, index) => stroke.mode !== 'erase' ? (
                    <mask key={`master-mask-${stroke.id}`} id={`${maskId}-m-${String(stroke.id).replace(/[^a-zA-Z0-9_-]/g, '-')}`}
                        maskUnits="userSpaceOnUse" x="0" y="0" width="100" height="100">
                        <rect width="100" height="100" fill="white" />
                        {master.slice(index + 1).filter(item => item.mode === 'erase').map(eraser => (
                            <path key={eraser.id} d={pathFor(eraser)} fill="none" stroke="black"
                                strokeWidth={eraser.width || 0.65} strokeLinecap="round" strokeLinejoin="round" />
                        ))}
                    </mask>
                ) : null)}
            </defs>
            {/* Туман закрывает только фон карты. */}
            <rect
                width="100"
                height="100"
                fill="#000"
                opacity={isMaster ? 0.46 : 1}
                mask={`url(#${maskId})`}
                pointerEvents="none"
            />
            {/* Рисунки отрисовываются по порядку: ластик стирает только предшествующие линии. */}
            {drawing.map((stroke, index) => stroke.mode !== 'erase' && stroke.points?.length ? (
                <path key={stroke.id} d={pathFor(stroke)} fill="none"
                    stroke={stroke.color || '#111111'} strokeWidth={stroke.width || 0.65}
                    strokeLinecap="round" strokeLinejoin="round"
                    mask={`url(#${maskId}-d-${String(stroke.id).replace(/[^a-zA-Z0-9_-]/g, '-')})`} />
            ) : null)}
            {isMaster && master.map(stroke => stroke.mode !== 'erase' && stroke.points?.length ? (
                <path key={stroke.id} d={pathFor(stroke)} fill="none"
                    stroke={stroke.color || '#111111'} strokeWidth={stroke.width || 0.65}
                    strokeLinecap="round" strokeLinejoin="round"
                    mask={`url(#${maskId}-m-${String(stroke.id).replace(/[^a-zA-Z0-9_-]/g, '-')})`} />
            ) : null)}
        </svg>
        {panel}
    </>;
}
