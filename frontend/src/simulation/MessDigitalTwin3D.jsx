import React, { useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Html, OrbitControls, TransformControls } from '@react-three/drei';
import * as THREE from 'three';

function clampPos(pos) {
  return [
    Math.max(-11.8, Math.min(11.8, pos[0])),
    Math.max(0, Math.min(2.5, pos[1])),
    Math.max(-7.8, Math.min(7.8, pos[2])),
  ];
}

// Natural-proportioned human figure (articulated limbs, no cartoon spheres)
function HumanAgent({ agent, isSelected, onSelect, simRunning, agentMode, reducedMotion }) {
  const groupRef = useRef();
  const leftLegRef = useRef();
  const rightLegRef = useRef();

  const isMoving = ['entering', 'queueing', 'walking_to_table', 'leaving', 'takeaway_departure'].includes(agent.state);
  const isSeated = agent.state === 'sitting' || agent.state === 'eating';

  useFrame((state, delta) => {
    if (!groupRef.current) return;
    if (simRunning && agentMode === 'AUTOMATIC' && isMoving) {
      const [tx, , tz] = agent.target;
      const cur = groupRef.current.position;
      const dx = tx - cur.x;
      const dz = tz - cur.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.15) {
        const speed = 1.6 * delta;
        cur.x += (dx / dist) * Math.min(speed, dist);
        cur.z += (dz / dist) * Math.min(speed, dist);
        groupRef.current.rotation.y = Math.atan2(dx, dz);
      }
    }
    if (!reducedMotion && isMoving && simRunning && leftLegRef.current && rightLegRef.current) {
      const swing = Math.sin(state.clock.elapsedTime * 6 + Number(agent.id.split('-')[1] || 0)) * 0.35;
      leftLegRef.current.rotation.x = swing;
      rightLegRef.current.rotation.x = -swing;
    } else if (leftLegRef.current && rightLegRef.current) {
      leftLegRef.current.rotation.x = isSeated ? -1.2 : 0;
      rightLegRef.current.rotation.x = isSeated ? -1.2 : 0;
    }
  });

  const shirtColor = agent.diningMode === 'takeaway' ? '#2563eb' : '#15803d';

  return (
    <group
      ref={groupRef}
      position={agent.pos}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(agent.id);
      }}
    >
      {/* Selection ring */}
      {isSelected && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]}>
          <ringGeometry args={[0.35, 0.45, 24]} />
          <meshBasicMaterial color="#16a34a" />
        </mesh>
      )}
      {/* Legs */}
      <mesh ref={leftLegRef} position={[-0.1, isSeated ? 0.38 : 0.4, 0]} castShadow>
        <boxGeometry args={[0.13, 0.72, 0.14]} />
        <meshStandardMaterial color="#1e293b" roughness={0.8} />
      </mesh>
      <mesh ref={rightLegRef} position={[0.1, isSeated ? 0.38 : 0.4, 0]} castShadow>
        <boxGeometry args={[0.13, 0.72, 0.14]} />
        <meshStandardMaterial color="#1e293b" roughness={0.8} />
      </mesh>
      {/* Torso */}
      <mesh position={[0, isSeated ? 0.85 : 1.02, 0]} castShadow>
        <boxGeometry args={[0.36, 0.56, 0.22]} />
        <meshStandardMaterial color={shirtColor} roughness={0.65} />
      </mesh>
      {/* Head */}
      <mesh position={[0, isSeated ? 1.28 : 1.45, 0]} castShadow>
        <sphereGeometry args={[0.13, 14, 14]} />
        <meshStandardMaterial color="#d4a373" roughness={0.6} />
      </mesh>
      {/* Takeaway box indicator */}
      {agent.diningMode === 'takeaway' && (
        <mesh position={[0.24, isSeated ? 0.78 : 0.95, 0.12]}>
          <boxGeometry args={[0.18, 0.14, 0.18]} />
          <meshStandardMaterial color="#f59e0b" roughness={0.5} />
        </mesh>
      )}
    </group>
  );
}

// Kitchen staff figure
function KitchenStaff({ position }) {
  return (
    <group position={position}>
      <mesh position={[-0.1, 0.4, 0]} castShadow>
        <boxGeometry args={[0.13, 0.72, 0.14]} />
        <meshStandardMaterial color="#334155" />
      </mesh>
      <mesh position={[0.1, 0.4, 0]} castShadow>
        <boxGeometry args={[0.13, 0.72, 0.14]} />
        <meshStandardMaterial color="#334155" />
      </mesh>
      <mesh position={[0, 1.02, 0]} castShadow>
        <boxGeometry args={[0.38, 0.58, 0.22]} />
        <meshStandardMaterial color="#f8fafc" roughness={0.5} />
      </mesh>
      <mesh position={[0, 1.46, 0]} castShadow>
        <sphereGeometry args={[0.13, 14, 14]} />
        <meshStandardMaterial color="#d4a373" />
      </mesh>
      {/* Chef cap */}
      <mesh position={[0, 1.62, 0]}>
        <cylinderGeometry args={[0.13, 0.12, 0.16, 12]} />
        <meshStandardMaterial color="#ffffff" />
      </mesh>
    </group>
  );
}

function MessObject({
  obj,
  isSelected,
  onSelect,
  simState,
  mode,
  transformMode,
  onTransformEnd,
  setOrbitEnabled,
}) {
  const meshRef = useRef();
  const servoArmRef = useRef();

  const fillPct = Math.max(
    0,
    Math.min(
      100,
      ((simState.ultrasonic.containerHeightCm - simState.ultrasonic.measuredDistanceCm) /
        Math.max(1, simState.ultrasonic.containerHeightCm)) *
        100
    )
  );

  useFrame(() => {
    if (obj.type === 'servo' && servoArmRef.current) {
      const rad = THREE.MathUtils.degToRad(simState.servo.angle);
      servoArmRef.current.rotation.z = THREE.MathUtils.lerp(servoArmRef.current.rotation.z, -rad, 0.15);
    }
  });

  const content = useMemo(() => {
    switch (obj.type) {
      case 'table':
        return (
          <group>
            {/* Tabletop (natural laminate wood) */}
            <mesh position={[0, 0.76, 0]} castShadow receiveShadow>
              <boxGeometry args={[2.4, 0.08, 1.1]} />
              <meshStandardMaterial color="#d9a866" roughness={0.45} metalness={0.05} />
            </mesh>
            {/* Steel legs */}
            {[
              [-1.05, 0.38, -0.45],
              [1.05, 0.38, -0.45],
              [-1.05, 0.38, 0.45],
              [1.05, 0.38, 0.45],
            ].map((p, idx) => (
              <mesh key={idx} position={p} castShadow>
                <cylinderGeometry args={[0.04, 0.04, 0.76, 8]} />
                <meshStandardMaterial color="#475569" metalness={0.3} roughness={0.4} />
              </mesh>
            ))}
            {/* 4 Chairs */}
            {[
              [-0.65, 0, -0.82],
              [0.65, 0, -0.82],
              [-0.65, 0, 0.82],
              [0.65, 0, 0.82],
            ].map((cp, idx) => (
              <group key={idx} position={cp}>
                <mesh position={[0, 0.44, 0]} castShadow>
                  <boxGeometry args={[0.42, 0.05, 0.42]} />
                  <meshStandardMaterial color="#334155" roughness={0.6} />
                </mesh>
                <mesh position={[0, 0.22, 0]}>
                  <boxGeometry args={[0.36, 0.44, 0.04]} />
                  <meshStandardMaterial color="#64748b" metalness={0.6} />
                </mesh>
              </group>
            ))}
          </group>
        );

      case 'counter':
        return (
          <group>
            {/* Stainless-steel serving counter */}
            <mesh position={[0, 0.5, 0]} castShadow receiveShadow>
              <boxGeometry args={[3.4, 1.0, 1.0]} />
              <meshStandardMaterial color="#dfe3ea" metalness={0.3} roughness={0.35} />
            </mesh>
            {/* Bain-marie food trays */}
            {[-1.0, -0.35, 0.35, 1.0].map((x, idx) => (
              <mesh key={idx} position={[x, 1.02, 0]} castShadow>
                <boxGeometry args={[0.52, 0.08, 0.65]} />
                <meshStandardMaterial color={idx % 2 === 0 ? '#e2e8f0' : '#d97706'} metalness={0.4} roughness={0.3} />
              </mesh>
            ))}
            {/* Sneeze guard glass */}
            <mesh position={[0, 1.32, 0.38]}>
              <boxGeometry args={[3.3, 0.45, 0.04]} />
              <meshStandardMaterial color="#bae6fd" transparent opacity={0.35} roughness={0.1} />
            </mesh>
          </group>
        );

      case 'stove':
        return (
          <group>
            <mesh position={[0, 0.42, 0]} castShadow receiveShadow>
              <boxGeometry args={[2.0, 0.84, 1.1]} />
              <meshStandardMaterial color="#94a3b8" metalness={0.3} roughness={0.4} />
            </mesh>
            {/* Large Indian hostel cooking vessels (handi/degchi) */}
            {[-0.5, 0.5].map((x, idx) => (
              <mesh key={idx} position={[x, 1.04, 0]} castShadow>
                <cylinderGeometry args={[0.36, 0.32, 0.4, 18]} />
                <meshStandardMaterial color="#e2e8f0" metalness={0.3} roughness={0.3} />
              </mesh>
            ))}
            {/* Cooking active status light */}
            <mesh position={[0, 0.9, 0.56]}>
              <sphereGeometry args={[0.06, 10, 10]} />
              <meshStandardMaterial
                color={simState.kitchen.stageIndex >= 1 && simState.kitchen.stageIndex <= 3 ? '#f59e0b' : '#16a34a'}
                emissive={simState.kitchen.stageIndex >= 1 && simState.kitchen.stageIndex <= 3 ? '#f59e0b' : '#16a34a'}
                emissiveIntensity={0.6}
              />
            </mesh>
          </group>
        );

      case 'prep_table':
        return (
          <mesh position={[0, 0.46, 0]} castShadow receiveShadow>
            <boxGeometry args={[2.6, 0.92, 1.0]} />
            <meshStandardMaterial color="#cbd5e1" metalness={0.3} roughness={0.4} />
          </mesh>
        );

      case 'storage_drum': {
        const barColor =
          simState.ultrasonic.sensorStatus !== 'normal'
            ? '#dc2626'
            : fillPct <= simState.ultrasonic.lowStockPct
            ? '#d97706'
            : '#16a34a';
        const levelH = Math.max(0.08, (fillPct / 100) * 1.3);
        return (
          <group>
            {/* Stainless/HDPE Drum */}
            <mesh position={[0, 0.75, 0]} castShadow>
              <cylinderGeometry args={[0.52, 0.52, 1.5, 18]} />
              <meshStandardMaterial color="#64748b" metalness={0.45} roughness={0.4} transparent opacity={0.45} />
            </mesh>
            {/* Internal Fill Level */}
            <mesh position={[0, levelH / 2 + 0.05, 0]}>
              <cylinderGeometry args={[0.46, 0.46, levelH, 16]} />
              <meshStandardMaterial color={barColor} roughness={0.6} />
            </mesh>
            {/* HC-SR04 Ultrasonic Sensor Cap */}
            <mesh position={[0, 1.55, 0]}>
              <boxGeometry args={[0.28, 0.1, 0.18]} />
              <meshStandardMaterial color="#1d4ed8" />
            </mesh>
          </group>
        );
      }

      case 'waste_bin': {
        const wasteAlert = simState.waste.recordedWasteKg > 10;
        return (
          <group>
            {/* HX711 Load Cell Platform */}
            <mesh position={[0, 0.08, 0]} castShadow receiveShadow>
              <boxGeometry args={[1.5, 0.16, 1.2]} />
              <meshStandardMaterial color="#334155" metalness={0.3} roughness={0.4} />
            </mesh>
            {/* Waste Bin */}
            <mesh position={[0, 0.65, 0]} castShadow>
              <cylinderGeometry args={[0.42, 0.36, 0.96, 16]} />
              <meshStandardMaterial color={wasteAlert ? '#dc2626' : '#15803d'} roughness={0.5} />
            </mesh>
          </group>
        );
      }

      case 'pg_counter':
        return (
          <group>
            <mesh position={[0, 0.5, 0]} castShadow receiveShadow>
              <boxGeometry args={[1.6, 1.0, 2.8]} />
              <meshStandardMaterial color="#cbd5e1" metalness={0.3} roughness={0.4} />
            </mesh>
            {/* PG Parcel Boxes */}
            <mesh position={[0, 1.15, -0.5]} castShadow>
              <boxGeometry args={[0.55, 0.3, 0.55]} />
              <meshStandardMaterial color="#d97706" roughness={0.7} />
            </mesh>
            <mesh position={[0, 1.15, 0.2]} castShadow>
              <boxGeometry args={[0.55, 0.3, 0.55]} />
              <meshStandardMaterial color="#d97706" roughness={0.7} />
            </mesh>
          </group>
        );

      case 'servo':
        return (
          <group>
            <mesh castShadow>
              <boxGeometry args={[0.24, 0.28, 0.18]} />
              <meshStandardMaterial color={simState.servo.state === 'faulty' ? '#dc2626' : '#1d4ed8'} />
            </mesh>
            <group ref={servoArmRef} position={[0, 0.08, 0.12]}>
              <mesh position={[0.16, 0, 0]}>
                <boxGeometry args={[0.34, 0.06, 0.04]} />
                <meshStandardMaterial color="#f8fafc" />
              </mesh>
            </group>
          </group>
        );

      case 'ir_gate':
        return (
          <group>
            {/* Sensor A & Sensor B Gate Posts */}
            <mesh position={[0, 0.75, -1.0]} castShadow>
              <boxGeometry args={[0.18, 1.5, 0.18]} />
              <meshStandardMaterial color={simState.ir.sensorAOnline ? '#16a34a' : '#dc2626'} />
            </mesh>
            <mesh position={[0, 0.75, 1.0]} castShadow>
              <boxGeometry args={[0.18, 1.5, 0.18]} />
              <meshStandardMaterial color={simState.ir.sensorBOnline ? '#16a34a' : '#dc2626'} />
            </mesh>
            {/* IR Beam Indicator */}
            <mesh position={[0, 1.0, 0]}>
              <boxGeometry args={[0.03, 0.03, 2.0]} />
              <meshBasicMaterial color={simState.ir.sensorAOnline && simState.ir.sensorBOnline ? '#ef4444' : '#475569'} />
            </mesh>
          </group>
        );

      case 'esp32':
        return (
          <group>
            <mesh position={[0, 0.55, 0]} castShadow>
              <boxGeometry args={[0.6, 1.1, 0.45]} />
              <meshStandardMaterial color="#1e293b" metalness={0.5} roughness={0.4} />
            </mesh>
            <mesh position={[0, 0.95, 0.24]}>
              <boxGeometry args={[0.36, 0.24, 0.03]} />
              <meshStandardMaterial
                color={simState.esp32.operatingMode === 'OFFLINE' ? '#dc2626' : '#10b981'}
                emissive={simState.esp32.operatingMode === 'OFFLINE' ? '#dc2626' : '#10b981'}
                emissiveIntensity={0.5}
              />
            </mesh>
          </group>
        );

      default:
        return (
          <mesh position={[0, 0.4, 0]} castShadow>
            <boxGeometry args={[0.8, 0.8, 0.8]} />
            <meshStandardMaterial color="#94a3b8" />
          </mesh>
        );
    }
  }, [obj.type, simState, fillPct]);

  const groupNode = (
    <group
      ref={meshRef}
      position={obj.pos}
      rotation={obj.rot}
      scale={[obj.scale, obj.scale, obj.scale]}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(obj.id, obj.zone);
      }}
    >
      {content}
      {isSelected && (
        <Html position={[0, 1.9, 0]} center>
          <div className="whitespace-nowrap rounded bg-ink px-2 py-0.5 text-xs font-semibold text-white shadow">
            {obj.label}
          </div>
        </Html>
      )}
    </group>
  );

  if (mode === 'EDIT' && isSelected && meshRef.current) {
    return (
      <>
        {groupNode}
        <TransformControls
          object={meshRef.current}
          mode={transformMode}
          onMouseDown={() => setOrbitEnabled(false)}
          onMouseUp={() => {
            setOrbitEnabled(true);
            if (!meshRef.current) return;
            const p = clampPos([meshRef.current.position.x, meshRef.current.position.y, meshRef.current.position.z]);
            meshRef.current.position.set(p[0], p[1], p[2]);
            onTransformEnd(obj.id, {
              pos: p,
              rot: [meshRef.current.rotation.x, meshRef.current.rotation.y, meshRef.current.rotation.z],
              scale: Number(meshRef.current.scale.x.toFixed(2)),
            });
          }}
        />
      </>
    );
  }

  return groupNode;
}

function SceneContent({
  objects,
  agents,
  simState,
  transformMode,
  onSelectObject,
  onSelectAgent,
  onSelectZone,
  onTransformEnd,
  cameraResetKey,
}) {
  const [orbitEnabled, setOrbitEnabled] = useState(true);
  const orbitRef = useRef();

  React.useEffect(() => {
    if (orbitRef.current) {
      orbitRef.current.reset();
    }
  }, [cameraResetKey]);

  const dhtAlert = simState.dht22.tempC > simState.dht22.tempThresholdC || simState.dht22.humidityPct > simState.dht22.humThresholdPct;

  return (
    <>
      <ambientLight intensity={1.7} />
      <directionalLight
        position={[12, 18, 10]}
        intensity={2.1}
        castShadow={!simState.lowPerfMode}
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
      />

      {/* Tiled Hostel Mess Floor (26m x 18m) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow onClick={() => onSelectObject(null)}>
        <planeGeometry args={[26, 18]} />
        <meshStandardMaterial color="#efe6d2" roughness={0.7} />
      </mesh>
      <gridHelper args={[26, 26, '#dccfae', '#e6dcc3']} position={[0, 0.015, 0]} scale={[1, 1, 18 / 26]} />

      {/* Architectural Walls */}
      <mesh position={[0, 2.2, -9]} receiveShadow>
        <boxGeometry args={[26, 4.4, 0.3]} />
        <meshStandardMaterial color="#fbfaf7" roughness={0.9} />
      </mesh>
      <mesh position={[13, 2.2, 0]} receiveShadow>
        <boxGeometry args={[0.3, 4.4, 18]} />
        <meshStandardMaterial color="#fbfaf7" roughness={0.9} />
      </mesh>
      <mesh position={[-13, 2.2, -3]} receiveShadow>
        <boxGeometry args={[0.3, 4.4, 12]} />
        <meshStandardMaterial color="#fbfaf7" roughness={0.9} />
      </mesh>

      {/* Painted lower wall, the way hostel walls are */}
      {[[[0, 0.75, -8.82], [26, 1.5, 0.06]], [[12.82, 0.75, 0], [0.06, 1.5, 18]], [[-12.82, 0.75, -3], [0.06, 1.5, 12]]].map(([pos, size]) => (
        <mesh key={pos.join()} position={pos} receiveShadow>
          <boxGeometry args={size} />
          <meshStandardMaterial color="#ffc72e" roughness={0.8} />
        </mesh>
      ))}

      {/* Clickable Zone Highlight Pads with Spatial Labels */}
      {[
        { id: 'dining', label: 'Dining hall', pos: [-3.2, 0.02, 4.2], size: [8.5, 6.5], color: '#16a34a' },
        { id: 'queue', label: 'Counters', pos: [-1.2, 0.02, -1.5], size: [7.5, 3.0], color: '#2563eb' },
        { id: 'kitchen', label: 'Kitchen', pos: [-2.0, 0.02, -6.2], size: [9.5, 4.0], color: '#d97706' },
        { id: 'storage', label: 'Store', pos: [8.8, 0.02, -6.2], size: [6.0, 4.0], color: dhtAlert ? '#dc2626' : '#0d9488' },
        { id: 'pg', label: 'PG parcels', pos: [8.5, 0.02, 0.8], size: [4.2, 4.2], color: '#7c3aed' },
        { id: 'waste', label: 'Waste', pos: [6.0, 0.02, 5.5], size: [3.2, 3.0], color: simState.waste.recordedWasteKg > 10 ? '#dc2626' : '#15803d' },
        { id: 'entrance', label: 'Entrance', pos: [-9.5, 0.02, 4.2], size: [3.0, 4.0], color: '#0284c7' },
      ].map((z) => (
        <group key={z.id}>
          <mesh
            rotation={[-Math.PI / 2, 0, 0]}
            position={z.pos}
            onClick={(e) => {
              e.stopPropagation();
              onSelectZone(z.id);
            }}
          >
            <planeGeometry args={z.size} />
            <meshBasicMaterial
              color={z.color}
              transparent
              opacity={simState.selectedZone === z.id ? 0.18 : 0.07}
            />
          </mesh>
          <Html position={[z.pos[0], 0.15, z.pos[2] + z.size[1] / 2 - 0.35]} center>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSelectZone(z.id);
              }}
              className={`whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                simState.selectedZone === z.id
                  ? 'bg-turmeric-400 text-ink'
                  : 'bg-white text-ink hover:bg-turmeric-200'
              }`}
            >
              {z.label}
            </button>
          </Html>
        </group>
      ))}

      {/* Kitchen Staff */}
      <KitchenStaff position={[-4.2, 0, -5.2]} />
      <KitchenStaff position={[1.2, 0, -5.0]} />

      {/* Interactive Mess Objects */}
      {objects.map((obj) => (
        <MessObject
          key={obj.id}
          obj={obj}
          isSelected={simState.selectedObjectId === obj.id}
          onSelect={(id, zone) => {
            onSelectObject(id);
            if (zone) onSelectZone(zone);
          }}
          simState={simState}
          mode={simState.mode}
          transformMode={transformMode}
          onTransformEnd={onTransformEnd}
          setOrbitEnabled={setOrbitEnabled}
        />
      ))}

      {/* Representative Student Agents */}
      {agents.map((ag) => (
        <HumanAgent
          key={ag.id}
          agent={ag}
          isSelected={simState.selectedAgentId === ag.id}
          onSelect={onSelectAgent}
          simRunning={simState.running}
          agentMode={simState.agentMode}
          reducedMotion={simState.reducedMotion}
        />
      ))}

      <OrbitControls
        ref={orbitRef}
        enabled={orbitEnabled}
        maxPolarAngle={Math.PI / 2.15}
        minDistance={5}
        maxDistance={32}
      />
    </>
  );
}

class WebGLErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

export default function MessDigitalTwin3D(props) {
  const fallbackView = (
    <div className="flex h-[420px] flex-col items-center justify-center rounded-panel bg-ink p-6 text-center text-white">
      <div className="text-2xl font-bold">The 3D view is off</div>
      <p className="mt-2 max-w-md text-white/75">
        {props.simState.ir.occupancy} inside, {props.simState.crowd.queueLength} in line, store at{' '}
        {Math.round(
          ((props.simState.ultrasonic.containerHeightCm - props.simState.ultrasonic.measuredDistanceCm) /
            props.simState.ultrasonic.containerHeightCm) *
            100
        )}
        %, {props.simState.kitchen.preparedPortions} plates cooked. Everything still runs without it.
      </p>
    </div>
  );

  if (props.simState.lowPerfMode) {
    return fallbackView;
  }

  return (
    <WebGLErrorBoundary fallback={fallbackView}>
      <div className="relative isolate h-[420px] w-full overflow-hidden rounded-panel bg-ink sm:h-[540px]">
        <Canvas
          shadows
          dpr={[1, 1.5]}
          camera={{ position: [11, 13, 16], fov: 45 }}
          frameloop={props.simState.running || props.simState.mode === 'EDIT' ? 'always' : 'demand'}
        >
          <color attach="background" args={['#2a0f31']} />
          <SceneContent {...props} />
        </Canvas>
        <div className="pointer-events-none absolute bottom-3 left-3 rounded-lg bg-ink px-3 py-1.5 text-sm text-white">
          Drag to turn, scroll to zoom, tap a label to see that area
        </div>
      </div>
    </WebGLErrorBoundary>
  );
}
