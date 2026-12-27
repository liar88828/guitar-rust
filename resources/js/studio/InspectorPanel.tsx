import {
    Check,
    ChevronDown,
    ChevronRight,
    Dices,
    Download,
    ImagePlus,
    ListFilter,
    PanelLeftClose,
    RotateCcw,
    Save,
    SlidersHorizontal,
    Trash2,
    Undo2,
    X,
} from 'lucide-react';
import { type ReactNode, useState } from 'react';

import {
    CAMERA_PRESETS,
    DEFAULT_CONFIG,
    DEFAULT_FX_BY_TONE,
    DEFAULT_STRING_COLORS,
    GUITAR_PALETTE_SWATCHES,
    HAND_COLOR_SWATCHES,
    LOOK_PRESETS,
    NOTE_SWATCHES,
    POSE_PRESETS,
    TONE_PRESETS,
} from './presets';
import type {
    GuitarBodyType,
    GuitarMaterial,
    GuitarMotion,
    LookCategory,
    NoteFlashMode,
    PickShape,
    SavedLookRecord,
    StudioConfig,
    ToolId,
} from './types';

interface InspectorPanelProps {
    activeTool: ToolId;
    config: StudioConfig;
    savedLooks: SavedLookRecord[];
    settingsQuery: string;
    canBackLook: boolean;
    isRecording: boolean;
    recordingProgress: number;
    onUpdate: (patch: Partial<StudioConfig>) => void;
    onRandomLook: () => void;
    onBackLook: () => void;
    onSaveLook: (name: string) => Promise<void>;
    onApplySavedLook: (look: SavedLookRecord) => void;
    onDeleteSavedLook: (id: number) => Promise<void>;
    onStartExport: () => void;
    onOpenFx: () => void;
    onClose: () => void;
}

const TOOL_TITLES: Record<ToolId, string> = {
    looks: 'Looks',
    guitar: 'Guitar',
    tab: 'Tab',
    camera: 'Camera',
    stage: 'Stage',
    lights: 'Light',
    sound: 'Sound',
    exports: 'Video',
};

const LOOK_CATS: Array<{ id: LookCategory; label: string }> = [
    { id: 'all', label: 'All' },
    { id: 'neon', label: 'Neon' },
    { id: 'realistic', label: 'Realistic' },
    { id: 'dark', label: 'Dark' },
];

const BODY_TYPES: Array<{ id: GuitarBodyType; label: string }> = [
    { id: 'dreadnought', label: 'Acoustic' },
    { id: 'superstrat', label: 'Electric' },
    { id: 'neural', label: 'Neural' },
];

const MATERIALS: Array<{ id: GuitarMaterial; label: string; style: string }> = [
    { id: 'wood', label: 'Natural', style: 'radial-gradient(circle at 35% 30%, #e9b98a, #a8642f 55%, #5b2f12)' },
    { id: 'lacquer', label: 'Shiny', style: 'radial-gradient(circle at 32% 28%, #fff 0 8%, #3a4250 18%, #0b0d12 72%)' },
    {
        id: 'chrome',
        label: 'Chrome',
        style: 'radial-gradient(circle at 35% 30%, #fff, #b9c4cc 30%, #58626b 60%, #e8eef2 85%)',
    },
    { id: 'gold', label: 'Gold', style: 'radial-gradient(circle at 35% 30%, #fff3c4, #e6b43c 40%, #8a5a12 85%)' },
    {
        id: 'holo',
        label: 'Rainbow',
        style: 'conic-gradient(from 30deg, #ff7ad9, #7af0ff, #b6ff7a, #ffe07a, #ff7ad9)',
    },
    { id: 'matte', label: 'No shine', style: 'radial-gradient(circle at 40% 35%, #4a5058, #262a30 70%)' },
];

const STRING_LABELS = ['Low E', 'A', 'D', 'G', 'B', 'High e'];

const GUITAR_MOTIONS: Array<{ id: GuitarMotion; label: string }> = [
    { id: 'still', label: 'Still' },
    { id: 'breathe', label: 'Slow float' },
    { id: 'handheld', label: 'Hand wobble' },
    { id: 'swing', label: 'Swing' },
    { id: 'turntable', label: 'Spin' },
];

const NOTE_FLASH_MODES: Array<{ id: NoteFlashMode; label: string }> = [
    { id: 'off', label: 'Off' },
    { id: 'subtle', label: 'Soft' },
    { id: 'full', label: 'Full' },
];

const PICK_SHAPES: Array<{ id: PickShape; label: string }> = [
    { id: 'classic', label: 'Classic' },
    { id: 'pointy', label: 'Pointy' },
    { id: 'round', label: 'Round' },
];

export function InspectorPanel({
    activeTool,
    config,
    savedLooks,
    settingsQuery,
    canBackLook,
    isRecording,
    recordingProgress,
    onUpdate,
    onRandomLook,
    onBackLook,
    onSaveLook,
    onApplySavedLook,
    onDeleteSavedLook,
    onStartExport,
    onOpenFx,
    onClose,
}: InspectorPanelProps) {
    const [lookCategory, setLookCategory] = useState<LookCategory>('all');
    const [onlyChanged, setOnlyChanged] = useState(false);
    const [lookName, setLookName] = useState('');
    const [savingLook, setSavingLook] = useState(false);
    const [saveMsg, setSaveMsg] = useState<string | null>(null);
    const [colorTarget, setColorTarget] = useState<'body' | 'strings'>('body');
    const [openSections, setOpenSections] = useState<Record<string, boolean>>({
        whoPlays: true,
        hand: false,
        perString: false,
        pose: false,
        motion: false,
        stringGlow: false,
        noteFlashes: false,
        fingers: false,
        pick: false,
        picture: false,
    });

    const toggleSection = (key: string) => setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));

    const handleBodyImageUpload = (file: File | null) => {
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
            if (typeof reader.result === 'string') {
                onUpdate({ bodyTextureDataUrl: reader.result });
            }
        };
        reader.readAsDataURL(file);
    };

    const filteredLooks = LOOK_PRESETS.filter((preset) => {
        if (lookCategory !== 'all' && preset.category !== lookCategory) return false;
        if (settingsQuery.trim()) {
            return preset.name.toLowerCase().includes(settingsQuery.trim().toLowerCase());
        }
        return true;
    });

    const isChanged = <K extends keyof StudioConfig>(key: K) => config[key] !== DEFAULT_CONFIG[key];
    const shouldShow = (label: string, keys: Array<keyof StudioConfig> = []) => {
        if (onlyChanged && keys.length > 0 && !keys.some(isChanged)) return false;
        if (settingsQuery.trim() && !label.toLowerCase().includes(settingsQuery.trim().toLowerCase())) {
            return false;
        }
        return true;
    };

    const handleSaveLook = async (e: React.FormEvent) => {
        e.preventDefault();
        const trimmed = lookName.trim();
        if (!trimmed || savingLook) return;
        setSavingLook(true);
        setSaveMsg(null);
        try {
            await onSaveLook(trimmed);
            setLookName('');
            setSaveMsg('Saved to your library');
        } catch {
            setSaveMsg('Could not save look');
        } finally {
            setSavingLook(false);
        }
    };

    return (
        <aside
            id="marble-inspector"
            data-testid="marble-panel"
            className="flex h-full w-[340px] shrink-0 flex-col border-r border-white/[0.08] bg-[#0f1620] xl:w-[368px]"
        >
            {/* Header */}
            <div className="flex min-h-[64px] shrink-0 items-center gap-2 border-b border-white/[0.08] px-5 pt-3 pb-3">
                <h2 className="flex-1 truncate text-2xl font-extrabold text-[#eef4f6]">{TOOL_TITLES[activeTool]}</h2>
                <button
                    type="button"
                    aria-pressed={onlyChanged}
                    onClick={() => setOnlyChanged((v) => !v)}
                    title="Only show settings changed from default"
                    className={`grid h-9 w-9 place-items-center rounded-full transition-colors ${
                        onlyChanged
                            ? 'bg-[#00e5c8]/15 text-[#00e5c8]'
                            : 'text-[#7f939c] hover:bg-[#17202b] hover:text-[#eef4f6]'
                    }`}
                >
                    <ListFilter className="h-[18px] w-[18px]" />
                </button>
                <button
                    type="button"
                    onClick={onClose}
                    title="Hide panel (\)"
                    className="grid h-9 w-9 place-items-center rounded-full text-[#7f939c] transition-colors hover:bg-[#17202b] hover:text-[#eef4f6]"
                >
                    <PanelLeftClose className="h-[18px] w-[18px]" />
                </button>
            </div>

            {/* Body */}
            <div className="nf-scroll flex-1 overflow-y-auto px-5 py-4">
                {activeTool === 'looks' && (
                    <div className="flex flex-col gap-3">
                        <div className="flex gap-2">
                            <button
                                type="button"
                                data-testid="marble-shuffle"
                                onClick={onRandomLook}
                                className="flex h-10 flex-[1.5] items-center justify-center gap-1.5 rounded-full bg-[#17202b] text-sm font-bold text-[#00e5c8] transition-colors hover:bg-[#1d2835] active:scale-[0.98]"
                            >
                                <Dices className="h-[18px] w-[18px]" />
                                Random
                            </button>
                            <button
                                type="button"
                                disabled={!canBackLook}
                                onClick={onBackLook}
                                className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-full bg-[#17202b] text-sm font-bold text-[#b4c3ca] transition-colors hover:bg-[#1d2835] disabled:cursor-default disabled:opacity-40"
                            >
                                <Undo2 className="h-4 w-4" />
                                Back
                            </button>
                        </div>

                        <div className="text-[15px] font-bold text-[#b4c3ca]">Ready-made looks</div>

                        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Look group">
                            {LOOK_CATS.map((cat) => {
                                const active = lookCategory === cat.id;
                                return (
                                    <button
                                        key={cat.id}
                                        type="button"
                                        role="radio"
                                        aria-checked={active}
                                        onClick={() => setLookCategory(cat.id)}
                                        className={`inline-flex h-9 items-center gap-1.5 rounded-[10px] px-3 text-sm font-semibold transition-all ${
                                            active
                                                ? 'bg-[#00e5c8]/15 text-[#eef4f6] shadow-[inset_0_0_0_2px_#00e5c8]'
                                                : 'bg-[#17202b] text-[#b4c3ca] hover:bg-[#1d2835]'
                                        }`}
                                    >
                                        {active && <Check className="h-3.5 w-3.5 text-[#00e5c8]" strokeWidth={3} />}
                                        {cat.label}
                                    </button>
                                );
                            })}
                        </div>

                        <div className="grid grid-cols-2 gap-2" data-testid="marble-lookgrid">
                            {filteredLooks.map((preset) => {
                                const selected = config.presetId === preset.id;
                                return (
                                    <button
                                        key={preset.id}
                                        type="button"
                                        data-testid={`marble-preset-${preset.id}`}
                                        aria-pressed={selected}
                                        onClick={() =>
                                            onUpdate({
                                                ...preset.config,
                                                presetId: preset.id,
                                            })
                                        }
                                        className={`group relative flex flex-col overflow-hidden rounded-2xl bg-[#17202b] text-left transition-all hover:brightness-110 active:scale-[0.98] ${
                                            selected ? 'shadow-[inset_0_0_0_2.5px_#00e5c8]' : ''
                                        }`}
                                    >
                                        <span
                                            className="relative aspect-[16/9] w-full"
                                            style={{
                                                background: `linear-gradient(155deg, ${preset.swatchTop} 0%, ${preset.swatchBottom} 100%)`,
                                            }}
                                        >
                                            <span
                                                className="absolute right-3 bottom-2.5 left-3 h-[3px] rotate-[-10deg] rounded-full opacity-80"
                                                style={{
                                                    background: preset.config.noteColor ?? '#00e5c8',
                                                    boxShadow: `0 0 12px ${preset.config.noteColor ?? '#00e5c8'}`,
                                                }}
                                            />
                                            {selected && (
                                                <span className="absolute top-1.5 left-1.5 grid h-5 w-5 place-items-center rounded-full bg-[#00e5c8] text-[#04050a]">
                                                    <Check className="h-3 w-3" strokeWidth={3.2} />
                                                </span>
                                            )}
                                        </span>
                                        <span className="px-2.5 py-2 text-[13px] font-bold text-[#eef4f6]">
                                            {preset.name}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>

                        {savedLooks.length > 0 && (
                            <div className="mt-2 flex flex-col gap-2">
                                <div className="text-[14px] font-bold text-[#b4c3ca]">Saved looks</div>
                                {savedLooks.map((look) => (
                                    <div key={look.id} className="flex items-center gap-2 rounded-2xl bg-[#17202b] p-2">
                                        <button
                                            type="button"
                                            onClick={() => onApplySavedLook(look)}
                                            className="flex flex-1 items-center gap-2.5 text-left text-sm font-bold text-[#eef4f6] hover:text-[#00e5c8]"
                                        >
                                            <span className="h-8 w-11 shrink-0 rounded-lg bg-gradient-to-br from-[#00e5c8]/40 to-[#212c38]" />
                                            <span className="truncate">{look.name}</span>
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => void onDeleteSavedLook(look.id)}
                                            aria-label={`Delete ${look.name}`}
                                            className="grid h-8 w-8 place-items-center rounded-full text-[#7f939c] hover:bg-[#212c38] hover:text-[#ff6b6b]"
                                        >
                                            <Trash2 className="h-4 w-4" />
                                        </button>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                )}

                {activeTool === 'guitar' && (
                    <div className="flex flex-col gap-4">
                        {shouldShow('Guitar body shape', ['guitarBody']) && (
                            <div
                                role="radiogroup"
                                aria-label="Guitar body shape"
                                className="grid grid-cols-3 gap-1 rounded-2xl bg-[#17202b] p-1"
                            >
                                {BODY_TYPES.map((item) => {
                                    const active = config.guitarBody === item.id;
                                    return (
                                        <button
                                            key={item.id}
                                            type="button"
                                            role="radio"
                                            aria-checked={active}
                                            onClick={() => onUpdate({ guitarBody: item.id })}
                                            className={`h-9 rounded-xl text-sm font-bold transition-all ${
                                                active
                                                    ? 'bg-[#212c38] text-[#eef4f6] shadow-[inset_0_0_0_2px_#00e5c8]'
                                                    : 'text-[#7f939c] hover:text-[#b4c3ca]'
                                            }`}
                                        >
                                            {item.label}
                                        </button>
                                    );
                                })}
                            </div>
                        )}

                        {shouldShow('Handedness right hand left hand', ['guitarHandedness']) && (
                            <div
                                role="radiogroup"
                                aria-label="Handedness"
                                className="grid grid-cols-2 gap-1 rounded-2xl bg-[#17202b] p-1"
                            >
                                {(
                                    [
                                        { id: 'right', label: 'Right hand' },
                                        { id: 'left', label: 'Left hand' },
                                    ] as const
                                ).map((opt) => {
                                    const active = config.guitarHandedness === opt.id;
                                    return (
                                        <button
                                            key={opt.id}
                                            type="button"
                                            role="radio"
                                            aria-checked={active}
                                            onClick={() => onUpdate({ guitarHandedness: opt.id })}
                                            className={`h-9 rounded-xl text-sm font-bold transition-all ${
                                                active
                                                    ? 'bg-[#212c38] text-[#eef4f6] shadow-[inset_0_0_0_2px_#00e5c8]'
                                                    : 'text-[#7f939c] hover:text-[#b4c3ca]'
                                            }`}
                                        >
                                            {opt.label}
                                        </button>
                                    );
                                })}
                            </div>
                        )}

                        {shouldShow('Finish material', ['bodyMaterial']) && (
                            <section className="flex flex-col gap-2">
                                <div className="text-sm font-bold text-[#b4c3ca]">Finish</div>
                                <div className="grid grid-cols-3 gap-2">
                                    {MATERIALS.map((m) => {
                                        const active = config.bodyMaterial === m.id;
                                        return (
                                            <button
                                                key={m.id}
                                                type="button"
                                                onClick={() => onUpdate({ bodyMaterial: m.id })}
                                                className="flex flex-col items-center gap-1.5"
                                            >
                                                <span
                                                    className={`h-10 w-10 rounded-full transition-transform active:scale-95 ${
                                                        active
                                                            ? 'ring-2 ring-[#00e5c8] ring-offset-2 ring-offset-[#0f1620]'
                                                            : ''
                                                    }`}
                                                    style={{ background: m.style }}
                                                />
                                                <span className="text-xs font-semibold text-[#b4c3ca]">{m.label}</span>
                                            </button>
                                        );
                                    })}
                                </div>
                            </section>
                        )}

                        {shouldShow('Body color all strings', ['bodyColor', 'stringColor', 'noteColor']) && (
                            <section className="flex flex-col gap-2.5">
                                <div className="grid grid-cols-2 gap-1 rounded-xl bg-[#17202b] p-1">
                                    <button
                                        type="button"
                                        onClick={() => setColorTarget('body')}
                                        className={`flex h-8 items-center justify-center gap-2 rounded-lg text-xs font-bold transition-colors ${
                                            colorTarget === 'body'
                                                ? 'bg-[#212c38] text-[#eef4f6]'
                                                : 'text-[#7f939c] hover:text-[#b4c3ca]'
                                        }`}
                                    >
                                        <span
                                            className="h-3.5 w-3.5 rounded-full border border-white/25"
                                            style={{ backgroundColor: config.bodyColor }}
                                        />
                                        Body
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setColorTarget('strings')}
                                        className={`flex h-8 items-center justify-center gap-2 rounded-lg text-xs font-bold transition-colors ${
                                            colorTarget === 'strings'
                                                ? 'bg-[#212c38] text-[#eef4f6]'
                                                : 'text-[#7f939c] hover:text-[#b4c3ca]'
                                        }`}
                                    >
                                        <span
                                            className="h-3.5 w-3.5 rounded-full border border-white/25"
                                            style={{ backgroundColor: config.noteColor }}
                                        />
                                        All strings
                                    </button>
                                </div>
                                <SwatchRow
                                    label={colorTarget === 'body' ? 'Body color' : 'All strings color'}
                                    swatches={GUITAR_PALETTE_SWATCHES}
                                    value={colorTarget === 'body' ? config.bodyColor : config.noteColor}
                                    onChange={(color) => {
                                        if (colorTarget === 'body') {
                                            onUpdate({ bodyColor: color });
                                        } else {
                                            onUpdate({
                                                noteColor: color,
                                                inlayColor: color,
                                                stringColor: color,
                                                useCustomStringColors: false,
                                            });
                                        }
                                    }}
                                />
                            </section>
                        )}

                        {shouldShow('Note & inlay color', ['noteColor', 'inlayColor']) && (
                            <SwatchRow
                                label="Note & inlay color"
                                swatches={NOTE_SWATCHES}
                                value={config.noteColor}
                                onChange={(noteColor) => onUpdate({ noteColor, inlayColor: noteColor })}
                            />
                        )}

                        <div className="flex flex-col gap-2">
                            {shouldShow('Who plays', ['whoPlays']) && (
                                <AccordionSection
                                    title="Who plays"
                                    summary={config.whoPlays === 'hand' ? 'Hand' : 'Nobody'}
                                    open={openSections.whoPlays}
                                    onToggle={() => toggleSection('whoPlays')}
                                >
                                    <div className="grid grid-cols-2 gap-1 rounded-xl bg-[#0f1620] p-1">
                                        {(
                                            [
                                                { id: 'none', label: 'Nobody' },
                                                { id: 'hand', label: 'Hand' },
                                            ] as const
                                        ).map((opt) => (
                                            <button
                                                key={opt.id}
                                                type="button"
                                                onClick={() =>
                                                    onUpdate({
                                                        whoPlays: opt.id,
                                                        showHand: opt.id === 'hand',
                                                    })
                                                }
                                                className={`h-9 rounded-lg text-sm font-bold transition-colors ${
                                                    config.whoPlays === opt.id
                                                        ? 'bg-[#00e5c8]/15 text-[#eef4f6] shadow-[inset_0_0_0_1.5px_#00e5c8]'
                                                        : 'text-[#7f939c] hover:text-[#b4c3ca]'
                                                }`}
                                            >
                                                {opt.label}
                                            </button>
                                        ))}
                                    </div>
                                </AccordionSection>
                            )}

                            {shouldShow('Hand opacity numbers color', [
                                'showHand',
                                'handOpacity',
                                'handNumbers',
                                'handUseStringColors',
                                'handColor',
                            ]) && (
                                <AccordionSection
                                    title="Hand"
                                    summary={
                                        config.showHand || config.whoPlays === 'hand' ? `${config.handOpacity}%` : 'Off'
                                    }
                                    open={openSections.hand}
                                    onToggle={() => toggleSection('hand')}
                                >
                                    <ToggleRow
                                        label="Show the hand"
                                        subtitle="Translucent 3D fretting hand on the neck"
                                        checked={config.showHand || config.whoPlays === 'hand'}
                                        onChange={(checked) =>
                                            onUpdate({
                                                showHand: checked,
                                                whoPlays: checked ? 'hand' : 'none',
                                            })
                                        }
                                    />
                                    <SliderRow
                                        label="Opacity"
                                        value={config.handOpacity}
                                        min={10}
                                        max={100}
                                        unit="%"
                                        onChange={(handOpacity) => onUpdate({ handOpacity })}
                                    />
                                    <ToggleRow
                                        label="Numbers on the fingertips"
                                        subtitle="Shows 1–4 badges on hand fingertips"
                                        checked={config.handNumbers}
                                        onChange={(handNumbers) => onUpdate({ handNumbers })}
                                    />
                                    <ToggleRow
                                        label="Fingers in the string colors"
                                        subtitle="Tints active fingers to match each string"
                                        checked={config.handUseStringColors}
                                        onChange={(handUseStringColors) => onUpdate({ handUseStringColors })}
                                    />
                                    <SwatchRow
                                        label="Hand color"
                                        swatches={HAND_COLOR_SWATCHES}
                                        value={config.handColor}
                                        onChange={(handColor) => onUpdate({ handColor })}
                                    />
                                </AccordionSection>
                            )}

                            {shouldShow('One string at a time per string colors', [
                                'useCustomStringColors',
                                'stringColors',
                            ]) && (
                                <AccordionSection
                                    title="One string at a time"
                                    summary={config.useCustomStringColors ? 'Custom' : 'Unified'}
                                    open={openSections.perString}
                                    onToggle={() => toggleSection('perString')}
                                >
                                    <div className="flex flex-col gap-2">
                                        {STRING_LABELS.map((label, idx) => {
                                            const value = config.stringColors[idx] ?? DEFAULT_STRING_COLORS[idx];
                                            return (
                                                <div
                                                    key={label}
                                                    className="flex items-center justify-between rounded-xl bg-[#0f1620] px-3 py-2"
                                                >
                                                    <span className="text-sm font-semibold text-[#eef4f6]">
                                                        {label}
                                                    </span>
                                                    <label className="flex cursor-pointer items-center gap-2 rounded-full bg-[#17202b] px-2.5 py-1 font-mono text-xs font-bold text-[#b4c3ca]">
                                                        <span
                                                            className="h-3.5 w-3.5 rounded-full border border-white/20"
                                                            style={{ backgroundColor: value }}
                                                        />
                                                        {value.toUpperCase()}
                                                        <input
                                                            type="color"
                                                            value={value}
                                                            onChange={(e) => {
                                                                const next = [...config.stringColors];
                                                                next[idx] = e.target.value;
                                                                onUpdate({
                                                                    stringColors: next,
                                                                    useCustomStringColors: true,
                                                                });
                                                            }}
                                                            className="sr-only"
                                                        />
                                                    </label>
                                                </div>
                                            );
                                        })}
                                        <button
                                            type="button"
                                            onClick={() =>
                                                onUpdate({
                                                    stringColors: [...DEFAULT_STRING_COLORS],
                                                    useCustomStringColors: false,
                                                })
                                            }
                                            className="mt-1 inline-flex h-9 items-center justify-center gap-1.5 rounded-xl bg-[#0f1620] text-xs font-bold text-[#b4c3ca] hover:text-[#eef4f6]"
                                        >
                                            <RotateCcw className="h-3.5 w-3.5" />
                                            Reset
                                        </button>
                                    </div>
                                </AccordionSection>
                            )}

                            {shouldShow('Pose turn tilt lean back wall playing', [
                                'posePreset',
                                'guitarTurn',
                                'guitarTilt',
                                'guitarLean',
                            ]) && (
                                <AccordionSection
                                    title="Pose"
                                    summary={config.posePreset === 'lean' ? 'On a wall' : 'Playing'}
                                    open={openSections.pose}
                                    onToggle={() => toggleSection('pose')}
                                >
                                    <div className="grid grid-cols-2 gap-1 rounded-xl bg-[#0f1620] p-1">
                                        {(
                                            [
                                                { id: 'play', label: 'Playing' },
                                                { id: 'lean', label: 'On a wall' },
                                            ] as const
                                        ).map((preset) => (
                                            <button
                                                key={preset.id}
                                                type="button"
                                                onClick={() =>
                                                    onUpdate({
                                                        posePreset: preset.id,
                                                        ...POSE_PRESETS[preset.id],
                                                    })
                                                }
                                                className={`h-9 rounded-lg text-sm font-bold transition-colors ${
                                                    config.posePreset === preset.id
                                                        ? 'bg-[#00e5c8]/15 text-[#eef4f6] shadow-[inset_0_0_0_1.5px_#00e5c8]'
                                                        : 'text-[#7f939c] hover:text-[#b4c3ca]'
                                                }`}
                                            >
                                                {preset.label}
                                            </button>
                                        ))}
                                    </div>
                                    <ResettableSliderRow
                                        label="Turn"
                                        value={config.guitarTurn}
                                        defaultValue={POSE_PRESETS[config.posePreset].guitarTurn}
                                        min={-180}
                                        max={180}
                                        unit="°"
                                        onChange={(guitarTurn) => onUpdate({ guitarTurn })}
                                    />
                                    <ResettableSliderRow
                                        label="Tilt"
                                        value={config.guitarTilt}
                                        defaultValue={POSE_PRESETS[config.posePreset].guitarTilt}
                                        min={-90}
                                        max={90}
                                        unit="°"
                                        onChange={(guitarTilt) => onUpdate({ guitarTilt })}
                                    />
                                    <ResettableSliderRow
                                        label="Lean back"
                                        value={config.guitarLean}
                                        defaultValue={POSE_PRESETS[config.posePreset].guitarLean}
                                        min={-180}
                                        max={180}
                                        unit="°"
                                        onChange={(guitarLean) => onUpdate({ guitarLean })}
                                    />
                                </AccordionSection>
                            )}

                            {shouldShow('Guitar moves motion float wobble swing spin', ['guitarMotion']) && (
                                <AccordionSection
                                    title="Guitar moves"
                                    summary={GUITAR_MOTIONS.find((m) => m.id === config.guitarMotion)?.label ?? 'Still'}
                                    open={openSections.motion}
                                    onToggle={() => toggleSection('motion')}
                                >
                                    <div className="flex flex-wrap gap-2">
                                        {GUITAR_MOTIONS.map((m) => {
                                            const active = config.guitarMotion === m.id;
                                            return (
                                                <button
                                                    key={m.id}
                                                    type="button"
                                                    onClick={() => onUpdate({ guitarMotion: m.id })}
                                                    className={`h-9 rounded-xl px-3 text-xs font-bold transition-all ${
                                                        active
                                                            ? 'bg-[#00e5c8]/15 text-[#eef4f6] shadow-[inset_0_0_0_1.5px_#00e5c8]'
                                                            : 'bg-[#0f1620] text-[#b4c3ca] hover:bg-[#1d2835]'
                                                    }`}
                                                >
                                                    {m.label}
                                                </button>
                                            );
                                        })}
                                    </div>
                                </AccordionSection>
                            )}

                            {shouldShow('String glow brightness fade color strength', [
                                'stringGlow',
                                'stringFade',
                                'stringColorStrength',
                                'noteGlow',
                            ]) && (
                                <AccordionSection
                                    title="String glow"
                                    summary={`${config.stringGlow}%`}
                                    open={openSections.stringGlow}
                                    onToggle={() => toggleSection('stringGlow')}
                                >
                                    <SliderRow
                                        label="Brightness"
                                        value={config.stringGlow}
                                        min={0}
                                        max={100}
                                        unit="%"
                                        onChange={(stringGlow) => onUpdate({ stringGlow, noteGlow: stringGlow })}
                                    />
                                    <SliderRow
                                        label="How long it glows"
                                        value={config.stringFade}
                                        min={0}
                                        max={100}
                                        unit="%"
                                        onChange={(stringFade) => onUpdate({ stringFade })}
                                    />
                                    <SliderRow
                                        label="Color strength"
                                        value={config.stringColorStrength}
                                        min={0}
                                        max={100}
                                        unit="%"
                                        onChange={(stringColorStrength) => onUpdate({ stringColorStrength })}
                                    />
                                </AccordionSection>
                            )}

                            {shouldShow('Note flashes rings sparks', ['noteFlashes', 'flashRings', 'flashSparks']) && (
                                <AccordionSection
                                    title="Note flashes"
                                    summary={NOTE_FLASH_MODES.find((f) => f.id === config.noteFlashes)?.label ?? 'Full'}
                                    open={openSections.noteFlashes}
                                    onToggle={() => toggleSection('noteFlashes')}
                                >
                                    <div className="grid grid-cols-3 gap-1.5">
                                        {NOTE_FLASH_MODES.map((f) => {
                                            const active = config.noteFlashes === f.id;
                                            return (
                                                <button
                                                    key={f.id}
                                                    type="button"
                                                    onClick={() => onUpdate({ noteFlashes: f.id })}
                                                    className={`h-9 rounded-xl text-xs font-bold transition-all ${
                                                        active
                                                            ? 'bg-[#00e5c8]/15 text-[#eef4f6] shadow-[inset_0_0_0_1.5px_#00e5c8]'
                                                            : 'bg-[#0f1620] text-[#b4c3ca] hover:bg-[#1d2835]'
                                                    }`}
                                                >
                                                    {f.label}
                                                </button>
                                            );
                                        })}
                                    </div>
                                    <ToggleRow
                                        label="Rings"
                                        subtitle="Expanding ripple rings on plucked frets"
                                        checked={config.flashRings}
                                        onChange={(flashRings) => onUpdate({ flashRings })}
                                    />
                                    <ToggleRow
                                        label="Sparks"
                                        subtitle="3D particle bursts on note attack"
                                        checked={config.flashSparks}
                                        onChange={(flashSparks) => onUpdate({ flashSparks })}
                                    />
                                </AccordionSection>
                            )}

                            {shouldShow('Fingers hammer pull hand field fret numbers', [
                                'showFingers',
                                'showLegato',
                                'showHandField',
                                'smartFingering',
                                'showFretNumbers',
                            ]) && (
                                <AccordionSection
                                    title="Fingers"
                                    summary={
                                        [
                                            config.showFingers && 'Dots',
                                            config.smartFingering && '1–4',
                                            config.showFretNumbers && 'Frets',
                                        ]
                                            .filter(Boolean)
                                            .join(', ') || 'Default'
                                    }
                                    open={openSections.fingers}
                                    onToggle={() => toggleSection('fingers')}
                                >
                                    <ToggleRow
                                        label="Fingers"
                                        subtitle="Keep pressed finger dots visible"
                                        checked={config.showFingers}
                                        onChange={(showFingers) => onUpdate({ showFingers })}
                                    />
                                    <ToggleRow
                                        label="Hammer-ons and pull-offs"
                                        subtitle="Glowing arcs for legato & slide notes"
                                        checked={config.showLegato}
                                        onChange={(showLegato) => onUpdate({ showLegato })}
                                    />
                                    <ToggleRow
                                        label="Hand field"
                                        subtitle="Translucent band spanning active frets"
                                        checked={config.showHandField}
                                        onChange={(showHandField) => onUpdate({ showHandField })}
                                    />
                                    <ToggleRow
                                        label="Finger numbers"
                                        subtitle="Displays 1–4 badges on fretted notes"
                                        checked={config.smartFingering}
                                        onChange={(smartFingering) => onUpdate({ smartFingering })}
                                    />
                                    <ToggleRow
                                        label="Fret numbers"
                                        subtitle="Shows fret markers along neck edge"
                                        checked={config.showFretNumbers}
                                        onChange={(showFretNumbers) => onUpdate({ showFretNumbers })}
                                    />
                                </AccordionSection>
                            )}

                            {shouldShow('Pick color shape flash', ['pickColor', 'pickShape', 'pickFlash']) && (
                                <AccordionSection
                                    title="Pick"
                                    summary={PICK_SHAPES.find((p) => p.id === config.pickShape)?.label ?? 'Classic'}
                                    open={openSections.pick}
                                    onToggle={() => toggleSection('pick')}
                                >
                                    <SwatchRow
                                        label="Pick color"
                                        swatches={GUITAR_PALETTE_SWATCHES}
                                        value={config.pickColor}
                                        onChange={(pickColor) => onUpdate({ pickColor })}
                                    />
                                    <div className="flex flex-col gap-1.5">
                                        <span className="text-xs font-bold text-[#b4c3ca]">Shape</span>
                                        <div className="grid grid-cols-3 gap-1.5">
                                            {PICK_SHAPES.map((p) => {
                                                const active = config.pickShape === p.id;
                                                return (
                                                    <button
                                                        key={p.id}
                                                        type="button"
                                                        onClick={() => onUpdate({ pickShape: p.id })}
                                                        className={`h-9 rounded-xl text-xs font-bold transition-all ${
                                                            active
                                                                ? 'bg-[#00e5c8]/15 text-[#eef4f6] shadow-[inset_0_0_0_1.5px_#00e5c8]'
                                                                : 'bg-[#0f1620] text-[#b4c3ca] hover:bg-[#1d2835]'
                                                        }`}
                                                    >
                                                        {p.label}
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </div>
                                    <ToggleRow
                                        label="Flash when it hits"
                                        subtitle="Boosts pick glow on each strum"
                                        checked={config.pickFlash}
                                        onChange={(pickFlash) => onUpdate({ pickFlash })}
                                    />
                                </AccordionSection>
                            )}

                            {shouldShow('Picture on the guitar texture image upload', ['bodyTextureDataUrl']) && (
                                <AccordionSection
                                    title="Picture on the guitar"
                                    summary={config.bodyTextureDataUrl ? 'Loaded' : 'None'}
                                    open={openSections.picture}
                                    onToggle={() => toggleSection('picture')}
                                >
                                    {config.bodyTextureDataUrl ? (
                                        <div className="flex items-center gap-3 rounded-xl bg-[#0f1620] p-2.5">
                                            <img
                                                src={config.bodyTextureDataUrl}
                                                alt="Guitar body decal"
                                                className="h-12 w-16 rounded-lg object-cover"
                                            />
                                            <span className="flex-1 text-xs font-semibold text-[#b4c3ca]">
                                                Custom image applied
                                            </span>
                                            <button
                                                type="button"
                                                onClick={() => onUpdate({ bodyTextureDataUrl: null })}
                                                aria-label="Remove guitar picture"
                                                className="grid h-8 w-8 place-items-center rounded-full bg-[#17202b] text-[#b4c3ca] hover:text-[#ff6b6b]"
                                            >
                                                <X className="h-4 w-4" />
                                            </button>
                                        </div>
                                    ) : (
                                        <label className="flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-white/20 bg-[#0f1620] px-4 py-5 text-center transition-colors hover:border-[#00e5c8]/60 hover:bg-[#131d29]">
                                            <ImagePlus className="h-5 w-5 text-[#00e5c8]" />
                                            <span className="text-xs font-bold text-[#eef4f6]">
                                                Choose an image for the body
                                            </span>
                                            <span className="text-[11px] text-[#7f939c]">PNG, JPG, or WebP</span>
                                            <input
                                                type="file"
                                                accept="image/*"
                                                className="sr-only"
                                                onChange={(e) => {
                                                    handleBodyImageUpload(e.target.files?.[0] ?? null);
                                                    e.target.value = '';
                                                }}
                                            />
                                        </label>
                                    )}
                                </AccordionSection>
                            )}
                        </div>
                    </div>
                )}

                {activeTool === 'tab' && (
                    <div className="flex flex-col gap-5">
                        <ToggleRow
                            label="Tab in your video"
                            subtitle="Scrolling 6-string tab synced with audio"
                            checked={config.showTab}
                            onChange={(showTab) => onUpdate({ showTab })}
                        />
                        <section className="flex flex-col gap-2">
                            <div className="text-sm font-bold text-[#b4c3ca]">Position</div>
                            <div className="grid grid-cols-2 gap-2">
                                {(['bottom', 'top'] as const).map((pos) => (
                                    <button
                                        key={pos}
                                        type="button"
                                        onClick={() => onUpdate({ tabPosition: pos })}
                                        className={`h-10 rounded-xl text-sm font-bold capitalize ${
                                            config.tabPosition === pos
                                                ? 'bg-[#00e5c8]/15 text-[#eef4f6] shadow-[inset_0_0_0_2px_#00e5c8]'
                                                : 'bg-[#17202b] text-[#b4c3ca] hover:bg-[#1d2835]'
                                        }`}
                                    >
                                        {pos}
                                    </button>
                                ))}
                            </div>
                        </section>
                        <SliderRow
                            label="Tab size"
                            value={config.tabScale}
                            min={70}
                            max={120}
                            unit="%"
                            onChange={(tabScale) => onUpdate({ tabScale })}
                        />
                        <SliderRow
                            label="Background opacity"
                            value={config.tabOpacity}
                            min={35}
                            max={100}
                            unit="%"
                            onChange={(tabOpacity) => onUpdate({ tabOpacity })}
                        />
                    </div>
                )}

                {activeTool === 'camera' && (
                    <div className="flex flex-col gap-5">
                        <section className="flex flex-col gap-2">
                            <div className="text-sm font-bold text-[#b4c3ca]">Camera angle</div>
                            <div className="flex flex-col gap-2">
                                {CAMERA_PRESETS.map((cam) => {
                                    const active = config.cameraPreset === cam.id;
                                    return (
                                        <button
                                            key={cam.id}
                                            type="button"
                                            onClick={() => onUpdate({ cameraPreset: cam.id })}
                                            className={`flex items-center justify-between rounded-2xl px-3.5 py-2.5 text-left transition-all ${
                                                active
                                                    ? 'bg-[#00e5c8]/15 shadow-[inset_0_0_0_2px_#00e5c8]'
                                                    : 'bg-[#17202b] hover:bg-[#1d2835]'
                                            }`}
                                        >
                                            <div>
                                                <div className="text-sm font-bold text-[#eef4f6]">{cam.label}</div>
                                                <div className="text-xs text-[#7f939c]">{cam.description}</div>
                                            </div>
                                            {active && <Check className="h-4 w-4 text-[#00e5c8]" />}
                                        </button>
                                    );
                                })}
                            </div>
                        </section>
                        <SliderRow
                            label="Lens FOV"
                            value={config.cameraFov}
                            min={28}
                            max={62}
                            unit="°"
                            onChange={(cameraFov) => onUpdate({ cameraFov })}
                        />
                        <SliderRow
                            label="Ambient drift"
                            value={config.cameraDrift}
                            min={0}
                            max={100}
                            unit="%"
                            onChange={(cameraDrift) => onUpdate({ cameraDrift })}
                        />
                        <ToggleRow
                            label="Follow active notes"
                            subtitle="Subtly pans along the fretboard"
                            checked={config.followNotes}
                            onChange={(followNotes) => onUpdate({ followNotes })}
                        />
                    </div>
                )}

                {activeTool === 'stage' && (
                    <div className="flex flex-col gap-5">
                        <ColorInputRow
                            label="Upper glow color"
                            value={config.stageBgTop}
                            onChange={(stageBgTop) => onUpdate({ stageBgTop })}
                        />
                        <ColorInputRow
                            label="Lower backdrop color"
                            value={config.stageBgBottom}
                            onChange={(stageBgBottom) => onUpdate({ stageBgBottom })}
                        />
                        <ToggleRow
                            label="Studio floor grid"
                            subtitle="Subtle cyan perspective grid lines"
                            checked={config.showGrid}
                            onChange={(showGrid) => onUpdate({ showGrid })}
                        />
                        <SliderRow
                            label="Floor reflection"
                            value={config.floorReflection}
                            min={0}
                            max={100}
                            unit="%"
                            onChange={(floorReflection) => onUpdate({ floorReflection })}
                        />
                        <SliderRow
                            label="Vignette"
                            value={config.vignette}
                            min={0}
                            max={100}
                            unit="%"
                            onChange={(vignette) => onUpdate({ vignette })}
                        />
                    </div>
                )}

                {activeTool === 'lights' && (
                    <div className="flex flex-col gap-5">
                        <div className="flex flex-col gap-2.5 rounded-2xl bg-[#17202b] p-3.5">
                            <ColorInputRow
                                label="Key light"
                                value={config.keyLightColor}
                                onChange={(keyLightColor) => onUpdate({ keyLightColor })}
                            />
                            <SliderRow
                                label="Intensity"
                                value={config.keyLightIntensity}
                                min={0}
                                max={200}
                                unit="%"
                                onChange={(keyLightIntensity) => onUpdate({ keyLightIntensity })}
                            />
                        </div>
                        <div className="flex flex-col gap-2.5 rounded-2xl bg-[#17202b] p-3.5">
                            <ColorInputRow
                                label="Rim light"
                                value={config.rimLightColor}
                                onChange={(rimLightColor) => onUpdate({ rimLightColor })}
                            />
                            <SliderRow
                                label="Intensity"
                                value={config.rimLightIntensity}
                                min={0}
                                max={200}
                                unit="%"
                                onChange={(rimLightIntensity) => onUpdate({ rimLightIntensity })}
                            />
                        </div>
                        <div className="flex flex-col gap-2.5 rounded-2xl bg-[#17202b] p-3.5">
                            <ColorInputRow
                                label="Fill light"
                                value={config.fillLightColor}
                                onChange={(fillLightColor) => onUpdate({ fillLightColor })}
                            />
                            <SliderRow
                                label="Intensity"
                                value={config.fillLightIntensity}
                                min={0}
                                max={200}
                                unit="%"
                                onChange={(fillLightIntensity) => onUpdate({ fillLightIntensity })}
                            />
                        </div>
                    </div>
                )}

                {activeTool === 'sound' && (
                    <div className="flex flex-col gap-5">
                        <section className="flex flex-col gap-2">
                            <div className="text-sm font-bold text-[#b4c3ca]">Guitar tone</div>
                            <div className="flex flex-col gap-2">
                                {TONE_PRESETS.map((tone) => {
                                    const active = config.tone === tone.id;
                                    return (
                                        <button
                                            key={tone.id}
                                            type="button"
                                            onClick={() =>
                                                onUpdate({
                                                    tone: tone.id,
                                                    drive: tone.drive,
                                                    fx: { ...DEFAULT_FX_BY_TONE[tone.id] },
                                                })
                                            }
                                            className={`flex items-center justify-between rounded-2xl px-3.5 py-2.5 text-left transition-all ${
                                                active
                                                    ? 'bg-[#00e5c8]/15 shadow-[inset_0_0_0_2px_#00e5c8]'
                                                    : 'bg-[#17202b] hover:bg-[#1d2835]'
                                            }`}
                                        >
                                            <div>
                                                <div className="text-sm font-bold text-[#eef4f6]">{tone.label}</div>
                                                <div className="text-xs text-[#7f939c]">{tone.description}</div>
                                            </div>
                                            {active && <Check className="h-4 w-4 text-[#00e5c8]" />}
                                        </button>
                                    );
                                })}
                            </div>
                        </section>
                        <button
                            type="button"
                            data-testid="marble-fx-toggle"
                            onClick={onOpenFx}
                            className="flex min-h-[56px] w-full items-center gap-3 rounded-2xl bg-[#17202b] px-3.5 py-2 text-left transition-colors hover:bg-[#1d2835]"
                        >
                            <span className="grid place-items-center text-[#00e5c8]">
                                <SlidersHorizontal className="h-5 w-5" />
                            </span>
                            <span className="flex min-w-0 flex-1 flex-col">
                                <span className="text-[15px] font-bold text-[#eef4f6]">Effects (FX)</span>
                                <span className="truncate text-[13px] font-semibold text-[#7f939c]">
                                    Drive {config.fx.drive}%{config.fx.wah !== 'off' ? ` · Wah ${config.fx.wah}` : ''}
                                    {config.fx.delayTimeMs > 0 ? ` · Delay ${config.fx.delayTimeMs}ms` : ''}
                                </span>
                            </span>
                            <ChevronRight className="h-5 w-5 shrink-0 text-[#b4c3ca]" />
                        </button>
                        <SliderRow
                            label="Amp drive"
                            value={config.fx.drive}
                            min={0}
                            max={100}
                            unit="%"
                            onChange={(drive) => onUpdate({ drive, fx: { ...config.fx, drive } })}
                        />
                        <SliderRow
                            label="Room echo"
                            value={config.reverb}
                            min={0}
                            max={100}
                            unit="%"
                            onChange={(reverb) => onUpdate({ reverb })}
                        />
                        <SliderRow
                            label="Volume"
                            value={config.volume}
                            min={0}
                            max={100}
                            unit="%"
                            onChange={(volume) => onUpdate({ volume })}
                        />
                    </div>
                )}

                {activeTool === 'exports' && (
                    <div className="flex flex-col gap-5">
                        <section className="flex flex-col gap-2">
                            <div className="text-sm font-bold text-[#b4c3ca]">Format</div>
                            <div className="grid grid-cols-2 gap-2">
                                {(['16:9', '9:16'] as const).map((ratio) => (
                                    <button
                                        key={ratio}
                                        type="button"
                                        onClick={() => onUpdate({ aspectRatio: ratio })}
                                        className={`h-11 rounded-xl text-sm font-bold ${
                                            config.aspectRatio === ratio
                                                ? 'bg-[#00e5c8]/15 text-[#eef4f6] shadow-[inset_0_0_0_2px_#00e5c8]'
                                                : 'bg-[#17202b] text-[#b4c3ca] hover:bg-[#1d2835]'
                                        }`}
                                    >
                                        {ratio === '16:9' ? 'Wide (16:9)' : 'Tall (9:16)'}
                                    </button>
                                ))}
                            </div>
                        </section>

                        <section className="flex flex-col gap-2">
                            <div className="text-sm font-bold text-[#b4c3ca]">Resolution & frame rate</div>
                            <div className="grid grid-cols-2 gap-2">
                                {(['720p', '1080p'] as const).map((q) => (
                                    <button
                                        key={q}
                                        type="button"
                                        onClick={() => onUpdate({ exportQuality: q })}
                                        className={`h-10 rounded-xl text-sm font-bold ${
                                            config.exportQuality === q
                                                ? 'bg-[#00e5c8]/15 text-[#eef4f6] shadow-[inset_0_0_0_2px_#00e5c8]'
                                                : 'bg-[#17202b] text-[#b4c3ca]'
                                        }`}
                                    >
                                        {q}
                                    </button>
                                ))}
                                {([30, 60] as const).map((fps) => (
                                    <button
                                        key={fps}
                                        type="button"
                                        onClick={() => onUpdate({ exportFps: fps })}
                                        className={`h-10 rounded-xl text-sm font-bold ${
                                            config.exportFps === fps
                                                ? 'bg-[#00e5c8]/15 text-[#eef4f6] shadow-[inset_0_0_0_2px_#00e5c8]'
                                                : 'bg-[#17202b] text-[#b4c3ca]'
                                        }`}
                                    >
                                        {fps} fps
                                    </button>
                                ))}
                            </div>
                        </section>

                        <ToggleRow
                            label="Corner mark"
                            subtitle="Show Neural Fretboard badge in video"
                            checked={config.showWatermark}
                            onChange={(showWatermark) => onUpdate({ showWatermark })}
                        />

                        <button
                            type="button"
                            disabled={isRecording}
                            onClick={onStartExport}
                            className="flex h-12 items-center justify-center gap-2 rounded-full bg-[#00e5c8] text-base font-extrabold text-[#04050a] shadow-[0_3px_0_#00a892] transition-transform hover:brightness-105 active:translate-y-[2px] disabled:opacity-60"
                        >
                            <Download className="h-5 w-5" />
                            {isRecording ? `Recording… ${Math.round(recordingProgress)}%` : 'Export WebM video'}
                        </button>
                        <p className="text-xs leading-relaxed text-[#7f939c]">
                            Records the live 3D guitar canvas with synthesized Web Audio directly in your browser and
                            downloads a playable WebM file.
                        </p>
                    </div>
                )}
            </div>

            {/* Footer: Save current look */}
            {activeTool === 'looks' && (
                <div className="shrink-0 border-t border-white/[0.08] bg-[#0f1620] px-5 py-3">
                    <form onSubmit={(e) => void handleSaveLook(e)} className="flex flex-col gap-1.5">
                        <div className="flex gap-2">
                            <input
                                type="text"
                                value={lookName}
                                onChange={(e) => setLookName(e.target.value)}
                                placeholder="Name this look…"
                                maxLength={80}
                                className="h-10 min-w-0 flex-1 rounded-full bg-[#17202b] px-3.5 text-sm text-[#eef4f6] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.08)] placeholder:text-[#7f939c] focus:shadow-[inset_0_0_0_2px_#00e5c8] focus:outline-none"
                            />
                            <button
                                type="submit"
                                disabled={!lookName.trim() || savingLook}
                                className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-[#00e5c8] px-4 text-sm font-extrabold text-[#04050a] disabled:opacity-40"
                            >
                                <Save className="h-4 w-4" />
                                Save
                            </button>
                        </div>
                        {saveMsg && <span className="text-xs font-semibold text-[#00e5c8]">{saveMsg}</span>}
                    </form>
                </div>
            )}
        </aside>
    );
}

function AccordionSection({
    title,
    summary,
    open,
    onToggle,
    children,
}: {
    title: string;
    summary: string;
    open: boolean;
    onToggle: () => void;
    children: ReactNode;
}) {
    return (
        <div data-sec={title} className="overflow-hidden rounded-2xl bg-[#17202b]">
            <button
                type="button"
                aria-expanded={open}
                onClick={onToggle}
                className="flex min-h-[48px] w-full items-center gap-2 px-3.5 py-2.5 text-left transition-colors hover:bg-[#1d2835]"
            >
                <span className="flex-1 truncate text-sm font-bold text-[#eef4f6]">{title}</span>
                <span className="text-xs font-semibold text-[#7f939c]">{summary}</span>
                <ChevronDown
                    className={`h-4 w-4 shrink-0 text-[#b4c3ca] transition-transform ${open ? 'rotate-180' : ''}`}
                />
            </button>
            {open && <div className="flex flex-col gap-3 border-t border-white/[0.06] px-3.5 py-3">{children}</div>}
        </div>
    );
}

function ResettableSliderRow({
    label,
    value,
    defaultValue,
    min,
    max,
    unit,
    onChange,
}: {
    label: string;
    value: number;
    defaultValue: number;
    min: number;
    max: number;
    unit: string;
    onChange: (value: number) => void;
}) {
    const changed = value !== defaultValue;
    return (
        <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between text-sm">
                <div className="flex items-center gap-1.5">
                    <span className="font-semibold text-[#eef4f6]">{label}</span>
                    {changed && (
                        <button
                            type="button"
                            onClick={() => onChange(defaultValue)}
                            title={`Reset ${label} to ${defaultValue}${unit}`}
                            aria-label={`Reset ${label}`}
                            className="h-2 w-2 rounded-full bg-[#00e5c8] shadow-[0_0_6px_#00e5c8]"
                        />
                    )}
                </div>
                <span className="font-mono text-xs font-bold text-[#b4c3ca] tabular-nums">
                    {value}
                    {unit}
                </span>
            </div>
            <input
                type="range"
                min={min}
                max={max}
                value={value}
                onChange={(e) => onChange(Number(e.target.value))}
                className="nf-range w-full"
            />
        </div>
    );
}

function SliderRow({
    label,
    value,
    min,
    max,
    unit,
    onChange,
}: {
    label: string;
    value: number;
    min: number;
    max: number;
    unit: string;
    onChange: (value: number) => void;
}) {
    return (
        <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between text-sm">
                <span className="font-semibold text-[#eef4f6]">{label}</span>
                <span className="font-mono text-xs font-bold text-[#b4c3ca] tabular-nums">
                    {value}
                    {unit}
                </span>
            </div>
            <input
                type="range"
                min={min}
                max={max}
                value={value}
                onChange={(e) => onChange(Number(e.target.value))}
                className="nf-range w-full"
            />
        </div>
    );
}

function ToggleRow({
    label,
    subtitle,
    checked,
    onChange,
}: {
    label: string;
    subtitle: string;
    checked: boolean;
    onChange: (checked: boolean) => void;
}) {
    return (
        <button
            type="button"
            role="switch"
            aria-checked={checked}
            onClick={() => onChange(!checked)}
            className="flex items-center justify-between gap-3 rounded-2xl bg-[#17202b] px-3.5 py-3 text-left transition-colors hover:bg-[#1d2835]"
        >
            <div className="min-w-0">
                <div className="text-sm font-bold text-[#eef4f6]">{label}</div>
                <div className="text-xs text-[#7f939c]">{subtitle}</div>
            </div>
            <span
                className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
                    checked ? 'bg-[#00e5c8]' : 'bg-[#212c38]'
                }`}
            >
                <span
                    className={`absolute top-1 left-1 h-4 w-4 rounded-full transition-transform ${
                        checked ? 'translate-x-5 bg-[#04050a]' : 'bg-[#7f939c]'
                    }`}
                />
            </span>
        </button>
    );
}

function SwatchRow({
    label,
    swatches,
    value,
    onChange,
}: {
    label: string;
    swatches: Array<{ name: string; color: string }>;
    value: string;
    onChange: (color: string) => void;
}) {
    return (
        <section className="flex flex-col gap-2">
            <div className="text-sm font-bold text-[#b4c3ca]">{label}</div>
            <div className="flex flex-wrap items-center gap-2.5">
                {swatches.map((sw) => {
                    const active = value.toLowerCase() === sw.color.toLowerCase();
                    return (
                        <button
                            key={sw.color}
                            type="button"
                            title={sw.name}
                            onClick={() => onChange(sw.color)}
                            className={`h-8 w-8 rounded-full shadow-[inset_0_0_0_2px_rgba(255,255,255,0.16)] transition-transform active:scale-90 ${
                                active ? 'ring-2 ring-[#00e5c8] ring-offset-2 ring-offset-[#0f1620]' : ''
                            }`}
                            style={{ backgroundColor: sw.color }}
                        />
                    );
                })}
                <label className="relative flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-dashed border-white/25 bg-[#17202b] text-xs font-bold text-[#b4c3ca]">
                    +
                    <input
                        type="color"
                        value={value}
                        onChange={(e) => onChange(e.target.value)}
                        className="absolute inset-0 cursor-pointer opacity-0"
                        aria-label={`Custom ${label}`}
                    />
                </label>
            </div>
        </section>
    );
}

function ColorInputRow({
    label,
    value,
    onChange,
}: {
    label: string;
    value: string;
    onChange: (value: string) => void;
}) {
    return (
        <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-[#eef4f6]">{label}</span>
            <label className="flex cursor-pointer items-center gap-2 rounded-full bg-[#0f1620] px-2.5 py-1 text-xs font-mono font-bold text-[#b4c3ca]">
                <span className="h-4 w-4 rounded-full border border-white/20" style={{ backgroundColor: value }} />
                {value.toUpperCase()}
                <input type="color" value={value} onChange={(e) => onChange(e.target.value)} className="sr-only" />
            </label>
        </div>
    );
}
