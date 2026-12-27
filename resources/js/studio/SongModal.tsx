import { FileMusic, Music, Plus, Trash2, Upload, X } from 'lucide-react';
import { useState } from 'react';

import { parseAsciiTab, parseMidiFile } from './parsers';
import type { SavedSongRecord, Song } from './types';

interface SongModalProps {
    open: boolean;
    initialTab?: 'library' | 'paste' | 'upload';
    demoSongs: Song[];
    savedSongs: SavedSongRecord[];
    activeSongId: string;
    onClose: () => void;
    onSelectSong: (song: Song) => void;
    onSelectSavedSong: (record: SavedSongRecord) => void;
    onDeleteSavedSong: (id: number) => Promise<void>;
    onSaveImportedSong: (song: Song) => Promise<void>;
}

const SAMPLE_TAB = `e|---0---3---0-------|-------------------|
B|-----1-------1-----|---3---1---0-------|
G|---------------2---|-----0-------0-----|
D|-------------------|---------------2---|
A|-0-----------------|-3-----------------|
E|-------------------|-------------------|`;

export function SongModal({
    open,
    initialTab = 'library',
    demoSongs,
    savedSongs,
    activeSongId,
    onClose,
    onSelectSong,
    onSelectSavedSong,
    onDeleteSavedSong,
    onSaveImportedSong,
}: SongModalProps) {
    const [tab, setTab] = useState<'library' | 'paste' | 'upload'>(initialTab);
    const [tabTitle, setTabTitle] = useState('My Pasted Riff');
    const [tabBpm, setTabBpm] = useState(110);
    const [tabText, setTabText] = useState(SAMPLE_TAB);
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);

    if (!open) return null;

    const handlePasteSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);
        const parsed = parseAsciiTab(tabText, tabTitle, tabBpm);
        if (parsed.notes.length === 0) {
            setError('Could not find any notes. Include 6 string lines separated by pipes (|).');
            return;
        }
        setBusy(true);
        try {
            await onSaveImportedSong(parsed);
            onClose();
        } catch {
            onSelectSong(parsed);
            onClose();
        } finally {
            setBusy(false);
        }
    };

    const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        setError(null);
        setBusy(true);
        try {
            if (/\.(mid|midi)$/i.test(file.name)) {
                const buf = await file.arrayBuffer();
                const parsed = parseMidiFile(buf, file.name);
                if (parsed.notes.length === 0) {
                    setError('No playable note events were found in that MIDI file.');
                    return;
                }
                await onSaveImportedSong(parsed);
                onClose();
            } else if (/\.txt$/i.test(file.name)) {
                const text = await file.text();
                const parsed = parseAsciiTab(text, file.name.replace(/\.txt$/i, ''), 110);
                await onSaveImportedSong(parsed);
                onClose();
            } else {
                setError('Supported file types: .mid, .midi, or .txt guitar tab files.');
            }
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Failed to parse file');
        } finally {
            setBusy(false);
            e.target.value = '';
        }
    };

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#04050a]/75 p-4 backdrop-blur-md"
            onClick={onClose}
        >
            <div
                className="flex max-h-[85vh] w-full max-w-[580px] flex-col overflow-hidden rounded-[22px] border border-white/10 bg-[#0f1620] shadow-2xl"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-4">
                    <h3 className="text-lg font-extrabold text-[#eef4f6]">Songs & Tab Import</h3>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Close"
                        className="grid h-9 w-9 place-items-center rounded-full text-[#7f939c] hover:bg-[#17202b] hover:text-[#eef4f6]"
                    >
                        <X className="h-5 w-5" />
                    </button>
                </div>

                {/* Tabs */}
                <div className="flex gap-1 border-b border-white/[0.08] px-5 py-2.5">
                    {(
                        [
                            { id: 'library', label: 'Library' },
                            { id: 'paste', label: 'Paste tab' },
                            { id: 'upload', label: 'Upload MIDI' },
                        ] as const
                    ).map((t) => (
                        <button
                            key={t.id}
                            type="button"
                            onClick={() => {
                                setTab(t.id);
                                setError(null);
                            }}
                            className={`h-9 rounded-full px-4 text-sm font-bold transition-colors ${
                                tab === t.id
                                    ? 'bg-[#00e5c8] text-[#04050a]'
                                    : 'bg-transparent text-[#b4c3ca] hover:bg-[#17202b]'
                            }`}
                        >
                            {t.label}
                        </button>
                    ))}
                </div>

                <div className="nf-scroll flex-1 overflow-y-auto p-5">
                    {error && (
                        <div className="mb-4 rounded-xl border border-[#ff6b6b]/30 bg-[#ff6b6b]/10 px-3.5 py-2.5 text-sm text-[#ffb3ad]">
                            {error}
                        </div>
                    )}

                    {tab === 'library' && (
                        <div className="flex flex-col gap-5">
                            {savedSongs.length > 0 && (
                                <section className="flex flex-col gap-2">
                                    <div className="text-xs font-bold tracking-wider text-[#00e5c8] uppercase">
                                        Saved in database
                                    </div>
                                    {savedSongs.map((rec) => {
                                        const active = activeSongId === `saved-${rec.id}`;
                                        return (
                                            <div
                                                key={rec.id}
                                                className={`flex items-center gap-2 rounded-2xl p-2 ${
                                                    active
                                                        ? 'bg-[#00e5c8]/15 shadow-[inset_0_0_0_2px_#00e5c8]'
                                                        : 'bg-[#17202b]'
                                                }`}
                                            >
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        onSelectSavedSong(rec);
                                                        onClose();
                                                    }}
                                                    className="flex flex-1 items-center gap-3 px-2 py-1 text-left"
                                                >
                                                    <Music className="h-4 w-4 shrink-0 text-[#00e5c8]" />
                                                    <div className="min-w-0 flex-1">
                                                        <div className="truncate text-sm font-bold text-[#eef4f6]">
                                                            {rec.title}
                                                        </div>
                                                        <div className="text-xs text-[#7f939c]">
                                                            {rec.artist ?? 'Custom'} · {rec.bpm} BPM
                                                        </div>
                                                    </div>
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => void onDeleteSavedSong(rec.id)}
                                                    aria-label={`Delete ${rec.title}`}
                                                    className="grid h-9 w-9 place-items-center rounded-full text-[#7f939c] hover:bg-[#212c38] hover:text-[#ff6b6b]"
                                                >
                                                    <Trash2 className="h-4 w-4" />
                                                </button>
                                            </div>
                                        );
                                    })}
                                </section>
                            )}

                            <section className="flex flex-col gap-2">
                                <div className="text-xs font-bold tracking-wider text-[#7f939c] uppercase">
                                    Built-in demo songs
                                </div>
                                {demoSongs.map((song) => {
                                    const active = activeSongId === song.id;
                                    const secs = Math.round(song.durationMs / 1000);
                                    return (
                                        <button
                                            key={song.id}
                                            type="button"
                                            onClick={() => {
                                                onSelectSong(song);
                                                onClose();
                                            }}
                                            className={`flex items-center gap-3 rounded-2xl px-4 py-3 text-left transition-colors ${
                                                active
                                                    ? 'bg-[#00e5c8]/15 shadow-[inset_0_0_0_2px_#00e5c8]'
                                                    : 'bg-[#17202b] hover:bg-[#1d2835]'
                                            }`}
                                        >
                                            <FileMusic className="h-5 w-5 shrink-0 text-[#00e5c8]" />
                                            <div className="min-w-0 flex-1">
                                                <div className="truncate text-sm font-bold text-[#eef4f6]">
                                                    {song.title}
                                                </div>
                                                <div className="text-xs text-[#7f939c]">
                                                    {song.artist} · {song.bpm} BPM · {song.notes.length} notes
                                                </div>
                                            </div>
                                            <span className="font-mono text-xs font-bold text-[#b4c3ca] tabular-nums">
                                                {Math.floor(secs / 60)}:{(secs % 60).toString().padStart(2, '0')}
                                            </span>
                                        </button>
                                    );
                                })}
                            </section>
                        </div>
                    )}

                    {tab === 'paste' && (
                        <form onSubmit={(e) => void handlePasteSubmit(e)} className="flex flex-col gap-3.5">
                            <div className="grid grid-cols-3 gap-3">
                                <div className="col-span-2 flex flex-col gap-1">
                                    <label className="text-xs font-bold text-[#7f939c] uppercase">Title</label>
                                    <input
                                        type="text"
                                        value={tabTitle}
                                        onChange={(e) => setTabTitle(e.target.value)}
                                        className="h-10 rounded-xl bg-[#17202b] px-3 text-sm text-[#eef4f6] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.08)] focus:shadow-[inset_0_0_0_2px_#00e5c8] focus:outline-none"
                                    />
                                </div>
                                <div className="flex flex-col gap-1">
                                    <label className="text-xs font-bold text-[#7f939c] uppercase">BPM</label>
                                    <input
                                        type="number"
                                        min={40}
                                        max={240}
                                        value={tabBpm}
                                        onChange={(e) => setTabBpm(Number(e.target.value))}
                                        className="h-10 rounded-xl bg-[#17202b] px-3 font-mono text-sm text-[#eef4f6] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.08)] focus:shadow-[inset_0_0_0_2px_#00e5c8] focus:outline-none"
                                    />
                                </div>
                            </div>

                            <div className="flex flex-col gap-1">
                                <label className="text-xs font-bold text-[#7f939c] uppercase">ASCII Guitar Tab</label>
                                <textarea
                                    rows={7}
                                    value={tabText}
                                    onChange={(e) => setTabText(e.target.value)}
                                    spellCheck={false}
                                    className="rounded-xl bg-[#080d14] p-3 font-mono text-xs leading-relaxed text-[#eef4f6] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.08)] focus:shadow-[inset_0_0_0_2px_#00e5c8] focus:outline-none"
                                />
                            </div>

                            <button
                                type="submit"
                                disabled={busy}
                                className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-[#00e5c8] text-sm font-extrabold text-[#04050a] shadow-[0_3px_0_#00a892] disabled:opacity-50"
                            >
                                <Plus className="h-4 w-4" />
                                {busy ? 'Importing…' : 'Load & save tab'}
                            </button>
                        </form>
                    )}

                    {tab === 'upload' && (
                        <label className="flex cursor-pointer flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-[#00e5c8]/40 bg-[#00e5c8]/5 px-6 py-12 text-center transition-colors hover:border-[#00e5c8] hover:bg-[#00e5c8]/10">
                            <div className="grid h-14 w-14 place-items-center rounded-full bg-[#00e5c8]/15 text-[#00e5c8]">
                                <Upload className="h-7 w-7" />
                            </div>
                            <div className="text-base font-extrabold text-[#eef4f6]">
                                Drop a MIDI (.mid) or Tab (.txt) file
                            </div>
                            <p className="max-w-xs text-xs text-[#7f939c]">
                                Parsed directly in your browser and saved to your SQLite library for instant 3D
                                playback.
                            </p>
                            <input
                                type="file"
                                accept=".mid,.midi,.txt"
                                onChange={(e) => void handleFileUpload(e)}
                                className="hidden"
                            />
                        </label>
                    )}
                </div>
            </div>
        </div>
    );
}
