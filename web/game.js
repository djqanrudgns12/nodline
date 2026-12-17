/**
 * 노드라인 (Nodeline) v1.5.0 — 노르딕 아키텍처 라이트
 * HTML5 Canvas 시뮬레이션 엔진
 */

(function () {
  'use strict';

  // ==========================================================================
  // 1. 설정 상수 (Game Config)
  // ==========================================================================
  const APP_NAME = '노드라인 (Nodeline)';
  const APP_VERSION = '1.5.0';
  window.NODELINE_VERSION = APP_VERSION;

  const CONFIG = {
    app: {
      name: APP_NAME,
      version: APP_VERSION
    },
    grid: {
      cellSizePx: 16,         // 보조 모눈 1칸 = 16px (기존 64px 대비 선 간격 4배 촘촘)
      majorStep: 4,           // 4칸(64px)마다 주선(Major Grid) 표시
      majorCellSizePx: 64,    // 주선 1칸 = 64px (= 1m 축척 기준 유지)
      cellSideMeters: 1       // 주선 1칸 한 변 = 1m
    },
    playArea: { width: 1600, height: 896, margin: 100 },
    station: {
      maxLines: 10,         // 역당 최대 연결 가능 노선 수 (5 -> 10 상향)
      maxPassengers: 40,    // 40명 도달 시 1초 유예 후 게임오버 (힐링 밸런스)
      overflowGraceSec: 1.0, // 40명 도달 시 유예 시간 (게임 배속 비례)
      warn1Threshold: 37,   // 37명 도달 시 1차 경고
      warn2Threshold: 38,   // 38명 도달 시 2차 경고
      warn3Threshold: 39,   // 39명 도달 시 3차 경고
      minDistance: 160,
      radius: 20
    },
    train: {
      stationToTrainRatio: 1 / 2, // 역 최대 수용 인원(40명) : 열차 최대 수용 인원(20명) = 2 : 1
      baseSpeed: 130,
      crossingSpeedMultiplier: 0.6,
      crossingRadius: 24,
      stopDuration: 1.4
    },
    resources: {
      initialLines: 3,
      initialTrains: 1,
      initialBridges: 1,
      initialTunnels: 1
    },
    simulation: {
      startHour: 0,               // Day 0 · 00:00 시작 -> 24시간 경과마다 즉시 날짜 변경
      dayDurationRealSec: 60,     // 1일(24시간) = 실시간 60초(1분)
      minSpeed: 1,                // 배속 최솟값 (1배속)
      maxSpeed: 10,               // 배속 최댓값 (10배속)
      bridgeSupplyDays: 1,        // 1일마다 다리 +1 지급
      tunnelSupplyDays: 2,        // 2일마다 터널 +1 지급
      mapExpansionDays: 7,        // 1주일(7일)마다 지도 확장 및 주간 보급 선택
      mapExpansionRate: 1 / 6,    // 매주 가로·세로 각각 1/6 확장
      stationBaseSpawnHours: 24,
      stationBonusCheckHours: 12,
      stationBonusChance: 0.25,
      maxNaturalStations: Infinity, // 최대 역 개수 제한 없음 (무제한 확장)
      maxRequiredInfrastructure: 1
    },
    cursor: {
      luminanceThreshold: 0.50
    },
    colors: {
      paper: '#F8F6F0',
      grid: 'rgba(212, 205, 193, 0.92)',
      gridMinor: 'rgba(226, 221, 211, 0.52)',
      river: '#A2C5DC',
      riverBank: '#5A8AA8',
      mountain: '#DCE3DB',
      mountainStroke: '#9DB09B',
      stationOutline: '#1E293B',
      linePalette: [
        '#15529E', // 1호선 코발트 블루
        '#D84315', // 2호선 코랄 레드
        '#2E7D32', // 3호선 포레스트 그린
        '#6A1B9A', // 4호선 로열 바이올렛
        '#EF6C00', // 5호선 골든 앰버
        '#00838F', // 6호선 딥 틸
        '#AD1457', // 7호선 크림슨 마젠타
        '#283593', // 8호선 인디고 네이비
        '#558B2F', // 9호선 올리브 그린
        '#0277BD', // 10호선 세룰리안 블루
        '#C62828', // 11호선 버밀리온 레드
        '#00695C', // 12호선 에메랄드 틸
        '#8E24AA', // 13호선 아메시스트 퍼플
        '#D81B60', // 14호선 로즈 핑크
        '#5D4037', // 15호선 어스 브라운
        '#37474F', // 16호선 슬레이트 그레이
        '#9E9D24', // 17호선 올리브 골드
        '#0097A7', // 18호선 아쿠아 시안
        '#E65100', // 19호선 번트 오렌지
        '#4527A0'  // 20호선 딥 인디고
      ],
      stationColors: [
        '#1D5299',
        '#D84315',
        '#2E7D32'
      ]
    }
  };

  const SHAPES = {
    CIRCLE: 'circle',
    TRIANGLE: 'triangle',
    SQUARE: 'square'
  };

  // ==========================================================================
  // 2. 오디오 신디사이저 (Web Audio API)
  // ==========================================================================
  class SoundFX {
    constructor() {
      this.ctx = null;
      this.enabled = true;
    }

    init() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) this.ctx = new AudioCtx();
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume();
      }
    }

    toggle() {
      this.enabled = !this.enabled;
      return this.enabled;
    }

    play(type) {
      if (!this.enabled) return;
      this.init();
      if (!this.ctx) return;

      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.connect(gain);
      gain.connect(this.ctx.destination);

      if (type === 'click') {
        osc.frequency.setValueAtTime(480, t);
        osc.frequency.exponentialRampToValueAtTime(760, t + 0.045);
        gain.gain.setValueAtTime(0.09, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.045);
        osc.start(t);
        osc.stop(t + 0.045);
      } else if (type === 'connect') {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(523.25, t);
        osc.frequency.setValueAtTime(659.25, t + 0.07);
        osc.frequency.setValueAtTime(783.99, t + 0.14);
        gain.gain.setValueAtTime(0.15, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
        osc.start(t);
        osc.stop(t + 0.28);
      } else if (type === 'arrive') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(840, t);
        gain.gain.setValueAtTime(0.07, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
        osc.start(t);
        osc.stop(t + 0.12);
      } else if (type === 'warn' || type === 'warn1') {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(420, t);
        osc.frequency.setValueAtTime(350, t + 0.08);
        gain.gain.setValueAtTime(0.13, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.19);
        osc.start(t);
        osc.stop(t + 0.19);
      } else if (type === 'warn2') {
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(520, t);
        osc.frequency.setValueAtTime(390, t + 0.09);
        osc.frequency.setValueAtTime(520, t + 0.17);
        gain.gain.setValueAtTime(0.14, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.27);
        osc.start(t);
        osc.stop(t + 0.27);
      } else if (type === 'warn3') {
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(660, t);
        osc.frequency.setValueAtTime(440, t + 0.08);
        osc.frequency.setValueAtTime(660, t + 0.16);
        osc.frequency.setValueAtTime(440, t + 0.24);
        gain.gain.setValueAtTime(0.16, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
        osc.start(t);
        osc.stop(t + 0.34);
      } else if (type === 'gameover') {
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(280, t);
        osc.frequency.exponentialRampToValueAtTime(85, t + 0.7);
        gain.gain.setValueAtTime(0.2, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.7);
        osc.start(t);
        osc.stop(t + 0.7);
      }
    }
  }

  // ==========================================================================
  // 3. 기하학 및 색상 판정 유틸리티
  // ==========================================================================
  const Geometry = {
    dist(p1, p2) {
      return Math.hypot(p1.x - p2.x, p1.y - p2.y);
    },

    pointInPolygon(point, vs) {
      const x = point.x, y = point.y;
      let inside = false;
      for (let i = 0, j = vs.length - 1; i < vs.length; j = i++) {
        const xi = vs[i].x, yi = vs[i].y;
        const xj = vs[j].x, yj = vs[j].y;
        const intersect = ((yi > y) !== (yj > y)) &&
            (x < (xj - xi) * (y - yi) / (yj - yi) + xi);
        if (intersect) inside = !inside;
      }
      return inside;
    },

    linesIntersect(p1, p2, p3, p4) {
      function ccw(A, B, C) {
        return (C.y - A.y) * (B.x - A.x) > (B.y - A.y) * (C.x - A.x);
      }
      return (ccw(p1, p3, p4) !== ccw(p2, p3, p4)) && (ccw(p1, p2, p3) !== ccw(p1, p2, p4));
    },

    segmentIntersectionPoint(p1, p2, p3, p4) {
      const denom = (p1.x - p2.x) * (p3.y - p4.y) - (p1.y - p2.y) * (p3.x - p4.x);
      if (Math.abs(denom) < 1e-9) return null;
      const t = ((p1.x - p3.x) * (p3.y - p4.y) - (p1.y - p3.y) * (p3.x - p4.x)) / denom;
      const u = -((p1.x - p2.x) * (p1.y - p3.y) - (p1.y - p2.y) * (p1.x - p3.x)) / denom;
      if (t >= 0 && t <= 1 && u >= 0 && u <= 1) {
        return {
          x: p1.x + t * (p2.x - p1.x),
          y: p1.y + t * (p2.y - p1.y)
        };
      }
      return null;
    },

    segmentIntersectsPolygon(p1, p2, poly) {
      for (let i = 0; i < poly.length; i++) {
        if (Geometry.linesIntersect(p1, p2, poly[i], poly[(i + 1) % poly.length])) return true;
      }
      return false;
    },

    pointToSegmentDist(p, a, b) {
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const lenSq = dx * dx + dy * dy;
      if (lenSq < 1e-9) {
        return { dist: Math.hypot(p.x - a.x, p.y - a.y), proj: { x: a.x, y: a.y } };
      }
      const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq));
      const proj = { x: a.x + t * dx, y: a.y + t * dy };
      return { dist: Math.hypot(p.x - proj.x, p.y - proj.y), proj };
    },

    segmentPolygonCenter(p1, p2, poly) {
      const hits = [];
      for (let i = 0; i < poly.length; i++) {
        const pt = Geometry.segmentIntersectionPoint(p1, p2, poly[i], poly[(i + 1) % poly.length]);
        if (pt) hits.push(pt);
      }
      if (hits.length === 0) {
        return { x: (p1.x + p2.x) * 0.5, y: (p1.y + p2.y) * 0.5 };
      }
      let sx = 0, sy = 0;
      for (const h of hits) {
        sx += h.x;
        sy += h.y;
      }
      return { x: sx / hits.length, y: sy / hits.length };
    },

    parseCssRgba(str) {
      if (!str || str === 'transparent') return null;
      const m = str.match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/i);
      if (!m) return null;
      return {
        r: Number(m[1]),
        g: Number(m[2]),
        b: Number(m[3]),
        a: m[4] === undefined ? 1 : Number(m[4])
      };
    }
  };

  // ==========================================================================
  // 4. 메인 게임 클래스 (SubwayGame)
  // ==========================================================================
  class SubwayGame {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d', { willReadFrequently: true }) || canvas.getContext('2d');
      this.sfx = new SoundFX();
      this.isTouchDevice = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);

      this.camera = {
        x: CONFIG.playArea.margin + CONFIG.playArea.width * 0.5,
        y: CONFIG.playArea.margin + CONFIG.playArea.height * 0.5,
        zoom: this.getDefaultZoom()
      };

      this.touchState = {
        mode: 'none',
        startX: 0,
        startY: 0,
        lastX: 0,
        lastY: 0,
        moved: false,
        startStation: null,
        pinchDist: 0,
        pinchMidX: 0,
        pinchMidY: 0
      };

      this.startSimTime = CONFIG.simulation.startHour * 3600;
      this.simTime = this.startSimTime;
      this.speed = 1;
      this.isPaused = false;
      this.isGameOver = false;
      this.isRewardModalOpen = false;
      this.gameMode = 'casual';        // 'casual' | 'sandbox'
      this.platformMode = 'pc';        // 'pc' | 'mobile'
      this.isLobbyOpen = true;         // 최초 접속 시 로비(모드·기기 선택) 표시
      this.hasGameStarted = false;     // '시작하기' 버튼 클릭 전까지 타이머 정지
      this.isControlsGuideOpen = false;
      this.pendingWeeklyRewards = 0;

      // Q(시작점)/E(종점)+(숫자) 노선별 1초 3배 강조 상태
      this.isQKeyDown = false;
      this.isEKeyDown = false;
      this.endpointChordUsed = false;
      this.endpointPingBursts = []; // [{ slot, kind: 'last'|'first', startTime, duration: 1000 }]

      // 경고 역 포커스 이동 및 화면 밖 미연결 역 방향 안내 상태
      this.criticalWarningStationId = null;
      this.cameraFocusAnim = null;
      this.stationFocusPings = []; // [{ stationId, color, startTime, duration: 1500 }]
      this.offscreenIndicators = []; // [{ station, x, y, radius, angle }]
      this.hoveredOffscreenIndicatorId = null;

      // 호선 및 자원 상태
      this.activeLineSlot = 1;
      this.resetResources();

      this.score = 0;
      this.totalArrivedPassengers = 0;
      this.eventLogs = [];

      this.stations = [];
      this.lines = [];
      this.trains = [];
      this.terrains = [];
      this.bridges = [];
      this.tunnels = [];
      this.crossingPoints = [];

      // 인터랙션 및 커서 상태
      this.connectingFromStation = null;
      this.hoveredStation = null;
      this.selectedStation = null;
      this.isDraggingCamera = false;
      this.dragStartPos = { x: 0, y: 0 };
      this.mouseWorldPos = { x: 0, y: 0 };
      this.mouseScreenPos = { x: -1, y: -1 };
      this.isCursorWhite = false;
      this.showLastStationMarkers = false;
      this.showFirstStationMarkers = false;
      this.isDeleteMode = false;
      this.hoveredDeleteSegment = null;
      this.lineSlotPage = 0;
      this._renderedSlotCount = -1;
      this._renderedSlotPage = -1;

      // 3주차(21일) 우측 상단 게임 로고 이스터에그 상태
      this.easterEggUnlockWeek = 3;
      this.easterEggClaimed = false;
      this.isHoveringEasterEgg = false;
      this.isEasterEggReward = false;
      this.easterEggLogoImg = new Image();
      this.easterEggLogoImg.src = 'icons/icon-192x192.png';
      this.canvasFontFamily = '"Pretendard", sans-serif';
      this.canvasMonoFontFamily = '"JetBrains Mono", monospace';

      this.undoStack = [];
      this.redoStack = [];

      this.playArea = {
        width: CONFIG.playArea.width,
        height: CONFIG.playArea.height,
        margin: CONFIG.playArea.margin,
        centerX: CONFIG.playArea.margin + CONFIG.playArea.width * 0.5,
        centerY: CONFIG.playArea.margin + CONFIG.playArea.height * 0.5,
        expansionWeek: 0
      };

      this.lastBaseSpawnCycle = 0;
      this.lastBonusSpawnCycle = 0;
      this.lastBridgeSupplyCycle = 0;
      this.lastTunnelSupplyCycle = 0;
      this.lastRecordedDay = 0;

      this.resize();
      this.applyModeAndPlatform(this.gameMode, this.platformMode);
      this.showLobbyStep('mode');
      this.initFontPreference();
      this.initEvents();
      this.initMap();
      const zoomDisplayInit = document.getElementById('zoomLevelDisplay');
      if (zoomDisplayInit) zoomDisplayInit.textContent = `${Math.round(this.camera.zoom * 100)}%`;
      window.addEventListener('resize', () => this.resize());
      window.addEventListener('orientationchange', () => setTimeout(() => this.resize(), 120));
      if (window.visualViewport) {
        window.visualViewport.addEventListener('resize', () => this.resize());
      }
    }

    initFontPreference() {
      let saved = 'pretendard';
      try {
        const stored = localStorage.getItem('subway_font_preset');
        if (stored) saved = stored;
      } catch (_) {}
      this.setFontPreset(saved, false);
    }

    setFontPreset(key, showFeedback = true) {
      const presets = {
        jua: {
          label: '주아체 (뭉툭)',
          main: "'Jua', sans-serif",
          mono: "'Jua', 'JetBrains Mono', monospace",
          canvas: '"Jua", sans-serif',
          canvasMono: '"Jua", monospace'
        },
        dohyeon: {
          label: '도현체 (각짐)',
          main: "'Do Hyeon', sans-serif",
          mono: "'Do Hyeon', 'JetBrains Mono', monospace",
          canvas: '"Do Hyeon", sans-serif',
          canvasMono: '"Do Hyeon", monospace'
        },
        galmuri: {
          label: '갈무리11 (도트)',
          main: "'Galmuri11', monospace",
          mono: "'Galmuri11', monospace",
          canvas: '"Galmuri11", monospace',
          canvasMono: '"Galmuri11", monospace'
        },
        batang: {
          label: '고운바탕 (명조)',
          main: "'Gowun Batang', serif",
          mono: "'JetBrains Mono', monospace",
          canvas: '"Gowun Batang", serif',
          canvasMono: '"JetBrains Mono", monospace'
        },
        pretendard: {
          label: '프리텐다드 (기본)',
          main: "'Pretendard', 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif",
          mono: "'JetBrains Mono', monospace",
          canvas: '"Pretendard", sans-serif',
          canvasMono: '"JetBrains Mono", monospace'
        }
      };

      const preset = presets[key] || presets.pretendard;
      const activeKey = presets[key] ? key : 'pretendard';

      document.documentElement.style.setProperty('--font-main', preset.main);
      document.documentElement.style.setProperty('--font-mono', preset.mono);
      this.canvasFontFamily = preset.canvas;
      this.canvasMonoFontFamily = preset.canvasMono;

      try {
        localStorage.setItem('subway_font_preset', activeKey);
      } catch (_) {}

      const buttons = document.querySelectorAll('#fontPickerGrid .font-option');
      buttons.forEach(btn => {
        btn.classList.toggle('active', btn.dataset.font === activeKey);
      });

      if (showFeedback) {
        this.sfx.play('click');
        this.showToast(`글씨체 적용: ${preset.label}`);
      }
    }

    resetResources() {
      this.availableLines = CONFIG.resources.initialLines;
      this.availableTrains = CONFIG.resources.initialTrains;
      this.extraPendingTrains = 0;
      this.availableBridges = CONFIG.resources.initialBridges;
      this.availableTunnels = CONFIG.resources.initialTunnels;
      this.activeLineSlot = 1;
      this.lineSlotPage = 0;
      this._renderedSlotCount = -1;
      this._renderedSlotPage = -1;
    }

    /**
     * 역 최대 수용 인원(40명) : 열차 최대 수용 인원(20명) = 2 : 1 (반올림 정수 적용)
     */
    getTrainMaxCapacity() {
      return Math.round(CONFIG.station.maxPassengers * CONFIG.train.stationToTrainRatio);
    }

    getCurrentDay() {
      const elapsedSec = Math.max(0, this.simTime - this.startSimTime);
      return Math.floor(elapsedSec / 86400);
    }

    getPlayAreaMetrics() {
      const expandPct = Math.round(((this.playArea.width / CONFIG.playArea.width) - 1) * 100);
      return { expandPct };
    }

    getDefaultZoom() {
      const w = (window.visualViewport ? window.visualViewport.width : window.innerWidth) || 1280;
      if (this.platformMode === 'mobile') {
        return w <= 600 ? 0.56 : 0.72;
      }
      return 0.95;
    }

    applyZoomByFactor(factor, anchorScreenX = null, anchorScreenY = null) {
      const sx = anchorScreenX !== null ? anchorScreenX : this.canvas.width * 0.5;
      const sy = anchorScreenY !== null ? anchorScreenY : this.canvas.height * 0.5;
      const before = this.screenToWorld(sx, sy);

      this.camera.zoom = Math.min(Math.max(this.camera.zoom * factor, 0.35), 2.8);

      const after = this.screenToWorld(sx, sy);
      this.camera.x += (before.x - after.x);
      this.camera.y += (before.y - after.y);

      const zoomDisplay = document.getElementById('zoomLevelDisplay');
      if (zoomDisplay) zoomDisplay.textContent = `${Math.round(this.camera.zoom * 100)}%`;
    }

    resize() {
      const vw = window.visualViewport ? Math.round(window.visualViewport.width) : window.innerWidth;
      const vh = window.visualViewport ? Math.round(window.visualViewport.height) : window.innerHeight;
      this.canvas.width = Math.max(1, vw);
      this.canvas.height = Math.max(1, vh);
    }

    getSlotColor(slot) {
      const palette = CONFIG.colors.linePalette;
      return palette[(slot - 1) % palette.length];
    }

    getLineBySlot(slot) {
      return this.lines.find(l => l.slot === slot) || null;
    }

    findFirstUnusedSlot() {
      for (let s = 1; s <= this.availableLines; s++) {
        if (!this.getLineBySlot(s)) return s;
      }
      return null;
    }

    initMap() {
      this.terrains = [];
      this.stations = [];
      this.lines = [];
      this.trains = [];
      this.bridges = [];
      this.tunnels = [];
      this.crossingPoints = [];
      this.undoStack = [];
      this.redoStack = [];

      this.totalArrivedPassengers = 0;
      this.score = 0;
      this.startSimTime = CONFIG.simulation.startHour * 3600;
      this.simTime = this.startSimTime;
      this.isGameOver = false;
      this.isRewardModalOpen = false;
      this.pendingWeeklyRewards = 0;

      this.connectingFromStation = null;
      this.selectedStation = null;
      this.hoveredStation = null;
      this._renderedSlotCount = -1;

      this.resetResources();

      const inspector = document.getElementById('inspectorPanel');
      if (inspector) inspector.classList.add('hidden');
      const banner = document.getElementById('connectingBanner');
      if (banner) banner.classList.add('hidden');
      const warnBanner = document.getElementById('warningBanner');
      if (warnBanner) warnBanner.classList.add('hidden');
      const rewardModal = document.getElementById('weeklyRewardModal');
      if (rewardModal) rewardModal.classList.add('hidden');

      this.showLastStationMarkers = false;
      this.showFirstStationMarkers = false;
      this.isQKeyDown = false;
      this.isEKeyDown = false;
      this.endpointChordUsed = false;
      this.endpointPingBursts = [];
      this.criticalWarningStationId = null;
      this.cameraFocusAnim = null;
      this.stationFocusPings = [];
      this.offscreenIndicators = [];
      this.hoveredOffscreenIndicatorId = null;
      this.easterEggClaimed = false;
      this.isHoveringEasterEgg = false;
      this.isEasterEggReward = false;
      this.isDeleteMode = false;
      this.hoveredDeleteSegment = null;
      const btnLast = document.getElementById('btnToolLastStation');
      if (btnLast) btnLast.classList.remove('active');
      const btnFirst = document.getElementById('btnToolFirstStation');
      if (btnFirst) btnFirst.classList.remove('active');
      const btnDel = document.getElementById('btnToolDeleteLine');
      if (btnDel) btnDel.classList.remove('active');
      const btnLine = document.getElementById('btnToolLine');
      if (btnLine) btnLine.classList.add('active');

      this.playArea = {
        width: CONFIG.playArea.width,
        height: CONFIG.playArea.height,
        margin: CONFIG.playArea.margin,
        centerX: CONFIG.playArea.margin + CONFIG.playArea.width * 0.5,
        centerY: CONFIG.playArea.margin + CONFIG.playArea.height * 0.5,
        expansionWeek: 0
      };

      this.lastBaseSpawnCycle = 0;
      this.lastBonusSpawnCycle = 0;
      this.lastBridgeSupplyCycle = 0;
      this.lastTunnelSupplyCycle = 0;
      this.lastRecordedDay = 0;

      const area = this.playArea;

      // 1. 강 지형 생성 (y축 중심 0 기준, -75~75 범위 내 자연스러운 랜덤 곡선)
      this.terrains.push(this.generateRiver(area));

      // 2. 산악 지형 생성
      this.terrains.push(this.generateMountain({ x: area.margin + area.width * 0.78, y: area.margin + 220 }, 130, 85));
      this.terrains.push(this.generateMountain({ x: area.margin + area.width * 0.22, y: area.margin + area.height - 180 }, 120, 80));

      // 3. 초기 3개 역 무장애 생성
      this.generateInitialStations();

      const trainCap = this.getTrainMaxCapacity();
      this.logEvent(`운행 준비 완료 — 열차 정원 ${trainCap}명 · 역 한도 ${CONFIG.station.maxPassengers}명`);
      this.updateHUD();
    }

    /**
     * 강 지형 생성:
     * - 맵 세로 중앙(area.centerY)을 y축 0 기준선으로 설정
     * - 가로 정중앙은 y축 0에 수렴하고, 좌우 구간은 -75 ~ +75 범위 내에서 랜덤 굴곡
     * - 다중 주파수 코사인 보간 곡선으로 단조로움을 탈피하고 자연스러운 물줄기 형성
     */
    generateRiver(area) {
      const riverCenterY = area.centerY || (area.margin + area.height * 0.5);
      const minX = (area.centerX ? area.centerX - area.width * 0.5 : area.margin);
      const maxX = (area.centerX ? area.centerX + area.width * 0.5 : area.margin + area.width);
      const totalWidth = maxX - minX;

      const segments = 16;
      const segWidth = totalWidth / segments;
      const riverWidth = 55;

      // 5개 제어점: 맨 가운데(index 2)는 y축 0, 나머지는 -75 ~ +75 범위의 독립 난수
      const keyPoints = [
        (Math.random() * 2 - 1) * 75,
        (Math.random() * 2 - 1) * 75,
        0, // 맨 가운데는 y축 0
        (Math.random() * 2 - 1) * 75,
        (Math.random() * 2 - 1) * 75
      ];

      const wavePhase1 = Math.random() * Math.PI * 2;
      const wavePhase2 = Math.random() * Math.PI * 2;

      const topPts = [];
      const botPts = [];

      for (let i = 0; i <= segments; i++) {
        const t = i / segments;
        const x = minX + i * segWidth;

        // 제어점 간 스무스 코사인 보간
        const keyT = t * (keyPoints.length - 1);
        const k0 = Math.floor(keyT);
        const k1 = Math.min(keyPoints.length - 1, k0 + 1);
        const frac = keyT - k0;
        const smoothFrac = (1 - Math.cos(frac * Math.PI)) * 0.5;
        const baseOffset = keyPoints[k0] * (1 - smoothFrac) + keyPoints[k1] * smoothFrac;

        // 자연스러운 물결 잔물결 합성
        const microWave = Math.sin(t * Math.PI * 2.5 + wavePhase1) * 8 +
                          Math.sin(t * Math.PI * 4.5 + wavePhase2) * 5;

        // 맵 중앙(t = 0.5)은 0을 정밀하게 통과하도록 감쇠
        const distFromCenter = Math.abs(t - 0.5);
        const centerFactor = Math.min(1, distFromCenter / 0.15);
        let offset = baseOffset + microWave * centerFactor;

        // -75 ~ +75 범위 엄격 클램핑
        offset = Math.max(-75, Math.min(75, offset));

        const y = riverCenterY + offset;
        topPts.push({ x, y: y - riverWidth * 0.5 });
        botPts.push({ x, y: y + riverWidth * 0.5 });
      }

      return {
        id: 'river_0',
        type: 'RIVER',
        polygon: [...topPts, ...botPts.reverse()]
      };
    }

    generateMountain(center, rx, ry) {
      const points = [];
      const count = 12;
      for (let i = 0; i < count; i++) {
        const angle = (i / count) * Math.PI * 2;
        const noise = 0.85 + Math.sin(i * 3.5) * 0.15;
        points.push({
          x: center.x + Math.cos(angle) * rx * noise,
          y: center.y + Math.sin(angle) * ry * noise
        });
      }
      return {
        id: 'mountain_' + Math.random().toString(36).slice(2, 7),
        type: 'MOUNTAIN',
        polygon: points
      };
    }

    snapToGrid(pos) {
      const step = CONFIG.grid.cellSizePx;
      return {
        x: Math.round(pos.x / step) * step,
        y: Math.round(pos.y / step) * step
      };
    }

    generateInitialStations() {
      const area = CONFIG.playArea;
      const shapes = [SHAPES.CIRCLE, SHAPES.TRIANGLE, SHAPES.SQUARE];
      const colors = [...CONFIG.colors.stationColors];

      const centerY = area.margin + area.height * 0.28;
      const centerX = area.margin + area.width * 0.5;
      const positions = [
        this.snapToGrid({ x: centerX - 180, y: centerY + 30 }),
        this.snapToGrid({ x: centerX + 180, y: centerY + 20 }),
        this.snapToGrid({ x: centerX + 10, y: centerY - 120 })
      ];

      for (let i = 0; i < 3; i++) {
        this.stations.push({
          id: `s_00${i + 1}`,
          name: `역 ${String(i + 1).padStart(2, '0')}`,
          position: positions[i],
          shape: shapes[i],
          color: colors[i],
          passengers: [],
          connectedLineIds: [],
          warningStage: 0
        });
      }
    }

    // ==========================================================================
    // 5. 호선 선택 및 노선 연결 규칙 (순환선 보존 + 분기 노선 지원)
    // ==========================================================================
    getTotalLinePages() {
      return Math.max(1, Math.ceil(this.availableLines / 10));
    }

    getSlotShortcutDigit(slotNum) {
      const mod = slotNum % 10;
      return mod === 0 ? 0 : mod;
    }

    digitToPagedLineSlot(digit) {
      const offset = digit === 0 ? 10 : digit;
      return this.lineSlotPage * 10 + offset;
    }

    cycleLineSlotPage(step = 1) {
      const totalPages = this.getTotalLinePages();
      if (totalPages <= 1) {
        this.showToast(`현재 1~${this.availableLines}호선 보유 중 (11호선 이상 확보 시 10단위 페이지 전환 가능)`);
        this.sfx.play('click');
        return;
      }
      this.lineSlotPage = (this.lineSlotPage + step + totalPages) % totalPages;
      const startSlot = this.lineSlotPage * 10 + 1;
      const endSlot = Math.min(this.availableLines, (this.lineSlotPage + 1) * 10);
      this.renderLineSlotButtons();
      this.showToast(`호선 페이지 전환: ${startSlot}~${endSlot}호선 (숫자 1~9, 0 선택 · \` / Tab 전환)`);
      this.sfx.play('click');
    }

    selectLineSlot(slotNum) {
      if (slotNum < 1 || slotNum > this.availableLines) {
        this.showToast(`${slotNum}호선은 아직 개방되지 않았습니다 (현재 1~${this.availableLines}호선 사용 가능)`);
        this.sfx.play('warn');
        return;
      }
      this.activeLineSlot = slotNum;
      this.lineSlotPage = Math.floor((slotNum - 1) / 10);
      const existing = this.getLineBySlot(slotNum);
      const statusText = existing
        ? (existing.isCircular ? `${existing.name} (순환 운행 중 · 연결 시 여분 호선으로 분기)` : `${existing.name} 연장 모드`)
        : `${slotNum}호선 신설 대기`;
      this.showToast(`호선 선택: ${statusText}`);
      this.sfx.play('click');

      if (this.connectingFromStation) {
        this.showConnectingBanner(this.connectingFromStation);
      } else if (this.isDeleteMode) {
        this.showDeleteModeBanner();
      }
      this.updateHUD();
    }

    isSegmentOnLine(line, idA, idB) {
      const ids = line.stationIds;
      for (let i = 0; i < ids.length - 1; i++) {
        if ((ids[i] === idA && ids[i + 1] === idB) || (ids[i] === idB && ids[i + 1] === idA)) {
          return true;
        }
      }
      if (line.isCircular && ids.length >= 3) {
        const first = ids[0];
        const last = ids[ids.length - 1];
        if ((first === idA && last === idB) || (first === idB && last === idA)) {
          return true;
        }
      }
      return false;
    }

    canExtendNonCircularLine(line, origFrom, origTo) {
      if (!line || line.isCircular || line.stationIds.length < 2) return null;
      const firstId = line.stationIds[0];
      const lastId = line.stationIds[line.stationIds.length - 1];

      if (origTo) {
        if (line.stationIds.length >= 3 &&
            ((origFrom.id === firstId && origTo.id === lastId) ||
             (origFrom.id === lastId && origTo.id === firstId))) {
          return { mode: 'CLOSE_LOOP', line, slot: line.slot, color: line.color, lineName: line.name };
        }
        if (lastId === origFrom.id && !line.stationIds.includes(origTo.id)) {
          return { mode: 'EXTEND', line, isFront: false, stationToAdd: origTo, slot: line.slot, color: line.color, lineName: line.name };
        }
        if (firstId === origFrom.id && !line.stationIds.includes(origTo.id)) {
          return { mode: 'EXTEND', line, isFront: true, stationToAdd: origTo, slot: line.slot, color: line.color, lineName: line.name };
        }
        if (lastId === origTo.id && !line.stationIds.includes(origFrom.id)) {
          return { mode: 'EXTEND', line, isFront: false, stationToAdd: origFrom, slot: line.slot, color: line.color, lineName: line.name };
        }
        if (firstId === origTo.id && !line.stationIds.includes(origFrom.id)) {
          return { mode: 'EXTEND', line, isFront: true, stationToAdd: origFrom, slot: line.slot, color: line.color, lineName: line.name };
        }
        return null;
      }

      if (origFrom.id === firstId || origFrom.id === lastId) {
        return { mode: 'EXTEND', line, slot: line.slot, color: line.color, lineName: line.name };
      }
      return null;
    }

    /**
     * 현재 선택된 호선(activeLineSlot)과 시작/목표 역을 기준으로 연결 계획을 판정한다.
     * 핵심 규칙: 이미 순환선(isCircular)인 노선은 절대 깨뜨리지 않고 그대로 유지하며,
     * 여분 호선(신규 노선) 또는 연장 가능한 다른 비순환 노선으로 분기 연결한다.
     */
    resolveConnectionPlan(origFrom, origTo = null) {
      const slot = this.activeLineSlot;
      const selectedLine = this.getLineBySlot(slot);

      // 1) 선택된 호선이 아직 개설 전이면 해당 호선으로 즉시 신설
      if (!selectedLine) {
        return {
          ok: true,
          mode: 'NEW_LINE',
          slot,
          color: this.getSlotColor(slot),
          lineName: `${slot}호선`
        };
      }

      // 2) 선택된 호선이 이미 완성된 순환선이면 순환선을 보존하고 다른 노선으로 분기
      if (selectedLine.isCircular) {
        const emptySlot = this.findFirstUnusedSlot();
        if (emptySlot !== null) {
          return {
            ok: true,
            mode: 'NEW_LINE',
            branchedFromCircular: selectedLine.name,
            slot: emptySlot,
            color: this.getSlotColor(emptySlot),
            lineName: `${emptySlot}호선`
          };
        }

        // 모든 슬롯이 개통된 상태라면 연장 가능한 다른 비순환 노선이 있는지 탐색
        for (const other of this.lines) {
          if (other.isCircular) continue;
          const ext = this.canExtendNonCircularLine(other, origFrom, origTo);
          if (ext) {
            return { ok: true, ...ext, branchedFromCircular: selectedLine.name };
          }
        }

        return {
          ok: false,
          reason: `${selectedLine.name} 순환선 유지 — 분기할 빈 호선이 없습니다`,
          slot,
          color: '#C92A2A',
          lineName: selectedLine.name
        };
      }

      // 3) 선택된 호선이 비순환 노선인 경우 끝점 연장 우선 판정
      const extPlan = this.canExtendNonCircularLine(selectedLine, origFrom, origTo);
      if (extPlan) {
        return { ok: true, ...extPlan };
      }

      // 4) 순환선에 속한 역에서 다른 역으로 이을 때 선택 호선과 이어지지 않으면 여분 호선으로 자동 분기
      const circularAtOrigin = this.lines.find(l => l.isCircular && l.stationIds.includes(origFrom.id));
      const circularAtTarget = origTo ? this.lines.find(l => l.isCircular && l.stationIds.includes(origTo.id)) : null;
      const sourceCircular = circularAtOrigin || circularAtTarget;
      if (sourceCircular) {
        const emptySlot = this.findFirstUnusedSlot();
        if (emptySlot !== null) {
          return {
            ok: true,
            mode: 'NEW_LINE',
            branchedFromCircular: sourceCircular.name,
            slot: emptySlot,
            color: this.getSlotColor(emptySlot),
            lineName: `${emptySlot}호선`
          };
        }
      }

      return {
        ok: false,
        reason: `${selectedLine.name} 끝 역에서만 연장 가능 (숫자 1~${this.availableLines} 키로 호선 변경)`,
        slot,
        color: '#C92A2A',
        lineName: selectedLine.name
      };
    }

    captureNetworkSnapshot() {
      const stationConnections = {};
      for (const st of this.stations) {
        stationConnections[st.id] = [...st.connectedLineIds];
      }
      return {
        activeLineSlot: this.activeLineSlot,
        availableLines: this.availableLines,
        availableTrains: this.availableTrains,
        extraPendingTrains: this.extraPendingTrains,
        availableBridges: this.availableBridges,
        availableTunnels: this.availableTunnels,
        lines: this.lines.map(l => ({
          id: l.id,
          slot: l.slot,
          name: l.name,
          color: l.color,
          stationIds: [...l.stationIds],
          lastConnectedStationId: l.lastConnectedStationId || null,
          isCircular: l.isCircular
        })),
        trains: this.trains.map(t => ({
          id: t.id,
          lineId: t.lineId,
          currentStationIndex: t.currentStationIndex,
          direction: t.direction,
          progress: t.progress,
          passengers: [...t.passengers],
          state: t.state,
          stopTimer: t.stopTimer
        })),
        bridges: this.bridges.map(b => ({
          id: b.id,
          pos: { x: b.pos.x, y: b.pos.y },
          lineId: b.lineId || null,
          segA: b.segA || null,
          segB: b.segB || null
        })),
        tunnels: this.tunnels.map(t => ({
          id: t.id,
          pos: { x: t.pos.x, y: t.pos.y },
          lineId: t.lineId || null,
          segA: t.segA || null,
          segB: t.segB || null
        })),
        stationConnections
      };
    }

    restoreNetworkSnapshot(snap) {
      this.activeLineSlot = snap.activeLineSlot;
      this.availableLines = snap.availableLines;
      this.lineSlotPage = Math.floor((Math.max(1, this.activeLineSlot) - 1) / 10);
      this._renderedSlotCount = -1;
      this._renderedSlotPage = -1;
      this.availableTrains = snap.availableTrains;
      this.extraPendingTrains = snap.extraPendingTrains || 0;
      this.availableBridges = snap.availableBridges;
      this.availableTunnels = snap.availableTunnels;

      this.lines = snap.lines.map(l => ({
        id: l.id,
        slot: l.slot,
        name: l.name,
        color: l.color,
        stationIds: [...l.stationIds],
        lastConnectedStationId: l.lastConnectedStationId || null,
        isCircular: l.isCircular
      }));
      this.bridges = snap.bridges.map(b => ({
        id: b.id,
        pos: { x: b.pos.x, y: b.pos.y },
        lineId: b.lineId || null,
        segA: b.segA || null,
        segB: b.segB || null
      }));
      this.tunnels = snap.tunnels.map(t => ({
        id: t.id,
        pos: { x: t.pos.x, y: t.pos.y },
        lineId: t.lineId || null,
        segA: t.segA || null,
        segB: t.segB || null
      }));

      for (const st of this.stations) {
        st.connectedLineIds = snap.stationConnections[st.id] ? [...snap.stationConnections[st.id]] : [];
      }

      this.trains = snap.trains.map(t => ({
        id: t.id,
        lineId: t.lineId,
        currentStationIndex: t.currentStationIndex,
        direction: t.direction,
        progress: t.progress,
        passengers: [...t.passengers],
        state: t.state,
        stopTimer: t.stopTimer
      }));

      this.rebuildCrossings();
      this._renderedSlotCount = -1;
      this.updateHUD();
    }

    undo() {
      if (this.undoStack.length === 0) {
        this.showToast("실행 취소할 내역이 없습니다.");
        return;
      }
      const prev = this.undoStack.pop();
      this.redoStack.push(this.captureNetworkSnapshot());
      this.restoreNetworkSnapshot(prev);
      this.sfx.play('click');
      this.logEvent(`실행 취소 — 보유 다리 ${this.availableBridges} · 터널 ${this.availableTunnels}`);
      this.showToast(`실행 취소 완료 (다리 ${this.availableBridges} · 터널 ${this.availableTunnels})`);
    }

    redo() {
      if (this.redoStack.length === 0) {
        this.showToast("다시 실행할 내역이 없습니다.");
        return;
      }
      const next = this.redoStack.pop();
      this.undoStack.push(this.captureNetworkSnapshot());
      this.restoreNetworkSnapshot(next);
      this.sfx.play('click');
      this.logEvent(`다시 실행 — 보유 다리 ${this.availableBridges} · 터널 ${this.availableTunnels}`);
      this.showToast(`다시 실행 완료 (다리 ${this.availableBridges} · 터널 ${this.availableTunnels})`);
    }

    connectStations(fromStation, toStation) {
      if (!fromStation || !toStation || fromStation.id === toStation.id) return;

      const origFrom = fromStation;
      const origTo = toStation;
      const plan = this.resolveConnectionPlan(origFrom, origTo);

      if (!plan.ok) {
        this.showToast(plan.reason);
        this.sfx.play('warn');
        return;
      }

      // 동일 호선 내 중복 구간 검사
      const targetExisting = plan.line || this.getLineBySlot(plan.slot);
      if (targetExisting && this.isSegmentOnLine(targetExisting, origFrom.id, origTo.id)) {
        this.showToast(`${targetExisting.name}에 이미 연결된 구간입니다.`);
        this.sfx.play('warn');
        return;
      }

      // 역당 최대 노선 한도 검사 (새로 역에 추가되는 경우만 확인)
      if (plan.mode === 'NEW_LINE') {
        if (origFrom.connectedLineIds.length >= CONFIG.station.maxLines ||
            origTo.connectedLineIds.length >= CONFIG.station.maxLines) {
          this.showToast(`역당 최대 ${CONFIG.station.maxLines}개 노선까지만 연결할 수 있습니다.`);
          this.sfx.play('warn');
          return;
        }
      } else if (plan.mode === 'EXTEND') {
        if (plan.stationToAdd.connectedLineIds.length >= CONFIG.station.maxLines) {
          this.showToast(`역당 최대 ${CONFIG.station.maxLines}개 노선까지만 연결할 수 있습니다.`);
          this.sfx.play('warn');
          return;
        }
      }

      // 지형 통과 인프라 보유량 검사
      const terrainCheck = this.checkSegmentTerrain(origFrom.position, origTo.position);
      if (terrainCheck.bridgeCount > this.availableBridges) {
        this.showToast(`다리가 부족합니다 (필요 ${terrainCheck.bridgeCount} · 보유 ${this.availableBridges})`);
        this.sfx.play('warn');
        return;
      }
      if (terrainCheck.tunnelCount > this.availableTunnels) {
        this.showToast(`터널이 부족합니다 (필요 ${terrainCheck.tunnelCount} · 보유 ${this.availableTunnels})`);
        this.sfx.play('warn');
        return;
      }

      // 스냅샷 기록
      this.undoStack.push(this.captureNetworkSnapshot());
      if (this.undoStack.length > 30) this.undoStack.shift();
      this.redoStack = [];

      if (plan.mode === 'CLOSE_LOOP') {
        plan.line.isCircular = true;
        plan.line.lastConnectedStationId = origTo.id;
        this.logEvent(`${plan.line.name} 순환선 개통 완료`);
        this.showToast(`${plan.line.name} 순환선 개통`);
      } else if (plan.mode === 'EXTEND') {
        const line = plan.line;
        const addSt = plan.stationToAdd;
        line.lastConnectedStationId = addSt.id;
        if (plan.isFront) {
          line.stationIds.unshift(addSt.id);
          for (const tr of this.trains) {
            if (tr.lineId === line.id) tr.currentStationIndex += 1;
          }
        } else {
          line.stationIds.push(addSt.id);
        }
        if (!addSt.connectedLineIds.includes(line.id)) {
          addSt.connectedLineIds.push(line.id);
        }
        this.activeLineSlot = line.slot;
        this.logEvent(`${line.name} 연장 — ${addSt.name} 합류 (총 ${line.stationIds.length}개 역)`);
      } else if (plan.mode === 'NEW_LINE') {
        const slot = plan.slot;
        const lineId = `line_${slot}`;
        const newLine = {
          id: lineId,
          slot,
          name: `${slot}호선`,
          color: this.getSlotColor(slot),
          stationIds: [origFrom.id, origTo.id],
          lastConnectedStationId: origTo.id,
          isCircular: false
        };

        if (!origFrom.connectedLineIds.includes(lineId)) origFrom.connectedLineIds.push(lineId);
        if (!origTo.connectedLineIds.includes(lineId)) origTo.connectedLineIds.push(lineId);
        this.lines.push(newLine);
        this.lines.sort((a, b) => a.slot - b.slot);

        // 순환선에서 분기 신설된 경우 활성 호선도 새 분기 호선으로 자연스럽게 전환
        this.activeLineSlot = slot;

        const existingTrainsOnLine = this.trains.filter(t => t.lineId === newLine.id).length;
        if (existingTrainsOnLine === 0 && (this.availableTrains > 0 || this.trains.length < this.lines.length)) {
          this.spawnTrainOnLine(newLine, true, false);
        }
        while (this.extraPendingTrains > 0) {
          this.extraPendingTrains--;
          this.spawnTrainOnLine(newLine, false, true);
        }

        if (plan.branchedFromCircular) {
          this.logEvent(`${plan.branchedFromCircular} 순환선 유지 — ${newLine.name} 분기 개통`);
          this.showToast(`${plan.branchedFromCircular} 유지 · ${newLine.name} 분기 개통`);
        } else {
          this.logEvent(`${newLine.name} 신규 개통 (${origFrom.name} - ${origTo.name})`);
        }
      }

      // 다리/터널 차감 및 지형 교차 마커 배치
      const segmentLineId = plan.mode === 'NEW_LINE' ? `line_${plan.slot}` : plan.line.id;
      const usedInfra = [];
      if (terrainCheck.bridgeCount > 0) {
        this.availableBridges -= terrainCheck.bridgeCount;
        for (const pos of terrainCheck.bridgePositions) {
          this.bridges.push({
            id: 'br_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
            pos,
            lineId: segmentLineId,
            segA: origFrom.id,
            segB: origTo.id
          });
        }
        usedInfra.push(`다리 ${terrainCheck.bridgeCount}개 사용 (잔여 ${this.availableBridges})`);
      }
      if (terrainCheck.tunnelCount > 0) {
        this.availableTunnels -= terrainCheck.tunnelCount;
        for (const pos of terrainCheck.tunnelPositions) {
          this.tunnels.push({
            id: 'tu_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
            pos,
            lineId: segmentLineId,
            segA: origFrom.id,
            segB: origTo.id
          });
        }
        usedInfra.push(`터널 ${terrainCheck.tunnelCount}개 사용 (잔여 ${this.availableTunnels})`);
      }
      if (usedInfra.length > 0) {
        const infraMsg = usedInfra.join(' · ');
        this.showToast(infraMsg);
        this.logEvent(`인프라 건설 — ${infraMsg}`);
      }

      this.rebuildCrossings();
      this.sfx.play('connect');
      this.updateHUD();
    }

    /**
     * 특정 호선 전체 철거 (다리·터널·열차 전액 회수, 실행 취소 U 지원)
     */
    deleteLine(slot = this.activeLineSlot) {
      const line = this.getLineBySlot(slot);
      if (!line) {
        this.showToast(`${slot}호선은 아직 개통되지 않았습니다.`);
        this.sfx.play('warn');
        return;
      }

      this.undoStack.push(this.captureNetworkSnapshot());
      if (this.undoStack.length > 30) this.undoStack.shift();
      this.redoStack = [];

      // 다리·터널 회수
      let refundedBridges = 0;
      let refundedTunnels = 0;
      this.bridges = this.bridges.filter(b => {
        if (b.lineId === line.id) {
          refundedBridges++;
          return false;
        }
        return true;
      });
      this.tunnels = this.tunnels.filter(t => {
        if (t.lineId === line.id) {
          refundedTunnels++;
          return false;
        }
        return true;
      });
      this.availableBridges += refundedBridges;
      this.availableTunnels += refundedTunnels;

      // 열차 회수 및 탑승 승객 안전 하차
      let refundedTrains = 0;
      this.trains = this.trains.filter(tr => {
        if (tr.lineId === line.id) {
          refundedTrains++;
          const stId = line.stationIds[Math.min(tr.currentStationIndex, line.stationIds.length - 1)];
          const dropSt = this.stations.find(s => s.id === stId);
          if (dropSt && tr.passengers && tr.passengers.length > 0) {
            const safeCap = Math.max(0, CONFIG.station.maxPassengers - 1);
            for (const p of tr.passengers) {
              if (dropSt.passengers.length < safeCap) {
                dropSt.passengers.push(p);
              }
            }
          }
          return false;
        }
        return true;
      });
      this.availableTrains += refundedTrains;

      // 역 연결 정보 해제
      for (const st of this.stations) {
        st.connectedLineIds = st.connectedLineIds.filter(id => id !== line.id);
      }

      this.lines = this.lines.filter(l => l.id !== line.id);
      this.endpointPingBursts = this.endpointPingBursts.filter(b => b.slot !== line.slot);
      this.syncEndpointToolButtons();
      if (this.connectingFromStation) {
        this.cancelConnecting();
      }

      this.rebuildCrossings();
      this.sfx.play('click');
      this.updateHUD();
      this.updateInspector();

      const refundParts = [];
      if (refundedTrains > 0) refundParts.push(`열차 +${refundedTrains}`);
      if (refundedBridges > 0) refundParts.push(`다리 +${refundedBridges}`);
      if (refundedTunnels > 0) refundParts.push(`터널 +${refundedTunnels}`);
      const refundText = refundParts.length > 0 ? ` (${refundParts.join(' · ')} 회수)` : '';
      this.showToast(`${line.name} 철거 완료${refundText} · U로 복구`);
      this.logEvent(`${line.name} 철거${refundText}`);
    }

    /**
     * 선택된 호선의 마지막 연결 구간 1칸만 끊기 (순환선 열기 포함)
     */
    trimLineLastSegment(slot = this.activeLineSlot) {
      const line = this.getLineBySlot(slot);
      if (!line) {
        this.showToast(`${slot}호선은 아직 개통되지 않았습니다.`);
        this.sfx.play('warn');
        return;
      }

      if (!line.isCircular && line.stationIds.length <= 2) {
        this.deleteLine(slot);
        return;
      }

      this.undoStack.push(this.captureNetworkSnapshot());
      if (this.undoStack.length > 30) this.undoStack.shift();
      this.redoStack = [];

      const matchesSegment = (item, idA, idB) =>
        item.lineId === line.id &&
        ((item.segA === idA && item.segB === idB) || (item.segA === idB && item.segB === idA));

      let segA = null;
      let segB = null;
      let actionDesc = '';

      if (line.isCircular) {
        segA = line.stationIds[0];
        segB = line.stationIds[line.stationIds.length - 1];
        line.isCircular = false;
        line.lastConnectedStationId = segB;
        for (const tr of this.trains) {
          if (tr.lineId !== line.id) continue;
          if (tr.currentStationIndex >= line.stationIds.length - 1 && tr.direction === 1) {
            tr.currentStationIndex = line.stationIds.length - 1;
            tr.direction = -1;
            tr.progress = 0;
          } else if (tr.currentStationIndex === 0 && tr.direction === -1) {
            tr.direction = 1;
            tr.progress = 0;
          }
        }
        actionDesc = `${line.name} 순환 구간 해제 (일반 노선 전환)`;
      } else {
        const trimFromFront = line.lastConnectedStationId === line.stationIds[0];
        let removedId;
        let neighborId;
        if (trimFromFront) {
          removedId = line.stationIds.shift();
          neighborId = line.stationIds[0];
          for (const tr of this.trains) {
            if (tr.lineId !== line.id) continue;
            tr.currentStationIndex = Math.max(0, tr.currentStationIndex - 1);
            if (tr.currentStationIndex === 0 && tr.direction === -1) {
              tr.direction = 1;
              tr.progress = 0;
            }
          }
        } else {
          removedId = line.stationIds.pop();
          neighborId = line.stationIds[line.stationIds.length - 1];
          for (const tr of this.trains) {
            if (tr.lineId !== line.id) continue;
            if (tr.currentStationIndex >= line.stationIds.length - 1) {
              tr.currentStationIndex = line.stationIds.length - 1;
              tr.direction = -1;
              tr.progress = 0;
            }
          }
        }
        segA = removedId;
        segB = neighborId;
        line.lastConnectedStationId = neighborId;

        const removedSt = this.stations.find(s => s.id === removedId);
        if (removedSt) {
          removedSt.connectedLineIds = removedSt.connectedLineIds.filter(id => id !== line.id);
        }
        actionDesc = `${line.name} 끝 구간 해제 (${removedSt ? removedSt.name : '역'} 분리)`;
      }

      let refundedBridges = 0;
      let refundedTunnels = 0;
      if (segA && segB) {
        this.bridges = this.bridges.filter(b => {
          if (matchesSegment(b, segA, segB)) {
            refundedBridges++;
            return false;
          }
          return true;
        });
        this.tunnels = this.tunnels.filter(t => {
          if (matchesSegment(t, segA, segB)) {
            refundedTunnels++;
            return false;
          }
          return true;
        });
        this.availableBridges += refundedBridges;
        this.availableTunnels += refundedTunnels;
      }

      this.rebuildCrossings();
      this.sfx.play('click');
      this.updateHUD();
      this.updateInspector();

      const refundParts = [];
      if (refundedBridges > 0) refundParts.push(`다리 +${refundedBridges}`);
      if (refundedTunnels > 0) refundParts.push(`터널 +${refundedTunnels}`);
      const refundText = refundParts.length > 0 ? ` (${refundParts.join(' · ')} 회수)` : '';
      this.showToast(`${actionDesc}${refundText}`);
      this.logEvent(`${actionDesc}${refundText}`);
    }

    showDeleteModeBanner() {
      const banner = document.getElementById('connectingBanner');
      const text = document.getElementById('connectingBannerText');
      const dot = document.getElementById('connectingBannerDot');
      if (!banner || !text) return;

      if (dot) dot.style.backgroundColor = '#C92A2A';
      text.textContent = '노선 삭제 모드 — 삭제할 노선 구간을 클릭하세요 (중간 구간 클릭 시 종점 방향까지 일괄 삭제) · X/우클릭/ESC 종료';
      banner.classList.remove('hidden');
    }

    setDeleteMode(enabled, notify = true) {
      const next = Boolean(enabled);
      if (this.isDeleteMode === next) return;
      this.isDeleteMode = next;
      this.hoveredDeleteSegment = null;

      const btnDel = document.getElementById('btnToolDeleteLine');
      const btnLine = document.getElementById('btnToolLine');
      if (btnDel) btnDel.classList.toggle('active', next);
      if (btnLine) btnLine.classList.toggle('active', !next);

      if (next) {
        if (this.connectingFromStation) {
          this.connectingFromStation = null;
        }
        this.hoveredDeleteSegment = this.findLineSegmentAt(this.mouseWorldPos);
        this.showDeleteModeBanner();
        if (notify) {
          this.sfx.play('click');
          this.showToast('노선 삭제 모드 켜짐 — 없앨 노선 구간을 클릭하세요 (X/우클릭/ESC 종료)');
        }
      } else {
        const banner = document.getElementById('connectingBanner');
        if (banner && !this.connectingFromStation) {
          banner.classList.add('hidden');
        }
        if (notify) {
          this.sfx.play('click');
          this.showToast('노선 삭제 모드 종료');
        }
      }
    }

    toggleDeleteMode() {
      this.setDeleteMode(!this.isDeleteMode, true);
    }

    /**
     * 평행 오프셋이 반영된 모든 노선 구간의 실제 렌더링 좌표 목록 반환
     */
    getRenderedLineSegments() {
      const pairCounts = new Map();
      const pairSeen = new Map();
      const makePairKey = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`);

      for (const line of this.lines) {
        for (const [u, v] of this.getLineSegments(line)) {
          const key = makePairKey(u, v);
          pairCounts.set(key, (pairCounts.get(key) || 0) + 1);
        }
      }

      const rendered = [];
      for (const line of this.lines) {
        const segs = this.getLineSegments(line);
        for (let segIdx = 0; segIdx < segs.length; segIdx++) {
          const [u, v] = segs[segIdx];
          const stU = this.stations.find(s => s.id === u);
          const stV = this.stations.find(s => s.id === v);
          if (!stU || !stV) continue;

          const key = makePairKey(u, v);
          const total = pairCounts.get(key) || 1;
          const idx = pairSeen.get(key) || 0;
          pairSeen.set(key, idx + 1);

          let ox = 0;
          let oy = 0;
          if (total > 1) {
            const refA = u < v ? stU.position : stV.position;
            const refB = u < v ? stV.position : stU.position;
            const dx = refB.x - refA.x;
            const dy = refB.y - refA.y;
            const len = Math.max(1, Math.hypot(dx, dy));
            const shift = (idx - (total - 1) * 0.5) * 6.5;
            ox = (-dy / len) * shift;
            oy = (dx / len) * shift;
          }

          rendered.push({
            line,
            segIdx,
            u,
            v,
            stU,
            stV,
            ox,
            oy,
            p1: { x: stU.position.x + ox, y: stU.position.y + oy },
            p2: { x: stV.position.x + ox, y: stV.position.y + oy }
          });
        }
      }
      return rendered;
    }

    /**
     * 마우스 월드 좌표에서 가장 가까운 노선 구간 탐색
     */
    findLineSegmentAt(worldPos, isTouch = false) {
      if (!worldPos || this.lines.length === 0) return null;
      const touchMode = isTouch || this.platformMode === 'mobile';
      const basePx = touchMode ? 24 : 14;
      const minPx = touchMode ? 18 : 12;
      const threshold = Math.max(minPx, basePx / Math.max(0.35, this.camera.zoom));
      let best = null;
      let bestDist = threshold;

      for (const seg of this.getRenderedLineSegments()) {
        const { dist, proj } = Geometry.pointToSegmentDist(worldPos, seg.p1, seg.p2);
        if (dist <= bestDist) {
          bestDist = dist;
          best = { ...seg, dist, proj };
        }
      }
      return best;
    }

    /**
     * 특정 구간(segIdx)을 클릭했을 때 삭제될 구간·역·잔여 노선 계산
     * - 종점으로 가는 마지막 구간이면 그 구간 1개만 삭제
     * - 종점으로 가는 구간이 아니면 해당 구간부터 종점 방향의 앞 구간들까지 일괄 삭제
     * - 순환선이면 클릭한 해당 구간 1개만 끊어 일반 노선으로 전환
     */
    computeSegmentDeletionPlan(line, segIdx) {
      if (!line || !line.stationIds || line.stationIds.length < 2) return null;
      const segs = this.getLineSegments(line);
      if (segIdx < 0 || segIdx >= segs.length) return null;

      const len = line.stationIds.length;

      // 1. 순환선: 클릭한 구간 1개만 해제하여 연속된 일반 노선으로 변환
      if (line.isCircular && len >= 3) {
        const startIdx = (segIdx + 1) % len;
        const remainingStationIds = [];
        for (let i = 0; i < len; i++) {
          remainingStationIds.push(line.stationIds[(startIdx + i) % len]);
        }
        return {
          line,
          segIdx,
          opensLoop: true,
          deletesWholeLine: false,
          affectedSegIndices: [segIdx],
          removedPairs: [segs[segIdx]],
          remainingStationIds,
          removedStationIds: [],
          newLastConnectedStationId: remainingStationIds[remainingStationIds.length - 1]
        };
      }

      // 2. 일반 노선: 종점 방향을 판정하여 클릭한 구간 ~ 종점까지 삭제
      const terminusAtFront = line.lastConnectedStationId === line.stationIds[0];
      let affectedSegIndices = [];
      let remainingStationIds = [];
      let removedStationIds = [];
      let newLastConnectedStationId = null;

      if (!terminusAtFront) {
        // 시점(0) → 종점(len - 1): segIdx부터 len - 2까지 삭제
        for (let i = segIdx; i < segs.length; i++) {
          affectedSegIndices.push(i);
        }
        remainingStationIds = line.stationIds.slice(0, segIdx + 1);
        removedStationIds = line.stationIds.slice(segIdx + 1);
        newLastConnectedStationId = remainingStationIds.length > 0
          ? remainingStationIds[remainingStationIds.length - 1]
          : null;
      } else {
        // 종점(0) ← 시점(len - 1): 0부터 segIdx까지 삭제
        for (let i = 0; i <= segIdx; i++) {
          affectedSegIndices.push(i);
        }
        remainingStationIds = line.stationIds.slice(segIdx + 1);
        removedStationIds = line.stationIds.slice(0, segIdx + 1);
        newLastConnectedStationId = remainingStationIds.length > 0
          ? remainingStationIds[0]
          : null;
      }

      const deletesWholeLine = remainingStationIds.length < 2;
      const removedPairs = affectedSegIndices.map(i => segs[i]);

      return {
        line,
        segIdx,
        opensLoop: false,
        deletesWholeLine,
        affectedSegIndices,
        removedPairs,
        remainingStationIds,
        removedStationIds: deletesWholeLine ? [...line.stationIds] : removedStationIds,
        newLastConnectedStationId
      };
    }

    /**
     * 삭제 모드에서 클릭한 노선 구간 삭제 (종점 방향 앞 구간 포함)
     */
    deleteLineFromSegment(hit) {
      if (!hit || !hit.line) return;
      const plan = this.computeSegmentDeletionPlan(hit.line, hit.segIdx);
      if (!plan) return;

      const targetLine = plan.line;

      // 남는 역이 2개 미만이면 노선 전체 철거
      if (plan.deletesWholeLine) {
        this.hoveredDeleteSegment = null;
        this.deleteLine(targetLine.slot);
        return;
      }

      this.undoStack.push(this.captureNetworkSnapshot());
      if (this.undoStack.length > 30) this.undoStack.shift();
      this.redoStack = [];

      const oldStationIds = [...targetLine.stationIds];
      const wasCircular = targetLine.isCircular;
      const removedPairSet = new Set(
        plan.removedPairs.map(([a, b]) => (a < b ? `${a}|${b}` : `${b}|${a}`))
      );
      const matchesRemovedSegment = (item) => {
        if (item.lineId !== targetLine.id) return false;
        const key = item.segA < item.segB ? `${item.segA}|${item.segB}` : `${item.segB}|${item.segA}`;
        return removedPairSet.has(key);
      };

      // 삭제된 모든 구간의 다리·터널 회수
      let refundedBridges = 0;
      let refundedTunnels = 0;
      this.bridges = this.bridges.filter(b => {
        if (matchesRemovedSegment(b)) {
          refundedBridges++;
          return false;
        }
        return true;
      });
      this.tunnels = this.tunnels.filter(t => {
        if (matchesRemovedSegment(t)) {
          refundedTunnels++;
          return false;
        }
        return true;
      });
      this.availableBridges += refundedBridges;
      this.availableTunnels += refundedTunnels;

      // 노선 상태 갱신
      targetLine.stationIds = plan.remainingStationIds;
      targetLine.isCircular = false;
      targetLine.lastConnectedStationId = plan.newLastConnectedStationId;

      // 분리된 역의 연결 노선 목록 정리
      for (const stId of plan.removedStationIds) {
        const st = this.stations.find(s => s.id === stId);
        if (st) {
          st.connectedLineIds = st.connectedLineIds.filter(id => id !== targetLine.id);
        }
      }

      // 열차 위치 및 진행 방향 안전 보정
      const newLen = targetLine.stationIds.length;
      const fallbackIdx = Math.max(0, targetLine.stationIds.indexOf(targetLine.lastConnectedStationId));
      for (const tr of this.trains) {
        if (tr.lineId !== targetLine.id) continue;
        const oldIdx = Math.max(0, Math.min(tr.currentStationIndex, oldStationIds.length - 1));
        const curStId = oldStationIds[oldIdx];
        const nextOldIdx = wasCircular
          ? (oldIdx + tr.direction + oldStationIds.length) % oldStationIds.length
          : oldIdx + tr.direction;
        const nextStId = (nextOldIdx >= 0 && nextOldIdx < oldStationIds.length)
          ? oldStationIds[nextOldIdx]
          : null;
        const movingOnRemovedSeg = nextStId
          ? removedPairSet.has(curStId < nextStId ? `${curStId}|${nextStId}` : `${nextStId}|${curStId}`)
          : false;

        const mappedIdx = targetLine.stationIds.indexOf(curStId);
        if (mappedIdx !== -1) {
          tr.currentStationIndex = mappedIdx;
          if (movingOnRemovedSeg) {
            tr.progress = 0;
          }
          if (tr.currentStationIndex >= newLen - 1 && tr.direction === 1) {
            tr.direction = -1;
            tr.progress = 0;
          } else if (tr.currentStationIndex <= 0 && tr.direction === -1) {
            tr.direction = 1;
            tr.progress = 0;
          }
        } else {
          tr.currentStationIndex = fallbackIdx;
          tr.progress = 0;
          tr.direction = fallbackIdx >= newLen - 1 ? -1 : 1;
        }
      }

      this.hoveredDeleteSegment = this.findLineSegmentAt(this.mouseWorldPos);
      this.rebuildCrossings();
      this.sfx.play('click');
      this.updateHUD();
      this.updateInspector();

      const refundParts = [];
      if (refundedBridges > 0) refundParts.push(`다리 +${refundedBridges}`);
      if (refundedTunnels > 0) refundParts.push(`터널 +${refundedTunnels}`);
      const refundText = refundParts.length > 0 ? ` (${refundParts.join(' · ')} 회수)` : '';

      let desc;
      if (plan.opensLoop) {
        desc = `${targetLine.name} 순환 구간 해제`;
      } else if (plan.affectedSegIndices.length === 1) {
        desc = `${targetLine.name} 종점 구간 삭제`;
      } else {
        desc = `${targetLine.name} 구간 ${plan.affectedSegIndices.length}개 일괄 삭제 (종점 방향 포함)`;
      }

      this.showToast(`${desc}${refundText} · U로 복구`);
      this.logEvent(`${desc}${refundText}`);
    }

    spawnTrainOnLine(line, consumeInventory = true, startOffset = false) {
      if (line.stationIds.length < 2) return null;
      if (consumeInventory && this.availableTrains > 0) {
        this.availableTrains--;
      }

      const existingCount = this.trains.filter(t => t.lineId === line.id).length;
      let startIdx = 0;
      let startDir = 1;
      let startProg = 0;

      if (startOffset && existingCount > 0) {
        if (line.stationIds.length >= 3) {
          const segCount = line.isCircular ? line.stationIds.length : (line.stationIds.length - 1);
          const phase = (existingCount * 0.6180339887) % 1;
          startIdx = Math.floor(phase * segCount) % segCount;
          startDir = (existingCount % 2 === 1 && !line.isCircular) ? -1 : 1;
          if (startDir === -1 && startIdx === 0) startIdx = segCount;
          startProg = ((existingCount * 0.37) % 0.8);
        } else {
          startIdx = existingCount % 2 === 1 ? 1 : 0;
          startDir = startIdx === 1 ? -1 : 1;
          startProg = ((existingCount * 0.35) % 0.8);
        }
      }

      const train = {
        id: `train_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        lineId: line.id,
        currentStationIndex: startIdx,
        direction: startDir,
        progress: startProg,
        passengers: [],
        state: 'MOVING',
        stopTimer: 0
      };
      this.trains.push(train);
      return train;
    }

    checkSegmentTerrain(p1, p2) {
      let bridgeCount = 0;
      let tunnelCount = 0;
      const bridgePositions = [];
      const tunnelPositions = [];

      for (const t of this.terrains) {
        if (Geometry.segmentIntersectsPolygon(p1, p2, t.polygon)) {
          const crossPos = Geometry.segmentPolygonCenter(p1, p2, t.polygon);
          if (t.type === 'RIVER') {
            bridgeCount++;
            bridgePositions.push(crossPos);
          } else if (t.type === 'MOUNTAIN') {
            tunnelCount++;
            tunnelPositions.push(crossPos);
          }
        }
      }

      return {
        needsBridge: bridgeCount > 0,
        needsTunnel: tunnelCount > 0,
        bridgeCount,
        tunnelCount,
        bridgePositions,
        tunnelPositions
      };
    }

    getLineSegments(line) {
      const segs = [];
      const ids = line.stationIds;
      for (let i = 0; i < ids.length - 1; i++) {
        segs.push([ids[i], ids[i + 1]]);
      }
      if (line.isCircular && ids.length >= 3) {
        segs.push([ids[ids.length - 1], ids[0]]);
      }
      return segs;
    }

    rebuildCrossings() {
      this.crossingPoints = [];
      const stationMap = new Map(this.stations.map(s => [s.id, s]));

      for (let i = 0; i < this.lines.length; i++) {
        const segsA = this.getLineSegments(this.lines[i]);
        for (let j = i + 1; j < this.lines.length; j++) {
          const segsB = this.getLineSegments(this.lines[j]);
          for (const [a1, a2] of segsA) {
            for (const [b1, b2] of segsB) {
              if (a1 === b1 || a1 === b2 || a2 === b1 || a2 === b2) continue;
              const sA1 = stationMap.get(a1), sA2 = stationMap.get(a2);
              const sB1 = stationMap.get(b1), sB2 = stationMap.get(b2);
              if (!sA1 || !sA2 || !sB1 || !sB2) continue;
              const hit = Geometry.segmentIntersectionPoint(sA1.position, sA2.position, sB1.position, sB2.position);
              if (hit) this.crossingPoints.push(hit);
            }
          }
        }
      }
    }

    // ==========================================================================
    // 6. 환승 경로 탐색 (순환선 ↔ 분기선 다중 환승 BFS)
    // ==========================================================================
    isPassengerDestination(station, passenger) {
      if (passenger.targetId && station.id === passenger.targetId) return true;
      if (station.shape === passenger.targetShape && station.color === passenger.targetColor) return true;
      const exactExists = this.stations.some(
        s => s.id !== passenger.sourceId && s.shape === passenger.targetShape && s.color === passenger.targetColor
      );
      if (!exactExists && station.shape === passenger.targetShape) return true;
      return false;
    }

    /**
     * 각 역에서 승객 목적지까지 필요한 최소 탑승 노선 수(환승 횟수 + 1)를 계산한다.
     * 목적지 역 자체는 0, 직통 연결 역은 1, 1회 환승 역은 2 ...
     */
    computeRideDistances(passenger) {
      const dist = {};
      const queue = [];

      for (const st of this.stations) {
        if (this.isPassengerDestination(st, passenger)) {
          dist[st.id] = 0;
          queue.push(st.id);
        } else {
          dist[st.id] = Infinity;
        }
      }

      let head = 0;
      const visitedLines = new Set();

      while (head < queue.length) {
        const curStationId = queue[head++];
        const curDist = dist[curStationId];

        for (const line of this.lines) {
          if (visitedLines.has(line.id) || line.stationIds.length < 2) continue;
          if (!line.stationIds.includes(curStationId)) continue;

          visitedLines.add(line.id);
          for (const neighborId of line.stationIds) {
            if (dist[neighborId] > curDist + 1) {
              dist[neighborId] = curDist + 1;
              queue.push(neighborId);
            }
          }
        }
      }

      return dist;
    }

    getMinRideDistOnLine(line, rideDist) {
      let best = Infinity;
      for (const stId of line.stationIds) {
        const d = rideDist[stId];
        if (d !== undefined && d < best) best = d;
      }
      return best;
    }

    // ==========================================================================
    // 7. 시뮬레이션 루프 (1일=60초, 24h 즉시 날짜 변경, 2일 보급, 주간 1/6 확장)
    // ==========================================================================
    focusCameraOnPosition(worldPos, options = {}) {
      if (!worldPos) return;
      this.cameraFocusAnim = {
        startX: this.camera.x,
        startY: this.camera.y,
        targetX: worldPos.x,
        targetY: worldPos.y,
        startTime: performance.now(),
        duration: options.duration || 360
      };
      if (options.stationId) {
        const now = performance.now();
        this.stationFocusPings = this.stationFocusPings.filter(
          p => p.stationId !== options.stationId && (now - p.startTime < p.duration)
        );
        this.stationFocusPings.push({
          stationId: options.stationId,
          color: options.color || '#DC2626',
          startTime: now,
          duration: 1500
        });
      }
    }

    updateCameraFocusAnim() {
      if (!this.cameraFocusAnim) return;
      if (this.isDraggingCamera) {
        this.cameraFocusAnim = null;
        return;
      }
      const anim = this.cameraFocusAnim;
      const elapsed = performance.now() - anim.startTime;
      const t = Math.min(1, Math.max(0, elapsed / anim.duration));
      // easeOutCubic: 빠르게 이동 후 부드럽게 안착 (현재 줌 배율 유지)
      const ease = 1 - Math.pow(1 - t, 3);
      this.camera.x = anim.startX + (anim.targetX - anim.startX) * ease;
      this.camera.y = anim.startY + (anim.targetY - anim.startY) * ease;
      if (t >= 1) {
        this.cameraFocusAnim = null;
      }
    }

    focusWarningStation() {
      if (this.isGameOver || !this.criticalWarningStationId) return;
      const st = this.stations.find(s => s.id === this.criticalWarningStationId);
      if (!st) return;

      const stage = this.getStationWarningStage(st.passengers.length);
      const pingColor = stage >= 3 ? '#DC2626' : (stage === 2 ? '#EA580C' : '#D97706');
      this.selectedStation = st;
      this.updateInspector();
      this.focusCameraOnPosition(st.position, { stationId: st.id, color: pingColor });
      this.sfx.play('click');
      this.showToast(`${st.name} 위치로 이동 (대기 ${st.passengers.length}/${CONFIG.station.maxPassengers}명)`);
    }

    update(dt) {
      this.updateCameraFocusAnim();
      if (!this.hasGameStarted || this.isLobbyOpen || this.isPaused || this.isGameOver || this.isRewardModalOpen || this.isControlsGuideOpen) return;

      const gameDelta = dt * this.speed;
      this.simTime += gameDelta * (86400 / CONFIG.simulation.dayDurationRealSec);

      this.tickDayRollover();
      this.tickPassengerSpawner(gameDelta);
      this.tickTrains(gameDelta);
      this.tickCongestion(gameDelta);
      if (this.isGameOver) {
        this.updateHUD();
        return;
      }
      this.tickInfraSupply();
      this.tickStationSpawn();
      this.tickWeeklyCycle();

      this.updateHUD();
    }

    tickDayRollover() {
      const currentDay = this.getCurrentDay();
      if (currentDay > this.lastRecordedDay) {
        this.lastRecordedDay = currentDay;
        const timeEl = document.getElementById('timeDisplay');
        if (timeEl) {
          const totalSec = Math.floor(((this.simTime % 86400) + 86400) % 86400);
          const hours = String(Math.floor(totalSec / 3600)).padStart(2, '0');
          const mins = String(Math.floor((totalSec % 3600) / 60)).padStart(2, '0');
          timeEl.textContent = `Day ${currentDay} · ${hours}:${mins}`;
        }
        this.logEvent(`Day ${currentDay} 시작 (24시간 경과)`);
      }
    }

    tickPassengerSpawner(dt) {
      const currentHour = (this.simTime / 3600) % 24;
      let rate = 0.85;

      const isMorningRush = currentHour >= 7 && currentHour < 10;
      const isEveningRush = currentHour >= 17 && currentHour < 20;
      const isRush = isMorningRush || isEveningRush;

      if (isRush) rate = 1.85;
      else if (currentHour >= 23 || currentHour < 5) rate = 0.35;

      const rushBadge = document.getElementById('rushBadge');
      if (rushBadge) {
        rushBadge.classList.toggle('hidden', !isRush);
        rushBadge.textContent = isMorningRush ? '출근 러시' : '퇴근 러시';
      }

      for (const station of this.stations) {
        if (station.passengers.length >= CONFIG.station.maxPassengers) continue;
        if (Math.random() < 0.075 * rate * dt) {
          const targetStation = this.pickTargetStation(station);
          if (targetStation) {
            station.passengers.push({
              id: 'p_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
              sourceId: station.id,
              targetId: targetStation.id,
              targetShape: targetStation.shape,
              targetColor: targetStation.color
            });
          }
        }
      }
    }

    pickTargetStation(sourceStation) {
      const others = this.stations.filter(s => s.id !== sourceStation.id);
      if (others.length === 0) return null;

      // D-02: 모양 후보 추출 -> 색상 우선 -> 최단거리 선택
      const randomRef = others[Math.floor(Math.random() * others.length)];
      const sameShape = others.filter(s => s.shape === randomRef.shape);
      const sameColor = sameShape.filter(s => s.color === randomRef.color);
      const pool = sameColor.length > 0 ? sameColor : sameShape;

      let best = pool[0];
      let bestDist = Geometry.dist(sourceStation.position, best.position);
      for (let i = 1; i < pool.length; i++) {
        const d = Geometry.dist(sourceStation.position, pool[i].position);
        if (d < bestDist) {
          bestDist = d;
          best = pool[i];
        }
      }
      return best;
    }

    getTrainWorldPosition(train, line) {
      const stA = this.stations.find(s => s.id === line.stationIds[train.currentStationIndex]);
      if (!stA) return null;
      if (train.state === 'STOPPED') {
        const sameStop = this.trains.filter(
          t => t.state === 'STOPPED' && t.lineId === train.lineId && t.currentStationIndex === train.currentStationIndex
        );
        let shiftX = 0;
        if (sameStop.length > 1) {
          const idx = sameStop.indexOf(train);
          shiftX = (idx - (sameStop.length - 1) * 0.5) * 32;
        }
        return { x: stA.position.x + shiftX, y: stA.position.y - 30 };
      }
      let nextIndex = train.currentStationIndex + train.direction;
      if (line.isCircular) {
        nextIndex = (nextIndex + line.stationIds.length) % line.stationIds.length;
      } else {
        nextIndex = Math.max(0, Math.min(line.stationIds.length - 1, nextIndex));
      }
      const stB = this.stations.find(s => s.id === line.stationIds[nextIndex]);
      if (!stB) return { x: stA.position.x, y: stA.position.y };
      return {
        x: stA.position.x + (stB.position.x - stA.position.x) * train.progress,
        y: stA.position.y + (stB.position.y - stA.position.y) * train.progress
      };
    }

    isNearCrossing(pos) {
      for (const cp of this.crossingPoints) {
        if (Geometry.dist(pos, cp) <= CONFIG.train.crossingRadius) return true;
      }
      return false;
    }

    tickTrains(dt) {
      for (const train of this.trains) {
        const line = this.lines.find(l => l.id === train.lineId);
        if (!line || line.stationIds.length < 2) continue;

        if (train.state === 'STOPPED') {
          train.stopTimer -= dt;
          if (train.stopTimer <= 0) {
            train.state = 'MOVING';
          }
          continue;
        }

        const fromId = line.stationIds[train.currentStationIndex];
        let nextIndex = train.currentStationIndex + train.direction;

        if (line.isCircular) {
          nextIndex = (nextIndex + line.stationIds.length) % line.stationIds.length;
        } else {
          if (nextIndex >= line.stationIds.length) {
            train.direction = -1;
            nextIndex = line.stationIds.length - 2;
          } else if (nextIndex < 0) {
            train.direction = 1;
            nextIndex = 1;
          }
        }

        const stA = this.stations.find(s => s.id === fromId);
        const stB = this.stations.find(s => s.id === line.stationIds[nextIndex]);
        if (!stA || !stB) continue;

        const curPos = {
          x: stA.position.x + (stB.position.x - stA.position.x) * train.progress,
          y: stA.position.y + (stB.position.y - stA.position.y) * train.progress
        };
        const speedMult = this.isNearCrossing(curPos) ? CONFIG.train.crossingSpeedMultiplier : 1.0;

        const dist = Geometry.dist(stA.position, stB.position);
        const step = (CONFIG.train.baseSpeed * speedMult * dt) / Math.max(dist, 1);
        train.progress += step;

        if (train.progress >= 1.0) {
          train.progress = 0;
          train.currentStationIndex = nextIndex;
          train.state = 'STOPPED';
          train.stopTimer = CONFIG.train.stopDuration;
          this.handleStationStop(train, stB, line);
        }
      }
    }

    handleStationStop(train, station, line) {
      // 정차 사이클: 1. 최종 도착 하차 -> 2. 환승 하차 -> 3. 대기 승객 탑승
      let arrivedCount = 0;
      const stayingOnTrain = [];
      const transferAlighting = [];

      for (const p of train.passengers) {
        const rideDist = this.computeRideDistances(p);
        const dHere = rideDist[station.id];

        if (dHere === 0) {
          arrivedCount++;
        } else {
          const minOnCurrentLine = this.getMinRideDistOnLine(line, rideDist);
          if (dHere !== undefined && dHere <= minOnCurrentLine && dHere < Infinity) {
            transferAlighting.push(p);
          } else {
            stayingOnTrain.push(p);
          }
        }
      }

      train.passengers = stayingOnTrain;

      if (arrivedCount > 0) {
        this.totalArrivedPassengers += arrivedCount;
        const survivedDays = Math.floor((this.simTime - this.startSimTime) / 86400);
        this.score += arrivedCount * 10 + (survivedDays > 0 ? 1 : 0);
        this.sfx.play('arrive');
      }

      // 환승 승객 플랫폼 이동 (게임오버 방지를 위해 정원 여유분 내에서 우선 수용)
      for (const tp of transferAlighting) {
        if (station.passengers.length < CONFIG.station.maxPassengers - 1) {
          station.passengers.push(tp);
        } else {
          train.passengers.push(tp);
        }
      }

      // 대기 승객 탑승 (열차당 고정 최대 정원 = 20명)
      const capacity = this.getTrainMaxCapacity();
      const availableSeats = Math.max(0, capacity - train.passengers.length);

      if (availableSeats > 0 && station.passengers.length > 0) {
        const boarding = [];
        const keepWaiting = [];

        for (const p of station.passengers) {
          if (boarding.length < availableSeats) {
            const rideDist = this.computeRideDistances(p);
            const dHere = rideDist[station.id];
            const minOnLine = this.getMinRideDistOnLine(line, rideDist);
            if (dHere < Infinity && minOnLine < dHere) {
              boarding.push(p);
              continue;
            }
          }
          keepWaiting.push(p);
        }

        train.passengers.push(...boarding);
        station.passengers = keepWaiting;
      }
    }

    getStationWarningStage(count) {
      if (count >= CONFIG.station.warn3Threshold) return 3;
      if (count >= CONFIG.station.warn2Threshold) return 2;
      if (count >= CONFIG.station.warn1Threshold) return 1;
      return 0;
    }

    tickCongestion(dt = 0) {
      const graceSec = CONFIG.station.overflowGraceSec || 1.0;

      for (const station of this.stations) {
        const count = station.passengers.length;
        if (count >= CONFIG.station.maxPassengers) {
          const prevTimer = station.overflowTimer || 0;
          if (prevTimer === 0) {
            this.logEvent(`[유예 시작] ${station.name} 대기 ${count}명 도달 — ${graceSec}초 내 해소 필요`);
            this.sfx.play('warn3');
          }
          station.overflowTimer = prevTimer + dt;
          if (station.overflowTimer >= graceSec) {
            this.triggerGameOver(station);
            return;
          }
        } else {
          station.overflowTimer = 0;
        }
      }

      for (const station of this.stations) {
        const count = station.passengers.length;
        const stage = this.getStationWarningStage(count);
        const prevStage = station.warningStage || 0;

        if (stage > prevStage) {
          if (stage === 1) {
            this.logEvent(`[1차 경고] ${station.name} 대기 인원 ${count}/${CONFIG.station.maxPassengers}명 도달`);
            this.showToast(`1차 경고: ${station.name} 대기 ${count}명 (한도 ${CONFIG.station.maxPassengers}명)`, 'warn-1');
            this.sfx.play('warn1');
          } else if (stage === 2) {
            this.logEvent(`[2차 경고] ${station.name} 대기 인원 ${count}/${CONFIG.station.maxPassengers}명 — 혼잡 심화`);
            this.showToast(`2차 경고: ${station.name} 대기 ${count}명 (한도 ${CONFIG.station.maxPassengers}명)`, 'warn-2');
            this.sfx.play('warn2');
          } else if (stage === 3) {
            this.logEvent(`[3차 경고] ${station.name} 대기 인원 ${count}/${CONFIG.station.maxPassengers}명 — 운행 중단 임박`);
            this.showToast(`3차 경고: ${station.name} 대기 ${count}명 — ${CONFIG.station.maxPassengers}명 도달 시 게임오버`, 'warn-3');
            this.sfx.play('warn3');
          }
        }
        station.warningStage = stage;
      }

      this.updateWarningBanner();
    }

    updateWarningBanner() {
      const banner = document.getElementById('warningBanner');
      const tag = document.getElementById('warningStageTag');
      const text = document.getElementById('warningBannerText');
      if (!banner || !tag || !text) return;

      if (this.isGameOver) {
        this.criticalWarningStationId = null;
        banner.classList.add('hidden');
        return;
      }

      let criticalStation = null;
      let maxStage = 0;

      for (const st of this.stations) {
        const stage = this.getStationWarningStage(st.passengers.length);
        if (stage > maxStage ||
            (stage > 0 && stage === maxStage && criticalStation && st.passengers.length > criticalStation.passengers.length)) {
          maxStage = stage;
          criticalStation = st;
        }
      }

      if (maxStage === 0 || !criticalStation) {
        this.criticalWarningStationId = null;
        banner.classList.add('hidden');
        return;
      }

      this.criticalWarningStationId = criticalStation.id;
      banner.classList.remove('hidden', 'warn-tier-1', 'warn-tier-2', 'warn-tier-3');
      banner.classList.add(`warn-tier-${maxStage}`);

      const count = criticalStation.passengers.length;
      if (count >= CONFIG.station.maxPassengers && (criticalStation.overflowTimer || 0) > 0) {
        const graceSec = CONFIG.station.overflowGraceSec || 1.0;
        const remain = Math.max(0, graceSec - criticalStation.overflowTimer);
        tag.textContent = '유예 중';
        text.textContent = `${criticalStation.name} 대기 ${count}/${CONFIG.station.maxPassengers}명 · ${remain.toFixed(1)}초 후 게임오버!`;
        return;
      }

      tag.textContent = `${maxStage}차 경고`;
      const suffix = maxStage === 3
        ? `한도 ${CONFIG.station.maxPassengers}명 임박 — 즉시 노선·열차 확충 필요`
        : (maxStage === 2 ? `혼잡 심화 (한도 ${CONFIG.station.maxPassengers}명)` : `대기 인원 증가 (한도 ${CONFIG.station.maxPassengers}명)`);
      text.textContent = `${criticalStation.name} 대기 ${count}/${CONFIG.station.maxPassengers}명 · ${suffix}`;
    }

    tickInfraSupply() {
      const elapsedSec = Math.max(0, this.simTime - this.startSimTime);
      const bridgeCycle = Math.floor(elapsedSec / (CONFIG.simulation.bridgeSupplyDays * 86400));
      const tunnelCycle = Math.floor(elapsedSec / (CONFIG.simulation.tunnelSupplyDays * 86400));

      let gainedBridges = 0;
      let gainedTunnels = 0;

      while (this.lastBridgeSupplyCycle < bridgeCycle) {
        this.lastBridgeSupplyCycle++;
        this.availableBridges += 1;
        gainedBridges += 1;
      }

      while (this.lastTunnelSupplyCycle < tunnelCycle) {
        this.lastTunnelSupplyCycle++;
        this.availableTunnels += 1;
        gainedTunnels += 1;
      }

      if (gainedBridges > 0 || gainedTunnels > 0) {
        const parts = [];
        if (gainedBridges > 0) parts.push(`다리 +${gainedBridges}`);
        if (gainedTunnels > 0) parts.push(`터널 +${gainedTunnels}`);
        const summary = parts.join(' · ');
        this.logEvent(`정기 보급 — ${summary} 지급 (다리 ${this.availableBridges} · 터널 ${this.availableTunnels})`);
        this.showToast(`정기 보급: ${summary}`);
        this.sfx.play('connect');
      }
    }

    tickStationSpawn() {
      const elapsedSec = Math.max(0, this.simTime - this.startSimTime);

      const baseCycle = Math.floor(elapsedSec / (CONFIG.simulation.stationBaseSpawnHours * 3600));
      while (this.lastBaseSpawnCycle < baseCycle) {
        this.lastBaseSpawnCycle++;
        this.spawnNewStation('정규 개통');
      }

      const bonusCycle = Math.floor(elapsedSec / (CONFIG.simulation.stationBonusCheckHours * 3600));
      while (this.lastBonusSpawnCycle < bonusCycle) {
        this.lastBonusSpawnCycle++;
        if (Math.random() < CONFIG.simulation.stationBonusChance) {
          this.spawnNewStation('추가 개통');
        }
      }
    }

    tickWeeklyCycle() {
      const currentDay = this.getCurrentDay();
      if (currentDay <= 0) return;
      const currentWeek = Math.floor(currentDay / CONFIG.simulation.mapExpansionDays);

      if (currentWeek > this.playArea.expansionWeek) {
        this.playArea.expansionWeek = currentWeek;
        const factor = Math.pow(1 + CONFIG.simulation.mapExpansionRate, currentWeek);
        this.playArea.width = Math.round(CONFIG.playArea.width * factor);
        this.playArea.height = Math.round(CONFIG.playArea.height * factor);
        this.score += 50;

        // 확장된 맵에 맞춰 강 연장 및 산 1~2개 추가
        this.extendRiverToMapEdge();
        this.spawnExpansionMountains();

        this.logEvent(`제 ${currentWeek}주차 도시 1/6 확장 — 주간 보급을 선택하세요`);
        this.openWeeklyRewardModal(currentWeek);
      }
    }

    /**
     * 맵 확장 시 기존 강(river_0)을 현재 맵 너비 끝까지 부드럽게 연장한다.
     */
    extendRiverToMapEdge() {
      const river = this.terrains.find(t => t.id === 'river_0');
      if (!river || !river.polygon || river.polygon.length < 4) return;

      const area = this.playArea;
      const mapRight = area.centerX + area.width * 0.5;
      const mapLeft = area.centerX - area.width * 0.5;
      const riverWidth = 55;
      const stepDist = 80;

      // 폴리곤 분리: 앞쪽 절반은 상단(topPts: Left -> Right), 뒤쪽 절반은 하단(botPts: Right -> Left)
      const half = Math.floor(river.polygon.length / 2);
      const topPts = river.polygon.slice(0, half);
      const botPts = river.polygon.slice(half).reverse(); // botPts를 Left -> Right 순서로 통일

      const riverCenterY = area.centerY || (area.margin + area.height * 0.5);

      // 1. 오른쪽(East) 방향 연장
      while (topPts[topPts.length - 1].x < mapRight) {
        const lastIdx = topPts.length - 1;
        const curX = topPts[lastIdx].x;
        const nextX = Math.min(mapRight, curX + stepDist);

        const curCenterY = (topPts[lastIdx].y + botPts[lastIdx].y) * 0.5;
        const curOffset = curCenterY - riverCenterY;
        const delta = (Math.random() * 2 - 1) * 18;
        const nextOffset = Math.max(-75, Math.min(75, curOffset + delta));
        const nextY = riverCenterY + nextOffset;

        topPts.push({ x: nextX, y: nextY - riverWidth * 0.5 });
        botPts.push({ x: nextX, y: nextY + riverWidth * 0.5 });

        if (nextX >= mapRight) break;
      }

      // 2. 왼쪽(West) 방향 연장
      while (topPts[0].x > mapLeft) {
        const curX = topPts[0].x;
        const nextX = Math.max(mapLeft, curX - stepDist);

        const curCenterY = (topPts[0].y + botPts[0].y) * 0.5;
        const curOffset = curCenterY - riverCenterY;
        const delta = (Math.random() * 2 - 1) * 18;
        const nextOffset = Math.max(-75, Math.min(75, curOffset + delta));
        const nextY = riverCenterY + nextOffset;

        topPts.unshift({ x: nextX, y: nextY - riverWidth * 0.5 });
        botPts.unshift({ x: nextX, y: nextY + riverWidth * 0.5 });

        if (nextX <= mapLeft) break;
      }

      // botPts를 다시 역순으로 뒤집어 시계방향 폐곡선 폴리곤 재조립
      river.polygon = [...topPts, ...botPts.reverse()];
    }

    /**
     * 맵 확장 시 새로 확보된 영역을 포함하여 산 1~2개를 추가 배치한다.
     * - 기존 역(최소 85px 안전거리), 기존 산(최소 90px 안전거리), 강 지형과의 겹침을 엄격히 방지
     */
    spawnExpansionMountains() {
      const area = this.playArea;
      const count = Math.random() < 0.5 ? 1 : 2; // 매주 1~2개 추가
      const river = this.terrains.find(t => t.id === 'river_0');

      let spawnedCount = 0;

      for (let n = 0; n < count; n++) {
        for (let attempt = 0; attempt < 80; attempt++) {
          const rx = 75 + Math.random() * 55;  // 반지름 75~130
          const ry = 55 + Math.random() * 40;  // 반지름 55~95

          const minX = area.centerX - area.width * 0.48;
          const maxX = area.centerX + area.width * 0.48;
          const minY = area.centerY - area.height * 0.48;
          const maxY = area.centerY + area.height * 0.48;

          const cx = minX + Math.random() * (maxX - minX);
          const cy = minY + Math.random() * (maxY - minY);
          const center = { x: cx, y: cy };

          // 1. 강 지형과 너무 가까운지 확인 (강 중심선 기준 안전거리)
          const riverCenterY = area.centerY || (area.margin + area.height * 0.5);
          if (Math.abs(cy - riverCenterY) < ry + 65) {
            continue;
          }

          // 2. 기존 역들과 최소 안전거리 확인 (역 반지름 + 산 반지름 + 버퍼)
          let tooCloseToStation = false;
          for (const st of this.stations) {
            if (Geometry.dist(center, st.position) < Math.max(rx, ry) + 85) {
              tooCloseToStation = true;
              break;
            }
          }
          if (tooCloseToStation) continue;

          // 3. 기존 산들과 겹치는지 확인
          let overlapMountain = false;
          for (const t of this.terrains) {
            if (t.type !== 'MOUNTAIN' || !t.polygon) continue;
            let mCenter = { x: 0, y: 0 };
            for (const p of t.polygon) { mCenter.x += p.x; mCenter.y += p.y; }
            mCenter.x /= t.polygon.length;
            mCenter.y /= t.polygon.length;
            if (Geometry.dist(center, mCenter) < Math.max(rx, ry) + 90) {
              overlapMountain = true;
              break;
            }
          }
          if (overlapMountain) continue;

          // 4. 산 생성 및 강 폴리곤과의 정밀 충돌 검사
          const newMountain = this.generateMountain(center, rx, ry);
          if (river && river.polygon) {
            let hitsRiver = false;
            for (let i = 0; i < newMountain.polygon.length; i++) {
              const p1 = newMountain.polygon[i];
              const p2 = newMountain.polygon[(i + 1) % newMountain.polygon.length];
              if (Geometry.segmentIntersectsPolygon(p1, p2, river.polygon) ||
                  Geometry.pointInPolygon(p1, river.polygon)) {
                hitsRiver = true;
                break;
              }
            }
            if (hitsRiver) continue;
          }

          this.terrains.push(newMountain);
          spawnedCount++;
          break;
        }
      }
    }

    openWeeklyRewardModal(weekNum, options = {}) {
      if (this.isGameOver) return;
      this.cancelConnecting();
      this.isRewardModalOpen = true;
      this.isEasterEggReward = Boolean(options.isEasterEgg);

      const badge = document.getElementById('weeklyRewardBadge');
      if (badge) {
        badge.textContent = options.badgeText || `제 ${weekNum}주차 도시 보급`;
      }

      const desc = document.getElementById('weeklyRewardDesc');
      if (desc) {
        desc.textContent = options.descText || '도시 구역이 1/6 확장되었습니다. 추가할 자원을 1가지 선택하세요.';
      }

      const modal = document.getElementById('weeklyRewardModal');
      if (modal) modal.classList.remove('hidden');

      this.sfx.play('connect');
      this.refreshCursor();
    }

    /**
     * 3주차(21일) 맵 확장 영역 맨 우측 상단의 이스터에그 로고 영역 반환
     */
    getEasterEggRect() {
      if (!this.playArea || this.playArea.expansionWeek < this.easterEggUnlockWeek) {
        return null;
      }
      const unlockFactor = Math.pow(1 + CONFIG.simulation.mapExpansionRate, this.easterEggUnlockWeek);
      const unlockW = Math.round(CONFIG.playArea.width * unlockFactor);
      const unlockH = Math.round(CONFIG.playArea.height * unlockFactor);
      const maxX = this.playArea.centerX + unlockW * 0.5;
      const minY = this.playArea.centerY - unlockH * 0.5;

      const size = 58;
      const padding = 20;
      const x = maxX - size - padding;
      const y = minY + padding;
      return {
        x,
        y,
        size,
        cx: x + size * 0.5,
        cy: y + size * 0.5
      };
    }

    isPointInEasterEgg(worldPos) {
      const rect = this.getEasterEggRect();
      if (!rect || !worldPos) return false;
      const pad = 6;
      return (
        worldPos.x >= rect.x - pad &&
        worldPos.x <= rect.x + rect.size + pad &&
        worldPos.y >= rect.y - pad &&
        worldPos.y <= rect.y + rect.size + pad
      );
    }

    triggerEasterEggReward() {
      if (this.isGameOver || this.isRewardModalOpen) return;
      if (this.easterEggClaimed) {
        this.showToast('3주차 숨겨진 노드라인 로고 보급을 이미 수령했습니다.');
        this.sfx.play('click');
        return;
      }

      this.easterEggClaimed = true;
      this.isHoveringEasterEgg = false;
      this.logEvent('[이스터에그] 3주차 구역 우측 상단의 숨겨진 노드라인 로고 발견!');
      this.openWeeklyRewardModal(this.playArea.expansionWeek, {
        isEasterEgg: true,
        badgeText: '이스터에그 발견 · 특별 보급',
        descText: '3주차(21일) 맵 우측 상단의 숨겨진 노드라인 로고를 발견했습니다! 보급 자원을 1가지 선택하세요.'
      });
    }

    applyWeeklyReward(type) {
      if (!this.isRewardModalOpen) return;

      const trainCap = this.getTrainMaxCapacity();

      if (type === 'line') {
        this.availableLines += 1;
        this.availableTrains += 1;
        this.activeLineSlot = this.availableLines;
        this.lineSlotPage = Math.floor((this.availableLines - 1) / 10);
        this._renderedSlotCount = -1;
        this._renderedSlotPage = -1;
        const keyHint = this.getSlotShortcutDigit(this.availableLines);
        const pageHint = this.availableLines > 10 ? ' · ` / Tab 페이지 전환' : '';
        this.logEvent(`주간 보급 적용 — ${this.availableLines}호선 슬롯 및 열차 +1 추가`);
        this.showToast(`${this.availableLines}호선 추가 완료 (숫자 ${keyHint} 키 선택${pageHint})`);
      } else if (type === 'carriage') {
        // 열차 최대 정원은 20명(역 40명 : 열차 20명 = 2 : 1)으로 고정, 객차 추가 선택 시 운행 중인 모든 노선에 열차 1대씩 일괄 투입
        const validLines = this.lines.filter(l => l.stationIds.length >= 2);
        if (validLines.length > 0) {
          for (const line of validLines) {
            this.spawnTrainOnLine(line, false, true);
          }
          this.logEvent(`주간 보급 적용 — 운행 중인 모든 노선(${validLines.length}개)에 열차 +1씩 일괄 투입 (정원 ${trainCap}명)`);
          this.showToast(`모든 노선(${validLines.length}개)에 열차 +1씩 투입 완료! (정원 ${trainCap}명)`);
        } else {
          this.extraPendingTrains += 1;
          this.logEvent(`주간 보급 적용 — 예비 열차 +1 확보 (노선 개통 시 추가 투입 · 정원 ${trainCap}명)`);
          this.showToast(`예비 열차 +1 확보 (첫 노선 개통 시 자동 투입)`);
        }
      } else if (type === 'station') {
        const created = this.spawnNewStation('주간 보급 역 추가');
        if (!created) {
          this.showToast('배치 가능한 여유 공간을 찾지 못해 다리 +1로 대체 지급되었습니다.');
          this.availableBridges += 1;
        }
      } else if (type === 'bridge') {
        this.availableBridges += 1;
        this.logEvent(`주간 보급 적용 — 다리 +1 추가 (보유 다리 ${this.availableBridges}개)`);
        this.showToast(`다리 +1 추가 완료 (보유 ${this.availableBridges}개)`);
      } else if (type === 'tunnel') {
        this.availableTunnels += 1;
        this.logEvent(`주간 보급 적용 — 터널 +1 추가 (보유 터널 ${this.availableTunnels}개)`);
        this.showToast(`터널 +1 추가 완료 (보유 ${this.availableTunnels}개)`);
      }

      const modal = document.getElementById('weeklyRewardModal');
      if (modal) modal.classList.add('hidden');
      this.isRewardModalOpen = false;
      this.isEasterEggReward = false;

      this.sfx.play('click');
      this.updateHUD();
      this.refreshCursor();
    }

    spawnNewStation(reason) {
      const area = this.playArea;
      const step = CONFIG.grid.cellSizePx;
      const minX = area.centerX - area.width * 0.5 + 80;
      const maxX = area.centerX + area.width * 0.5 - 80;
      const minY = area.centerY - area.height * 0.5 + 80;
      const maxY = area.centerY + area.height * 0.5 - 80;

      const minCol = Math.ceil(minX / step);
      const maxCol = Math.floor(maxX / step);
      const minRow = Math.ceil(minY / step);
      const maxRow = Math.floor(maxY / step);
      if (maxCol < minCol || maxRow < minRow) return null;

      const shapes = [SHAPES.CIRCLE, SHAPES.TRIANGLE, SHAPES.SQUARE];
      const colors = CONFIG.colors.stationColors;

      for (let attempt = 0; attempt < 300; attempt++) {
        const minDist = attempt < 150 ? CONFIG.station.minDistance : (attempt < 240 ? 115 : 82);
        const col = minCol + Math.floor(Math.random() * (maxCol - minCol + 1));
        const row = minRow + Math.floor(Math.random() * (maxRow - minRow + 1));
        const pos = {
          x: col * step,
          y: row * step
        };

        let onTerrain = false;
        for (const t of this.terrains) {
          if (Geometry.pointInPolygon(pos, t.polygon)) {
            onTerrain = true;
            break;
          }
          if (t.type === 'MOUNTAIN' && t.polygon) {
            let mCenter = { x: 0, y: 0 };
            for (const p of t.polygon) { mCenter.x += p.x; mCenter.y += p.y; }
            mCenter.x /= t.polygon.length;
            mCenter.y /= t.polygon.length;
            if (Geometry.dist(pos, mCenter) < 85) {
              onTerrain = true;
              break;
            }
          }
        }
        if (onTerrain) continue;

        let tooClose = false;
        for (const s of this.stations) {
          if (Geometry.dist(pos, s.position) < minDist) {
            tooClose = true;
            break;
          }
        }
        if (tooClose) continue;

        const eggRect = this.getEasterEggRect();
        if (eggRect && Geometry.dist(pos, { x: eggRect.cx, y: eggRect.cy }) < eggRect.size + 32) {
          continue;
        }

        if (this.stations.length > 0) {
          let hasAccessibleConnection = false;
          for (const s of this.stations) {
            const check = this.checkSegmentTerrain(pos, s.position);
            if (check.bridgeCount <= CONFIG.simulation.maxRequiredInfrastructure &&
                check.tunnelCount <= CONFIG.simulation.maxRequiredInfrastructure) {
              hasAccessibleConnection = true;
              break;
            }
          }
          if (!hasAccessibleConnection) continue;
        }

        const stationNumber = this.stations.length + 1;
        const newStation = {
          id: `s_${String(stationNumber).padStart(3, '0')}`,
          name: `역 ${String(stationNumber).padStart(2, '0')}`,
          position: pos,
          shape: shapes[Math.floor(Math.random() * shapes.length)],
          color: colors[Math.floor(Math.random() * colors.length)],
          passengers: [],
          connectedLineIds: [],
          warningStage: 0
        };

        this.stations.push(newStation);
        const reasonTag = reason ? ` (${reason})` : '';
        this.logEvent(`신규 역 개통 — ${newStation.name}${reasonTag}`);
        this.showToast(`신규 역 개통: ${newStation.name}`);
        this.sfx.play('click');
        return newStation;
      }

      return null;
    }

    triggerGameOver(station) {
      if (this.isGameOver) return;
      this.isGameOver = true;
      this.isRewardModalOpen = false;
      this.cancelConnecting();
      this.sfx.play('gameover');

      const warnBanner = document.getElementById('warningBanner');
      if (warnBanner) warnBanner.classList.add('hidden');
      const rewardModal = document.getElementById('weeklyRewardModal');
      if (rewardModal) rewardModal.classList.add('hidden');

      const survivedDays = this.getCurrentDay();
      const finalScore = (this.totalArrivedPassengers * 10) + (survivedDays * 50) + (this.lines.length * 25);
      this.score = Math.max(this.score, finalScore);

      const modal = document.getElementById('gameOverModal');
      if (modal) {
        modal.classList.remove('hidden');
        document.getElementById('goTotalScore').textContent = this.score.toLocaleString();
        document.getElementById('goPassengers').textContent = `${this.totalArrivedPassengers.toLocaleString()}명`;
        document.getElementById('goDays').textContent = `${survivedDays}일`;
        document.getElementById('goLines').textContent = `${this.lines.length}개`;
        document.getElementById('gameOverReason').textContent =
          `${station.name} 대기 인원이 한도(${CONFIG.station.maxPassengers}명)에 도달해 운행이 중단되었습니다.`;
      }
      this.refreshCursor();
    }

    // ==========================================================================
    // 8. 적응형 명도 마우스 커서 (밝은 곳 검은색 / 어두운 곳 흰색)
    // ==========================================================================
    updateAdaptiveCursor(clientX, clientY) {
      if (this.isTouchDevice || this.platformMode === 'mobile') return;
      if (clientX < 0 || clientY < 0 || clientX >= window.innerWidth || clientY >= window.innerHeight) {
        return;
      }

      let r = 248, g = 246, b = 240;

      if (this.ctx && this.canvas.width > 0 && this.canvas.height > 0) {
        const px = Math.max(0, Math.min(this.canvas.width - 1, Math.floor(clientX)));
        const py = Math.max(0, Math.min(this.canvas.height - 1, Math.floor(clientY)));
        try {
          const data = this.ctx.getImageData(px, py, 1, 1).data;
          if (data && data.length >= 3) {
            r = data[0];
            g = data[1];
            b = data[2];
          }
        } catch (_) {
          // 로컬 캔버스 전용이나 안전 폴백 유지
        }
      }

      if (typeof document.elementsFromPoint === 'function') {
        const stack = document.elementsFromPoint(clientX, clientY);
        for (let i = stack.length - 1; i >= 0; i--) {
          const el = stack[i];
          if (!el || el === document.documentElement || el === document.body || el === this.canvas) continue;
          const tag = el.tagName ? el.tagName.toLowerCase() : '';
          if (tag === 'svg' || tag === 'path' || tag === 'circle' || tag === 'rect') continue;

          const style = window.getComputedStyle(el);
          const bg = Geometry.parseCssRgba(style.backgroundColor);
          if (bg && bg.a > 0.01) {
            const a = Math.max(0, Math.min(1, bg.a));
            r = r * (1 - a) + bg.r * a;
            g = g * (1 - a) + bg.g * a;
            b = b * (1 - a) + bg.b * a;
          }
        }
      }

      const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      const shouldBeWhite = luminance < CONFIG.cursor.luminanceThreshold;

      if (shouldBeWhite !== this.isCursorWhite) {
        this.isCursorWhite = shouldBeWhite;
        document.documentElement.style.setProperty(
          '--active-cursor',
          shouldBeWhite ? 'var(--cursor-white)' : 'var(--cursor-black)'
        );
      }
    }

    refreshCursor() {
      if (this.mouseScreenPos.x >= 0 && this.mouseScreenPos.y >= 0) {
        this.updateAdaptiveCursor(this.mouseScreenPos.x, this.mouseScreenPos.y);
      }
    }

    // ==========================================================================
    // 9. 렌더링 시스템 (Nordic Architectural Light)
    // ==========================================================================
    render() {
      const ctx = this.ctx;
      const width = this.canvas.width;
      const height = this.canvas.height;

      ctx.fillStyle = CONFIG.colors.paper;
      ctx.fillRect(0, 0, width, height);

      ctx.save();
      ctx.translate(width * 0.5, height * 0.5);
      ctx.scale(this.camera.zoom, this.camera.zoom);
      ctx.translate(-this.camera.x, -this.camera.y);

      this.renderGrid(ctx);
      this.renderTerrains(ctx);
      this.renderEasterEggLogo(ctx);
      this.renderLines(ctx);
      this.renderConnectionPreview(ctx);
      this.renderStations(ctx);
      this.renderTrains(ctx);
      this.renderLastConnectedStations(ctx);
      this.renderStationFocusPings(ctx);

      ctx.restore();

      // 화면 좌표계(1:1 픽셀) 오버레이: 화면 밖 미연결 역 방향 화살표 안내
      this.renderOffscreenStationIndicators(ctx);
    }

    renderGrid(ctx) {
      const area = this.playArea;
      const minorSpacing = CONFIG.grid.cellSizePx; // 16px 보조 모눈 (기존 64px 대비 선 간격 4배 촘촘)
      const majorSpacing = CONFIG.grid.majorCellSizePx || (minorSpacing * CONFIG.grid.majorStep); // 64px 주선
      const minX = area.centerX - area.width * 0.5;
      const maxX = area.centerX + area.width * 0.5;
      const minY = area.centerY - area.height * 0.5;
      const maxY = area.centerY + area.height * 0.5;

      // 1) 보조 모눈선 (16px 간격, 주선과 겹치지 않는 선만 그려 깔끔한 모눈종이 질감 유지)
      const minorAlpha = this.camera.zoom < 0.6
        ? Math.max(0.18, 0.52 * (this.camera.zoom / 0.6))
        : 0.52;
      ctx.strokeStyle = `rgba(226, 221, 211, ${minorAlpha.toFixed(2)})`;
      ctx.lineWidth = 0.75;
      ctx.beginPath();

      const startMinorX = Math.ceil(minX / minorSpacing) * minorSpacing;
      for (let x = startMinorX; x <= maxX; x += minorSpacing) {
        if (Math.abs(x % majorSpacing) > 0.001) {
          ctx.moveTo(x, minY);
          ctx.lineTo(x, maxY);
        }
      }
      const startMinorY = Math.ceil(minY / minorSpacing) * minorSpacing;
      for (let y = startMinorY; y <= maxY; y += minorSpacing) {
        if (Math.abs(y % majorSpacing) > 0.001) {
          ctx.moveTo(minX, y);
          ctx.lineTo(maxX, y);
        }
      }
      ctx.stroke();

      // 2) 주선 (64px 간격, 4×4 보조 모눈을 묶는 도면 기준선)
      ctx.strokeStyle = CONFIG.colors.grid;
      ctx.lineWidth = 1.15;
      ctx.beginPath();

      const startMajorX = Math.ceil(minX / majorSpacing) * majorSpacing;
      for (let x = startMajorX; x <= maxX; x += majorSpacing) {
        ctx.moveTo(x, minY);
        ctx.lineTo(x, maxY);
      }
      const startMajorY = Math.ceil(minY / majorSpacing) * majorSpacing;
      for (let y = startMajorY; y <= maxY; y += majorSpacing) {
        ctx.moveTo(minX, y);
        ctx.lineTo(maxX, y);
      }
      ctx.stroke();

      ctx.strokeStyle = '#D5CEC2';
      ctx.lineWidth = 2;
      ctx.strokeRect(minX, minY, area.width, area.height);
    }

    /**
     * 3주차(21일) 맵 확장 영역 맨 우측 상단에 숨겨진 노드라인 로고 이스터에그 렌더링
     */
    renderEasterEggLogo(ctx) {
      const rect = this.getEasterEggRect();
      if (!rect) return;

      const now = performance.now();
      const pulse = Math.sin(now * 0.005) * 3;
      const scale = (!this.easterEggClaimed && this.isHoveringEasterEgg) ? 1.08 : 1.0;

      ctx.save();
      ctx.translate(rect.cx, rect.cy);
      ctx.scale(scale, scale);

      if (this.easterEggClaimed) {
        ctx.globalAlpha = 0.45;
      }

      // 미수령 상태 은은한 안내 링 (호버 시 더욱 또렷)
      if (!this.easterEggClaimed) {
        ctx.save();
        ctx.strokeStyle = this.isHoveringEasterEgg ? '#15529E' : 'rgba(21, 82, 158, 0.38)';
        ctx.lineWidth = this.isHoveringEasterEgg ? 2.6 : 1.8;
        ctx.setLineDash([6, 4]);
        const ringPad = 7 + pulse * 0.5;
        ctx.beginPath();
        if (typeof ctx.roundRect === 'function') {
          ctx.roundRect(
            -rect.size * 0.5 - ringPad,
            -rect.size * 0.5 - ringPad,
            rect.size + ringPad * 2,
            rect.size + ringPad * 2,
            14
          );
        } else {
          ctx.rect(
            -rect.size * 0.5 - ringPad,
            -rect.size * 0.5 - ringPad,
            rect.size + ringPad * 2,
            rect.size + ringPad * 2
          );
        }
        ctx.stroke();
        ctx.restore();
      }

      // 로고 카드 그림자 및 배경
      ctx.save();
      ctx.shadowColor = this.isHoveringEasterEgg ? 'rgba(21, 82, 158, 0.28)' : 'rgba(24, 28, 32, 0.14)';
      ctx.shadowBlur = this.isHoveringEasterEgg ? 14 : 8;
      ctx.shadowOffsetY = 3;
      ctx.fillStyle = '#F8F6F0';
      ctx.beginPath();
      if (typeof ctx.roundRect === 'function') {
        ctx.roundRect(-rect.size * 0.5, -rect.size * 0.5, rect.size, rect.size, 11);
      } else {
        ctx.rect(-rect.size * 0.5, -rect.size * 0.5, rect.size, rect.size);
      }
      ctx.fill();
      ctx.restore();

      // 노드라인 공식 2-B 로고 이미지 클리핑 렌더링
      ctx.save();
      ctx.beginPath();
      if (typeof ctx.roundRect === 'function') {
        ctx.roundRect(-rect.size * 0.5, -rect.size * 0.5, rect.size, rect.size, 11);
      } else {
        ctx.rect(-rect.size * 0.5, -rect.size * 0.5, rect.size, rect.size);
      }
      ctx.clip();

      if (this.easterEggLogoImg && this.easterEggLogoImg.complete && this.easterEggLogoImg.naturalWidth > 0) {
        ctx.drawImage(this.easterEggLogoImg, -rect.size * 0.5, -rect.size * 0.5, rect.size, rect.size);
      } else {
        // 이미지 로딩 전 폴백 심볼
        ctx.fillStyle = '#15529E';
        ctx.beginPath();
        ctx.arc(-10, 0, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#D84315';
        ctx.beginPath();
        ctx.moveTo(12, -10);
        ctx.lineTo(22, 8);
        ctx.lineTo(2, 8);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      // 테두리 프레임
      ctx.strokeStyle = this.isHoveringEasterEgg ? '#15529E' : '#1E293B';
      ctx.lineWidth = this.isHoveringEasterEgg ? 2.6 : 1.8;
      ctx.beginPath();
      if (typeof ctx.roundRect === 'function') {
        ctx.roundRect(-rect.size * 0.5, -rect.size * 0.5, rect.size, rect.size, 11);
      } else {
        ctx.rect(-rect.size * 0.5, -rect.size * 0.5, rect.size, rect.size);
      }
      ctx.stroke();

      // 수령 완료 시 우하단 체크 뱃지
      if (this.easterEggClaimed) {
        ctx.globalAlpha = 0.9;
        ctx.fillStyle = '#2E7D32';
        ctx.beginPath();
        ctx.arc(rect.size * 0.5 - 6, rect.size * 0.5 - 6, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(rect.size * 0.5 - 10, rect.size * 0.5 - 6);
        ctx.lineTo(rect.size * 0.5 - 7, rect.size * 0.5 - 3);
        ctx.lineTo(rect.size * 0.5 - 2, rect.size * 0.5 - 9);
        ctx.stroke();
      }

      ctx.restore();

      // 호버 시 안내 툴팁 (로고 왼쪽 하단으로 잘리지 않게 표시)
      if (this.isHoveringEasterEgg) {
        const label = this.easterEggClaimed
          ? '노드라인 이스터에그 (수령 완료)'
          : '숨겨진 노드라인 로고 · 클릭하여 특별 보급';
        ctx.save();
        ctx.font = `700 11.5px ${this.canvasFontFamily}`;
        const tw = ctx.measureText(label).width;
        const bw = tw + 18;
        const bh = 24;
        const bx = rect.x + rect.size - bw;
        const by = rect.y + rect.size + 10;

        ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
        ctx.strokeStyle = this.easterEggClaimed ? '#94A3B8' : '#15529E';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        if (typeof ctx.roundRect === 'function') {
          ctx.roundRect(bx, by, bw, bh, 6);
        } else {
          ctx.rect(bx, by, bw, bh);
        }
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = this.easterEggClaimed ? '#475569' : '#15529E';
        ctx.textAlign = 'center';
        ctx.fillText(label, bx + bw * 0.5, by + 16);
        ctx.restore();
      }
    }

    renderTerrains(ctx) {
      for (const t of this.terrains) {
        ctx.beginPath();
        ctx.moveTo(t.polygon[0].x, t.polygon[0].y);
        for (let i = 1; i < t.polygon.length; i++) {
          ctx.lineTo(t.polygon[i].x, t.polygon[i].y);
        }
        ctx.closePath();

        if (t.type === 'RIVER') {
          ctx.fillStyle = CONFIG.colors.river;
          ctx.fill();
          ctx.strokeStyle = CONFIG.colors.riverBank;
          ctx.lineWidth = 2.2;
          ctx.stroke();
        } else if (t.type === 'MOUNTAIN') {
          ctx.fillStyle = CONFIG.colors.mountain;
          ctx.fill();
          ctx.strokeStyle = CONFIG.colors.mountainStroke;
          ctx.lineWidth = 2.0;
          ctx.stroke();
        }
      }
    }

    renderLines(ctx) {
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      for (const seg of this.getRenderedLineSegments()) {
        ctx.strokeStyle = seg.line.color;
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(seg.p1.x, seg.p1.y);
        ctx.lineTo(seg.p2.x, seg.p2.y);
        ctx.stroke();
      }

      // 다리 마커
      for (const b of this.bridges) {
        ctx.fillStyle = '#FFFFFF';
        ctx.strokeStyle = '#15529E';
        ctx.lineWidth = 2;
        ctx.fillRect(b.pos.x - 10, b.pos.y - 6, 20, 12);
        ctx.strokeRect(b.pos.x - 10, b.pos.y - 6, 20, 12);
        ctx.beginPath();
        ctx.moveTo(b.pos.x - 10, b.pos.y);
        ctx.lineTo(b.pos.x + 10, b.pos.y);
        ctx.stroke();
      }

      // 터널 아치 마커
      for (const tu of this.tunnels) {
        ctx.fillStyle = '#FFFFFF';
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(tu.pos.x, tu.pos.y, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#334155';
        ctx.beginPath();
        ctx.arc(tu.pos.x, tu.pos.y + 2, 5.2, Math.PI, 0, false);
        ctx.lineTo(tu.pos.x + 5.2, tu.pos.y + 5);
        ctx.lineTo(tu.pos.x - 5.2, tu.pos.y + 5);
        ctx.closePath();
        ctx.fill();
      }
    }

    renderConnectionPreview(ctx) {
      if (this.isDeleteMode && this.hoveredDeleteSegment) {
        const hit = this.hoveredDeleteSegment;
        const liveLine = this.lines.find(l => l.id === hit.line.id);
        if (!liveLine) {
          this.hoveredDeleteSegment = null;
          return;
        }
        const plan = this.computeSegmentDeletionPlan(liveLine, hit.segIdx);
        if (plan) {
          const affectedSet = new Set(plan.affectedSegIndices);
          const allSegs = this.getRenderedLineSegments().filter(
            s => s.line.id === hit.line.id && affectedSet.has(s.segIdx)
          );

          ctx.save();
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';

          // 삭제 예정 구간 붉은 글로우 + 점선 강조
          for (const s of allSegs) {
            ctx.strokeStyle = 'rgba(220, 38, 38, 0.28)';
            ctx.lineWidth = 14;
            ctx.setLineDash([]);
            ctx.beginPath();
            ctx.moveTo(s.p1.x, s.p1.y);
            ctx.lineTo(s.p2.x, s.p2.y);
            ctx.stroke();

            ctx.strokeStyle = '#DC2626';
            ctx.lineWidth = 6.5;
            ctx.setLineDash([8, 6]);
            ctx.beginPath();
            ctx.moveTo(s.p1.x, s.p1.y);
            ctx.lineTo(s.p2.x, s.p2.y);
            ctx.stroke();
          }

          // 분리될 역들 강조 링
          ctx.setLineDash([4, 4]);
          ctx.strokeStyle = 'rgba(220, 38, 38, 0.85)';
          ctx.lineWidth = 2.4;
          for (const stId of plan.removedStationIds) {
            const st = this.stations.find(item => item.id === stId);
            if (!st) continue;
            ctx.beginPath();
            ctx.arc(st.position.x, st.position.y, CONFIG.station.radius + 7, 0, Math.PI * 2);
            ctx.stroke();
          }
          ctx.setLineDash([]);

          // 삭제 안내 툴팁 (커서/투영점 상단)
          let label;
          if (plan.deletesWholeLine) {
            label = `클릭: ${hit.line.name} 전체 철거`;
          } else if (plan.opensLoop) {
            label = `클릭: ${hit.line.name} 이 구간 해제 (순환 해제)`;
          } else if (plan.affectedSegIndices.length === 1) {
            label = `클릭: ${hit.line.name} 끝 구간 삭제`;
          } else {
            label = `클릭: ${hit.line.name} 구간 ${plan.affectedSegIndices.length}개 삭제 (종점까지)`;
          }

          const tipPos = hit.proj || this.mouseWorldPos;
          ctx.font = `700 11.5px ${this.canvasFontFamily}`;
          const tw = ctx.measureText(label).width;
          const bw = tw + 16;
          const bh = 22;
          const bx = tipPos.x - bw * 0.5;
          const by = tipPos.y - 34;

          ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
          ctx.strokeStyle = '#DC2626';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          if (typeof ctx.roundRect === 'function') {
            ctx.roundRect(bx, by, bw, bh, 6);
          } else {
            ctx.rect(bx, by, bw, bh);
          }
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = '#B91C1C';
          ctx.textAlign = 'center';
          ctx.fillText(label, tipPos.x, by + 15);
          ctx.restore();
        }
        return;
      }

      if (!this.connectingFromStation) return;

      const p1 = this.connectingFromStation.position;
      let p2 = this.mouseWorldPos;
      let targetStation = null;

      if (this.hoveredStation && this.hoveredStation.id !== this.connectingFromStation.id) {
        p2 = this.hoveredStation.position;
        targetStation = this.hoveredStation;
      }

      const plan = this.resolveConnectionPlan(this.connectingFromStation, targetStation);
      const terrainCheck = this.checkSegmentTerrain(p1, p2);
      const distMeters = Math.round((Geometry.dist(p1, p2) / (CONFIG.grid.majorCellSizePx || 64)) * 10) / 10;

      let blocked = !plan.ok;
      let statusLabel = plan.ok ? `${plan.lineName} 연결 · ${distMeters}m` : plan.reason;
      const costLabels = [];

      if (terrainCheck.bridgeCount > this.availableBridges) {
        blocked = true;
        statusLabel = `다리 부족 (${this.availableBridges}/${terrainCheck.bridgeCount})`;
      } else if (terrainCheck.tunnelCount > this.availableTunnels) {
        blocked = true;
        statusLabel = `터널 부족 (${this.availableTunnels}/${terrainCheck.tunnelCount})`;
      } else if (plan.ok) {
        if (terrainCheck.bridgeCount > 0) costLabels.push(`다리 ${terrainCheck.bridgeCount}`);
        if (terrainCheck.tunnelCount > 0) costLabels.push(`터널 ${terrainCheck.tunnelCount}`);
        if (costLabels.length > 0) {
          statusLabel = `${plan.lineName} 연결 · ${distMeters}m (${costLabels.join(' · ')} 사용)`;
        } else if (plan.mode === 'CLOSE_LOOP') {
          statusLabel = `${plan.lineName} 순환선 완성 · ${distMeters}m`;
        } else if (plan.branchedFromCircular) {
          statusLabel = `${plan.lineName} 분기 · ${distMeters}m (${plan.branchedFromCircular} 유지)`;
        }
      }

      const previewColor = blocked ? '#C92A2A' : plan.color;

      ctx.strokeStyle = previewColor;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(p1.x, p1.y, 28, 0, Math.PI * 2);
      ctx.stroke();

      if (targetStation) {
        ctx.strokeStyle = blocked ? 'rgba(201, 42, 42, 0.22)' : 'rgba(21, 82, 158, 0.18)';
        ctx.lineWidth = 12;
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();

        ctx.strokeStyle = previewColor;
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();

        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(p2.x, p2.y, 31, 0, Math.PI * 2);
        ctx.stroke();

        ctx.font = `700 12px ${this.canvasFontFamily}`;
        ctx.fillStyle = previewColor;
        ctx.textAlign = 'center';
        ctx.fillText(statusLabel, p2.x, p2.y - 38);
      } else {
        ctx.setLineDash([8, 6]);
        ctx.strokeStyle = previewColor;
        ctx.lineWidth = 4.5;
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = previewColor;
        ctx.beginPath();
        ctx.arc(p2.x, p2.y, 5.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = previewColor;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(p2.x, p2.y, 13, 0, Math.PI * 2);
        ctx.stroke();

        ctx.font = `700 12px ${this.canvasFontFamily}`;
        ctx.fillStyle = previewColor;
        ctx.textAlign = 'left';
        ctx.fillText(statusLabel, p2.x + 18, p2.y - 6);
      }
    }

    renderStations(ctx) {
      for (const st of this.stations) {
        const pos = st.position;
        let size = CONFIG.station.radius;
        let outlineColor = CONFIG.colors.stationOutline;
        let outlineWidth = 3.5;

        if (this.hoveredStation && this.hoveredStation.id === st.id) {
          size = 22.5;
          outlineWidth = 4;
          ctx.strokeStyle = 'rgba(21, 82, 158, 0.55)';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.arc(pos.x, pos.y, size + 7, 0, Math.PI * 2);
          ctx.stroke();
        }

        if ((this.selectedStation && this.selectedStation.id === st.id) ||
            (this.connectingFromStation && this.connectingFromStation.id === st.id)) {
          ctx.strokeStyle = '#15529E';
          ctx.lineWidth = 2.8;
          ctx.beginPath();
          ctx.arc(pos.x, pos.y, size + 9, 0, Math.PI * 2);
          ctx.stroke();
        }

        const count = st.passengers.length;
        const warnStage = this.getStationWarningStage(count);

        if (warnStage === 3) {
          outlineColor = '#C92A2A';
          outlineWidth = 5;
          ctx.strokeStyle = 'rgba(201, 42, 42, 0.35)';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(pos.x, pos.y, size + 6, 0, Math.PI * 2);
          ctx.stroke();
        } else if (warnStage === 2) {
          outlineColor = '#EA580C';
          outlineWidth = 4.8;
          ctx.strokeStyle = 'rgba(234, 88, 12, 0.3)';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(pos.x, pos.y, size + 5.5, 0, Math.PI * 2);
          ctx.stroke();
        } else if (warnStage === 1) {
          outlineColor = '#D97706';
          outlineWidth = 4.4;
        }

        ctx.fillStyle = st.color;
        ctx.strokeStyle = outlineColor;
        ctx.lineWidth = outlineWidth;

        if (st.shape === SHAPES.CIRCLE) {
          ctx.beginPath();
          ctx.arc(pos.x, pos.y, size, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = '#FFFFFF';
          ctx.beginPath();
          ctx.arc(pos.x, pos.y, 5, 0, Math.PI * 2);
          ctx.fill();
        } else if (st.shape === SHAPES.TRIANGLE) {
          ctx.beginPath();
          ctx.moveTo(pos.x, pos.y - size * 1.15);
          ctx.lineTo(pos.x + size, pos.y + size * 0.7);
          ctx.lineTo(pos.x - size, pos.y + size * 0.7);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = '#FFFFFF';
          ctx.beginPath();
          ctx.arc(pos.x, pos.y + size * 0.1, 4, 0, Math.PI * 2);
          ctx.fill();
        } else if (st.shape === SHAPES.SQUARE) {
          ctx.beginPath();
          ctx.rect(pos.x - size, pos.y - size, size * 2, size * 2);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = '#FFFFFF';
          ctx.beginPath();
          ctx.arc(pos.x, pos.y, 5, 0, Math.PI * 2);
          ctx.fill();
        }

        if (st.overflowTimer > 0) {
          const graceSec = CONFIG.station.overflowGraceSec || 1.0;
          const ratio = Math.min(1, st.overflowTimer / graceSec);
          ctx.save();
          ctx.strokeStyle = 'rgba(201, 42, 42, 0.25)';
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.arc(pos.x, pos.y, size + 10, 0, Math.PI * 2);
          ctx.stroke();

          ctx.strokeStyle = '#C92A2A';
          ctx.lineWidth = 5;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.arc(pos.x, pos.y, size + 10, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * ratio);
          ctx.stroke();
          ctx.restore();
        }

        if (count > 0) {
          let labelText = `${count}`;
          let labelColor = '#181C20';
          let borderCol = '#D2D8E0';

          if (count >= CONFIG.station.maxPassengers && (st.overflowTimer || 0) > 0) {
            const graceSec = CONFIG.station.overflowGraceSec || 1.0;
            const remain = Math.max(0, graceSec - st.overflowTimer);
            labelText = `${count} · 유예 ${remain.toFixed(1)}초`;
            labelColor = '#C92A2A';
            borderCol = '#EF4444';
          } else if (warnStage === 3) {
            labelText = `${count} · 3차 경고`;
            labelColor = '#C92A2A';
            borderCol = '#FCA5A5';
          } else if (warnStage === 2) {
            labelText = `${count} · 2차 경고`;
            labelColor = '#C2410C';
            borderCol = '#FDBA74';
          } else if (warnStage === 1) {
            labelText = `${count} · 1차 경고`;
            labelColor = '#B45309';
            borderCol = '#FCD34D';
          }

          ctx.font = `700 11.5px ${this.canvasFontFamily}`;
          const textWidth = ctx.measureText(labelText).width;
          const badgeW = textWidth + 12;
          const badgeH = 18;

          ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
          ctx.strokeStyle = borderCol;
          ctx.lineWidth = 1.2;
          ctx.fillRect(pos.x - badgeW * 0.5, pos.y - size - 23, badgeW, badgeH);
          ctx.strokeRect(pos.x - badgeW * 0.5, pos.y - size - 23, badgeW, badgeH);

          ctx.fillStyle = labelColor;
          ctx.textAlign = 'center';
          ctx.fillText(labelText, pos.x, pos.y - size - 10);
        }

        this.renderStationPassengers(ctx, st, pos);
      }
    }

    renderStationPassengers(ctx, station, pos) {
      const pCount = Math.min(station.passengers.length, CONFIG.station.maxPassengers);
      const iconSize = 4.2;
      const cols = 8;

      for (let i = 0; i < pCount; i++) {
        const p = station.passengers[i];
        const px = pos.x + (i % cols) * 9.5 - 33.25;
        const py = pos.y + Math.floor(i / cols) * 10 + 28;

        ctx.fillStyle = p.targetColor;
        ctx.strokeStyle = '#1E293B';
        ctx.lineWidth = 1;

        if (p.targetShape === SHAPES.CIRCLE) {
          ctx.beginPath();
          ctx.arc(px, py, iconSize, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        } else if (p.targetShape === SHAPES.TRIANGLE) {
          ctx.beginPath();
          ctx.moveTo(px, py - iconSize);
          ctx.lineTo(px + iconSize * 0.866, py + iconSize * 0.5);
          ctx.lineTo(px - iconSize * 0.866, py + iconSize * 0.5);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        } else if (p.targetShape === SHAPES.SQUARE) {
          ctx.beginPath();
          ctx.rect(px - iconSize, py - iconSize, iconSize * 2, iconSize * 2);
          ctx.fill();
          ctx.stroke();
        }
      }
    }

    renderTrains(ctx) {
      const cap = this.getTrainMaxCapacity(); // 정원 20명 (역 40명 : 열차 20명 = 2 : 1)
      for (const train of this.trains) {
        const line = this.lines.find(l => l.id === train.lineId);
        if (!line || line.stationIds.length < 2) continue;

        const pos = this.getTrainWorldPosition(train, line);
        if (!pos) continue;

        const trainW = 30;
        const trainH = 15;

        ctx.fillStyle = '#FFFFFF';
        ctx.strokeStyle = '#1F2937';
        ctx.lineWidth = 1.5;
        ctx.fillRect(pos.x - trainW * 0.5, pos.y - trainH * 0.5, trainW, trainH);
        ctx.strokeRect(pos.x - trainW * 0.5, pos.y - trainH * 0.5, trainW, trainH);

        ctx.fillStyle = line.color;
        ctx.fillRect(pos.x - trainW * 0.5, pos.y - trainH * 0.5, trainW, 4);

        if (train.passengers.length > 0) {
          ctx.font = `700 9.5px ${this.canvasMonoFontFamily}`;
          ctx.fillStyle = '#181C20';
          ctx.textAlign = 'center';
          ctx.fillText(`${train.passengers.length}/${cap}`, pos.x, pos.y + 4.5);
        }
      }
    }

    /**
     * 노선별 가장 마지막으로 이은 역 조회
     */
    getLineLastStation(line) {
      if (!line || !line.stationIds || line.stationIds.length === 0) return null;
      let targetId = line.lastConnectedStationId;
      if (!targetId || !line.stationIds.includes(targetId)) {
        targetId = line.stationIds[line.stationIds.length - 1];
      }
      return this.stations.find(s => s.id === targetId) || null;
    }

    /**
     * 노선별 첫 역(시점 / 순환선 연결 대상 역) 조회
     */
    getLineFirstStation(line) {
      if (!line || !line.stationIds || line.stationIds.length === 0) return null;
      let targetId = line.stationIds[0];
      if (!line.isCircular && line.stationIds.length >= 2 && line.lastConnectedStationId === targetId) {
        targetId = line.stationIds[line.stationIds.length - 1];
      }
      return this.stations.find(s => s.id === targetId) || null;
    }

    /**
     * 좌측 종점(W) / 시작점(E) 도구 버튼 활성 상태 동기화
     */
    syncEndpointToolButtons() {
      const btnLast = document.getElementById('btnToolLastStation');
      if (btnLast) btnLast.classList.toggle('active', this.showLastStationMarkers);
      const btnFirst = document.getElementById('btnToolFirstStation');
      if (btnFirst) btnFirst.classList.toggle('active', this.showFirstStationMarkers);
    }

    /**
     * Q+(숫자) / E+(숫자) 조합: 해당 호선의 시작점(Q) 또는 종점(E)을 1초간 3배 강도로 강조
     */
    triggerEndpointBurst(kind, slotNum) {
      if (slotNum < 1) return;
      const line = this.getLineBySlot(slotNum);
      const isLast = kind === 'last';
      const kindLabel = isLast ? '종점' : '시작점';
      const keyLabel = isLast ? 'E' : 'Q';

      if (!line) {
        this.showToast(`${slotNum}호선은 아직 개통되지 않았습니다.`);
        this.sfx.play('warn');
        return;
      }

      const now = performance.now();
      // 같은 호선·종류의 진행 중인 버스트는 갱신(리셋)
      this.endpointPingBursts = this.endpointPingBursts.filter(
        b => !(b.slot === slotNum && b.kind === kind) && (now - b.startTime < b.duration)
      );
      this.endpointPingBursts.push({
        slot: slotNum,
        kind,
        startTime: now,
        duration: 1000 // 1초간 3배 강조
      });

      this.sfx.play('click');

      const targetSt = isLast ? this.getLineLastStation(line) : this.getLineFirstStation(line);
      const stName = targetSt ? targetSt.name : '';
      this.showToast(`${line.name} ${kindLabel} 3배 강조${stName ? ` (${stName})` : ''}`);
      this.logEvent(`[${keyLabel}+${slotNum}] ${line.name} ${kindLabel} 강조${stName ? ` (${stName})` : ''}`);
    }

    /**
     * E 키 단축키: 노선별 종점(마지막 연결 역) 전체 표시 토글
     */
    toggleLastStationHighlight() {
      if (this.lines.length === 0) {
        this.showToast('개통된 노선이 없습니다. 먼저 노선을 개통하세요.');
        this.sfx.play('warn');
        return;
      }

      this.showLastStationMarkers = !this.showLastStationMarkers;
      this.syncEndpointToolButtons();
      this.sfx.play('click');

      if (this.showLastStationMarkers) {
        const summaries = this.lines.map(l => {
          const st = this.getLineLastStation(l);
          return st ? `${l.name}: ${st.name}` : null;
        }).filter(Boolean);

        this.showToast('노선별 종점 표시 켜짐 (E+숫자: 해당 호선 1초 3배 강조 · E: 끄기)');
        this.logEvent(`[E] 노선별 종점: ${summaries.join(' · ')}`);
      } else {
        this.showToast('노선별 종점 표시 해제');
      }
    }

    /**
     * Q 키 단축키: 노선별 시작점(첫 역) 전체 표시 토글
     */
    toggleFirstStationHighlight() {
      if (this.lines.length === 0) {
        this.showToast('개통된 노선이 없습니다. 먼저 노선을 개통하세요.');
        this.sfx.play('warn');
        return;
      }

      this.showFirstStationMarkers = !this.showFirstStationMarkers;
      this.syncEndpointToolButtons();
      this.sfx.play('click');

      if (this.showFirstStationMarkers) {
        const summaries = this.lines.map(l => {
          const st = this.getLineFirstStation(l);
          return st ? `${l.name}: ${st.name}` : null;
        }).filter(Boolean);

        this.showToast('노선별 시작점 표시 켜짐 (Q+숫자: 해당 호선 1초 3배 강조 · Q: 끄기)');
        this.logEvent(`[Q] 노선별 시작점: ${summaries.join(' · ')}`);
      } else {
        this.showToast('노선별 시작점 표시 해제');
      }
    }

    /**
     * 캔버스 위 노선별 시작점(Q) 및 종점(E) 기본 하이라이트 + Q/E+숫자 1초 3배 강조 렌더링
     */
    renderLastConnectedStations(ctx) {
      const now = performance.now();
      this.endpointPingBursts = this.endpointPingBursts.filter(b => now - b.startTime < b.duration);

      const hasBase = this.showLastStationMarkers || this.showFirstStationMarkers;
      const hasBursts = this.endpointPingBursts.length > 0;
      if ((!hasBase && !hasBursts) || this.lines.length === 0) return;

      const pulse = Math.sin(now * 0.006) * 3.5;

      // 1) 일반 W / E 표시 (원래 1배 강도 그대로)
      if (hasBase) {
        const stationMap = new Map();

        for (const line of this.lines) {
          if (!line.stationIds || line.stationIds.length === 0) continue;

          if (this.showLastStationMarkers) {
            const lastSt = this.getLineLastStation(line);
            if (lastSt) {
              if (!stationMap.has(lastSt.id)) stationMap.set(lastSt.id, []);
              stationMap.get(lastSt.id).push({ line, station: lastSt, kind: 'last' });
            }
          }

          if (this.showFirstStationMarkers) {
            const firstSt = this.getLineFirstStation(line);
            if (firstSt) {
              if (!stationMap.has(firstSt.id)) stationMap.set(firstSt.id, []);
              stationMap.get(firstSt.id).push({ line, station: firstSt, kind: 'first' });
            }
          }
        }

        for (const [, items] of stationMap.entries()) {
          const st = items[0].station;
          const pos = st.position;

          for (let i = 0; i < items.length; i++) {
            const item = items[i];
            const ringRadius = CONFIG.station.radius + 9 + i * 5 + pulse;
            ctx.save();
            ctx.strokeStyle = item.line.color;
            ctx.lineWidth = 2.4;
            if (item.kind === 'first') {
              ctx.setLineDash([6, 4]);
            }
            ctx.beginPath();
            ctx.arc(pos.x, pos.y, ringRadius, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          }

          const badgeStartY = pos.y - CONFIG.station.radius - 24;
          items.forEach((item, idx) => {
            const badgeText = item.kind === 'first'
              ? (item.line.isCircular ? `${item.line.name} 첫 역 (순환)` : `${item.line.name} 첫 역`)
              : (item.line.isCircular ? `${item.line.name} (순환)` : `${item.line.name} 마지막 역`);

            ctx.font = `700 11px ${this.canvasFontFamily}`;
            const textWidth = ctx.measureText(badgeText).width;
            const badgeW = textWidth + 24;
            const badgeH = 20;
            const badgeX = pos.x;
            const badgeY = badgeStartY - idx * 23;

            ctx.save();
            ctx.shadowColor = 'rgba(0, 0, 0, 0.14)';
            ctx.shadowBlur = 6;
            ctx.shadowOffsetY = 2;

            ctx.fillStyle = '#FFFFFF';
            ctx.strokeStyle = item.line.color;
            ctx.lineWidth = 2;
            ctx.beginPath();
            if (typeof ctx.roundRect === 'function') {
              ctx.roundRect(badgeX - badgeW * 0.5, badgeY - badgeH * 0.5, badgeW, badgeH, 5);
            } else {
              ctx.rect(badgeX - badgeW * 0.5, badgeY - badgeH * 0.5, badgeW, badgeH);
            }
            ctx.fill();
            ctx.stroke();
            ctx.restore();

            ctx.fillStyle = item.line.color;
            ctx.beginPath();
            ctx.arc(badgeX - badgeW * 0.5 + 9.5, badgeY, 3.5, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = '#1C2024';
            ctx.textAlign = 'left';
            ctx.fillText(badgeText, badgeX - badgeW * 0.5 + 18, badgeY + 3.8);
          });
        }
      }

      // 2) W/E + 숫자 키 1초간 3배 강조 버스트 (일반 W/E의 3배 크기·두께·파동)
      for (const burst of this.endpointPingBursts) {
        const line = this.getLineBySlot(burst.slot);
        if (!line || !line.stationIds || line.stationIds.length === 0) continue;
        const st = burst.kind === 'last' ? this.getLineLastStation(line) : this.getLineFirstStation(line);
        if (!st) continue;

        const pos = st.position;
        const progress = Math.min(1, (now - burst.startTime) / burst.duration); // 0 -> 1 (1초)
        const fade = progress > 0.78 ? Math.max(0, (1 - progress) / 0.22) : 1; // 마지막 0.22초 부드러운 페이드
        const strongPulse = Math.sin(now * 0.018) * 10.5; // 일반 pulse(3.5)의 3배

        ctx.save();
        ctx.globalAlpha = fade;

        // (a) 3배 반경의 선명한 원형 오라 글로우
        ctx.save();
        ctx.fillStyle = line.color;
        ctx.globalAlpha = fade * 0.22;
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, CONFIG.station.radius + 45 + strongPulse * 0.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // (b) 바깥으로 퍼지는 이중 충격파 파동 링 (최대 반경 ~110px)
        for (let wave = 0; wave < 2; wave++) {
          const wt = (progress * 1.6 + wave * 0.5) % 1;
          const waveR = CONFIG.station.radius + 16 + wt * 88;
          ctx.save();
          ctx.strokeStyle = line.color;
          ctx.lineWidth = 4.5 * (1 - wt * 0.5);
          ctx.globalAlpha = fade * (1 - wt) * 0.85;
          if (burst.kind === 'first') {
            ctx.setLineDash([14, 8]);
          }
          ctx.beginPath();
          ctx.arc(pos.x, pos.y, waveR, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

        // (c) 메인 3배 굵기(7.2px)·3배 반경 오프셋(+27px) 펄싱 링
        const mainRadius = CONFIG.station.radius + 27 + strongPulse;
        ctx.save();
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 10.5;
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, mainRadius, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = line.color;
        ctx.lineWidth = 7.2; // 일반 2.4px의 정확히 3배
        if (burst.kind === 'first') {
          ctx.setLineDash([14, 8]);
        }
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, mainRadius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        // (d) 4방향 조준 마커 (도면 포인터 느낌으로 역 위치 즉시 포착)
        const tickInner = mainRadius + 8;
        const tickOuter = mainRadius + 22;
        ctx.save();
        ctx.strokeStyle = line.color;
        ctx.lineWidth = 4.2;
        ctx.lineCap = 'round';
        for (let a = 0; a < 4; a++) {
          const rad = a * Math.PI * 0.5;
          ctx.beginPath();
          ctx.moveTo(pos.x + Math.cos(rad) * tickInner, pos.y + Math.sin(rad) * tickInner);
          ctx.lineTo(pos.x + Math.cos(rad) * tickOuter, pos.y + Math.sin(rad) * tickOuter);
          ctx.stroke();
        }
        ctx.restore();

        // (e) 상단 대형 강조 배지 (컬러 채움 + 흰색 굵은 테두리)
        const badgeText = burst.kind === 'first'
          ? (line.isCircular ? `${line.name} 시작점 (순환)` : `${line.name} 시작점`)
          : (line.isCircular ? `${line.name} 종점 (순환)` : `${line.name} 종점`);

        ctx.font = `800 15px ${this.canvasFontFamily}`;
        const textWidth = ctx.measureText(badgeText).width;
        const badgeW = textWidth + 34;
        const badgeH = 30;
        const badgeX = pos.x;
        const badgeY = pos.y - mainRadius - 28;

        ctx.save();
        ctx.shadowColor = 'rgba(0, 0, 0, 0.28)';
        ctx.shadowBlur = 12;
        ctx.shadowOffsetY = 3;

        ctx.fillStyle = line.color;
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 3;
        ctx.beginPath();
        if (typeof ctx.roundRect === 'function') {
          ctx.roundRect(badgeX - badgeW * 0.5, badgeY - badgeH * 0.5, badgeW, badgeH, 8);
        } else {
          ctx.rect(badgeX - badgeW * 0.5, badgeY - badgeH * 0.5, badgeW, badgeH);
        }
        ctx.fill();
        ctx.stroke();
        ctx.restore();

        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(badgeX - badgeW * 0.5 + 13, badgeY, 4.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#FFFFFF';
        ctx.textAlign = 'left';
        ctx.fillText(badgeText, badgeX - badgeW * 0.5 + 23, badgeY + 5.2);

        ctx.restore();
      }
    }

    renderStationFocusPings(ctx) {
      if (!this.stationFocusPings || this.stationFocusPings.length === 0) return;
      const now = performance.now();
      this.stationFocusPings = this.stationFocusPings.filter(p => now - p.startTime < p.duration);

      for (const ping of this.stationFocusPings) {
        const st = this.stations.find(s => s.id === ping.stationId);
        if (!st) continue;

        const progress = Math.min(1, (now - ping.startTime) / ping.duration);
        const fade = progress > 0.72 ? (1 - progress) / 0.28 : 1;
        const pos = st.position;
        const color = ping.color || '#DC2626';

        ctx.save();

        // 이중 확산 파동 링
        for (let k = 0; k < 2; k++) {
          const waveP = (progress * 2.2 + k * 0.5) % 1;
          const waveR = CONFIG.station.radius + 10 + waveP * 54;
          const waveAlpha = (1 - waveP) * 0.65 * fade;
          ctx.strokeStyle = color;
          ctx.globalAlpha = waveAlpha;
          ctx.lineWidth = 3.2 * (1 - waveP * 0.45);
          ctx.beginPath();
          ctx.arc(pos.x, pos.y, waveR, 0, Math.PI * 2);
          ctx.stroke();
        }

        // 4방향 포커스 조준선
        const tickIn = CONFIG.station.radius + 14;
        const tickOut = CONFIG.station.radius + 26;
        ctx.globalAlpha = 0.9 * fade;
        ctx.strokeStyle = color;
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        for (let a = 0; a < 4; a++) {
          const rad = a * Math.PI * 0.5;
          ctx.beginPath();
          ctx.moveTo(pos.x + Math.cos(rad) * tickIn, pos.y + Math.sin(rad) * tickIn);
          ctx.lineTo(pos.x + Math.cos(rad) * tickOut, pos.y + Math.sin(rad) * tickOut);
          ctx.stroke();
        }

        ctx.restore();
      }
    }

    worldToScreen(wx, wy) {
      const cx = this.canvas.width * 0.5;
      const cy = this.canvas.height * 0.5;
      return {
        x: (wx - this.camera.x) * this.camera.zoom + cx,
        y: (wy - this.camera.y) * this.camera.zoom + cy
      };
    }

    findOffscreenIndicatorAt(sx, sy) {
      if (!this.offscreenIndicators || this.offscreenIndicators.length === 0) return null;
      for (let i = this.offscreenIndicators.length - 1; i >= 0; i--) {
        const ind = this.offscreenIndicators[i];
        const hitR = ind.radius + 7;
        const dx = sx - ind.x;
        const dy = sy - ind.y;
        if (dx * dx + dy * dy <= hitR * hitR) {
          return ind;
        }
      }
      return null;
    }

    renderOffscreenStationIndicators(ctx) {
      this.offscreenIndicators = [];
      if (!this.hasGameStarted || this.isLobbyOpen || this.isGameOver || this.isControlsGuideOpen || this.isRewardModalOpen) {
        this.hoveredOffscreenIndicatorId = null;
        return;
      }

      const width = this.canvas.width;
      const height = this.canvas.height;
      if (width < 260 || height < 220) return;

      // 미연결(고립) 역 중 현재 뷰포트 바깥에 위치한 역 수집 (대기 승객 많은 순 우선)
      const candidates = [];
      for (const st of this.stations) {
        if (st.connectedLineIds && st.connectedLineIds.length > 0) continue;
        const scr = this.worldToScreen(st.position.x, st.position.y);
        const isOffscreen = scr.x < 24 || scr.x > width - 24 || scr.y < 54 || scr.y > height - 54;
        if (!isOffscreen) continue;
        candidates.push({ station: st, scr });
      }

      if (candidates.length === 0) {
        this.hoveredOffscreenIndicatorId = null;
        return;
      }

      candidates.sort((a, b) => b.station.passengers.length - a.station.passengers.length);
      const visibleList = candidates.slice(0, 8);

      // 상단/하단 HUD와 좌측 도구 레일을 피한 안전 가장자리 박스 (선택된 PC/모바일 플랫폼 모드 기준)
      const isCompactViewport = this.platformMode === 'mobile';
      const adminPanel = document.getElementById('sandboxAdminPanel');
      const isAdminExpanded = this.gameMode === 'sandbox' && adminPanel &&
        !adminPanel.classList.contains('hidden') && !adminPanel.classList.contains('is-collapsed');
      const minX = isCompactViewport ? 28 : 112;
      const maxX = width - (isCompactViewport ? 28 : (isAdminExpanded ? 296 : 38));
      const minY = isCompactViewport ? 104 : 78;
      const maxY = height - (isCompactViewport ? 122 : 76);
      const boxCx = (minX + maxX) * 0.5;
      const boxCy = (minY + maxY) * 0.5;
      const halfW = Math.max(40, (maxX - minX) * 0.5);
      const halfH = Math.max(40, (maxY - minY) * 0.5);

      const placed = [];
      for (const item of visibleList) {
        const dx = item.scr.x - boxCx;
        const dy = item.scr.y - boxCy;
        const scaleX = dx !== 0 ? halfW / Math.abs(dx) : Infinity;
        const scaleY = dy !== 0 ? halfH / Math.abs(dy) : Infinity;
        const scale = Math.min(scaleX, scaleY);
        let ex = boxCx + dx * scale;
        let ey = boxCy + dy * scale;
        const angle = Math.atan2(dy, dx);
        const isVerticalEdge = scaleX <= scaleY;

        // 같은 가장자리 근처에 겹치는 화살표 자동 분산
        for (let iter = 0; iter < 6; iter++) {
          let collided = false;
          for (const other of placed) {
            const dist = Math.hypot(ex - other.x, ey - other.y);
            if (dist < 44) {
              collided = true;
              const push = (44 - dist) * 0.65 + 2;
              if (isVerticalEdge) {
                ey += (ey >= other.y ? push : -push);
                ey = Math.max(minY, Math.min(maxY, ey));
              } else {
                ex += (ex >= other.x ? push : -push);
                ex = Math.max(minX, Math.min(maxX, ex));
              }
            }
          }
          if (!collided) break;
        }

        placed.push({
          station: item.station,
          x: ex,
          y: ey,
          radius: 18,
          angle
        });
      }

      this.offscreenIndicators = placed;

      const now = performance.now();
      const pulse = (Math.sin(now * 0.006) + 1) * 0.5;
      let hoveredItem = null;

      for (const ind of placed) {
        const st = ind.station;
        const count = st.passengers.length;
        const warnStage = this.getStationWarningStage(count);
        const isHovered = this.hoveredOffscreenIndicatorId === st.id;
        if (isHovered) hoveredItem = ind;

        const accentColor = warnStage >= 3
          ? '#DC2626'
          : (warnStage === 2 ? '#EA580C' : ((warnStage === 1 || count >= 18) ? '#D97706' : (st.color || '#15529E')));

        const r = ind.radius;
        const scale = isHovered ? 1.12 : 1.0;

        ctx.save();
        ctx.translate(ind.x, ind.y);
        ctx.scale(scale, scale);

        // 은은한 외곽 펄스 링 (대기 승객이 많거나 경고 상태면 더 또렷)
        ctx.save();
        ctx.strokeStyle = accentColor;
        ctx.globalAlpha = (warnStage > 0 || count >= 18) ? (0.28 + pulse * 0.42) : (0.16 + pulse * 0.22);
        ctx.lineWidth = (warnStage > 0) ? 2.4 : 1.6;
        ctx.beginPath();
        ctx.arc(0, 0, r + 3 + pulse * 4, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        // 역 방향을 가리키는 바깥 화살표 팁
        ctx.save();
        ctx.rotate(ind.angle);
        ctx.fillStyle = accentColor;
        ctx.beginPath();
        ctx.moveTo(r + 11, 0);
        ctx.lineTo(r + 1, -6.5);
        ctx.lineTo(r + 1, 6.5);
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        // 메인 원형 배지
        ctx.save();
        ctx.shadowColor = 'rgba(24, 28, 32, 0.18)';
        ctx.shadowBlur = isHovered ? 12 : 7;
        ctx.shadowOffsetY = 2;
        ctx.fillStyle = '#FFFFFF';
        ctx.strokeStyle = accentColor;
        ctx.lineWidth = isHovered ? 2.6 : 2.1;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();

        // 내부 역 심볼 (원/삼각/사각 + 고유 색상)
        const sSize = 6.5;
        ctx.fillStyle = st.color || '#15529E';
        ctx.strokeStyle = '#1E293B';
        ctx.lineWidth = 1.3;
        if (st.shape === SHAPES.CIRCLE) {
          ctx.beginPath();
          ctx.arc(0, 0, sSize, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        } else if (st.shape === SHAPES.TRIANGLE) {
          ctx.beginPath();
          ctx.moveTo(0, -sSize - 1);
          ctx.lineTo(sSize * 0.95, sSize * 0.7);
          ctx.lineTo(-sSize * 0.95, sSize * 0.7);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.rect(-sSize * 0.85, -sSize * 0.85, sSize * 1.7, sSize * 1.7);
          ctx.fill();
          ctx.stroke();
        }

        // 대기 승객이 1명 이상이면 작은 인원 배지 표시
        if (count > 0) {
          const badgeR = 8;
          const bx = -r * 0.65;
          const by = -r * 0.65;
          ctx.fillStyle = accentColor;
          ctx.beginPath();
          ctx.arc(bx, by, badgeR, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = 1.4;
          ctx.stroke();

          ctx.font = `800 9px ${this.canvasMonoFontFamily}`;
          ctx.fillStyle = '#FFFFFF';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(String(count), bx, by + 0.5);
          ctx.textBaseline = 'alphabetic';
        }

        ctx.restore();
      }

      // 호버 툴팁 (항상 화면 안쪽으로 깔끔히 클램핑)
      if (hoveredItem) {
        const st = hoveredItem.station;
        const count = st.passengers.length;
        const label = `${st.name} (미연결 · 대기 ${count}명) · 클릭 이동`;

        ctx.save();
        ctx.font = `700 11.5px ${this.canvasFontFamily}`;
        const tw = ctx.measureText(label).width;
        const bw = tw + 18;
        const bh = 24;

        let bx = hoveredItem.x - bw * 0.5;
        let by = hoveredItem.y < height * 0.5 ? hoveredItem.y + 26 : hoveredItem.y - 26 - bh;
        bx = Math.max(minX - 6, Math.min(width - bw - 14, bx));
        by = Math.max(64, Math.min(height - bh - 58, by));

        ctx.shadowColor = 'rgba(24, 28, 32, 0.14)';
        ctx.shadowBlur = 8;
        ctx.shadowOffsetY = 2;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
        ctx.strokeStyle = st.color || '#15529E';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        if (typeof ctx.roundRect === 'function') {
          ctx.roundRect(bx, by, bw, bh, 6);
        } else {
          ctx.rect(bx, by, bw, bh);
        }
        ctx.fill();
        ctx.stroke();

        ctx.shadowColor = 'transparent';
        ctx.fillStyle = '#1E293B';
        ctx.textAlign = 'center';
        ctx.fillText(label, bx + bw * 0.5, by + 16);
        ctx.restore();
      }
    }

    // ==========================================================================
    // 10. 입력 이벤트 및 단축키
    // ==========================================================================
    initEvents() {
      window.addEventListener('mousemove', (e) => {
        this.mouseScreenPos = { x: e.clientX, y: e.clientY };
        this.updateAdaptiveCursor(e.clientX, e.clientY);
      }, { passive: true });

      this.canvas.addEventListener('mousedown', (e) => {
        if (this.isLobbyOpen || this.isRewardModalOpen || this.isGameOver || this.isControlsGuideOpen) return;
        const worldPos = this.screenToWorld(e.clientX, e.clientY);

        if (e.button === 0) {
          if (!this.isDeleteMode) {
            const hitIndicator = this.findOffscreenIndicatorAt(e.clientX, e.clientY);
            if (hitIndicator) {
              const st = hitIndicator.station;
              if (!this.connectingFromStation) {
                this.selectedStation = st;
                this.updateInspector();
              }
              this.focusCameraOnPosition(st.position, { stationId: st.id, color: st.color || '#15529E' });
              this.sfx.play('click');
              this.showToast(`${st.name} (미연결) 위치로 이동`);
              return;
            }
          }

          const clickedStation = this.findStationAt(worldPos);

          if (this.isDeleteMode) {
            const clickedSeg = this.findLineSegmentAt(worldPos);
            if (clickedSeg) {
              this.deleteLineFromSegment(clickedSeg);
            } else {
              this.isDraggingCamera = true;
              this.dragStartPos = { x: e.clientX, y: e.clientY };
            }
            return;
          }

          if (clickedStation) {
            if (this.connectingFromStation && this.connectingFromStation.id !== clickedStation.id) {
              this.connectStations(this.connectingFromStation, clickedStation);
              this.cancelConnecting();
            } else if (this.connectingFromStation && this.connectingFromStation.id === clickedStation.id) {
              this.cancelConnecting();
            } else {
              this.connectingFromStation = clickedStation;
              this.selectedStation = clickedStation;
              this.updateInspector();
              this.showConnectingBanner(clickedStation);
              this.sfx.play('click');
            }
          } else if (this.isPointInEasterEgg(worldPos)) {
            if (this.connectingFromStation) {
              this.cancelConnecting();
            }
            this.triggerEasterEggReward();
          } else {
            if (this.connectingFromStation) {
              this.cancelConnecting();
            }
            this.selectedStation = null;
            this.updateInspector();
            this.isDraggingCamera = true;
            this.dragStartPos = { x: e.clientX, y: e.clientY };
          }
        } else if (e.button === 2) {
          if (this.isDeleteMode) {
            this.setDeleteMode(false, true);
          } else if (this.connectingFromStation) {
            this.cancelConnecting();
          } else {
            this.isDraggingCamera = true;
            this.dragStartPos = { x: e.clientX, y: e.clientY };
          }
        }
      });

      this.canvas.addEventListener('mousemove', (e) => {
        this.mouseWorldPos = this.screenToWorld(e.clientX, e.clientY);

        if (this.isDraggingCamera) {
          const dx = (e.clientX - this.dragStartPos.x) / this.camera.zoom;
          const dy = (e.clientY - this.dragStartPos.y) / this.camera.zoom;
          this.camera.x -= dx;
          this.camera.y -= dy;
          this.dragStartPos = { x: e.clientX, y: e.clientY };
        }

        const prevHovered = this.hoveredStation;
        this.hoveredStation = this.findStationAt(this.mouseWorldPos);
        if (prevHovered !== this.hoveredStation) {
          this.updateInspector();
        }

        if (this.isDeleteMode) {
          this.hoveredDeleteSegment = this.findLineSegmentAt(this.mouseWorldPos);
        } else if (this.hoveredDeleteSegment) {
          this.hoveredDeleteSegment = null;
        }

        this.isHoveringEasterEgg = !this.isDeleteMode && this.isPointInEasterEgg(this.mouseWorldPos);
        const hoveredInd = !this.isDeleteMode ? this.findOffscreenIndicatorAt(e.clientX, e.clientY) : null;
        this.hoveredOffscreenIndicatorId = hoveredInd ? hoveredInd.station.id : null;
      });

      window.addEventListener('mouseup', (e) => {
        if (this.isDraggingCamera) {
          this.isDraggingCamera = false;
        }

        if (!this.isLobbyOpen && !this.isRewardModalOpen && !this.isGameOver && !this.isControlsGuideOpen && this.connectingFromStation && e.button === 0) {
          const target = this.findStationAt(this.mouseWorldPos);
          if (target && target.id !== this.connectingFromStation.id) {
            this.connectStations(this.connectingFromStation, target);
            this.cancelConnecting();
          }
        }
      });

      this.canvas.addEventListener('wheel', (e) => {
        e.preventDefault();
        if (this.isLobbyOpen || this.isRewardModalOpen || this.isControlsGuideOpen) return;
        const factor = e.deltaY < 0 ? 1.12 : 0.89;
        this.applyZoomByFactor(factor, e.clientX, e.clientY);
      }, { passive: false });

      // 모바일/태블릿 멀티터치 지원: 1손가락 탭·드래그 노선 연결 & 지도 이동, 2손가락 핀치 줌·이동
      this.canvas.addEventListener('touchstart', (e) => {
        this.isTouchDevice = true;
        this.sfx.init();
        if (this.isLobbyOpen || this.isRewardModalOpen || this.isGameOver || this.isControlsGuideOpen) return;
        e.preventDefault();

        const touches = e.touches;
        if (touches.length >= 2) {
          const t0 = touches[0];
          const t1 = touches[1];
          this.cameraFocusAnim = null;
          this.isDraggingCamera = false;
          this.touchState.mode = 'pinch';
          this.touchState.startStation = null;
          this.touchState.pinchDist = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY);
          this.touchState.pinchMidX = (t0.clientX + t1.clientX) * 0.5;
          this.touchState.pinchMidY = (t0.clientY + t1.clientY) * 0.5;
          return;
        }

        const t = touches[0];
        const sx = t.clientX;
        const sy = t.clientY;
        const worldPos = this.screenToWorld(sx, sy);
        this.mouseScreenPos = { x: sx, y: sy };
        this.mouseWorldPos = worldPos;

        this.touchState.startX = sx;
        this.touchState.startY = sy;
        this.touchState.lastX = sx;
        this.touchState.lastY = sy;
        this.touchState.moved = false;
        this.touchState.startStation = null;

        // 1) 화면 밖 미연결 역 방향 화살표 탭
        if (!this.isDeleteMode) {
          const hitInd = this.findOffscreenIndicatorAt(sx, sy);
          if (hitInd) {
            const st = hitInd.station;
            if (!this.connectingFromStation) {
              this.selectedStation = st;
              this.updateInspector();
            }
            this.focusCameraOnPosition(st.position, { stationId: st.id, color: st.color || '#15529E' });
            this.sfx.play('click');
            this.showToast(`${st.name} (미연결) 위치로 이동`);
            this.touchState.mode = 'handled';
            return;
          }
        }

        // 2) 삭제 모드: 탭이면 선로 삭제, 드래그면 지도 이동
        if (this.isDeleteMode) {
          this.hoveredDeleteSegment = this.findLineSegmentAt(worldPos, true);
          this.touchState.mode = 'delete_or_pan';
          return;
        }

        // 3) 일반 노선 모드: 역 탭/드래그 연결 또는 빈 공간 지도 이동
        const hitStation = this.findStationAt(worldPos, true);
        if (hitStation) {
          if (this.connectingFromStation && this.connectingFromStation.id !== hitStation.id) {
            this.connectStations(this.connectingFromStation, hitStation);
            this.cancelConnecting();
            this.touchState.mode = 'handled';
            return;
          }
          if (this.connectingFromStation && this.connectingFromStation.id === hitStation.id) {
            this.cancelConnecting();
            this.touchState.mode = 'handled';
            return;
          }
          this.connectingFromStation = hitStation;
          this.selectedStation = hitStation;
          this.updateInspector();
          this.showConnectingBanner(hitStation);
          this.sfx.play('click');
          this.touchState.mode = 'station';
          this.touchState.startStation = hitStation;
          return;
        }

        // 4) 3주차 우측 상단 이스터에그 로고 탭
        if (this.isPointInEasterEgg(worldPos)) {
          if (this.connectingFromStation) this.cancelConnecting();
          this.triggerEasterEggReward();
          this.touchState.mode = 'handled';
          return;
        }

        // 5) 빈 공간: 1손가락 지도 드래그 이동 (짧게 탭하면 연결 취소)
        this.cameraFocusAnim = null;
        this.touchState.mode = 'pan';
      }, { passive: false });

      this.canvas.addEventListener('touchmove', (e) => {
        if (this.isLobbyOpen || this.isRewardModalOpen || this.isGameOver || this.isControlsGuideOpen) return;
        e.preventDefault();

        const touches = e.touches;
        if (touches.length >= 2) {
          const t0 = touches[0];
          const t1 = touches[1];
          const newDist = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY);
          const midX = (t0.clientX + t1.clientX) * 0.5;
          const midY = (t0.clientY + t1.clientY) * 0.5;

          if (this.touchState.mode !== 'pinch' || this.touchState.pinchDist <= 0) {
            this.touchState.mode = 'pinch';
            this.touchState.pinchDist = newDist;
            this.touchState.pinchMidX = midX;
            this.touchState.pinchMidY = midY;
            return;
          }

          // 두 손가락 중심 이동(팬)
          const dx = (midX - this.touchState.pinchMidX) / this.camera.zoom;
          const dy = (midY - this.touchState.pinchMidY) / this.camera.zoom;
          this.camera.x -= dx;
          this.camera.y -= dy;

          // 핀치 줌
          if (newDist > 10 && this.touchState.pinchDist > 10) {
            const factor = newDist / this.touchState.pinchDist;
            if (Math.abs(factor - 1) > 0.002) {
              this.applyZoomByFactor(factor, midX, midY);
            }
          }

          this.touchState.pinchDist = newDist;
          this.touchState.pinchMidX = midX;
          this.touchState.pinchMidY = midY;
          return;
        }

        if (touches.length !== 1) return;
        const t = touches[0];
        const sx = t.clientX;
        const sy = t.clientY;
        const moveDist = Math.hypot(sx - this.touchState.startX, sy - this.touchState.startY);
        if (moveDist >= 10) {
          this.touchState.moved = true;
        }

        this.mouseScreenPos = { x: sx, y: sy };
        this.mouseWorldPos = this.screenToWorld(sx, sy);

        if (this.touchState.mode === 'pan' || (this.touchState.mode === 'delete_or_pan' && this.touchState.moved)) {
          const dx = (sx - this.touchState.lastX) / this.camera.zoom;
          const dy = (sy - this.touchState.lastY) / this.camera.zoom;
          this.camera.x -= dx;
          this.camera.y -= dy;
          this.hoveredDeleteSegment = null;
        } else if (this.touchState.mode === 'station') {
          this.hoveredStation = this.findStationAt(this.mouseWorldPos, true);
        }

        this.touchState.lastX = sx;
        this.touchState.lastY = sy;
      }, { passive: false });

      const finishTouch = (e) => {
        if (e.touches && e.touches.length >= 2) {
          const t0 = e.touches[0];
          const t1 = e.touches[1];
          this.touchState.mode = 'pinch';
          this.touchState.pinchDist = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY);
          this.touchState.pinchMidX = (t0.clientX + t1.clientX) * 0.5;
          this.touchState.pinchMidY = (t0.clientY + t1.clientY) * 0.5;
          return;
        }

        if (e.touches && e.touches.length === 1) {
          // 핀치에서 1손가락 남긴 경우 자연스럽게 팬으로 이어받기
          const t = e.touches[0];
          this.touchState.mode = 'pan';
          this.touchState.startX = t.clientX;
          this.touchState.startY = t.clientY;
          this.touchState.lastX = t.clientX;
          this.touchState.lastY = t.clientY;
          this.touchState.moved = true;
          return;
        }

        const mode = this.touchState.mode;
        const moved = this.touchState.moved;
        const worldPos = this.mouseWorldPos;

        if (!this.isLobbyOpen && !this.isRewardModalOpen && !this.isGameOver && !this.isControlsGuideOpen) {
          if (mode === 'station' && moved && this.connectingFromStation) {
            const target = this.findStationAt(worldPos, true);
            if (target && target.id !== this.connectingFromStation.id) {
              this.connectStations(this.connectingFromStation, target);
              this.cancelConnecting();
            }
          } else if (mode === 'delete_or_pan' && !moved && this.isDeleteMode) {
            const seg = this.findLineSegmentAt(worldPos, true);
            if (seg) {
              this.deleteLineFromSegment(seg);
            }
          } else if (mode === 'pan' && !moved) {
            if (this.connectingFromStation) {
              this.cancelConnecting();
            }
            this.selectedStation = null;
            this.updateInspector();
          }
        }

        this.hoveredStation = null;
        this.hoveredDeleteSegment = null;
        this.touchState.mode = 'none';
        this.touchState.startStation = null;
        this.touchState.moved = false;
      };

      this.canvas.addEventListener('touchend', finishTouch, { passive: false });
      this.canvas.addEventListener('touchcancel', finishTouch, { passive: false });

      this.canvas.addEventListener('contextmenu', e => e.preventDefault());

      window.addEventListener('keyup', (e) => {
        if (e.code === 'KeyQ' || e.key === 'q' || e.key === 'Q' || e.key === 'ㅂ' || e.key === 'ㅃ') {
          const wasHeld = this.isQKeyDown;
          this.isQKeyDown = false;
          // 숫자 조합 없이 Q만 단독 입력한 경우 전체 시작점 토글
          if (wasHeld && !this.endpointChordUsed) {
            this.toggleFirstStationHighlight();
          }
        }
        if (e.code === 'KeyE' || e.key === 'e' || e.key === 'E' || e.key === 'ㄷ' || e.key === 'ㄸ') {
          const wasHeld = this.isEKeyDown;
          this.isEKeyDown = false;
          // 숫자 조합 없이 E만 단독 입력한 경우 전체 종점 토글
          if (wasHeld && !this.endpointChordUsed) {
            this.toggleLastStationHighlight();
          }
        }
      });

      window.addEventListener('blur', () => {
        this.isQKeyDown = false;
        this.isEKeyDown = false;
        this.endpointChordUsed = false;
      });

      // 키보드 단축키: Shift/Ctrl+(숫자) 1~10배속, Q(시작점)/E(종점)+숫자 3배 강조, Z 취소 / R 복구
      window.addEventListener('keydown', (e) => {
        if (this.isLobbyOpen) {
          if (e.key === 'Escape') {
            const stepPlatform = document.getElementById('lobbyStepPlatform');
            if (stepPlatform && !stepPlatform.classList.contains('hidden')) {
              e.preventDefault();
              this.showLobbyStep('mode');
            }
          }
          return;
        }

        if (this.isControlsGuideOpen) {
          // 최초 실행 시에는 '시작하기' 버튼을 눌러야 게임 및 타이머가 시작됨
          if (!this.hasGameStarted) {
            return;
          }
          if (e.key === 'Control' || e.key === 'Shift' || e.key === 'Alt' || e.key === 'Meta') {
            return;
          }
          if (e.key === 'Escape' || e.key === 'h' || e.key === 'H' || e.key === 'Enter') {
            e.preventDefault();
            this.closeControlsGuide();
            return;
          }
          this.closeControlsGuide();
        }

        if ((e.ctrlKey || e.metaKey) && (e.code === 'KeyZ' || e.key === 'z' || e.key === 'Z')) {
          e.preventDefault();
          if (!this.isRewardModalOpen) {
            if (e.shiftKey) this.redo();
            else this.undo();
          }
          return;
        }
        if ((e.ctrlKey || e.metaKey) && (e.code === 'KeyY' || e.key === 'y' || e.key === 'Y')) {
          e.preventDefault();
          if (!this.isRewardModalOpen) this.redo();
          return;
        }

        if (this.isRewardModalOpen || this.isGameOver) return;

        // ` (백틱) 또는 Tab: 10단위 호선 페이지 전환 (1~10 ↔ 11~20 ↔ 21~30...)
        const isBackquote = e.code === 'Backquote' || e.key === '`' || e.key === '~' || e.key === '₩';
        const isTab = e.code === 'Tab' || e.key === 'Tab';
        if ((isBackquote || isTab) && !e.ctrlKey && !e.metaKey && !e.altKey) {
          e.preventDefault();
          if (!e.repeat) {
            this.cycleLineSlotPage(e.shiftKey ? -1 : 1);
          }
          return;
        }

        // Q(시작점) / E(종점) 키: 단독 누름은 전체 토글, 누른 채 숫자(1~9, 0) 조합 시 해당 호선 1초 3배 강조
        const isQ = e.code === 'KeyQ' || e.key === 'q' || e.key === 'Q' || e.key === 'ㅂ' || e.key === 'ㅃ';
        const isE = e.code === 'KeyE' || e.key === 'e' || e.key === 'E' || e.key === 'ㄷ' || e.key === 'ㄸ';
        if ((isQ || isE) && !e.ctrlKey && !e.metaKey && !e.altKey) {
          e.preventDefault();
          if (e.repeat) return;

          if (isQ) this.isQKeyDown = true;
          else this.isEKeyDown = true;
          this.endpointChordUsed = false;
          return;
        }

        let inputDigit = null;
        if (/^[0-9]$/.test(e.key)) {
          inputDigit = Number(e.key);
        } else if (e.code && e.code.startsWith('Digit')) {
          const d = e.code.replace('Digit', '');
          if (/^[0-9]$/.test(d)) inputDigit = Number(d);
        } else if (e.code && e.code.startsWith('Numpad')) {
          const d = e.code.replace('Numpad', '');
          if (/^[0-9]$/.test(d)) inputDigit = Number(d);
        }

        if (inputDigit !== null) {
          if (e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) {
            e.preventDefault();
            const targetSpeed = inputDigit === 0 ? 10 : inputDigit;
            this.setSpeed(targetSpeed);
            return;
          }

          if ((e.ctrlKey || e.metaKey) && !e.altKey) {
            e.preventDefault();
            const targetSpeed = inputDigit === 0 ? 10 : inputDigit;
            this.setSpeed(targetSpeed);
            return;
          }

          // Q+(숫자) 시작점 1초 3배 강조 / E+(숫자) 종점 1초 3배 강조 (현재 10단위 페이지 기준 1~9, 0)
          if ((this.isQKeyDown || this.isEKeyDown) && inputDigit >= 0 && inputDigit <= 9) {
            e.preventDefault();
            const targetKind = this.isQKeyDown ? 'first' : 'last';
            const targetSlot = this.digitToPagedLineSlot(inputDigit);
            this.endpointChordUsed = true;
            this.triggerEndpointBurst(targetKind, targetSlot);
            return;
          }

          // 단독 숫자 1~9, 0: 현재 페이지의 호선 슬롯 직접 지정 (1~10, 11~20...)
          if (!e.ctrlKey && !e.metaKey && !e.altKey && inputDigit >= 0 && inputDigit <= 9) {
            e.preventDefault();
            const targetSlot = this.digitToPagedLineSlot(inputDigit);
            this.selectLineSlot(targetSlot);
            return;
          }
        }

        if (e.code === 'Space') {
          e.preventDefault();
          this.togglePause();
        } else if (e.key === 'Escape') {
          if (this.isDeleteMode) {
            this.setDeleteMode(false, true);
          } else {
            this.cancelConnecting();
          }
        } else if (e.code === 'KeyC' || e.key === 'c' || e.key === 'C' || e.key === 'ㅊ' || e.key === 'Home') {
          this.centerCamera();
        } else if (e.code === 'KeyX' || e.key === 'x' || e.key === 'X') {
          e.preventDefault();
          this.toggleDeleteMode();
        } else if (e.key === 'Delete') {
          e.preventDefault();
          this.deleteLine(this.activeLineSlot);
        } else if (e.key === 'Backspace') {
          e.preventDefault();
          this.trimLineLastSegment(this.activeLineSlot);
        } else if (e.key === 'h' || e.key === 'H' || e.key === '?') {
          e.preventDefault();
          this.toggleControlsGuide();
        } else if (e.key === 'l' || e.key === 'L') {
          if (this.isDeleteMode) this.setDeleteMode(false, false);
          this.showToast(`현재 선택: ${this.activeLineSlot}호선 (숫자 1~${this.availableLines} 키로 변경)`);
        } else if (e.key === 'b' || e.key === 'B') {
          this.showToast(`보유 다리: ${this.availableBridges}개 (1일마다 +1 정기 지급)`);
        } else if (e.key === 't' || e.key === 'T') {
          this.showToast(`보유 터널: ${this.availableTunnels}개 (2일마다 +1 정기 지급)`);
        } else if ((e.code === 'KeyZ' || e.key === 'z' || e.key === 'Z' || e.key === 'ㅋ') && !e.ctrlKey && !e.metaKey && !e.altKey) {
          e.preventDefault();
          this.undo();
        } else if (e.key === 'r' || e.key === 'R') {
          this.redo();
        }
      }, { capture: true });

      this.bindUIButtons();
    }

    bindUIButtons() {
      const btnLobbyCasual = document.getElementById('btnLobbyCasual');
      if (btnLobbyCasual) {
        btnLobbyCasual.onclick = () => {
          this.sfx.init();
          this.sfx.play('click');
          this.showLobbyStep('platform');
        };
      }
      const btnLobbySandbox = document.getElementById('btnLobbySandbox');
      if (btnLobbySandbox) {
        btnLobbySandbox.onclick = () => {
          this.sfx.init();
          this.sfx.play('click');
          this.enterFromLobby('sandbox', 'pc');
        };
      }
      const btnLobbyBack = document.getElementById('btnLobbyBack');
      if (btnLobbyBack) {
        btnLobbyBack.onclick = () => {
          this.sfx.play('click');
          this.showLobbyStep('mode');
        };
      }
      const btnLobbyPlatformPC = document.getElementById('btnLobbyPlatformPC');
      if (btnLobbyPlatformPC) {
        btnLobbyPlatformPC.onclick = () => {
          this.sfx.init();
          this.sfx.play('click');
          this.enterFromLobby('casual', 'pc');
        };
      }
      const btnLobbyPlatformMobile = document.getElementById('btnLobbyPlatformMobile');
      if (btnLobbyPlatformMobile) {
        btnLobbyPlatformMobile.onclick = () => {
          this.sfx.init();
          this.sfx.play('click');
          this.enterFromLobby('casual', 'mobile');
        };
      }
      const btnToolLobby = document.getElementById('btnToolLobby');
      if (btnToolLobby) {
        btnToolLobby.onclick = () => this.returnToLobby();
      }
      const btnGuideBackLobby = document.getElementById('btnGuideBackLobby');
      if (btnGuideBackLobby) {
        btnGuideBackLobby.onclick = () => this.returnToLobby();
      }
      const btnGameOverLobby = document.getElementById('btnGameOverLobby');
      if (btnGameOverLobby) {
        btnGameOverLobby.onclick = () => this.returnToLobby();
      }
      this.bindSandboxAdminButtons();

      const warningBanner = document.getElementById('warningBanner');
      if (warningBanner) {
        warningBanner.onclick = (e) => {
          e.stopPropagation();
          this.focusWarningStation();
        };
      }

      document.getElementById('btnPause').onclick = () => this.togglePause();
      document.getElementById('btnSpeed1').onclick = () => this.setSpeed(1);
      document.getElementById('btnSpeed2').onclick = () => this.setSpeed(2);
      document.getElementById('btnSpeed4').onclick = () => this.setSpeed(4);
      const btnSpeedCustom = document.getElementById('btnSpeedCustom');
      if (btnSpeedCustom) {
        btnSpeedCustom.onclick = () => {
          this.showToast(`현재 ${this.speed}배속 · Shift+(1~9: 1~9배속, 0: 10배속)`);
        };
      }
      this.setSpeed(this.speed, false);

      const btnLinePageToggle = document.getElementById('btnLinePageToggle');
      if (btnLinePageToggle) {
        btnLinePageToggle.onclick = () => this.cycleLineSlotPage(1);
        btnLinePageToggle.oncontextmenu = (e) => {
          e.preventDefault();
          this.cycleLineSlotPage(-1);
        };
      }

      document.getElementById('btnToolLine').onclick = () => {
        if (this.isDeleteMode) this.setDeleteMode(false, false);
        const pageHint = this.availableLines > 10 ? ' · ` / Tab 10단위 페이지 전환' : '';
        this.showToast(`현재 선택: ${this.activeLineSlot}호선 (숫자 1~9, 0 호선 지정${pageHint})`);
      };
      document.getElementById('btnToolBridge').onclick = () =>
        this.showToast(`보유 다리: ${this.availableBridges}개 (강 통과 시 자동 건설 · 1일마다 +1)`);
      document.getElementById('btnToolTunnel').onclick = () =>
        this.showToast(`보유 터널: ${this.availableTunnels}개 (산 통과 시 자동 건설 · 2일마다 +1)`);
      const btnToolLastStation = document.getElementById('btnToolLastStation');
      if (btnToolLastStation) {
        btnToolLastStation.onclick = () => this.toggleLastStationHighlight();
      }
      const btnToolFirstStation = document.getElementById('btnToolFirstStation');
      if (btnToolFirstStation) {
        btnToolFirstStation.onclick = () => this.toggleFirstStationHighlight();
      }
      const btnToolDeleteLine = document.getElementById('btnToolDeleteLine');
      if (btnToolDeleteLine) {
        btnToolDeleteLine.onclick = () => this.toggleDeleteMode();
      }
      document.getElementById('btnUndo').onclick = () => this.undo();
      document.getElementById('btnRedo').onclick = () => this.redo();
      document.getElementById('btnCenterCam').onclick = () => this.centerCamera();
      const btnZoomIn = document.getElementById('btnZoomIn');
      if (btnZoomIn) {
        btnZoomIn.onclick = () => {
          this.applyZoomByFactor(1.18);
          this.sfx.play('click');
        };
      }
      const btnZoomOut = document.getElementById('btnZoomOut');
      if (btnZoomOut) {
        btnZoomOut.onclick = () => {
          this.applyZoomByFactor(0.84);
          this.sfx.play('click');
        };
      }

      document.getElementById('btnAudioToggle').onclick = () => {
        const on = this.sfx.toggle();
        const svgOn = document.getElementById('audioSvgOn');
        const svgOff = document.getElementById('audioSvgOff');
        const label = document.getElementById('audioStateLabel');
        if (svgOn) svgOn.classList.toggle('hidden', !on);
        if (svgOff) svgOff.classList.toggle('hidden', on);
        if (label) label.textContent = on ? '음향 켜짐' : '음소거';
        this.showToast(on ? '효과음 켜짐' : '효과음 음소거');
      };

      const fontButtons = document.querySelectorAll('#fontPickerGrid .font-option');
      fontButtons.forEach(btn => {
        btn.onclick = () => this.setFontPreset(btn.dataset.font, true);
      });

      const btnToolHelp = document.getElementById('btnToolHelp');
      if (btnToolHelp) {
        btnToolHelp.onclick = () => this.toggleControlsGuide();
      }

      const btnCloseGuide = document.getElementById('btnCloseControlsGuide');
      if (btnCloseGuide) {
        btnCloseGuide.onclick = () => this.closeControlsGuide(true);
      }

      const btnCloseGuideX = document.getElementById('btnCloseControlsGuideX');
      if (btnCloseGuideX) {
        if (!this.hasGameStarted) {
          btnCloseGuideX.classList.add('hidden');
        }
        btnCloseGuideX.onclick = () => this.closeControlsGuide(false);
      }

      const guideModal = document.getElementById('controlsGuideModal');
      if (guideModal) {
        guideModal.onclick = (e) => {
          if (e.target === guideModal && this.hasGameStarted) {
            this.closeControlsGuide(false);
          }
        };
      }

      document.getElementById('btnCancelConnect').onclick = () => {
        if (this.isDeleteMode) this.setDeleteMode(false, true);
        else this.cancelConnecting();
      };
      const closeBtn = document.getElementById('btnCloseInspector');
      if (closeBtn) {
        closeBtn.onclick = () => {
          this.selectedStation = null;
          this.updateInspector();
        };
      }
      document.getElementById('btnRestartGame').onclick = () => {
        document.getElementById('gameOverModal').classList.add('hidden');
        this.initMap();
        this.centerCamera(true);
      };

      // 주간 5종 보급 선택 버튼
      const rewardModal = document.getElementById('weeklyRewardModal');
      if (rewardModal && typeof rewardModal.querySelectorAll === 'function') {
        const rewardBtns = rewardModal.querySelectorAll('.reward-option');
        for (const btn of rewardBtns) {
          btn.onclick = () => {
            const type = btn.getAttribute('data-reward');
            if (type) this.applyWeeklyReward(type);
          };
        }
      }
    }

    screenToWorld(sx, sy) {
      const cx = this.canvas.width * 0.5;
      const cy = this.canvas.height * 0.5;
      return {
        x: (sx - cx) / this.camera.zoom + this.camera.x,
        y: (sy - cy) / this.camera.zoom + this.camera.y
      };
    }

    findStationAt(worldPos, isTouch = false) {
      const touchMode = isTouch || this.platformMode === 'mobile';
      const r = touchMode
        ? Math.max(CONFIG.station.radius + 22, (CONFIG.station.radius + 14) / Math.min(1, Math.max(0.35, this.camera.zoom)))
        : (CONFIG.station.radius + 12);
      let best = null;
      let bestDist = r;
      for (const st of this.stations) {
        const d = Geometry.dist(worldPos, st.position);
        if (d < bestDist) {
          bestDist = d;
          best = st;
        }
      }
      return best;
    }

    cancelConnecting() {
      this.connectingFromStation = null;
      const banner = document.getElementById('connectingBanner');
      if (banner) banner.classList.add('hidden');
    }

    showConnectingBanner(station) {
      const banner = document.getElementById('connectingBanner');
      const text = document.getElementById('connectingBannerText');
      const dot = document.getElementById('connectingBannerDot');
      if (!banner || !text) return;

      const plan = this.resolveConnectionPlan(station, null);
      if (dot) dot.style.backgroundColor = plan.color;

      const modeLabel = plan.branchedFromCircular
        ? `${plan.lineName} 분기 (${plan.branchedFromCircular} 유지)`
        : plan.lineName;
      text.textContent = (this.isTouchDevice || this.platformMode === 'mobile')
        ? `${station.name} → ${modeLabel} 연결 중 · 대상 역 탭/드래그`
        : `${station.name} → ${modeLabel} 연결 중 · 숫자 키(1~${this.availableLines}) 호선 변경 · ESC 취소`;
      banner.classList.remove('hidden');
    }

    centerCamera(resetZoom = false) {
      this.cameraFocusAnim = null;
      this.camera.x = this.playArea.centerX;
      this.camera.y = this.playArea.centerY;
      if (resetZoom) {
        this.camera.zoom = this.getDefaultZoom();
        const zoomDisplay = document.getElementById('zoomLevelDisplay');
        if (zoomDisplay) zoomDisplay.textContent = `${Math.round(this.camera.zoom * 100)}%`;
      }
      this.showToast('카메라 중앙 정렬');
    }

    togglePause() {
      this.isPaused = !this.isPaused;
      document.getElementById('btnPause').classList.toggle('active', this.isPaused);
      this.showToast(this.isPaused ? '일시정지' : '운행 재개');
    }

    applyModeAndPlatform(gameMode, platformMode) {
      this.gameMode = gameMode === 'sandbox' ? 'sandbox' : 'casual';
      this.platformMode = platformMode === 'mobile' ? 'mobile' : 'pc';

      document.body.classList.toggle('mode-sandbox', this.gameMode === 'sandbox');
      document.body.classList.toggle('mode-casual', this.gameMode !== 'sandbox');
      document.body.classList.toggle('platform-mobile', this.platformMode === 'mobile');
      document.body.classList.toggle('platform-pc', this.platformMode !== 'mobile');

      const badge = document.getElementById('hudModeBadge');
      if (badge) {
        if (this.gameMode === 'sandbox') {
          badge.textContent = '샌드박스';
        } else {
          badge.textContent = this.platformMode === 'mobile' ? '캐주얼 · 모바일' : '캐주얼 · PC';
        }
      }

      const adminPanel = document.getElementById('sandboxAdminPanel');
      if (adminPanel) {
        const showAdmin = this.gameMode === 'sandbox' && !this.isLobbyOpen;
        adminPanel.classList.toggle('hidden', !showAdmin);
      }
    }

    bindSandboxAdminButtons() {
      const panel = document.getElementById('sandboxAdminPanel');
      if (!panel) return;
      panel.addEventListener('mousedown', (e) => e.stopPropagation());
      panel.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });

      const header = document.getElementById('sandboxAdminHeader');
      const toggleIcon = document.getElementById('sandboxAdminToggleIcon');
      if (header) {
        header.onclick = () => {
          const collapsed = panel.classList.toggle('is-collapsed');
          if (toggleIcon) toggleIcon.textContent = collapsed ? '▸' : '▾';
          this.sfx.play('click');
        };
      }

      const onClick = (id, fn) => {
        const el = document.getElementById(id);
        if (el) el.onclick = () => {
          if (this.gameMode !== 'sandbox') return;
          if (this.isControlsGuideOpen) this.closeControlsGuide(true);
          fn();
          this.updateHUD();
        };
      };

      // 역 1개 / 5개 추가
      onClick('admAddStation1', () => {
        const st = this.spawnNewStation('관리자 추가');
        if (st) {
          this.focusCameraOnPosition(st.position, { stationId: st.id, color: st.color || '#15529E' });
        } else {
          this.showToast('[관리자] 현재 맵에 여유 공간이 부족합니다 (+7일 맵 확장을 눌러보세요).');
        }
      });

      onClick('admAddStation5', () => {
        let added = 0;
        for (let i = 0; i < 5; i++) {
          if (this.spawnNewStation('관리자 일괄 추가')) added++;
        }
        this.showToast(`[관리자] 역 ${added}개 추가 완료 (총 ${this.stations.length}개)`);
      });

      // 화면 밖 미연결 역 생성
      onClick('admOffscreenSt', () => {
        const step = CONFIG.grid.cellSizePx || 16;
        const offX = Math.round((this.camera.x + (this.canvas.width * 0.65) / this.camera.zoom) / step) * step;
        const offY = Math.round((this.camera.y - (this.canvas.height * 0.34) / this.camera.zoom) / step) * step;
        const num = this.stations.length + 1;
        const shapes = [SHAPES.CIRCLE, SHAPES.TRIANGLE, SHAPES.SQUARE];
        const colors = CONFIG.colors.stationColors;
        const newSt = {
          id: `s_${String(num).padStart(3, '0')}`,
          name: `역 ${String(num).padStart(2, '0')}`,
          position: { x: offX, y: offY },
          shape: shapes[num % 3],
          color: colors[num % colors.length],
          passengers: [
            { id: `sp1_${Date.now()}`, targetShape: SHAPES.CIRCLE, targetColor: colors[0], spawnTime: this.simTime },
            { id: `sp2_${Date.now()}`, targetShape: SHAPES.TRIANGLE, targetColor: colors[1], spawnTime: this.simTime },
            { id: `sp3_${Date.now()}`, targetShape: SHAPES.SQUARE, targetColor: colors[2], spawnTime: this.simTime }
          ],
          connectedLineIds: [],
          warningStage: 0
        };
        this.stations.push(newSt);
        this.sfx.play('click');
        this.showToast(`[관리자] 화면 밖 미연결 ${newSt.name} 생성 완료 (가장자리 방향 화살표 확인)`);
      });

      // 전체 승객 비우기
      onClick('admClearAllPax', () => {
        for (const st of this.stations) {
          st.passengers = [];
          st.overflowTimer = 0;
          st.warningStage = 0;
        }
        this.updateWarningBanner();
        this.sfx.play('click');
        this.showToast('[관리자] 모든 역 대기 승객 0명 초기화');
      });

      // 먼 역 38명 / 39명 경고 생성
      const triggerFarWarning = (targetCount) => {
        if (this.stations.length === 0) return;
        let farSt = this.stations[0];
        let bestDist = -1;
        for (const st of this.stations) {
          const d = Math.hypot(st.position.x - this.camera.x, st.position.y - this.camera.y);
          if (d > bestDist) {
            bestDist = d;
            farSt = st;
          }
        }
        const shapes = [SHAPES.CIRCLE, SHAPES.TRIANGLE, SHAPES.SQUARE];
        const colors = CONFIG.colors.stationColors;
        while (farSt.passengers.length < targetCount) {
          farSt.passengers.push({
            id: `aw_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            targetShape: shapes[farSt.passengers.length % 3],
            targetColor: colors[farSt.passengers.length % colors.length],
            spawnTime: this.simTime
          });
        }
        this.camera.x = farSt.position.x > this.playArea.centerX ? farSt.position.x - 860 : farSt.position.x + 860;
        this.camera.y = farSt.position.y;
        this.tickCongestion(0);
        this.showToast(`[관리자] ${farSt.name} ${targetCount}명 경고 생성 — 상단 배너 클릭 시 이동`);
      };
      onClick('admWarn38', () => triggerFarWarning(38));
      onClick('admWarn39', () => triggerFarWarning(39));

      // 호선 +1 / 전 노선 열차 +1 / 다리·터널 +10 / 주간 보급 팝업
      onClick('admAddLine', () => {
        this.availableLines += 1;
        this.availableTrains += 1;
        this.activeLineSlot = this.availableLines;
        this.lineSlotPage = Math.floor((this.availableLines - 1) / 10);
        this._renderedSlotCount = -1;
        this._renderedSlotPage = -1;
        this.sfx.play('click');
        this.showToast(`[관리자] ${this.availableLines}호선 슬롯 및 열차 +1 추가`);
      });

      onClick('admAddTrainsAll', () => {
        const valid = this.lines.filter(l => l.stationIds.length >= 2);
        if (valid.length === 0) {
          this.extraPendingTrains += 1;
          this.showToast('[관리자] 개통 노선이 없어 예비 열차 +1 확보');
        } else {
          for (const line of valid) {
            this.spawnTrainOnLine(line, false, true);
          }
          this.showToast(`[관리자] 운행 중인 ${valid.length}개 노선 전체에 열차 +1씩 투입`);
        }
        this.sfx.play('click');
      });

      onClick('admAddInfra', () => {
        this.availableBridges += 10;
        this.availableTunnels += 10;
        this.sfx.play('click');
        this.showToast('[관리자] 다리 +10 · 터널 +10 지급 완료');
      });

      onClick('admOpenWeekly', () => {
        this.openWeeklyRewardModal(Math.max(1, this.playArea.expansionWeek + 1));
      });

      // +1일 / +7일 스킵 / 3주차+이스터에그 / 이스터에그 초기화
      onClick('admSkip1Day', () => {
        this.simTime += 86400;
        this.tickDayRollover();
        this.tickInfraSupply();
        this.tickStationSpawn();
        this.tickWeeklyCycle();
        this.sfx.play('click');
        this.showToast(`[관리자] +1일 스킵 완료 (Day ${this.getCurrentDay()})`);
      });

      onClick('admSkip7Days', () => {
        this.simTime += 7 * 86400;
        this.tickDayRollover();
        this.tickInfraSupply();
        this.tickStationSpawn();
        this.tickWeeklyCycle();
        this.sfx.play('click');
        this.showToast(`[관리자] +7일 스킵 완료 (Day ${this.getCurrentDay()} · ${this.playArea.expansionWeek}주차)`);
      });

      onClick('admWeek3Egg', () => {
        if (this.playArea.expansionWeek < this.easterEggUnlockWeek) {
          this.playArea.expansionWeek = this.easterEggUnlockWeek;
          const factor = Math.pow(1 + CONFIG.simulation.mapExpansionRate, this.easterEggUnlockWeek);
          this.playArea.width = Math.round(CONFIG.playArea.width * factor);
          this.playArea.height = Math.round(CONFIG.playArea.height * factor);
          this.extendRiverToMapEdge();
        }
        const rect = this.getEasterEggRect();
        if (rect) {
          this.focusCameraOnPosition({ x: rect.cx - 80, y: rect.cy + 60 }, { duration: 400 });
          this.sfx.play('click');
          this.showToast('[관리자] 3주차(21일) 맵 우측 상단 이스터에그 로고로 이동');
        }
      });

      onClick('admResetEgg', () => {
        this.easterEggClaimed = false;
        this.sfx.play('click');
        this.showToast('[관리자] 이스터에그 수령 상태 초기화 완료');
      });

      onClick('admResetSandbox', () => {
        const goModal = document.getElementById('gameOverModal');
        if (goModal) goModal.classList.add('hidden');
        this.isGameOver = false;
        this.initMap();
        this.centerCamera(true);
        this.sfx.play('click');
        this.showToast('[관리자] 기본 3역 · 3호선 초기 상태로 리셋 완료');
      });
    }

    updateSandboxAdminStats() {
      if (this.gameMode !== 'sandbox') return;
      const stEl = document.getElementById('admStatStations');
      if (!stEl) return;
      const totalTrains = this.availableTrains + this.extraPendingTrains + this.trains.length;
      stEl.textContent = String(this.stations.length);
      document.getElementById('admStatLines').textContent = `${this.lines.length}/${this.availableLines}`;
      document.getElementById('admStatTrains').textContent = String(totalTrains);
      document.getElementById('admStatWeek').textContent = `${this.playArea.expansionWeek}주`;
      document.getElementById('admStatInfra').textContent = `${this.availableBridges}/${this.availableTunnels}`;
      document.getElementById('admStatSpeed').textContent = `${this.speed}x`;
    }

    showLobbyStep(step) {
      const stepMode = document.getElementById('lobbyStepMode');
      const stepPlatform = document.getElementById('lobbyStepPlatform');
      if (!stepMode || !stepPlatform) return;
      const showPlatform = step === 'platform';
      stepMode.classList.toggle('hidden', showPlatform);
      stepPlatform.classList.toggle('hidden', !showPlatform);
    }

    enterFromLobby(gameMode, platformMode) {
      const lobbyModal = document.getElementById('lobbyModal');
      if (lobbyModal) lobbyModal.classList.add('hidden');
      this.isLobbyOpen = false;
      this.applyModeAndPlatform(gameMode, platformMode);

      const adminPanel = document.getElementById('sandboxAdminPanel');
      if (adminPanel) {
        adminPanel.classList.remove('is-collapsed');
        const toggleIcon = document.getElementById('sandboxAdminToggleIcon');
        if (toggleIcon) toggleIcon.textContent = '▾';
      }

      this.isPaused = false;
      const btnPause = document.getElementById('btnPause');
      if (btnPause) btnPause.classList.remove('active');

      this.hasGameStarted = false;
      this.initMap();
      this.centerCamera(true);

      const btnCloseGuideX = document.getElementById('btnCloseControlsGuideX');
      if (btnCloseGuideX) btnCloseGuideX.classList.add('hidden');
      const btnGuideBackLobby = document.getElementById('btnGuideBackLobby');
      if (btnGuideBackLobby) btnGuideBackLobby.classList.remove('hidden');
      const btnCloseGuide = document.getElementById('btnCloseControlsGuide');
      if (btnCloseGuide) btnCloseGuide.textContent = '시작하기';

      this.openControlsGuide();
    }

    returnToLobby() {
      this.cancelConnecting();
      if (this.isDeleteMode) this.setDeleteMode(false, false);

      this.hasGameStarted = false;
      this.isPaused = false;
      this.isGameOver = false;
      this.isRewardModalOpen = false;
      this.isControlsGuideOpen = false;
      this.isLobbyOpen = true;

      const btnPause = document.getElementById('btnPause');
      if (btnPause) btnPause.classList.remove('active');

      for (const id of ['controlsGuideModal', 'weeklyRewardModal', 'gameOverModal', 'warningBanner', 'connectingBanner', 'sandboxAdminPanel']) {
        const el = document.getElementById(id);
        if (el) el.classList.add('hidden');
      }

      this.showLobbyStep('mode');
      const lobbyModal = document.getElementById('lobbyModal');
      if (lobbyModal) lobbyModal.classList.remove('hidden');

      this.sfx.play('click');
    }

    openControlsGuide() {
      this.isControlsGuideOpen = true;
      const modal = document.getElementById('controlsGuideModal');
      if (modal) modal.classList.remove('hidden');
    }

    closeControlsGuide(fromStartButton = false) {
      if (!this.hasGameStarted && !fromStartButton) return;

      const isFirstStart = !this.hasGameStarted;
      this.hasGameStarted = true;
      this.isControlsGuideOpen = false;

      const modal = document.getElementById('controlsGuideModal');
      if (modal) modal.classList.add('hidden');

      if (isFirstStart) {
        const btnCloseGuideX = document.getElementById('btnCloseControlsGuideX');
        if (btnCloseGuideX) btnCloseGuideX.classList.remove('hidden');
        const btnGuideBackLobby = document.getElementById('btnGuideBackLobby');
        if (btnGuideBackLobby) btnGuideBackLobby.classList.add('hidden');
        const btnCloseGuide = document.getElementById('btnCloseControlsGuide');
        if (btnCloseGuide) btnCloseGuide.textContent = '계속하기';
        this.sfx.play('click');
        const modeText = this.gameMode === 'sandbox'
          ? '샌드박스 모드 운행이 시작되었습니다.'
          : (this.platformMode === 'mobile' ? '캐주얼(모바일) 운행이 시작되었습니다.' : '캐주얼(PC) 운행이 시작되었습니다.');
        this.showToast(`${modeText} 언제든 좌측 도움말(H)로 확인할 수 있습니다.`);
      }
    }

    toggleControlsGuide() {
      if (this.isControlsGuideOpen) {
        this.closeControlsGuide();
      } else {
        this.openControlsGuide();
      }
    }

    setSpeed(s, notify = true) {
      const minS = (CONFIG.simulation && CONFIG.simulation.minSpeed) || 1;
      const maxS = (CONFIG.simulation && CONFIG.simulation.maxSpeed) || 10;
      const clamped = Math.max(minS, Math.min(maxS, Math.round(s)));
      this.speed = clamped;
      this.isPaused = false;
      const btnPause = document.getElementById('btnPause');
      if (btnPause) btnPause.classList.remove('active');

      const btn1 = document.getElementById('btnSpeed1');
      const btn2 = document.getElementById('btnSpeed2');
      const btn4 = document.getElementById('btnSpeed4');
      const btnCustom = document.getElementById('btnSpeedCustom');

      if (btn1) btn1.classList.toggle('active', clamped === 1);
      if (btn2) btn2.classList.toggle('active', clamped === 2);
      if (btn4) btn4.classList.toggle('active', clamped === 4);

      if (btnCustom) {
        if (clamped !== 1 && clamped !== 2 && clamped !== 4) {
          btnCustom.textContent = `${clamped}x`;
          btnCustom.classList.remove('hidden');
          btnCustom.classList.add('active');
          btnCustom.title = `현재 배속: ${clamped}배속 (단축키: Shift+1~9, Shift+0)`;
        } else {
          btnCustom.classList.add('hidden');
          btnCustom.classList.remove('active');
        }
      }

      if (notify) {
        this.showToast(`${clamped}배속 운행`);
      }
    }

    setBadgeAvailability(badgeEl, isAvailable) {
      if (!badgeEl) return;
      badgeEl.classList.toggle('is-available', isAvailable);
      badgeEl.classList.toggle('is-empty', !isAvailable);
    }

    // ==========================================================================
    // 11. HUD 및 우측 하단 역 정보 텍스트 업데이트
    // ==========================================================================
    renderLineSlotButtons() {
      const container = document.getElementById('lineSlotButtons');
      if (!container) return;

      const totalPages = this.getTotalLinePages();
      if (this.lineSlotPage >= totalPages) {
        this.lineSlotPage = totalPages - 1;
      } else if (this.lineSlotPage < 0) {
        this.lineSlotPage = 0;
      }

      const startSlot = this.lineSlotPage * 10 + 1;
      const endSlot = Math.min(this.availableLines, (this.lineSlotPage + 1) * 10);

      const pageBtn = document.getElementById('btnLinePageToggle');
      if (pageBtn) {
        if (totalPages > 1) {
          pageBtn.classList.remove('hidden');
          pageBtn.textContent = `${startSlot}~${endSlot} ▸`;
          pageBtn.title = `10단위 호선 페이지 전환 (${this.lineSlotPage + 1}/${totalPages}페이지 · \` 또는 Tab · 우클릭 이전 페이지)`;
        } else {
          pageBtn.classList.add('hidden');
        }
      }

      if (this._renderedSlotCount !== this.availableLines || this._renderedSlotPage !== this.lineSlotPage) {
        container.innerHTML = '';
        for (let s = startSlot; s <= endSlot; s++) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.id = `lineSlotBtn_${s}`;
          btn.className = 'line-slot-btn';
          btn.style.setProperty('--slot-color', this.getSlotColor(s));
          btn.onclick = () => this.selectLineSlot(s);
          btn.oncontextmenu = (e) => {
            e.preventDefault();
            this.deleteLine(s);
          };
          container.appendChild(btn);
        }
        this._renderedSlotCount = this.availableLines;
        this._renderedSlotPage = this.lineSlotPage;
      }

      for (let s = startSlot; s <= endSlot; s++) {
        const btn = document.getElementById(`lineSlotBtn_${s}`);
        if (!btn) continue;
        const line = this.getLineBySlot(s);
        const isBuilt = Boolean(line);
        const isCircular = Boolean(line && line.isCircular);
        const isSelected = this.activeLineSlot === s;
        const keyHint = this.getSlotShortcutDigit(s);

        const trainCountOnLine = isBuilt ? this.trains.filter(t => t.lineId === line.id).length : 0;
        btn.classList.toggle('is-built', isBuilt);
        btn.classList.toggle('is-selected', isSelected);
        btn.textContent = isCircular ? `${s}↻` : `${s}`;
        btn.title = isCircular
          ? `${s}호선 (순환 · 열차 ${trainCountOnLine}대 · 숫자 ${keyHint} / 우클릭 철거)`
          : (isBuilt ? `${s}호선 연장 (열차 ${trainCountOnLine}대 · 숫자 ${keyHint} / 우클릭 철거)` : `${s}호선 신설 대기 (숫자 ${keyHint})`);
      }
    }

    updateHUD() {
      const currentDay = this.getCurrentDay();
      const totalSec = Math.floor(((this.simTime % 86400) + 86400) % 86400);
      const hours = String(Math.floor(totalSec / 3600)).padStart(2, '0');
      const mins = String(Math.floor((totalSec % 3600) / 60)).padStart(2, '0');
      document.getElementById('timeDisplay').textContent = `Day ${currentDay} · ${hours}:${mins}`;

      const mapBadge = document.getElementById('mapExpandBadge');
      if (mapBadge) {
        if (this.playArea.expansionWeek > 0) {
          const metrics = this.getPlayAreaMetrics();
          mapBadge.classList.remove('hidden');
          mapBadge.textContent = `지도 +${metrics.expandPct}%`;
          mapBadge.title = `제 ${this.playArea.expansionWeek}주차 도시 확장 (주간 가로·세로 +1/6)`;
        } else {
          mapBadge.classList.add('hidden');
        }
      }

      document.getElementById('passengersDisplay').textContent = this.totalArrivedPassengers.toLocaleString();
      document.getElementById('scoreDisplay').textContent = this.score.toLocaleString();

      this.renderLineSlotButtons();

      const totalTrains = this.availableTrains + this.extraPendingTrains + this.trains.length;
      const trainCap = this.getTrainMaxCapacity();

      document.getElementById('resLineCount').textContent = `${this.lines.length}/${this.availableLines}`;
      document.getElementById('resBridgeCount').textContent = this.availableBridges;
      document.getElementById('resTunnelCount').textContent = this.availableTunnels;
      document.getElementById('resTrainCount').textContent = totalTrains;
      const carriageEl = document.getElementById('resCarriageCount');
      if (carriageEl) carriageEl.textContent = `${trainCap}명`;

      this.setBadgeAvailability(document.getElementById('resBridgeBadge'), this.availableBridges > 0);
      this.setBadgeAvailability(document.getElementById('resTunnelBadge'), this.availableTunnels > 0);
      this.setBadgeAvailability(document.getElementById('resTrainBadge'), totalTrains > 0);
      this.setBadgeAvailability(document.getElementById('resCarriageBadge'), trainCap > 0);

      const railBridgeCount = document.getElementById('railBridgeCount');
      const railTunnelCount = document.getElementById('railTunnelCount');
      const btnToolBridge = document.getElementById('btnToolBridge');
      const btnToolTunnel = document.getElementById('btnToolTunnel');

      if (railBridgeCount) {
        railBridgeCount.textContent = this.availableBridges;
        railBridgeCount.classList.toggle('is-empty', this.availableBridges <= 0);
      }
      if (btnToolBridge) {
        btnToolBridge.classList.toggle('is-empty', this.availableBridges <= 0);
      }
      if (railTunnelCount) {
        railTunnelCount.textContent = this.availableTunnels;
        railTunnelCount.classList.toggle('is-empty', this.availableTunnels <= 0);
      }
      if (btnToolTunnel) {
        btnToolTunnel.classList.toggle('is-empty', this.availableTunnels <= 0);
      }

      this.updateWarningBanner();
      this.updateInspector();
      this.updateSandboxAdminStats();
    }

    updateInspector() {
      const panel = document.getElementById('inspectorPanel');
      const primaryEl = document.getElementById('inspectLinePrimary');
      const secondaryEl = document.getElementById('inspectLineSecondary');
      if (!panel || !primaryEl || !secondaryEl) return;

      const hovered = this.hoveredStation ? this.stations.find(s => s.id === this.hoveredStation.id) : null;
      const selected = this.selectedStation ? this.stations.find(s => s.id === this.selectedStation.id) : null;
      const st = hovered || selected;

      if (!st) {
        panel.classList.add('hidden');
        return;
      }

      panel.classList.remove('hidden');

      const shapeName = st.shape === SHAPES.CIRCLE ? '원형' : (st.shape === SHAPES.TRIANGLE ? '삼각형' : '사각형');
      const count = st.passengers.length;
      const warnStage = this.getStationWarningStage(count);

      let statusLabel = '정상';
      primaryEl.classList.remove('is-warn-1', 'is-warn-2', 'is-warn-3');
      if (warnStage === 3) {
        statusLabel = '3차 경고';
        primaryEl.classList.add('is-warn-3');
      } else if (warnStage === 2) {
        statusLabel = '2차 경고';
        primaryEl.classList.add('is-warn-2');
      } else if (warnStage === 1) {
        statusLabel = '1차 경고';
        primaryEl.classList.add('is-warn-1');
      }

      primaryEl.textContent = `${st.name} (${shapeName}) · 대기 ${count}/${CONFIG.station.maxPassengers}명 · ${statusLabel}`;

      const connectedLines = this.lines.filter(l => l.stationIds.includes(st.id));
      const lineSummary = connectedLines.length === 0
        ? '없음'
        : connectedLines.map(l => (l.isCircular ? `${l.name}(순환)` : l.name)).join(', ');
      secondaryEl.textContent = `경유 노선: ${lineSummary}`;
    }

    logEvent(text) {
      this.eventLogs.unshift(text);
      if (this.eventLogs.length > 20) this.eventLogs.pop();
      const el = document.getElementById('eventLogText');
      if (el) el.textContent = text;
    }

    showToast(msg, tone = '') {
      const toast = document.getElementById('toastMessage');
      if (toast) {
        toast.textContent = msg;
        toast.classList.remove('hidden', 'toast-warn-1', 'toast-warn-2', 'toast-warn-3');
        if (tone) {
          toast.classList.add(`toast-${tone}`);
        }
        clearTimeout(this._toastTimer);
        this._toastTimer = setTimeout(() => {
          toast.classList.add('hidden');
        }, 2800);
      }
    }
  }

  // ==========================================================================
  // 12. 부트스트랩 및 루프 실행
  // ==========================================================================
  window.addEventListener('DOMContentLoaded', () => {
    const canvas = document.getElementById('gameCanvas');
    const game = new SubwayGame(canvas);

    let lastTime = performance.now();
    let frameTick = 0;
    function loop(now) {
      const dt = Math.min((now - lastTime) / 1000, 0.1);
      lastTime = now;

      game.update(dt);
      game.render();
      if ((++frameTick % 6) === 0) {
        game.refreshCursor();
      }

      requestAnimationFrame(loop);
    }
    requestAnimationFrame(loop);
  });
})();
