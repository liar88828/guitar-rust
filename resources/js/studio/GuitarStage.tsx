import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import * as THREE from 'three';

import { TabOverlay } from './TabOverlay';
import type { CameraPresetId, GuitarBodyType, GuitarNote, PickShape, StudioConfig } from './types';

export interface GuitarStageHandle {
    getCanvas: () => HTMLCanvasElement | null;
}

interface GuitarStageProps {
    config: StudioConfig;
    notes: GuitarNote[];
    currentTimeMs: number;
    bpm: number;
    isPlaying: boolean;
    countIn: number | null;
    onNoteClick?: (stringNum: number, fret: number) => void;
    compact?: boolean;
}

const SCALE_LEN = 11.2;
const NUT_X = -5.8;
const BRIDGE_X = NUT_X + SCALE_LEN; // +5.4
const NECK_LEN = 7.4;
const FRET_COUNT = 22;
const STRING_SPACING_NUT = 0.21;
const STRING_SPACING_BRIDGE = 0.26;
const STRING_GAUGES = [0.011, 0.014, 0.018, 0.025, 0.032, 0.04];

function fretX(fret: number): number {
    if (fret <= 0) return NUT_X;
    return NUT_X + SCALE_LEN * (1 - Math.pow(2, -fret / 12));
}

function stringZAtX(stringNum: number, x: number): number {
    const t = Math.max(0, Math.min(1, (x - NUT_X) / SCALE_LEN));
    const spacing = STRING_SPACING_NUT + (STRING_SPACING_BRIDGE - STRING_SPACING_NUT) * t;
    // string 1 (high E) at +Z (bottom facing viewer), string 6 (low E) at -Z (top)
    return (3.5 - stringNum) * spacing;
}

const CAMERA_TARGETS: Record<CameraPresetId, { pos: [number, number, number]; target: [number, number, number] }> = {
    hero: { pos: [0.6, 5.4, 9.6], target: [-0.2, 0.1, 0.1] },
    neck: { pos: [-2.6, 3.8, 5.4], target: [-2.2, 0.2, 0] },
    overhead: { pos: [0.1, 12.2, 0.8], target: [-0.1, 0.1, 0] },
    player: { pos: [5.8, 3.2, 4.4], target: [-2.6, 0.2, 0] },
    orbit: { pos: [-5.8, 2.7, 7.6], target: [0.4, 0.1, 0] },
};

function createBodyMesh(type: GuitarBodyType, mat: THREE.Material, accentHex: string): THREE.Group {
    const group = new THREE.Group();
    const shape = new THREE.Shape();

    if (type === 'dreadnought') {
        shape.moveTo(1.75, 0.92);
        shape.bezierCurveTo(2.1, 1.55, 3.05, 1.65, 3.7, 1.15);
        shape.bezierCurveTo(4.15, 0.8, 4.5, 1.35, 5.2, 1.88);
        shape.bezierCurveTo(6.1, 2.32, 7.25, 1.95, 7.45, 0.9);
        shape.bezierCurveTo(7.55, 0.3, 7.55, -0.3, 7.45, -0.9);
        shape.bezierCurveTo(7.25, -1.95, 6.1, -2.32, 5.2, -1.88);
        shape.bezierCurveTo(4.5, -1.35, 4.15, -0.8, 3.7, -1.15);
        shape.bezierCurveTo(3.05, -1.65, 2.1, -1.55, 1.75, -0.92);
        shape.bezierCurveTo(1.55, -0.5, 1.55, 0.5, 1.75, 0.92);
    } else if (type === 'neural') {
        shape.moveTo(1.85, 0.72);
        shape.lineTo(1.25, 1.48);
        shape.lineTo(2.75, 1.75);
        shape.lineTo(3.75, 1.05);
        shape.lineTo(4.95, 1.82);
        shape.lineTo(6.9, 1.62);
        shape.lineTo(7.55, 0.55);
        shape.lineTo(7.2, 0);
        shape.lineTo(7.55, -0.55);
        shape.lineTo(6.9, -1.62);
        shape.lineTo(4.95, -1.82);
        shape.lineTo(3.75, -1.05);
        shape.lineTo(2.75, -1.75);
        shape.lineTo(1.25, -1.48);
        shape.lineTo(1.85, -0.72);
        shape.closePath();
    } else {
        // Superstrat double-cutaway
        shape.moveTo(1.85, 0.65);
        shape.bezierCurveTo(1.4, 1.28, 1.55, 1.72, 2.1, 1.65);
        shape.bezierCurveTo(2.55, 1.58, 2.9, 1.15, 3.2, 1.15);
        shape.bezierCurveTo(3.55, 1.15, 3.85, 1.42, 4.35, 1.78);
        shape.bezierCurveTo(5.15, 2.28, 6.65, 2.05, 7.1, 1.05);
        shape.bezierCurveTo(7.35, 0.45, 7.35, -0.45, 7.1, -1.05);
        shape.bezierCurveTo(6.65, -2.05, 5.15, -2.28, 4.35, -1.78);
        shape.bezierCurveTo(3.85, -1.42, 3.55, -1.15, 3.2, -1.15);
        shape.bezierCurveTo(2.75, -1.15, 2.35, -1.52, 1.9, -1.58);
        shape.bezierCurveTo(1.38, -1.65, 1.38, -1.08, 1.85, -0.65);
        shape.closePath();
    }

    const depth = type === 'dreadnought' ? 0.96 : 0.46;
    const geom = new THREE.ExtrudeGeometry(shape, {
        depth,
        bevelEnabled: true,
        bevelThickness: type === 'neural' ? 0.05 : 0.1,
        bevelSize: type === 'neural' ? 0.04 : 0.08,
        bevelSegments: type === 'neural' ? 2 : 5,
    });
    geom.rotateX(Math.PI / 2);

    const body = new THREE.Mesh(geom, mat);
    body.position.y = type === 'dreadnought' ? 0.02 : 0.04;
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    const accentMat = new THREE.MeshStandardMaterial({
        color: accentHex,
        emissive: accentHex,
        emissiveIntensity: type === 'neural' ? 1.5 : 0.25,
        metalness: 0.7,
        roughness: 0.25,
    });

    if (type === 'dreadnought') {
        // Soundhole + rosette
        const hole = new THREE.Mesh(
            new THREE.CylinderGeometry(0.76, 0.76, 0.04, 48),
            new THREE.MeshBasicMaterial({ color: '#050404' }),
        );
        hole.position.set(3.25, 0.13, 0);
        group.add(hole);

        const rosette = new THREE.Mesh(
            new THREE.RingGeometry(0.79, 0.9, 48),
            new THREE.MeshStandardMaterial({ color: '#d7b483', roughness: 0.45 }),
        );
        rosette.rotation.x = -Math.PI / 2;
        rosette.position.set(3.25, 0.155, 0);
        group.add(rosette);

        // Acoustic bridge
        const acBridge = new THREE.Mesh(
            new THREE.BoxGeometry(0.32, 0.16, 1.85),
            new THREE.MeshStandardMaterial({ color: '#1b110d', roughness: 0.4 }),
        );
        acBridge.position.set(BRIDGE_X, 0.18, 0);
        acBridge.castShadow = true;
        group.add(acBridge);

        const saddle = new THREE.Mesh(
            new THREE.BoxGeometry(0.06, 0.09, 1.55),
            new THREE.MeshStandardMaterial({ color: '#efe9dc', roughness: 0.25 }),
        );
        saddle.position.set(BRIDGE_X - 0.05, 0.27, 0);
        group.add(saddle);
    } else {
        // Electric pickups
        const darkMetal = new THREE.MeshStandardMaterial({ color: '#12151c', metalness: 0.8, roughness: 0.28 });
        const poleMat = new THREE.MeshStandardMaterial({ color: '#d2dae2', metalness: 0.95, roughness: 0.18 });
        [2.72, 4.32].forEach((px) => {
            const frame = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.1, 1.54), darkMetal);
            frame.position.set(px, 0.17, 0);
            frame.castShadow = true;
            group.add(frame);

            for (let i = 0; i < 6; i++) {
                const pz = (2.5 - i) * 0.22;
                const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.04, 12), poleMat);
                pole.position.set(px - 0.13, 0.23, pz);
                group.add(pole);
                const pole2 = pole.clone();
                pole2.position.x = px + 0.13;
                group.add(pole2);
            }
        });

        // Electric bridge
        const bridgeBase = new THREE.Mesh(
            new THREE.BoxGeometry(0.68, 0.14, 1.62),
            new THREE.MeshStandardMaterial({ color: '#9eaab6', metalness: 0.92, roughness: 0.22 }),
        );
        bridgeBase.position.set(BRIDGE_X, 0.18, 0);
        bridgeBase.castShadow = true;
        group.add(bridgeBase);

        // Knobs
        const knobMat = new THREE.MeshStandardMaterial({ color: '#161b22', metalness: 0.85, roughness: 0.24 });
        [
            [5.25, 1.16],
            [6.02, 1.38],
        ].forEach(([kx, kz]) => {
            const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.21, 0.18, 24), knobMat);
            knob.position.set(kx, 0.21, kz);
            knob.castShadow = true;
            group.add(knob);
            const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.02, 24), accentMat);
            cap.position.set(kx, 0.305, kz);
            group.add(cap);
        });

        if (type === 'neural') {
            // Glowing edge strip on Neural body
            const strip = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.04, 0.05), accentMat);
            strip.position.set(4.5, 0.11, -1.62);
            strip.rotation.y = 0.05;
            group.add(strip);
            const strip2 = strip.clone();
            strip2.position.z = 1.62;
            strip2.rotation.y = -0.05;
            group.add(strip2);
        }
    }

    return group;
}

function createPickGeometry(shapeType: PickShape): THREE.ExtrudeGeometry {
    const pickShape = new THREE.Shape();
    if (shapeType === 'pointy') {
        pickShape.moveTo(0, 0.24);
        pickShape.quadraticCurveTo(0.22, 0.16, 0.12, -0.04);
        pickShape.lineTo(0, -0.32);
        pickShape.lineTo(-0.12, -0.04);
        pickShape.quadraticCurveTo(-0.22, 0.16, 0, 0.24);
    } else if (shapeType === 'round') {
        pickShape.absarc(0, 0, 0.22, 0, Math.PI * 2, false);
    } else {
        pickShape.moveTo(0, 0.22);
        pickShape.quadraticCurveTo(0.24, 0.14, 0.16, -0.06);
        pickShape.lineTo(0, -0.26);
        pickShape.lineTo(-0.16, -0.06);
        pickShape.quadraticCurveTo(-0.24, 0.14, 0, 0.22);
    }
    const geom = new THREE.ExtrudeGeometry(pickShape, { depth: 0.04, bevelEnabled: false });
    geom.rotateX(Math.PI / 2);
    return geom;
}

function getActiveStringColor(cfg: StudioConfig, stringNum: number): string {
    if (!cfg.useCustomStringColors) return cfg.noteColor;
    const idx = Math.max(0, Math.min(5, 6 - stringNum));
    return cfg.stringColors[idx] ?? cfg.noteColor;
}

function createFretLabelSprite(fret: number): THREE.Sprite {
    const canvas = document.createElement('canvas');
    canvas.width = 96;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    if (ctx) {
        ctx.clearRect(0, 0, 96, 64);
        ctx.fillStyle = 'rgba(4, 5, 10, 0.72)';
        ctx.beginPath();
        ctx.roundRect(14, 10, 68, 44, 14);
        ctx.fill();
        ctx.fillStyle = '#d4e2e8';
        ctx.font = 'bold 30px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(fret), 48, 33);
    }
    const tex = new THREE.CanvasTexture(canvas);
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(0.46, 0.31, 1);
    return sprite;
}

interface HandRig {
    group: THREE.Group;
    palmMat: THREE.MeshStandardMaterial;
    fingerMats: THREE.MeshStandardMaterial[];
    fingerTips: THREE.Mesh[];
    fingerGroups: THREE.Group[];
    tipSprites: THREE.Sprite[];
    baseX: number;
}

function createHandRig(): HandRig {
    const group = new THREE.Group();
    const palmMat = new THREE.MeshStandardMaterial({
        color: '#9aa6b0',
        emissive: '#9aa6b0',
        emissiveIntensity: 0.35,
        transparent: true,
        opacity: 0.68,
        roughness: 0.3,
        metalness: 0.25,
    });

    const palm = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.16, 0.56), palmMat);
    palm.position.set(0, 0.68, 0.88);
    palm.rotation.x = 0.28;
    group.add(palm);

    const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.42, 6, 12), palmMat);
    thumb.rotation.x = Math.PI / 2;
    thumb.position.set(-0.32, 0.22, -0.78);
    group.add(thumb);

    const fingerMats: THREE.MeshStandardMaterial[] = [];
    const fingerTips: THREE.Mesh[] = [];
    const fingerGroups: THREE.Group[] = [];
    const tipSprites: THREE.Sprite[] = [];

    for (let i = 0; i < 4; i++) {
        const fg = new THREE.Group();
        const fMat = palmMat.clone();
        const xOff = -0.45 + i * 0.3;

        const seg = new THREE.Mesh(new THREE.CapsuleGeometry(0.082, 0.62, 6, 12), fMat);
        seg.rotation.x = Math.PI / 2 + 0.32;
        seg.position.set(xOff, 0.62, 0.44);
        fg.add(seg);

        const tip = new THREE.Mesh(new THREE.SphereGeometry(0.105, 14, 14), fMat);
        tip.position.set(xOff, 0.36, 0.08);
        fg.add(tip);

        const spr = createFingerSprite(i + 1, '#00e5c8');
        spr.position.set(xOff, 0.62, 0.08);
        spr.scale.set(0.28, 0.28, 1);
        fg.add(spr);

        group.add(fg);
        fingerMats.push(fMat);
        fingerTips.push(tip);
        fingerGroups.push(fg);
        tipSprites.push(spr);
    }

    group.visible = false;
    return { group, palmMat, fingerMats, fingerTips, fingerGroups, tipSprites, baseX: -2.2 };
}

interface SparkParticle {
    mesh: THREE.Mesh;
    vel: THREE.Vector3;
    life: number;
    maxLife: number;
}

function createFingerSprite(finger: number, color: string): THREE.Sprite {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    if (ctx) {
        ctx.clearRect(0, 0, 128, 128);
        ctx.beginPath();
        ctx.arc(64, 64, 48, 0, Math.PI * 2);
        ctx.fillStyle = '#04050a';
        ctx.fill();
        ctx.lineWidth = 8;
        ctx.strokeStyle = color;
        ctx.stroke();
        ctx.fillStyle = '#eef4f6';
        ctx.font = 'bold 58px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(finger), 64, 68);
    }
    const tex = new THREE.CanvasTexture(canvas);
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(0.32, 0.32, 1);
    return sprite;
}

export const GuitarStage = forwardRef<GuitarStageHandle, GuitarStageProps>(function GuitarStage(
    { config, notes, currentTimeMs, bpm, isPlaying, countIn, onNoteClick, compact = false },
    ref,
) {
    const containerRef = useRef<HTMLDivElement>(null);
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const latestRef = useRef({ config, notes, currentTimeMs, bpm, isPlaying });
    latestRef.current = { config, notes, currentTimeMs, bpm, isPlaying };

    const onNoteClickRef = useRef(onNoteClick);
    onNoteClickRef.current = onNoteClick;

    const sceneRefs = useRef<{
        scene: THREE.Scene;
        camera: THREE.PerspectiveCamera;
        renderer: THREE.WebGLRenderer;
        guitarGroup: THREE.Group;
        bodyHolder: THREE.Group;
        fretboardMat: THREE.MeshStandardMaterial;
        inlayMat: THREE.MeshStandardMaterial;
        stringMeshes: THREE.Mesh[];
        stringMats: THREE.MeshStandardMaterial[];
        keyLight: THREE.DirectionalLight;
        rimLight: THREE.DirectionalLight;
        fillLight: THREE.PointLight;
        gridHelper: THREE.GridHelper;
        floorMat: THREE.MeshStandardMaterial;
        markersGroup: THREE.Group;
        fretNumbersGroup: THREE.Group;
        handRig: HandRig;
        sparksGroup: THREE.Group;
        sparkPool: SparkParticle[];
        seenNoteIds: Set<string>;
        bodyTextureUrl: string | null;
        bodyTexture: THREE.Texture | null;
        pickMesh: THREE.Mesh;
        pickMat: THREE.MeshStandardMaterial;
        builtPickShape: PickShape;
        builtBodyKey: string;
        orbitYaw: number;
        orbitPitch: number;
        orbitDist: number;
        dragging: boolean;
        lastX: number;
        lastY: number;
        pointerMoved: boolean;
        fretboardPlane: THREE.Mesh;
        fingerSprites: Map<string, THREE.Sprite>;
    } | null>(null);

    useImperativeHandle(ref, () => ({
        getCanvas: () => canvasRef.current,
    }));

    useEffect(() => {
        const container = containerRef.current;
        if (!container) return;

        const width = Math.max(240, container.clientWidth);
        const height = Math.max(180, container.clientHeight);

        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(config.cameraFov, width / height, 0.1, 100);
        camera.position.set(...CAMERA_TARGETS.hero.pos);

        const renderer = new THREE.WebGLRenderer({
            antialias: true,
            alpha: true,
            preserveDrawingBuffer: true,
            powerPreference: 'high-performance',
        });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.setSize(width, height, false);
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.08;
        renderer.domElement.style.width = '100%';
        renderer.domElement.style.height = '100%';
        renderer.domElement.style.display = 'block';
        renderer.domElement.style.cursor = 'grab';
        renderer.domElement.style.touchAction = 'none';

        container.innerHTML = '';
        container.appendChild(renderer.domElement);
        canvasRef.current = renderer.domElement;

        // Lights
        const ambient = new THREE.AmbientLight('#b8d0e0', 0.48);
        scene.add(ambient);

        const hemi = new THREE.HemisphereLight('#d6e8ff', '#101824', 0.55);
        scene.add(hemi);

        const keyLight = new THREE.DirectionalLight(config.keyLightColor, config.keyLightIntensity / 100);
        keyLight.position.set(4, 10, 7);
        keyLight.castShadow = true;
        keyLight.shadow.mapSize.set(1024, 1024);
        keyLight.shadow.camera.near = 1;
        keyLight.shadow.camera.far = 28;
        keyLight.shadow.camera.left = -10;
        keyLight.shadow.camera.right = 10;
        keyLight.shadow.camera.top = 6;
        keyLight.shadow.camera.bottom = -6;
        scene.add(keyLight);

        const rimLight = new THREE.DirectionalLight(config.rimLightColor, config.rimLightIntensity / 100);
        rimLight.position.set(-8, 6, -7);
        scene.add(rimLight);

        const fillLight = new THREE.PointLight(config.fillLightColor, (config.fillLightIntensity / 100) * 18, 26);
        fillLight.position.set(-3, 4.2, 6);
        scene.add(fillLight);

        // Floor & Grid
        const floorMat = new THREE.MeshStandardMaterial({
            color: '#080e16',
            metalness: 0.65,
            roughness: 0.35,
            transparent: true,
            opacity: 0.72,
        });
        const floor = new THREE.Mesh(new THREE.CircleGeometry(28, 64), floorMat);
        floor.rotation.x = -Math.PI / 2;
        floor.position.y = -1.25;
        floor.receiveShadow = true;
        scene.add(floor);

        const gridHelper = new THREE.GridHelper(30, 30, '#00e5c8', '#163040');
        gridHelper.position.y = -1.24;
        const gridMats = Array.isArray(gridHelper.material) ? gridHelper.material : [gridHelper.material];
        gridMats.forEach((m) => {
            m.transparent = true;
            m.opacity = 0.24;
        });
        scene.add(gridHelper);

        // Guitar root
        const guitarGroup = new THREE.Group();
        guitarGroup.position.set(0, 0.25, 0);
        guitarGroup.rotation.x = 0.14;
        scene.add(guitarGroup);

        const bodyHolder = new THREE.Group();
        guitarGroup.add(bodyHolder);

        // Neck
        const neckMat = new THREE.MeshStandardMaterial({ color: '#c89b6e', roughness: 0.55, metalness: 0.06 });
        const neck = new THREE.Mesh(new THREE.BoxGeometry(NECK_LEN + 0.5, 0.28, 1.32), neckMat);
        neck.position.set(NUT_X + NECK_LEN / 2 + 0.15, -0.02, 0);
        neck.castShadow = true;
        neck.receiveShadow = true;
        guitarGroup.add(neck);

        // Fretboard
        const fretboardMat = new THREE.MeshStandardMaterial({
            color: config.fretboardColor,
            roughness: 0.48,
            metalness: 0.08,
        });
        const fretboard = new THREE.Mesh(new THREE.BoxGeometry(NECK_LEN + 0.9, 0.12, 1.36), fretboardMat);
        fretboard.position.set(NUT_X + (NECK_LEN + 0.9) / 2, 0.14, 0);
        fretboard.receiveShadow = true;
        fretboard.castShadow = true;
        guitarGroup.add(fretboard);

        // Invisible clickable fretboard plane for raycasting
        const fretboardPlane = new THREE.Mesh(
            new THREE.PlaneGeometry(NECK_LEN + 0.9, 1.48),
            new THREE.MeshBasicMaterial({ visible: false }),
        );
        fretboardPlane.rotation.x = -Math.PI / 2;
        fretboardPlane.position.set(NUT_X + (NECK_LEN + 0.9) / 2, 0.215, 0);
        guitarGroup.add(fretboardPlane);

        // Nut
        const nut = new THREE.Mesh(
            new THREE.BoxGeometry(0.11, 0.14, 1.38),
            new THREE.MeshStandardMaterial({ color: '#eee8da', roughness: 0.25 }),
        );
        nut.position.set(NUT_X, 0.21, 0);
        guitarGroup.add(nut);

        // Fret wires & inlays
        const fretMat = new THREE.MeshStandardMaterial({ color: '#d0d8e0', metalness: 0.92, roughness: 0.22 });
        const inlayMat = new THREE.MeshStandardMaterial({
            color: config.inlayColor,
            emissive: config.inlayColor,
            emissiveIntensity: 0.65,
            roughness: 0.25,
            metalness: 0.35,
        });

        const singleInlays = new Set([3, 5, 7, 9, 15, 17, 19, 21]);
        for (let f = 1; f <= FRET_COUNT; f++) {
            const x = fretX(f);
            const wire = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.05, 1.36), fretMat);
            wire.position.set(x, 0.21, 0);
            guitarGroup.add(wire);

            const midX = (fretX(f - 1) + x) / 2;
            if (singleInlays.has(f)) {
                const dot = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.02, 20), inlayMat);
                dot.position.set(midX, 0.205, 0);
                guitarGroup.add(dot);
            } else if (f === 12) {
                [-0.31, 0.31].forEach((dz) => {
                    const dot = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.02, 20), inlayMat);
                    dot.position.set(midX, 0.205, dz);
                    guitarGroup.add(dot);
                });
            }
        }

        // Headstock + 6 tuners
        const headShape = new THREE.Shape();
        headShape.moveTo(0, -0.66);
        headShape.lineTo(-2.15, -0.78);
        headShape.lineTo(-2.35, -0.1);
        headShape.lineTo(-1.85, 0.62);
        headShape.lineTo(0, 0.66);
        headShape.closePath();

        const headGeom = new THREE.ExtrudeGeometry(headShape, {
            depth: 0.26,
            bevelEnabled: true,
            bevelThickness: 0.03,
            bevelSize: 0.03,
            bevelSegments: 2,
        });
        headGeom.rotateX(Math.PI / 2);
        const head = new THREE.Mesh(headGeom, neckMat);
        head.position.set(NUT_X - 0.02, 0.14, 0);
        head.castShadow = true;
        guitarGroup.add(head);

        const tunerMat = new THREE.MeshStandardMaterial({ color: '#d0dae4', metalness: 0.94, roughness: 0.2 });
        for (let i = 0; i < 6; i++) {
            const tx = NUT_X - 0.42 - i * 0.29;
            const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.22, 16), tunerMat);
            post.position.set(tx, 0.22, -0.45 + i * 0.06);
            guitarGroup.add(post);

            const peg = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.07, 0.28), tunerMat);
            peg.position.set(tx, 0.08, -0.92);
            guitarGroup.add(peg);
        }

        // Strings
        const stringMeshes: THREE.Mesh[] = [];
        const stringMats: THREE.MeshStandardMaterial[] = [];
        for (let s = 1; s <= 6; s++) {
            const mat = new THREE.MeshStandardMaterial({
                color: config.stringColor,
                emissive: config.noteColor,
                emissiveIntensity: 0,
                metalness: 0.9,
                roughness: 0.22,
            });
            const zNut = stringZAtX(s, NUT_X);
            const zBr = stringZAtX(s, BRIDGE_X);
            const midZ = (zNut + zBr) / 2;
            const angle = Math.atan2(zBr - zNut, SCALE_LEN);

            const geom = new THREE.CylinderGeometry(STRING_GAUGES[s - 1], STRING_GAUGES[s - 1], SCALE_LEN, 8);
            geom.rotateZ(Math.PI / 2);
            const mesh = new THREE.Mesh(geom, mat);
            mesh.position.set((NUT_X + BRIDGE_X) / 2, 0.275, midZ);
            mesh.rotation.y = -angle;
            guitarGroup.add(mesh);

            stringMeshes.push(mesh);
            stringMats.push(mat);
        }

        // Active markers group
        const markersGroup = new THREE.Group();
        guitarGroup.add(markersGroup);

        // Fret number labels along bottom edge of neck
        const fretNumbersGroup = new THREE.Group();
        [1, 3, 5, 7, 9, 12, 15, 17, 19, 21].forEach((f) => {
            const spr = createFretLabelSprite(f);
            spr.position.set((fretX(f - 1) + fretX(f)) / 2, 0.28, 0.96);
            fretNumbersGroup.add(spr);
        });
        fretNumbersGroup.visible = false;
        guitarGroup.add(fretNumbersGroup);

        // Procedural fretting hand rig
        const handRig = createHandRig();
        guitarGroup.add(handRig.group);

        // Spark particle burst pool
        const sparksGroup = new THREE.Group();
        guitarGroup.add(sparksGroup);
        const sparkGeom = new THREE.SphereGeometry(0.045, 8, 8);
        const sparkPool: SparkParticle[] = Array.from({ length: 48 }, () => {
            const mat = new THREE.MeshBasicMaterial({ color: config.noteColor, transparent: true, opacity: 0 });
            const mesh = new THREE.Mesh(sparkGeom, mat);
            mesh.visible = false;
            sparksGroup.add(mesh);
            return { mesh, vel: new THREE.Vector3(), life: 0, maxLife: 0.45 };
        });

        // Glowing animated pick
        const pickGeom = createPickGeometry(config.pickShape);
        const pickMat = new THREE.MeshStandardMaterial({
            color: config.pickColor,
            emissive: config.pickColor,
            emissiveIntensity: 0.85,
            metalness: 0.3,
            roughness: 0.2,
            transparent: true,
            opacity: 0.94,
        });
        const pickMesh = new THREE.Mesh(pickGeom, pickMat);
        pickMesh.position.set(3.4, 0.65, 0);
        pickMesh.visible = false;
        guitarGroup.add(pickMesh);

        const state = {
            scene,
            camera,
            renderer,
            guitarGroup,
            bodyHolder,
            fretboardMat,
            inlayMat,
            stringMeshes,
            stringMats,
            keyLight,
            rimLight,
            fillLight,
            gridHelper,
            floorMat,
            markersGroup,
            fretNumbersGroup,
            handRig,
            sparksGroup,
            sparkPool,
            seenNoteIds: new Set<string>(),
            bodyTextureUrl: null as string | null,
            bodyTexture: null as THREE.Texture | null,
            pickMesh,
            pickMat,
            builtPickShape: config.pickShape,
            builtBodyKey: '',
            orbitYaw: 0,
            orbitPitch: 0,
            orbitDist: 0,
            dragging: false,
            lastX: 0,
            lastY: 0,
            pointerMoved: false,
            fretboardPlane,
            fingerSprites: new Map<string, THREE.Sprite>(),
        };
        sceneRefs.current = state;

        // Pointer interaction (orbit + click-to-pluck)
        const dom = renderer.domElement;
        const raycaster = new THREE.Raycaster();
        const pointer = new THREE.Vector2();

        const onPointerDown = (e: PointerEvent) => {
            state.dragging = true;
            state.lastX = e.clientX;
            state.lastY = e.clientY;
            state.pointerMoved = false;
            dom.style.cursor = 'grabbing';
            dom.setPointerCapture(e.pointerId);
        };

        const onPointerMove = (e: PointerEvent) => {
            if (!state.dragging) return;
            const dx = e.clientX - state.lastX;
            const dy = e.clientY - state.lastY;
            if (Math.abs(dx) + Math.abs(dy) > 3) state.pointerMoved = true;
            state.lastX = e.clientX;
            state.lastY = e.clientY;
            state.orbitYaw -= dx * 0.008;
            state.orbitPitch = Math.max(-0.55, Math.min(0.65, state.orbitPitch + dy * 0.006));
        };

        const onPointerUp = (e: PointerEvent) => {
            state.dragging = false;
            dom.style.cursor = 'grab';
            if (!state.pointerMoved && onNoteClickRef.current) {
                const rect = dom.getBoundingClientRect();
                pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
                pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
                raycaster.setFromCamera(pointer, camera);
                const hits = raycaster.intersectObject(fretboardPlane);
                if (hits.length > 0) {
                    const local = guitarGroup.worldToLocal(hits[0].point.clone());
                    let clickedFret = 0;
                    for (let f = 1; f <= FRET_COUNT; f++) {
                        if (local.x <= fretX(f)) {
                            clickedFret = f;
                            break;
                        }
                        clickedFret = f;
                    }
                    let bestString = 1;
                    let bestDist = Infinity;
                    for (let s = 1; s <= 6; s++) {
                        const d = Math.abs(local.z - stringZAtX(s, local.x));
                        if (d < bestDist) {
                            bestDist = d;
                            bestString = s;
                        }
                    }
                    onNoteClickRef.current(bestString, clickedFret);
                }
            }
        };

        const onWheel = (e: WheelEvent) => {
            e.preventDefault();
            state.orbitDist = Math.max(-3.5, Math.min(6, state.orbitDist + e.deltaY * 0.004));
        };

        dom.addEventListener('pointerdown', onPointerDown);
        dom.addEventListener('pointermove', onPointerMove);
        dom.addEventListener('pointerup', onPointerUp);
        dom.addEventListener('pointercancel', onPointerUp);
        dom.addEventListener('wheel', onWheel, { passive: false });

        const ro = new ResizeObserver(() => {
            const w = Math.max(200, container.clientWidth);
            const h = Math.max(150, container.clientHeight);
            camera.aspect = w / h;
            camera.updateProjectionMatrix();
            renderer.setSize(w, h, false);
        });
        ro.observe(container);

        // Reusable marker pool
        const sphereGeom = new THREE.SphereGeometry(0.18, 20, 20);
        const ringGeom = new THREE.RingGeometry(0.22, 0.29, 28);
        ringGeom.rotateX(-Math.PI / 2);

        const targetPos = new THREE.Vector3();
        const targetLook = new THREE.Vector3();
        const curLook = new THREE.Vector3(-0.2, 0.1, 0.1);
        const texLoader = new THREE.TextureLoader();
        let lastFrameMs = performance.now();
        let rafId = 0;

        const spawnSparks = (x: number, y: number, z: number, colorHex: string, count: number) => {
            let spawned = 0;
            for (const p of sparkPool) {
                if (p.life > 0) continue;
                p.life = 0.36 + Math.random() * 0.2;
                p.maxLife = p.life;
                p.mesh.position.set(x, y, z);
                const ang = Math.random() * Math.PI * 2;
                const spd = 1.1 + Math.random() * 1.9;
                p.vel.set(Math.cos(ang) * spd, 1.4 + Math.random() * 1.6, Math.sin(ang) * spd);
                const m = p.mesh.material as THREE.MeshBasicMaterial;
                m.color.set(colorHex);
                m.opacity = 1;
                p.mesh.visible = true;
                spawned++;
                if (spawned >= count) break;
            }
        };

        const animate = (nowMs: number) => {
            rafId = requestAnimationFrame(animate);
            const dtSec = Math.min(0.05, Math.max(0.001, (nowMs - lastFrameMs) / 1000));
            lastFrameMs = nowMs;
            const { config: cfg, notes: songNotes, currentTimeMs: playMs, isPlaying: playing } = latestRef.current;

            // Load/dispose custom guitar body picture
            if (cfg.bodyTextureDataUrl !== state.bodyTextureUrl) {
                if (state.bodyTexture) {
                    state.bodyTexture.dispose();
                    state.bodyTexture = null;
                }
                state.bodyTextureUrl = cfg.bodyTextureDataUrl;
                state.builtBodyKey = '';
                if (cfg.bodyTextureDataUrl) {
                    const loaded = texLoader.load(cfg.bodyTextureDataUrl);
                    loaded.colorSpace = THREE.SRGBColorSpace;
                    loaded.wrapS = THREE.ClampToEdgeWrapping;
                    loaded.wrapT = THREE.ClampToEdgeWrapping;
                    loaded.repeat.set(1 / 6.2, 1 / 4.4);
                    loaded.offset.set(-1.3 / 6.2, 0.5);
                    state.bodyTexture = loaded;
                }
            }

            // Rebuild body only when style/material/color/accent/texture changes
            const bodyKey = `${cfg.guitarBody}|${cfg.bodyColor}|${cfg.bodyMaterial}|${cfg.inlayColor}|${cfg.bodyTextureDataUrl ? 'tex' : 'notex'}`;
            if (state.builtBodyKey !== bodyKey) {
                state.builtBodyKey = bodyKey;
                while (bodyHolder.children.length > 0) {
                    bodyHolder.remove(bodyHolder.children[0]);
                }
                const matProps: THREE.MeshStandardMaterialParameters = {
                    color: state.bodyTexture ? '#ffffff' : cfg.bodyColor,
                    map: state.bodyTexture ?? undefined,
                    metalness:
                        cfg.bodyMaterial === 'chrome' || cfg.bodyMaterial === 'gold'
                            ? 0.92
                            : cfg.bodyMaterial === 'holo'
                              ? 0.72
                              : 0.22,
                    roughness:
                        cfg.bodyMaterial === 'matte'
                            ? 0.78
                            : cfg.bodyMaterial === 'wood'
                              ? 0.56
                              : cfg.bodyMaterial === 'chrome'
                                ? 0.14
                                : cfg.bodyMaterial === 'gold'
                                  ? 0.2
                                  : 0.18,
                };
                if (!state.bodyTexture && cfg.bodyMaterial === 'gold') {
                    matProps.color = '#d9aa38';
                } else if (cfg.bodyMaterial === 'holo') {
                    matProps.emissive = '#6e22c4';
                    matProps.emissiveIntensity = 0.25;
                }
                const bodyMat = new THREE.MeshStandardMaterial(matProps);
                bodyHolder.add(createBodyMesh(cfg.guitarBody, bodyMat, cfg.inlayColor));
            }

            // Rebuild pick geometry only when shape changes
            if (state.builtPickShape !== cfg.pickShape) {
                state.builtPickShape = cfg.pickShape;
                pickMesh.geometry.dispose();
                pickMesh.geometry = createPickGeometry(cfg.pickShape);
            }

            // Apply guitar pose & motion
            const deg = Math.PI / 180;
            const tSec = nowMs * 0.001;
            let motionX = 0;
            let motionY = 0;
            let motionZ = 0;
            let floatY = 0;
            if (cfg.guitarMotion === 'breathe') {
                floatY = Math.sin(tSec * 1.15) * 0.16;
                motionX = Math.sin(tSec * 0.8) * 0.035;
                motionZ = Math.cos(tSec * 0.65) * 0.025;
            } else if (cfg.guitarMotion === 'handheld') {
                floatY = Math.sin(tSec * 1.7) * 0.06;
                motionX = Math.sin(tSec * 2.1) * 0.028 + Math.sin(tSec * 4.3) * 0.008;
                motionY = Math.cos(tSec * 1.45) * 0.04;
                motionZ = Math.sin(tSec * 1.9) * 0.022;
            } else if (cfg.guitarMotion === 'swing') {
                motionY = Math.sin(tSec * 0.95) * 0.24;
                motionZ = Math.sin(tSec * 0.95) * 0.05;
            } else if (cfg.guitarMotion === 'turntable') {
                motionY = tSec * 0.48;
            }
            guitarGroup.position.set(0, 0.25 + floatY, 0);
            guitarGroup.scale.set(cfg.guitarHandedness === 'left' ? -1 : 1, 1, 1);
            guitarGroup.rotation.set(
                cfg.guitarTilt * deg + motionX,
                cfg.guitarTurn * deg + motionY,
                cfg.guitarLean * deg + motionZ,
            );

            // Fret numbers visibility
            fretNumbersGroup.visible = cfg.showFretNumbers;

            // Update materials & lights
            const glowAmt = cfg.stringGlow / 100;
            const colorStrength = cfg.stringColorStrength / 100;
            const fadeMs = 90 + (cfg.stringFade / 100) * 620;
            fretboardMat.color.set(cfg.fretboardColor);
            inlayMat.color.set(cfg.inlayColor);
            inlayMat.emissive.set(cfg.inlayColor);
            inlayMat.emissiveIntensity = (cfg.noteGlow / 100) * 0.75;
            keyLight.color.set(cfg.keyLightColor);
            keyLight.intensity = cfg.keyLightIntensity / 100;
            rimLight.color.set(cfg.rimLightColor);
            rimLight.intensity = cfg.rimLightIntensity / 100;
            fillLight.color.set(cfg.fillLightColor);
            fillLight.intensity = (cfg.fillLightIntensity / 100) * 18;
            gridHelper.visible = cfg.showGrid;
            floorMat.roughness = 0.72 - (cfg.floorReflection / 100) * 0.58;
            floorMat.metalness = 0.2 + (cfg.floorReflection / 100) * 0.7;

            if (Math.abs(camera.fov - cfg.cameraFov) > 0.1) {
                camera.fov += (cfg.cameraFov - camera.fov) * 0.15;
                camera.updateProjectionMatrix();
            }

            // Active notes
            const activeNotes = songNotes.filter((n) => playMs >= n.timeMs - 30 && playMs <= n.timeMs + n.durationMs);
            if (!playing && playMs < 40) {
                state.seenNoteIds.clear();
            }

            // Animate strings vibration + per-string color
            const baseStrCol = new THREE.Color(cfg.stringColor);
            for (let s = 1; s <= 6; s++) {
                const mat = stringMats[s - 1];
                const mesh = stringMeshes[s - 1];
                const activeForString = activeNotes.find((n) => n.string === s);
                const targetHex = getActiveStringColor(cfg, s);
                const strAccent = new THREE.Color(targetHex);
                const blendedIdle = baseStrCol.clone().lerp(strAccent, cfg.useCustomStringColors ? colorStrength : 0);
                const blendedActive = baseStrCol.clone().lerp(strAccent, colorStrength);

                mat.color.copy(activeForString ? blendedActive : blendedIdle);
                mat.emissive.copy(strAccent);
                if (activeForString) {
                    const age = Math.max(0, playMs - activeForString.timeMs);
                    const decay = Math.exp(-age / fadeMs);
                    mat.emissiveIntensity = glowAmt * (1.35 * decay + 0.35);
                    const vib = Math.sin(nowMs * 0.16 + s * 1.7) * 0.055 * decay;
                    const zNut = stringZAtX(s, NUT_X);
                    const zBr = stringZAtX(s, BRIDGE_X);
                    mesh.position.z = (zNut + zBr) / 2 + vib;
                } else {
                    const decayFactor = 0.78 + (cfg.stringFade / 100) * 0.18;
                    mat.emissiveIntensity *= decayFactor;
                    const zNut = stringZAtX(s, NUT_X);
                    const zBr = stringZAtX(s, BRIDGE_X);
                    mesh.position.z = (zNut + zBr) / 2;
                }
            }

            // Update spark particles
            for (const p of sparkPool) {
                if (p.life <= 0) continue;
                p.life -= dtSec;
                if (p.life <= 0) {
                    p.mesh.visible = false;
                    continue;
                }
                p.vel.y -= 5.8 * dtSec;
                p.mesh.position.addScaledVector(p.vel, dtSec);
                const m = p.mesh.material as THREE.MeshBasicMaterial;
                m.opacity = Math.max(0, p.life / p.maxLife);
            }

            // Rebuild active fret glow markers cleanly and dispose transient materials
            while (markersGroup.children.length > 0) {
                const child = markersGroup.children[0] as THREE.Mesh;
                markersGroup.remove(child);
                if (child.isMesh && child.geometry !== sphereGeom && child.geometry !== ringGeom) {
                    child.geometry.dispose();
                }
                if (child.isMesh && child.material instanceof THREE.Material) {
                    child.material.dispose();
                }
            }

            const flashMul = cfg.noteFlashes === 'off' ? 0 : cfg.noteFlashes === 'subtle' ? 0.45 : 1;
            let avgNoteX = -1.2;

            // Update procedural fretting hand rig
            const showHandRig = cfg.whoPlays === 'hand' || cfg.showHand;
            handRig.group.visible = showHandRig;
            if (showHandRig) {
                const fretted = activeNotes.filter((n) => n.fret > 0);
                const targetHandX =
                    fretted.length > 0
                        ? fretted.reduce((sum, n) => sum + (fretX(n.fret - 1) + fretX(n.fret)) / 2, 0) / fretted.length
                        : handRig.baseX;
                handRig.baseX += (targetHandX - handRig.baseX) * 0.18;
                handRig.group.position.set(handRig.baseX, 0, 0);

                const handAlpha = Math.max(0.1, Math.min(1, cfg.handOpacity / 100));
                handRig.palmMat.color.set(cfg.handColor);
                handRig.palmMat.emissive.set(cfg.handColor);
                handRig.palmMat.opacity = handAlpha * 0.72;

                for (let f = 0; f < 4; f++) {
                    const fingerNum = f + 1;
                    const noteForFinger = activeNotes.find((n) => n.finger === fingerNum);
                    const fMat = handRig.fingerMats[f];
                    const tintHex =
                        cfg.handUseStringColors && noteForFinger
                            ? getActiveStringColor(cfg, noteForFinger.string)
                            : noteForFinger
                              ? cfg.noteColor
                              : cfg.handColor;
                    fMat.color.set(tintHex);
                    fMat.emissive.set(tintHex);
                    fMat.emissiveIntensity = noteForFinger ? 0.9 : 0.25;
                    fMat.opacity = handAlpha * (noteForFinger ? 0.95 : 0.65);
                    handRig.fingerGroups[f].position.y = noteForFinger ? -0.09 : 0.04;
                    handRig.tipSprites[f].visible = cfg.handNumbers;
                }
            }

            if (activeNotes.length > 0) {
                let sumX = 0;
                const glowFactor = (cfg.noteGlow / 100) * Math.max(0.25, flashMul);
                const mostRecent = activeNotes[activeNotes.length - 1];
                pickMesh.visible = playing;
                pickMat.color.set(cfg.pickColor);
                pickMat.emissive.set(cfg.pickColor);
                const pickAge = Math.min(1, Math.max(0, playMs - mostRecent.timeMs) / 160);
                pickMat.emissiveIntensity = cfg.pickFlash ? 0.5 + (1 - pickAge) * 1.9 : 0.45;
                pickMesh.position.set(
                    3.55,
                    0.55 - Math.sin(pickAge * Math.PI) * 0.22,
                    stringZAtX(mostRecent.string, 3.55) + Math.sin(pickAge * Math.PI) * 0.22,
                );
                pickMesh.rotation.y = Math.sin(pickAge * Math.PI) * 0.25;

                // Optional hand field translucent span band
                if (cfg.showHandField) {
                    const fretted = activeNotes.filter((n) => n.fret > 0);
                    if (fretted.length > 0) {
                        const frets = fretted.map((n) => n.fret);
                        const minX = fretX(Math.max(0, Math.min(...frets) - 1));
                        const maxX = fretX(Math.max(...frets));
                        const bandW = Math.max(0.65, maxX - minX + 0.16);
                        const bandGeom = new THREE.BoxGeometry(bandW, 0.03, 1.44);
                        const bandMat = new THREE.MeshBasicMaterial({
                            color: cfg.handColor,
                            transparent: true,
                            opacity: 0.22,
                        });
                        const band = new THREE.Mesh(bandGeom, bandMat);
                        band.position.set((minX + maxX) / 2, 0.215, 0);
                        markersGroup.add(band);
                    }
                }

                activeNotes.forEach((n) => {
                    const noteHex = getActiveStringColor(cfg, n.string);
                    const mx = n.fret <= 0 ? NUT_X : (fretX(n.fret - 1) + fretX(n.fret)) / 2;
                    const mz = stringZAtX(n.string, mx);
                    sumX += mx;
                    const age = Math.max(0, playMs - n.timeMs);
                    const pulse = Math.max(0, 1 - age / 380);

                    if (!state.seenNoteIds.has(n.id)) {
                        state.seenNoteIds.add(n.id);
                        if (cfg.flashSparks && flashMul > 0) {
                            spawnSparks(mx, 0.34, mz, noteHex, flashMul >= 1 ? 8 : 4);
                        }
                    }

                    if (cfg.showFingers || flashMul > 0) {
                        const markerMat = new THREE.MeshStandardMaterial({
                            color: noteHex,
                            emissive: noteHex,
                            emissiveIntensity: flashMul > 0 ? 0.55 + glowFactor * 1.6 : 0.35,
                            roughness: 0.15,
                            metalness: 0.1,
                        });
                        const sphere = new THREE.Mesh(sphereGeom, markerMat);
                        sphere.position.set(mx, 0.28, mz);
                        const sc = cfg.showFingers ? 0.9 + pulse * 0.28 * flashMul : 0.78 + pulse * 0.3 * flashMul;
                        sphere.scale.set(sc, 0.55 * sc, sc);
                        markersGroup.add(sphere);
                    }

                    if (cfg.flashRings && flashMul > 0) {
                        const ringMat = new THREE.MeshBasicMaterial({
                            color: noteHex,
                            transparent: true,
                            opacity: Math.max(0.1, pulse * 0.9 * flashMul),
                            side: THREE.DoubleSide,
                        });
                        const ring = new THREE.Mesh(ringGeom, ringMat);
                        ring.position.set(mx, 0.225, mz);
                        const rSc = 1 + (1 - pulse) * (0.95 * flashMul);
                        ring.scale.set(rSc, rSc, rSc);
                        markersGroup.add(ring);
                    }

                    if (
                        cfg.showLegato &&
                        (n.technique === 'hammer' || n.technique === 'pull' || n.technique === 'slide')
                    ) {
                        const arcGeom = new THREE.TorusGeometry(0.32, 0.022, 8, 24, Math.PI);
                        const arcMat = new THREE.MeshBasicMaterial({
                            color: noteHex,
                            transparent: true,
                            opacity: 0.82,
                        });
                        const arc = new THREE.Mesh(arcGeom, arcMat);
                        arc.position.set(mx - 0.14, 0.34, mz);
                        markersGroup.add(arc);
                    }

                    if ((cfg.showFingers || cfg.smartFingering) && n.finger) {
                        const key = `${n.finger}-${noteHex}`;
                        let sprite = state.fingerSprites.get(key);
                        if (!sprite) {
                            sprite = createFingerSprite(n.finger, noteHex);
                            state.fingerSprites.set(key, sprite);
                        }
                        const clone = sprite.clone();
                        clone.position.set(mx, 0.62, mz);
                        markersGroup.add(clone);
                    }
                });
                avgNoteX = sumX / activeNotes.length;
            } else {
                pickMesh.visible = false;
            }

            // Camera positioning with smooth lerp, drift, and optional follow-notes
            const base = CAMERA_TARGETS[cfg.cameraPreset] ?? CAMERA_TARGETS.hero;
            const driftAmt = (cfg.cameraDrift / 100) * (state.dragging ? 0 : 1);
            const driftX = Math.sin(nowMs * 0.00045) * 0.65 * driftAmt;
            const driftY = Math.cos(nowMs * 0.00032) * 0.28 * driftAmt;
            const followX = cfg.followNotes ? (avgNoteX + 0.5) * 0.48 : 0;

            const baseVec = new THREE.Vector3(base.pos[0], base.pos[1], base.pos[2]);
            const lookVec = new THREE.Vector3(base.target[0] + followX, base.target[1], base.target[2]);
            const offset = baseVec.sub(lookVec);

            // Apply user orbit deltas cleanly in spherical coords
            const spherical = new THREE.Spherical().setFromVector3(offset);
            spherical.theta += state.orbitYaw;
            spherical.phi = Math.max(0.22, Math.min(Math.PI / 2 - 0.08, spherical.phi + state.orbitPitch));
            spherical.radius = Math.max(4.5, Math.min(18, spherical.radius + state.orbitDist));
            offset.setFromSpherical(spherical);

            targetPos.copy(lookVec).add(offset);
            targetPos.x += driftX;
            targetPos.y += driftY;
            targetLook.copy(lookVec);

            camera.position.lerp(targetPos, 0.08);
            curLook.lerp(targetLook, 0.08);
            camera.lookAt(curLook);

            renderer.render(scene, camera);
        };

        rafId = requestAnimationFrame(animate);

        return () => {
            cancelAnimationFrame(rafId);
            ro.disconnect();
            dom.removeEventListener('pointerdown', onPointerDown);
            dom.removeEventListener('pointermove', onPointerMove);
            dom.removeEventListener('pointerup', onPointerUp);
            dom.removeEventListener('pointercancel', onPointerUp);
            dom.removeEventListener('wheel', onWheel);
            renderer.dispose();
            sphereGeom.dispose();
            ringGeom.dispose();
            sparkGeom.dispose();
            if (state.bodyTexture) {
                state.bodyTexture.dispose();
            }
        };
    }, []);

    // Reset orbit when camera preset changes
    useEffect(() => {
        if (sceneRefs.current) {
            sceneRefs.current.orbitYaw = 0;
            sceneRefs.current.orbitPitch = 0;
            sceneRefs.current.orbitDist = 0;
        }
    }, [config.cameraPreset]);

    const vignetteOpacity = Math.max(0, Math.min(0.88, (config.vignette / 100) * 0.85));

    return (
        <div
            data-testid="marble-stage"
            className={`relative overflow-hidden border border-[#1a2e3d] shadow-2xl ${
                compact ? 'rounded-xl' : 'rounded-2xl'
            }`}
            style={{
                background: `radial-gradient(120% 95% at 50% 18%, ${config.stageBgTop} 0%, ${config.stageBgBottom} 76%)`,
                aspectRatio: config.aspectRatio === '9:16' ? '9 / 16' : '16 / 9',
                maxWidth: '100%',
                maxHeight: '100%',
                height: config.aspectRatio === '9:16' ? '100%' : 'auto',
                width: config.aspectRatio === '16:9' ? '100%' : 'auto',
            }}
        >
            <div ref={containerRef} className="h-full w-full" />

            {/* Subtle studio vignette */}
            <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0"
                style={{
                    background: `radial-gradient(ellipse at center, transparent 48%, rgba(4,5,10,${vignetteOpacity}) 100%)`,
                }}
            />

            {/* Synchronized 6-string Tab overlay */}
            <TabOverlay notes={notes} currentTimeMs={currentTimeMs} bpm={bpm} config={config} />

            {/* Corner watermark if enabled */}
            {config.showWatermark && (
                <div className="pointer-events-none absolute top-3 right-3.5 z-[3] flex items-center gap-1.5 rounded-full border border-white/10 bg-[#04050a]/60 px-2.5 py-1 backdrop-blur-sm">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#aaff00] shadow-[0_0_8px_#aaff00]" />
                    <span
                        className="text-[10px] font-bold tracking-[0.14em] text-[#eef4f6]/85 uppercase"
                        style={{ fontFamily: 'var(--font-brand)' }}
                    >
                        Neural Fretboard
                    </span>
                </div>
            )}

            {/* Count-in overlay */}
            {countIn !== null && (
                <div
                    data-testid="marble-countin-number"
                    className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center"
                >
                    <span
                        className="text-7xl font-extrabold text-[#aaff00]"
                        style={{
                            fontFamily: 'var(--font-brand)',
                            textShadow: '0 0 28px rgba(170,255,0,0.6)',
                        }}
                    >
                        {countIn}
                    </span>
                </div>
            )}

            {/* Subtle drag hint */}
            <div className="pointer-events-none absolute top-3 left-3 z-[2] rounded-full bg-[#04050a]/55 px-2.5 py-1 text-[11px] font-semibold text-[#b4c3ca]/80 backdrop-blur-sm">
                Drag to orbit · Scroll to zoom · Click fretboard to pluck
            </div>
        </div>
    );
});
