import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  Eye,
  Layers,
  Maximize,
  Maximize2,
  Minimize,
  Minimize2,
  Move,
  RotateCw,
  Ruler,
  Sun,
  Trash2,
  User,
} from 'lucide-react';
import { FIXTURE_CATALOG } from '../engine/catalog';
import {
  getCurvedWallOutline,
  getObstacleWorldAabb,
  isCurvedOrRotatedObstacle,
  isPointInsideObstacle,
} from '../engine/obstacleGeometry';
import { buildRoomGeometry, evaluateWallOpeningPlacement, isPointInPolygon } from '../engine/roomGeometry';
import { RoomConfig, RoomObstacle, StructuralResult } from '../types/ceiling';

interface Room3DViewerProps {
  room: RoomConfig;
  result: StructuralResult;
  compactHeight?: boolean;
  selectedObstacleId?: string | null;
  onSelectObstacle?: (id: string | null) => void;
  onUpdateObstacle?: (obsId: string, patch: Partial<RoomObstacle>) => void;
  onDeleteObstacle?: (obsId: string) => void;
  selectedOpeningId?: string | null;
  onSelectOpening?: (id: string | null) => void;
  onDeleteOpening?: (opId: string) => void;
  onRemoveFixture?: (row: number, col: number) => void;
  onUpdateRoom?: (patch: Partial<RoomConfig>) => void;
  focusOminoSeq?: number;
}

type CameraPreset = 'perspective' | 'plenum' | 'interior' | 'low' | 'zenith' | 'omino';
type PanelDisplayMode = 'solid' | 'ghost' | 'hidden';
type WallDisplayMode = 'light' | 'solid' | 'hidden';
type LightingPreset = 'daylight' | 'technical' | 'night';

interface DimMarker {
  id: string;
  label: string;
  worldPos: THREE.Vector3;
  tone?: 'neutral' | 'blue' | 'amber';
}

interface ProjectedLabel {
  id: string;
  label: string;
  x: number;
  y: number;
  visible: boolean;
  tone: 'neutral' | 'blue' | 'amber';
}

interface Drag3DState {
  obsId: string;
  obsLabel: string;
  origXMm: number;
  origYMm: number;
  widthMm: number;
  depthMm: number;
  dropCeilM: number;
  startHitX: number;
  startHitZ: number;
  curXMm: number;
  curYMm: number;
  plane: THREE.Plane;
}

// Pre-allocated math helpers at module scope (zero GC in render loop)
const _targetPos = new THREE.Vector3();
const _targetLook = new THREE.Vector3();
const _rayMouse = new THREE.Vector2();
const _rayHit = new THREE.Vector3();
const _projVec = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _posVec = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scaleVec = new THREE.Vector3();

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createFloorGridTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#E6EBF2';
    ctx.fillRect(0, 0, 512, 512);

    // Subtle terrazzo/concrete mineral variation
    let seed = 42;
    for (let i = 0; i < 650; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const rx = (seed & 0x1ff);
      const ry = ((seed >> 9) & 0x1ff);
      ctx.fillStyle = i % 2 === 0 ? 'rgba(148, 163, 184, 0.14)' : 'rgba(255, 255, 255, 0.25)';
      ctx.fillRect(rx, ry, 2, 2);
    }

    // Sub-grid (150mm subdivisions)
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
    ctx.lineWidth = 1;
    for (let i = 64; i < 512; i += 64) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 512);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(512, i);
      ctx.stroke();
    }

    // Major 600mm reference border
    ctx.strokeStyle = '#C4CFDE';
    ctx.lineWidth = 3;
    ctx.strokeRect(1.5, 1.5, 509, 509);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createTileTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, 256, 256);

    // Micro-perforated acoustic mineral fiber pattern
    ctx.fillStyle = 'rgba(148, 163, 184, 0.16)';
    for (let x = 14; x < 246; x += 12) {
      for (let y = 14; y < 246; y += 12) {
        if (((x + y) / 12) % 2 === 0) {
          ctx.fillRect(x, y, 2, 2);
        }
      }
    }

    // Recessed perimeter shadow bevel
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.38)';
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, 250, 250);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(128, 128, 28, 128, 128, 124);
    grad.addColorStop(0, 'rgba(15, 23, 42, 0.28)');
    grad.addColorStop(0.65, 'rgba(15, 23, 42, 0.10)');
    grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function disposeGroup(group: THREE.Object3D) {
  group.traverse((obj) => {
    if (
      obj instanceof THREE.Mesh ||
      obj instanceof THREE.LineSegments ||
      obj instanceof THREE.Line ||
      obj instanceof THREE.InstancedMesh
    ) {
      obj.geometry?.dispose();
      if (Array.isArray(obj.material)) {
        obj.material.forEach((m) => m.dispose());
      } else {
        obj.material?.dispose();
      }
    }
  });
  while (group.children.length > 0) {
    group.remove(group.children[0]);
  }
}

export const Room3DViewer: React.FC<Room3DViewerProps> = ({
  room,
  result,
  compactHeight = false,
  selectedObstacleId = null,
  onSelectObstacle,
  onUpdateObstacle,
  onDeleteObstacle,
  selectedOpeningId = null,
  onSelectOpening,
  onDeleteOpening,
  onRemoveFixture,
  onUpdateRoom,
  focusOminoSeq = 0,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const labelRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const [panelMode, setPanelMode] = useState<PanelDisplayMode>('solid');
  const [wallMode, setWallMode] = useState<WallDisplayMode>('light');
  const [lightingMode, setLightingMode] = useState<LightingPreset>('daylight');
  const [explodeMm, setExplodeMm] = useState<number>(0);
  const [show3DDims, setShow3DDims] = useState<boolean>(true);
  const [autoOrbit, setAutoOrbit] = useState<boolean>(false);
  const [expandedViewport, setExpandedViewport] = useState<boolean>(false);
  const [is3DFullscreen, setIs3DFullscreen] = useState<boolean>(false);
  const viewerContainerRef = useRef<HTMLDivElement | null>(null);
  const had3DNativeFsRef = useRef<boolean>(false);
  const [dockCollapsed, setDockCollapsed] = useState<boolean>(false);
  const [contextLost, setContextLost] = useState<boolean>(false);
  const [selected3DItem, setSelected3DItem] = useState<
    | { kind: 'fixture'; row: number; col: number; label: string }
    | { kind: 'omino'; label: string }
    | null
  >(null);
  const [hoveredObsInfo, setHoveredObsInfo] = useState<{
    id: string;
    label: string;
    isRibasso: boolean;
  } | null>(null);
  const [activeDragReadout, setActiveDragReadout] = useState<{
    label: string;
    xMm: number;
    yMm: number;
    wMm: number;
    dMm: number;
    elevMm: number;
  } | null>(null);
  const [cameraPresetTrigger, setCameraPresetTrigger] = useState<{
    preset: CameraPreset;
    seq: number;
  }>({
    preset: 'perspective',
    seq: 0,
  });

  useEffect(() => {
    const onFsChange = () => {
      const isThisFs = document.fullscreenElement === viewerContainerRef.current;
      if (isThisFs) {
        had3DNativeFsRef.current = true;
      } else if (had3DNativeFsRef.current) {
        had3DNativeFsRef.current = false;
        setIs3DFullscreen(false);
      }
    };
    const onWinKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && is3DFullscreen && !document.fullscreenElement) {
        setIs3DFullscreen(false);
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    window.addEventListener('keydown', onWinKeyDown);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      window.removeEventListener('keydown', onWinKeyDown);
    };
  }, [is3DFullscreen]);

  const toggle3DFullscreen = () => {
    if (is3DFullscreen) {
      if (document.fullscreenElement === viewerContainerRef.current) {
        document.exitFullscreen?.().catch(() => {});
      }
      setIs3DFullscreen(false);
      return;
    }
    setIs3DFullscreen(true);
    try {
      const p = viewerContainerRef.current?.requestFullscreen?.();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {});
      }
    } catch {
      // Fallback gracefully inside restricted iframes
    }
  };

  useEffect(() => {
    setSelected3DItem(null);
  }, [room.id]);

  useEffect(() => {
    if (selectedObstacleId || selectedOpeningId) {
      setSelected3DItem(null);
    }
  }, [selectedObstacleId, selectedOpeningId]);

  const geomBounds = useMemo(() => buildRoomGeometry(room, 28).bounds, [room]);

  const selectedObs = useMemo(
    () => (room.obstacles || []).find((o) => o.id === selectedObstacleId) || null,
    [room.obstacles, selectedObstacleId]
  );

  const selectedOpening = useMemo(
    () => (room.openings || []).find((o) => o.id === selectedOpeningId) || null,
    [room.openings, selectedOpeningId]
  );

  // Mutable refs for latest callbacks & scene state inside Three.js event listeners
  const callbacksRef = useRef({
    onSelectObstacle,
    onUpdateObstacle,
    onSelectOpening,
    onSelect3DItem: setSelected3DItem,
    obstacles: room.obstacles || [],
    geomBounds,
    roomLengthMm: room.lengthMm,
    roomWidthMm: room.widthMm,
    ceilH: result.effectiveCeilingHeightMm,
  });
  callbacksRef.current = {
    onSelectObstacle,
    onUpdateObstacle,
    onSelectOpening,
    onSelect3DItem: setSelected3DItem,
    obstacles: room.obstacles || [],
    geomBounds,
    roomLengthMm: room.lengthMm,
    roomWidthMm: room.widthMm,
    ceilH: result.effectiveCeilingHeightMm,
  };

  const sceneRefs = useRef<{
    renderer?: THREE.WebGLRenderer;
    scene?: THREE.Scene;
    camera?: THREE.PerspectiveCamera;
    controls?: OrbitControls;
    roomGroup?: THREE.Group;
    panelsGroup?: THREE.Group;
    dragPreviewGroup?: THREE.Group;
    pickGroup?: THREE.Group;
    lights?: {
      hemi: THREE.HemisphereLight;
      key: THREE.DirectionalLight;
      rim: THREE.DirectionalLight;
    };
    floorTex?: THREE.CanvasTexture;
    tileTex?: THREE.CanvasTexture;
    shadowTex?: THREE.CanvasTexture;
    requestRender?: () => void;
    isSoftwareGl: boolean;
    targetExplodeOffset: number;
    currentExplodeOffset: number;
    cameraGoal?: { pos: THREE.Vector3; look: THREE.Vector3 };
    dimMarkers: DimMarker[];
    show3DDims: boolean;
    drag3D: Drag3DState | null;
    raycaster: THREE.Raycaster;
  }>({
    isSoftwareGl: false,
    targetExplodeOffset: 0,
    currentExplodeOffset: 0,
    dimMarkers: [],
    show3DDims: true,
    drag3D: null,
    raycaster: new THREE.Raycaster(),
  });
  sceneRefs.current.show3DDims = show3DDims;

  // Initialize Three.js WebGL scene once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';

    container.appendChild(renderer.domElement);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const handleContextRestored = () => {
      setContextLost(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#EEF2F6');
    scene.fog = new THREE.Fog('#EEF2F6', 18, 48);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    const width = container.clientWidth || 800;
    const height = container.clientHeight || 480;
    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 100);
    camera.position.set(6.2, 4.4, 6.4);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.maxPolarAngle = Math.PI * 0.94;
    controls.minDistance = 1.5;
    controls.maxDistance = 32.0;
    controls.autoRotateSpeed = 0.9;

    // 3-Point Architectural Lighting
    const hemi = new THREE.HemisphereLight(0xf8fafc, 0x94a3b8, 0.85);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfffbeb, 1.35);
    keyLight.position.set(8, 12, 6);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 32;
      keyLight.shadow.camera.left = -12;
      keyLight.shadow.camera.right = 12;
      keyLight.shadow.camera.top = 12;
      keyLight.shadow.camera.bottom = -12;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xdbeafe, 0.48);
    rimLight.position.set(-7, 4, -8);
    scene.add(rimLight);

    const roomGroup = new THREE.Group();
    const panelsGroup = new THREE.Group();
    const dragPreviewGroup = new THREE.Group();
    const pickGroup = new THREE.Group();
    scene.add(roomGroup);
    scene.add(panelsGroup);
    scene.add(dragPreviewGroup);
    scene.add(pickGroup);

    const floorTex = createFloorGridTexture();
    floorTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    const tileTex = createTileTexture();
    tileTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    const shadowTex = createContactShadowTexture();

    renderer.setSize(width, height, false);

    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let lastTime = performance.now();

    function syncProjectedDimLabels() {
      const refs = sceneRefs.current;
      const cw = container?.clientWidth || 0;
      const ch = container?.clientHeight || 0;
      if (!cw || !ch) return;

      for (const m of refs.dimMarkers) {
        const el = labelRefs.current[m.id];
        if (!el) continue;
        if (!refs.show3DDims) {
          el.style.opacity = '0';
          continue;
        }
        _projVec.copy(m.worldPos);
        _projVec.project(camera);
        if (_projVec.z > 1 || _projVec.z < -1) {
          el.style.opacity = '0';
          continue;
        }
        const sx = ((_projVec.x + 1) / 2) * cw;
        const sy = ((-_projVec.y + 1) / 2) * ch;
        if (sx < 16 || sx > cw - 16 || sy < 16 || sy > ch - 16) {
          el.style.opacity = '0';
          continue;
        }
        el.style.opacity = '1';
        el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -50%)`;
      }
    }

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      if (!sync) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      gl.flush();
      const poll = () => {
        const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const requestRender = () => {
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame((now) => {
        renderDirty = false;
        const dt = Math.min(0.1, Math.max(0.001, (now - lastTime) / 1000));
        lastTime = now;

        const refs = sceneRefs.current;
        let needsAnother = false;

        const syncExplodablePicks = (offset: number) => {
          for (const child of pickGroup.children) {
            if (child.userData?.isExplodablePick) {
              child.position.y = Number(child.userData.basePickY) - offset;
            }
          }
        };

        // Smooth exploded panels offset
        if (Math.abs(refs.currentExplodeOffset - refs.targetExplodeOffset) > 0.002) {
          refs.currentExplodeOffset = THREE.MathUtils.damp(
            refs.currentExplodeOffset,
            refs.targetExplodeOffset,
            9,
            dt
          );
          panelsGroup.position.y = -refs.currentExplodeOffset;
          syncExplodablePicks(refs.currentExplodeOffset);
          needsAnother = true;
        } else if (refs.currentExplodeOffset !== refs.targetExplodeOffset) {
          refs.currentExplodeOffset = refs.targetExplodeOffset;
          panelsGroup.position.y = -refs.currentExplodeOffset;
          syncExplodablePicks(refs.currentExplodeOffset);
        }

        // Smooth camera preset transitions
        if (refs.cameraGoal) {
          camera.position.lerp(refs.cameraGoal.pos, 1 - Math.exp(-8 * dt));
          controls.target.lerp(refs.cameraGoal.look, 1 - Math.exp(-8 * dt));
          if (
            camera.position.distanceTo(refs.cameraGoal.pos) < 0.03 &&
            controls.target.distanceTo(refs.cameraGoal.look) < 0.03
          ) {
            camera.position.copy(refs.cameraGoal.pos);
            controls.target.copy(refs.cameraGoal.look);
            refs.cameraGoal = undefined;
          } else {
            needsAnother = true;
          }
        }

        const ctrlMoving = controls.update();
        if (ctrlMoving || (!isSoftwareGl && controls.autoRotate)) {
          needsAnother = true;
        }

        renderer.render(scene, camera);
        syncProjectedDimLabels();

        const done = () => {
          renderBusy = false;
          if (renderDirty || needsAnother) requestRender();
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    };

    const onControlStart = () => {
      sceneRefs.current.cameraGoal = undefined;
    };
    controls.addEventListener('start', onControlStart);
    controls.addEventListener('change', requestRender);

    // Interactive 3D Raycasting & Direct Ribasso Drag-to-Move
    const raycaster = sceneRefs.current.raycaster;
    raycaster.layers.set(1);

    const updateMouseNDC = (clientX: number, clientY: number): boolean => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return false;
      _rayMouse.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      _rayMouse.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      return true;
    };

    const rebuildDragPreviewBox = (drag: Drag3DState) => {
      disposeGroup(dragPreviewGroup);
      const LxM = Math.max(0.6, callbacksRef.current.roomLengthMm / 1000);
      const LyM = Math.max(0.6, callbacksRef.current.roomWidthMm / 1000);
      const wM = drag.widthMm / 1000;
      const dM = drag.depthMm / 1000;
      const cxM = drag.curXMm / 1000 + wM / 2 - LxM / 2;
      const czM = drag.curYMm / 1000 + dM / 2 - LyM / 2;
      const ceilM = callbacksRef.current.ceilH / 1000;
      const hSpan = Math.max(0.15, ceilM - drag.dropCeilM);

      const boxGeo = new THREE.BoxGeometry(wM, hSpan, dM);
      const boxMat = new THREE.MeshBasicMaterial({
        color: 0x2563eb,
        transparent: true,
        opacity: 0.24,
        depthWrite: false,
      });
      const previewBox = new THREE.Mesh(boxGeo, boxMat);
      previewBox.position.set(cxM, drag.dropCeilM + hSpan / 2, czM);
      dragPreviewGroup.add(previewBox);

      const edgeGeo = new THREE.EdgesGeometry(boxGeo);
      const edgeLine = new THREE.LineSegments(
        edgeGeo,
        new THREE.LineBasicMaterial({ color: 0x1d4ed8 })
      );
      edgeLine.position.copy(previewBox.position);
      dragPreviewGroup.add(edgeLine);

      // Floor projection guide rect so user sees exact footprint on floor
      const floorGuideGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(wM, 0.015, dM));
      const floorGuide = new THREE.LineSegments(
        floorGuideGeo,
        new THREE.LineBasicMaterial({ color: 0x2563eb })
      );
      floorGuide.position.set(cxM, 0.012, czM);
      dragPreviewGroup.add(floorGuide);
    };

    let lastHoverCheck = 0;
    let pointerDownClient = { x: 0, y: 0 };

    const handlePointerDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      pointerDownClient = { x: e.clientX, y: e.clientY };
      if (!updateMouseNDC(e.clientX, e.clientY)) return;
      raycaster.setFromCamera(_rayMouse, camera);
      const hits = raycaster.intersectObjects(pickGroup.children, false);
      if (hits.length === 0) return;

      const hit = hits[0];
      const ud = hit.object.userData || {};
      const obsId = ud.obsId as string | undefined;
      const obsType = ud.obsType as string | undefined;
      if (!obsId) return;

      if (obsType === 'opening') {
        callbacksRef.current.onSelectOpening?.(obsId);
        callbacksRef.current.onSelectObstacle?.(null);
        callbacksRef.current.onSelect3DItem(null);
        return;
      }

      if (obsType === 'fixture') {
        callbacksRef.current.onSelectObstacle?.(null);
        callbacksRef.current.onSelectOpening?.(null);
        callbacksRef.current.onSelect3DItem({
          kind: 'fixture',
          row: Number(ud.row),
          col: Number(ud.col),
          label: String(ud.obsLabel || 'Corpo incassato'),
        });
        return;
      }

      if (obsType === 'omino') {
        callbacksRef.current.onSelectObstacle?.(null);
        callbacksRef.current.onSelectOpening?.(null);
        callbacksRef.current.onSelect3DItem({
          kind: 'omino',
          label: 'Omino POV',
        });
        return;
      }

      const obs = callbacksRef.current.obstacles.find((o) => o.id === obsId);
      if (!obs) return;

      // Select obstacle immediately
      callbacksRef.current.onSelectObstacle?.(obsId);
      callbacksRef.current.onSelectOpening?.(null);
      callbacksRef.current.onSelect3DItem(null);

      // Direct drag for ribasso ('abbasso') directly in 3D!
      if (obsType === 'abbasso' && callbacksRef.current.onUpdateObstacle) {
        const dropCeilM = Math.min(
          callbacksRef.current.ceilH / 1000 - 0.06,
          Math.max(1.8, (obs.elevationMm ?? callbacksRef.current.ceilH - 300) / 1000)
        );
        const dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -dropCeilM);
        if (raycaster.ray.intersectPlane(dragPlane, _rayHit)) {
          controls.enabled = false;
          sceneRefs.current.cameraGoal = undefined;
          const dragState: Drag3DState = {
            obsId,
            obsLabel: obs.label || 'Ribasso',
            origXMm: obs.xMm,
            origYMm: obs.yMm,
            widthMm: obs.widthMm,
            depthMm: obs.depthMm,
            dropCeilM,
            startHitX: _rayHit.x,
            startHitZ: _rayHit.z,
            curXMm: obs.xMm,
            curYMm: obs.yMm,
            plane: dragPlane,
          };
          sceneRefs.current.drag3D = dragState;
          rebuildDragPreviewBox(dragState);
          setActiveDragReadout({
            label: dragState.obsLabel,
            xMm: dragState.curXMm,
            yMm: dragState.curYMm,
            wMm: dragState.widthMm,
            dMm: dragState.depthMm,
            elevMm: Math.round(dropCeilM * 1000),
          });
          renderer.domElement.style.cursor = 'grabbing';
          requestRender();
        }
      }
    };

    const handlePointerMove = (e: PointerEvent) => {
      const drag = sceneRefs.current.drag3D;
      if (drag) {
        if (!updateMouseNDC(e.clientX, e.clientY)) return;
        raycaster.setFromCamera(_rayMouse, camera);
        if (raycaster.ray.intersectPlane(drag.plane, _rayHit)) {
          const dxMm = (_rayHit.x - drag.startHitX) * 1000;
          const dzMm = (_rayHit.z - drag.startHitZ) * 1000;
          const snapStep = e.altKey ? 10 : 50;
          const bounds = callbacksRef.current.geomBounds;
          const minX = Math.round(bounds.minX);
          const maxX = Math.round(bounds.maxX) - drag.widthMm;
          const minY = Math.round(bounds.minY);
          const maxY = Math.round(bounds.maxY) - drag.depthMm;

          const rawX = Math.round((drag.origXMm + dxMm) / snapStep) * snapStep;
          const rawY = Math.round((drag.origYMm + dzMm) / snapStep) * snapStep;

          drag.curXMm = Math.max(minX, Math.min(Math.max(minX, maxX), rawX));
          drag.curYMm = Math.max(minY, Math.min(Math.max(minY, maxY), rawY));
          rebuildDragPreviewBox(drag);
          setActiveDragReadout({
            label: drag.obsLabel,
            xMm: drag.curXMm,
            yMm: drag.curYMm,
            wMm: drag.widthMm,
            dMm: drag.depthMm,
            elevMm: Math.round(drag.dropCeilM * 1000),
          });
          requestRender();
        }
        return;
      }

      // Throttled hover raycasting
      const now = performance.now();
      if (now - lastHoverCheck < 50) return;
      lastHoverCheck = now;

      if (!updateMouseNDC(e.clientX, e.clientY)) return;
      raycaster.setFromCamera(_rayMouse, camera);
      const hits = raycaster.intersectObjects(pickGroup.children, false);
      if (hits.length > 0) {
        const ud = hits[0].object.userData;
        const isRibasso = ud.obsType === 'abbasso';
        renderer.domElement.style.cursor = isRibasso ? 'grab' : 'pointer';
        setHoveredObsInfo({
          id: String(ud.obsId),
          label: String(ud.obsLabel || 'Elemento'),
          isRibasso,
        });
      } else {
        renderer.domElement.style.cursor = 'default';
        setHoveredObsInfo((prev) => (prev ? null : prev));
      }
    };

    const handlePointerUp = (e: PointerEvent) => {
      const drag = sceneRefs.current.drag3D;
      if (drag) {
        sceneRefs.current.drag3D = null;
        controls.enabled = true;
        disposeGroup(dragPreviewGroup);
        setActiveDragReadout(null);
        renderer.domElement.style.cursor = 'grab';
        if (
          e.type !== 'pointercancel' &&
          (drag.curXMm !== drag.origXMm || drag.curYMm !== drag.origYMm)
        ) {
          callbacksRef.current.onUpdateObstacle?.(drag.obsId, {
            xMm: Math.round(drag.curXMm),
            yMm: Math.round(drag.curYMm),
          });
        }
        requestRender();
        return;
      }

      if (e.type === 'pointercancel') return;

      // Click on empty background clears obstacle selection
      const movedDist = Math.hypot(
        e.clientX - pointerDownClient.x,
        e.clientY - pointerDownClient.y
      );
      if (movedDist < 5) {
        if (!updateMouseNDC(e.clientX, e.clientY)) return;
        raycaster.setFromCamera(_rayMouse, camera);
        const hits = raycaster.intersectObjects(pickGroup.children, false);
        if (hits.length === 0) {
          callbacksRef.current.onSelectObstacle?.(null);
          callbacksRef.current.onSelectOpening?.(null);
          callbacksRef.current.onSelect3DItem(null);
        }
      }
    };

    const dom = renderer.domElement;
    dom.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);

    const resizeObserver = new ResizeObserver(() => {
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w > 0 && h > 0) {
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
        requestRender();
      }
    });
    resizeObserver.observe(container);

    sceneRefs.current = {
      ...sceneRefs.current,
      renderer,
      scene,
      camera,
      controls,
      roomGroup,
      panelsGroup,
      dragPreviewGroup,
      pickGroup,
      lights: { hemi, key: keyLight, rim: rimLight },
      floorTex,
      tileTex,
      shadowTex,
      requestRender,
      isSoftwareGl,
    };

    requestRender();

    return () => {
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      dom.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
      controls.removeEventListener('start', onControlStart);
      controls.removeEventListener('change', requestRender);
      controls.dispose();
      dom.removeEventListener('webglcontextlost', handleContextLost);
      dom.removeEventListener('webglcontextrestored', handleContextRestored);
      disposeGroup(roomGroup);
      disposeGroup(panelsGroup);
      disposeGroup(dragPreviewGroup);
      disposeGroup(pickGroup);
      floorTex.dispose();
      tileTex.dispose();
      shadowTex.dispose();
      envTex.dispose();
      renderer.dispose();
      if (dom.parentElement === container) {
        container.removeChild(dom);
      }
    };
  }, []);

  // Update atmosphere / lighting preset without rebuilding geometry
  useEffect(() => {
    const refs = sceneRefs.current;
    const { scene, lights, renderer, requestRender } = refs;
    if (!scene || !lights || !renderer || !requestRender) return;

    if (lightingMode === 'daylight') {
      scene.background = new THREE.Color('#EEF2F6');
      scene.fog = new THREE.Fog('#EEF2F6', 18, 48);
      lights.hemi.color.setHex(0xf8fafc);
      lights.hemi.groundColor.setHex(0x94a3b8);
      lights.hemi.intensity = 0.85;
      lights.key.color.setHex(0xfffbeb);
      lights.key.intensity = 1.35;
      lights.rim.color.setHex(0xdbeafe);
      lights.rim.intensity = 0.48;
      renderer.toneMappingExposure = 1.06;
    } else if (lightingMode === 'technical') {
      scene.background = new THREE.Color('#0F172A');
      scene.fog = new THREE.Fog('#0F172A', 18, 52);
      lights.hemi.color.setHex(0xe0f2fe);
      lights.hemi.groundColor.setHex(0x334155);
      lights.hemi.intensity = 0.72;
      lights.key.color.setHex(0xffffff);
      lights.key.intensity = 1.45;
      lights.rim.color.setHex(0x38bdf8);
      lights.rim.intensity = 0.75;
      renderer.toneMappingExposure = 1.1;
    } else {
      // 'night' LED ambiance
      scene.background = new THREE.Color('#141C2B');
      scene.fog = new THREE.Fog('#141C2B', 16, 46);
      lights.hemi.color.setHex(0x93c5fd);
      lights.hemi.groundColor.setHex(0x1e293b);
      lights.hemi.intensity = 0.34;
      lights.key.color.setHex(0xcbd5e1);
      lights.key.intensity = 0.48;
      lights.rim.color.setHex(0x60a5fa);
      lights.rim.intensity = 0.35;
      renderer.toneMappingExposure = 1.12;
    }
    requestRender();
  }, [lightingMode]);

  // Update autoRotate toggle
  useEffect(() => {
    const refs = sceneRefs.current;
    if (!refs.controls || !refs.requestRender) return;
    refs.controls.autoRotate = !refs.isSoftwareGl && autoOrbit;
    refs.requestRender();
  }, [autoOrbit]);

  // Update 3D projected labels visibility immediately
  useEffect(() => {
    sceneRefs.current.requestRender?.();
  }, [show3DDims]);

  // Rebuild 3D geometry whenever room/result/display toggles change
  useEffect(() => {
    const refs = sceneRefs.current;
    const { roomGroup, panelsGroup, pickGroup, floorTex, tileTex, shadowTex, requestRender } = refs;
    if (
      !roomGroup ||
      !panelsGroup ||
      !pickGroup ||
      !floorTex ||
      !tileTex ||
      !shadowTex ||
      !requestRender
    ) {
      return;
    }

    disposeGroup(roomGroup);
    disposeGroup(panelsGroup);
    disposeGroup(pickGroup);

    const Lx = Math.max(0.6, room.lengthMm / 1000);
    const Ly = Math.max(0.6, room.widthMm / 1000);
    const roomH = result.effectiveRoomHeightMm / 1000;
    const ceilH = result.effectiveCeilingHeightMm / 1000;
    const plenum = result.effectivePlenumMm / 1000;

    const toX = (mm: number) => mm / 1000 - Lx / 2;
    const toZ = (mm: number) => mm / 1000 - Ly / 2;

    const polyXs = result.polygon.map((p) => p.x);
    const polyYs = result.polygon.map((p) => p.y);
    const bMinXm = polyXs.length > 0 ? Math.min(...polyXs) / 1000 : 0;
    const bMaxXm = polyXs.length > 0 ? Math.max(...polyXs) / 1000 : Lx;
    const bMinYm = polyYs.length > 0 ? Math.min(...polyYs) / 1000 : 0;
    const bMaxYm = polyYs.length > 0 ? Math.max(...polyYs) / 1000 : Ly;
    const uMinXm = Math.min(0, bMinXm);
    const uMaxXm = Math.max(Lx, bMaxXm);
    const uMinYm = Math.min(0, bMinYm);
    const uMaxYm = Math.max(Ly, bMaxYm);
    const roomBoundsMm = {
      minX: uMinXm * 1000,
      maxX: uMaxXm * 1000,
      minY: uMinYm * 1000,
      maxY: uMaxYm * 1000,
    };

    // 0. Soft Contact Grounding Shadow Plane under slab
    const spanX = Math.max(2, bMaxXm - bMinXm);
    const spanZ = Math.max(2, bMaxYm - bMinYm);
    const groundShadowGeo = new THREE.PlaneGeometry(spanX * 1.38, spanZ * 1.38);
    groundShadowGeo.rotateX(-Math.PI / 2);
    const groundShadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: lightingMode === 'daylight' ? 0.65 : 0.4,
      depthWrite: false,
    });
    const groundShadow = new THREE.Mesh(groundShadowGeo, groundShadowMat);
    groundShadow.position.set(
      (bMinXm + bMaxXm) / 2 - Lx / 2,
      -0.068,
      (bMinYm + bMaxYm) / 2 - Ly / 2
    );
    roomGroup.add(groundShadow);

    // 1. Floor polygon (extruded slab)
    const floorShape = new THREE.Shape();
    result.polygon.forEach((pt, idx) => {
      const px = toX(pt.x);
      const pz = -toZ(pt.y);
      if (idx === 0) floorShape.moveTo(px, pz);
      else floorShape.lineTo(px, pz);
    });
    floorShape.closePath();

    const floorGeo = new THREE.ExtrudeGeometry(floorShape, { depth: 0.06, bevelEnabled: false });
    floorGeo.rotateX(-Math.PI / 2);
    floorTex.repeat.set(0.85, 0.85);
    const floorMat = new THREE.MeshStandardMaterial({
      color: lightingMode === 'technical' ? 0xcbd5e1 : 0xffffff,
      map: floorTex,
      roughness: 0.82,
      metalness: 0.06,
    });
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.position.y = -0.06;
    floorMesh.receiveShadow = true;
    roomGroup.add(floorMesh);

    // 2. Structural Slab Overhead (Solaio superiore) at Y = roomH
    const slabGeo = new THREE.ExtrudeGeometry(floorShape, { depth: 0.08, bevelEnabled: false });
    slabGeo.rotateX(-Math.PI / 2);
    const slabMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.9,
      metalness: 0.05,
      transparent: true,
      opacity: lightingMode === 'technical' ? 0.18 : 0.3,
      depthWrite: false,
    });
    const slabMesh = new THREE.Mesh(slabGeo, slabMat);
    slabMesh.position.y = roomH;
    roomGroup.add(slabMesh);

    // 3. Perimeter Walls + Perimeter L-Angles
    const wallEdgeMat = new THREE.LineBasicMaterial({
      color: lightingMode === 'technical' ? 0x60a5fa : 0x64748b,
    });
    const wallAngleMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.3,
      metalness: 0.82,
    });

    const pts = result.polygon;
    const topRimPts: THREE.Vector3[] = [];
    const botRimPts: THREE.Vector3[] = [];
    const wallH = roomH;

    if (wallMode !== 'hidden') {
      const wallMat = new THREE.MeshStandardMaterial({
        color: lightingMode === 'night' ? 0x64748b : 0xf1f5f9,
        roughness: 0.88,
        metalness: 0.03,
        side: THREE.DoubleSide,
        transparent: wallMode === 'light',
        opacity: wallMode === 'light' ? 0.24 : 0.88,
        depthWrite: wallMode !== 'light',
      });
      const curvedOuterWallMat = new THREE.MeshStandardMaterial({
        color: lightingMode === 'night' ? 0x475569 : 0x94a3b8,
        roughness: 0.84,
        metalness: 0.06,
        side: THREE.DoubleSide,
        transparent: wallMode === 'light',
        opacity: wallMode === 'light' ? 0.44 : 0.92,
        depthWrite: wallMode !== 'light',
      });
      const hasAnyOuterCurve = (result.curvedWallSummaries?.length || 0) > 0;

      for (let i = 0; i < pts.length; i++) {
        const prev = pts[(i - 1 + pts.length) % pts.length];
        const a = pts[i];
        const b = pts[(i + 1) % pts.length];
        const next = pts[(i + 2) % pts.length];
        const ax = toX(a.x);
        const az = toZ(a.y);
        const bx = toX(b.x);
        const bz = toZ(b.y);
        const dx = bx - ax;
        const dz = bz - az;
        const segLen = Math.hypot(dx, dz);
        const angle = Math.atan2(dz, dx);

        topRimPts.push(new THREE.Vector3(ax, wallH, az));
        botRimPts.push(new THREE.Vector3(ax, 0.002, az));

        const pdx = a.x - prev.x;
        const pdy = a.y - prev.y;
        const prevLen = Math.hypot(pdx, pdy);
        const segLenMm = Math.hypot(b.x - a.x, b.y - a.y);
        const ndx = next.x - b.x;
        const ndy = next.y - b.y;
        const nextLen = Math.hypot(ndx, ndy);

        const dotStart =
          prevLen > 1 && segLenMm > 1
            ? (pdx * (b.x - a.x) + pdy * (b.y - a.y)) / (prevLen * segLenMm)
            : 0;
        const dotEnd =
          nextLen > 1 && segLenMm > 1
            ? ((b.x - a.x) * ndx + (b.y - a.y) * ndy) / (segLenMm * nextLen)
            : 0;

        const isCurvedOuterSeg =
          hasAnyOuterCurve &&
          ((dotStart > 0.978 && dotStart < 0.99999) || (dotEnd > 0.978 && dotEnd < 0.99999));

        const wallGeo = new THREE.PlaneGeometry(segLen, wallH);
        const wallMesh = new THREE.Mesh(wallGeo, isCurvedOuterSeg ? curvedOuterWallMat : wallMat);
        wallMesh.position.set((ax + bx) / 2, wallH / 2, (az + bz) / 2);
        wallMesh.rotation.y = -angle;
        wallMesh.receiveShadow = wallMode === 'solid';
        roomGroup.add(wallMesh);

        if (prevLen > 1 && segLen > 0.01) {
          if (dotStart < 0.978) {
            const cornerGeo = new THREE.BufferGeometry().setFromPoints([
              new THREE.Vector3(ax, 0, az),
              new THREE.Vector3(ax, wallH, az),
            ]);
            roomGroup.add(new THREE.LineSegments(cornerGeo, wallEdgeMat));
          }
        }
      }
    }

    // Perimeter L-Angles always visible around room perimeter
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      const ax = toX(a.x);
      const az = toZ(a.y);
      const bx = toX(b.x);
      const bz = toZ(b.y);
      const segLen = Math.hypot(bx - ax, bz - az);
      const angle = Math.atan2(bz - az, bx - ax);

      if (wallMode === 'hidden') {
        topRimPts.push(new THREE.Vector3(ax, wallH, az));
        botRimPts.push(new THREE.Vector3(ax, 0.002, az));
      }

      const lAngleGeo = new THREE.BoxGeometry(segLen + 0.014, 0.028, 0.028);
      const lAngle = new THREE.Mesh(lAngleGeo, wallAngleMat);
      lAngle.position.set((ax + bx) / 2, ceilH + 0.014, (az + bz) / 2);
      lAngle.rotation.y = -angle;
      roomGroup.add(lAngle);
    }

    if (topRimPts.length >= 3) {
      topRimPts.push(topRimPts[0].clone());
      botRimPts.push(botRimPts[0].clone());
      roomGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(topRimPts), wallEdgeMat));
      roomGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(botRimPts), wallEdgeMat));
    }

    // 3b. Indicative Architectural Doors & Windows on Perimeter Walls
    const openingsList = room.openings || [];
    if (openingsList.length > 0) {
      const roomGeom = buildRoomGeometry(room, 28);
      const frameMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5, metalness: 0.25 });
      const doorLeafMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.62, metalness: 0.08 });
      const glassMat = new THREE.MeshStandardMaterial({
        color: 0xbae6fd,
        roughness: 0.12,
        metalness: 0.15,
        transparent: true,
        opacity: 0.44,
        side: THREE.DoubleSide,
      });
      const handleMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.3, metalness: 0.8 });
      const opPickMat = new THREE.MeshBasicMaterial({ visible: false });
      const opSelMat = new THREE.LineBasicMaterial({ color: 0x2563eb });

      const shutterMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.36, metalness: 0.72 });
      const shutterRibMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.42, metalness: 0.65 });
      const shutterBoxMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.45 });

      for (const op of openingsList) {
        const pl = evaluateWallOpeningPlacement(roomGeom, op);
        if (!pl) continue;
        const w = Math.max(0.35, pl.spanDistMm / 1000);
        const h = Math.min(wallH - 0.05, Math.max(0.45, op.heightMm / 1000));
        const sill = op.type === 'finestra' ? Math.max(0, Math.min(wallH - h - 0.05, op.sillHeightMm / 1000)) : 0;
        const isSelOp = selectedOpeningId === op.id;

        if (wallMode !== 'hidden') {
          const opGroup = new THREE.Group();
          opGroup.position.set(toX(pl.center.x), 0, toZ(pl.center.y));
          opGroup.rotation.y = -pl.angleRad;

          const fThick = 0.065;
          const jGeo = new THREE.BoxGeometry(0.055, h, fThick);
          const jambL = new THREE.Mesh(jGeo, frameMat);
          jambL.position.set(-w / 2 + 0.0275, sill + h / 2, 0);
          const jambR = new THREE.Mesh(jGeo, frameMat);
          jambR.position.set(w / 2 - 0.0275, sill + h / 2, 0);
          const headMesh = new THREE.Mesh(new THREE.BoxGeometry(w, 0.055, fThick), frameMat);
          headMesh.position.set(0, sill + h - 0.0275, 0);
          opGroup.add(jambL, jambR, headMesh);

          if (op.type === 'finestra') {
            const sillMesh = new THREE.Mesh(new THREE.BoxGeometry(w + 0.04, 0.05, fThick + 0.04), frameMat);
            sillMesh.position.set(0, sill + 0.025, 0.015);
            const glassMesh = new THREE.Mesh(new THREE.BoxGeometry(Math.max(0.1, w - 0.09), Math.max(0.1, h - 0.09), 0.014), glassMat);
            glassMesh.position.set(0, sill + h / 2, 0);
            opGroup.add(sillMesh, glassMesh);

            if (w >= 1.0) {
              const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.036, h - 0.08, fThick * 0.8), frameMat);
              mullion.position.set(0, sill + h / 2, 0);
              opGroup.add(mullion);
            }
          } else if (op.type === 'saracinesca') {
            const swingSign = op.swingInward === false ? -1 : 1; // +1 = cassette/rails inside garage (+Z)
            // Roller shutter cassette housing at top
            const boxMesh = new THREE.Mesh(
              new THREE.BoxGeometry(w + 0.12, 0.24, 0.22),
              shutterBoxMat
            );
            boxMesh.position.set(0, h - 0.12, swingSign * 0.09);
            boxMesh.castShadow = true;
            opGroup.add(boxMesh);

            // Corrugated steel shutter slats covering upper 58% of opening
            const curtainW = Math.max(0.25, w - 0.06);
            const curtainTop = h - 0.22;
            const curtainH = Math.max(0.35, (h - 0.22) * 0.56);
            const slatCount = Math.max(4, Math.round(curtainH / 0.11));
            const slatPitch = curtainH / slatCount;
            const slatGeo = new THREE.BoxGeometry(curtainW, Math.max(0.04, slatPitch - 0.008), 0.022);
            const ribGeo = new THREE.BoxGeometry(curtainW, 0.009, 0.032);

            for (let si = 0; si < slatCount; si++) {
              const slatY = curtainTop - (si + 0.5) * slatPitch;
              const slatMesh = new THREE.Mesh(slatGeo, shutterMat);
              slatMesh.position.set(0, slatY, 0);
              slatMesh.castShadow = true;
              opGroup.add(slatMesh);

              const ribMesh = new THREE.Mesh(ribGeo, shutterRibMat);
              ribMesh.position.set(0, slatY - slatPitch * 0.45, 0);
              opGroup.add(ribMesh);
            }

            // Reinforced bottom bar + central lock handle
            const botBarY = curtainTop - curtainH;
            const botBar = new THREE.Mesh(new THREE.BoxGeometry(curtainW, 0.042, 0.045), shutterBoxMat);
            botBar.position.set(0, botBarY, 0);
            const lockHandle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.028, 0.075), handleMat);
            lockHandle.position.set(0, botBarY + 0.03, 0);
            opGroup.add(botBar, lockHandle);

            // Internal ceiling track rails when oriented inward
            if (swingSign > 0) {
              const railLen = Math.min(1.5, Math.max(0.75, h * 0.52));
              const railGeo = new THREE.BoxGeometry(0.038, 0.042, railLen);
              const railL = new THREE.Mesh(railGeo, shutterBoxMat);
              railL.position.set(-w / 2 + 0.03, h - 0.06, railLen / 2 + 0.12);
              const railR = new THREE.Mesh(railGeo, shutterBoxMat);
              railR.position.set(w / 2 - 0.03, h - 0.06, railLen / 2 + 0.12);
              const crossRail = new THREE.Mesh(
                new THREE.BoxGeometry(Math.max(0.3, w - 0.04), 0.032, 0.035),
                shutterBoxMat
              );
              crossRail.position.set(0, h - 0.06, railLen + 0.1);
              opGroup.add(railL, railR, crossRail);
            }
          } else if (op.type === 'porta-doppia') {
            const swingSign = op.swingInward === false ? -1 : 1;
            const leafW = Math.max(0.25, (w - 0.09) / 2);
            const leafH = Math.max(0.4, h - 0.045);

            const leftPivot = new THREE.Group();
            leftPivot.position.set(-w / 2 + 0.04, leafH / 2, 0);
            leftPivot.rotation.y = swingSign * 0.28;
            const leftLeaf = new THREE.Mesh(new THREE.BoxGeometry(leafW, leafH, 0.04), doorLeafMat);
            leftLeaf.position.set(leafW / 2, 0, 0);
            leftLeaf.castShadow = true;
            const leftHandle = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.024, 0.075), handleMat);
            leftHandle.position.set(leafW - 0.09, 0.98 - leafH / 2, 0);
            leftPivot.add(leftLeaf, leftHandle);

            const rightPivot = new THREE.Group();
            rightPivot.position.set(w / 2 - 0.04, leafH / 2, 0);
            rightPivot.rotation.y = -swingSign * 0.28;
            const rightLeaf = new THREE.Mesh(new THREE.BoxGeometry(leafW, leafH, 0.04), doorLeafMat);
            rightLeaf.position.set(-leafW / 2, 0, 0);
            rightLeaf.castShadow = true;
            const rightHandle = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.024, 0.075), handleMat);
            rightHandle.position.set(-leafW + 0.09, 0.98 - leafH / 2, 0);
            rightPivot.add(rightLeaf, rightHandle);

            opGroup.add(leftPivot, rightPivot);
          } else {
            const swingSign = op.swingInward === false ? -1 : 1;
            const leafW = Math.max(0.3, w - 0.08);
            const leafH = Math.max(0.4, h - 0.045);

            const doorPivot = new THREE.Group();
            doorPivot.position.set(-w / 2 + 0.04, leafH / 2, 0);
            doorPivot.rotation.y = swingSign * 0.34;
            const leafMesh = new THREE.Mesh(new THREE.BoxGeometry(leafW, leafH, 0.042), doorLeafMat);
            leafMesh.position.set(leafW / 2, 0, 0);
            leafMesh.castShadow = true;
            const handleMesh = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.024, 0.08), handleMat);
            handleMesh.position.set(leafW - 0.09, 0.98 - leafH / 2, 0);
            doorPivot.add(leafMesh, handleMesh);
            opGroup.add(doorPivot);
          }

          if (isSelOp) {
            const selFrame = new THREE.LineSegments(
              new THREE.EdgesGeometry(new THREE.BoxGeometry(w + 0.04, h + 0.04, 0.14)),
              opSelMat
            );
            selFrame.position.set(0, sill + h / 2, 0);
            opGroup.add(selFrame);
          }

          roomGroup.add(opGroup);
        }

        const opPick = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.22), opPickMat);
        opPick.position.set(toX(pl.center.x), sill + h / 2, toZ(pl.center.y));
        opPick.rotation.y = -pl.angleRad;
        opPick.layers.set(1);
        opPick.userData = {
          obsId: op.id,
          obsType: 'opening',
          obsLabel:
            op.label ||
            (op.type === 'finestra'
              ? 'Finestra'
              : op.type === 'saracinesca'
              ? 'Saracinesca'
              : 'Porta'),
        };
        pickGroup.add(opPick);
      }
    }

    // 4. Main Runners & Cross Tees (Color-coded automatically when Stato Verifiche alerts trigger)
    const loadProfileAlert = result.checks.find(
      (c) => c.id === 'load-profile' && c.status !== 'ok'
    );
    const loadCrossAlert = result.checks.find(
      (c) => c.id === 'load-cross' && c.status !== 'ok'
    );
    const deflectionAlert = result.checks.find(
      (c) => c.id === 'deflection' && c.status !== 'ok'
    );
    const hangerLoadAlert = result.checks.find(
      (c) => c.id === 'hanger-load' && c.status !== 'ok'
    );
    const isMainOverloaded3D = Boolean(loadProfileAlert);
    const isCrossOverloaded3D = Boolean(loadCrossAlert);
    const isDeflectionAlert3D = Boolean(deflectionAlert);
    const isHangerAlert3D = Boolean(hangerLoadAlert);

    const mainRunnerMat = new THREE.MeshStandardMaterial(
      isMainOverloaded3D
        ? {
            color: 0xdc2626,
            emissive: new THREE.Color(0xef4444),
            emissiveIntensity: lightingMode === 'night' ? 0.9 : 0.48,
            roughness: 0.25,
            metalness: 0.42,
          }
        : isDeflectionAlert3D
        ? {
            color: 0x7c3aed,
            emissive: new THREE.Color(0x8b5cf6),
            emissiveIntensity: lightingMode === 'night' ? 0.85 : 0.42,
            roughness: 0.25,
            metalness: 0.45,
          }
        : {
            color: 0x1d4ed8,
            roughness: 0.24,
            metalness: 0.84,
          }
    );
    const mainAlertRailMat = isMainOverloaded3D
      ? new THREE.MeshBasicMaterial({ color: 0xff2a2a })
      : isDeflectionAlert3D
      ? new THREE.MeshBasicMaterial({ color: 0x8b5cf6 })
      : null;
    const deflectionDualRailMat =
      isMainOverloaded3D && isDeflectionAlert3D
        ? new THREE.MeshBasicMaterial({ color: 0x9333ea })
        : null;

    const crossTeeMat = new THREE.MeshStandardMaterial(
      isCrossOverloaded3D
        ? {
            color: 0xea580c,
            emissive: new THREE.Color(0xf97316),
            emissiveIntensity: lightingMode === 'night' ? 0.85 : 0.44,
            roughness: 0.26,
            metalness: 0.45,
          }
        : {
            color: 0x94a3b8,
            roughness: 0.28,
            metalness: 0.86,
          }
    );
    const crossTee600Mat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.28,
      metalness: 0.86,
    });

    const activeProfile = result.resolvedProfile;
    const faceW = activeProfile.faceWidthMm / 1000;
    const mainH = activeProfile.mainHeightMm / 1000;
    const highlightMain = isMainOverloaded3D || isDeflectionAlert3D;
    const runnerFlangeW = highlightMain ? Math.max(faceW, 0.028) : faceW;
    const runnerFlangeH = highlightMain ? 0.006 : 0.004;
    const runnerWebT = highlightMain ? 0.008 : 0.005;

    for (const seg of result.mainRunners) {
      const segCeilH = seg.ceilingHeightMm / 1000;
      const len = seg.lengthMm / 1000;
      const cx = toX((seg.x1 + seg.x2) / 2);
      const cz = toZ((seg.y1 + seg.y2) / 2);
      const isHoriz = Math.abs(seg.y1 - seg.y2) < 1;

      // Vertical web + horizontal flange for realistic inverted-T look
      const webGeo = new THREE.BoxGeometry(
        isHoriz ? len : runnerWebT,
        mainH,
        isHoriz ? runnerWebT : len
      );
      const flangeGeo = new THREE.BoxGeometry(
        isHoriz ? len : runnerFlangeW,
        runnerFlangeH,
        isHoriz ? runnerFlangeW : len
      );
      const webMesh = new THREE.Mesh(webGeo, mainRunnerMat);
      const flangeMesh = new THREE.Mesh(flangeGeo, mainRunnerMat);
      webMesh.position.set(cx, segCeilH + mainH / 2 + 0.001, cz);
      flangeMesh.position.set(cx, segCeilH + (highlightMain ? 0.001 : 0.002), cz);
      webMesh.castShadow = true;
      roomGroup.add(webMesh, flangeMesh);

      if (mainAlertRailMat) {
        const topRailGeo = new THREE.BoxGeometry(
          isHoriz ? len : 0.012,
          0.006,
          isHoriz ? 0.012 : len
        );
        const topRailMesh = new THREE.Mesh(topRailGeo, mainAlertRailMat);
        topRailMesh.position.set(cx, segCeilH + mainH + 0.004, cz);
        roomGroup.add(topRailMesh);
      }
      if (deflectionDualRailMat) {
        const dGeo = new THREE.BoxGeometry(
          isHoriz ? len : 0.01,
          0.006,
          isHoriz ? 0.01 : len
        );
        const dMesh = new THREE.Mesh(dGeo, deflectionDualRailMat);
        dMesh.position.set(
          isHoriz ? cx : cx + 0.014,
          segCeilH + mainH + 0.004,
          isHoriz ? cz + 0.014 : cz
        );
        roomGroup.add(dMesh);
      }
    }

    const cross1200W = isCrossOverloaded3D ? Math.max(faceW, 0.025) : faceW;
    const cross1200H = isCrossOverloaded3D ? mainH * 0.92 : mainH * 0.85;
    for (const seg of result.crossTees1200) {
      const segCeilH = seg.ceilingHeightMm / 1000;
      const len = seg.lengthMm / 1000;
      const cx = toX((seg.x1 + seg.x2) / 2);
      const cz = toZ((seg.y1 + seg.y2) / 2);
      const isHoriz = Math.abs(seg.y1 - seg.y2) < 1;
      const geo = new THREE.BoxGeometry(isHoriz ? len : cross1200W, cross1200H, isHoriz ? cross1200W : len);
      const mesh = new THREE.Mesh(geo, crossTeeMat);
      mesh.position.set(cx, segCeilH + cross1200H / 2 + 0.001, cz);
      roomGroup.add(mesh);
    }

    for (const seg of result.crossTees600) {
      const segCeilH = seg.ceilingHeightMm / 1000;
      const len = seg.lengthMm / 1000;
      const cx = toX((seg.x1 + seg.x2) / 2);
      const cz = toZ((seg.y1 + seg.y2) / 2);
      const isHoriz = Math.abs(seg.y1 - seg.y2) < 1;
      const geo = new THREE.BoxGeometry(isHoriz ? len : faceW, mainH * 0.72, isHoriz ? faceW : len);
      const mesh = new THREE.Mesh(geo, crossTee600Mat);
      mesh.position.set(cx, segCeilH + (mainH * 0.72) / 2 + 0.001, cz);
      roomGroup.add(mesh);
    }

    // 4b. Vertical Riser Fascias (Velette di raccordo) & Lower Angles for Drop Zones (Ribassi)
    if (result.dropZones.length > 0) {
      const velettaMat = new THREE.MeshStandardMaterial({
        color: lightingMode === 'night' ? 0xdbeafe : 0xe2e8f0,
        roughness: 0.82,
        metalness: 0.05,
      });
      const coveMat = new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        emissive: new THREE.Color(0xfde047),
        emissiveIntensity: lightingMode === 'night' ? 1.4 : 0.25,
        roughness: 0.2,
      });
      for (const dz of result.dropZones) {
        const dropCeilH = dz.ceilingHeightMm / 1000;
        const riserH = Math.max(0.05, ceilH - dropCeilH);
        const isSelDz = selectedObstacleId === dz.obstacleId;
        for (const rEdge of dz.riserEdges) {
          const ax = toX(rEdge.x1);
          const az = toZ(rEdge.y1);
          const bx = toX(rEdge.x2);
          const bz = toZ(rEdge.y2);
          const segLen = Math.hypot(bx - ax, bz - az);
          const angle = Math.atan2(bz - az, bx - ax);

          const vGeo = new THREE.BoxGeometry(segLen, riserH, 0.025);
          const vMesh = new THREE.Mesh(vGeo, velettaMat);
          vMesh.position.set((ax + bx) / 2, dropCeilH + riserH / 2, (az + bz) / 2);
          vMesh.rotation.y = -angle;
          vMesh.castShadow = true;
          roomGroup.add(vMesh);

          const trimGeo = new THREE.BoxGeometry(segLen, 0.026, 0.028);
          const trimMesh = new THREE.Mesh(trimGeo, wallAngleMat);
          trimMesh.position.set((ax + bx) / 2, dropCeilH + 0.013, (az + bz) / 2);
          trimMesh.rotation.y = -angle;
          roomGroup.add(trimMesh);

          // Indirect cove LED accent strip along top of veletta or highlight when selected
          const coveGeo = new THREE.BoxGeometry(segLen, 0.014, 0.014);
          const coveMesh = new THREE.Mesh(
            coveGeo,
            isSelDz
              ? new THREE.MeshBasicMaterial({ color: 0x2563eb })
              : coveMat
          );
          coveMesh.position.set((ax + bx) / 2, ceilH - 0.02, (az + bz) / 2);
          coveMesh.rotation.y = -angle;
          roomGroup.add(coveMesh);
        }
      }
    }

    // 4c. Architectural Obstacles + Pick Proxy Layer (Layers 1 for Raycasting)
    const concreteMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.85, metalness: 0.05 });
    const plinthMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.65, metalness: 0.15 });
    const stairStepMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.62, metalness: 0.1 });
    const stairSideMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.45, metalness: 0.4 });
    const mezzanineDeckMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.65, metalness: 0.08 });
    const mezzanineSteelMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.3, metalness: 0.82 });
    const internalWallMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.86, metalness: 0.03 });
    const curvedInternalWallMat = new THREE.MeshStandardMaterial({
      color: lightingMode === 'night' ? 0x475569 : 0x64748b,
      roughness: 0.8,
      metalness: 0.08,
    });
    const closedDropMat = new THREE.MeshStandardMaterial({ color: 0xdbeafe, roughness: 0.8, metalness: 0.05 });
    const pickMat = new THREE.MeshBasicMaterial({ visible: false });
    const selectedOutlineMat = new THREE.LineBasicMaterial({ color: 0x2563eb });

    const dimMarkers: DimMarker[] = [];

    for (const obs of room.obstacles || []) {
      const isAbbasso = obs.type === 'abbasso';
      const bMinX = uMinXm;
      const bMaxX = uMaxXm;
      const bMinZ = uMinYm;
      const bMaxZ = uMaxYm;

      const ox = Math.max(bMinX, Math.min(bMaxX, obs.xMm / 1000));
      const oz = Math.max(bMinZ, Math.min(bMaxZ, obs.yMm / 1000));
      const ow = Math.min(bMaxX - ox, Math.max(0.05, obs.widthMm / 1000));
      const od = Math.min(bMaxZ - oz, Math.max(0.05, obs.depthMm / 1000));
      if (ow < 0.02 || od < 0.02) continue;

      const cx = ox + ow / 2 - Lx / 2;
      const cz = oz + od / 2 - Ly / 2;
      const isSelected = selectedObstacleId === obs.id;
      const obsGroup = new THREE.Group();

      // Add raycast pick proxy box on layer 1 for every obstacle (especially abbasso/ribasso)
      const pickYBottom = isAbbasso
        ? Math.min(ceilH - 0.05, Math.max(1.8, (obs.elevationMm ?? result.effectiveCeilingHeightMm - 300) / 1000))
        : 0;
      const pickH = isAbbasso ? Math.max(0.18, roomH - pickYBottom) : roomH;
      const proxyMesh = new THREE.Mesh(new THREE.BoxGeometry(ow, pickH, od), pickMat);
      proxyMesh.position.set(cx, pickYBottom + pickH / 2, cz);
      proxyMesh.layers.set(1);
      proxyMesh.userData = {
        obsId: obs.id,
        obsType: obs.type,
        obsLabel: obs.label || obs.type,
      };
      pickGroup.add(proxyMesh);

      if (obs.type === 'colonna') {
        if (obs.shape === 'round') {
          const rad = Math.min(ow, od) / 2;
          const shaft = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad, roomH, 24), concreteMat);
          shaft.position.set(cx, roomH / 2, cz);
          shaft.castShadow = true;
          shaft.receiveShadow = true;
          obsGroup.add(shaft);

          const base = new THREE.Mesh(new THREE.CylinderGeometry(rad + 0.025, rad + 0.025, 0.12, 24), plinthMat);
          base.position.set(cx, 0.06, cz);
          obsGroup.add(base);

          const collar = new THREE.Mesh(new THREE.CylinderGeometry(rad + 0.024, rad + 0.024, 0.028, 24), wallAngleMat);
          collar.position.set(cx, ceilH + 0.014, cz);
          obsGroup.add(collar);
        } else {
          const shaft = new THREE.Mesh(new THREE.BoxGeometry(ow, roomH, od), concreteMat);
          shaft.position.set(cx, roomH / 2, cz);
          shaft.castShadow = true;
          shaft.receiveShadow = true;
          obsGroup.add(shaft);

          const base = new THREE.Mesh(new THREE.BoxGeometry(ow + 0.04, 0.12, od + 0.04), plinthMat);
          base.position.set(cx, 0.06, cz);
          obsGroup.add(base);

          const collar = new THREE.Mesh(new THREE.BoxGeometry(ow + 0.045, 0.028, od + 0.045), wallAngleMat);
          collar.position.set(cx, ceilH + 0.014, cz);
          obsGroup.add(collar);
        }
      } else if (obs.type === 'scala') {
        const stairTop = Math.min(roomH - 0.1, Math.max(ceilH + 0.35, 2.9));
        if (obs.shape === 'round') {
          const rad = Math.min(ow, od) / 2;
          const poleRad = Math.max(0.05, Math.min(0.11, rad * 0.14));
          const poleMesh = new THREE.Mesh(
            new THREE.CylinderGeometry(poleRad, poleRad, stairTop + 0.9, 16),
            stairSideMat
          );
          poleMesh.position.set(cx, (stairTop + 0.9) / 2, cz);
          poleMesh.castShadow = true;
          obsGroup.add(poleMesh);

          const treadCount = 13;
          const totalSweep = Math.PI * 1.85;
          const stepAng = totalSweep / treadCount;
          const stepRise = stairTop / treadCount;

          for (let s = 0; s < treadCount; s++) {
            const ang0 = s * stepAng;
            const ang1 = ang0 + stepAng * 0.94;
            const yTread = (s + 1) * stepRise;
            const treadShape = new THREE.Shape();
            treadShape.moveTo(poleRad * Math.cos(ang0), -poleRad * Math.sin(ang0));
            treadShape.lineTo(rad * Math.cos(ang0), -rad * Math.sin(ang0));
            treadShape.absarc(0, 0, rad, -ang0, -ang1, true);
            treadShape.lineTo(poleRad * Math.cos(ang1), -poleRad * Math.sin(ang1));
            treadShape.closePath();

            const treadGeo = new THREE.ExtrudeGeometry(treadShape, {
              depth: 0.045,
              bevelEnabled: false,
            });
            const treadMesh = new THREE.Mesh(treadGeo, stairStepMat);
            treadMesh.rotation.x = -Math.PI / 2;
            treadMesh.position.set(cx, yTread - 0.045, cz);
            treadMesh.castShadow = true;
            treadMesh.receiveShadow = true;
            obsGroup.add(treadMesh);

            const balH = 0.85;
            const bx = cx + (rad - 0.04) * Math.cos((ang0 + ang1) / 2);
            const bz = cz + (rad - 0.04) * Math.sin((ang0 + ang1) / 2);
            const bal = new THREE.Mesh(
              new THREE.CylinderGeometry(0.014, 0.014, balH, 8),
              stairSideMat
            );
            bal.position.set(bx, yTread + balH / 2, bz);
            obsGroup.add(bal);
          }

          const ringGeo = new THREE.TorusGeometry(rad + 0.015, 0.018, 10, 32);
          const ringMesh = new THREE.Mesh(ringGeo, wallAngleMat);
          ringMesh.rotation.x = Math.PI / 2;
          ringMesh.position.set(cx, ceilH + 0.014, cz);
          obsGroup.add(ringMesh);
        } else {
          const alongZ = od >= ow;
          const runLen = alongZ ? od : ow;
          const runWidth = alongZ ? ow : od;
          const steps = Math.max(6, Math.min(16, Math.round(runLen / 0.28)));
          const stepRun = runLen / steps;
          const stepRise = stairTop / steps;

          for (let s = 0; s < steps; s++) {
            const h = (s + 1) * stepRise;
            const stepGeo = alongZ
              ? new THREE.BoxGeometry(runWidth - 0.08, h, stepRun * 0.98)
              : new THREE.BoxGeometry(stepRun * 0.98, h, runWidth - 0.08);
            const stepMesh = new THREE.Mesh(stepGeo, stairStepMat);
            if (alongZ) {
              stepMesh.position.set(cx, h / 2, cz - od / 2 + (s + 0.5) * stepRun);
            } else {
              stepMesh.position.set(cx - ow / 2 + (s + 0.5) * stepRun, h / 2, cz);
            }
            stepMesh.castShadow = true;
            stepMesh.receiveShadow = true;
            obsGroup.add(stepMesh);
          }

          const sideThickness = 0.04;
          const sideGeo = alongZ
            ? new THREE.BoxGeometry(sideThickness, stairTop * 0.55, runLen)
            : new THREE.BoxGeometry(runLen, stairTop * 0.55, sideThickness);
          const sLeft = new THREE.Mesh(sideGeo, stairSideMat);
          const sRight = new THREE.Mesh(sideGeo, stairSideMat);
          if (alongZ) {
            sLeft.position.set(cx - ow / 2 + sideThickness / 2, stairTop * 0.4, cz);
            sRight.position.set(cx + ow / 2 - sideThickness / 2, stairTop * 0.4, cz);
          } else {
            sLeft.position.set(cx, stairTop * 0.4, cz - od / 2 + sideThickness / 2);
            sRight.position.set(cx, stairTop * 0.4, cz + od / 2 - sideThickness / 2);
          }
          obsGroup.add(sLeft, sRight);

          const trimCollar = new THREE.Mesh(new THREE.BoxGeometry(ow + 0.04, 0.028, od + 0.04), wallAngleMat);
          trimCollar.position.set(cx, ceilH + 0.014, cz);
          obsGroup.add(trimCollar);
        }
      } else if (obs.type === 'muro' || obs.type === 'rientranza') {
        if (obs.type === 'muro' && (obs.shape === 'round' || Math.abs(obs.rotationDeg || 0) > 0.5)) {
          const outlinePts = getCurvedWallOutline(obs, room.lengthMm, room.widthMm, 26, roomBoundsMm);
          if (outlinePts.length >= 3) {
            const wallShape = new THREE.Shape();
            wallShape.moveTo(toX(outlinePts[0].x), -toZ(outlinePts[0].y));
            for (let i = 1; i < outlinePts.length; i++) {
              wallShape.lineTo(toX(outlinePts[i].x), -toZ(outlinePts[i].y));
            }
            wallShape.closePath();

            const extrudeGeo = new THREE.ExtrudeGeometry(wallShape, {
              depth: roomH,
              bevelEnabled: false,
            });
            const isCurvedInternal = obs.shape === 'round';
            const wallMesh = new THREE.Mesh(
              extrudeGeo,
              isCurvedInternal ? curvedInternalWallMat : internalWallMat
            );
            wallMesh.rotation.x = -Math.PI / 2;
            wallMesh.castShadow = true;
            wallMesh.receiveShadow = true;
            obsGroup.add(wallMesh);

            if (isCurvedInternal) {
              const cEdges = new THREE.LineSegments(
                new THREE.EdgesGeometry(extrudeGeo, 28),
                wallEdgeMat
              );
              cEdges.rotation.x = -Math.PI / 2;
              obsGroup.add(cEdges);
            }

            const trimGeo = new THREE.ExtrudeGeometry(wallShape, {
              depth: 0.028,
              bevelEnabled: false,
            });
            const collar = new THREE.Mesh(trimGeo, wallAngleMat);
            collar.rotation.x = -Math.PI / 2;
            collar.position.y = ceilH;
            collar.scale.set(1.005, 1.005, 1);
            obsGroup.add(collar);
          }
        } else {
          const wallMesh = new THREE.Mesh(new THREE.BoxGeometry(ow, roomH, od), internalWallMat);
          wallMesh.position.set(cx, roomH / 2, cz);
          wallMesh.castShadow = true;
          wallMesh.receiveShadow = true;
          obsGroup.add(wallMesh);

          const edges = new THREE.LineSegments(new THREE.EdgesGeometry(wallMesh.geometry), wallEdgeMat);
          edges.position.copy(wallMesh.position);
          obsGroup.add(edges);

          const plinth = new THREE.Mesh(new THREE.BoxGeometry(ow + 0.02, 0.08, od + 0.02), plinthMat);
          plinth.position.set(cx, 0.04, cz);
          obsGroup.add(plinth);

          const collar = new THREE.Mesh(new THREE.BoxGeometry(ow + 0.04, 0.028, od + 0.04), wallAngleMat);
          collar.position.set(cx, ceilH + 0.014, cz);
          obsGroup.add(collar);
        }
      } else if (obs.type === 'soppalco') {
        const elev = Math.min(roomH - 0.5, Math.max(1.8, (obs.elevationMm ?? 2300) / 1000));
        const deckThick = 0.16;

        const deck = new THREE.Mesh(new THREE.BoxGeometry(ow, deckThick, od), mezzanineDeckMat);
        deck.position.set(cx, elev - deckThick / 2, cz);
        deck.castShadow = true;
        deck.receiveShadow = true;
        obsGroup.add(deck);

        const fascia = new THREE.Mesh(new THREE.BoxGeometry(ow + 0.02, deckThick + 0.02, od + 0.02), mezzanineSteelMat);
        fascia.position.set(cx, elev - deckThick / 2, cz);
        fascia.scale.set(1, 0.35, 1);
        obsGroup.add(fascia);

        const postGeo = new THREE.BoxGeometry(0.09, elev, 0.09);
        const postCoords = [
          [cx - ow / 2 + 0.05, cz - od / 2 + 0.05],
          [cx + ow / 2 - 0.05, cz - od / 2 + 0.05],
          [cx - ow / 2 + 0.05, cz + od / 2 - 0.05],
          [cx + ow / 2 - 0.05, cz + od / 2 - 0.05],
        ];
        for (const [px, pz] of postCoords) {
          const post = new THREE.Mesh(postGeo, mezzanineSteelMat);
          post.position.set(px, elev / 2, pz);
          post.castShadow = true;
          obsGroup.add(post);
        }

        const railH = Math.min(1.0, roomH - elev - 0.1);
        if (railH > 0.2) {
          const railTop = new THREE.Mesh(new THREE.BoxGeometry(ow, 0.04, 0.04), mezzanineSteelMat);
          railTop.position.set(cx, elev + railH, cz + od / 2 - 0.02);
          const railSide = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, od), mezzanineSteelMat);
          railSide.position.set(cx + ow / 2 - 0.02, elev + railH, cz);
          const postRailGeo = new THREE.BoxGeometry(0.035, railH, 0.035);
          const cornerPost = new THREE.Mesh(postRailGeo, mezzanineSteelMat);
          cornerPost.position.set(cx + ow / 2 - 0.02, elev + railH / 2, cz + od / 2 - 0.02);
          obsGroup.add(railTop, railSide, cornerPost);
        }
      } else if (obs.type === 'abbasso') {
        const dropCeilH = Math.min(ceilH - 0.05, Math.max(1.8, (obs.elevationMm ?? 2400) / 1000));
        if (obs.abbassoMode === 'chiuso') {
          const dropHeight = Math.max(0.1, roomH - dropCeilH);
          const bulk = new THREE.Mesh(new THREE.BoxGeometry(ow, dropHeight, od), closedDropMat);
          bulk.position.set(cx, dropCeilH + dropHeight / 2, cz);
          bulk.castShadow = true;
          obsGroup.add(bulk);

          const edges = new THREE.LineSegments(new THREE.EdgesGeometry(bulk.geometry), wallEdgeMat);
          edges.position.copy(bulk.position);
          obsGroup.add(edges);

          const collar = new THREE.Mesh(new THREE.BoxGeometry(ow + 0.03, 0.028, od + 0.03), wallAngleMat);
          collar.position.set(cx, ceilH + 0.014, cz);
          obsGroup.add(collar);
        }

        // 3D Label Marker for Ribasso
        dimMarkers.push({
          id: `rib-${obs.id}`,
          label: `${obs.label || 'Ribasso'} · H ${dropCeilH.toFixed(2)} m`,
          worldPos: new THREE.Vector3(cx, dropCeilH - 0.16, cz),
          tone: 'blue',
        });
      }

      // Selection bounding wireframe & floor projection ring when selected
      if (isSelected) {
        const selGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(ow + 0.04, pickH + 0.03, od + 0.04));
        const selFrame = new THREE.LineSegments(selGeo, selectedOutlineMat);
        selFrame.position.set(cx, pickYBottom + pickH / 2, cz);
        obsGroup.add(selFrame);

        if (isAbbasso) {
          const floorRing = new THREE.LineSegments(
            new THREE.EdgesGeometry(new THREE.BoxGeometry(ow, 0.012, od)),
            selectedOutlineMat
          );
          floorRing.position.set(cx, 0.012, cz);
          obsGroup.add(floorRing);
        }
      }

      roomGroup.add(obsGroup);
    }

    // Room-level 3D Dimension Markers
    dimMarkers.push(
      {
        id: 'dim-len',
        label: `L ${(Lx).toFixed(2)} m`,
        worldPos: new THREE.Vector3(0, 0.14, Ly / 2 + 0.25),
        tone: 'neutral',
      },
      {
        id: 'dim-wid',
        label: `P ${(Ly).toFixed(2)} m`,
        worldPos: new THREE.Vector3(Lx / 2 + 0.28, 0.14, 0),
        tone: 'neutral',
      },
      {
        id: 'dim-roomh',
        label: `Stanza H ${roomH.toFixed(2)} m`,
        worldPos: new THREE.Vector3(-Lx / 2 - 0.25, roomH * 0.88, -Ly / 2),
        tone: 'amber',
      },
      {
        id: 'dim-ceilh',
        label: `Controsoffitto H ${ceilH.toFixed(2)} m`,
        worldPos: new THREE.Vector3(-Lx / 2 - 0.25, ceilH, Ly / 2),
        tone: 'blue',
      }
    );
    refs.dimMarkers = dimMarkers;

    // 5. Composite 3-Part Hanger Assemblies (Pendini: Anchor Plate + Rod + Spring Clip)
    if (result.hangers.length > 0) {
      const isNonius = /nonius/i.test(result.resolvedHanger.name || room.hangerTypeId);
      const hangerRadius = isHangerAlert3D ? 0.013 : isNonius ? 0.011 : 0.0065;
      const rodGeo = new THREE.CylinderGeometry(hangerRadius, hangerRadius, 1, 8);
      const rodMat = new THREE.MeshStandardMaterial(
        isHangerAlert3D
          ? {
              color: 0xc026d3,
              emissive: new THREE.Color(0xe879f9),
              emissiveIntensity: lightingMode === 'night' ? 0.9 : 0.5,
              roughness: 0.25,
              metalness: 0.4,
            }
          : {
              color: 0x334155,
              roughness: 0.3,
              metalness: 0.88,
            }
      );
      const hangerInst = new THREE.InstancedMesh(rodGeo, rodMat, result.hangers.length);

      const plateSize = isHangerAlert3D ? 0.095 : 0.065;
      const plateGeo = new THREE.BoxGeometry(plateSize, isHangerAlert3D ? 0.018 : 0.012, plateSize);
      const plateMat = new THREE.MeshStandardMaterial(
        isHangerAlert3D
          ? {
              color: 0xa21caf,
              emissive: new THREE.Color(0xd946ef),
              emissiveIntensity: 0.45,
              roughness: 0.3,
              metalness: 0.4,
            }
          : { color: 0x475569, roughness: 0.45, metalness: 0.78 }
      );
      const plateInst = new THREE.InstancedMesh(plateGeo, plateMat, result.hangers.length);

      const clipSize = isHangerAlert3D ? 0.048 : 0.032;
      const clipGeo = new THREE.BoxGeometry(clipSize, isHangerAlert3D ? 0.056 : 0.042, clipSize);
      const clipMat = new THREE.MeshStandardMaterial(
        isHangerAlert3D
          ? {
              color: 0xc026d3,
              emissive: new THREE.Color(0xe879f9),
              emissiveIntensity: 0.55,
              roughness: 0.25,
              metalness: 0.45,
            }
          : { color: 0x1d4ed8, roughness: 0.35, metalness: 0.72 }
      );
      const clipInst = new THREE.InstancedMesh(clipGeo, clipMat, result.hangers.length);

      result.hangers.forEach((pt, idx) => {
        const hCeil = pt.ceilingHeightMm / 1000;
        const hLen = Math.max(0.05, roomH - (hCeil + mainH));
        const hx = toX(pt.x);
        const hz = toZ(pt.y);

        _posVec.set(hx, hCeil + mainH + hLen / 2, hz);
        _scaleVec.set(1, hLen, 1);
        _mat4.compose(_posVec, _quat, _scaleVec);
        hangerInst.setMatrixAt(idx, _mat4);

        _mat4.makeTranslation(hx, roomH - 0.006, hz);
        plateInst.setMatrixAt(idx, _mat4);

        _mat4.makeTranslation(hx, hCeil + mainH + 0.012, hz);
        clipInst.setMatrixAt(idx, _mat4);
      });

      hangerInst.instanceMatrix.needsUpdate = true;
      hangerInst.computeBoundingSphere();
      plateInst.instanceMatrix.needsUpdate = true;
      plateInst.computeBoundingSphere();
      clipInst.instanceMatrix.needsUpdate = true;
      clipInst.computeBoundingSphere();
      roomGroup.add(hangerInst, plateInst, clipInst);
    }

    // 6. Optional 45° Stability Braces
    if (room.stabilityBracingEnabled && result.stabilityBraces.length > 0) {
      const braceMat = new THREE.MeshStandardMaterial({
        color: 0xdc2626,
        roughness: 0.35,
        metalness: 0.7,
      });
      const braceSpan = Math.min(plenum, 1.2);
      const diagLen = Math.hypot(braceSpan, braceSpan);
      const braceGeo = new THREE.CylinderGeometry(0.0085, 0.0085, diagLen, 6);

      for (const pt of result.stabilityBraces) {
        const bx = toX(pt.x);
        const bz = toZ(pt.y);
        const dirs = [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ];
        for (const [dx, dz] of dirs) {
          const strut = new THREE.Mesh(braceGeo, braceMat);
          strut.position.set(
            bx + (dx * braceSpan) / 2,
            ceilH + 0.038 + braceSpan / 2,
            bz + (dz * braceSpan) / 2
          );
          if (dx !== 0) strut.rotation.z = dx * (Math.PI / 4);
          if (dz !== 0) strut.rotation.x = -dz * (Math.PI / 4);
          roomGroup.add(strut);
        }
      }
    }

    // 7. 60x60 Panels + Multi-Part Fixtures inside panelsGroup
    if (panelMode !== 'hidden') {
      const tileMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: tileTex,
        roughness: 0.86,
        metalness: 0.02,
        transparent: panelMode === 'ghost',
        opacity: panelMode === 'ghost' ? 0.34 : 1.0,
        depthWrite: panelMode === 'solid',
      });
      const cutTileMat = new THREE.MeshStandardMaterial({
        color: 0xf1f5f9,
        map: tileTex,
        roughness: 0.88,
        metalness: 0.02,
        transparent: panelMode === 'ghost',
        opacity: panelMode === 'ghost' ? 0.34 : 1.0,
        depthWrite: panelMode === 'solid',
      });
      const dropTileMat = new THREE.MeshStandardMaterial({
        color: 0xe0f2fe,
        map: tileTex,
        roughness: 0.84,
        metalness: 0.02,
        transparent: panelMode === 'ghost',
        opacity: panelMode === 'ghost' ? 0.34 : 1.0,
        depthWrite: panelMode === 'solid',
      });

      const criticalCutTileMat = new THREE.MeshStandardMaterial({
        color: 0xfbbf24,
        emissive: new THREE.Color(0xd97706),
        emissiveIntensity: lightingMode === 'night' ? 0.55 : 0.28,
        map: tileTex,
        roughness: 0.78,
        metalness: 0.04,
        transparent: panelMode === 'ghost',
        opacity: panelMode === 'ghost' ? 0.65 : 1.0,
        depthWrite: panelMode === 'solid',
      });

      const curvedObsList = (room.obstacles || []).filter(isCurvedOrRotatedObstacle);
      const hasCurvedOuterWall = (result.curvedWallSummaries?.length || 0) > 0;
      const roomLxMm = Math.max(600, room.lengthMm);
      const roomLyMm = Math.max(600, room.widthMm);
      const curvedBoxes = curvedObsList.map((o) =>
        getObstacleWorldAabb(o, roomLxMm, roomLyMm, roomBoundsMm)
      );

      let activePointLights = 0;

      for (const cell of result.cells) {
        const cellCeilH = cell.ceilingHeightMm / 1000;

        if (cell.fixture) {
          const meta = FIXTURE_CATALOG[cell.fixture];
          const fixGroup = new THREE.Group();
          const cx = toX(cell.xMm + cell.wMm / 2);
          const cz = toZ(cell.yMm + cell.hMm / 2);

          if (cell.fixture === 'plafoniera') {
            // 3-part LED Panel: Aluminum Frame + Opal Diffuser + Top Driver Box
            const bezel = new THREE.Mesh(
              new THREE.BoxGeometry(0.576, 0.024, 0.576),
              new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.3, metalness: 0.78 })
            );
            const diffuser = new THREE.Mesh(
              new THREE.BoxGeometry(0.52, 0.01, 0.52),
              new THREE.MeshStandardMaterial({
                color: 0xfffbeb,
                emissive: new THREE.Color(0xfef08a),
                emissiveIntensity: lightingMode === 'night' ? 1.55 : 0.65,
                roughness: 0.2,
              })
            );
            diffuser.position.y = -0.01;
            const driverBox = new THREE.Mesh(
              new THREE.BoxGeometry(0.18, 0.045, 0.1),
              new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4, metalness: 0.7 })
            );
            driverBox.position.y = 0.032;
            fixGroup.add(bezel, diffuser, driverBox);

            if (lightingMode === 'night' && activePointLights < 5) {
              const pLight = new THREE.PointLight(0xfef3c7, 2.8, 5.5, 1.8);
              pLight.position.set(0, -0.18, 0);
              fixGroup.add(pLight);
              activePointLights++;
            }
          } else if (cell.fixture === 'diffusore') {
            // Multi-part HVAC Anemostat Diffuser + Plenum Duct Collar
            const outerRing = new THREE.Mesh(
              new THREE.BoxGeometry(0.576, 0.022, 0.576),
              new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35, metalness: 0.45 })
            );
            fixGroup.add(outerRing);
            for (const sz of [0.42, 0.28, 0.14]) {
              const louver = new THREE.Mesh(
                new THREE.BoxGeometry(sz, 0.018, sz),
                new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.35, metalness: 0.6 })
              );
              louver.position.y = -0.01 - (0.45 - sz) * 0.03;
              fixGroup.add(louver);
            }
            const ductCollar = new THREE.Mesh(
              new THREE.CylinderGeometry(0.12, 0.12, 0.12, 16),
              new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.35, metalness: 0.8 })
            );
            ductCollar.position.y = 0.065;
            fixGroup.add(ductCollar);
          } else {
            // Botola / Carico 3-part assembly
            const frame = new THREE.Mesh(
              new THREE.BoxGeometry(0.57, 0.026, 0.57),
              new THREE.MeshStandardMaterial({ color: meta.color, roughness: 0.4, metalness: 0.45 })
            );
            const inner = new THREE.Mesh(
              new THREE.BoxGeometry(0.49, 0.014, 0.49),
              new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.6, metalness: 0.1 })
            );
            inner.position.y = -0.008;
            const latch = new THREE.Mesh(
              new THREE.BoxGeometry(0.06, 0.016, 0.03),
              new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.3, metalness: 0.8 })
            );
            latch.position.set(0.18, -0.012, 0);
            fixGroup.add(frame, inner, latch);
          }

          fixGroup.position.set(cx, cellCeilH + 0.012, cz);
          panelsGroup.add(fixGroup);

          if (isCrossOverloaded3D && !cell.independentSuspension) {
            const alertFixWire = new THREE.LineSegments(
              new THREE.EdgesGeometry(new THREE.BoxGeometry(0.6, 0.06, 0.6)),
              new THREE.LineBasicMaterial({ color: 0xea580c })
            );
            alertFixWire.position.set(cx, cellCeilH + 0.01, cz);
            panelsGroup.add(alertFixWire);
          }

          const isSelFix =
            selected3DItem?.kind === 'fixture' &&
            selected3DItem.row === cell.row &&
            selected3DItem.col === cell.col;
          if (isSelFix) {
            const selWire = new THREE.LineSegments(
              new THREE.EdgesGeometry(new THREE.BoxGeometry(0.6, 0.08, 0.6)),
              new THREE.LineBasicMaterial({ color: 0x2563eb })
            );
            selWire.position.set(cx, cellCeilH + 0.015, cz);
            panelsGroup.add(selWire);
          }

          const basePickY = cellCeilH + 0.015;
          const fixPick = new THREE.Mesh(
            new THREE.BoxGeometry(0.58, 0.1, 0.58),
            new THREE.MeshBasicMaterial({ visible: false })
          );
          fixPick.position.set(cx, basePickY - sceneRefs.current.currentExplodeOffset, cz);
          fixPick.layers.set(1);
          fixPick.userData = {
            obsId: `fix-${cell.row}-${cell.col}`,
            obsType: 'fixture',
            obsLabel: `${meta.label} [${cell.row + 1},${cell.col + 1}]`,
            row: cell.row,
            col: cell.col,
            isExplodablePick: true,
            basePickY,
          };
          pickGroup.add(fixPick);
          continue;
        }

        const isCriticalCut = cell.status === 'cut' && cell.minCutDimMm < 150;
        const matToUse = isCriticalCut
          ? criticalCutTileMat
          : cell.isDroppedZone
          ? dropTileMat
          : cell.status === 'full'
          ? tileMat
          : cutTileMat;

        for (const cr of cell.clipRects) {
          const touchesObstacleCurve =
            curvedObsList.length > 0 &&
            curvedBoxes.some(
              (ab) => cr.x < ab.x2 && cr.x + cr.w > ab.x1 && cr.y < ab.y2 && cr.y + cr.h > ab.y1
            );

          const touchesOuterCurve =
            hasCurvedOuterWall &&
            (!isPointInPolygon(cr.x + 2, cr.y + 2, result.polygon) ||
              !isPointInPolygon(cr.x + cr.w - 2, cr.y + 2, result.polygon) ||
              !isPointInPolygon(cr.x + cr.w - 2, cr.y + cr.h - 2, result.polygon) ||
              !isPointInPolygon(cr.x + 2, cr.y + cr.h - 2, result.polygon) ||
              result.polygon.some(
                (p) => p.x >= cr.x - 2 && p.x <= cr.x + cr.w + 2 && p.y >= cr.y - 2 && p.y <= cr.y + cr.h + 2
              ));

          if (!touchesObstacleCurve && !touchesOuterCurve) {
            const pw = Math.max(0.02, cr.w / 1000 - 0.016);
            const ph = Math.max(0.02, cr.h / 1000 - 0.016);
            const geo = new THREE.BoxGeometry(pw, 0.016, ph);
            const mesh = new THREE.Mesh(geo, matToUse);
            mesh.position.set(toX(cr.x + cr.w / 2), cellCeilH + 0.008, toZ(cr.y + cr.h / 2));
            mesh.castShadow = panelMode === 'solid';
            mesh.receiveShadow = true;
            panelsGroup.add(mesh);
          } else {
            const subN = 4;
            const sw = cr.w / subN;
            const sh = cr.h / subN;
            for (let ix = 0; ix < subN; ix++) {
              for (let iy = 0; iy < subN; iy++) {
                const sx = cr.x + ix * sw;
                const sy = cr.y + iy * sh;
                const mx = sx + sw / 2;
                const my = sy + sh / 2;
                if (hasCurvedOuterWall && !isPointInPolygon(mx, my, result.polygon)) {
                  continue;
                }
                if (
                  curvedObsList.some((o) =>
                    isPointInsideObstacle(o, mx, my, roomLxMm, roomLyMm, roomBoundsMm)
                  )
                ) {
                  continue;
                }
                const geo = new THREE.BoxGeometry(Math.max(0.015, sw / 1000), 0.016, Math.max(0.015, sh / 1000));
                const mesh = new THREE.Mesh(geo, matToUse);
                mesh.position.set(toX(mx), cellCeilH + 0.008, toZ(my));
                mesh.castShadow = panelMode === 'solid';
                mesh.receiveShadow = true;
                panelsGroup.add(mesh);
              }
            }
          }
        }
      }
    } else if (result.criticalCutCount > 0) {
      // Even in Solo Orditura mode, highlight critical perimeter cut zones (<150mm) with amber frames
      const amberWireMat = new THREE.LineBasicMaterial({ color: 0xd97706 });
      for (const cell of result.cells) {
        if (cell.status !== 'cut' || cell.minCutDimMm >= 150) continue;
        const cellCeilH = cell.ceilingHeightMm / 1000;
        for (const cr of cell.clipRects) {
          const pw = Math.max(0.02, cr.w / 1000 - 0.012);
          const ph = Math.max(0.02, cr.h / 1000 - 0.012);
          const wire = new THREE.LineSegments(
            new THREE.EdgesGeometry(new THREE.BoxGeometry(pw, 0.018, ph)),
            amberWireMat
          );
          wire.position.set(toX(cr.x + cr.w / 2), cellCeilH + 0.008, toZ(cr.y + cr.h / 2));
          roomGroup.add(wire);
        }
      }
    }

    // 8. 3D Omino POV Avatar (shown when enabled and not currently looking from inside his eyes)
    if (room.observer?.enabled && cameraPresetTrigger.preset !== 'omino') {
      const obs = room.observer;
      const ominoGroup = new THREE.Group();
      const ox = toX(obs.xMm);
      const oz = toZ(obs.yMm);
      const rad = ((obs.angleDeg || 0) * Math.PI) / 180;
      const eyeH = Math.min(ceilH - 0.14, Math.max(1.2, (obs.eyeHeightMm || 1680) / 1000));
      const bodyScale = eyeH / 1.68;

      const discMat = new THREE.MeshBasicMaterial({
        color: 0x0284c7,
        transparent: true,
        opacity: 0.25,
        side: THREE.DoubleSide,
      });
      const disc = new THREE.Mesh(new THREE.RingGeometry(0.18, 0.26, 24), discMat);
      disc.rotation.x = -Math.PI / 2;
      disc.position.y = 0.008;
      ominoGroup.add(disc);

      const suitMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.55, metalness: 0.12 });
      const pantsMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7, metalness: 0.1 });
      const headMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5, metalness: 0.05 });
      const visorMat = new THREE.MeshStandardMaterial({
        color: 0x0f172a,
        emissive: new THREE.Color(0x0ea5e9),
        emissiveIntensity: 0.55,
        roughness: 0.2,
        metalness: 0.8,
      });

      const legGeo = new THREE.CylinderGeometry(0.055, 0.045, 0.78 * bodyScale, 12);
      const legL = new THREE.Mesh(legGeo, pantsMat);
      legL.position.set(-0.08, 0.39 * bodyScale, 0);
      legL.castShadow = true;
      const legR = new THREE.Mesh(legGeo, pantsMat);
      legR.position.set(0.08, 0.39 * bodyScale, 0);
      legR.castShadow = true;

      const torso = new THREE.Mesh(
        new THREE.CylinderGeometry(0.16, 0.13, 0.62 * bodyScale, 16),
        suitMat
      );
      torso.position.y = 1.09 * bodyScale;
      torso.castShadow = true;

      const head = new THREE.Mesh(new THREE.SphereGeometry(0.115, 18, 16), headMat);
      head.position.y = eyeH;
      head.castShadow = true;

      const visor = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.045, 0.06), visorMat);
      visor.position.set(0, eyeH + 0.01, -0.105);

      const rayLineGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, eyeH, -0.14),
        new THREE.Vector3(0, eyeH + 0.08, -1.35),
      ]);
      const rayLine = new THREE.Line(
        rayLineGeo,
        new THREE.LineBasicMaterial({ color: 0x0ea5e9 })
      );

      ominoGroup.add(legL, legR, torso, head, visor, rayLine);
      if (selected3DItem?.kind === 'omino') {
        const selRing = new THREE.LineSegments(
          new THREE.EdgesGeometry(new THREE.BoxGeometry(0.46, eyeH + 0.14, 0.46)),
          new THREE.LineBasicMaterial({ color: 0x2563eb })
        );
        selRing.position.y = (eyeH + 0.14) / 2;
        ominoGroup.add(selRing);
      }
      ominoGroup.position.set(ox, 0, oz);
      ominoGroup.rotation.y = -rad;
      roomGroup.add(ominoGroup);

      const ominoPick = new THREE.Mesh(
        new THREE.BoxGeometry(0.46, eyeH + 0.14, 0.46),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      ominoPick.position.set(ox, (eyeH + 0.14) / 2, oz);
      ominoPick.layers.set(1);
      ominoPick.userData = {
        obsId: 'omino-pov',
        obsType: 'omino',
        obsLabel: 'Omino POV',
      };
      pickGroup.add(ominoPick);
    }

    requestRender();
  }, [room, result, panelMode, wallMode, lightingMode, selectedObstacleId, selectedOpeningId, selected3DItem, cameraPresetTrigger.preset]);

  // Trigger Omino POV camera when requested from 2D CAD ("Guarda dagli Occhi")
  useEffect(() => {
    if (focusOminoSeq > 0) {
      setCameraPresetTrigger((prev) => ({ preset: 'omino', seq: prev.seq + 1 }));
    }
  }, [focusOminoSeq]);

  // Apply explode slider offset smoothly
  useEffect(() => {
    const refs = sceneRefs.current;
    refs.targetExplodeOffset = explodeMm / 1000;
    refs.requestRender?.();
  }, [explodeMm]);

  // Apply smooth camera presets (including live 1st-person Omino eye tracking)
  useEffect(() => {
    const refs = sceneRefs.current;
    if (!refs.requestRender || !refs.camera || !refs.controls) return;

    const polyXs = result.polygon.map((p) => p.x);
    const polyYs = result.polygon.map((p) => p.y);
    const spanX = polyXs.length > 0 ? (Math.max(...polyXs) - Math.min(...polyXs)) / 1000 : room.lengthMm / 1000;
    const spanY = polyYs.length > 0 ? (Math.max(...polyYs) - Math.min(...polyYs)) / 1000 : room.widthMm / 1000;
    const Lx = Math.max(2, spanX);
    const Ly = Math.max(2, spanY);
    const roomLxM = Math.max(0.6, room.lengthMm / 1000);
    const roomLyM = Math.max(0.6, room.widthMm / 1000);
    const roomH = result.effectiveRoomHeightMm / 1000;
    const ceilH = result.effectiveCeilingHeightMm / 1000;
    const span = Math.max(Lx, Ly);

    const isOminoMode = cameraPresetTrigger.preset === 'omino';
    const targetFov = isOminoMode ? 58 : 45;
    if (refs.camera.fov !== targetFov) {
      refs.camera.fov = targetFov;
      refs.camera.updateProjectionMatrix();
    }
    refs.controls.minDistance = isOminoMode ? 0.12 : 1.5;

    if (isOminoMode) {
      const obs = room.observer;
      const polyCenterX =
        polyXs.length > 0 ? (Math.min(...polyXs) + Math.max(...polyXs)) / 2 : room.lengthMm / 2;
      const polyCenterY =
        polyYs.length > 0 ? (Math.min(...polyYs) + Math.max(...polyYs)) / 2 : room.widthMm * 0.65;
      const ox = (obs?.xMm ?? polyCenterX) / 1000 - roomLxM / 2;
      const oz = (obs?.yMm ?? polyCenterY) / 1000 - roomLyM / 2;
      const eyeY = Math.min(ceilH - 0.12, Math.max(1.2, (obs?.eyeHeightMm ?? 1680) / 1000));
      const rad = ((obs?.angleDeg ?? 0) * Math.PI) / 180;
      const dirX = Math.sin(rad);
      const dirZ = -Math.cos(rad);
      _targetPos.set(ox, eyeY, oz);
      _targetLook.set(ox + dirX * 0.65, Math.min(ceilH - 0.05, eyeY + 0.08), oz + dirZ * 0.65);
    } else {
      switch (cameraPresetTrigger.preset) {
        case 'plenum':
          _targetPos.set(span * 0.65, roomH + span * 0.45, span * 0.65);
          _targetLook.set(0, ceilH + 0.15, 0);
          break;
        case 'interior':
          _targetPos.set(-Lx * 0.32, Math.min(ceilH - 0.35, 1.65), Ly * 0.32);
          _targetLook.set(Lx * 0.18, ceilH - 0.15, -Ly * 0.18);
          break;
        case 'low':
          _targetPos.set(span * 0.42, 0.85, span * 0.45);
          _targetLook.set(0, ceilH, 0);
          break;
        case 'zenith':
          _targetPos.set(0.01, roomH + span * 1.15, 0.01);
          _targetLook.set(0, ceilH * 0.5, 0);
          break;
        case 'perspective':
        default:
          _targetPos.set(span * 0.78, roomH + 1.15, span * 0.78);
          _targetLook.set(0, ceilH * 0.56, 0);
          break;
      }
    }

    refs.cameraGoal = {
      pos: _targetPos.clone(),
      look: _targetLook.clone(),
    };
    refs.requestRender();
  }, [
    cameraPresetTrigger,
    room.lengthMm,
    room.widthMm,
    room.observer,
    result.effectiveRoomHeightMm,
    result.effectiveCeilingHeightMm,
    result.polygon,
  ]);

  const handleCapturePng = () => {
    const refs = sceneRefs.current;
    if (!refs.renderer || !refs.scene || !refs.camera) return;
    refs.renderer.render(refs.scene, refs.camera);
    const url = refs.renderer.domElement.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `${room.code || 'stanza'}-3d.png`;
    a.click();
  };

  const heightClass = expandedViewport
    ? 'h-[78vh] min-h-[640px]'
    : compactHeight
    ? 'h-[58vh] min-h-[500px]'
    : 'h-[68vh] min-h-[580px]';

  // Compute all projected dim labels for DOM overlay
  const projectedDimIds: ProjectedLabel[] = useMemo(() => {
    const out: ProjectedLabel[] = [
      { id: 'dim-len', label: `L ${(room.lengthMm / 1000).toFixed(2)} m`, x: 0, y: 0, visible: false, tone: 'neutral' },
      { id: 'dim-wid', label: `P ${(room.widthMm / 1000).toFixed(2)} m`, x: 0, y: 0, visible: false, tone: 'neutral' },
      { id: 'dim-roomh', label: `Stanza H ${(result.effectiveRoomHeightMm / 1000).toFixed(2)} m`, x: 0, y: 0, visible: false, tone: 'amber' },
      { id: 'dim-ceilh', label: `Controsoffitto H ${(result.effectiveCeilingHeightMm / 1000).toFixed(2)} m`, x: 0, y: 0, visible: false, tone: 'blue' },
    ];
    for (const obs of room.obstacles || []) {
      if (obs.type === 'abbasso') {
        const dropH = Math.min(
          result.effectiveCeilingHeightMm - 50,
          Math.max(1800, obs.elevationMm ?? result.effectiveCeilingHeightMm - 300)
        );
        out.push({
          id: `rib-${obs.id}`,
          label: `${obs.label || 'Ribasso'} · H ${(dropH / 1000).toFixed(2)} m`,
          x: 0,
          y: 0,
          visible: false,
          tone: 'blue',
        });
      }
    }
    return out;
  }, [room.lengthMm, room.widthMm, room.obstacles, result.effectiveRoomHeightMm, result.effectiveCeilingHeightMm]);

  const isSelectedRibasso = selectedObs?.type === 'abbasso';
  const hasAnyRibasso = (room.obstacles || []).some((o) => o.type === 'abbasso');

  const canDeleteSelected3D = Boolean(
    (selectedObs && onDeleteObstacle) ||
      (selectedOpening && onDeleteOpening) ||
      (selected3DItem?.kind === 'fixture' && onRemoveFixture) ||
      (selected3DItem?.kind === 'omino' && onUpdateRoom && room.observer?.enabled)
  );

  const selected3DLabel = selectedObs
    ? selectedObs.label || selectedObs.type
    : selectedOpening
    ? selectedOpening.label
    : selected3DItem
    ? selected3DItem.label
    : null;

  const handleDeleteSelected3D = () => {
    if (selectedObs && onDeleteObstacle) {
      onDeleteObstacle(selectedObs.id);
    } else if (selectedOpening && onDeleteOpening) {
      onDeleteOpening(selectedOpening.id);
    } else if (selected3DItem?.kind === 'fixture' && onRemoveFixture) {
      onRemoveFixture(selected3DItem.row, selected3DItem.col);
      setSelected3DItem(null);
    } else if (selected3DItem?.kind === 'omino' && onUpdateRoom && room.observer) {
      onUpdateRoom({ observer: { ...room.observer, enabled: false } });
      setSelected3DItem(null);
    }
  };

  const handle3DKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
    if ((e.key === 'Delete' || e.key === 'Backspace') && canDeleteSelected3D) {
      e.preventDefault();
      handleDeleteSelected3D();
    }
  };

  return (
    <div
      ref={viewerContainerRef}
      tabIndex={0}
      onKeyDown={handle3DKeyDown}
      className={
        is3DFullscreen
          ? 'fixed inset-0 z-50 bg-white flex flex-col overflow-hidden outline-none'
          : 'bg-white border border-slate-200 rounded-lg overflow-hidden outline-none'
      }
    >
      {/* Relative 3D Viewport Container */}
      <div
        className={`relative w-full ${
          is3DFullscreen ? 'flex-1 min-h-0' : heightClass
        } bg-slate-100 select-none`}
      >
        <div ref={mountRef} className="w-full h-full" />

        {/* Projected 3D Architectural Dimension Labels */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          {projectedDimIds.map((lbl) => (
            <div
              key={lbl.id}
              ref={(el) => {
                labelRefs.current[lbl.id] = el;
              }}
              style={{ opacity: 0, left: 0, top: 0 }}
              className={`absolute px-1.5 py-0.5 rounded text-[10px] font-mono tabular-nums font-semibold whitespace-nowrap border shadow-xs transition-opacity duration-75 ${
                lbl.tone === 'blue'
                  ? 'bg-blue-700 text-white border-blue-800'
                  : lbl.tone === 'amber'
                  ? 'bg-amber-50 text-amber-900 border-amber-300'
                  : 'bg-white text-slate-800 border-slate-300'
              }`}
            >
              {lbl.label}
            </div>
          ))}
        </div>

        {contextLost && (
          <div className="absolute inset-0 bg-slate-100 flex items-center justify-center p-6 text-center">
            <div className="text-sm text-slate-700">
              Contesto grafico 3D temporaneamente sospeso. Ricarica la vista per ripristinare.
            </div>
          </div>
        )}

        {/* Top-left minimal specification, live drag readout & selected 3D delete control */}
        <div className="pointer-events-none absolute top-3 left-3 flex flex-col gap-1.5 max-w-[75%]">
          <div className="bg-white/95 border border-slate-200 rounded px-3 py-1.5 text-xs text-slate-700 font-mono tabular-nums">
            Stanza H {(result.effectiveRoomHeightMm / 1000).toFixed(2)} m · Controsoffitto H{' '}
            {(result.effectiveCeilingHeightMm / 1000).toFixed(2)} m · Plenum {result.effectivePlenumMm} mm
          </div>
          {(() => {
            const loadChk = result.checks.find((c) => c.id === 'load-profile' && c.status !== 'ok');
            const crossChk = result.checks.find((c) => c.id === 'load-cross' && c.status !== 'ok');
            const deflChk = result.checks.find((c) => c.id === 'deflection' && c.status !== 'ok');
            const hangChk = result.checks.find((c) => c.id === 'hanger-load' && c.status !== 'ok');
            const hasCuts = result.criticalCutCount > 0;
            if (!loadChk && !crossChk && !deflChk && !hangChk && !hasCuts) return null;
            return (
              <div className="flex flex-wrap gap-1.5 max-w-full">
                {loadChk && (
                  <div className="bg-red-600/95 text-white border border-red-700 rounded px-2.5 py-1 text-[11px] font-medium inline-flex items-center gap-1.5 shadow-xs">
                    <span className="w-2 h-2 rounded-full bg-white inline-block shrink-0" aria-hidden="true" />
                    <span>
                      Rosso = Orditura principale ({loadChk.demandValue.toFixed(1)}/{loadChk.capacityValue.toFixed(1)} kg/m²)
                    </span>
                  </div>
                )}
                {crossChk && (
                  <div className="bg-orange-600/95 text-white border border-orange-700 rounded px-2.5 py-1 text-[11px] font-medium inline-flex items-center gap-1.5 shadow-xs">
                    <span className="w-2 h-2 rounded-full bg-white inline-block shrink-0" aria-hidden="true" />
                    <span>
                      Arancione = Traversini 1200 ({crossChk.demandValue.toFixed(1)}/{crossChk.capacityValue.toFixed(1)} kg)
                    </span>
                  </div>
                )}
                {deflChk && (
                  <div className="bg-violet-600/95 text-white border border-violet-700 rounded px-2.5 py-1 text-[11px] font-medium inline-flex items-center gap-1.5 shadow-xs">
                    <span className="w-2 h-2 rounded-full bg-white inline-block shrink-0" aria-hidden="true" />
                    <span>
                      Viola = Freccia campate ({deflChk.demandValue.toFixed(2)}/{deflChk.capacityValue.toFixed(2)} mm)
                    </span>
                  </div>
                )}
                {hangChk && (
                  <div className="bg-fuchsia-600/95 text-white border border-fuchsia-700 rounded px-2.5 py-1 text-[11px] font-medium inline-flex items-center gap-1.5 shadow-xs">
                    <span className="w-2 h-2 rounded-full bg-white inline-block shrink-0" aria-hidden="true" />
                    <span>
                      Fucsia = Pendini/Tasselli ({hangChk.demandValue.toFixed(1)}/{hangChk.capacityValue.toFixed(1)} kg)
                    </span>
                  </div>
                )}
                {hasCuts && (
                  <div className="bg-amber-600/95 text-white border border-amber-700 rounded px-2.5 py-1 text-[11px] font-medium inline-flex items-center gap-1.5 shadow-xs">
                    <span className="w-2 h-2 rounded-full bg-white inline-block shrink-0" aria-hidden="true" />
                    <span>Ambra = Tagli &lt;150 mm ({result.criticalCutCount} pz)</span>
                  </div>
                )}
              </div>
            );
          })()}

          {activeDragReadout ? (
            <div className="bg-blue-700 text-white border border-blue-800 rounded px-3 py-1.5 text-xs font-mono tabular-nums inline-flex items-center gap-1.5 self-start">
              <Move className="w-3.5 h-3.5 shrink-0" />
              <span>
                {activeDragReadout.label}: X {activeDragReadout.xMm} · Y {activeDragReadout.yMm} mm ·{' '}
                {activeDragReadout.wMm}×{activeDragReadout.dMm} mm · H {(activeDragReadout.elevMm / 1000).toFixed(2)} m
              </span>
            </div>
          ) : selected3DLabel && canDeleteSelected3D ? (
            <div className="pointer-events-auto bg-white border border-blue-300 rounded px-2.5 py-1 text-xs font-medium text-slate-900 inline-flex items-center gap-2 self-start shadow-xs">
              <span>{selected3DLabel}</span>
              <button
                type="button"
                onClick={handleDeleteSelected3D}
                className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold bg-red-600 text-white rounded hover:bg-red-700"
                title="Elimina oggetto selezionato (Canc)"
              >
                <Trash2 className="w-3 h-3" />
                <span>Elimina</span>
              </button>
            </div>
          ) : hoveredObsInfo ? (
            <div className="bg-slate-900 text-white rounded px-2.5 py-1 text-[11px] font-medium self-start">
              {hoveredObsInfo.label} · {hoveredObsInfo.isRibasso ? 'Trascina in 3D per spostare' : 'Clicca per selezionare / eliminare'}
            </div>
          ) : null}
        </div>

        {/* Top-right utility buttons (Screenshot + Expand + Fullscreen) */}
        <div className="absolute top-3 right-3 z-10 flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleCapturePng}
            className="px-2.5 py-1.5 text-xs font-medium bg-white border border-slate-200 rounded text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5 whitespace-nowrap"
            title="Esporta immagine PNG della vista 3D"
          >
            <Camera className="w-3.5 h-3.5 text-slate-500" />
            <span className="hidden sm:inline">Foto 3D</span>
          </button>
          {!is3DFullscreen && (
            <button
              type="button"
              onClick={() => setExpandedViewport((v) => !v)}
              className="p-1.5 bg-white border border-slate-200 rounded text-slate-700 hover:bg-slate-50"
              title={expandedViewport ? 'Riduci altezza 3D' : 'Espandi vista 3D'}
              aria-label={expandedViewport ? 'Riduci altezza 3D' : 'Espandi vista 3D'}
            >
              {expandedViewport ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            </button>
          )}
          <button
            type="button"
            onClick={toggle3DFullscreen}
            className={`px-2.5 py-1.5 text-xs font-medium rounded border inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
              is3DFullscreen
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
            title={is3DFullscreen ? 'Esci da schermo pieno (Esc)' : 'Modello 3D a schermo pieno'}
            aria-label={is3DFullscreen ? 'Esci da schermo pieno' : 'Modello 3D a schermo pieno'}
          >
            {is3DFullscreen ? <Minimize className="w-3.5 h-3.5" /> : <Maximize className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">{is3DFullscreen ? 'Esci' : 'Schermo Pieno'}</span>
          </button>
        </div>

        {/* Collapsible Unified Bottom Control Dock */}
        <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-10 flex flex-col items-center max-w-[96%]">
          <button
            type="button"
            onClick={() => setDockCollapsed((v) => !v)}
            className="px-3 py-1 text-[11px] font-medium bg-white border border-b-0 border-slate-200 rounded-t text-slate-600 hover:text-slate-900 inline-flex items-center gap-1"
          >
            {dockCollapsed ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
            <span>{dockCollapsed ? 'Mostra controlli 3D' : 'Nascondi controlli'}</span>
          </button>

          {!dockCollapsed && (
            <div className="bg-white border border-slate-200 rounded-lg px-3 py-2 flex flex-col gap-2 shadow-sm">
              {/* Row 1: Camera Presets + Lighting */}
              <div className="flex flex-wrap items-center justify-center gap-2">
                <div className="flex flex-wrap items-center gap-1">
                  <Eye className="w-3.5 h-3.5 text-slate-400 mr-0.5 shrink-0" />
                  {(
                    [
                      { id: 'perspective', label: 'Prospettiva' },
                      { id: 'plenum', label: 'Plenum' },
                      { id: 'interior', label: 'Interno' },
                      { id: 'low', label: 'Dal Basso' },
                      { id: 'zenith', label: 'Zenit' },
                    ] as Array<{ id: CameraPreset; label: string }>
                  ).map((cam) => (
                    <button
                      key={cam.id}
                      type="button"
                      onClick={() =>
                        setCameraPresetTrigger((prev) => ({ preset: cam.id, seq: prev.seq + 1 }))
                      }
                      className={`px-2 py-1 text-[11px] font-medium rounded border transition-colors whitespace-nowrap ${
                        cameraPresetTrigger.preset === cam.id
                          ? 'bg-blue-700 text-white border-blue-700'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {cam.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      if (!room.observer?.enabled && onUpdateRoom) {
                        onUpdateRoom({
                          observer: {
                            enabled: true,
                            xMm: room.observer?.xMm ?? Math.round(room.lengthMm / 2),
                            yMm: room.observer?.yMm ?? Math.round(room.widthMm * 0.65),
                            angleDeg: room.observer?.angleDeg ?? 0,
                            eyeHeightMm: room.observer?.eyeHeightMm ?? 1680,
                          },
                        });
                      }
                      setCameraPresetTrigger((prev) => ({ preset: 'omino', seq: prev.seq + 1 }));
                    }}
                    className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold rounded border transition-colors whitespace-nowrap ${
                      cameraPresetTrigger.preset === 'omino'
                        ? 'bg-sky-700 text-white border-sky-700'
                        : 'bg-sky-50 text-sky-900 border-sky-200 hover:bg-sky-100'
                    }`}
                    title="Guarda in 3D attraverso gli occhi dell'omino posizionato nel CAD"
                  >
                    <User className="w-3 h-3" />
                    <span>Occhi Omino</span>
                  </button>
                </div>

                <span className="h-4 w-px bg-slate-200 hidden sm:inline-block" />

                <div className="flex items-center gap-1">
                  <Sun className="w-3.5 h-3.5 text-slate-400 mr-0.5 shrink-0" />
                  {(
                    [
                      { id: 'daylight', label: 'Giorno' },
                      { id: 'technical', label: 'Struttura' },
                      { id: 'night', label: 'LED Notte' },
                    ] as Array<{ id: LightingPreset; label: string }>
                  ).map((lm) => (
                    <button
                      key={lm.id}
                      type="button"
                      onClick={() => setLightingMode(lm.id)}
                      className={`px-2 py-1 text-[11px] font-medium rounded border transition-colors whitespace-nowrap ${
                        lightingMode === lm.id
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {lm.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Row 2: Panels, Walls, Explode Slider, 3D Dims, Auto-Orbit */}
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1.5 border-t border-slate-100">
                <div className="flex items-center gap-1">
                  <Layers className="w-3.5 h-3.5 text-slate-400 mr-0.5 shrink-0" />
                  {(
                    [
                      { id: 'solid', label: 'Pieni' },
                      { id: 'ghost', label: 'Trasparenti' },
                      { id: 'hidden', label: 'Solo Orditura' },
                    ] as Array<{ id: PanelDisplayMode; label: string }>
                  ).map((pm) => (
                    <button
                      key={pm.id}
                      type="button"
                      onClick={() => setPanelMode(pm.id)}
                      className={`px-2 py-1 text-[11px] font-medium rounded border transition-colors whitespace-nowrap ${
                        panelMode === pm.id
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {pm.label}
                    </button>
                  ))}
                </div>

                <span className="h-4 w-px bg-slate-200 hidden sm:inline-block" />

                <div className="flex items-center gap-1">
                  {(
                    [
                      { id: 'light', label: 'Pareti Leggere' },
                      { id: 'solid', label: 'Opache' },
                      { id: 'hidden', label: 'Senza Pareti' },
                    ] as Array<{ id: WallDisplayMode; label: string }>
                  ).map((wm) => (
                    <button
                      key={wm.id}
                      type="button"
                      onClick={() => setWallMode(wm.id)}
                      className={`px-2 py-1 text-[11px] font-medium rounded border transition-colors whitespace-nowrap ${
                        wallMode === wm.id
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {wm.label}
                    </button>
                  ))}
                </div>

                <span className="h-4 w-px bg-slate-200 hidden sm:inline-block" />

                <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-700 whitespace-nowrap">
                  <span>Esploso</span>
                  <input
                    type="range"
                    min={0}
                    max={800}
                    step={50}
                    value={explodeMm}
                    onChange={(e) => setExplodeMm(Number(e.target.value))}
                    className="w-16 accent-blue-700 cursor-pointer"
                  />
                  <span className="font-mono tabular-nums text-[10px] text-slate-500 w-9">
                    {(explodeMm / 10).toFixed(0)} cm
                  </span>
                </label>

                <button
                  type="button"
                  onClick={() => setShow3DDims((v) => !v)}
                  className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded border transition-colors whitespace-nowrap ${
                    show3DDims
                      ? 'bg-blue-700 text-white border-blue-700'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <Ruler className="w-3 h-3" />
                  <span>Quote 3D</span>
                </button>

                <button
                  type="button"
                  onClick={() => setAutoOrbit((v) => !v)}
                  className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded border transition-colors whitespace-nowrap ${
                    autoOrbit
                      ? 'bg-blue-700 text-white border-blue-700'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <RotateCw className="w-3 h-3" />
                  <span>Orbita</span>
                </button>
              </div>

              {/* Row 3 (Contextual): Omino Eye Height & Controls */}
              {cameraPresetTrigger.preset === 'omino' && room.observer?.enabled && onUpdateRoom && (
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1.5 border-t border-sky-100 bg-sky-50/80 -mx-1 px-2 py-1.5 rounded text-[11px]">
                  <span className="inline-flex items-center gap-1 font-semibold text-sky-900 whitespace-nowrap">
                    <User className="w-3 h-3" />
                    <span>Vista dagli occhi dell&apos;omino</span>
                  </span>
                  <label className="inline-flex items-center gap-1.5 text-sky-900 whitespace-nowrap">
                    <span>Altezza occhi</span>
                    <input
                      type="range"
                      min={1500}
                      max={1850}
                      step={20}
                      value={room.observer.eyeHeightMm || 1680}
                      onChange={(e) =>
                        onUpdateRoom({
                          observer: { ...room.observer!, eyeHeightMm: Number(e.target.value) },
                        })
                      }
                      className="w-20 accent-sky-700 cursor-pointer"
                    />
                    <span className="font-mono tabular-nums font-semibold">
                      {((room.observer.eyeHeightMm || 1680) / 1000).toFixed(2)} m
                    </span>
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setCameraPresetTrigger((prev) => ({ preset: 'perspective', seq: prev.seq + 1 }))
                    }
                    className="px-2 py-0.5 bg-white border border-slate-200 rounded text-slate-700 hover:bg-slate-100 font-medium whitespace-nowrap"
                  >
                    Esci vista occhi
                  </button>
                </div>
              )}

              {/* Row 4 (Contextual): Direct Ribasso controls inside 3D Dock */}
              {isSelectedRibasso && selectedObs && onUpdateObstacle && (
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1.5 border-t border-blue-100 bg-blue-50/70 -mx-1 px-2 py-1.5 rounded text-[11px]">
                  <span className="font-semibold text-blue-900 whitespace-nowrap">
                    {selectedObs.label || 'Ribasso'} ({selectedObs.widthMm}×{selectedObs.depthMm} mm):
                  </span>
                  <label className="inline-flex items-center gap-1.5 text-blue-900 whitespace-nowrap">
                    <span>H</span>
                    <input
                      type="range"
                      min={1800}
                      max={Math.max(1850, result.effectiveCeilingHeightMm - 60)}
                      step={50}
                      value={selectedObs.elevationMm ?? Math.max(1850, result.effectiveCeilingHeightMm - 300)}
                      onChange={(e) =>
                        onUpdateObstacle(selectedObs.id, { elevationMm: Number(e.target.value) })
                      }
                      className="w-20 accent-blue-700 cursor-pointer"
                    />
                    <span className="font-mono tabular-nums font-semibold">
                      {(
                        (selectedObs.elevationMm ?? Math.max(1850, result.effectiveCeilingHeightMm - 300)) /
                        1000
                      ).toFixed(2)}{' '}
                      m
                    </span>
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateObstacle(selectedObs.id, {
                        xMm: Math.max(
                          Math.round(geomBounds.minX),
                          Math.round((room.lengthMm - selectedObs.widthMm) / 2)
                        ),
                        yMm: Math.max(
                          Math.round(geomBounds.minY),
                          Math.round((room.widthMm - selectedObs.depthMm) / 2)
                        ),
                      })
                    }
                    className="px-2 py-0.5 bg-white border border-blue-200 rounded text-blue-800 hover:bg-blue-100 font-medium whitespace-nowrap"
                  >
                    Centra
                  </button>
                  {onDeleteObstacle && (
                    <button
                      type="button"
                      onClick={() => onDeleteObstacle(selectedObs.id)}
                      className="inline-flex items-center gap-1 px-2 py-0.5 bg-red-600 text-white rounded hover:bg-red-700 font-semibold whitespace-nowrap"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Elimina</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onSelectObstacle?.(null)}
                    className="px-2 py-0.5 bg-white border border-slate-200 rounded text-slate-600 hover:bg-slate-100 font-medium whitespace-nowrap"
                  >
                    Fine
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Footer Info */}
      <div className="border-t border-slate-200 bg-slate-50/70 px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
        <span>
          Trascina per ruotare · Rotella per zoom · Tasto destro per spostare
          {hasAnyRibasso ? ' · Trascina un ribasso direttamente in 3D per riposizionarlo' : ''}
        </span>
        <span className="font-mono tabular-nums text-slate-700 inline-flex flex-wrap items-center gap-2">
          {result.checks.some((c) => c.id === 'load-profile' && c.status !== 'ok') && (
            <span className="inline-flex items-center gap-1 text-red-700 font-semibold font-sans">
              <span className="w-3 h-1.5 bg-red-600 inline-block rounded-xs" aria-hidden="true" />
              <span>Portanti</span>
            </span>
          )}
          {result.checks.some((c) => c.id === 'load-cross' && c.status !== 'ok') && (
            <span className="inline-flex items-center gap-1 text-orange-700 font-semibold font-sans">
              <span className="w-3 h-1.5 bg-orange-600 inline-block rounded-xs" aria-hidden="true" />
              <span>Traversini</span>
            </span>
          )}
          {result.checks.some((c) => c.id === 'deflection' && c.status !== 'ok') && (
            <span className="inline-flex items-center gap-1 text-violet-700 font-semibold font-sans">
              <span className="w-3 h-1.5 bg-violet-600 inline-block rounded-xs" aria-hidden="true" />
              <span>Freccia</span>
            </span>
          )}
          {result.checks.some((c) => c.id === 'hanger-load' && c.status !== 'ok') && (
            <span className="inline-flex items-center gap-1 text-fuchsia-700 font-semibold font-sans">
              <span className="w-2.5 h-2.5 bg-fuchsia-600 inline-block rounded-full" aria-hidden="true" />
              <span>Pendini/Tasselli</span>
            </span>
          )}
          {result.criticalCutCount > 0 && (
            <span className="inline-flex items-center gap-1 text-amber-800 font-semibold font-sans">
              <span className="w-2.5 h-2.5 bg-amber-500 inline-block rounded-xs" aria-hidden="true" />
              <span>Tagli &lt;150 mm</span>
            </span>
          )}
          <span>
            Portanti: <strong>{result.mainRunners.length}</strong> · Pendini:{' '}
            <strong>{result.hangers.length}</strong> (taglio ≈ <strong>{result.hangerCutLengthMm} mm</strong>)
          </span>
        </span>
      </div>
    </div>
  );
};
