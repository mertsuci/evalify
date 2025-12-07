# Backend Concurrency Simulation: Stateless Architecture

This document simulates how the Evalify backend handles multiple simultaneous users without traditional session storage or complex security tokens. The system relies on **Request Context Isolation** and **Identity Assertion**.

## Core Mechanism

1.  **Identity Assertion**: The Frontend sends `X-User-Id: <id>` with every request.
2.  **Request Context**: Flask creates a completely separate "sandbox" (Request Context) for every incoming HTTP request.
3.  **Thread-Local Storage (`g`)**: The `g` object is unique to each request. Data stored in `g` during Request A is **invisible** to Request B, even if they happen at the exact same millisecond.

---

## Scenario 1: Two Users Loading Studies

**Situation**:
*   **Alice** (User ID: `101`) opens her dashboard.
*   **Bob** (User ID: `102`) opens his dashboard.
*   Both requests hit the server at `T=0.00s`.

### Execution Flow

| Step | Alice's Request Thread (Thread-1) | Bob's Request Thread (Thread-2) |
| :--- | :--- | :--- |
| **1. Incoming Request** | `GET /api/projects/` <br> Header: `X-User-Id: 101` | `GET /api/projects/` <br> Header: `X-User-Id: 102` |
| **2. Middleware** (`before_request`) | Calls `_set_request_user()` | Calls `_set_request_user()` |
| **3. Extraction** | Reads header `101`. Fetches User 101 from DB. | Reads header `102`. Fetches User 102 from DB. |
| **4. Context Storage** | Sets `g.current_user = {id: 101, name: "Alice"}` | Sets `g.current_user = {id: 102, name: "Bob"}` |
| **5. Controller Logic** | `list_projects()` runs. <br> Checks `g.current_user['id']` (Value: **101**) | `list_projects()` runs. <br> Checks `g.current_user['id']` (Value: **102**) |
| **6. Database Query** | `SELECT * FROM studies WHERE created_by = 101` | `SELECT * FROM studies WHERE created_by = 102` |
| **7. Response** | Returns Alice's studies. | Returns Bob's studies. |

**Result**: Even though the code `g.current_user` looks global, Flask ensures Thread-1 sees Alice and Thread-2 sees Bob. No data leakage occurs.

---

## Scenario 2: Two Users Generating PDFs

**Situation**:
*   **Alice** (ID: `101`) uploads a file `report.txt`.
*   **Bob** (ID: `102`) uploads a file `report.txt` (same filename).

### Execution Flow

| Step | Alice's Request | Bob's Request |
| :--- | :--- | :--- |
| **1. Incoming Request** | `POST /api/artifacts/` <br> Header: `X-User-Id: 101` | `POST /api/artifacts/` <br> Header: `X-User-Id: 102` |
| **2. Path Resolution** | Calls `get_user_upload_dir(101)` | Calls `get_user_upload_dir(102)` |
| **3. Directory Creation** | Creates/Uses: <br> `/app/uploads/users/101/` | Creates/Uses: <br> `/app/uploads/users/102/` |
| **4. File Saving** | Saves to: <br> `/app/uploads/users/101/report.txt` | Saves to: <br> `/app/uploads/users/102/report.txt` |

**Result**: The file system is physically partitioned by User ID. Even if they upload files with the exact same name at the exact same time, they are saved in different folders.

---

## Scenario 3: Two Users Saving Annotations

**Situation**:
*   **Alice** (ID: `101`) is annotating Artifact #50.
*   **Bob** (ID: `102`) is annotating Artifact #50 (Collaborative study).

### Execution Flow

| Step | Alice's Request | Bob's Request |
| :--- | :--- | :--- |
| **1. Incoming Request** | `POST .../annotations` <br> Body: "Fix this typo" <br> Header: `X-User-Id: 101` | `POST .../annotations` <br> Body: "Looks good" <br> Header: `X-User-Id: 102` |
| **2. Context Setup** | `g.current_user` = Alice | `g.current_user` = Bob |
| **3. Logic** | `create_artifact_annotation` runs. | `create_artifact_annotation` runs. |
| **4. DB Insert** | `INSERT INTO annotations (user_id, text...) VALUES (101, "Fix this typo")` | `INSERT INTO annotations (user_id, text...) VALUES (102, "Looks good")` |

**Result**: The database records the correct author for each annotation because the `user_id` is pulled from the isolated `g` context of that specific request.

---

## Why This is Safe (In This Context)

1.  **No Shared State**: We removed the global `TOKEN_STORE`. There is no global variable that holds "the current user" for the whole server.
2.  **Request Isolation**: Web servers (like Gunicorn/Werkzeug) handle requests in separate threads or processes.
3.  **Deterministic Identity**: The backend doesn't "guess" who the user is. It blindly trusts the `X-User-Id` header for *that specific request only*.

**Note**: This system relies on the Frontend being honest. If a user manually sends `X-User-Id: 102` via Postman, they will become Bob. This is the agreed-upon trade-off for removing the complex auth system.
