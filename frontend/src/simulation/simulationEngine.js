export const COOKING_STAGES = [
  'Ingredient Preparation',
  'Cooking Started',
  'Cooking In Progress',
  'Cooking Completed',
  'Serving Ready',
  'Distribution In Progress',
  'Distribution Completed',
];

export const ZONE_INFO = {
  entrance: { id: 'entrance', name: 'Entrance', desc: 'Two IR sensors at the door count who comes in and who leaves.' },
  queue: { id: 'queue', name: 'Serving counters', desc: 'The line and the steel serving counters.' },
  dining: { id: 'dining', name: 'Dining hall', desc: 'Six-seater tables. Tap a student to change what they’re doing.' },
  kitchen: { id: 'kitchen', name: 'Kitchen', desc: 'Gas stoves, vessels and the prep counter.' },
  storage: { id: 'storage', name: 'Store', desc: 'Rice, dal and oil. An HC-SR04 sensor reads the level, a DHT22 reads heat and damp.' },
  waste: { id: 'waste', name: 'Waste', desc: 'The bin sits on an HX711 scale that weighs what’s thrown away.' },
  pg: { id: 'pg', name: 'PG parcels', desc: 'Parcels for PGs are portioned by an SG90 servo and sent out here.' },
  iot: { id: 'iot', name: 'Sensor hub', desc: 'The ESP32 board that collects every sensor reading.' },
};

export const INITIAL_OBJECTS = [
  // Dining Tables (6-seater Indian hostel steel/wood tables)
  { id: 'table-1', type: 'table', label: 'Dining Table 1', zone: 'dining', pos: [-5.5, 0, 2.5], rot: [0, 0, 0], scale: 1 },
  { id: 'table-2', type: 'table', label: 'Dining Table 2', zone: 'dining', pos: [-1.0, 0, 2.5], rot: [0, 0, 0], scale: 1 },
  { id: 'table-3', type: 'table', label: 'Dining Table 3', zone: 'dining', pos: [-5.5, 0, 6.0], rot: [0, 0, 0], scale: 1 },
  { id: 'table-4', type: 'table', label: 'Dining Table 4', zone: 'dining', pos: [-1.0, 0, 6.0], rot: [0, 0, 0], scale: 1 },
  // Serving Counters
  { id: 'counter-1', type: 'counter', label: 'Serving Counter 1', zone: 'queue', pos: [-3.5, 0, -2.0], rot: [0, 0, 0], scale: 1 },
  { id: 'counter-2', type: 'counter', label: 'Serving Counter 2', zone: 'queue', pos: [1.0, 0, -2.0], rot: [0, 0, 0], scale: 1 },
  // Kitchen Equipment
  { id: 'stove-1', type: 'stove', label: 'Commercial Gas Burner 1', zone: 'kitchen', pos: [-5.0, 0, -6.5], rot: [0, 0, 0], scale: 1 },
  { id: 'stove-2', type: 'stove', label: 'Commercial Gas Burner 2', zone: 'kitchen', pos: [-2.0, 0, -6.5], rot: [0, 0, 0], scale: 1 },
  { id: 'prep-1', type: 'prep_table', label: 'Kitchen Prep Counter', zone: 'kitchen', pos: [1.5, 0, -6.2], rot: [0, 0, 0], scale: 1 },
  // Storage Containers (Ultrasonic)
  { id: 'bin-rice', type: 'storage_drum', label: 'Rice Drum (HC-SR04)', zone: 'storage', pos: [7.0, 0, -6.5], rot: [0, 0, 0], scale: 1 },
  { id: 'bin-dal', type: 'storage_drum', label: 'Dal Drum (HC-SR04)', zone: 'storage', pos: [8.8, 0, -6.5], rot: [0, 0, 0], scale: 1 },
  { id: 'bin-oil', type: 'storage_drum', label: 'Oil & Dry Shelf', zone: 'storage', pos: [10.6, 0, -6.5], rot: [0, 0, 0], scale: 1 },
  // Waste Load Cell Station
  { id: 'waste-1', type: 'waste_bin', label: 'HX711 Waste Bin', zone: 'waste', pos: [6.0, 0, 5.5], rot: [0, 0, 0], scale: 1 },
  // PG Dispatch & Servo
  { id: 'pg-1', type: 'pg_counter', label: 'PG Dispatch Counter', zone: 'pg', pos: [8.5, 0, 0.5], rot: [0, 0, 0], scale: 1 },
  { id: 'servo-1', type: 'servo', label: 'SG90 Portion Servo', zone: 'pg', pos: [8.5, 1.05, 1.5], rot: [0, 0, 0], scale: 1 },
  // Entrance IR & ESP32
  { id: 'ir-gate', type: 'ir_gate', label: 'IR Gate (Sensor A & B)', zone: 'entrance', pos: [-9.5, 0, 4.0], rot: [0, 0, 0], scale: 1 },
  { id: 'esp32-1', type: 'esp32', label: 'ESP32-KITCHEN-01 Hub', zone: 'iot', pos: [4.2, 0, -2.0], rot: [0, 0, 0], scale: 1 },
];

export function createInitialAgents(count = 16) {
  const states = ['outside', 'entering', 'queueing', 'collecting', 'walking_to_table', 'sitting', 'eating', 'leaving'];
  const agents = [];
  for (let i = 0; i < count; i++) {
    const st = states[i % states.length];
    const tableIdx = i % 4;
    const tablePositions = [
      [-5.5, 2.5],
      [-1.0, 2.5],
      [-5.5, 6.0],
      [-1.0, 6.0],
    ];
    const [tx, tz] = tablePositions[tableIdx];
    const seatOffset = (i % 2 === 0 ? -1.1 : 1.1);
    let pos = [-11.5, 0, 4.0];
    if (st === 'entering') pos = [-9.0, 0, 4.0];
    else if (st === 'queueing') pos = [-5.0 + (i % 4) * 0.9, 0, 0.2];
    else if (st === 'collecting') pos = [-3.0, 0, -1.0];
    else if (st === 'walking_to_table') pos = [tx, 0, 1.0];
    else if (st === 'sitting' || st === 'eating') pos = [tx + seatOffset, 0, tz + (i % 3 === 0 ? -0.9 : 0.9)];
    else if (st === 'leaving') pos = [-8.0, 0, 5.2];

    agents.push({
      id: `agent-${i + 1}`,
      label: `Rep. Student #${i + 1}`,
      state: st,
      diningMode: i % 5 === 0 ? 'takeaway' : 'onsite',
      pos,
      target: [tx + seatOffset, 0, tz],
      tableIdx,
    });
  }
  return agents;
}

export const SCENARIOS = [
  { id: 'A', name: 'Scenario A: Attendance Surge', desc: '45 extra students walk in and the line backs up.' },
  { id: 'B', name: 'Scenario B: Low Inventory', desc: 'The rice and dal drums drop below 15%.' },
  { id: 'C', name: 'Scenario C: Excessive Food Waste', desc: 'The scale reads 14.5 kg in the bin.' },
  { id: 'D', name: 'Scenario D: High Storage Temp', desc: 'The dry store climbs to 36.5°C.' },
  { id: 'E', name: 'Scenario E: High Humidity', desc: 'Humidity hits 86% and the grain could spoil.' },
  { id: 'F', name: 'Scenario F: ESP32 Disconnection', desc: 'The kitchen sensor hub goes offline.' },
  { id: 'G', name: 'Scenario G: Faulty Sensor Reading', desc: 'The store sensor sends an impossible reading.' },
  { id: 'H', name: 'Scenario H: Servo Motor Failure', desc: 'The portion dispenser jams halfway.' },
  { id: 'I', name: 'Scenario I: Increased PG Demand', desc: 'PG parcels jump to 40 and have to be split with the hostel.' },
  { id: 'J', name: 'Scenario J: Low Declaration Coverage', desc: 'Only 22% of students reply, so the forecast fills the gap.' },
  { id: 'K', name: 'Scenario K: Queue Congestion', desc: '12 students a minute arrive with one counter open.' },
  { id: 'L', name: 'Scenario L: Plate Return Shortage', desc: '62 plates go out and only 14 come back.' },
];

export function createInitialSimState() {
  return {
    mode: 'SIMULATION', // EXPLORE | EDIT | SIMULATION
    running: true,
    speed: 1,
    agentMode: 'AUTOMATIC', // AUTOMATIC | MANUAL
    lowPerfMode: false,
    reducedMotion: false,
    guidedStep: null,
    selectedZone: 'dining',
    selectedObjectId: null,
    selectedAgentId: null,

    // Attendance & Bidirectional IR
    ir: {
      sensorAOnline: true,
      sensorBOnline: true,
      entries: 46,
      exits: 12,
      occupancy: 34,
      lastEvent: 'ENTRY (A → B)',
      lastTimestamp: new Date().toISOString(),
      duplicateBlocked: 0,
      invalidSequences: 0,
      lastTrigger: null,
    },

    // Plate Tracking
    plates: {
      issued: 48,
      returned: 22,
      lastIssueAt: new Date().toISOString(),
      lastReturnAt: new Date().toISOString(),
    },

    // ESP32 Telemetry
    esp32: {
      deviceId: 'ESP32-KITCHEN-01',
      operatingMode: 'SOFTWARE_SIMULATION', // SOFTWARE_SIMULATION | HARDWARE_LIVE | OFFLINE
      sequenceNumber: Math.floor(Date.now() / 1000),
      lastComm: new Date().toISOString(),
      errorCount: 0,
    },

    // HC-SR04 Ultrasonic Storage (cm)
    ultrasonic: {
      containerHeightCm: 100,
      measuredDistanceCm: 28,
      calibrationOffsetCm: 2,
      lowStockPct: 25,
      sensorStatus: 'normal', // normal | faulty | offline
    },

    // DHT22 Temp & Humidity
    dht22: {
      tempC: 24.5,
      humidityPct: 54.0,
      tempThresholdC: 32.0,
      humThresholdPct: 75.0,
      sensorStatus: 'normal', // normal | warning | critical | offline | faulty
    },

    // HX711 Load Cell & Moisture
    waste: {
      foodPreparedServings: 72,
      foodServedServings: 62,
      remainingServings: 10,
      recordedWasteKg: 2.4,
      unit: 'kg',
      moisturePct: 38,
      moistureStatus: 'normal', // dry | normal | wet | faulty | offline
    },

    // SG90 Servo
    servo: {
      angle: 0,
      minAngle: 0,
      maxAngle: 120,
      state: 'closed', // closed | opening | open | dispensing | faulty
    },

    // Kitchen 7-Stage & PG Distribution
    kitchen: {
      mealSession: 'lunch',
      stageIndex: 3, // Cooking Completed
      plannedPortions: 67,
      preparedPortions: 72,
      hostelAllocated: 48,
      pgAllocated: 18,
      pgDispatched: 10,
      inventoryConsumedKey: null,
    },

    // Crowd & Queue
    crowd: {
      arrivalRatePerMin: 5,
      counters: 2,
      serviceRatePerCounter: 3.5,
      queueLength: 4,
      studentsServed: 48,
      totalSeats: 24,
    },

    alerts: [],
    eventLog: [
      { id: 1, time: new Date().toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }), source: 'SIMULATION', text: 'The simulation started.' },
    ],
  };
}
