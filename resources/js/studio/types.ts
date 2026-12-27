export type StudioMode = 'learn' | 'create' | 'compose';

export type ToolId = 'looks' | 'guitar' | 'tab' | 'camera' | 'stage' | 'lights' | 'sound' | 'exports';

export type LookCategory = 'all' | 'neon' | 'realistic' | 'dark';

export type GuitarBodyType = 'superstrat' | 'dreadnought' | 'neural';

export type GuitarHandedness = 'right' | 'left';

export type GuitarMaterial = 'lacquer' | 'wood' | 'matte' | 'chrome' | 'gold' | 'holo';

export type ToneId = 'metal' | 'clean' | 'crunch' | 'acoustic' | 'lead';

export type CameraPresetId = 'hero' | 'neck' | 'overhead' | 'player' | 'orbit';

export type AspectRatio = '16:9' | '9:16';

export type NoteTechnique = 'normal' | 'hammer' | 'pull' | 'slide' | 'bend' | 'mute';

export type WahMode = 'off' | 'tab' | 'auto';

export type WhoPlaysMode = 'none' | 'hand';

export type GuitarPosePreset = 'play' | 'lean';

export type GuitarMotion = 'still' | 'breathe' | 'handheld' | 'swing' | 'turntable';

export type NoteFlashMode = 'off' | 'subtle' | 'full';

export type PickShape = 'classic' | 'pointy' | 'round';

export interface GuitarFxConfig {
    drive: number; // 0..100 %
    bass: number; // -8..+8 dB
    mid: number; // -8..+8 dB
    treble: number; // -8..+8 dB
    tight: number; // 60..260 Hz (HPF before distortion)
    bite: number; // 0..12 dB (pre-distortion presence)
    sag: number; // -30..-6 dB (compressor threshold)
    cabinet: boolean;
    studio: number; // 0..100 % (double-tracked stereo blend)
    pickNoise: number; // -18..12 dB
    fingerOff: number; // -18..12 dB
    slideSqueak: number; // -18..12 dB
    squeakFrom: number; // 1..8 frets
    humanize: number; // 0..200 %
    separation: number; // -20..80 ms
    decay: number; // 25..400 %
    sustain: number; // 0..100 % (pre-amp compressor)
    wah: WahMode;
    roomSeconds: number; // 0.3..6.0 s
    delayTimeMs: number; // 0..800 ms
    delayRepeats: number; // 0..70 %
    delayLevel: number; // 0..60 %
}

export interface GuitarNote {
    id: string;
    string: number; // 1 (high E) to 6 (low E)
    fret: number; // 0 to 24
    timeMs: number;
    durationMs: number;
    velocity?: number;
    finger?: number; // 1=index, 2=middle, 3=ring, 4=pinky
    technique?: NoteTechnique;
}

export interface SongSection {
    id: string;
    label: string;
    timeMs: number;
}

export interface CameraKeyframe {
    id: string;
    timeMs: number;
    preset: CameraPresetId;
}

export interface Song {
    id: string;
    title: string;
    artist?: string;
    bpm: number;
    durationMs: number;
    tuning: string;
    notes: GuitarNote[];
    source: 'demo' | 'saved' | 'imported';
    dbId?: number;
    sections?: SongSection[];
}

export interface StudioConfig {
    presetId: string;
    guitarBody: GuitarBodyType;
    guitarHandedness: GuitarHandedness;
    bodyColor: string;
    bodyMaterial: GuitarMaterial;
    fretboardColor: string;
    inlayColor: string;
    stringColor: string;
    stringColors: string[]; // 6 hex colors: low E (idx 0) to high e (idx 5)
    useCustomStringColors: boolean;
    noteColor: string;
    noteGlow: number; // 0..100
    stringGlow: number; // 0..100
    stringFade: number; // 0..100
    stringColorStrength: number; // 0..100
    noteFlashes: NoteFlashMode;
    flashRings: boolean;
    flashSparks: boolean;
    whoPlays: WhoPlaysMode;
    showHand: boolean;
    handOpacity: number; // 10..100
    handNumbers: boolean;
    handUseStringColors: boolean;
    handColor: string;
    posePreset: GuitarPosePreset;
    guitarTurn: number; // -180..180 deg
    guitarTilt: number; // -90..90 deg
    guitarLean: number; // -180..180 deg
    guitarMotion: GuitarMotion;
    showFingers: boolean;
    showLegato: boolean;
    showHandField: boolean;
    showFretNumbers: boolean;
    smartFingering: boolean;
    pickColor: string;
    pickShape: PickShape;
    pickFlash: boolean;
    bodyTextureDataUrl: string | null;
    showTab: boolean;
    tabPosition: 'bottom' | 'top';
    tabScale: number; // 70..130
    tabOpacity: number; // 30..100
    cameraPreset: CameraPresetId;
    cameraFov: number; // 28..65
    cameraDrift: number; // 0..100
    followNotes: boolean;
    stageBgTop: string;
    stageBgBottom: string;
    showGrid: boolean;
    floorReflection: number; // 0..100
    vignette: number; // 0..100
    keyLightColor: string;
    keyLightIntensity: number; // 0..200
    rimLightColor: string;
    rimLightIntensity: number; // 0..200
    fillLightColor: string;
    fillLightIntensity: number; // 0..200
    tone: ToneId;
    drive: number; // 0..100
    reverb: number; // 0..100
    volume: number; // 0..100
    fx: GuitarFxConfig;
    aspectRatio: AspectRatio;
    exportFps: 30 | 60;
    exportQuality: '720p' | '1080p';
    showWatermark: boolean;
}

export interface LookPreset {
    id: string;
    name: string;
    category: Exclude<LookCategory, 'all'>;
    swatchTop: string;
    swatchBottom: string;
    config: Partial<StudioConfig>;
}

export interface SavedSongRecord {
    id: number;
    title: string;
    artist: string | null;
    bpm: number;
    duration_ms: number;
    tuning: string;
    notes_json: string;
}

export interface SavedLookRecord {
    id: number;
    name: string;
    category: string;
    config_json: string;
}

export interface ChordShape {
    id: string;
    symbol: string;
    name: string;
    frets: Array<number | null>; // 6 strings: low E (idx 0) to high E (idx 5), null = muted
    fingers: Array<number | null>;
    description: string;
}

export interface LessonDefinition {
    id: string;
    level: number;
    title: string;
    subtitle: string;
    chords: string[];
    strumPattern: Array<'D' | 'U' | '-'>;
    bpm: number;
    tip: string;
}
