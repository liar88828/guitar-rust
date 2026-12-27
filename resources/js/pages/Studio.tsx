import { Head } from '@inertiajs/react';
import {
    Camera,
    Captions,
    ChevronDown,
    Columns2,
    Film,
    Guitar,
    Image as ImageIcon,
    Maximize2,
    Minimize2,
    Monitor,
    Music,
    Palette,
    Plus,
    Redo2,
    Search,
    Smartphone,
    Sparkles,
    Sun,
    Undo2,
    Upload,
    Volume2,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { GuitarSynth } from '../studio/audio';
import { BrandLogo } from '../studio/BrandLogo';
import { GuitarFxModal } from '../studio/GuitarFxModal';
import { GuitarStage, type GuitarStageHandle } from '../studio/GuitarStage';
import { InspectorPanel } from '../studio/InspectorPanel';
import { ComposerPanel, LearnPanel } from '../studio/LearnAndCompose';
import { DEFAULT_CONFIG, DEFAULT_FX_BY_TONE, generateRandomLook } from '../studio/presets';
import { SongModal } from '../studio/SongModal';
import { DEMO_SONGS, chordToNotes } from '../studio/songs';
import { TransportBar } from '../studio/TransportBar';
import type {
    ChordShape,
    GuitarFxConfig,
    GuitarNote,
    LessonDefinition,
    SavedLookRecord,
    SavedSongRecord,
    Song,
    StudioConfig,
    StudioMode,
    ToolId,
} from '../studio/types';

interface StudioPageProps {
    savedSongs: SavedSongRecord[];
    savedLooks: SavedLookRecord[];
    initialMode: StudioMode;
}

const RAIL_TOOLS: Array<{ id: ToolId; label: string; icon: typeof Palette }> = [
    { id: 'looks', label: 'Looks', icon: Palette },
    { id: 'guitar', label: 'Guitar', icon: Guitar },
    { id: 'tab', label: 'Tab', icon: Captions },
    { id: 'camera', label: 'Camera', icon: Camera },
    { id: 'stage', label: 'Stage', icon: ImageIcon },
    { id: 'lights', label: 'Light', icon: Sun },
    { id: 'sound', label: 'Sound', icon: Volume2 },
    { id: 'exports', label: 'Video', icon: Film },
];

function hydrateSavedSong(record: SavedSongRecord): Song {
    let notes: GuitarNote[] = [];
    try {
        const parsed = JSON.parse(record.notes_json) as unknown;
        if (Array.isArray(parsed)) {
            notes = parsed as GuitarNote[];
        }
    } catch {
        notes = [];
    }
    return {
        id: `saved-${record.id}`,
        dbId: record.id,
        title: record.title,
        artist: record.artist ?? 'Custom Song',
        bpm: record.bpm,
        durationMs: record.duration_ms,
        tuning: record.tuning,
        notes,
        source: 'saved',
    };
}

function formatDuration(ms: number): string {
    const secs = Math.max(0, Math.round(ms / 1000));
    return `${Math.floor(secs / 60)}:${(secs % 60).toString().padStart(2, '0')}`;
}

export default function Studio({
    savedSongs: initialSavedSongs,
    savedLooks: initialSavedLooks,
    initialMode,
}: StudioPageProps) {
    const [mode, setMode] = useState<StudioMode>(initialMode || 'create');
    const [activeTool, setActiveTool] = useState<ToolId>('looks');
    const [panelOpen, setPanelOpen] = useState(true);
    const [zenMode, setZenMode] = useState(false);

    const [config, setConfig] = useState<StudioConfig>(DEFAULT_CONFIG);
    const [history, setHistory] = useState<StudioConfig[]>([]);
    const [future, setFuture] = useState<StudioConfig[]>([]);
    const [beforeSnapshot, setBeforeSnapshot] = useState<StudioConfig | null>(null);
    const [showingBefore, setShowingBefore] = useState(false);

    const [savedSongs, setSavedSongs] = useState<SavedSongRecord[]>(initialSavedSongs);
    const [savedLooks, setSavedLooks] = useState<SavedLookRecord[]>(initialSavedLooks);
    const [song, setSong] = useState<Song>(DEMO_SONGS[0]);
    const [songModalOpen, setSongModalOpen] = useState(false);
    const [fxModalOpen, setFxModalOpen] = useState(false);
    const [songModalTab, setSongModalTab] = useState<'library' | 'paste' | 'upload'>('library');
    const [songSearch, setSongSearch] = useState('');
    const [songDropdownOpen, setSongDropdownOpen] = useState(false);
    const [settingsQuery, setSettingsQuery] = useState('');

    // Playback state
    const [isPlaying, setIsPlaying] = useState(false);
    const [loopEnabled, setLoopEnabled] = useState(true);
    const [speedPct, setSpeedPct] = useState(100);
    const [currentTimeMs, setCurrentTimeMs] = useState(0);
    const [rangeStartMs, setRangeStartMs] = useState(0);
    const [rangeEndMs, setRangeEndMs] = useState(DEMO_SONGS[0].durationMs);
    const [countIn, setCountIn] = useState<number | null>(null);
    const [toast, setToast] = useState<string | null>(null);

    // Export recording state
    const [isRecording, setIsRecording] = useState(false);
    const [recordingProgress, setRecordingProgress] = useState(0);

    const stageRef = useRef<GuitarStageHandle>(null);
    const synthRef = useRef<GuitarSynth | null>(null);
    const searchInputRef = useRef<HTMLInputElement>(null);
    const playedNoteIdsRef = useRef<Set<string>>(new Set());
    const playTimeRef = useRef(0);
    const recorderRef = useRef<MediaRecorder | null>(null);
    const recordedChunksRef = useRef<Blob[]>([]);

    const getSynth = useCallback(() => {
        if (!synthRef.current) {
            synthRef.current = new GuitarSynth();
        }
        return synthRef.current;
    }, []);

    useEffect(() => {
        return () => {
            synthRef.current?.dispose();
            synthRef.current = null;
        };
    }, []);

    useEffect(() => {
        synthRef.current?.updateMixer(config.volume, config.reverb, config.fx);
    }, [config.volume, config.reverb, config.fx]);

    const showToast = useCallback((msg: string) => {
        setToast(msg);
        window.setTimeout(() => {
            setToast((curr) => (curr === msg ? null : curr));
        }, 2400);
    }, []);

    const updateConfig = useCallback((patch: Partial<StudioConfig>, recordHistory = true) => {
        setConfig((prev) => {
            const next = { ...prev, ...patch };
            if (recordHistory) {
                setHistory((h) => [...h.slice(-29), prev]);
                setFuture([]);
                if (patch.presetId && patch.presetId !== prev.presetId) {
                    setBeforeSnapshot(prev);
                }
            }
            return next;
        });
    }, []);

    const handleUndo = useCallback(() => {
        setHistory((h) => {
            if (h.length === 0) return h;
            const previous = h[h.length - 1];
            setFuture((f) => [config, ...f.slice(0, 29)]);
            setConfig(previous);
            return h.slice(0, -1);
        });
    }, [config]);

    const handleRedo = useCallback(() => {
        setFuture((f) => {
            if (f.length === 0) return f;
            const next = f[0];
            setHistory((h) => [...h.slice(-29), config]);
            setConfig(next);
            return f.slice(1);
        });
    }, [config]);

    const selectSong = useCallback((nextSong: Song) => {
        setSong(nextSong);
        setIsPlaying(false);
        setCurrentTimeMs(0);
        playTimeRef.current = 0;
        playedNoteIdsRef.current.clear();
        setRangeStartMs(0);
        setRangeEndMs(nextSong.durationMs);
    }, []);

    const handleSeek = useCallback(
        (ms: number) => {
            const clamped = Math.max(0, Math.min(song.durationMs, ms));
            playTimeRef.current = clamped;
            setCurrentTimeMs(clamped);
            playedNoteIdsRef.current.clear();
            for (const n of song.notes) {
                if (n.timeMs < clamped - 20) {
                    playedNoteIdsRef.current.add(n.id);
                }
            }
        },
        [song],
    );

    // Playback loop with Web Audio scheduling
    useEffect(() => {
        if (!isPlaying) return;

        let rafId = 0;
        let lastFrame = performance.now();
        const synth = getSynth();

        const tick = (now: number) => {
            const dt = Math.min(80, now - lastFrame);
            lastFrame = now;

            const nextMs = playTimeRef.current + dt * (speedPct / 100);
            const prevMs = playTimeRef.current;

            for (const note of song.notes) {
                if (note.timeMs >= prevMs - 15 && note.timeMs <= nextMs && !playedNoteIdsRef.current.has(note.id)) {
                    playedNoteIdsRef.current.add(note.id);
                    synth.playNote(note.string, note.fret, note.durationMs / (speedPct / 100), {
                        tone: config.tone,
                        drive: config.fx.drive,
                        volume: config.volume,
                        reverb: config.reverb,
                        velocity: note.velocity,
                        technique: note.technique,
                        fx: config.fx,
                    });
                }
            }

            if (isRecording) {
                const span = Math.max(1, rangeEndMs - rangeStartMs);
                setRecordingProgress(Math.min(100, ((nextMs - rangeStartMs) / span) * 100));
            }

            if (nextMs >= rangeEndMs) {
                if (isRecording) {
                    setIsPlaying(false);
                    if (recorderRef.current && recorderRef.current.state === 'recording') {
                        recorderRef.current.stop();
                    }
                    return;
                }
                if (loopEnabled) {
                    playTimeRef.current = rangeStartMs;
                    setCurrentTimeMs(rangeStartMs);
                    playedNoteIdsRef.current.clear();
                } else {
                    playTimeRef.current = rangeEndMs;
                    setCurrentTimeMs(rangeEndMs);
                    setIsPlaying(false);
                    return;
                }
            } else {
                playTimeRef.current = nextMs;
                setCurrentTimeMs(nextMs);
            }

            rafId = requestAnimationFrame(tick);
        };

        rafId = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(rafId);
    }, [
        isPlaying,
        song.notes,
        speedPct,
        loopEnabled,
        rangeStartMs,
        rangeEndMs,
        config.tone,
        config.fx,
        config.volume,
        config.reverb,
        getSynth,
        isRecording,
    ]);

    const handleTogglePlay = useCallback(() => {
        getSynth().ensureContext();
        if (!isPlaying && currentTimeMs >= rangeEndMs - 50) {
            handleSeek(rangeStartMs);
        }
        setIsPlaying((p) => !p);
    }, [isPlaying, currentTimeMs, rangeEndMs, rangeStartMs, handleSeek, getSynth]);

    // Keyboard shortcuts
    useEffect(() => {
        const onKeyDown = (e: KeyboardEvent) => {
            const target = e.target as HTMLElement | null;
            const typing =
                target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);

            if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
                e.preventDefault();
                if (e.shiftKey) handleRedo();
                else handleUndo();
                return;
            }
            if (e.key === 'Escape') {
                setZenMode(false);
                setSongModalOpen(false);
                setSongDropdownOpen(false);
                return;
            }
            if (typing) return;

            if (e.key === ' ') {
                e.preventDefault();
                handleTogglePlay();
            } else if (e.key === 'Home') {
                handleSeek(rangeStartMs);
            } else if (e.key === '/') {
                e.preventDefault();
                searchInputRef.current?.focus();
            } else if (e.key === '\\') {
                setPanelOpen((v) => !v);
            } else if (e.key === '-' || e.key === '_') {
                setSpeedPct((p) => Math.max(5, p - 5));
            } else if (e.key === '+' || e.key === '=') {
                setSpeedPct((p) => Math.min(200, p + 5));
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [handleUndo, handleRedo, handleTogglePlay, handleSeek, rangeStartMs]);

    // API persistence helpers
    const handleSaveLook = async (name: string) => {
        const res = await fetch('/api/looks', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
            body: JSON.stringify({
                name,
                category: 'custom',
                config_json: JSON.stringify(config),
            }),
        });
        if (!res.ok) throw new Error('Failed to save look');
        const created = (await res.json()) as SavedLookRecord;
        setSavedLooks((prev) => [created, ...prev]);
        showToast(`Saved look "${name}"`);
    };

    const handleDeleteSavedLook = async (id: number) => {
        const res = await fetch(`/api/looks/${id}`, {
            method: 'DELETE',
            headers: { Accept: 'application/json' },
        });
        if (res.ok) {
            setSavedLooks((prev) => prev.filter((l) => l.id !== id));
            showToast('Deleted look');
        }
    };

    const handleSaveSongToDb = async (targetSong: Song) => {
        const res = await fetch('/api/songs', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
            body: JSON.stringify({
                title: targetSong.title,
                artist: targetSong.artist ?? 'Custom',
                bpm: Math.max(30, Math.min(300, Math.round(targetSong.bpm))),
                duration_ms: Math.max(500, Math.round(targetSong.durationMs)),
                tuning: targetSong.tuning || 'E A D G B E',
                notes_json: JSON.stringify(targetSong.notes),
            }),
        });
        if (!res.ok) throw new Error('Failed to save song');
        const created = (await res.json()) as SavedSongRecord;
        setSavedSongs((prev) => [created, ...prev]);
        selectSong(hydrateSavedSong(created));
        showToast(`Saved "${created.title}"`);
    };

    const handleDeleteSavedSong = async (id: number) => {
        const res = await fetch(`/api/songs/${id}`, {
            method: 'DELETE',
            headers: { Accept: 'application/json' },
        });
        if (res.ok) {
            setSavedSongs((prev) => prev.filter((s) => s.id !== id));
            if (song.dbId === id) {
                selectSong(DEMO_SONGS[0]);
            }
            showToast('Deleted song');
        }
    };

    // Real WebM Video Export using MediaRecorder
    const handleStartExport = useCallback(() => {
        const canvas = stageRef.current?.getCanvas();
        if (!canvas || typeof MediaRecorder === 'undefined') {
            showToast('Video recording is not supported in this browser.');
            return;
        }
        try {
            const synth = getSynth();
            const videoStream = canvas.captureStream(config.exportFps);
            const audioStream = synth.getMediaStream();
            const combined = new MediaStream([
                ...videoStream.getVideoTracks(),
                ...(audioStream ? audioStream.getAudioTracks() : []),
            ]);

            const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
                ? 'video/webm;codecs=vp9,opus'
                : MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus')
                  ? 'video/webm;codecs=vp8,opus'
                  : 'video/webm';

            const recorder = new MediaRecorder(combined, { mimeType });
            recordedChunksRef.current = [];
            recorder.ondataavailable = (ev) => {
                if (ev.data.size > 0) recordedChunksRef.current.push(ev.data);
            };
            recorder.onstop = () => {
                const blob = new Blob(recordedChunksRef.current, { type: mimeType });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `${song.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.webm`;
                a.click();
                setTimeout(() => URL.revokeObjectURL(url), 4000);
                setIsRecording(false);
                setRecordingProgress(0);
                setCountIn(null);
                showToast('Video exported!');
            };

            recorderRef.current = recorder;
            setIsRecording(true);
            setRecordingProgress(0);
            handleSeek(rangeStartMs);
            recorder.start(200);
            setIsPlaying(true);
            showToast('Recording video…');
        } catch {
            setIsRecording(false);
            showToast('Could not start video recording.');
        }
    }, [config.exportFps, getSynth, handleSeek, rangeStartMs, showToast, song.title]);

    const handlePreviewNote = useCallback(
        (stringNum: number, fret: number) => {
            getSynth().playNote(stringNum, fret, 900, {
                tone: config.tone,
                drive: config.fx.drive,
                volume: config.volume,
                reverb: config.reverb,
                fx: config.fx,
            });
        },
        [config.fx, config.reverb, config.tone, config.volume, getSynth],
    );

    const handlePreviewChord = useCallback(
        (chord: ChordShape) => {
            const notes = chordToNotes(chord, 0, 90, 2);
            const synth = getSynth();
            notes.forEach((n) => {
                window.setTimeout(() => {
                    synth.playNote(n.string, n.fret, 1400, {
                        tone: config.tone,
                        drive: config.fx.drive,
                        volume: config.volume,
                        reverb: config.reverb,
                        fx: config.fx,
                    });
                }, n.timeMs);
            });
        },
        [config.fx, config.reverb, config.tone, config.volume, getSynth],
    );

    const handleLoadLesson = useCallback(
        (_lesson: LessonDefinition, lessonSong: Song) => {
            selectSong(lessonSong);
            updateConfig({ showFingers: true, smartFingering: true }, false);
            getSynth().ensureContext();
            setIsPlaying(true);
        },
        [getSynth, selectSong, updateConfig],
    );

    const allSearchSongs = useMemo(() => {
        const list = [...savedSongs.map(hydrateSavedSong), ...DEMO_SONGS];
        const q = songSearch.trim().toLowerCase();
        if (!q) return list.slice(0, 8);
        return list.filter((s) => s.title.toLowerCase().includes(q) || (s.artist ?? '').toLowerCase().includes(q));
    }, [savedSongs, songSearch]);

    const displayConfig = showingBefore && beforeSnapshot ? beforeSnapshot : config;

    return (
        <>
            <Head title="3D Guitar Studio - Neural Fretboard" />

            <div className="fixed inset-0 flex flex-col overflow-hidden bg-[#04050a] text-[#eef4f6]">
                <div aria-hidden="true" className="nf-bg-grid" />

                {/* Top App Bar */}
                {!zenMode && (
                    <header
                        data-testid="create-appbar"
                        className="relative z-20 flex h-16 shrink-0 items-center gap-3 border-b border-white/[0.08] bg-[#04050a]/90 px-4 backdrop-blur-md"
                    >
                        <BrandLogo size={36} />

                        {/* Mode Switch */}
                        <div
                            role="group"
                            aria-label="Mode"
                            className="inline-flex h-10 shrink-0 items-center gap-0.5 rounded-full bg-[#0f1620] p-1"
                        >
                            {(
                                [
                                    { id: 'learn', label: 'Learn' },
                                    { id: 'create', label: 'Make a video' },
                                    { id: 'compose', label: 'Composer' },
                                ] as const
                            ).map((m) => (
                                <button
                                    key={m.id}
                                    type="button"
                                    aria-pressed={mode === m.id}
                                    onClick={() => setMode(m.id)}
                                    className={`h-8 rounded-full px-3.5 text-sm font-bold whitespace-nowrap transition-colors ${
                                        mode === m.id
                                            ? 'bg-[#212c38] text-[#eef4f6]'
                                            : 'text-[#7f939c] hover:text-[#b4c3ca]'
                                    }`}
                                >
                                    {m.label}
                                </button>
                            ))}
                        </div>

                        {/* Song Picker Pill */}
                        <button
                            type="button"
                            data-testid="create-appbar-song"
                            onClick={() => {
                                setSongModalTab('library');
                                setSongModalOpen(true);
                            }}
                            className="hidden h-10 max-w-[260px] shrink-0 items-center gap-2 rounded-full bg-[#0f1620] px-3.5 text-sm font-bold text-[#eef4f6] transition-colors hover:bg-[#17202b] md:inline-flex"
                        >
                            <Music className="h-4 w-4 shrink-0 text-[#00e5c8]" />
                            <span className="truncate">{song.title}</span>
                            <span className="font-mono text-xs font-semibold text-[#7f939c] tabular-nums">
                                {formatDuration(song.durationMs)}
                            </span>
                            <ChevronDown className="h-4 w-4 shrink-0 text-[#7f939c]" />
                        </button>

                        {/* Song Quick Find */}
                        <div className="relative hidden max-w-[240px] min-w-[130px] flex-1 lg:block">
                            <label className="flex h-10 items-center gap-2 rounded-full bg-[#17202b] px-3.5 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.08)] focus-within:shadow-[inset_0_0_0_2px_#00e5c8]">
                                <Search className="h-4 w-4 shrink-0 text-[#00e5c8]" />
                                <input
                                    type="search"
                                    value={songSearch}
                                    onFocus={() => setSongDropdownOpen(true)}
                                    onBlur={() => window.setTimeout(() => setSongDropdownOpen(false), 160)}
                                    onChange={(e) => {
                                        setSongSearch(e.target.value);
                                        setSongDropdownOpen(true);
                                    }}
                                    placeholder="Find any song"
                                    className="w-full min-w-0 bg-transparent text-sm font-semibold text-[#eef4f6] placeholder:text-[#b4c3ca] focus:outline-none"
                                />
                            </label>
                            {songDropdownOpen && (
                                <div className="absolute top-12 left-0 z-40 w-[300px] rounded-2xl border border-white/10 bg-[#0f1620] p-1.5 shadow-2xl">
                                    {allSearchSongs.length === 0 ? (
                                        <div className="px-3 py-2 text-xs text-[#7f939c]">No matching songs</div>
                                    ) : (
                                        allSearchSongs.map((s) => (
                                            <button
                                                key={s.id}
                                                type="button"
                                                onMouseDown={(e) => e.preventDefault()}
                                                onClick={() => {
                                                    selectSong(s);
                                                    setSongDropdownOpen(false);
                                                    setSongSearch('');
                                                }}
                                                className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm font-bold text-[#eef4f6] hover:bg-[#17202b]"
                                            >
                                                <span className="truncate">{s.title}</span>
                                                <span className="ml-2 font-mono text-xs text-[#7f939c]">
                                                    {s.bpm} BPM
                                                </span>
                                            </button>
                                        ))
                                    )}
                                </div>
                            )}
                        </div>

                        {/* Add Song button */}
                        <button
                            type="button"
                            onClick={() => {
                                setSongModalTab('paste');
                                setSongModalOpen(true);
                            }}
                            className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full border border-[#00e5c8]/45 px-3.5 text-sm font-bold text-[#00e5c8] transition-colors hover:bg-[#00e5c8]/12"
                        >
                            <Plus className="h-4 w-4" strokeWidth={2.5} />
                            <span className="hidden sm:inline">Add a song</span>
                        </button>

                        {/* Right Controls */}
                        <div className="ml-auto flex shrink-0 items-center gap-2">
                            <button
                                type="button"
                                disabled={history.length === 0}
                                onClick={handleUndo}
                                title="Undo (Ctrl+Z)"
                                aria-label="Undo"
                                className="grid h-10 w-10 place-items-center rounded-full bg-[#0f1620] text-[#eef4f6] hover:bg-[#17202b] disabled:opacity-40"
                            >
                                <Undo2 className="h-4 w-4" />
                            </button>
                            <button
                                type="button"
                                disabled={future.length === 0}
                                onClick={handleRedo}
                                title="Redo (Ctrl+Shift+Z)"
                                aria-label="Redo"
                                className="grid h-10 w-10 place-items-center rounded-full bg-[#0f1620] text-[#eef4f6] hover:bg-[#17202b] disabled:opacity-40"
                            >
                                <Redo2 className="h-4 w-4" />
                            </button>

                            <div className="hidden h-10 w-[180px] items-center gap-2 rounded-full bg-[#17202b] px-3 xl:flex">
                                <Search className="h-4 w-4 text-[#7f939c]" />
                                <input
                                    ref={searchInputRef}
                                    type="search"
                                    value={settingsQuery}
                                    onChange={(e) => setSettingsQuery(e.target.value)}
                                    placeholder="Search settings"
                                    className="w-full min-w-0 bg-transparent text-xs font-semibold text-[#eef4f6] placeholder:text-[#7f939c] focus:outline-none"
                                />
                                <kbd className="rounded bg-[#212c38] px-1.5 py-0.5 text-[11px] font-bold text-[#b4c3ca]">
                                    /
                                </kbd>
                            </div>

                            <button
                                type="button"
                                data-testid="marble-export"
                                onClick={() => {
                                    setMode('create');
                                    setActiveTool('exports');
                                    setPanelOpen(true);
                                }}
                                className="inline-flex h-11 items-center gap-2 rounded-full bg-[#00e5c8] px-5 text-sm font-extrabold text-[#04050a] shadow-[0_3px_0_#00a892] transition-transform hover:brightness-105 active:translate-y-[2px]"
                            >
                                <Upload className="h-4 w-4" strokeWidth={2.5} />
                                Export
                            </button>
                        </div>
                    </header>
                )}

                {/* Main Studio Body */}
                <div className="relative z-10 flex min-h-0 flex-1 overflow-hidden">
                    {/* Left Tool Rail */}
                    {!zenMode && mode === 'create' && (
                        <nav
                            aria-label="Tools"
                            data-testid="marble-rail"
                            className="nf-scroll flex w-[80px] shrink-0 flex-col gap-1 overflow-y-auto border-r border-white/[0.08] bg-[#04050a] px-2 py-2.5"
                        >
                            {RAIL_TOOLS.map((tool) => {
                                const Icon = tool.icon;
                                const active = activeTool === tool.id && panelOpen;
                                return (
                                    <button
                                        key={tool.id}
                                        type="button"
                                        data-testid={`marble-tab-${tool.id}`}
                                        onClick={() => {
                                            if (activeTool === tool.id && panelOpen) {
                                                setPanelOpen(false);
                                            } else {
                                                setActiveTool(tool.id);
                                                setPanelOpen(true);
                                            }
                                        }}
                                        className={`flex min-h-[60px] flex-col items-center justify-center gap-1 rounded-2xl px-1 py-2 text-[12px] font-semibold transition-colors ${
                                            active
                                                ? 'bg-[#17202b] text-[#00e5c8]'
                                                : 'text-[#b4c3ca] hover:bg-[#0f1620] hover:text-[#eef4f6]'
                                        }`}
                                    >
                                        <Icon className="h-5 w-5" />
                                        <span>{tool.label}</span>
                                    </button>
                                );
                            })}
                        </nav>
                    )}

                    {/* Left Inspector / Learn / Composer Panel */}
                    {!zenMode && mode === 'create' && panelOpen && (
                        <InspectorPanel
                            activeTool={activeTool}
                            config={config}
                            savedLooks={savedLooks}
                            settingsQuery={settingsQuery}
                            canBackLook={beforeSnapshot !== null}
                            isRecording={isRecording}
                            recordingProgress={recordingProgress}
                            onUpdate={(patch) => updateConfig(patch)}
                            onRandomLook={() => {
                                setBeforeSnapshot(config);
                                updateConfig(generateRandomLook(config.presetId));
                            }}
                            onBackLook={() => {
                                if (beforeSnapshot) {
                                    const target = beforeSnapshot;
                                    setBeforeSnapshot(config);
                                    setConfig(target);
                                }
                            }}
                            onSaveLook={handleSaveLook}
                            onApplySavedLook={(look) => {
                                try {
                                    const parsed = JSON.parse(look.config_json) as Partial<StudioConfig>;
                                    updateConfig({
                                        ...DEFAULT_CONFIG,
                                        ...parsed,
                                        stringColors:
                                            Array.isArray(parsed.stringColors) && parsed.stringColors.length === 6
                                                ? parsed.stringColors
                                                : [...DEFAULT_CONFIG.stringColors],
                                        fx: parsed.fx ? { ...DEFAULT_CONFIG.fx, ...parsed.fx } : config.fx,
                                        presetId: `saved-${look.id}`,
                                    });
                                } catch {
                                    showToast('Invalid saved look data');
                                }
                            }}
                            onDeleteSavedLook={handleDeleteSavedLook}
                            onStartExport={handleStartExport}
                            onOpenFx={() => setFxModalOpen(true)}
                            onClose={() => setPanelOpen(false)}
                        />
                    )}

                    {!zenMode && mode === 'learn' && (
                        <LearnPanel onLoadLesson={handleLoadLesson} onPreviewChord={handlePreviewChord} />
                    )}

                    {!zenMode && mode === 'compose' && (
                        <ComposerPanel
                            song={song}
                            onUpdateSong={(next) => {
                                setSong(next);
                                setRangeEndMs(Math.max(rangeEndMs, next.durationMs));
                            }}
                            onPreviewNote={handlePreviewNote}
                            onSaveSong={() => handleSaveSongToDb(song)}
                        />
                    )}

                    {/* Right Stage + Transport Column */}
                    <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
                        {/* Stage Pills Bar */}
                        {!zenMode && (
                            <div className="flex shrink-0 flex-wrap items-center justify-center gap-2 px-4 pt-3 pb-2">
                                <button
                                    type="button"
                                    aria-pressed={config.showTab}
                                    onClick={() => updateConfig({ showTab: !config.showTab })}
                                    className={`inline-flex h-10 items-center gap-2 rounded-full px-3.5 text-sm font-semibold transition-all ${
                                        config.showTab
                                            ? 'bg-[#00e5c8]/15 text-[#eef4f6] shadow-[inset_0_0_0_2px_#00e5c8]'
                                            : 'bg-[#0f1620] text-[#b4c3ca] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.08)]'
                                    }`}
                                >
                                    <Captions className="h-4 w-4" />
                                    Tab in your video
                                </button>

                                <button
                                    type="button"
                                    role="switch"
                                    aria-checked={config.smartFingering}
                                    onClick={() =>
                                        updateConfig({
                                            smartFingering: !config.smartFingering,
                                            showFingers: !config.smartFingering,
                                        })
                                    }
                                    className={`inline-flex h-10 items-center gap-2 rounded-full px-3.5 text-sm font-semibold transition-all ${
                                        config.smartFingering
                                            ? 'bg-[#00e5c8]/15 text-[#00e5c8] shadow-[inset_0_0_0_2px_#00e5c8]'
                                            : 'bg-[#0f1620] text-[#b4c3ca] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.08)]'
                                    }`}
                                >
                                    <Sparkles className="h-4 w-4" />
                                    Smart fingering
                                </button>

                                <span className="h-6 w-px bg-white/10" />

                                <div
                                    role="group"
                                    aria-label="Video shape"
                                    className="inline-flex h-10 items-center gap-0.5 rounded-full bg-[#0f1620] p-1 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.08)]"
                                >
                                    <button
                                        type="button"
                                        aria-pressed={config.aspectRatio === '9:16'}
                                        onClick={() => updateConfig({ aspectRatio: '9:16' })}
                                        className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-bold ${
                                            config.aspectRatio === '9:16'
                                                ? 'bg-[#00e5c8]/15 text-[#eef4f6] shadow-[inset_0_0_0_2px_#00e5c8]'
                                                : 'text-[#b4c3ca] hover:text-[#eef4f6]'
                                        }`}
                                    >
                                        <Smartphone className="h-3.5 w-3.5" />
                                        Tall
                                    </button>
                                    <button
                                        type="button"
                                        aria-pressed={config.aspectRatio === '16:9'}
                                        onClick={() => updateConfig({ aspectRatio: '16:9' })}
                                        className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-bold ${
                                            config.aspectRatio === '16:9'
                                                ? 'bg-[#00e5c8]/15 text-[#eef4f6] shadow-[inset_0_0_0_2px_#00e5c8]'
                                                : 'text-[#b4c3ca] hover:text-[#eef4f6]'
                                        }`}
                                    >
                                        <Monitor className="h-3.5 w-3.5" />
                                        Wide
                                    </button>
                                </div>

                                <button
                                    type="button"
                                    disabled={!beforeSnapshot}
                                    onPointerDown={() => beforeSnapshot && setShowingBefore(true)}
                                    onPointerUp={() => setShowingBefore(false)}
                                    onPointerLeave={() => setShowingBefore(false)}
                                    className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[#0f1620] px-3.5 text-xs font-bold text-[#b4c3ca] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.08)] hover:text-[#eef4f6] disabled:opacity-40"
                                    title="Hold to compare with previous look"
                                >
                                    <Columns2 className="h-4 w-4" />
                                    <span className="hidden xl:inline">Before</span>
                                </button>

                                <button
                                    type="button"
                                    onClick={() => setZenMode(true)}
                                    className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[#0f1620] px-3.5 text-xs font-bold text-[#b4c3ca] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.08)] hover:text-[#eef4f6]"
                                    title="Full screen (Esc to exit)"
                                >
                                    <Maximize2 className="h-4 w-4" />
                                    <span className="hidden xl:inline">Full screen</span>
                                </button>
                            </div>
                        )}

                        {/* 3D Canvas Stage Area */}
                        <div className="relative flex min-h-0 flex-1 items-center justify-center p-4">
                            <GuitarStage
                                ref={stageRef}
                                config={displayConfig}
                                notes={song.notes}
                                currentTimeMs={currentTimeMs}
                                bpm={song.bpm}
                                isPlaying={isPlaying}
                                countIn={countIn}
                                onNoteClick={handlePreviewNote}
                            />

                            {zenMode && (
                                <button
                                    type="button"
                                    onClick={() => setZenMode(false)}
                                    className="absolute top-6 right-6 z-20 inline-flex h-10 items-center gap-2 rounded-full bg-[#0f1620]/85 px-4 text-sm font-bold text-[#eef4f6] backdrop-blur-md hover:bg-[#17202b]"
                                >
                                    <Minimize2 className="h-4 w-4" />
                                    Exit full screen
                                </button>
                            )}

                            {isRecording && (
                                <div className="absolute top-6 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2 rounded-full border border-[#ff6b6b]/50 bg-[#04050a]/85 px-4 py-1.5 text-xs font-bold text-[#eef4f6] backdrop-blur-md">
                                    <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-[#ff4d4f]" />
                                    Recording WebM… {Math.round(recordingProgress)}%
                                </div>
                            )}
                        </div>

                        {/* Transport Bar */}
                        {!zenMode && (
                            <TransportBar
                                notes={song.notes}
                                durationMs={song.durationMs}
                                currentTimeMs={currentTimeMs}
                                isPlaying={isPlaying}
                                loopEnabled={loopEnabled}
                                speedPct={speedPct}
                                rangeStartMs={rangeStartMs}
                                rangeEndMs={rangeEndMs}
                                config={config}
                                onTogglePlay={handleTogglePlay}
                                onSeek={handleSeek}
                                onRestart={() => {
                                    handleSeek(rangeStartMs);
                                    setIsPlaying(true);
                                }}
                                onToggleLoop={() => setLoopEnabled((v) => !v)}
                                onSpeedChange={setSpeedPct}
                                onRangeChange={(start, end) => {
                                    setRangeStartMs(start);
                                    setRangeEndMs(end);
                                }}
                                onAddSection={(ms) => {
                                    showToast(`Marked cut at ${formatDuration(ms)}`);
                                }}
                                onOpenFx={() => setFxModalOpen(true)}
                                onConfigUpdate={(patch) => updateConfig(patch, false)}
                            />
                        )}
                    </div>
                </div>

                {/* Toast notification */}
                {toast && (
                    <div className="pointer-events-none fixed bottom-28 left-1/2 z-50 -translate-x-1/2 rounded-full border border-[#00e5c8]/40 bg-[#0f1620]/95 px-4 py-2 text-sm font-bold text-[#eef4f6] shadow-2xl backdrop-blur-md">
                        {toast}
                    </div>
                )}

                <SongModal
                    open={songModalOpen}
                    initialTab={songModalTab}
                    demoSongs={DEMO_SONGS}
                    savedSongs={savedSongs}
                    activeSongId={song.id}
                    onClose={() => setSongModalOpen(false)}
                    onSelectSong={selectSong}
                    onSelectSavedSong={(rec) => selectSong(hydrateSavedSong(rec))}
                    onDeleteSavedSong={handleDeleteSavedSong}
                    onSaveImportedSong={handleSaveSongToDb}
                />

                <GuitarFxModal
                    open={fxModalOpen}
                    tone={config.tone}
                    fx={config.fx}
                    onUpdateFx={(patch: Partial<GuitarFxConfig>) => {
                        const nextFx = { ...config.fx, ...patch };
                        updateConfig({ fx: nextFx, drive: nextFx.drive }, false);
                    }}
                    onResetFx={() => {
                        const fresh = { ...DEFAULT_FX_BY_TONE[config.tone] };
                        updateConfig({ fx: fresh, drive: fresh.drive }, false);
                    }}
                    onClose={() => setFxModalOpen(false)}
                />
            </div>
        </>
    );
}
