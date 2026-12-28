#!/usr/bin/env python3
"""Online SQLite snapshot and immutable photo files. Restore only to a new directory."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import sqlite3
import tempfile
from contextlib import closing
from datetime import datetime, timezone

DB = "my-study.sqlite"


def read_db(root):
    return sqlite3.connect((root / DB).resolve().as_uri() + "?mode=ro", uri=True)


def required(root):
    yield Path(DB)
    with closing(read_db(root)) as db:
        if db.execute("PRAGMA integrity_check").fetchall() != [("ok",)] or db.execute("PRAGMA foreign_key_check").fetchone():
            raise ValueError("Niespójna baza SQLite")
        for path, mode, book in db.execute("SELECT path, mode, book_id FROM jobs WHERE path IS NOT NULL"):
            if not re.fullmatch(r"[a-f0-9-]{36}", path):
                raise ValueError("Nieprawidłowa ścieżka zdjęcia")
            for name in (["thumb"] if mode == "cover" and book else ["thumb", "ai", "original"]):
                yield Path("photos", path, name)


def digest(path):
    if not path.stat().st_size:
        raise ValueError(f"Pusty plik {path}")
    with path.open("rb") as stream:
        checksum = hashlib.sha256()
        for block in iter(lambda: stream.read(1024 * 1024), b""):
            checksum.update(block)
        return checksum.hexdigest()


def verify(root, manifest):
    if {str(p): digest(root / p) for p in required(root)} != manifest:
        raise ValueError("Niepełna lub uszkodzona kopia")


def backup(source, target, keep):
    target.mkdir(mode=0o700, parents=True, exist_ok=True)
    old = sorted(p for p in target.iterdir() if re.fullmatch(r"study-\d{8}T\d{12}Z", p.name)
                 and not p.is_symlink() and (p / "manifest.json").is_file())
    final = target / datetime.now(timezone.utc).strftime("study-%Y%m%dT%H%M%S%fZ")
    with tempfile.TemporaryDirectory(dir=target) as tmp:
        stage = Path(tmp)
        with closing(read_db(source)) as live, closing(sqlite3.connect(stage / DB)) as snap:
            live.backup(snap, pages=512)
            snap.execute("PRAGMA journal_mode=DELETE")
        manifest = {DB: digest(stage / DB)}
        for path in required(stage):
            if path == Path(DB):
                continue
            manifest[str(path)] = digest(source / path)
            (stage / path).parent.mkdir(parents=True, exist_ok=True)
            if old and (old[-1] / path).is_file() and digest(old[-1] / path) == manifest[str(path)]:
                os.link(old[-1] / path, stage / path)
            else:
                shutil.copyfile(source / path, stage / path)
        verify(stage, manifest)
        (stage / "manifest.json").write_text(json.dumps(manifest))
        stage.rename(final)
    for expired in old[:max(0, len(old) + 1 - keep)]:
        shutil.rmtree(expired)
    print(final)


def restore(source, target):
    if target.exists() or target.is_symlink():
        raise FileExistsError(target)
    manifest = json.loads((source / "manifest.json").read_text())
    verify(source, manifest)
    with tempfile.TemporaryDirectory(dir=target.parent) as tmp:
        stage = Path(tmp)
        for path in required(source):
            (stage / path).parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(source / path, stage / path)
        verify(stage, manifest)
        stage.rename(target)


if __name__ == "__main__":
    os.umask(0o077)
    parser = argparse.ArgumentParser()
    parser.add_argument("action", choices=["backup", "restore"])
    parser.add_argument("source", type=Path)
    parser.add_argument("target", type=Path)
    parser.add_argument("--keep", type=int, default=7)
    args = parser.parse_args()
    if args.keep < 1:
        parser.error("--keep musi wynosić co najmniej 1")
    if args.action == "restore":
        restore(args.source, args.target)
    else:
        backup(args.source, args.target, args.keep)
