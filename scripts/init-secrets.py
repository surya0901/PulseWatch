import os
import secrets
from pathlib import Path

root = Path("/run/credentials")
p = root / "db_password"
if not p.exists():
    fd = os.open(p, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o444)
    with os.fdopen(fd, "w") as f:
        f.write(secrets.token_urlsafe(48))
os.chown("/artifacts", 10001, 10001)
print("Local database credential and model volume ready.")
