import {
    AudioWaveform,
    Footprints,
    Guitar,
    Hand,
    Infinity as InfinityIcon,
    MousePointer2,
    Power,
    Repeat2,
    RotateCcw,
    Speaker,
    Volume2,
    Waves,
    X,
    Zap,
} from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';

import { BrandLogo } from './BrandLogo';
import { DEFAULT_FX_BY_TONE, TONE_PRESETS } from './presets';
import type { GuitarFxConfig, ToneId, WahMode } from './types';

interface GuitarFxModalProps {
    open: boolean;
    tone: ToneId;
    fx: GuitarFxConfig;
    onUpdateFx: (patch: Partial<GuitarFxConfig>) => void;
    onResetFx: () => void;
    onClose: () => void;
}

type SectionId = 'amp' | 'noise' | 'feel' | 'wah' | 'space';

const START_ANGLE = -225; // degrees (bottom-left)
const END_ANGLE = 45; // degrees (bottom-right)
const SWEEP = END_ANGLE - START_ANGLE; // 270 deg

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number): [number, number] {
    const rad = (angleDeg * Math.PI) / 180;
    return [cx + r * Math.cos(rad), cy + r * Math.sin(rad)];
}

function describeArc(cx: number, cy: number, r: number, startDeg: number, endDeg: number): string {
    const clampedEnd = Math.max(startDeg + 0.01, endDeg);
    const [sx, sy] = polarToCartesian(cx, cy, r, startDeg);
    const [ex, ey] = polarToCartesian(cx, cy, r, clampedEnd);
    const largeArc = clampedEnd - startDeg > 180 ? 1 : 0;
    return `M ${sx.toFixed(2)} ${sy.toFixed(2)} A ${r} ${r} 0 ${largeArc} 1 ${ex.toFixed(2)} ${ey.toFixed(2)}`;
}

const TICK_ANGLES = Array.from({ length: 11 }, (_, i) => START_ANGLE + (SWEEP * i) / 10);

function FxKnob({
    label,
    value,
    defaultValue,
    min,
    max,
    step = 1,
    format,
    hint,
    size = 56,
    bipolar = false,
    onChange,
    onFocusHint,
}: {
    label: string;
    value: number;
    defaultValue: number;
    min: number;
    max: number;
    step?: number;
    format: (v: number) => string;
    hint: string;
    size?: number;
    bipolar?: boolean;
    onChange: (value: number) => void;
    onFocusHint: (text: string) => void;
}) {
    const gradId = useId();
    const [dragging, setDragging] = useState(false);
    const dragRef = useRef<{ y: number; startVal: number } | null>(null);

    const ratio = Math.max(0, Math.min(1, (value - min) / Math.max(0.0001, max - min)));
    const angle = START_ANGLE + ratio * SWEEP;
    const midAngle = START_ANGLE + 0.5 * SWEEP;
    const changed = Math.abs(value - defaultValue) > step * 0.1;

    const arcStart = bipolar ? Math.min(midAngle, angle) : START_ANGLE;
    const arcEnd = bipolar ? Math.max(midAngle, angle) : angle;
    const hasArc = arcEnd - arcStart > 1.2;

    const [p1x, p1y] = polarToCartesian(50, 50, 12, angle);
    const [p2x, p2y] = polarToCartesian(50, 50, 26, angle);

    const clampStep = (raw: number) => {
        const clamped = Math.max(min, Math.min(max, raw));
        const snapped = Math.round((clamped - min) / step) * step + min;
        return Number(Math.max(min, Math.min(max, snapped)).toFixed(3));
    };

    const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
        if (e.button !== 0) return;
        e.preventDefault();
        setDragging(true);
        dragRef.current = { y: e.clientY, startVal: value };
        e.currentTarget.setPointerCapture(e.pointerId);
        onFocusHint(hint);
    };

    const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
        if (!dragRef.current) return;
        const dy = dragRef.current.y - e.clientY;
        const sensitivity = e.shiftKey ? 520 : 140;
        const next = clampStep(dragRef.current.startVal + (dy / sensitivity) * (max - min));
        if (next !== value) onChange(next);
    };

    const handlePointerUp = () => {
        setDragging(false);
        dragRef.current = null;
    };

    const handleDoubleClick = () => {
        onChange(defaultValue);
        onFocusHint(hint);
    };

    return (
        <div className="flex min-w-0 flex-col items-center gap-1.5 p-0.5" onMouseEnter={() => onFocusHint(hint)}>
            <button
                type="button"
                tabIndex={-1}
                onClick={handleDoubleClick}
                title={`${hint}\n\nDouble-click to reset.`}
                className="max-w-full truncate font-mono text-[10.5px] font-bold tracking-[0.12em] text-[#a8c6d2] uppercase hover:text-[#eef4f6]"
            >
                {label}
            </button>

            <div
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                onDoubleClick={handleDoubleClick}
                style={{ width: size, height: size }}
                className={`relative cursor-ns-resize touch-none rounded-full select-none ${
                    dragging ? 'ring-2 ring-[#00e5c8]/60 ring-offset-2 ring-offset-[#0a1620]' : ''
                }`}
            >
                <svg viewBox="0 0 100 100" aria-hidden="true" className="block h-full w-full overflow-visible">
                    <defs>
                        <radialGradient id={gradId} cx="50%" cy="35%" r="70%">
                            <stop offset="0%" stopColor="#1a3142" />
                            <stop offset="100%" stopColor="#0a1621" />
                        </radialGradient>
                    </defs>

                    {TICK_ANGLES.map((ta) => {
                        const [ix, iy] = polarToCartesian(50, 50, 44.5, ta);
                        const [ox, oy] = polarToCartesian(50, 50, 49, ta);
                        return (
                            <line
                                key={ta}
                                x1={ix}
                                y1={iy}
                                x2={ox}
                                y2={oy}
                                stroke="#284453"
                                strokeWidth="1.6"
                                strokeLinecap="round"
                            />
                        );
                    })}

                    <path
                        d={describeArc(50, 50, 40, START_ANGLE, END_ANGLE)}
                        stroke="#17303d"
                        strokeWidth="5.5"
                        fill="none"
                        strokeLinecap="round"
                    />

                    {hasArc && (
                        <path
                            d={describeArc(50, 50, 40, arcStart, arcEnd)}
                            stroke="#00e5c8"
                            strokeWidth="5.5"
                            fill="none"
                            strokeLinecap="round"
                            style={{ filter: 'drop-shadow(0 0 4px rgba(0,229,200,0.55))' }}
                        />
                    )}

                    <circle
                        cx="50"
                        cy="50"
                        r="31"
                        fill={`url(#${gradId})`}
                        stroke={dragging ? '#00e5c8' : '#22394a'}
                        strokeWidth="1.3"
                    />
                    <circle cx="50" cy="50" r="26.5" fill="none" stroke="#0e1f2b" strokeWidth="1" />
                    <line
                        x1={p1x}
                        y1={p1y}
                        x2={p2x}
                        y2={p2y}
                        stroke="#e8f4f8"
                        strokeWidth="3.4"
                        strokeLinecap="round"
                    />
                </svg>
                <input
                    type="range"
                    min={min}
                    max={max}
                    step={step}
                    value={value}
                    aria-label={label}
                    aria-valuetext={format(value)}
                    onFocus={() => onFocusHint(hint)}
                    onChange={(e) => onChange(Number(e.target.value))}
                    className="pointer-events-none absolute inset-0 m-0 h-full w-full opacity-0"
                />
            </div>

            <output
                className={`min-w-[54px] rounded-[7px] border px-1.5 py-1 text-center font-mono text-[11px] leading-none tabular-nums transition-colors ${
                    changed
                        ? 'border-[#00e5c8]/40 bg-[#07111a] text-[#00e5c8]'
                        : 'border-[#1a2e3d] bg-[#07111a] text-[#e8f4f8]'
                }`}
            >
                {format(value)}
            </output>
        </div>
    );
}

const WAH_MODES: WahMode[] = ['off', 'tab', 'auto'];
const DEFAULT_HINT = 'Drag a knob up or down. Hold Shift for fine steps, double-click to reset, or use the arrow keys.';

function formatSignedDb(v: number): string {
    return `${v > 0 ? '+' : ''}${v.toFixed(1)}dB`;
}

function formatDb(v: number): string {
    return `${v > 0 ? '+' : ''}${Math.round(v)}dB`;
}

export function GuitarFxModal({ open, tone, fx, onUpdateFx, onResetFx, onClose }: GuitarFxModalProps) {
    const [hint, setHint] = useState(DEFAULT_HINT);
    const [flashSec, setFlashSec] = useState<SectionId | null>(null);
    const sectionRefs = useRef<Partial<Record<SectionId, HTMLElement | null>>>({});

    useEffect(() => {
        if (!open) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                e.stopPropagation();
                onClose();
            }
        };
        window.addEventListener('keydown', onKey, true);
        return () => window.removeEventListener('keydown', onKey, true);
    }, [open, onClose]);

    if (!open) return null;

    const defaults = DEFAULT_FX_BY_TONE[tone];
    const toneMeta = TONE_PRESETS.find((t) => t.id === tone) ?? TONE_PRESETS[0];

    const isDirty = (Object.keys(defaults) as Array<keyof GuitarFxConfig>).some((key) => fx[key] !== defaults[key]);

    const jumpTo = (sec: SectionId) => {
        const el = sectionRefs.current[sec];
        if (el) {
            el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
        setFlashSec(sec);
        window.setTimeout(() => {
            setFlashSec((curr) => (curr === sec ? null : curr));
        }, 900);
    };

    const wahIndex = WAH_MODES.indexOf(fx.wah);
    const cardFlash = (sec: SectionId) =>
        flashSec === sec ? 'ring-1 ring-[#00e5c8] shadow-[0_0_24px_rgba(0,229,200,0.32)]' : '';

    const chainNodes: Array<{
        id: SectionId | 'in' | 'out';
        label: string;
        sub: string;
        active: boolean;
        icon: typeof Guitar;
        circle?: boolean;
    }> = [
        { id: 'in', label: 'Guitar', sub: 'Playing', active: true, icon: Guitar, circle: true },
        {
            id: 'feel',
            label: 'Sustain',
            sub: fx.sustain > 0 ? `${fx.sustain}%` : 'Off',
            active: fx.sustain > 0,
            icon: InfinityIcon,
        },
        {
            id: 'wah',
            label: 'Wah',
            sub: fx.wah === 'off' ? 'Off' : fx.wah.toUpperCase(),
            active: fx.wah !== 'off',
            icon: Footprints,
        },
        {
            id: 'amp',
            label: 'Amp',
            sub: fx.drive > 0 ? `Drive ${fx.drive}%` : 'Clean',
            active: fx.drive > 0,
            icon: Zap,
        },
        {
            id: 'amp',
            label: 'Cab',
            sub: fx.cabinet ? 'On' : 'Off',
            active: fx.cabinet,
            icon: Speaker,
        },
        {
            id: 'space',
            label: 'Room',
            sub: `${fx.roomSeconds.toFixed(1)} s`,
            active: fx.roomSeconds > 0.3,
            icon: Waves,
        },
        {
            id: 'space',
            label: 'Delay',
            sub: fx.delayTimeMs > 0 ? `${fx.delayTimeMs} ms` : 'Off',
            active: fx.delayTimeMs > 0,
            icon: Repeat2,
        },
        { id: 'out', label: 'Out', sub: 'Speakers', active: true, icon: Volume2, circle: true },
    ];

    return (
        <div
            data-nf-fx-modal="true"
            className="fixed inset-0 z-[4000] flex items-center justify-center bg-[#020408]/75 p-3 backdrop-blur-[6px]"
            onClick={onClose}
        >
            <div
                role="dialog"
                aria-modal="true"
                aria-label="Guitar FX"
                onClick={(e) => e.stopPropagation()}
                className="flex max-h-[calc(100dvh-24px)] w-full max-w-[1040px] flex-col overflow-hidden rounded-[14px] border border-[#00e5c8]/20 bg-[#0d1b26] font-mono shadow-[0_24px_70px_rgba(0,0,0,0.75)]"
            >
                {/* Header */}
                <div className="flex shrink-0 items-center gap-2.5 border-b border-[#1a2e3d] px-4 py-3">
                    <BrandLogo size={24} showWordmark={false} />
                    <span className="hidden h-[18px] w-px bg-[#1a2e3d] sm:inline-block" />
                    <span className="text-[13px] font-bold tracking-[0.12em] text-[#e8f4f8] uppercase">Guitar FX</span>
                    <span className="rounded-full border border-[#00e5c8]/30 bg-[#00e5c8]/8 px-2.5 py-1 text-[10px] font-bold tracking-[0.12em] text-[#00e5c8] uppercase">
                        {toneMeta.label}
                    </span>
                    <span className="flex-1" />
                    <button
                        type="button"
                        disabled={!isDirty}
                        onClick={onResetFx}
                        title="Back to this sound's starting point"
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#1a2e3d] px-3 text-[10px] font-bold tracking-[0.12em] text-[#a8c6d2] uppercase transition-colors hover:border-[#00e5c8]/40 hover:text-[#eef4f6] disabled:cursor-default disabled:text-[#548a9c] disabled:hover:border-[#1a2e3d]"
                    >
                        <RotateCcw className="h-3 w-3" />
                        <span className="hidden sm:inline">Reset</span>
                    </button>
                    <button
                        type="button"
                        aria-label="Close"
                        onClick={onClose}
                        className="grid h-8 w-8 place-items-center rounded-lg border border-[#1a2e3d] text-[#a8c6d2] hover:border-[#00e5c8]/40 hover:text-[#eef4f6]"
                    >
                        <X className="h-3.5 w-3.5" />
                    </button>
                </div>

                {/* Body */}
                <div className="nf-scroll flex-1 overflow-y-auto p-3.5">
                    {/* Signal Chain */}
                    <nav aria-label="Signal chain" className="overflow-x-auto px-1 pt-0.5 pb-2">
                        <ol className="flex min-w-max items-start">
                            {chainNodes.map((node, idx) => {
                                const Icon = node.icon;
                                const clickable = node.id !== 'in' && node.id !== 'out';
                                const isLast = idx === chainNodes.length - 1;
                                const nextActive = !isLast && chainNodes[idx + 1].active;
                                return (
                                    <li key={`${node.label}-${idx}`} className="flex flex-1 items-start">
                                        <button
                                            type="button"
                                            disabled={!clickable}
                                            onClick={() => clickable && jumpTo(node.id as SectionId)}
                                            className={`flex w-[74px] shrink-0 flex-col items-center gap-1 ${
                                                clickable ? 'cursor-pointer' : 'cursor-default'
                                            }`}
                                        >
                                            <span
                                                className={`grid place-items-center border transition-all ${
                                                    node.circle
                                                        ? 'mt-1 h-[30px] w-[30px] rounded-full'
                                                        : 'h-[38px] w-[38px] rounded-[10px]'
                                                } ${
                                                    node.active
                                                        ? 'border-[#00e5c8]/55 bg-[#00e5c8]/10 text-[#00e5c8]'
                                                        : 'border-[#1a2e3d] bg-[#0a1620] text-[#548a9c]'
                                                } ${
                                                    node.active && !node.circle
                                                        ? 'shadow-[0_0_14px_rgba(0,229,200,0.26)]'
                                                        : ''
                                                }`}
                                            >
                                                <Icon className={node.circle ? 'h-3.5 w-3.5' : 'h-4 w-4'} />
                                            </span>
                                            <span
                                                className={`text-[10px] font-bold tracking-[0.12em] uppercase ${
                                                    node.active ? 'text-[#e8f4f8]' : 'text-[#a8c6d2]'
                                                }`}
                                            >
                                                {node.label}
                                            </span>
                                            <span
                                                className={`text-[10px] whitespace-nowrap ${
                                                    node.active ? 'text-[#00e5c8]' : 'text-[#548a9c]'
                                                }`}
                                            >
                                                {node.sub}
                                            </span>
                                        </button>
                                        {!isLast && (
                                            <span
                                                aria-hidden="true"
                                                className="mt-[18px] h-[2px] min-w-[12px] flex-1 rounded-full"
                                                style={{
                                                    background: `linear-gradient(90deg, ${
                                                        node.active ? 'rgba(0,229,200,0.6)' : 'rgba(0,229,200,0.2)'
                                                    }, ${nextActive ? 'rgba(0,229,200,0.6)' : 'rgba(0,229,200,0.2)'})`,
                                                }}
                                            />
                                        )}
                                    </li>
                                );
                            })}
                        </ol>
                    </nav>

                    {/* AMP Section */}
                    <section
                        ref={(el) => {
                            sectionRefs.current.amp = el;
                        }}
                        className={`mt-2.5 overflow-hidden rounded-xl border border-[#1a2e3d] bg-[#0a1620] transition-shadow ${cardFlash('amp')}`}
                    >
                        <div
                            className="flex items-center gap-3 border-b border-[#1a2e3d] px-3.5 py-2.5"
                            style={{
                                backgroundColor: '#07111a',
                                backgroundImage: 'radial-gradient(circle, #15303f 1px, transparent 1.6px)',
                                backgroundSize: '7px 7px',
                            }}
                        >
                            <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-[#00e5c8]/20 bg-[#00e5c8]/8 text-[#00e5c8]">
                                <Zap className="h-3.5 w-3.5" />
                            </span>
                            <div className="min-w-0 flex-1">
                                <div className="text-[13px] font-bold tracking-[0.12em] text-[#e8f4f8] uppercase">
                                    Amp
                                </div>
                                <div className="truncate font-sans text-[11px] text-[#a8c6d2]">
                                    Gain stage, tone stack and speaker
                                </div>
                            </div>
                            <span
                                className={`rounded-full border px-2.5 py-1 text-[10px] font-bold tracking-[0.12em] uppercase ${
                                    fx.drive > 0
                                        ? 'border-[#00e5c8]/40 text-[#00e5c8]'
                                        : 'border-[#1a2e3d] text-[#7f939c]'
                                }`}
                            >
                                {fx.drive > 0 ? 'Driven' : 'Bypass'}
                            </span>
                        </div>

                        <div className="p-3">
                            <div className="grid gap-3.5 lg:grid-cols-2 lg:gap-0">
                                {/* Tone Stack */}
                                <div className="grid grid-cols-4 gap-2">
                                    <FxKnob
                                        label="Drive"
                                        size={62}
                                        value={fx.drive}
                                        defaultValue={defaults.drive}
                                        min={0}
                                        max={100}
                                        step={1}
                                        format={(v) => `${Math.round(v)}%`}
                                        hint="How hard the amp is pushed. 0 is a true bypass, not a quiet amp."
                                        onChange={(drive) => onUpdateFx({ drive })}
                                        onFocusHint={setHint}
                                    />
                                    <FxKnob
                                        label="Bass"
                                        size={62}
                                        bipolar
                                        value={fx.bass}
                                        defaultValue={defaults.bass}
                                        min={-8}
                                        max={8}
                                        step={0.5}
                                        format={formatSignedDb}
                                        hint="Low punch around 110 Hz. This is the weight behind a power chord."
                                        onChange={(bass) => onUpdateFx({ bass })}
                                        onFocusHint={setHint}
                                    />
                                    <FxKnob
                                        label="Mid"
                                        size={62}
                                        bipolar
                                        value={fx.mid}
                                        defaultValue={defaults.mid}
                                        min={-8}
                                        max={8}
                                        step={0.5}
                                        format={formatSignedDb}
                                        hint="Around 700 Hz. Scooping hard sounds heavy on a chord and makes lead lines vanish."
                                        onChange={(mid) => onUpdateFx({ mid })}
                                        onFocusHint={setHint}
                                    />
                                    <FxKnob
                                        label="Treble"
                                        size={62}
                                        bipolar
                                        value={fx.treble}
                                        defaultValue={defaults.treble}
                                        min={-8}
                                        max={8}
                                        step={0.5}
                                        format={formatSignedDb}
                                        hint="Around 2.8 kHz. Pick attack and air."
                                        onChange={(treble) => onUpdateFx({ treble })}
                                        onFocusHint={setHint}
                                    />
                                </div>

                                {/* Pre-dist & Cab */}
                                <div className="grid grid-cols-4 gap-2 border-t border-[#1a2e3d] pt-3.5 lg:ml-3.5 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-3.5">
                                    <FxKnob
                                        label="Tight"
                                        size={62}
                                        value={fx.tight}
                                        defaultValue={defaults.tight}
                                        min={60}
                                        max={260}
                                        step={5}
                                        format={(v) => `${Math.round(v)}Hz`}
                                        hint="Cuts lows BEFORE the distortion. Higher is tighter; low notes stop turning to mush."
                                        onChange={(tight) => onUpdateFx({ tight })}
                                        onFocusHint={setHint}
                                    />
                                    <FxKnob
                                        label="Bite"
                                        size={62}
                                        value={fx.bite}
                                        defaultValue={defaults.bite}
                                        min={0}
                                        max={12}
                                        step={0.5}
                                        format={(v) => `+${v.toFixed(1)}dB`}
                                        hint="Moves where the amp distorts without changing the overall tone. More bite is more aggressive, less is smoother."
                                        onChange={(bite) => onUpdateFx({ bite })}
                                        onFocusHint={setHint}
                                    />
                                    <FxKnob
                                        label="Sag"
                                        size={62}
                                        value={fx.sag}
                                        defaultValue={defaults.sag}
                                        min={-30}
                                        max={-6}
                                        step={1}
                                        format={(v) => `${Math.round(v)}dB`}
                                        hint="How much the amp gives under the pick. Lower values duck harder and bloom after the attack."
                                        onChange={(sag) => onUpdateFx({ sag })}
                                        onFocusHint={setHint}
                                    />
                                    <div
                                        className="flex min-w-0 flex-col items-center gap-1.5 p-0.5"
                                        onMouseEnter={() =>
                                            setHint(
                                                'Off is the raw amp with no speaker. Fizzy on its own, useful under something else.',
                                            )
                                        }
                                    >
                                        <span className="font-mono text-[10.5px] font-bold tracking-[0.12em] text-[#a8c6d2] uppercase">
                                            Cabinet
                                        </span>
                                        <div className="grid h-[62px] w-[62px] place-items-center">
                                            <button
                                                type="button"
                                                role="switch"
                                                aria-checked={fx.cabinet}
                                                aria-label="Cabinet"
                                                onClick={() => onUpdateFx({ cabinet: !fx.cabinet })}
                                                className={`grid h-[44px] w-[44px] place-items-center rounded-full border-[1.5px] transition-all active:scale-95 ${
                                                    fx.cabinet
                                                        ? 'border-[#00e5c8] bg-[#00e5c8]/12 text-[#00e5c8] shadow-[0_0_14px_rgba(0,229,200,0.35)]'
                                                        : 'border-[#1a2e3d] bg-[#07111a] text-[#548a9c]'
                                                }`}
                                            >
                                                <Power className="h-[18px] w-[18px]" />
                                            </button>
                                        </div>
                                        <output
                                            className={`min-w-[54px] rounded-[7px] border px-1.5 py-1 text-center font-mono text-[11px] leading-none ${
                                                fx.cabinet !== defaults.cabinet
                                                    ? 'border-[#00e5c8]/40 bg-[#07111a] text-[#00e5c8]'
                                                    : 'border-[#1a2e3d] bg-[#07111a] text-[#e8f4f8]'
                                            }`}
                                        >
                                            {fx.cabinet ? 'ON' : 'OFF'}
                                        </output>
                                    </div>
                                </div>
                            </div>

                            {/* Studio double-track sub-row */}
                            <div className="mt-3 flex items-center gap-3.5 border-t border-[#1a2e3d] pt-3">
                                <div className="w-24 shrink-0">
                                    <FxKnob
                                        label="Studio"
                                        size={54}
                                        value={fx.studio}
                                        defaultValue={defaults.studio}
                                        min={0}
                                        max={100}
                                        step={5}
                                        format={(v) => `${Math.round(v)}%`}
                                        hint="Mixes in a wider double-tracked studio layer with subtle detuning and cab warmth."
                                        onChange={(studio) => onUpdateFx({ studio })}
                                        onFocusHint={setHint}
                                    />
                                </div>
                                <p className="m-0 font-sans text-xs leading-relaxed text-[#a8c6d2]">
                                    <span className="font-semibold text-[#e8f4f8]">Studio tone.</span> Blends in a wider
                                    double-tracked 4x12 take. Turn it up to thicken chords and leads; 100% is the full
                                    studio blend.
                                </p>
                            </div>
                        </div>
                    </section>

                    {/* 4 Effect Cards */}
                    <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                        {/* Noises */}
                        <section
                            ref={(el) => {
                                sectionRefs.current.noise = el;
                            }}
                            className={`rounded-xl border border-[#1a2e3d] bg-[#0a1620] p-3 transition-shadow ${cardFlash('noise')}`}
                        >
                            <CardHead icon={AudioWaveform} title="Noises" sub="Sounds besides the notes" />
                            <div className="mt-2.5 grid grid-cols-2 gap-x-2 gap-y-2 border-t border-[#1a2e3d] pt-2.5">
                                <FxKnob
                                    label="Pick noise"
                                    size={46}
                                    value={fx.pickNoise}
                                    defaultValue={defaults.pickNoise}
                                    min={-18}
                                    max={12}
                                    step={1}
                                    format={formatDb}
                                    hint="The pick or fingertip hitting the string, layered under every attack."
                                    onChange={(pickNoise) => onUpdateFx({ pickNoise })}
                                    onFocusHint={setHint}
                                />
                                <FxKnob
                                    label="Finger off"
                                    size={46}
                                    value={fx.fingerOff}
                                    defaultValue={defaults.fingerOff}
                                    min={-18}
                                    max={12}
                                    step={1}
                                    format={formatDb}
                                    hint="The string being let go of when a note ends."
                                    onChange={(fingerOff) => onUpdateFx({ fingerOff })}
                                    onFocusHint={setHint}
                                />
                                <FxKnob
                                    label="Slide squeak"
                                    size={46}
                                    value={fx.slideSqueak}
                                    defaultValue={defaults.slideSqueak}
                                    min={-18}
                                    max={12}
                                    step={1}
                                    format={formatDb}
                                    hint="Fingers sliding along the wound strings on the way to the next position."
                                    onChange={(slideSqueak) => onUpdateFx({ slideSqueak })}
                                    onFocusHint={setHint}
                                />
                                <FxKnob
                                    label="Squeak from"
                                    size={46}
                                    value={fx.squeakFrom}
                                    defaultValue={defaults.squeakFrom}
                                    min={1}
                                    max={8}
                                    step={1}
                                    format={(v) => `${Math.round(v)} frets`}
                                    hint="How far the hand must move before it squeaks."
                                    onChange={(squeakFrom) => onUpdateFx({ squeakFrom })}
                                    onFocusHint={setHint}
                                />
                            </div>
                        </section>

                        {/* Feel */}
                        <section
                            ref={(el) => {
                                sectionRefs.current.feel = el;
                            }}
                            className={`rounded-xl border border-[#1a2e3d] bg-[#0a1620] p-3 transition-shadow ${cardFlash('feel')}`}
                        >
                            <CardHead icon={Hand} title="Feel" sub="How notes are played and ring" />
                            <div className="mt-2.5 grid grid-cols-2 gap-x-2 gap-y-2 border-t border-[#1a2e3d] pt-2.5">
                                <FxKnob
                                    label="Humanize"
                                    size={46}
                                    value={fx.humanize}
                                    defaultValue={defaults.humanize}
                                    min={0}
                                    max={200}
                                    step={5}
                                    format={(v) => `${Math.round(v)}%`}
                                    hint="Tuning, timing and level wobble per note. 0 is a machine gun on repeats."
                                    onChange={(humanize) => onUpdateFx({ humanize })}
                                    onFocusHint={setHint}
                                />
                                <FxKnob
                                    label="Separation"
                                    size={46}
                                    value={fx.separation}
                                    defaultValue={defaults.separation}
                                    min={-20}
                                    max={80}
                                    step={2}
                                    format={(v) => `${Math.round(v)} ms`}
                                    hint="Extra silence before the next note on the same string. More reads as picking, less as legato."
                                    onChange={(separation) => onUpdateFx({ separation })}
                                    onFocusHint={setHint}
                                />
                                <FxKnob
                                    label="Decay"
                                    size={46}
                                    value={fx.decay}
                                    defaultValue={defaults.decay}
                                    min={25}
                                    max={400}
                                    step={5}
                                    format={(v) => `${Math.round(v)}%`}
                                    hint="How long a note rings before the string is damped. 100% is as written."
                                    onChange={(decay) => onUpdateFx({ decay })}
                                    onFocusHint={setHint}
                                />
                                <FxKnob
                                    label="Sustain"
                                    size={46}
                                    value={fx.sustain}
                                    defaultValue={defaults.sustain}
                                    min={0}
                                    max={100}
                                    step={5}
                                    format={(v) => `${Math.round(v)}%`}
                                    hint="A compressor pedal before the amp: holds back the pick and lifts the fading tail."
                                    onChange={(sustain) => onUpdateFx({ sustain })}
                                    onFocusHint={setHint}
                                />
                            </div>
                        </section>

                        {/* Wah */}
                        <section
                            ref={(el) => {
                                sectionRefs.current.wah = el;
                            }}
                            className={`rounded-xl border border-[#1a2e3d] bg-[#0a1620] p-3 transition-shadow ${cardFlash('wah')}`}
                        >
                            <CardHead icon={Footprints} title="Wah" sub="The pedal in front of the amp" />
                            <div className="mt-2.5 flex flex-col items-center gap-3 border-t border-[#1a2e3d] pt-3">
                                <FxKnob
                                    label="Wah"
                                    size={54}
                                    value={wahIndex}
                                    defaultValue={WAH_MODES.indexOf(defaults.wah)}
                                    min={0}
                                    max={2}
                                    step={1}
                                    format={(v) => WAH_MODES[Math.round(v)].toUpperCase()}
                                    hint="TAB triggers the wah on bends, slides and accents. AUTO gives every note a funk quack."
                                    onChange={(idx) => onUpdateFx({ wah: WAH_MODES[Math.round(idx)] })}
                                    onFocusHint={setHint}
                                />
                                <div className="grid w-full grid-cols-3 gap-1">
                                    {WAH_MODES.map((m) => (
                                        <button
                                            key={m}
                                            type="button"
                                            onClick={() => onUpdateFx({ wah: m })}
                                            className={`h-8 rounded-lg text-[10px] font-bold tracking-wider uppercase transition-colors ${
                                                fx.wah === m
                                                    ? 'bg-[#00e5c8] text-[#04050a]'
                                                    : 'bg-[#17202b] text-[#a8c6d2] hover:bg-[#1d2835]'
                                            }`}
                                        >
                                            {m}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        </section>

                        {/* Space */}
                        <section
                            ref={(el) => {
                                sectionRefs.current.space = el;
                            }}
                            className={`rounded-xl border border-[#1a2e3d] bg-[#0a1620] p-3 transition-shadow ${cardFlash('space')}`}
                        >
                            <CardHead icon={Waves} title="Space" sub="Room and echo, after the amp" />
                            <div className="mt-2.5 grid grid-cols-2 gap-x-2 gap-y-2 border-t border-[#1a2e3d] pt-2.5">
                                <FxKnob
                                    label="Room"
                                    size={46}
                                    value={fx.roomSeconds}
                                    defaultValue={defaults.roomSeconds}
                                    min={0.3}
                                    max={6}
                                    step={0.1}
                                    format={(v) => `${v.toFixed(1)} s`}
                                    hint="Size of the room reverb: under 1 s is a small room, 2–3 s a stage, 4 s+ a hall."
                                    onChange={(roomSeconds) => onUpdateFx({ roomSeconds })}
                                    onFocusHint={setHint}
                                />
                                <FxKnob
                                    label="Delay time"
                                    size={46}
                                    value={fx.delayTimeMs}
                                    defaultValue={defaults.delayTimeMs}
                                    min={0}
                                    max={800}
                                    step={10}
                                    format={(v) => `${Math.round(v)} ms`}
                                    hint="Echo delay. 0 is off; 80–140 ms is slapback, 300–500 ms is rhythmic repeat."
                                    onChange={(delayTimeMs) => onUpdateFx({ delayTimeMs })}
                                    onFocusHint={setHint}
                                />
                                <FxKnob
                                    label="Delay repeats"
                                    size={46}
                                    value={fx.delayRepeats}
                                    defaultValue={defaults.delayRepeats}
                                    min={0}
                                    max={70}
                                    step={5}
                                    format={(v) => `${Math.round(v)}%`}
                                    hint="How much of each echo feeds the next. Around 30% gives two or three repeats."
                                    onChange={(delayRepeats) => onUpdateFx({ delayRepeats })}
                                    onFocusHint={setHint}
                                />
                                <FxKnob
                                    label="Delay level"
                                    size={46}
                                    value={fx.delayLevel}
                                    defaultValue={defaults.delayLevel}
                                    min={0}
                                    max={60}
                                    step={5}
                                    format={(v) => `${Math.round(v)}%`}
                                    hint="Wet echo against the dry guitar. 15–25% sits nicely behind the notes."
                                    onChange={(delayLevel) => onUpdateFx({ delayLevel })}
                                    onFocusHint={setHint}
                                />
                            </div>
                        </section>
                    </div>

                    {/* Hint Footer */}
                    <div className="mt-2.5 flex flex-wrap items-center gap-2.5">
                        <div
                            aria-live="polite"
                            className="flex min-h-[40px] min-w-0 flex-1 items-center gap-2.5 rounded-[10px] border border-[#1a2e3d] bg-[#07111a] px-3 py-2"
                        >
                            <MousePointer2 className="h-3.5 w-3.5 shrink-0 text-[#548a9c]" />
                            <span className="font-sans text-xs leading-snug text-[#a8c6d2]">{hint}</span>
                        </div>
                        <button
                            type="button"
                            onClick={onClose}
                            className="inline-flex h-10 items-center rounded-lg bg-[#00e5c8] px-5 font-sans text-sm font-extrabold text-[#04050a] shadow-[0_2px_0_#00a892] hover:brightness-105 active:translate-y-[1px]"
                        >
                            Done
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}

function CardHead({ icon: Icon, title, sub }: { icon: typeof Zap; title: string; sub: string }) {
    return (
        <div className="flex items-center gap-2.5">
            <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-[#00e5c8]/20 bg-[#00e5c8]/8 text-[#00e5c8]">
                <Icon className="h-3.5 w-3.5" />
            </span>
            <div className="min-w-0 flex-1">
                <div className="text-[13px] font-bold tracking-[0.12em] text-[#e8f4f8] uppercase">{title}</div>
                <div className="truncate font-sans text-[11px] text-[#a8c6d2]">{sub}</div>
            </div>
        </div>
    );
}
