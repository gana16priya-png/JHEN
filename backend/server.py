"""
JHEN Backend Gateway
- JWT email/password auth + Emergent Google Auth (session cookie)
- Cloud inference routing via Gemini (emergentintegrations) with SSE streaming
- Conversation + message persistence (multi-turn context)
- Analytics logging to MongoDB
"""

import os
import re
import uuid
import asyncio
import logging
import bcrypt
import jwt
import httpx
from pathlib import Path
from datetime import datetime, timezone, timedelta
from typing import Annotated, List, Optional, AsyncIterator

from fastapi import FastAPI, APIRouter, HTTPException, Depends, Request, Response, Cookie
from fastapi.responses import StreamingResponse
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
from dotenv import load_dotenv
from pydantic import BaseModel, EmailStr

from emergentintegrations.llm.chat import LlmChat, UserMessage, TextDelta, StreamDone


# ------------------------------------------------------------------ env / db --
ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

MONGO_URL = os.environ["MONGO_URL"]
DB_NAME = os.environ["DB_NAME"]
EMERGENT_LLM_KEY = os.environ["EMERGENT_LLM_KEY"]
JWT_SECRET = os.environ["JWT_SECRET"]
JWT_ALGO = os.environ.get("JWT_ALGO", "HS256")

client = AsyncIOMotorClient(MONGO_URL)
db = client[DB_NAME]

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
log = logging.getLogger("jhen")


# -------------------------------------------------------------------- models --
class RegisterReq(BaseModel):
    name: str
    email: EmailStr
    password: str


class LoginReq(BaseModel):
    email: EmailStr
    password: str


class InferenceReq(BaseModel):
    prompt: str
    conversation_id: str
    system_prompt: Optional[str] = (
        "You are JHEN, a high-performance hybrid AI assistant. Be concise and helpful."
    )
    model: Optional[str] = "gemini-3-flash-preview"


class LocalLogReq(BaseModel):
    """Used to persist a locally-generated assistant message."""
    conversation_id: str
    user_prompt: str
    assistant_text: str
    tokens: int
    latency_ms: float
    tps: float
    tier: str = "local"
    routing_reason: str = ""


class AnalyticsLog(BaseModel):
    prompt: str
    tier: str
    tokens: int
    latency_ms: float
    tps: float
    cost_saved_usd: float
    routing_reason: str


class User(BaseModel):
    user_id: str
    email: str
    name: str
    picture: Optional[str] = None


class ConversationCreate(BaseModel):
    title: Optional[str] = None


class ConversationPatch(BaseModel):
    title: str


class SharePatch(BaseModel):
    public: bool


class TemplateCreate(BaseModel):
    label: str
    prompt: str


class TemplatePatch(BaseModel):
    label: str
    prompt: str


# -------------------------------------------------------------------- helpers --
def hash_password(pw: str) -> str:
    return bcrypt.hashpw(pw.encode(), bcrypt.gensalt()).decode()


def verify_password(pw: str, hashed: str) -> bool:
    return bcrypt.checkpw(pw.encode(), hashed.encode())


def make_jwt(user_id: str) -> str:
    payload = {
        "sub": user_id,
        "iat": datetime.now(timezone.utc),
        "exp": datetime.now(timezone.utc) + timedelta(days=7),
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGO)


async def get_current_user(
    request: Request,
    session_token: Annotated[Optional[str], Cookie()] = None,
) -> User:
    token = session_token
    auth_header = request.headers.get("Authorization") or ""
    if auth_header.lower().startswith("bearer "):
        token = auth_header[7:].strip() or token

    if not token:
        raise HTTPException(status_code=401, detail="Not authenticated")

    session_doc = await db.user_sessions.find_one({"session_token": token}, {"_id": 0})
    if session_doc:
        expires_at = session_doc["expires_at"]
        if isinstance(expires_at, str):
            expires_at = datetime.fromisoformat(expires_at)
        if expires_at.tzinfo is None:
            expires_at = expires_at.replace(tzinfo=timezone.utc)
        if expires_at < datetime.now(timezone.utc):
            raise HTTPException(status_code=401, detail="Session expired")
        user_doc = await db.users.find_one({"user_id": session_doc["user_id"]}, {"_id": 0})
        if not user_doc:
            raise HTTPException(status_code=401, detail="User not found")
        return User(**user_doc)

    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGO])
    except jwt.PyJWTError:
        raise HTTPException(status_code=401, detail="Invalid token")
    user_doc = await db.users.find_one({"user_id": payload["sub"]}, {"_id": 0})
    if not user_doc:
        raise HTTPException(status_code=401, detail="User not found")
    return User(**user_doc)


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


# ----------------------------------------------------------------------- app --
app = FastAPI(title="JHEN Gateway")
api = APIRouter(prefix="/api")


@api.get("/")
async def root():
    return {"service": "JHEN Gateway", "status": "ok"}


# ===== AUTH: email / password (JWT) =====
@api.post("/auth/register")
async def register(req: RegisterReq):
    existing = await db.users.find_one({"email": req.email}, {"_id": 0})
    if existing:
        raise HTTPException(status_code=400, detail="Email already registered")
    user_id = f"user_{uuid.uuid4().hex[:12]}"
    doc = {
        "user_id": user_id,
        "email": req.email,
        "name": req.name,
        "picture": None,
        "password_hash": hash_password(req.password),
        "auth_provider": "password",
        "created_at": _now_iso(),
    }
    await db.users.insert_one(doc)
    token = make_jwt(user_id)
    return {
        "token": token,
        "user": {"user_id": user_id, "email": req.email, "name": req.name, "picture": None},
    }


@api.post("/auth/login")
async def login(req: LoginReq):
    user = await db.users.find_one({"email": req.email}, {"_id": 0})
    if not user or not user.get("password_hash"):
        raise HTTPException(status_code=401, detail="Invalid credentials")
    if not verify_password(req.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid credentials")
    token = make_jwt(user["user_id"])
    return {
        "token": token,
        "user": {
            "user_id": user["user_id"],
            "email": user["email"],
            "name": user["name"],
            "picture": user.get("picture"),
        },
    }


# ===== AUTH: Emergent Google OAuth session exchange =====
@api.post("/auth/session")
async def auth_session(request: Request, response: Response):
    body = await request.json()
    session_id = body.get("session_id")
    if not session_id:
        raise HTTPException(status_code=400, detail="session_id required")

    async with httpx.AsyncClient(timeout=10.0) as hc:
        r = await hc.get(
            "https://demobackend.emergentagent.com/auth/v1/env/oauth/session-data",
            headers={"X-Session-ID": session_id},
        )
    if r.status_code != 200:
        raise HTTPException(status_code=401, detail="Invalid session_id")

    data = r.json()
    email = data["email"]
    name = data.get("name", email.split("@")[0])
    picture = data.get("picture")
    session_token = data["session_token"]

    existing = await db.users.find_one({"email": email}, {"_id": 0})
    if existing:
        user_id = existing["user_id"]
        await db.users.update_one(
            {"user_id": user_id}, {"$set": {"name": name, "picture": picture}}
        )
    else:
        user_id = f"user_{uuid.uuid4().hex[:12]}"
        await db.users.insert_one({
            "user_id": user_id,
            "email": email,
            "name": name,
            "picture": picture,
            "auth_provider": "google",
            "created_at": _now_iso(),
        })

    expires_at = datetime.now(timezone.utc) + timedelta(days=7)
    await db.user_sessions.insert_one({
        "user_id": user_id,
        "session_token": session_token,
        "expires_at": expires_at.isoformat(),
        "created_at": _now_iso(),
    })

    response.set_cookie(
        key="session_token",
        value=session_token,
        httponly=True,
        secure=True,
        samesite="none",
        path="/",
        max_age=7 * 24 * 60 * 60,
    )
    return {"user": {"user_id": user_id, "email": email, "name": name, "picture": picture}}


@api.get("/auth/me", response_model=User)
async def me(user: User = Depends(get_current_user)):
    return user


@api.post("/auth/logout")
async def logout(
    response: Response,
    request: Request,
    session_token: Annotated[Optional[str], Cookie()] = None,
):
    token = session_token
    auth_header = request.headers.get("Authorization") or ""
    if auth_header.lower().startswith("bearer "):
        token = auth_header[7:].strip() or token
    if token:
        await db.user_sessions.delete_one({"session_token": token})
    response.delete_cookie("session_token", path="/")
    return {"ok": True}


# ===== CONVERSATIONS =====
async def _get_conversation(conv_id: str, user_id: str) -> dict:
    doc = await db.conversations.find_one({"conversation_id": conv_id, "user_id": user_id}, {"_id": 0})
    if not doc:
        raise HTTPException(status_code=404, detail="Conversation not found")
    return doc


def _derive_title(text: str) -> str:
    t = (text or "").strip().split("\n")[0]
    return (t[:60] + "…") if len(t) > 60 else (t or "New chat")


@api.post("/conversations")
async def create_conversation(req: ConversationCreate, user: User = Depends(get_current_user)):
    conv_id = f"conv_{uuid.uuid4().hex[:12]}"
    doc = {
        "conversation_id": conv_id,
        "user_id": user.user_id,
        "title": req.title or "New chat",
        "created_at": _now_iso(),
        "updated_at": _now_iso(),
        "message_count": 0,
    }
    await db.conversations.insert_one(doc)
    doc.pop("_id", None)
    return doc


@api.get("/conversations")
async def list_conversations(user: User = Depends(get_current_user)):
    rows = (
        await db.conversations.find({"user_id": user.user_id}, {"_id": 0})
        .sort("updated_at", -1)
        .to_list(200)
    )
    return rows


@api.patch("/conversations/{conv_id}")
async def patch_conversation(conv_id: str, req: ConversationPatch, user: User = Depends(get_current_user)):
    await _get_conversation(conv_id, user.user_id)
    await db.conversations.update_one(
        {"conversation_id": conv_id, "user_id": user.user_id},
        {"$set": {"title": req.title, "updated_at": _now_iso()}},
    )
    return {"ok": True}


@api.delete("/conversations/{conv_id}")
async def delete_conversation(conv_id: str, user: User = Depends(get_current_user)):
    await _get_conversation(conv_id, user.user_id)
    await db.conversations.delete_one({"conversation_id": conv_id, "user_id": user.user_id})
    await db.messages.delete_many({"conversation_id": conv_id, "user_id": user.user_id})
    return {"ok": True}


@api.post("/conversations/{conv_id}/share")
async def share_conversation(conv_id: str, req: SharePatch, user: User = Depends(get_current_user)):
    convo = await _get_conversation(conv_id, user.user_id)
    if req.public:
        share_token = convo.get("share_token") or uuid.uuid4().hex
        await db.conversations.update_one(
            {"conversation_id": conv_id, "user_id": user.user_id},
            {"$set": {"is_public": True, "share_token": share_token, "updated_at": _now_iso()}},
        )
        return {"is_public": True, "share_token": share_token}
    else:
        await db.conversations.update_one(
            {"conversation_id": conv_id, "user_id": user.user_id},
            {"$set": {"is_public": False, "updated_at": _now_iso()}},
        )
        return {"is_public": False, "share_token": None}


@api.get("/share/{share_token}")
async def get_shared(share_token: str):
    convo = await db.conversations.find_one(
        {"share_token": share_token, "is_public": True}, {"_id": 0}
    )
    if not convo:
        raise HTTPException(status_code=404, detail="Shared conversation not found")
    msgs = await db.messages.find(
        {"conversation_id": convo["conversation_id"]}, {"_id": 0, "user_id": 0}
    ).sort("created_at", 1).to_list(2000)
    owner = await db.users.find_one(
        {"user_id": convo["user_id"]}, {"_id": 0, "name": 1, "picture": 1}
    )
    return {
        "conversation": {
            "conversation_id": convo["conversation_id"],
            "title": convo.get("title", "Shared chat"),
            "created_at": convo.get("created_at"),
            "message_count": convo.get("message_count", 0),
        },
        "messages": msgs,
        "owner": {"name": owner.get("name") if owner else "Anonymous", "picture": owner.get("picture") if owner else None},
    }


# ===== PROMPT TEMPLATES =====
@api.get("/prompt-templates")
async def list_templates(user: User = Depends(get_current_user)):
    rows = (
        await db.prompt_templates.find({"user_id": user.user_id}, {"_id": 0})
        .sort("created_at", -1)
        .to_list(200)
    )
    return rows


@api.post("/prompt-templates")
async def create_template(req: TemplateCreate, user: User = Depends(get_current_user)):
    if not req.prompt or not req.prompt.strip():
        raise HTTPException(status_code=400, detail="prompt must not be empty")
    tpl_id = f"tpl_{uuid.uuid4().hex[:12]}"
    doc = {
        "template_id": tpl_id,
        "user_id": user.user_id,
        "label": req.label.strip()[:80] or "Untitled",
        "prompt": req.prompt,
        "created_at": _now_iso(),
        "updated_at": _now_iso(),
    }
    await db.prompt_templates.insert_one(doc)
    doc.pop("_id", None)
    return doc


@api.patch("/prompt-templates/{tpl_id}")
async def update_template(tpl_id: str, req: TemplatePatch, user: User = Depends(get_current_user)):
    if not req.prompt or not req.prompt.strip():
        raise HTTPException(status_code=400, detail="prompt must not be empty")
    existing = await db.prompt_templates.find_one(
        {"template_id": tpl_id, "user_id": user.user_id}, {"_id": 0}
    )
    if not existing:
        raise HTTPException(status_code=404, detail="Template not found")
    await db.prompt_templates.update_one(
        {"template_id": tpl_id, "user_id": user.user_id},
        {"$set": {"label": req.label.strip()[:80] or "Untitled", "prompt": req.prompt, "updated_at": _now_iso()}},
    )
    return {"ok": True}


@api.delete("/prompt-templates/{tpl_id}")
async def delete_template(tpl_id: str, user: User = Depends(get_current_user)):
    res = await db.prompt_templates.delete_one(
        {"template_id": tpl_id, "user_id": user.user_id}
    )
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Template not found")
    return {"ok": True}


@api.get("/conversations/{conv_id}/messages")
async def list_messages(conv_id: str, user: User = Depends(get_current_user)):
    await _get_conversation(conv_id, user.user_id)
    rows = (
        await db.messages.find({"conversation_id": conv_id, "user_id": user.user_id}, {"_id": 0})
        .sort("created_at", 1)
        .to_list(2000)
    )
    return rows


async def _store_message(conv_id: str, user_id: str, role: str, content: str, meta: Optional[dict] = None):
    msg = {
        "message_id": str(uuid.uuid4()),
        "conversation_id": conv_id,
        "user_id": user_id,
        "role": role,
        "content": content,
        "meta": meta or {},
        "created_at": _now_iso(),
    }
    await db.messages.insert_one(msg)
    await db.conversations.update_one(
        {"conversation_id": conv_id, "user_id": user_id},
        {"$inc": {"message_count": 1}, "$set": {"updated_at": _now_iso()}},
    )
    msg.pop("_id", None)
    return msg


# Endpoint used by the in-browser local LLM to persist its completed reply.
@api.post("/conversations/local-message")
async def store_local_message(req: LocalLogReq, user: User = Depends(get_current_user)):
    await _get_conversation(req.conversation_id, user.user_id)
    # user msg
    await _store_message(req.conversation_id, user.user_id, "user", req.user_prompt)
    # auto-title if first user msg in convo
    convo = await db.conversations.find_one(
        {"conversation_id": req.conversation_id, "user_id": user.user_id}, {"_id": 0}
    )
    if convo and (convo.get("title") in (None, "", "New chat")):
        await db.conversations.update_one(
            {"conversation_id": req.conversation_id},
            {"$set": {"title": _derive_title(req.user_prompt)}},
        )
    # assistant msg with metrics
    await _store_message(
        req.conversation_id, user.user_id, "assistant", req.assistant_text,
        meta={
            "tier": req.tier,
            "tokens": req.tokens,
            "latency_ms": req.latency_ms,
            "tps": req.tps,
            "routing_reason": req.routing_reason,
        },
    )
    return {"ok": True}


# ===== ROUTING: Cloud Inference (SSE stream, multi-turn, fine-grained deltas) =====
WORD_RE = re.compile(r"(\s+)")


def _chunk_text(text: str, chunk_size: int = 1) -> List[str]:
    """Split a text blob into small streaming-friendly pieces (word+whitespace tokens).
    Gemini Flash often returns the full sentence as one delta; we re-chunk for UX."""
    if not text:
        return []
    parts = [p for p in WORD_RE.split(text) if p != ""]
    if chunk_size <= 1:
        return parts
    out = []
    for i in range(0, len(parts), chunk_size):
        out.append("".join(parts[i : i + chunk_size]))
    return out


async def _gemini_stream(
    conv_id: str,
    user_id: str,
    prompt: str,
    system_prompt: str,
    model: str,
) -> AsyncIterator[bytes]:
    # Load conversation history (oldest first), use as multi-turn context via session_id.
    history = await db.messages.find(
        {"conversation_id": conv_id, "user_id": user_id}, {"_id": 0}
    ).sort("created_at", 1).to_list(2000)

    chat = LlmChat(
        api_key=EMERGENT_LLM_KEY,
        session_id=conv_id,  # stable per-conversation session_id → emergentintegrations maintains history
        system_message=system_prompt,
    ).with_model("gemini", model)

    # Persist user message immediately
    await _store_message(conv_id, user_id, "user", prompt)

    # Auto-title if first user msg in convo
    if len([m for m in history if m["role"] == "user"]) == 0:
        await db.conversations.update_one(
            {"conversation_id": conv_id, "user_id": user_id},
            {"$set": {"title": _derive_title(prompt)}},
        )

    start = datetime.now(timezone.utc)
    total_tokens = 0
    full_text_parts: List[str] = []
    try:
        async for ev in chat.stream_message(UserMessage(text=prompt)):
            if isinstance(ev, TextDelta):
                # Re-chunk for finer-grained streaming UX
                pieces = _chunk_text(ev.content, chunk_size=1)
                for piece in pieces:
                    total_tokens += 1
                    full_text_parts.append(piece)
                    yield f"data: {{\"type\":\"delta\",\"content\":{_json_str(piece)}}}\n\n".encode()
                    await asyncio.sleep(0.012)  # ~80 tps visual stream
            elif isinstance(ev, StreamDone):
                break
    except Exception as e:
        log.exception("Gemini stream failed")
        yield f"data: {{\"type\":\"error\",\"message\":{_json_str(str(e))}}}\n\n".encode()
        return

    elapsed_ms = (datetime.now(timezone.utc) - start).total_seconds() * 1000.0
    tps = (total_tokens / (elapsed_ms / 1000.0)) if elapsed_ms > 0 else 0

    final_text = "".join(full_text_parts)
    # Persist assistant message with metrics
    await _store_message(
        conv_id, user_id, "assistant", final_text,
        meta={
            "tier": "cloud",
            "tokens": total_tokens,
            "latency_ms": elapsed_ms,
            "tps": tps,
            "model": model,
        },
    )

    yield (
        f"data: {{\"type\":\"done\",\"tokens\":{total_tokens},"
        f"\"latency_ms\":{elapsed_ms:.1f},\"tps\":{tps:.2f}}}\n\n"
    ).encode()


def _json_str(s: str) -> str:
    import json
    return json.dumps(s, ensure_ascii=False)


@api.post("/route/inference")
async def route_inference(req: InferenceReq, user: User = Depends(get_current_user)):
    # ensure conversation exists & belongs to user
    await _get_conversation(req.conversation_id, user.user_id)
    return StreamingResponse(
        _gemini_stream(req.conversation_id, user.user_id, req.prompt, req.system_prompt, req.model),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
            "Connection": "keep-alive",
        },
    )


# ===== ANALYTICS =====
@api.post("/analytics/log")
async def analytics_log(entry: AnalyticsLog, user: User = Depends(get_current_user)):
    doc = entry.model_dump()
    doc["log_id"] = str(uuid.uuid4())
    doc["user_id"] = user.user_id
    doc["created_at"] = _now_iso()
    await db.analytics.insert_one(doc)
    return {"ok": True, "log_id": doc["log_id"]}


@api.get("/analytics/summary")
async def analytics_summary(user: User = Depends(get_current_user)):
    pipeline = [
        {"$match": {"user_id": user.user_id}},
        {"$group": {
            "_id": "$tier",
            "count": {"$sum": 1},
            "total_tokens": {"$sum": "$tokens"},
            "avg_latency": {"$avg": "$latency_ms"},
            "avg_tps": {"$avg": "$tps"},
            "total_cost_saved": {"$sum": "$cost_saved_usd"},
        }},
    ]
    rows = await db.analytics.aggregate(pipeline).to_list(100)
    summary = {"local": {}, "cloud": {}, "total_requests": 0, "total_cost_saved": 0.0}
    for r in rows:
        tier = r["_id"]
        if tier in ("local", "cloud"):
            summary[tier] = {
                "count": r["count"],
                "total_tokens": r["total_tokens"],
                "avg_latency_ms": round(r["avg_latency"] or 0, 1),
                "avg_tps": round(r["avg_tps"] or 0, 2),
                "cost_saved_usd": round(r["total_cost_saved"] or 0, 4),
            }
            summary["total_requests"] += r["count"]
            summary["total_cost_saved"] += r["total_cost_saved"] or 0
    summary["total_cost_saved"] = round(summary["total_cost_saved"], 4)
    return summary


@api.get("/analytics/history")
async def analytics_history(user: User = Depends(get_current_user), limit: int = 50):
    rows = (
        await db.analytics.find({"user_id": user.user_id}, {"_id": 0})
        .sort("created_at", -1)
        .limit(limit)
        .to_list(limit)
    )
    return rows


# ---------------------------------------------------------------- wire it up --
app.include_router(api)
app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get("CORS_ORIGINS", "*").split(","),
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("shutdown")
async def shutdown():
    client.close()
