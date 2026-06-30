"""JHEN backend integration tests (Phase 2: conversations + fine-grained streaming)."""
import os
import re
import json
import uuid
import pytest
import requests

# Always source BASE_URL from frontend/.env (single source of truth for preview URL)
BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "").rstrip("/")
try:
    with open("/app/frontend/.env") as f:
        for line in f:
            if line.startswith("REACT_APP_BACKEND_URL"):
                BASE_URL = line.split("=", 1)[1].strip().rstrip("/")
                break
except Exception:
    pass

assert BASE_URL, "REACT_APP_BACKEND_URL is not configured"
API = f"{BASE_URL}/api"

TEST_EMAIL = "test1@jhen.dev"
TEST_PASSWORD = "jhen123"


@pytest.fixture(scope="session")
def session():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    return s


@pytest.fixture(scope="session")
def auth(session):
    """Login (or register) the preset test user and return (token, user_id)."""
    r = session.post(f"{API}/auth/login", json={"email": TEST_EMAIL, "password": TEST_PASSWORD})
    if r.status_code != 200:
        r = session.post(f"{API}/auth/register", json={"name": "Test One", "email": TEST_EMAIL, "password": TEST_PASSWORD})
        assert r.status_code in (200, 201), f"register failed: {r.status_code} {r.text}"
    data = r.json()
    assert "token" in data and "user" in data
    return data["token"], data["user"]["user_id"]


@pytest.fixture(scope="session")
def auth2(session):
    """Throw-away second user for cross-user isolation tests."""
    email = f"test2_{uuid.uuid4().hex[:8]}@jhen.dev"
    r = session.post(f"{API}/auth/register", json={"name": "Other", "email": email, "password": "secondpw123"})
    assert r.status_code == 200
    j = r.json()
    return j["token"], j["user"]["user_id"]


def _h(token):
    return {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}


# ============================ ROOT / AUTH (regression) ============================
def test_root(session):
    r = session.get(f"{API}/")
    assert r.status_code == 200
    j = r.json()
    assert j["service"] == "JHEN Gateway"
    assert j["status"] == "ok"


def test_register_duplicate_returns_400(session, auth):
    r = session.post(f"{API}/auth/register", json={"name": "Dup", "email": TEST_EMAIL, "password": "anything"})
    assert r.status_code == 400


def test_login_success(session, auth):
    r = session.post(f"{API}/auth/login", json={"email": TEST_EMAIL, "password": TEST_PASSWORD})
    assert r.status_code == 200
    assert r.json()["user"]["email"] == TEST_EMAIL


def test_login_invalid(session):
    r = session.post(f"{API}/auth/login", json={"email": TEST_EMAIL, "password": "wrong"})
    assert r.status_code == 401


def test_me_with_token(session, auth):
    token, uid = auth
    r = session.get(f"{API}/auth/me", headers=_h(token))
    assert r.status_code == 200
    assert r.json()["user_id"] == uid


def test_me_without_auth():
    r = requests.get(f"{API}/auth/me")
    assert r.status_code == 401


# ============================ CONVERSATIONS CRUD ============================
def test_create_conversation_returns_shape(session, auth):
    token, _ = auth
    r = session.post(f"{API}/conversations", json={}, headers=_h(token))
    assert r.status_code == 200, r.text
    j = r.json()
    assert j["conversation_id"].startswith("conv_")
    assert j["title"] == "New chat"
    assert j["message_count"] == 0
    assert "created_at" in j and "updated_at" in j


def test_list_conversations_sorted_desc_and_isolated(session, auth, auth2):
    t1, _ = auth
    t2, _ = auth2

    # u1 creates 2
    c1 = session.post(f"{API}/conversations", json={"title": "TEST_a"}, headers=_h(t1)).json()
    c2 = session.post(f"{API}/conversations", json={"title": "TEST_b"}, headers=_h(t1)).json()
    # u2 creates 1
    c3 = session.post(f"{API}/conversations", json={"title": "TEST_other"}, headers=_h(t2)).json()

    r = session.get(f"{API}/conversations", headers=_h(t1))
    assert r.status_code == 200
    rows = r.json()
    ids = [row["conversation_id"] for row in rows]
    assert c1["conversation_id"] in ids
    assert c2["conversation_id"] in ids
    assert c3["conversation_id"] not in ids  # cross-user isolation

    # sorted by updated_at desc
    ts = [row["updated_at"] for row in rows]
    assert ts == sorted(ts, reverse=True)


def test_patch_conversation_renames_owner_only(session, auth, auth2):
    t1, _ = auth
    t2, _ = auth2
    cid = session.post(f"{API}/conversations", json={}, headers=_h(t1)).json()["conversation_id"]

    r = session.patch(f"{API}/conversations/{cid}", json={"title": "TEST_renamed"}, headers=_h(t1))
    assert r.status_code == 200

    rows = session.get(f"{API}/conversations", headers=_h(t1)).json()
    found = next((c for c in rows if c["conversation_id"] == cid), None)
    assert found and found["title"] == "TEST_renamed"

    # non-owner rename → 404
    r = session.patch(f"{API}/conversations/{cid}", json={"title": "hijack"}, headers=_h(t2))
    assert r.status_code == 404


def test_delete_conversation_removes_messages(session, auth):
    token, _ = auth
    cid = session.post(f"{API}/conversations", json={"title": "TEST_delme"}, headers=_h(token)).json()["conversation_id"]

    # seed a message pair via local-message
    r = session.post(
        f"{API}/conversations/local-message",
        json={
            "conversation_id": cid,
            "user_prompt": "TEST_delme prompt",
            "assistant_text": "TEST_delme reply",
            "tokens": 5,
            "latency_ms": 10.0,
            "tps": 50.0,
            "tier": "local",
            "routing_reason": "test",
        },
        headers=_h(token),
    )
    assert r.status_code == 200, r.text

    msgs = session.get(f"{API}/conversations/{cid}/messages", headers=_h(token)).json()
    assert len(msgs) == 2  # user + assistant

    r = session.delete(f"{API}/conversations/{cid}", headers=_h(token))
    assert r.status_code == 200

    # GET messages on deleted convo → 404 (convo not found)
    r = session.get(f"{API}/conversations/{cid}/messages", headers=_h(token))
    assert r.status_code == 404


def test_messages_listed_in_asc_order(session, auth):
    token, _ = auth
    cid = session.post(f"{API}/conversations", json={"title": "TEST_msgorder"}, headers=_h(token)).json()["conversation_id"]
    for i in range(3):
        session.post(
            f"{API}/conversations/local-message",
            json={
                "conversation_id": cid,
                "user_prompt": f"TEST_q{i}",
                "assistant_text": f"TEST_a{i}",
                "tokens": 1, "latency_ms": 1.0, "tps": 1.0,
                "tier": "local", "routing_reason": "ord",
            },
            headers=_h(token),
        )
    msgs = session.get(f"{API}/conversations/{cid}/messages", headers=_h(token)).json()
    assert len(msgs) == 6
    ts = [m["created_at"] for m in msgs]
    assert ts == sorted(ts)  # ascending
    # roles alternate user, assistant
    assert [m["role"] for m in msgs] == ["user", "assistant"] * 3


# ============================ LOCAL-MESSAGE + AUTO-TITLE ============================
def test_local_message_stores_pair_and_titles(session, auth):
    token, _ = auth
    cid = session.post(f"{API}/conversations", json={}, headers=_h(token)).json()["conversation_id"]
    first_prompt = "TEST_auto-title first prompt for local"

    r = session.post(
        f"{API}/conversations/local-message",
        json={
            "conversation_id": cid,
            "user_prompt": first_prompt,
            "assistant_text": "ok",
            "tokens": 3, "latency_ms": 20.0, "tps": 100.0,
            "tier": "local", "routing_reason": "edge",
        },
        headers=_h(token),
    )
    assert r.status_code == 200
    assert r.json() == {"ok": True}

    msgs = session.get(f"{API}/conversations/{cid}/messages", headers=_h(token)).json()
    assert any(m["role"] == "user" and m["content"] == first_prompt for m in msgs)
    asst = [m for m in msgs if m["role"] == "assistant"]
    assert asst and asst[0]["meta"]["tier"] == "local"

    rows = session.get(f"{API}/conversations", headers=_h(token)).json()
    conv = next(c for c in rows if c["conversation_id"] == cid)
    assert conv["title"] == first_prompt  # < 60 chars, no truncation


def test_auto_title_truncates_at_60(session, auth):
    token, _ = auth
    cid = session.post(f"{API}/conversations", json={}, headers=_h(token)).json()["conversation_id"]
    long_prompt = "TEST_" + ("x" * 80)
    session.post(
        f"{API}/conversations/local-message",
        json={
            "conversation_id": cid, "user_prompt": long_prompt, "assistant_text": "ok",
            "tokens": 1, "latency_ms": 1.0, "tps": 1.0, "tier": "local", "routing_reason": "",
        },
        headers=_h(token),
    )
    rows = session.get(f"{API}/conversations", headers=_h(token)).json()
    conv = next(c for c in rows if c["conversation_id"] == cid)
    assert conv["title"].endswith("…")
    # 60 chars + ellipsis
    assert len(conv["title"]) == 61


# ============================ INFERENCE (SSE, fine-grained deltas) ============================
def test_inference_requires_auth():
    r = requests.post(f"{API}/route/inference", json={"prompt": "hi", "conversation_id": "x"})
    assert r.status_code == 401


def test_inference_404_when_conv_missing(session, auth):
    token, _ = auth
    r = session.post(
        f"{API}/route/inference",
        json={"prompt": "hi", "conversation_id": "conv_nonexistent_xyz"},
        headers=_h(token),
    )
    # streaming endpoint validates ownership BEFORE streaming, so this returns plain 404
    assert r.status_code == 404


def test_inference_streams_multiple_word_deltas_and_done(session, auth):
    token, _ = auth
    cid = session.post(f"{API}/conversations", json={}, headers=_h(token)).json()["conversation_id"]
    first_prompt = "TEST_streaming: list three colors"

    deltas = []
    done = None
    with requests.post(
        f"{API}/route/inference",
        json={"prompt": first_prompt, "conversation_id": cid, "model": "gemini-3-flash-preview"},
        headers=_h(token),
        stream=True,
        timeout=90,
    ) as r:
        assert r.status_code == 200, r.text
        assert "text/event-stream" in r.headers.get("content-type", "")
        for raw in r.iter_lines(decode_unicode=True):
            if not raw or not raw.startswith("data:"):
                continue
            payload = raw[5:].strip()
            try:
                ev = json.loads(payload)
            except Exception:
                continue
            if ev.get("type") == "delta":
                deltas.append(ev.get("content", ""))
            elif ev.get("type") == "done":
                done = ev
            elif ev.get("type") == "error":
                pytest.fail(f"stream error: {ev}")

    assert len(deltas) > 1, f"expected multiple word-level deltas, got {len(deltas)}: {deltas[:5]}"
    assert done is not None
    assert "tokens" in done and "latency_ms" in done and "tps" in done

    # most deltas should be short (word/whitespace level), not the entire reply at once
    short_deltas = [d for d in deltas if len(d) <= 30]
    assert len(short_deltas) >= max(2, len(deltas) // 2), \
        f"deltas are not word-chunked, sizes={[len(d) for d in deltas[:10]]}"

    # messages persisted
    msgs = session.get(f"{API}/conversations/{cid}/messages", headers=_h(token)).json()
    roles = [m["role"] for m in msgs]
    assert "user" in roles and "assistant" in roles
    user_msg = next(m for m in msgs if m["role"] == "user")
    assert user_msg["content"] == first_prompt

    # auto-title set from first prompt
    rows = session.get(f"{API}/conversations", headers=_h(token)).json()
    conv = next(c for c in rows if c["conversation_id"] == cid)
    assert conv["title"] == first_prompt  # short enough, not truncated
    assert conv["message_count"] >= 2


# ============================ ANALYTICS (regression) ============================
def test_analytics_log_and_summary_and_history(session, auth):
    token, _ = auth
    for tier, cost in [("local", 0.0012), ("cloud", 0.0)]:
        r = session.post(
            f"{API}/analytics/log",
            json={
                "prompt": f"TEST_{tier}_prompt", "tier": tier, "tokens": 25,
                "latency_ms": 320.5, "tps": 80.4, "cost_saved_usd": cost,
                "routing_reason": f"test {tier}",
            },
            headers=_h(token),
        )
        assert r.status_code == 200
        assert r.json()["ok"] is True

    r = session.get(f"{API}/analytics/summary", headers=_h(token))
    assert r.status_code == 200
    s = r.json()
    assert "local" in s and "cloud" in s
    assert s["total_requests"] >= 2

    r = session.get(f"{API}/analytics/history?limit=10", headers=_h(token))
    assert r.status_code == 200
    rows = r.json()
    assert isinstance(rows, list) and len(rows) >= 2


# ============================ LOGOUT (regression) ============================
def test_logout(session):
    email = f"logout_{uuid.uuid4().hex[:8]}@jhen.dev"
    r = session.post(f"{API}/auth/register", json={"name": "L", "email": email, "password": "logoutpw1"})
    assert r.status_code == 200
    tok = r.json()["token"]
    r = session.post(f"{API}/auth/logout", headers=_h(tok))
    assert r.status_code == 200
    assert r.json() == {"ok": True}


# ============================ PHASE 3: SHARE ============================
def test_share_enable_idempotent_and_returns_hex32_token(session, auth):
    token, _ = auth
    cid = session.post(f"{API}/conversations", json={"title": "TEST_share_a"}, headers=_h(token)).json()["conversation_id"]
    # seed one message so it's not empty
    session.post(
        f"{API}/conversations/local-message",
        json={"conversation_id": cid, "user_prompt": "TEST_share-msg", "assistant_text": "ok",
              "tokens": 1, "latency_ms": 1.0, "tps": 1.0, "tier": "local", "routing_reason": ""},
        headers=_h(token),
    )

    r1 = session.post(f"{API}/conversations/{cid}/share", json={"public": True}, headers=_h(token))
    assert r1.status_code == 200, r1.text
    j1 = r1.json()
    assert j1["is_public"] is True
    tok1 = j1["share_token"]
    assert isinstance(tok1, str) and re.fullmatch(r"[0-9a-f]{32}", tok1), f"bad share token: {tok1!r}"

    # second call → same token (idempotent)
    r2 = session.post(f"{API}/conversations/{cid}/share", json={"public": True}, headers=_h(token))
    assert r2.status_code == 200
    assert r2.json()["share_token"] == tok1


def test_share_public_get_returns_conversation_messages_and_owner(session, auth):
    token, _ = auth
    cid = session.post(f"{API}/conversations", json={"title": "TEST_share_public"}, headers=_h(token)).json()["conversation_id"]
    session.post(
        f"{API}/conversations/local-message",
        json={"conversation_id": cid, "user_prompt": "TEST_public_q", "assistant_text": "TEST_public_a",
              "tokens": 2, "latency_ms": 1.0, "tps": 1.0, "tier": "local", "routing_reason": ""},
        headers=_h(token),
    )
    share = session.post(f"{API}/conversations/{cid}/share", json={"public": True}, headers=_h(token)).json()
    stok = share["share_token"]

    # No auth header here
    r = requests.get(f"{API}/share/{stok}")
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["conversation"]["conversation_id"] == cid
    assert body["conversation"]["title"] == "TEST_share_public"
    assert "created_at" in body["conversation"]
    assert body["conversation"]["message_count"] >= 2

    msgs = body["messages"]
    assert isinstance(msgs, list) and len(msgs) >= 2
    # privacy: no user_id leaked
    for m in msgs:
        assert "user_id" not in m, f"user_id leaked in shared messages: {m}"
        assert "role" in m and "content" in m

    assert "owner" in body and "name" in body["owner"]
    assert body["owner"]["name"]  # non-empty


def test_share_disable_clears_public_and_404s(session, auth):
    token, _ = auth
    cid = session.post(f"{API}/conversations", json={"title": "TEST_share_disable"}, headers=_h(token)).json()["conversation_id"]
    session.post(
        f"{API}/conversations/local-message",
        json={"conversation_id": cid, "user_prompt": "q", "assistant_text": "a",
              "tokens": 1, "latency_ms": 1.0, "tps": 1.0, "tier": "local", "routing_reason": ""},
        headers=_h(token),
    )
    enable = session.post(f"{API}/conversations/{cid}/share", json={"public": True}, headers=_h(token)).json()
    stok = enable["share_token"]
    assert requests.get(f"{API}/share/{stok}").status_code == 200

    disable = session.post(f"{API}/conversations/{cid}/share", json={"public": False}, headers=_h(token))
    assert disable.status_code == 200
    dj = disable.json()
    assert dj["is_public"] is False
    assert dj["share_token"] is None

    # GET on previously valid token must now 404
    r = requests.get(f"{API}/share/{stok}")
    assert r.status_code == 404


def test_share_unknown_token_404(session):
    r = requests.get(f"{API}/share/deadbeefdeadbeefdeadbeefdeadbeef")
    assert r.status_code == 404


def test_share_non_owner_cannot_enable_returns_404(session, auth, auth2):
    t1, _ = auth
    t2, _ = auth2
    cid = session.post(f"{API}/conversations", json={"title": "TEST_share_owner_only"}, headers=_h(t1)).json()["conversation_id"]
    r = session.post(f"{API}/conversations/{cid}/share", json={"public": True}, headers=_h(t2))
    assert r.status_code == 404


# ============================ PHASE 4: PROMPT TEMPLATES ============================
def _tpl_id_pattern(s):
    return bool(re.fullmatch(r"tpl_[0-9a-f]{12}", s))


@pytest.fixture
def fresh_user(session):
    """Brand-new user (used so list-template starts empty)."""
    email = f"tpl_{uuid.uuid4().hex[:8]}@jhen.dev"
    r = session.post(f"{API}/auth/register", json={"name": "Tpl User", "email": email, "password": "tplpw1234"})
    assert r.status_code == 200
    j = r.json()
    return j["token"], j["user"]["user_id"]


def test_list_templates_empty_for_fresh_user(session, fresh_user):
    token, _ = fresh_user
    r = session.get(f"{API}/prompt-templates", headers=_h(token))
    assert r.status_code == 200
    assert r.json() == []


def test_create_template_returns_full_doc(session, fresh_user):
    token, uid = fresh_user
    r = session.post(
        f"{API}/prompt-templates",
        json={"label": "TEST_Refactor TS", "prompt": "Refactor this TypeScript:\n\n```ts\n\n```"},
        headers=_h(token),
    )
    assert r.status_code == 200, r.text
    j = r.json()
    assert _tpl_id_pattern(j["template_id"]), f"bad template_id: {j['template_id']!r}"
    assert j["user_id"] == uid
    assert j["label"] == "TEST_Refactor TS"
    assert j["prompt"].startswith("Refactor this TypeScript:")
    assert "created_at" in j and "updated_at" in j
    assert "_id" not in j  # mongo objectid hidden


def test_create_template_label_truncated_at_80(session, fresh_user):
    token, _ = fresh_user
    long_label = "TEST_" + ("x" * 200)
    r = session.post(
        f"{API}/prompt-templates",
        json={"label": long_label, "prompt": "p"},
        headers=_h(token),
    )
    assert r.status_code == 200
    assert len(r.json()["label"]) == 80


def test_template_list_shows_created(session, fresh_user):
    token, _ = fresh_user
    created = session.post(
        f"{API}/prompt-templates",
        json={"label": "TEST_listme", "prompt": "body"},
        headers=_h(token),
    ).json()
    rows = session.get(f"{API}/prompt-templates", headers=_h(token)).json()
    assert any(t["template_id"] == created["template_id"] for t in rows)


def test_patch_template_updates_label_prompt_and_updated_at(session, fresh_user):
    token, _ = fresh_user
    created = session.post(
        f"{API}/prompt-templates",
        json={"label": "TEST_orig", "prompt": "orig prompt"},
        headers=_h(token),
    ).json()
    tpl_id = created["template_id"]
    orig_updated = created["updated_at"]

    import time; time.sleep(0.05)
    r = session.patch(
        f"{API}/prompt-templates/{tpl_id}",
        json={"label": "TEST_renamed", "prompt": "new prompt"},
        headers=_h(token),
    )
    assert r.status_code == 200
    assert r.json() == {"ok": True}

    rows = session.get(f"{API}/prompt-templates", headers=_h(token)).json()
    found = next(t for t in rows if t["template_id"] == tpl_id)
    assert found["label"] == "TEST_renamed"
    assert found["prompt"] == "new prompt"
    assert found["updated_at"] != orig_updated  # refreshed


def test_patch_template_non_owner_returns_404(session, fresh_user, auth2):
    token, _ = fresh_user
    t2, _ = auth2
    created = session.post(
        f"{API}/prompt-templates",
        json={"label": "TEST_secret", "prompt": "p"},
        headers=_h(token),
    ).json()
    r = session.patch(
        f"{API}/prompt-templates/{created['template_id']}",
        json={"label": "hijack", "prompt": "pwn"},
        headers=_h(t2),
    )
    assert r.status_code == 404


def test_delete_template_owner_then_second_delete_404(session, fresh_user):
    token, _ = fresh_user
    created = session.post(
        f"{API}/prompt-templates",
        json={"label": "TEST_delete", "prompt": "byebye"},
        headers=_h(token),
    ).json()
    tpl_id = created["template_id"]

    r = session.delete(f"{API}/prompt-templates/{tpl_id}", headers=_h(token))
    assert r.status_code == 200
    assert r.json() == {"ok": True}

    rows = session.get(f"{API}/prompt-templates", headers=_h(token)).json()
    assert all(t["template_id"] != tpl_id for t in rows)

    # second delete → 404
    r2 = session.delete(f"{API}/prompt-templates/{tpl_id}", headers=_h(token))
    assert r2.status_code == 404


def test_template_cross_user_isolation(session, fresh_user, auth2):
    token1, _ = fresh_user
    token2, _ = auth2
    session.post(
        f"{API}/prompt-templates",
        json={"label": "TEST_u1_only", "prompt": "p1"},
        headers=_h(token1),
    )
    rows2 = session.get(f"{API}/prompt-templates", headers=_h(token2)).json()
    assert all(t["label"] != "TEST_u1_only" for t in rows2)


def test_template_requires_auth():
    r = requests.get(f"{API}/prompt-templates")
    assert r.status_code == 401
    r = requests.post(f"{API}/prompt-templates", json={"label": "x", "prompt": "y"})
    assert r.status_code == 401
