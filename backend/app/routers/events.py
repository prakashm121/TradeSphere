from fastapi import APIRouter, Depends, Query, HTTPException
from sqlalchemy.orm import Session
from typing import List, Dict, Any

from app.core.database import get_db
from app.models.outbox import OutboxEvent

router = APIRouter(prefix="/events", tags=["events"])


@router.get("/resync")
def resync_events(
    since: int = Query(0, ge=0, description="Last received outbox event sequence ID"),
    limit: int = Query(100, ge=1, le=500),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    """
    REST gap recovery endpoint for WebSocket clients.
    Fetches missing outbox events since the client's last observed sequence.
    """
    events = (
        db.query(OutboxEvent)
        .filter(OutboxEvent.id > since)
        .order_by(OutboxEvent.id.asc())
        .limit(limit)
        .all()
    )

    max_id = db.query(OutboxEvent.id).order_by(OutboxEvent.id.desc()).first()
    current_head = max_id[0] if max_id else 0

    return {
        "since": since,
        "current_head": current_head,
        "count": len(events),
        "events": [
            {
                "id": e.id,
                "event_type": e.event_type,
                "aggregate_type": e.aggregate_type,
                "aggregate_id": e.aggregate_id,
                "payload": e.payload,
                "created_at": e.created_at.isoformat() if e.created_at else None,
            }
            for e in events
        ],
    }
