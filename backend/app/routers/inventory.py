from datetime import date, datetime
import json
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import DailyIndent, Ingredient, Profile, Recipe, StockBatch, StockMovement
from ..security import log_audit, require_roles

router = APIRouter(prefix="/api/inventory", tags=["Inventory & Indents"])


class IngredientCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=100)
    category: str = Field(..., min_length=2, max_length=50)
    unit: str = Field(..., min_length=1, max_length=20)
    available_stock: float = Field(default=0.0, ge=0)
    min_threshold: float = Field(default=10.0, ge=0)


class StockMovementRequest(BaseModel):
    ingredient_id: int
    movement_type: str = Field(..., pattern="^(addition|consumption|adjustment)$")
    quantity: float = Field(..., gt=0)
    notes: str = Field(default="", max_length=250)


class IndentGenerateRequest(BaseModel):
    indent_date: date
    session_code: str = Field(..., pattern="^(breakfast|lunch|snacks|dinner)$")
    planned_servings: int = Field(..., ge=1, le=10000)


@router.get("/ingredients")
def list_ingredients(
    current_user: Profile = Depends(require_roles(["manager", "kitchen"])),
    db: Session = Depends(get_db),
):
    rows = db.query(Ingredient).order_by(Ingredient.category.asc(), Ingredient.name.asc()).all()
    return [
        {
            "id": i.id,
            "name": i.name,
            "category": i.category,
            "unit": i.unit,
            "available_stock": round(i.available_stock, 2),
            "min_threshold": round(i.min_threshold, 2),
            "is_low_stock": i.available_stock <= i.min_threshold,
            "updated_at": i.updated_at.isoformat(),
        }
        for i in rows
    ]


@router.post("/ingredients")
def create_ingredient(
    payload: IngredientCreate,
    current_user: Profile = Depends(require_roles(["manager"])),
    db: Session = Depends(get_db),
):
    if db.query(Ingredient).filter(Ingredient.name == payload.name.strip()).first():
        raise HTTPException(status_code=409, detail="Ingredient with this name already exists")
    ing = Ingredient(
        name=payload.name.strip(),
        category=payload.category.strip(),
        unit=payload.unit.strip(),
        available_stock=payload.available_stock,
        min_threshold=payload.min_threshold,
    )
    db.add(ing)
    db.commit()
    db.refresh(ing)
    log_audit(db, current_user, "CREATE_INGREDIENT", "ingredients", ing.name)
    return {"message": "Ingredient added", "id": ing.id}


@router.post("/stock")
def record_stock_movement(
    payload: StockMovementRequest,
    current_user: Profile = Depends(require_roles(["manager", "kitchen"])),
    db: Session = Depends(get_db),
):
    ing = db.query(Ingredient).filter(Ingredient.id == payload.ingredient_id).first()
    if not ing:
        raise HTTPException(status_code=404, detail="Ingredient not found")

    if payload.movement_type == "addition":
        delta = payload.quantity
        ing.available_stock += delta
        db.add(StockBatch(ingredient_id=ing.id, quantity=delta))
    elif payload.movement_type == "consumption":
        if ing.available_stock < payload.quantity:
            raise HTTPException(status_code=400, detail=f"Insufficient stock for {ing.name} (available: {ing.available_stock} {ing.unit})")
        delta = -payload.quantity
        ing.available_stock += delta
    else:  # adjustment sets absolute stock level
        delta = payload.quantity - ing.available_stock
        ing.available_stock = payload.quantity

    ing.updated_at = datetime.utcnow()
    db.add(
        StockMovement(
            ingredient_id=ing.id,
            movement_type=payload.movement_type,
            quantity_delta=delta,
            notes=payload.notes,
            performed_by=current_user.id,
        )
    )
    db.commit()
    log_audit(db, current_user, "STOCK_MOVEMENT", "ingredients", f"{ing.name} {payload.movement_type}: {delta}")
    return {
        "message": "Stock updated",
        "available_stock": round(ing.available_stock, 2),
        "is_low_stock": ing.available_stock <= ing.min_threshold,
    }


@router.get("/movements")
def list_stock_movements(
    current_user: Profile = Depends(require_roles(["manager", "kitchen"])),
    db: Session = Depends(get_db),
):
    rows = db.query(StockMovement).order_by(StockMovement.created_at.desc()).limit(30).all()
    ing_map = {i.id: i.name for i in db.query(Ingredient).all()}
    return [
        {
            "id": m.id,
            "ingredient_name": ing_map.get(m.ingredient_id, "Unknown"),
            "movement_type": m.movement_type,
            "quantity_delta": round(m.quantity_delta, 2),
            "notes": m.notes,
            "created_at": m.created_at.isoformat(),
        }
        for m in rows
    ]


@router.post("/indents/calculate")
def calculate_indent(
    payload: IndentGenerateRequest,
    current_user: Profile = Depends(require_roles(["manager", "kitchen"])),
    db: Session = Depends(get_db),
):
    recipe = db.query(Recipe).filter(Recipe.session_code == payload.session_code).first()
    if not recipe:
        raise HTTPException(status_code=404, detail="No recipe configured for this meal session")

    scale = payload.planned_servings / float(recipe.base_servings or 100)
    items = []
    for ri in recipe.ingredients:
        ing = ri.ingredient
        req = round(ri.qty_per_100_servings * scale, 2)
        avail = round(ing.available_stock, 2)
        shortfall = round(max(0.0, req - avail), 2)
        # Purchase quantity includes bringing stock back above min_threshold if needed
        purchase_qty = round(max(shortfall, (req + ing.min_threshold - avail) if avail - req < ing.min_threshold else 0.0), 2)
        items.append({
            "ingredient_id": ing.id,
            "ingredient_name": ing.name,
            "unit": ing.unit,
            "required_qty": req,
            "available_stock": avail,
            "additional_required": shortfall,
            "estimated_purchase_qty": purchase_qty,
        })

    return {
        "indent_date": payload.indent_date.isoformat(),
        "session_code": payload.session_code,
        "recipe_name": recipe.name,
        "planned_servings": payload.planned_servings,
        "items": items,
    }


@router.post("/indents/generate")
def generate_and_save_indent(
    payload: IndentGenerateRequest,
    current_user: Profile = Depends(require_roles(["manager"])),
    db: Session = Depends(get_db),
):
    calc = calculate_indent(payload=payload, current_user=current_user, db=db)
    indent = DailyIndent(
        indent_date=payload.indent_date,
        session_code=payload.session_code,
        planned_servings=payload.planned_servings,
        items_json=json.dumps(calc["items"]),
        generated_by=current_user.id,
    )
    db.add(indent)
    db.commit()
    db.refresh(indent)
    log_audit(db, current_user, "GENERATE_INDENT", "daily_indents", f"{payload.indent_date} {payload.session_code}: {payload.planned_servings} servings")
    return {"message": "Daily indent generated and saved", "id": indent.id, **calc}


@router.get("/indents")
def list_indents(
    current_user: Profile = Depends(require_roles(["manager", "kitchen"])),
    db: Session = Depends(get_db),
):
    rows = db.query(DailyIndent).order_by(DailyIndent.created_at.desc()).limit(20).all()
    return [
        {
            "id": d.id,
            "indent_date": d.indent_date.isoformat(),
            "session_code": d.session_code,
            "planned_servings": d.planned_servings,
            "items": json.loads(d.items_json),
            "created_at": d.created_at.isoformat(),
        }
        for d in rows
    ]
