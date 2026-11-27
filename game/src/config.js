// Skyline Courier — every tuning number and colour in one place. The game renders at a fixed
// 1280x720 logical field and the renderer scales it to the window, so no rule below depends on
// the screen size. Distances are metres, speeds metres per second, angles radians.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

export const PLANE = {
  /** Top speed at full throttle, and the slowest the courier will fly. */
  maxSpeed: 132,
  minSpeed: 34,
  /** How fast the nose follows the stick, and the steepest bank and climb. */
  turnRate: 0.62,
  maxBank: 0.85,
  maxPitch: 0.42,
  /** How quickly bank and pitch ease toward the stick's demand. */
  bankEase: 3.2,
  pitchEase: 2.6,
  /** Sink rate when the throttle is closed, and the climb the engine can hold. */
  sinkRate: 9,
};

/** Lives, and the fuel the courier starts with. */
export const LIVES = 3;
export const FUEL_START = 150;
export const FUEL_PER_RING = 14;

/** The course: eight rings down the valley, then the runway at the end of it. */
export const COURSE = {
  ringCount: 8,
  firstRingZ: 420,
  ringSpacing: 430,
  ringRadius: 15,
  ringPoints: 500,
  /** The runway the courier must land on after the last ring. */
  runwayZ0: 4150,
  runwayZ1: 4650,
  runwayHalfWidth: 15,
  /** A landing counts when the wheels are this low, slow and close to the centreline. */
  landMaxAlt: 3.5,
  landMaxSpeed: 74,
  landMaxOffset: 12,
};

/** The valley the course winds through: centreline, walls and the river beside it. */
export const VALLEY = {
  centreAmp1: 46,
  centreFreq1: 0.0038,
  centreAmp2: 26,
  centreFreq2: 0.0013,
  wallStart: 70,
  wallFull: 240,
  wallHeight: 95,
  hillAmp: 16,
  riverHalfWidth: 13,
  riverDepth: -3,
};

/** The voxel terrain renderer's reach and detail. */
export const TERRAIN = {
  columns: 176,
  maxDepth: 620,
  /** The heightmap cache: metres per cell, and how far it reaches in each direction. */
  cell: 8,
  spanX: 460,
  spanZ: 5200,
};

/** A ring the courier has just flown through flashes for this long. */
export const FLASH_SECONDS = 0.9;

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'skyline-courier.best';

export const PALETTE = {
  skyTop: '#2f6fb4',
  skyMid: '#7fb2dd',
  skyLow: '#cfe6f2',
  sun: '#fff3c4',
  sunCore: '#fffbe8',
  fog: '#cfe0ea',
  grassNear: '#4d8a3f',
  grassFar: '#6da055',
  meadow: '#8fae4e',
  rock: '#8d8578',
  rockFar: '#a89f8d',
  snow: '#eef2f4',
  sand: '#d9c48a',
  water: '#2f7fb8',
  waterFar: '#5d9ec9',
  runway: '#3a3f46',
  runwayEdge: '#f2f2e8',
  ring: '#ffb020',
  ringNext: '#ffcf4d',
  ringDone: '#37d67a',
  planeBody: '#e8452c',
  planeWing: '#f5f0e6',
  planeTrim: '#1f6fb2',
  glass: '#bfe6f5',
  hudText: '#f4f8fb',
  hudDim: '#b9c9d4',
  hudAmber: '#ffb020',
  hudRed: '#ff5a4e',
  panel: 'rgba(10, 22, 34, 0.62)',
  panelEdge: 'rgba(255, 255, 255, 0.28)',
  title: '#ffffff',
  titleSub: '#d7e6f2',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
export const FONT_DISPLAY = '"Trebuchet MS", system-ui, sans-serif';
