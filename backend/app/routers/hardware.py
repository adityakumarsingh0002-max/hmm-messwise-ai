from datetime import date, datetime
import json
from typing import Dict, Set
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import Device, DeviceUpdate, PreparationPlan, Profile
from ..security import get_current_user, log_audit, require_roles

router = APIRouter(prefix="/api/hardware", tags=["ESP32 & IoT Telemetry"])

# In-memory deduplication & telemetry log (strictly separated from production attendance)
_PROCESSED_SEQUENCES: Dict[str, Set[int]] = {}
_TELEMETRY_LOG: list = []


class SimulatedDisplaySync(BaseModel):
    session_code: str = Field(default="lunch", pattern="^(breakfast|lunch|snacks|dinner)$")
    operating_mode: str = Field(default="SOFTWARE_SIMULATION", pattern="^(SOFTWARE_SIMULATION|HARDWARE_LIVE|OFFLINE)$")


class TelemetryPacket(BaseModel):
    device_id: str = Field(..., min_length=3, max_length=60)
    sensor_id: str = Field(..., min_length=2, max_length=60)
    sensor_type: str = Field(..., pattern="^(IR_ENTRY|IR_EXIT|PLATE_IR|HCSR04|DHT22_TEMP|DHT22_HUM|HX711_LOAD|MOISTURE|SG90_SERVO)$")
    reading: float
    unit: str = Field(..., min_length=1, max_length=20)
    timestamp: str
    status: str = Field(default="normal", pattern="^(normal|active|warning|critical|offline|faulty)$")
    source: str = Field(default="SIMULATION", pattern="^(SIMULATION|HARDWARE_LIVE)$")
    sequence_number: int = Field(..., ge=1)


_SENSOR_RANGES = {
    "IR_ENTRY": (0, 1),
    "IR_EXIT": (0, 1),
    "PLATE_IR": (0, 1),
    "HCSR04": (0.0, 400.0),
    "DHT22_TEMP": (-10.0, 85.0),
    "DHT22_HUM": (0.0, 100.0),
    "HX711_LOAD": (0.0, 500.0),
    "MOISTURE": (0.0, 100.0),
    "SG90_SERVO": (0.0, 180.0),
}


@router.get("/status")
def get_simulated_device_status(
    session_code: str = "lunch",
    current_user: Profile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    device = db.query(Device).filter(Device.device_code == "ESP32-KITCHEN-01").first()
    if not device:
        device = Device(
            device_code="ESP32-KITCHEN-01",
            location="Main Hostel Kitchen Serving Counter",
            is_simulated=True,
            connection_status="SOFTWARE_SIMULATION",
        )
        db.add(device)
        db.commit()
        db.refresh(device)

    today = date.today()
    plan = (
        db.query(PreparationPlan)
        .filter(PreparationPlan.meal_date == today, PreparationPlan.session_code == session_code)
        .first()
    )
    latest_update = (
        db.query(DeviceUpdate)
        .filter(DeviceUpdate.device_id == device.id)
        .order_by(DeviceUpdate.sent_at.desc())
        .first()
    )

    return {
        "device_code": device.device_code,
        "location": device.location,
        "is_simulated": device.connection_status != "HARDWARE_LIVE",
        "operating_mode": device.connection_status if device.connection_status in ("SOFTWARE_SIMULATION", "HARDWARE_LIVE", "OFFLINE") else "SOFTWARE_SIMULATION",
        "disclaimer": "Software Simulation Mode active unless verified physical ESP32 hardware is connected.",
        "last_heartbeat": device.last_heartbeat.isoformat(),
        "display_payload": {
            "meal_date": today.isoformat(),
            "session_code": session_code,
            "expected_meal_count": (plan.expected_onsite + plan.expected_takeaway) if plan else 62,
            "approved_preparation_quantity": plan.approved_quantity if plan else 67,
            "onsite_count": plan.expected_onsite if plan else 46,
            "takeaway_count": plan.expected_takeaway if plan else 16,
            "preparation_status": plan.status if plan else "awaiting_approval",
        },
        "recent_telemetry": _TELEMETRY_LOG[-20:][::-1],
        "last_sync_at": latest_update.sent_at.isoformat() if latest_update else device.last_heartbeat.isoformat(),
    }


@router.post("/sync")
def sync_simulated_device(
    payload: SimulatedDisplaySync,
    current_user: Profile = Depends(require_roles(["manager", "kitchen"])),
    db: Session = Depends(get_db),
):
    device = db.query(Device).filter(Device.device_code == "ESP32-KITCHEN-01").first()
    if not device:
        device = Device(device_code="ESP32-KITCHEN-01", location="Main Hostel Kitchen Serving Counter", is_simulated=True)
        db.add(device)
        db.flush()

    device.connection_status = payload.operating_mode
    device.is_simulated = payload.operating_mode != "HARDWARE_LIVE"
    device.last_heartbeat = datetime.utcnow()

    status_data = get_simulated_device_status(session_code=payload.session_code, current_user=current_user, db=db)
    db.add(DeviceUpdate(device_id=device.id, payload_json=json.dumps(status_data["display_payload"])))
    db.commit()
    log_audit(db, current_user, "SYNC_ESP32_MODE", "devices", f"{payload.session_code} ({payload.operating_mode})")
    return {"message": f"ESP32 mode set to {payload.operating_mode}", **status_data}


@router.post("/telemetry")
def ingest_telemetry(
    packet: TelemetryPacket,
    current_user: Profile = Depends(require_roles(["manager", "kitchen"])),
):
    # Validate reading range
    lo, hi = _SENSOR_RANGES[packet.sensor_type]
    if not (lo <= packet.reading <= hi):
        raise HTTPException(status_code=400, detail=f"{packet.sensor_type} reading {packet.reading} out of valid range [{lo}, {hi}]")

    # Duplicate sequence check
    key = f"{packet.device_id}:{packet.sensor_id}"
    seen = _PROCESSED_SEQUENCES.setdefault(key, set())
    if packet.sequence_number in seen:
        raise HTTPException(status_code=409, detail=f"Duplicate sequence_number {packet.sequence_number} rejected")
    seen.add(packet.sequence_number)

    record = packet.model_dump()
    _TELEMETRY_LOG.append(record)
    if len(_TELEMETRY_LOG) > 200:
        del _TELEMETRY_LOG[:100]

    return {"accepted": True, "source": packet.source, "sequence_number": packet.sequence_number}
