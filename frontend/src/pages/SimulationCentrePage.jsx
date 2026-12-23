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
import { useAuth } from '../context/AuthContext';
import { Loading, PageHeader, Segmented, useToast } from '../components/ui';
import { isoDay } from '../lib/format';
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
  { title: '1. The door', zone: 'entrance', tab: 'sensors', tip: 'Under Sensors, let someone in or out and watch the head count change.' },
  { title: '2. The line and the plates', zone: 'queue', tab: 'sensors', tip: 'Hand out plates, then open or close a counter under Hall and see the wait change.' },
  { title: '3. The store', zone: 'storage', tab: 'sensors', tip: 'Drag the store level, heat or humidity past its limit to set off a warning.' },
  { title: '4. The kitchen and PG parcels', zone: 'pg', tab: 'kitchen', tip: 'Move cooking along a stage, then split plates between the hostel and PGs.' },
  { title: '5. The waste scale', zone: 'waste', tab: 'sensors', tip: 'Add weight to the bin and see how much of the food was wasted.' },
  { title: '6. What if?', zone: 'iot', tab: 'scenarios', tip: 'Compare with today’s real forecast, then pick a problem and see how the mess copes.' },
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
  const setToast = useToast();
  const { user } = useAuth();

  const addLog = (text, source = simState.esp32.operatingMode === 'HARDWARE_LIVE' ? 'HARDWARE_LIVE' : 'SIMULATION') => {
    setSimState((prev) => ({
      ...prev,
      eventLog: [{ id: Date.now() + Math.random(), time: new Date().toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }), source, text }, ...prev.eventLog.slice(0, 29)],
    }));
  };

  const addAlert = (severity, title) => {
    setSimState((prev) => ({
      ...prev,
      alerts: [{ id: Date.now() + Math.random(), severity, title, status: 'active', time: new Date().toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }) }, ...prev.alerts.slice(0, 14)],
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
    if (user.role !== 'manager') return; // the forecast API is manager-only
    try {
      const today = isoDay();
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
      addLog(`Today’s real forecast loaded: cook ${res.recommended_preparation} plates.`);
    } catch (e) {
      setToast(e.message, 'bad');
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
      setToast(e.message, 'bad');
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
      setToast(e.message, 'bad');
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
    addLog(isEntry ? 'Someone came in (sensor A, then B)' : 'Someone left (sensor B, then A)');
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
      setToast(e.message, 'bad');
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
        addAlert('warning', 'Attendance surge (+45 walk-ins)');
        break;
      case 'B':
        patch.ultrasonic = { ...base.ultrasonic, measuredDistanceCm: 88 };
        addAlert('critical', 'HC-SR04 Low Inventory (12% remaining)');
        break;
      case 'C':
        patch.waste = { ...base.waste, recordedWasteKg: 14.5, foodPreparedServings: 80, foodServedServings: 58, remainingServings: 22 };
        addAlert('critical', 'Excessive Food Waste recorded (14.5 kg)');
        break;
      case 'D':
        patch.dht22 = { ...base.dht22, tempC: 36.5, sensorStatus: 'critical' };
        addAlert('critical', 'High Storage Temp (36.5°C > 32°C)');
        break;
      case 'E':
        patch.dht22 = { ...base.dht22, humidityPct: 86.0, sensorStatus: 'critical' };
        addAlert('warning', 'High Storage Humidity (86% > 75%)');
        break;
      case 'F':
        patch.esp32 = { ...base.esp32, operatingMode: 'OFFLINE', errorCount: 1 };
        addAlert('critical', 'ESP32-KITCHEN-01 disconnected (OFFLINE)');
        break;
      case 'G':
        patch.ultrasonic = { ...base.ultrasonic, measuredDistanceCm: 999, sensorStatus: 'faulty' };
        addAlert('critical', 'Faulty HC-SR04 reading (999 cm out-of-range)');
        break;
      case 'H':
        patch.servo = { ...base.servo, angle: 45, state: 'faulty' };
        addAlert('critical', 'SG90 Servo Motor stalled at 45°');
        break;
      case 'I':
        patch.kitchen = { ...base.kitchen, preparedPortions: 85, hostelAllocated: 45, pgAllocated: 40, pgDispatched: 28 };
        break;
      case 'J':
        addAlert('warning', 'Low declaration coverage (22%) — ML bridges gap');
        break;
      case 'K':
        patch.crowd = { ...base.crowd, arrivalRatePerMin: 12, counters: 1, queueLength: 20 };
        addAlert('warning', 'Queue congestion (1 counter, 20 waiting)');
        break;
      case 'L':
        patch.plates = { ...base.plates, issued: 62, returned: 14 };
        addAlert('warning', 'Plate return shortage (48 plates unreturned)');
        break;
      default:
        break;
    }
    setSimState((prev) => ({
      ...patch,
      alerts: prev.alerts,
      eventLog: [
        { id: Date.now(), time: new Date().toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }), source: 'SIMULATION', text: `Trying: ${SCENARIOS.find((x) => x.id === scenarioId)?.name.slice(12)}` },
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

  const set = (patch) => setSimState((p) => ({ ...p, ...patch }));
  const step = simState.guidedStep === null ? null : GUIDED_STEPS[simState.guidedStep];
  const readouts = [
    ['In the mess now', simState.ir.occupancy, `${simState.ir.entries} in, ${simState.ir.exits} out`, false],
    ['Waiting in line', simState.crowd.queueLength, `About ${estWaitMin} min, ${simState.crowd.counters} ${simState.crowd.counters === 1 ? 'counter' : 'counters'} open`, counterUtilPct > 130],
    ['Store level', simState.ultrasonic.sensorStatus === 'faulty' ? 'Fault' : `${storageLevelPct}%`, `${simState.dht22.tempC}°C, ${simState.dht22.humidityPct}% humidity`,
      storageLevelPct <= simState.ultrasonic.lowStockPct || simState.dht22.tempC > simState.dht22.tempThresholdC || simState.dht22.humidityPct > simState.dht22.humThresholdPct],
    ['Food wasted', `${simState.waste.recordedWasteKg} kg`, `${platesInCirc} plates not back yet`, simState.waste.recordedWasteKg > 10],
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Simulation"
        actions={
          <>
            <button onClick={() => set({ running: !simState.running })} className="btn-primary">
              {simState.running ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}{simState.running ? 'Pause' : 'Play'}
            </button>
            <button onClick={() => { setSimState(createInitialSimState()); setAgents(createInitialAgents(16)); }} className="btn bg-white hover:bg-steel-200"><RotateCcw className="h-4 w-4" />Start over</button>
            <button onClick={() => set(step ? { guidedStep: null } : { guidedStep: 0, selectedZone: GUIDED_STEPS[0].zone })} className="btn-sun">{step ? 'End tour' : 'Take the tour'}</button>
          </>
        }
      >
        A 3D model of the mess to try things out in. Nothing here changes your real stock or attendance.
      </PageHeader>

      <div className="flex flex-wrap items-center gap-3">
        <Segmented label="Mode" value={simState.mode} onChange={(mode) => set({ mode })} options={[{ value: 'SIMULATION', label: 'Run' }, { value: 'EXPLORE', label: 'Look around' }, { value: 'EDIT', label: 'Move things' }]} />
        <Segmented label="Speed" value={simState.speed} onChange={(speed) => set({ speed })} options={[{ value: 0.5, label: '½×' }, { value: 1, label: '1×' }, { value: 2, label: '2×' }]} />
        <button onClick={() => setCameraResetKey((k) => k + 1)} className="btn-sm btn bg-white hover:bg-steel-200"><Camera className="h-4 w-4" />Reset view</button>
        <button onClick={() => set({ lowPerfMode: !simState.lowPerfMode })} aria-pressed={simState.lowPerfMode} className="btn-sm btn bg-white hover:bg-steel-200">{simState.lowPerfMode ? 'Turn 3D on' : 'Turn 3D off'}</button>
      </div>

      {step && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-panel bg-turmeric-400 p-5">
          <div className="max-w-3xl">
            <div className="text-xl font-bold">{step.title}</div>
            <p className="mt-0.5">{step.tip}</p>
          </div>
          <button
            onClick={() => {
              const next = simState.guidedStep + 1;
              if (next >= GUIDED_STEPS.length) return set({ guidedStep: null });
              set({ guidedStep: next, selectedZone: GUIDED_STEPS[next].zone });
              setRightTab(GUIDED_STEPS[next].tab);
            }}
            className="btn-primary"
          >
            {simState.guidedStep === GUIDED_STEPS.length - 1 ? 'Finish tour' : `Next: ${GUIDED_STEPS[simState.guidedStep + 1].title.slice(3)}`}
          </button>
        </div>
      )}

      {/* 3D view and controls */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Left: 3D Viewport + Edit Bar + KPIs */}
        <div className="space-y-4 lg:col-span-8">
          {simState.mode === 'EDIT' && (
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-3 text-sm">
              <span className="font-bold text-slate-700">Move things:</span>
              {['translate', 'rotate', 'scale'].map((tm) => (
                <button
                  key={tm}
                  onClick={() => setTransformMode(tm)}
                  className={`rounded-lg px-2.5 py-2.5 font-semibold capitalize ${transformMode === tm ? 'bg-ink text-white' : 'bg-white'}`}
                >
                  {tm}
                </button>
              ))}
              <select value={addType} onChange={(e) => setAddType(e.target.value)} className="rounded-lg border border-steel-300 bg-white px-3 py-2">
                <option value="table">Dining Table</option>
                <option value="counter">Serving Counter</option>
                <option value="storage_drum">Storage Drum</option>
                <option value="waste_bin">Waste Bin</option>
              </select>
              <button onClick={handleAddObject} className="inline-flex items-center gap-1 rounded-lg bg-ink px-2.5 py-2.5 font-semibold text-white">
                <Plus className="h-3.5 w-3.5" /> Add
              </button>
              <button disabled={!selectedObj} onClick={handleDuplicateObject} className="inline-flex items-center gap-1 rounded-lg border border-steel-300 bg-white px-3 py-2 disabled:opacity-40">
                <Copy className="h-3.5 w-3.5" /> Copy
              </button>
              <button disabled={!selectedObj} onClick={handleDeleteObject} className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2 py-1 text-red-600 disabled:opacity-40">
                <Trash2 className="h-3.5 w-3.5" /> Delete
              </button>
              <button disabled={historyIdx <= 0} onClick={() => { setHistoryIdx(historyIdx - 1); setObjects(history[historyIdx - 1]); }} className="rounded-lg border border-steel-300 bg-white p-1 disabled:opacity-40" title="Undo">
                <Undo2 className="h-3.5 w-3.5" />
              </button>
              <button disabled={historyIdx >= history.length - 1} onClick={() => { setHistoryIdx(historyIdx + 1); setObjects(history[historyIdx + 1]); }} className="rounded-lg border border-steel-300 bg-white p-1 disabled:opacity-40" title="Redo">
                <Redo2 className="h-3.5 w-3.5" />
              </button>
              <button onClick={() => pushObjectsHistory(INITIAL_OBJECTS)} className="rounded-lg border border-steel-300 bg-white px-3 py-2">Reset Layout</button>
              <button onClick={handleSaveLayout} className="inline-flex items-center gap-1 rounded-lg bg-ink px-2.5 py-2.5 font-semibold text-white">
                <Save className="h-3.5 w-3.5" /> Save
              </button>
              <button onClick={handleLoadLayout} className="rounded-lg border border-steel-300 bg-white px-3 py-2">Load</button>
            </div>
          )}

          <Suspense fallback={<div className="skeleton h-[540px]" />}>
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

          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {readouts.map(([label, value, detail, alarm]) => (
              <div key={label} className={`flex flex-col rounded-2xl p-4 ${alarm ? 'bg-short text-white' : 'bg-white'}`}>
                <dt className="text-sm">{label}</dt>
                <dd className="figure mt-2 text-4xl">{value}</dd>
                <dd className={`mt-2 text-sm ${alarm ? '' : 'text-ink-soft'}`}>{detail}</dd>
              </div>
            ))}
          </dl>
        </div>

        {/* Right: Contextual Control & Telemetry Panel */}
        <div className="flex flex-col rounded-panel bg-white lg:col-span-4">
          <div className="m-3 mb-0 grid grid-cols-4 rounded-xl bg-steel-200/70 p-1 text-sm font-semibold">
            {[
              { id: 'zone', label: 'Hall' },
              { id: 'sensors', label: 'Sensors' },
              { id: 'kitchen', label: 'Kitchen' },
              { id: 'scenarios', label: 'What if' },
            ].map((t) => (
              <button
                key={t.id}
                onClick={() => setRightTab(t.id)}
                className={`min-h-[38px] rounded-lg ${rightTab === t.id ? 'bg-white text-ink' : 'text-ink-soft hover:text-ink'}`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="flex-1 space-y-4 overflow-y-auto p-4 text-sm" style={{ maxHeight: '660px' }}>
            {rightTab === 'zone' && (
              <div className="space-y-4">
                <div className="rounded-2xl bg-steel-100 p-4">
                  <div className="font-bold text-slate-900">{zoneMeta.name}</div>
                  <p className="mt-1 text-slate-600">{zoneMeta.desc}</p>
                </div>

                {selectedObj && (
                  <div className="rounded-lg border border-brand-200 bg-brand-50/50 p-3">
                    <div className="font-bold text-brand-900">Selected: {selectedObj.label}</div>
                    <div className="mt-1 text-sm text-slate-600">
                      Pos: [{selectedObj.pos.map((n) => n.toFixed(1)).join(', ')}] · Scale: {selectedObj.scale}
                    </div>
                  </div>
                )}

                <div className="space-y-2 border-t border-slate-100 pt-3">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 font-bold text-slate-900">
                      <Users className="h-3.5 w-3.5 text-brand-600" /> Students ({agents.length})
                    </span>
                    <button
                      onClick={() => setSimState((p) => ({ ...p, agentMode: p.agentMode === 'AUTOMATIC' ? 'MANUAL' : 'AUTOMATIC' }))}
                      className="rounded-lg bg-ink px-2 py-1 text-sm font-semibold text-white"
                    >
                      {simState.agentMode === 'AUTOMATIC' ? 'Moving' : 'Still'}
                    </button>
                  </div>

                  <div className="flex gap-2">
                    <button
                      onClick={() => setAgents((a) => [...a, ...createInitialAgents(1).map((x, idx) => ({ ...x, id: `agent-${Date.now()}-${idx}`, label: `Rep. Student #${a.length + 1}` }))])}
                      className="flex-1 rounded-lg border border-steel-300 bg-white py-2.5 font-semibold hover:bg-slate-50"
                    >
                      Add student
                    </button>
                    <button
                      disabled={agents.length <= 1}
                      onClick={() => setAgents((a) => a.slice(0, -1))}
                      className="flex-1 rounded-lg border border-steel-300 bg-white py-2.5 font-semibold hover:bg-slate-50 disabled:opacity-40"
                    >
                      Remove student
                    </button>
                  </div>

                  {selectedAgent && (
                    <div className="rounded-2xl bg-steel-100 p-4 space-y-2">
                      <div className="font-bold">{selectedAgent.label}</div>
                      <select
                        value={selectedAgent.state}
                        onChange={(e) => setAgents((list) => list.map((a) => (a.id === selectedAgent.id ? { ...a, state: e.target.value } : a)))}
                        className="w-full rounded-lg border border-steel-300 bg-white px-3 py-2"
                      >
                        {['outside', 'entering', 'waiting', 'queueing', 'collecting', 'walking_to_table', 'sitting', 'eating', 'leaving', 'takeaway_departure'].map((st) => (
                          <option key={st} value={st}>{st.replace(/_/g, ' ')}</option>
                        ))}
                      </select>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          onClick={() => setAgents((list) => list.map((a) => (a.id === selectedAgent.id ? { ...a, diningMode: 'onsite' } : a)))}
                          className={`rounded-lg py-2.5 font-semibold ${selectedAgent.diningMode === 'onsite' ? 'bg-ink text-white' : 'bg-white'}`}
                        >
                          On-Site
                        </button>
                        <button
                          onClick={() => setAgents((list) => list.map((a) => (a.id === selectedAgent.id ? { ...a, diningMode: 'takeaway' } : a)))}
                          className={`rounded-lg py-2.5 font-semibold ${selectedAgent.diningMode === 'takeaway' ? 'bg-ink text-white' : 'bg-white'}`}
                        >
                          Takeaway
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Crowd & Queue Parameters */}
                <div className="space-y-2 border-t border-slate-100 pt-3">
                  <div className="font-bold text-slate-900">The crowd</div>
                  <label className="block">
                    Arriving ({simState.crowd.arrivalRatePerMin}/min)
                    <input type="range" min="1" max="15" value={simState.crowd.arrivalRatePerMin} onChange={(e) => setSimState((p) => ({ ...p, crowd: { ...p.crowd, arrivalRatePerMin: Number(e.target.value) } }))} className="w-full accent-[#2a0f31]" />
                  </label>
                  <label className="block">
                    Counters open ({simState.crowd.counters})
                    <input type="range" min="1" max="4" value={simState.crowd.counters} onChange={(e) => setSimState((p) => ({ ...p, crowd: { ...p.crowd, counters: Number(e.target.value) } }))} className="w-full accent-[#2a0f31]" />
                  </label>
                </div>
              </div>
            )}

            {rightTab === 'sensors' && (
              <div className="space-y-4">
                {/* ESP32 Mode */}
                <div className="rounded-2xl bg-steel-100 p-4 space-y-2">
                  <div className="flex items-center justify-between font-bold">
                    <span className="flex items-center gap-1.5"><Cpu className="h-3.5 w-3.5 text-brand-600" /> {simState.esp32.deviceId}</span>
                    <span className="text-sm">SEQ #{simState.esp32.sequenceNumber}</span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {['SOFTWARE_SIMULATION', 'HARDWARE_LIVE', 'OFFLINE'].map((m) => (
                      <button
                        key={m}
                        onClick={() => setEsp32Mode(m)}
                        className={`rounded-lg px-1.5 py-1.5 text-sm font-bold ${
                          simState.esp32.operatingMode === m ? 'bg-ink text-white' : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {{ SOFTWARE_SIMULATION: 'Simulated', HARDWARE_LIVE: 'Live', OFFLINE: 'Offline' }[m]}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Bidirectional IR & Plates */}
                <div className="rounded-2xl bg-steel-100 p-4 space-y-2">
                  <div className="font-bold">Door sensor (IR)</div>
                  <div className="text-sm text-slate-600">Last event: {simState.ir.lastEvent} · repeats ignored: {simState.ir.duplicateBlocked}</div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button onClick={() => triggerIR('entry')} className="rounded-lg bg-ink py-2.5 font-semibold text-white">Someone enters</button>
                    <button onClick={() => triggerIR('exit')} className="rounded-lg bg-ink-700 py-2.5 font-semibold text-white">Someone leaves</button>
                    <button onClick={() => triggerIR('duplicate')} className="rounded-lg border border-steel-300 bg-white py-2.5">Repeat signal</button>
                    <button onClick={() => triggerIR('invalid')} className="rounded-lg border border-steel-300 bg-white py-2.5">Half signal</button>
                  </div>
                  <button
                    onClick={() => setSimState((p) => ({ ...p, ir: { ...p.ir, sensorAOnline: !p.ir.sensorAOnline } }))}
                    className="w-full rounded-lg border border-amber-300 bg-amber-50 py-2.5 font-semibold text-amber-900"
                  >
                    {simState.ir.sensorAOnline ? 'Unplug door sensor' : 'Plug door sensor back in'}
                  </button>
                </div>

                {/* Plate Tracking */}
                <div className="rounded-2xl bg-steel-100 p-4 space-y-2">
                  <div className="font-bold">Plates</div>
                  <div className="flex justify-between text-sm">
                    <span>Issued: {simState.plates.issued}</span>
                    <span>Returned: {simState.plates.returned}</span>
                    <span>Still out: {platesInCirc}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button onClick={() => setSimState((p) => ({ ...p, plates: { ...p.plates, issued: p.plates.issued + 1 } }))} className="rounded-lg bg-ink py-2.5 font-semibold text-white">Hand out a plate</button>
                    <button onClick={() => setSimState((p) => ({ ...p, plates: { ...p.plates, returned: Math.min(p.plates.issued, p.plates.returned + 1) } }))} className="rounded-lg bg-ink py-2.5 font-semibold text-white">Take one back</button>
                  </div>
                </div>

                {/* HC-SR04 Ultrasonic & DHT22 */}
                <div className="rounded-2xl bg-steel-100 p-4 space-y-2">
                  <div className="font-bold">Store sensors (HC-SR04, DHT22)</div>
                  <label className="block">
                    Gap above the grain: {simState.ultrasonic.measuredDistanceCm} cm ({storageLevelPct}%)
                    <input type="range" min="5" max="100" value={Math.min(100, simState.ultrasonic.measuredDistanceCm)} onChange={(e) => setSimState((p) => ({ ...p, ultrasonic: { ...p.ultrasonic, measuredDistanceCm: Number(e.target.value), sensorStatus: 'normal' } }))} className="w-full accent-[#2a0f31]" />
                  </label>
                  <label className="block">
                    Temperature: {simState.dht22.tempC}°C (limit {simState.dht22.tempThresholdC}°C)
                    <input type="range" min="15" max="45" step="0.5" value={simState.dht22.tempC} onChange={(e) => setSimState((p) => ({ ...p, dht22: { ...p.dht22, tempC: Number(e.target.value) } }))} className="w-full accent-[#2a0f31]" />
                  </label>
                  <label className="block">
                    Humidity: {simState.dht22.humidityPct}% (limit {simState.dht22.humThresholdPct}%)
                    <input type="range" min="25" max="95" value={simState.dht22.humidityPct} onChange={(e) => setSimState((p) => ({ ...p, dht22: { ...p.dht22, humidityPct: Number(e.target.value) } }))} className="w-full accent-[#2a0f31]" />
                  </label>
                </div>

                {/* HX711 Waste, Moisture & SG90 Servo */}
                <div className="rounded-2xl bg-steel-100 p-4 space-y-2">
                  <div className="font-bold">Waste scale and dispenser (HX711, SG90)</div>
                  <label className="block">
                    Waste on the scale: {simState.waste.recordedWasteKg} kg ({foodUtilPct}% of food eaten)
                    <input type="range" min="0" max="25" step="0.5" value={simState.waste.recordedWasteKg} onChange={(e) => setSimState((p) => ({ ...p, waste: { ...p.waste, recordedWasteKg: Number(e.target.value) } }))} className="w-full accent-[#2a0f31]" />
                  </label>
                  <label className="block">
                    Moisture: {simState.waste.moisturePct}% ({simState.waste.moistureStatus})
                    <input type="range" min="0" max="100" value={simState.waste.moisturePct} onChange={(e) => { const v = Number(e.target.value); setSimState((p) => ({ ...p, waste: { ...p.waste, moisturePct: v, moistureStatus: v < 25 ? 'dry' : v > 70 ? 'wet' : 'normal' } })); }} className="w-full accent-[#2a0f31]" />
                  </label>
                  <label className="block">
                    Dispenser arm: {simState.servo.angle}° ({simState.servo.state})
                    <input type="range" min="0" max="180" value={simState.servo.angle} onChange={(e) => setSimState((p) => ({ ...p, servo: { ...p.servo, angle: Number(e.target.value), state: Number(e.target.value) > 0 ? 'open' : 'closed' } }))} className="w-full accent-[#2a0f31]" />
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    <button onClick={() => setSimState((p) => ({ ...p, servo: { ...p.servo, angle: 120, state: 'dispensing' } }))} className="rounded-lg bg-ink py-2.5 font-semibold text-white">Dispense</button>
                    <button onClick={() => setSimState((p) => ({ ...p, servo: { ...p.servo, angle: 0, state: 'closed' } }))} className="rounded-lg bg-white py-2.5 font-semibold">Close</button>
                    <button onClick={() => setSimState((p) => ({ ...p, servo: { ...p.servo, angle: 45, state: 'faulty' } }))} className="rounded-lg bg-red-100 py-2.5 font-semibold text-red-700">Jam it</button>
                  </div>
                </div>
              </div>
            )}

            {rightTab === 'kitchen' && (
              <div className="space-y-4">
                <div className="rounded-2xl bg-steel-100 p-4 space-y-2">
                  <div className="flex items-center gap-1.5 font-bold">
                    <ChefHat className="h-3.5 w-3.5 text-brand-600" /> Cooking stage
                  </div>
                  <select
                    value={simState.kitchen.mealSession}
                    onChange={(e) => setSimState((p) => ({ ...p, kitchen: { ...p.kitchen, mealSession: e.target.value } }))}
                    className="w-full rounded-lg border border-steel-300 bg-white px-3 py-2"
                  >
                    <option value="breakfast">Breakfast</option>
                    <option value="lunch">Lunch</option>
                    <option value="snacks">Snacks</option>
                    <option value="dinner">Dinner</option>
                  </select>
                  <div className="space-y-1">
                    {COOKING_STAGES.map((st, idx) => (
                      <div key={st} className={`rounded-lg px-3 py-1.5 ${idx === simState.kitchen.stageIndex ? 'bg-turmeric-400 font-bold' : idx < simState.kitchen.stageIndex ? 'text-coriander-700' : 'text-ink-soft'}`}>
                        {idx + 1}. {st}
                      </div>
                    ))}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      onClick={() => setSimState((p) => ({ ...p, kitchen: { ...p.kitchen, stageIndex: Math.min(6, p.kitchen.stageIndex + 1) } }))}
                      className="rounded-lg bg-ink py-2.5 font-semibold text-white"
                    >
                      Next stage
                    </button>
                    <button
                      onClick={runSimulatedInventory}
                      className="rounded-lg bg-ink py-2.5 font-semibold text-white"
                    >
                      Use ingredients
                    </button>
                  </div>
                </div>

                {/* Hostel & PG Distribution */}
                <div className="rounded-2xl bg-steel-100 p-4 space-y-2">
                  <div className="font-bold">Hostel and PG split</div>
                  <div className="grid grid-cols-2 gap-2">
                    <label>
                      Hostel plates
                      <input type="number" value={simState.kitchen.hostelAllocated} onChange={(e) => setSimState((p) => ({ ...p, kitchen: { ...p.kitchen, hostelAllocated: Number(e.target.value) } }))} className="mt-1 w-full rounded-lg border border-steel-300 bg-white px-3 py-2" />
                    </label>
                    <label>
                      PG parcels
                      <input type="number" value={simState.kitchen.pgAllocated} onChange={(e) => setSimState((p) => ({ ...p, kitchen: { ...p.kitchen, pgAllocated: Number(e.target.value) } }))} className="mt-1 w-full rounded-lg border border-steel-300 bg-white px-3 py-2" />
                    </label>
                  </div>
                  <div className="text-sm text-slate-600">
                    Prepared: {simState.kitchen.preparedPortions} · Dispatched PG: {simState.kitchen.pgDispatched} · Remaining: {Math.max(0, simState.kitchen.preparedPortions - simState.kitchen.hostelAllocated - simState.kitchen.pgDispatched)}
                  </div>
                  <button
                    onClick={() => setSimState((p) => ({ ...p, kitchen: { ...p.kitchen, pgDispatched: Math.min(p.kitchen.pgAllocated, p.kitchen.pgDispatched + 5) } }))}
                    className="w-full rounded-lg bg-ink py-2.5 font-semibold text-white"
                  >
                    Send 5 PG parcels
                  </button>
                </div>

                {simInvResult && (
                  <div className="rounded-2xl bg-steel-100 p-4 space-y-1.5">
                    <div className="font-bold">Ingredients used ({simInvResult.prepared_servings} plates)</div>
                    {simInvResult.idempotent_replay && (
                      <div className="text-sm font-semibold text-amber-700">Already counted for this batch, so nothing was deducted twice.</div>
                    )}
                    {simInvResult.items.slice(0, 6).map((it) => (
                      <div key={it.ingredient_name} className="flex justify-between border-b border-slate-100 pb-1 text-sm">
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
                      <span className="flex items-center gap-1"><Brain className="h-3.5 w-3.5" /> Today’s real forecast</span>
                      <button onClick={fetchBackendForecast} className="text-sm underline">Refresh</button>
                    </div>
                    <div className="grid grid-cols-2 gap-1 text-sm">
                      <div>Eating: <strong>{liveForecast.declared_eating}</strong> ({liveForecast.participation_coverage}%)</div>
                      <div>Model says: <strong>{liveForecast.ml_forecast}</strong></div>
                      <div>Cook: <strong>{liveForecast.recommended_preparation}</strong></div>
                      <div>In the model: <strong>{simState.ir.occupancy}</strong></div>
                    </div>
                  </div>
                )}

                <div className="space-y-2">
                  <div className="font-bold text-slate-900">Pick a problem and watch the hall react</div>
                  {SCENARIOS.map((sc) => (
                    <button
                      key={sc.id}
                      onClick={() => applyScenario(sc.id)}
                      className="w-full rounded-xl bg-steel-100 p-3.5 text-left hover:bg-turmeric-100"
                    >
                      <div className="font-semibold text-slate-900">{sc.name.replace(/^Scenario \w: /, '')}</div>
                      <div className="mt-0.5 text-sm text-ink-soft">{sc.desc}</div>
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
        <div className="panel">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
              <AlertTriangle className="h-4 w-4 text-amber-600" /> Alerts ({simState.alerts.length})
            </h2>
            {simState.alerts.length > 0 && (
              <button onClick={() => setSimState((p) => ({ ...p, alerts: [] }))} className="text-sm text-ink-soft hover:underline">Clear</button>
            )}
          </div>
          {simState.alerts.length === 0 ? (
            <div className="py-4 text-center text-sm text-ink-soft">All calm. Pick a problem under “What if” to change that.</div>
          ) : (
            <div className="max-h-40 space-y-1.5 overflow-y-auto text-sm">
              {simState.alerts.map((al) => (
                <div key={al.id} className={`flex items-center justify-between rounded-lg border px-3 py-2 ${al.severity === 'critical' ? 'border-red-200 bg-red-50 text-red-800' : 'border-amber-200 bg-amber-50 text-amber-900'}`}>
                  <span>{al.title}</span>
                  <span className="text-sm">{al.time}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="panel">
          <h2 className="mb-2 flex items-center gap-1.5 text-sm font-bold text-slate-900">
            <Activity className="h-4 w-4 text-brand-600" /> What happened
          </h2>
          <div className="max-h-40 space-y-1 overflow-y-auto text-sm">
            {simState.eventLog.map((ev) => (
              <div key={ev.id} className="flex items-center justify-between border-b border-slate-100 py-1">
                <span className="text-slate-700">
                  <span className="mr-1.5 rounded-lg bg-steel-100 px-1.5 py-0.5 font-semibold">{ev.source === 'HARDWARE_LIVE' ? 'Live' : 'Sim'}</span>
                  {ev.text}
                </span>
                <span className="shrink-0 whitespace-nowrap pl-3 text-ink-soft">{ev.time}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
