import { lazy, Suspense, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Brain,
  Camera,
  ChefHat,
  Copy,
  Cpu,
  FlaskConical,
  Pause,
  Play,
  Plus,
  Redo2,
  RotateCcw,
  Save,
  Trash2,
  Undo2,
  Users,
} from 'lucide-react';
import { apiRequest } from '../api/client';
import {
  COOKING_STAGES,
  INITIAL_OBJECTS,
  SCENARIOS,
  ZONE_INFO,
  createInitialAgents,
  createInitialSimState,
} from '../simulation/simulationEngine';

const MessDigitalTwin3D = lazy(() => import('../simulation/MessDigitalTwin3D'));

const GUIDED_STEPS = [
  { title: '1. Entrance & Bidirectional IR', zone: 'entrance', tab: 'sensors', tip: 'Trigger Sensor A → B for ENTRY or B → A for EXIT. Occupancy never goes negative.' },
  { title: '2. Queue, Serving & Plate Tracking', zone: 'queue', tab: 'sensors', tip: 'Issue and return plates, adjust counter count, and observe queue wait time.' },
  { title: '3. Storage HC-SR04 & DHT22', zone: 'storage', tab: 'sensors', tip: 'Adjust ultrasonic distance and DHT22 temperature/humidity to trigger storage alerts.' },
  { title: '4. Kitchen 7-Stage & PG Servo', zone: 'pg', tab: 'kitchen', tip: 'Advance kitchen cooking stages, allocate PG parcels, and operate the SG90 servo.' },
  { title: '5. Waste HX711 & Moisture', zone: 'waste', tab: 'sensors', tip: 'Simulate waste weighing on the HX711 load cell and calculate waste percentage.' },
  { title: '6. AI Forecast & Scenario Lab', zone: 'iot', tab: 'scenarios', tip: 'Compare real ML demand forecast with simulated attendance and run Scenarios A–L.' },
];

export default function SimulationCentrePage() {
  const [simState, setSimState] = useState(createInitialSimState);
  const [objects, setObjects] = useState(INITIAL_OBJECTS);
  const [history, setHistory] = useState([INITIAL_OBJECTS]);
  const [historyIdx, setHistoryIdx] = useState(0);
  const [agents, setAgents] = useState(() => createInitialAgents(16));
  const [transformMode, setTransformMode] = useState('translate');
  const [cameraResetKey, setCameraResetKey] = useState(0);
  const [rightTab, setRightTab] = useState('zone');
  const [addType, setAddType] = useState('table');
  const [liveForecast, setLiveForecast] = useState(null);
  const [simInvResult, setSimInvResult] = useState(null);
  const [toast, setToast] = useState('');

  const addLog = (text, source = simState.esp32.operatingMode === 'HARDWARE_LIVE' ? 'HARDWARE_LIVE' : 'SIMULATION') => {
    setSimState((prev) => ({
      ...prev,
      eventLog: [{ id: Date.now() + Math.random(), time: new Date().toLocaleTimeString(), source, text }, ...prev.eventLog.slice(0, 29)],
    }));
  };

  const addAlert = (severity, title) => {
    setSimState((prev) => ({
      ...prev,
      alerts: [{ id: Date.now() + Math.random(), severity, title, status: 'active', time: new Date().toLocaleTimeString() }, ...prev.alerts.slice(0, 14)],
    }));
  };

  const pushObjectsHistory = (nextObjs) => {
    const sliced = history.slice(0, historyIdx + 1);
    const updated = [...sliced, nextObjs];
    setHistory(updated);
    setHistoryIdx(updated.length - 1);
    setObjects(nextObjs);
  };

  // Automatic Simulation Tick
  useEffect(() => {
    if (!simState.running || simState.mode !== 'SIMULATION') return;
    const intervalMs = Math.max(400, Math.round(1400 / simState.speed));
    const timer = setInterval(() => {
      setSimState((prev) => {
        const cap = prev.crowd.counters * prev.crowd.serviceRatePerCounter;
        const nextQueue = Math.max(0, Math.min(35, Math.round(prev.crowd.queueLength + (prev.crowd.arrivalRatePerMin - cap) * 0.25)));
        return {
          ...prev,
          crowd: {
            ...prev.crowd,
            queueLength: nextQueue,
            studentsServed: prev.crowd.studentsServed + Math.max(0, Math.round(cap * 0.2)),
          },
        };
      });
    }, intervalMs);
    return () => clearInterval(timer);
  }, [simState.running, simState.mode, simState.speed]);

  // Fetch real ML forecast from existing backend
  const fetchBackendForecast = async () => {
    try {
      const today = new Date().toISOString().slice(0, 10);
      const res = await apiRequest('/api/manager/forecast', {
        method: 'POST',
        body: JSON.stringify({
          meal_date: today,
          session_code: simState.kitchen.mealSession,
          is_holiday: false,
          is_exam_period: false,
          is_special_event: false,
        }),
      });
      setLiveForecast(res);
      addLog(`Fetched backend ML forecast: ${res.recommended_preparation} servings (${res.participation_coverage}% coverage).`);
    } catch (e) {
      setToast(e.message);
    }
  };

  useEffect(() => {
    fetchBackendForecast();
  }, [simState.kitchen.mealSession]);

  // Edit mode object helpers
  const handleTransformEnd = (id, patch) => {
    const next = objects.map((o) => (o.id === id ? { ...o, ...patch } : o));
    pushObjectsHistory(next);
  };

  const handleAddObject = () => {
    const id = `${addType}-${Date.now().toString().slice(-4)}`;
    const newObj = {
      id,
      type: addType,
      label: `New ${addType.replace('_', ' ')}`,
      zone: addType === 'table' ? 'dining' : addType === 'storage_drum' ? 'storage' : addType === 'waste_bin' ? 'waste' : 'queue',
      pos: [0, 0, 0],
      rot: [0, 0, 0],
      scale: 1,
    };
    pushObjectsHistory([...objects, newObj]);
    setSimState((p) => ({ ...p, selectedObjectId: id }));
    addLog(`Added 3D object: ${newObj.label}`);
  };

  const handleDuplicateObject = () => {
    const sel = objects.find((o) => o.id === simState.selectedObjectId);
    if (!sel) return;
    const copy = { ...sel, id: `${sel.type}-${Date.now().toString().slice(-4)}`, label: `${sel.label} Copy`, pos: [sel.pos[0] + 1.2, sel.pos[1], sel.pos[2] + 1.2] };
    pushObjectsHistory([...objects, copy]);
    setSimState((p) => ({ ...p, selectedObjectId: copy.id }));
  };

  const handleDeleteObject = () => {
    if (!simState.selectedObjectId) return;
    pushObjectsHistory(objects.filter((o) => o.id !== simState.selectedObjectId));
    setSimState((p) => ({ ...p, selectedObjectId: null }));
  };

  const handleSaveLayout = async () => {
    try {
      await apiRequest('/api/simulation/layout/save', { method: 'POST', body: JSON.stringify({ objects }) });
      setToast('3D layout saved to database.');
    } catch (e) {
      setToast(e.message);
    }
  };

  const handleLoadLayout = async () => {
    try {
      const res = await apiRequest('/api/simulation/layout/load');
      if (res.objects && res.objects.length > 0) {
        pushObjectsHistory(res.objects);
        setToast(`Loaded saved layout (${res.objects.length} objects).`);
      } else {
        setToast('No saved layout found; keeping default.');
      }
    } catch (e) {
      setToast(e.message);
    }
  };

  // Bidirectional IR Simulation
  const triggerIR = async (kind) => {
    if (!simState.ir.sensorAOnline || !simState.ir.sensorBOnline) {
      addAlert('warning', 'IR Sensor offline: cannot register sequence.');
      addLog('IR trigger ignored — sensor disconnected.');
      return;
    }
    if (kind === 'duplicate') {
      setSimState((p) => ({ ...p, ir: { ...p.ir, duplicateBlocked: p.ir.duplicateBlocked + 1, lastEvent: 'DUPLICATE BLOCKED (Debounced)' } }));
      addLog('Duplicate IR trigger blocked by debounce logic.');
      return;
    }
    if (kind === 'invalid') {
      setSimState((p) => ({ ...p, ir: { ...p.ir, invalidSequences: p.ir.invalidSequences + 1, lastEvent: 'INVALID SEQUENCE (A only)' } }));
      addLog('Invalid IR sequence detected (missing Sensor B confirmation).');
      return;
    }
    const isEntry = kind === 'entry';
    setSimState((p) => {
      const nextOcc = isEntry ? p.ir.occupancy + 1 : Math.max(0, p.ir.occupancy - 1);
      return {
        ...p,
        ir: {
          ...p.ir,
          entries: isEntry ? p.ir.entries + 1 : p.ir.entries,
          exits: !isEntry ? p.ir.exits + 1 : p.ir.exits,
          occupancy: nextOcc,
          lastEvent: isEntry ? 'ENTRY (A → B)' : 'EXIT (B → A)',
          lastTimestamp: new Date().toISOString(),
        },
        esp32: { ...p.esp32, sequenceNumber: p.esp32.sequenceNumber + 1, lastComm: new Date().toISOString() },
      };
    });
    addLog(isEntry ? 'IR Gate: Valid ENTRY (Sensor A → B)' : 'IR Gate: Valid EXIT (Sensor B → A)');
    if (simState.esp32.operatingMode !== 'OFFLINE') {
      apiRequest('/api/hardware/telemetry', {
        method: 'POST',
        body: JSON.stringify({
          device_id: simState.esp32.deviceId,
          sensor_id: isEntry ? 'IR-A-B' : 'IR-B-A',
          sensor_type: isEntry ? 'IR_ENTRY' : 'IR_EXIT',
          reading: 1,
          unit: 'event',
          timestamp: new Date().toISOString(),
          status: 'active',
          source: simState.esp32.operatingMode === 'HARDWARE_LIVE' ? 'HARDWARE_LIVE' : 'SIMULATION',
          sequence_number: simState.esp32.sequenceNumber + 1,
        }),
      }).catch(() => {});
    }
  };

  // ESP32 Mode Sync
  const setEsp32Mode = async (mode) => {
    setSimState((p) => ({ ...p, esp32: { ...p.esp32, operatingMode: mode, lastComm: new Date().toISOString() } }));
    addLog(`ESP32 operating mode switched to ${mode}.`, mode === 'HARDWARE_LIVE' ? 'HARDWARE_LIVE' : 'SIMULATION');
    try {
      await apiRequest('/api/hardware/sync', {
        method: 'POST',
        body: JSON.stringify({ session_code: simState.kitchen.mealSession, operating_mode: mode }),
      });
    } catch {
      // ignore
    }
  };

  // Simulated Inventory Consumption (idempotent)
  const runSimulatedInventory = async () => {
    const key = `sim-${simState.kitchen.mealSession}-${simState.kitchen.preparedPortions}-${simState.kitchen.stageIndex}`;
    try {
      const res = await apiRequest('/api/simulation/inventory-preview', {
        method: 'POST',
        body: JSON.stringify({
          session_code: simState.kitchen.mealSession,
          prepared_servings: simState.kitchen.preparedPortions,
          idempotency_key: key,
        }),
      });
      setSimInvResult(res);
      addLog(
        res.idempotent_replay
          ? `Idempotent replay prevented duplicate inventory deduction (${key}).`
          : `Calculated simulated ingredient consumption for ${simState.kitchen.preparedPortions} servings.`
      );
    } catch (e) {
      setToast(e.message);
    }
  };

  // Scenario Runner (A - L)
  const applyScenario = (scenarioId) => {
    const base = createInitialSimState();
    let patch = { ...base };
    switch (scenarioId) {
      case 'A':
        patch.ir = { ...base.ir, entries: 112, exits: 18, occupancy: 94, lastEvent: 'SURGE ENTRY (A → B)' };
        patch.crowd = { ...base.crowd, arrivalRatePerMin: 11, queueLength: 16 };
        addAlert('warning', 'Scenario A: Attendance surge (+45 walk-ins)');
        break;
      case 'B':
        patch.ultrasonic = { ...base.ultrasonic, measuredDistanceCm: 88 };
        addAlert('critical', 'Scenario B: HC-SR04 Low Inventory (12% remaining)');
        break;
      case 'C':
        patch.waste = { ...base.waste, recordedWasteKg: 14.5, foodPreparedServings: 80, foodServedServings: 58, remainingServings: 22 };
        addAlert('critical', 'Scenario C: Excessive Food Waste recorded (14.5 kg)');
        break;
      case 'D':
        patch.dht22 = { ...base.dht22, tempC: 36.5, sensorStatus: 'critical' };
        addAlert('critical', 'Scenario D: High Storage Temp (36.5°C > 32°C)');
        break;
      case 'E':
        patch.dht22 = { ...base.dht22, humidityPct: 86.0, sensorStatus: 'critical' };
        addAlert('warning', 'Scenario E: High Storage Humidity (86% > 75%)');
        break;
      case 'F':
        patch.esp32 = { ...base.esp32, operatingMode: 'OFFLINE', errorCount: 1 };
        addAlert('critical', 'Scenario F: ESP32-KITCHEN-01 disconnected (OFFLINE)');
        break;
      case 'G':
        patch.ultrasonic = { ...base.ultrasonic, measuredDistanceCm: 999, sensorStatus: 'faulty' };
        addAlert('critical', 'Scenario G: Faulty HC-SR04 reading (999 cm out-of-range)');
        break;
      case 'H':
        patch.servo = { ...base.servo, angle: 45, state: 'faulty' };
        addAlert('critical', 'Scenario H: SG90 Servo Motor stalled at 45°');
        break;
      case 'I':
        patch.kitchen = { ...base.kitchen, preparedPortions: 85, hostelAllocated: 45, pgAllocated: 40, pgDispatched: 28 };
        break;
      case 'J':
        addAlert('warning', 'Scenario J: Low declaration coverage (22%) — ML bridges gap');
        break;
      case 'K':
        patch.crowd = { ...base.crowd, arrivalRatePerMin: 12, counters: 1, queueLength: 20 };
        addAlert('warning', 'Scenario K: Queue congestion (1 counter, 20 waiting)');
        break;
      case 'L':
        patch.plates = { ...base.plates, issued: 62, returned: 14 };
        addAlert('warning', 'Scenario L: Plate return shortage (48 plates unreturned)');
        break;
      default:
        break;
    }
    setSimState((prev) => ({
      ...patch,
      alerts: prev.alerts,
      eventLog: [
        { id: Date.now(), time: new Date().toLocaleTimeString(), source: 'SIMULATION', text: `Activated Scenario ${scenarioId}` },
        ...prev.eventLog.slice(0, 25),
      ],
    }));
  };

  // Derived Calculations
  const fillHeightCm = Math.max(0, simState.ultrasonic.containerHeightCm - simState.ultrasonic.measuredDistanceCm);
  const storageLevelPct = simState.ultrasonic.sensorStatus === 'faulty' ? 0 : Math.min(100, Math.round((fillHeightCm / Math.max(1, simState.ultrasonic.containerHeightCm)) * 100));
  const platesInCirc = Math.max(0, simState.plates.issued - simState.plates.returned);
  const plateReturnPct = simState.plates.issued > 0 ? Math.round((simState.plates.returned / simState.plates.issued) * 100) : 0;
  const foodUtilPct = simState.waste.foodPreparedServings > 0 ? Math.round((simState.waste.foodServedServings / simState.waste.foodPreparedServings) * 100) : 0;
  const wastePct = simState.waste.foodPreparedServings > 0 ? ((simState.waste.recordedWasteKg / (simState.waste.foodPreparedServings * 0.35)) * 100).toFixed(1) : '0.0';
  const counterUtilPct = Math.round((simState.crowd.arrivalRatePerMin / Math.max(0.5, simState.crowd.counters * simState.crowd.serviceRatePerCounter)) * 100);
  const estWaitMin = (simState.crowd.queueLength / Math.max(0.5, simState.crowd.counters * simState.crowd.serviceRatePerCounter)).toFixed(1);

  const selectedObj = objects.find((o) => o.id === simState.selectedObjectId);
  const selectedAgent = agents.find((a) => a.id === simState.selectedAgentId);
  const zoneMeta = ZONE_INFO[simState.selectedZone] || ZONE_INFO.dining;

  return (
    <div className="space-y-5">
      {/* Header & Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div>
          <div className="flex items-center gap-2">
            <FlaskConical className="h-5 w-5 text-brand-600" />
            <h1 className="text-xl font-bold text-slate-900">SMART MESS SIMULATION CENTRE</h1>
            <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold uppercase text-amber-800">
              {simState.esp32.operatingMode.replace('_', ' ')}
            </span>
          </div>
          <p className="text-xs text-slate-500">
            Interactive 3D Hostel Mess Digital Twin · {agents.length} Representative Agents · Telemetry isolated from production records
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Mode Switcher */}
          <div className="flex rounded-lg bg-slate-100 p-1">
            {['EXPLORE', 'EDIT', 'SIMULATION'].map((m) => (
              <button
                key={m}
                onClick={() => setSimState((p) => ({ ...p, mode: m }))}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
                  simState.mode === m ? 'bg-slate-900 text-white' : 'text-slate-600'
                }`}
              >
                {m}
              </button>
            ))}
          </div>

          <button
            onClick={() => setSimState((p) => ({ ...p, running: !p.running }))}
            className="inline-flex items-center gap-1 rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-700"
          >
            {simState.running ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {simState.running ? 'Pause' : 'Start'}
          </button>

          <button
            onClick={() => { setSimState(createInitialSimState()); setAgents(createInitialAgents(16)); }}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reset
          </button>

          <select
            value={simState.speed}
            onChange={(e) => setSimState((p) => ({ ...p, speed: Number(e.target.value) }))}
            className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-semibold"
          >
            <option value={0.5}>0.5x Speed</option>
            <option value={1}>1x Speed</option>
            <option value={2}>2x Speed</option>
          </select>

          <button
            onClick={() => setCameraResetKey((k) => k + 1)}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Camera className="h-3.5 w-3.5" /> Reset Cam
          </button>

          <button
            onClick={() => setSimState((p) => ({ ...p, lowPerfMode: !p.lowPerfMode }))}
            className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold ${
              simState.lowPerfMode ? 'border-amber-400 bg-amber-50 text-amber-800' : 'border-slate-300 bg-white text-slate-700'
            }`}
          >
            {simState.lowPerfMode ? '2D Fallback On' : 'Low-Perf Mode'}
          </button>

          <button
            onClick={() => setSimState((p) => ({ ...p, guidedStep: p.guidedStep === null ? 0 : null }))}
            className="rounded-lg border border-brand-600 bg-brand-50 px-2.5 py-1.5 text-xs font-semibold text-brand-700"
          >
            {simState.guidedStep === null ? 'Guided Tour' : 'Exit Tour'}
          </button>
        </div>
      </div>

      {/* Guided Presentation Banner */}
      {simState.guidedStep !== null && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-brand-300 bg-brand-50 p-3.5 text-sm text-brand-900">
          <div>
            <strong>{GUIDED_STEPS[simState.guidedStep].title}:</strong> {GUIDED_STEPS[simState.guidedStep].tip}
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => {
                const next = (simState.guidedStep + 1) % GUIDED_STEPS.length;
                setSimState((p) => ({ ...p, guidedStep: next, selectedZone: GUIDED_STEPS[next].zone }));
                setRightTab(GUIDED_STEPS[next].tab);
              }}
              className="rounded-lg bg-brand-600 px-3 py-1 text-xs font-semibold text-white"
            >
              Next Step →
            </button>
          </div>
        </div>
      )}

      {toast && (
        <div className="flex items-center justify-between rounded-lg border border-blue-200 bg-blue-50 px-4 py-2 text-xs font-medium text-blue-800">
          <span>{toast}</span>
          <button onClick={() => setToast('')} className="font-bold">✕</button>
        </div>
      )}

      {/* Main 3D Viewport + Inspector */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Left: 3D Viewport + Edit Bar + KPIs */}
        <div className="space-y-4 lg:col-span-8">
          {simState.mode === 'EDIT' && (
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-3 text-xs">
              <span className="font-bold text-slate-700">3D Edit Controls:</span>
              {['translate', 'rotate', 'scale'].map((tm) => (
                <button
                  key={tm}
                  onClick={() => setTransformMode(tm)}
                  className={`rounded px-2.5 py-1 font-semibold capitalize ${transformMode === tm ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700'}`}
                >
                  {tm}
                </button>
              ))}
              <select value={addType} onChange={(e) => setAddType(e.target.value)} className="rounded border border-slate-300 px-2 py-1">
                <option value="table">Dining Table</option>
                <option value="counter">Serving Counter</option>
                <option value="storage_drum">Storage Drum</option>
                <option value="waste_bin">Waste Bin</option>
              </select>
              <button onClick={handleAddObject} className="inline-flex items-center gap-1 rounded bg-brand-600 px-2.5 py-1 font-semibold text-white">
                <Plus className="h-3.5 w-3.5" /> Add
              </button>
              <button disabled={!selectedObj} onClick={handleDuplicateObject} className="inline-flex items-center gap-1 rounded border border-slate-300 px-2 py-1 disabled:opacity-40">
                <Copy className="h-3.5 w-3.5" /> Dup
              </button>
              <button disabled={!selectedObj} onClick={handleDeleteObject} className="inline-flex items-center gap-1 rounded border border-red-200 px-2 py-1 text-red-600 disabled:opacity-40">
                <Trash2 className="h-3.5 w-3.5" /> Del
              </button>
              <button disabled={historyIdx <= 0} onClick={() => { setHistoryIdx(historyIdx - 1); setObjects(history[historyIdx - 1]); }} className="rounded border border-slate-300 p-1 disabled:opacity-40" title="Undo">
                <Undo2 className="h-3.5 w-3.5" />
              </button>
              <button disabled={historyIdx >= history.length - 1} onClick={() => { setHistoryIdx(historyIdx + 1); setObjects(history[historyIdx + 1]); }} className="rounded border border-slate-300 p-1 disabled:opacity-40" title="Redo">
                <Redo2 className="h-3.5 w-3.5" />
              </button>
              <button onClick={() => pushObjectsHistory(INITIAL_OBJECTS)} className="rounded border border-slate-300 px-2 py-1">Reset Layout</button>
              <button onClick={handleSaveLayout} className="inline-flex items-center gap-1 rounded bg-slate-900 px-2.5 py-1 font-semibold text-white">
                <Save className="h-3.5 w-3.5" /> Save
              </button>
              <button onClick={handleLoadLayout} className="rounded border border-slate-300 px-2 py-1">Load</button>
            </div>
          )}

          <Suspense fallback={<div className="flex h-[500px] items-center justify-center rounded-xl border border-slate-200 bg-slate-900 text-sm text-slate-300">Loading 3D Digital Twin...</div>}>
            <MessDigitalTwin3D
              objects={objects}
              agents={agents}
              simState={simState}
              transformMode={transformMode}
              cameraResetKey={cameraResetKey}
              onSelectObject={(id) => setSimState((p) => ({ ...p, selectedObjectId: id }))}
              onSelectAgent={(id) => { setSimState((p) => ({ ...p, selectedAgentId: id })); setRightTab('zone'); }}
              onSelectZone={(z) => setSimState((p) => ({ ...p, selectedZone: z }))}
              onTransformEnd={handleTransformEnd}
            />
          </Suspense>

          {/* Live Summary Strip */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-3.5">
              <div className="text-[11px] font-semibold uppercase text-slate-500">IR Occupancy</div>
              <div className="mt-1 text-2xl font-bold text-slate-900">{simState.ir.occupancy}</div>
              <div className="text-[11px] text-slate-500">In: {simState.ir.entries} · Out: {simState.ir.exits}</div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3.5">
              <div className="text-[11px] font-semibold uppercase text-slate-500">Queue / Wait</div>
              <div className="mt-1 text-2xl font-bold text-blue-700">{simState.crowd.queueLength} ({estWaitMin}m)</div>
              <div className="text-[11px] text-slate-500">Util: {counterUtilPct}% · {simState.crowd.counters} counters</div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3.5">
              <div className="text-[11px] font-semibold uppercase text-slate-500">Storage (HC-SR04)</div>
              <div className={`mt-1 text-2xl font-bold ${storageLevelPct <= simState.ultrasonic.lowStockPct ? 'text-red-600' : 'text-brand-700'}`}>
                {simState.ultrasonic.sensorStatus === 'faulty' ? 'FAULT' : `${storageLevelPct}%`}
              </div>
              <div className="text-[11px] text-slate-500">DHT22: {simState.dht22.tempC}°C / {simState.dht22.humidityPct}%</div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3.5">
              <div className="text-[11px] font-semibold uppercase text-slate-500">Plates &amp; Waste</div>
              <div className="mt-1 text-2xl font-bold text-amber-700">{platesInCirc} out · {simState.waste.recordedWasteKg}kg</div>
              <div className="text-[11px] text-slate-500">Return: {plateReturnPct}% · Waste: {wastePct}%</div>
            </div>
          </div>
        </div>

        {/* Right: Contextual Control & Telemetry Panel */}
        <div className="flex flex-col rounded-xl border border-slate-200 bg-white shadow-sm lg:col-span-4">
          <div className="grid grid-cols-4 border-b border-slate-200 bg-slate-50 p-1 text-[11px] font-semibold">
            {[
              { id: 'zone', label: 'Zone/Agents' },
              { id: 'sensors', label: 'IoT/ESP32' },
              { id: 'kitchen', label: 'Kitchen/PG' },
              { id: 'scenarios', label: 'Scenarios' },
            ].map((t) => (
              <button
                key={t.id}
                onClick={() => setRightTab(t.id)}
                className={`rounded-md py-2 ${rightTab === t.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'}`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="flex-1 space-y-4 overflow-y-auto p-4 text-xs" style={{ maxHeight: '600px' }}>
            {rightTab === 'zone' && (
              <div className="space-y-4">
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <div className="font-bold text-slate-900">{zoneMeta.name}</div>
                  <p className="mt-1 text-slate-600">{zoneMeta.desc}</p>
                </div>

                {selectedObj && (
                  <div className="rounded-lg border border-brand-200 bg-brand-50/50 p-3">
                    <div className="font-bold text-brand-900">Selected Object: {selectedObj.label}</div>
                    <div className="mt-1 font-mono text-[11px] text-slate-600">
                      Pos: [{selectedObj.pos.map((n) => n.toFixed(1)).join(', ')}] · Scale: {selectedObj.scale}
                    </div>
                  </div>
                )}

                <div className="space-y-2 border-t border-slate-100 pt-3">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 font-bold text-slate-900">
                      <Users className="h-3.5 w-3.5 text-brand-600" /> Representative Student Agents ({agents.length})
                    </span>
                    <button
                      onClick={() => setSimState((p) => ({ ...p, agentMode: p.agentMode === 'AUTOMATIC' ? 'MANUAL' : 'AUTOMATIC' }))}
                      className="rounded bg-slate-900 px-2 py-1 text-[10px] font-semibold text-white"
                    >
                      {simState.agentMode}
                    </button>
                  </div>

                  <div className="flex gap-2">
                    <button
                      onClick={() => setAgents((a) => [...a, ...createInitialAgents(1).map((x, idx) => ({ ...x, id: `agent-${Date.now()}-${idx}`, label: `Rep. Student #${a.length + 1}` }))])}
                      className="flex-1 rounded border border-slate-300 py-1.5 font-semibold hover:bg-slate-50"
                    >
                      + Add Agent
                    </button>
                    <button
                      disabled={agents.length <= 1}
                      onClick={() => setAgents((a) => a.slice(0, -1))}
                      className="flex-1 rounded border border-slate-300 py-1.5 font-semibold hover:bg-slate-50 disabled:opacity-40"
                    >
                      - Remove Agent
                    </button>
                  </div>

                  {selectedAgent && (
                    <div className="rounded-lg border border-slate-200 p-3 space-y-2">
                      <div className="font-bold">{selectedAgent.label}</div>
                      <select
                        value={selectedAgent.state}
                        onChange={(e) => setAgents((list) => list.map((a) => (a.id === selectedAgent.id ? { ...a, state: e.target.value } : a)))}
                        className="w-full rounded border border-slate-300 px-2 py-1"
                      >
                        {['outside', 'entering', 'waiting', 'queueing', 'collecting', 'walking_to_table', 'sitting', 'eating', 'leaving', 'takeaway_departure'].map((st) => (
                          <option key={st} value={st}>{st}</option>
                        ))}
                      </select>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          onClick={() => setAgents((list) => list.map((a) => (a.id === selectedAgent.id ? { ...a, diningMode: 'onsite' } : a)))}
                          className={`rounded py-1 font-semibold ${selectedAgent.diningMode === 'onsite' ? 'bg-brand-600 text-white' : 'bg-slate-100'}`}
                        >
                          On-Site
                        </button>
                        <button
                          onClick={() => setAgents((list) => list.map((a) => (a.id === selectedAgent.id ? { ...a, diningMode: 'takeaway' } : a)))}
                          className={`rounded py-1 font-semibold ${selectedAgent.diningMode === 'takeaway' ? 'bg-blue-600 text-white' : 'bg-slate-100'}`}
                        >
                          Takeaway
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Crowd & Queue Parameters */}
                <div className="space-y-2 border-t border-slate-100 pt-3">
                  <div className="font-bold text-slate-900">Crowd &amp; Queue Parameters</div>
                  <label className="block">
                    Arrival Rate ({simState.crowd.arrivalRatePerMin}/min)
                    <input type="range" min="1" max="15" value={simState.crowd.arrivalRatePerMin} onChange={(e) => setSimState((p) => ({ ...p, crowd: { ...p.crowd, arrivalRatePerMin: Number(e.target.value) } }))} className="w-full accent-brand-600" />
                  </label>
                  <label className="block">
                    Serving Counters ({simState.crowd.counters})
                    <input type="range" min="1" max="4" value={simState.crowd.counters} onChange={(e) => setSimState((p) => ({ ...p, crowd: { ...p.crowd, counters: Number(e.target.value) } }))} className="w-full accent-brand-600" />
                  </label>
                </div>
              </div>
            )}

            {rightTab === 'sensors' && (
              <div className="space-y-4">
                {/* ESP32 Mode */}
                <div className="rounded-lg border border-slate-200 p-3 space-y-2">
                  <div className="flex items-center justify-between font-bold">
                    <span className="flex items-center gap-1.5"><Cpu className="h-3.5 w-3.5 text-brand-600" /> {simState.esp32.deviceId}</span>
                    <span className="font-mono text-[10px]">SEQ #{simState.esp32.sequenceNumber}</span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {['SOFTWARE_SIMULATION', 'HARDWARE_LIVE', 'OFFLINE'].map((m) => (
                      <button
                        key={m}
                        onClick={() => setEsp32Mode(m)}
                        className={`rounded px-1.5 py-1.5 text-[10px] font-bold ${
                          simState.esp32.operatingMode === m ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {m.replace('_', ' ')}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Bidirectional IR & Plates */}
                <div className="rounded-lg border border-slate-200 p-3 space-y-2">
                  <div className="font-bold">Bidirectional IR Attendance (A ↔ B)</div>
                  <div className="text-[11px] text-slate-600">Last: {simState.ir.lastEvent} · Dup Blocked: {simState.ir.duplicateBlocked}</div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button onClick={() => triggerIR('entry')} className="rounded bg-brand-600 py-1.5 font-semibold text-white">A → B (Entry)</button>
                    <button onClick={() => triggerIR('exit')} className="rounded bg-slate-800 py-1.5 font-semibold text-white">B → A (Exit)</button>
                    <button onClick={() => triggerIR('duplicate')} className="rounded border border-slate-300 py-1">Dup Trigger</button>
                    <button onClick={() => triggerIR('invalid')} className="rounded border border-slate-300 py-1">Invalid Seq</button>
                  </div>
                  <button
                    onClick={() => setSimState((p) => ({ ...p, ir: { ...p.ir, sensorAOnline: !p.ir.sensorAOnline } }))}
                    className="w-full rounded border border-amber-300 bg-amber-50 py-1 font-semibold text-amber-900"
                  >
                    {simState.ir.sensorAOnline ? 'Disconnect IR Sensor A' : 'Reconnect IR Sensor A'}
                  </button>
                </div>

                {/* Plate Tracking */}
                <div className="rounded-lg border border-slate-200 p-3 space-y-2">
                  <div className="font-bold">Aggregate Plate Tracking</div>
                  <div className="flex justify-between text-[11px]">
                    <span>Issued: {simState.plates.issued}</span>
                    <span>Returned: {simState.plates.returned}</span>
                    <span>In Circ: {platesInCirc}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button onClick={() => setSimState((p) => ({ ...p, plates: { ...p.plates, issued: p.plates.issued + 1 } }))} className="rounded bg-blue-600 py-1 font-semibold text-white">+ Issue Plate</button>
                    <button onClick={() => setSimState((p) => ({ ...p, plates: { ...p.plates, returned: Math.min(p.plates.issued, p.plates.returned + 1) } }))} className="rounded bg-brand-600 py-1 font-semibold text-white">+ Return Plate</button>
                  </div>
                </div>

                {/* HC-SR04 Ultrasonic & DHT22 */}
                <div className="rounded-lg border border-slate-200 p-3 space-y-2">
                  <div className="font-bold">HC-SR04 Storage &amp; DHT22 Environment</div>
                  <label className="block">
                    Ultrasonic Distance: {simState.ultrasonic.measuredDistanceCm} cm (Fill: {storageLevelPct}%)
                    <input type="range" min="5" max="100" value={Math.min(100, simState.ultrasonic.measuredDistanceCm)} onChange={(e) => setSimState((p) => ({ ...p, ultrasonic: { ...p.ultrasonic, measuredDistanceCm: Number(e.target.value), sensorStatus: 'normal' } }))} className="w-full accent-brand-600" />
                  </label>
                  <label className="block">
                    DHT22 Temp: {simState.dht22.tempC}°C (Limit: {simState.dht22.tempThresholdC}°C)
                    <input type="range" min="15" max="45" step="0.5" value={simState.dht22.tempC} onChange={(e) => setSimState((p) => ({ ...p, dht22: { ...p.dht22, tempC: Number(e.target.value) } }))} className="w-full accent-amber-600" />
                  </label>
                  <label className="block">
                    DHT22 Humidity: {simState.dht22.humidityPct}% (Limit: {simState.dht22.humThresholdPct}%)
                    <input type="range" min="25" max="95" value={simState.dht22.humidityPct} onChange={(e) => setSimState((p) => ({ ...p, dht22: { ...p.dht22, humidityPct: Number(e.target.value) } }))} className="w-full accent-blue-600" />
                  </label>
                </div>

                {/* HX711 Waste, Moisture & SG90 Servo */}
                <div className="rounded-lg border border-slate-200 p-3 space-y-2">
                  <div className="font-bold">HX711 Waste, Moisture &amp; SG90 Servo</div>
                  <label className="block">
                    Recorded Food Waste: {simState.waste.recordedWasteKg} kg (Utilization: {foodUtilPct}%)
                    <input type="range" min="0" max="25" step="0.5" value={simState.waste.recordedWasteKg} onChange={(e) => setSimState((p) => ({ ...p, waste: { ...p.waste, recordedWasteKg: Number(e.target.value) } }))} className="w-full accent-red-600" />
                  </label>
                  <label className="block">
                    Capacitive Moisture: {simState.waste.moisturePct}% ({simState.waste.moistureStatus})
                    <input type="range" min="0" max="100" value={simState.waste.moisturePct} onChange={(e) => { const v = Number(e.target.value); setSimState((p) => ({ ...p, waste: { ...p.waste, moisturePct: v, moistureStatus: v < 25 ? 'dry' : v > 70 ? 'wet' : 'normal' } })); }} className="w-full accent-cyan-600" />
                  </label>
                  <label className="block">
                    SG90 Servo Angle: {simState.servo.angle}° ({simState.servo.state})
                    <input type="range" min="0" max="180" value={simState.servo.angle} onChange={(e) => setSimState((p) => ({ ...p, servo: { ...p.servo, angle: Number(e.target.value), state: Number(e.target.value) > 0 ? 'open' : 'closed' } }))} className="w-full accent-blue-600" />
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    <button onClick={() => setSimState((p) => ({ ...p, servo: { ...p.servo, angle: 120, state: 'dispensing' } }))} className="rounded bg-blue-600 py-1 font-semibold text-white">Dispense</button>
                    <button onClick={() => setSimState((p) => ({ ...p, servo: { ...p.servo, angle: 0, state: 'closed' } }))} className="rounded bg-slate-200 py-1 font-semibold">Close</button>
                    <button onClick={() => setSimState((p) => ({ ...p, servo: { ...p.servo, angle: 45, state: 'faulty' } }))} className="rounded bg-red-100 py-1 font-semibold text-red-700">Fail</button>
                  </div>
                </div>
              </div>
            )}

            {rightTab === 'kitchen' && (
              <div className="space-y-4">
                <div className="rounded-lg border border-slate-200 p-3 space-y-2">
                  <div className="flex items-center gap-1.5 font-bold">
                    <ChefHat className="h-3.5 w-3.5 text-brand-600" /> 7-Stage Kitchen Operations
                  </div>
                  <select
                    value={simState.kitchen.mealSession}
                    onChange={(e) => setSimState((p) => ({ ...p, kitchen: { ...p.kitchen, mealSession: e.target.value } }))}
                    className="w-full rounded border border-slate-300 px-2 py-1"
                  >
                    <option value="breakfast">Breakfast</option>
                    <option value="lunch">Lunch</option>
                    <option value="snacks">Snacks</option>
                    <option value="dinner">Dinner</option>
                  </select>
                  <div className="space-y-1">
                    {COOKING_STAGES.map((st, idx) => (
                      <div key={st} className={`rounded px-2 py-1 text-[11px] ${idx === simState.kitchen.stageIndex ? 'bg-brand-600 font-bold text-white' : idx < simState.kitchen.stageIndex ? 'bg-brand-50 text-brand-800' : 'bg-slate-50 text-slate-500'}`}>
                        {idx + 1}. {st}
                      </div>
                    ))}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      onClick={() => setSimState((p) => ({ ...p, kitchen: { ...p.kitchen, stageIndex: Math.min(6, p.kitchen.stageIndex + 1) } }))}
                      className="rounded bg-slate-900 py-1.5 font-semibold text-white"
                    >
                      Advance Stage →
                    </button>
                    <button
                      onClick={runSimulatedInventory}
                      className="rounded bg-brand-600 py-1.5 font-semibold text-white"
                    >
                      Calc Inventory
                    </button>
                  </div>
                </div>

                {/* Hostel & PG Distribution */}
                <div className="rounded-lg border border-slate-200 p-3 space-y-2">
                  <div className="font-bold">Hostel &amp; PG Distribution</div>
                  <div className="grid grid-cols-2 gap-2">
                    <label>
                      Hostel Alloc
                      <input type="number" value={simState.kitchen.hostelAllocated} onChange={(e) => setSimState((p) => ({ ...p, kitchen: { ...p.kitchen, hostelAllocated: Number(e.target.value) } }))} className="mt-1 w-full rounded border border-slate-300 px-2 py-1" />
                    </label>
                    <label>
                      PG Alloc
                      <input type="number" value={simState.kitchen.pgAllocated} onChange={(e) => setSimState((p) => ({ ...p, kitchen: { ...p.kitchen, pgAllocated: Number(e.target.value) } }))} className="mt-1 w-full rounded border border-slate-300 px-2 py-1" />
                    </label>
                  </div>
                  <div className="text-[11px] text-slate-600">
                    Prepared: {simState.kitchen.preparedPortions} · Dispatched PG: {simState.kitchen.pgDispatched} · Remaining: {Math.max(0, simState.kitchen.preparedPortions - simState.kitchen.hostelAllocated - simState.kitchen.pgDispatched)}
                  </div>
                  <button
                    onClick={() => setSimState((p) => ({ ...p, kitchen: { ...p.kitchen, pgDispatched: Math.min(p.kitchen.pgAllocated, p.kitchen.pgDispatched + 5) } }))}
                    className="w-full rounded bg-purple-600 py-1.5 font-semibold text-white"
                  >
                    Dispatch +5 PG Parcels
                  </button>
                </div>

                {simInvResult && (
                  <div className="rounded-lg border border-slate-200 p-3 space-y-1.5">
                    <div className="font-bold">Simulated Ingredient Consumption ({simInvResult.prepared_servings} srv)</div>
                    {simInvResult.idempotent_replay && (
                      <div className="text-[10px] font-semibold text-amber-700">Idempotent replay detected — no duplicate deduction.</div>
                    )}
                    {simInvResult.items.slice(0, 6).map((it) => (
                      <div key={it.ingredient_name} className="flex justify-between border-b border-slate-100 pb-1 text-[11px]">
                        <span>{it.ingredient_name}</span>
                        <span className={it.is_low_stock ? 'font-bold text-red-600' : 'text-slate-700'}>
                          -{it.simulated_consumption} ({it.simulated_remaining} {it.unit} left)
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {rightTab === 'scenarios' && (
              <div className="space-y-4">
                {liveForecast && (
                  <div className="rounded-lg border border-brand-200 bg-brand-50/50 p-3 space-y-1.5">
                    <div className="flex items-center justify-between font-bold text-brand-900">
                      <span className="flex items-center gap-1"><Brain className="h-3.5 w-3.5" /> ML Forecast vs Sim</span>
                      <button onClick={fetchBackendForecast} className="text-[10px] underline">Refresh</button>
                    </div>
                    <div className="grid grid-cols-2 gap-1 text-[11px]">
                      <div>Declared: <strong>{liveForecast.declared_eating}</strong> ({liveForecast.participation_coverage}%)</div>
                      <div>ML Forecast: <strong>{liveForecast.ml_forecast}</strong></div>
                      <div>Recommended: <strong>{liveForecast.recommended_preparation}</strong></div>
                      <div>Sim Occupancy: <strong>{simState.ir.occupancy}</strong></div>
                    </div>
                  </div>
                )}

                <div className="space-y-2">
                  <div className="font-bold text-slate-900">Predefined Scenario Lab (A–L)</div>
                  {SCENARIOS.map((sc) => (
                    <button
                      key={sc.id}
                      onClick={() => applyScenario(sc.id)}
                      className="w-full rounded-lg border border-slate-200 p-2.5 text-left hover:border-brand-500 hover:bg-brand-50/30"
                    >
                      <div className="font-semibold text-slate-900">{sc.name}</div>
                      <div className="mt-0.5 text-[11px] text-slate-500">{sc.desc}</div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Alerts & Telemetry Event Log */}
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
              <AlertTriangle className="h-4 w-4 text-amber-600" /> Active Storage &amp; System Alerts ({simState.alerts.length})
            </h2>
            {simState.alerts.length > 0 && (
              <button onClick={() => setSimState((p) => ({ ...p, alerts: [] }))} className="text-xs text-slate-500 hover:underline">Clear</button>
            )}
          </div>
          {simState.alerts.length === 0 ? (
            <div className="py-4 text-center text-xs text-slate-400">No active alerts. Trigger a scenario or threshold to test.</div>
          ) : (
            <div className="max-h-40 space-y-1.5 overflow-y-auto text-xs">
              {simState.alerts.map((al) => (
                <div key={al.id} className={`flex items-center justify-between rounded-lg border px-3 py-2 ${al.severity === 'critical' ? 'border-red-200 bg-red-50 text-red-800' : 'border-amber-200 bg-amber-50 text-amber-900'}`}>
                  <span><strong>[{al.severity.toUpperCase()}]</strong> {al.title}</span>
                  <span className="font-mono text-[10px]">{al.time}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <h2 className="mb-2 flex items-center gap-1.5 text-sm font-bold text-slate-900">
            <Activity className="h-4 w-4 text-brand-600" /> Telemetry &amp; Simulation Event Log
          </h2>
          <div className="max-h-40 space-y-1 overflow-y-auto font-mono text-[11px]">
            {simState.eventLog.map((ev) => (
              <div key={ev.id} className="flex items-center justify-between border-b border-slate-100 py-1">
                <span className="text-slate-700">
                  <span className="mr-1.5 rounded bg-slate-100 px-1 py-0.5 text-[10px] font-bold">{ev.source}</span>
                  {ev.text}
                </span>
                <span className="text-slate-400">{ev.time}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
