import {
    ArrowRightFromLine,
    ArrowRightToLine,
    ChevronDown,
    Gauge,
    Minus,
    Pause,
    Play,
    Plus,
    Repeat,
    RotateCcw,
    Scissors,
    SkipBack,
    SlidersHorizontal,
    Sparkles,
    Volume2,
} from 'lucide-react';
import { useMemo, useRef, useState } from 'react';

import { DEFAULT_FX_BY_TONE, TONE_PRESETS } from './presets';
import type { GuitarNote, StudioConfig, ToneId } from './types';

interface TransportBarProps {
    notes: GuitarNote[];
    durationMs: number;
    currentTimeMs: number;
    isPlaying: boolean;
    loopEnabled: boolean;
    speedPct: number;
    rangeStartMs: number;
    rangeEndMs: number;
    config: StudioConfig;
    onTogglePlay: () => void;
    onSeek: (timeMs: number) => void;
    onRestart: () => void;
    onToggleLoop: () => void;
    onSpeedChange: (pct: number) => void;
    onRangeChange: (startMs: number, endMs: number) => void;
    onAddSection: (timeMs: number) => void;
    onOpenFx: () => void;
    onConfigUpdate: (patch: Partial<StudioConfig>) => void;
}

function formatTime(ms: number): string {
    const totalSec = Math.max(0, Math.floor(ms / 1000));
    const min = Math.floor(totalSec / 60);
    const sec = totalSec % 60;
    return `${min}:${sec.toString().padStart(2, '0')}`;
}

export function TransportBar({
    notes,
    durationMs,
    currentTimeMs,
    isPlaying,
    loopEnabled,
    speedPct,
    rangeStartMs,
    rangeEndMs,
    config,
    onTogglePlay,
    onSeek,
    onRestart,
    onToggleLoop,
    onSpeedChange,
    onRangeChange,
    onAddSection,
    onOpenFx,
    onConfigUpdate,
}: TransportBarProps) {
    const timelineRef = useRef<HTMLDivElement>(null);
    const [dragMode, setDragMode] = useState<'scrub' | 'start' | 'end' | null>(null);
    const [hoverMs, setHoverMs] = useState<number | null>(null);
    const [toneMenuOpen, setToneMenuOpen] = useState(false);

    // Note density bars mimicking the saved waveform timeline
    const bars = useMemo(() => {
        const count = 96;
        const bucketMs = Math.max(1, durationMs / count);
        const counts = Array.from<number>({ length: count }).fill(0);
        for (const n of notes) {
            const idx = Math.min(count - 1, Math.max(0, Math.floor(n.timeMs / bucketMs)));
            counts[idx] += 1;
        }
        const maxVal = Math.max(1, ...counts);
        return counts.map((c) => (c === 0 ? 10 : Math.min(100, Math.round(Math.sqrt(c / maxVal) * 100))));
    }, [notes, durationMs]);

    const msFromClientX = (clientX: number): number => {
        const rect = timelineRef.current?.getBoundingClientRect();
        if (!rect || rect.width <= 0) return 0;
        const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
        return Math.round(ratio * durationMs);
    };

    const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
        const ms = msFromClientX(e.clientX);
        const nearStart = Math.abs(ms - rangeStartMs) < durationMs * 0.025;
        const nearEnd = Math.abs(ms - rangeEndMs) < durationMs * 0.025;
        const mode = nearStart ? 'start' : nearEnd ? 'end' : 'scrub';
        setDragMode(mode);
        e.currentTarget.setPointerCapture(e.pointerId);
        if (mode === 'scrub') onSeek(ms);
        else if (mode === 'start') onRangeChange(Math.min(ms, rangeEndMs - 1000), rangeEndMs);
        else onRangeChange(rangeStartMs, Math.max(ms, rangeStartMs + 1000));
    };

    const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
        const ms = msFromClientX(e.clientX);
        setHoverMs(ms);
        if (!dragMode) return;
        if (dragMode === 'scrub') onSeek(ms);
        else if (dragMode === 'start') onRangeChange(Math.min(ms, rangeEndMs - 1000), rangeEndMs);
        else onRangeChange(rangeStartMs, Math.max(ms, rangeStartMs + 1000));
    };

    const handlePointerUp = () => {
        setDragMode(null);
    };

    const startPct = (rangeStartMs / Math.max(1, durationMs)) * 100;
    const endPct = (rangeEndMs / Math.max(1, durationMs)) * 100;
    const playPct = (currentTimeMs / Math.max(1, durationMs)) * 100;
    const activeTone = TONE_PRESETS.find((t) => t.id === config.tone) ?? TONE_PRESETS[0];

    return (
        <footer
            data-testid="marble-transport"
            className="shrink-0 border-t border-white/[0.08] bg-[#04050a] px-5 pt-2.5 pb-3"
        >
            <div className="flex items-end gap-4">
                {/* Transport Buttons */}
                <div className="mb-0.5 flex shrink-0 items-center gap-2">
                    <button
                        type="button"
                        onClick={() => onSeek(rangeStartMs)}
                        aria-label="To start"
                        title="To start (Home)"
                        className="grid h-9 w-9 place-items-center rounded-full bg-[#17202b] text-[#b4c3ca] transition-colors hover:bg-[#212c38] hover:text-[#eef4f6]"
                    >
                        <SkipBack className="h-4 w-4" />
                    </button>
                    <button
                        type="button"
                        data-testid="marble-play"
                        onClick={onTogglePlay}
                        aria-label={isPlaying ? 'Pause' : 'Play'}
                        title="Play / Pause (Space)"
                        className="grid h-12 w-12 place-items-center rounded-full bg-[#eef4f6] text-[#04050a] transition-transform hover:scale-105 active:scale-95"
                    >
                        {isPlaying ? (
                            <Pause className="h-5 w-5 fill-current" />
                        ) : (
                            <Play className="ml-0.5 h-5 w-5 fill-current" />
                        )}
                    </button>
                    <button
                        type="button"
                        onClick={onRestart}
                        aria-label="Restart"
                        title="Restart"
                        className="grid h-9 w-9 place-items-center rounded-full bg-[#17202b] text-[#b4c3ca] transition-colors hover:bg-[#212c38] hover:text-[#eef4f6]"
                    >
                        <RotateCcw className="h-4 w-4" />
                    </button>
                    <button
                        type="button"
                        onClick={onToggleLoop}
                        aria-pressed={loopEnabled}
                        aria-label="Loop"
                        title="Loop selected range"
                        className={`grid h-9 w-9 place-items-center rounded-full transition-colors ${
                            loopEnabled
                                ? 'bg-[#00e5c8]/20 text-[#00e5c8] shadow-[inset_0_0_0_1.5px_#00e5c8]'
                                : 'bg-[#17202b] text-[#b4c3ca] hover:bg-[#212c38]'
                        }`}
                    >
                        <Repeat className="h-4 w-4" />
                    </button>
                </div>

                {/* Time & Timeline */}
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <div className="flex items-center justify-between gap-2">
                        <div className="flex flex-col leading-tight">
                            <span
                                data-testid="marble-time"
                                className="font-mono text-sm font-bold text-[#eef4f6] tabular-nums"
                            >
                                {formatTime(currentTimeMs)} / {formatTime(durationMs)}
                            </span>
                            <span className="text-xs font-semibold text-[#7f939c] tabular-nums">
                                Video range · {formatTime(rangeEndMs - rangeStartMs)}
                            </span>
                        </div>

                        <div className="flex items-center gap-1" role="toolbar" aria-label="Moment actions">
                            <button
                                type="button"
                                onClick={() => onAddSection(currentTimeMs)}
                                title="Mark section cut here"
                                className="grid h-8 w-8 place-items-center rounded-full bg-[#17202b] text-[#b4c3ca] hover:bg-[#212c38] hover:text-[#00e5c8]"
                            >
                                <Scissors className="h-4 w-4" />
                            </button>
                            <button
                                type="button"
                                onClick={() => onRangeChange(Math.min(currentTimeMs, rangeEndMs - 1000), rangeEndMs)}
                                title="Video starts here"
                                className="grid h-8 w-8 place-items-center rounded-full bg-[#17202b] text-[#b4c3ca] hover:bg-[#212c38] hover:text-[#00e5c8]"
                            >
                                <ArrowRightFromLine className="h-4 w-4" />
                            </button>
                            <button
                                type="button"
                                onClick={() =>
                                    onRangeChange(rangeStartMs, Math.max(currentTimeMs, rangeStartMs + 1000))
                                }
                                title="Video ends here"
                                className="grid h-8 w-8 place-items-center rounded-full bg-[#17202b] text-[#b4c3ca] hover:bg-[#212c38] hover:text-[#00e5c8]"
                            >
                                <ArrowRightToLine className="h-4 w-4" />
                            </button>
                        </div>
                    </div>

                    {/* Interactive Note-Density Waveform Timeline */}
                    <div
                        ref={timelineRef}
                        data-testid="marble-timeline"
                        onPointerDown={handlePointerDown}
                        onPointerMove={handlePointerMove}
                        onPointerUp={handlePointerUp}
                        onPointerLeave={() => {
                            if (!dragMode) setHoverMs(null);
                        }}
                        className="relative h-10 cursor-pointer touch-none rounded-[10px] bg-[#0f1620] select-none"
                    >
                        <div className="pointer-events-none absolute inset-x-1.5 inset-y-1.5 flex items-center gap-[1px]">
                            {bars.map((h, i) => {
                                const barPct = ((i + 0.5) / bars.length) * 100;
                                const played = barPct <= playPct;
                                return (
                                    <span
                                        key={i}
                                        className="min-w-0 flex-1 rounded-[1px]"
                                        style={{
                                            height: `${h}%`,
                                            background: played
                                                ? 'rgba(0, 229, 200, 0.72)'
                                                : 'rgba(180, 195, 202, 0.24)',
                                        }}
                                    />
                                );
                            })}
                        </div>

                        {/* Range band */}
                        <div
                            className="pointer-events-none absolute inset-y-0 rounded-[10px] bg-[#00e5c8]/10 shadow-[inset_0_0_0_2px_#00e5c8]"
                            style={{
                                left: `${startPct}%`,
                                width: `${Math.max(1, endPct - startPct)}%`,
                            }}
                        />

                        {/* Left / Right handles */}
                        <div
                            className="pointer-events-none absolute top-2.5 bottom-2.5 w-1 rounded-full bg-[#00e5c8]"
                            style={{ left: `calc(${startPct}% + 4px)` }}
                        />
                        <div
                            className="pointer-events-none absolute top-2.5 bottom-2.5 w-1 rounded-full bg-[#00e5c8]"
                            style={{ left: `calc(${endPct}% - 8px)` }}
                        />

                        {/* Playhead */}
                        <div
                            className="pointer-events-none absolute -top-1 -bottom-1 w-[2px] -translate-x-1/2 rounded-full bg-[#eef4f6] shadow-[0_0_8px_rgba(0,0,0,0.7)]"
                            style={{ left: `${playPct}%` }}
                        />

                        {/* Hover timestamp */}
                        {hoverMs !== null && (
                            <div
                                className="pointer-events-none absolute -top-6 -translate-x-1/2 rounded border border-[#00e5c8]/40 bg-[#04050a] px-1.5 py-0.5 font-mono text-[10px] text-[#00e5c8] tabular-nums"
                                style={{ left: `${(hoverMs / Math.max(1, durationMs)) * 100}%` }}
                            >
                                {formatTime(hoverMs)}
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* Bottom Parameter Strip */}
            <div className="mt-2.5 flex flex-wrap items-center justify-center gap-5">
                {/* Tone selector */}
                <div className="relative">
                    <button
                        type="button"
                        onClick={() => setToneMenuOpen((o) => !o)}
                        className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[#0f1620] px-3 text-[13px] font-semibold text-[#b4c3ca] hover:bg-[#17202b] hover:text-[#eef4f6]"
                    >
                        <Volume2 className="h-3.5 w-3.5 text-[#00e5c8]" />
                        {activeTone.label}
                        <ChevronDown className="h-3.5 w-3.5 opacity-70" />
                    </button>
                    {toneMenuOpen && (
                        <div className="absolute bottom-10 left-0 z-30 min-w-[160px] rounded-xl border border-white/10 bg-[#0f1620] p-1 shadow-2xl">
                            {TONE_PRESETS.map((tone) => (
                                <button
                                    key={tone.id}
                                    type="button"
                                    onClick={() => {
                                        const id = tone.id as ToneId;
                                        onConfigUpdate({
                                            tone: id,
                                            drive: tone.drive,
                                            fx: { ...DEFAULT_FX_BY_TONE[id] },
                                        });
                                        setToneMenuOpen(false);
                                    }}
                                    className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs font-bold ${
                                        config.tone === tone.id
                                            ? 'bg-[#00e5c8]/15 text-[#00e5c8]'
                                            : 'text-[#eef4f6] hover:bg-[#17202b]'
                                    }`}
                                >
                                    <span>{tone.label}</span>
                                </button>
                            ))}
                        </div>
                    )}
                </div>

                {/* Quick FX Button */}
                <button
                    type="button"
                    onClick={onOpenFx}
                    title="Open Guitar FX rack (Amp, Cab, Noises, Feel, Wah, Space)"
                    className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[#00e5c8]/30 bg-[#0f1620] px-3 text-[12px] font-bold text-[#00e5c8] transition-colors hover:bg-[#00e5c8]/12"
                >
                    <SlidersHorizontal className="h-3.5 w-3.5" />
                    FX
                </button>

                {/* Speed */}
                <div className="flex w-[180px] flex-col gap-0.5">
                    <div className="flex items-center gap-1.5">
                        <Gauge className="h-3 w-3 text-[#548a9c]" />
                        <span className="text-[11px] font-semibold text-[#86aabb]">Speed</span>
                        <span className="flex-1" />
                        <button
                            type="button"
                            onClick={() => onSpeedChange(Math.max(5, speedPct - 5))}
                            className="grid h-5 w-5 place-items-center rounded border border-[#1a2e3d] bg-[#0a141d] text-[#00e5c8]"
                            aria-label="Slower"
                        >
                            <Minus className="h-3 w-3" />
                        </button>
                        <span className="w-10 text-center font-mono text-[11px] font-bold text-[#eef4f6] tabular-nums">
                            {speedPct}%
                        </span>
                        <button
                            type="button"
                            onClick={() => onSpeedChange(Math.min(200, speedPct + 5))}
                            className="grid h-5 w-5 place-items-center rounded border border-[#1a2e3d] bg-[#0a141d] text-[#00e5c8]"
                            aria-label="Faster"
                        >
                            <Plus className="h-3 w-3" />
                        </button>
                    </div>
                    <input
                        type="range"
                        min={5}
                        max={200}
                        value={speedPct}
                        onChange={(e) => onSpeedChange(Number(e.target.value))}
                        className="nf-range h-4 w-full"
                    />
                </div>

                {/* Room echo / Reverb */}
                <div className="flex w-[150px] flex-col gap-0.5">
                    <div className="flex items-center justify-between text-[11px]">
                        <span className="inline-flex items-center gap-1 font-semibold text-[#86aabb]">
                            <Sparkles className="h-3 w-3 text-[#548a9c]" />
                            Room echo
                        </span>
                        <span className="font-mono text-[#eef4f6] tabular-nums">{config.reverb}%</span>
                    </div>
                    <input
                        type="range"
                        min={0}
                        max={100}
                        value={config.reverb}
                        onChange={(e) => onConfigUpdate({ reverb: Number(e.target.value) })}
                        className="nf-range h-4 w-full"
                    />
                </div>

                {/* Volume */}
                <div className="flex w-[150px] flex-col gap-0.5">
                    <div className="flex items-center justify-between text-[11px]">
                        <span className="inline-flex items-center gap-1 font-semibold text-[#86aabb]">
                            <Volume2 className="h-3 w-3 text-[#548a9c]" />
                            Volume
                        </span>
                        <span className="font-mono text-[#eef4f6] tabular-nums">{config.volume}%</span>
                    </div>
                    <input
                        type="range"
                        min={0}
                        max={100}
                        value={config.volume}
                        onChange={(e) => onConfigUpdate({ volume: Number(e.target.value) })}
                        className="nf-range h-4 w-full"
                    />
                </div>
            </div>
        </footer>
    );
}
