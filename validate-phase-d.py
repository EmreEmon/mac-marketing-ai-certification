#!/usr/bin/env python3
"""Static Phase D validation. Does not claim real YouTube playback has passed."""
from __future__ import annotations
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent / "src"
PLAYER_DIR = ROOT / "lesson-player"
manifest = json.loads((ROOT / "lesson-manifest.json").read_text())
player = (PLAYER_DIR / "LessonPlayer.tsx").read_text()
progress = (PLAYER_DIR / "course-progress.ts").read_text()

lessons = [l for u in manifest["units"] for l in u["lessons"]]
ids = [l["id"] for l in lessons]
errors: list[str] = []

checks = []
def check(name: str, condition: bool, detail: str = ""):
    checks.append((name, condition, detail))
    if not condition:
        errors.append(name + (f": {detail}" if detail else ""))

check("35 lessons", len(lessons) == 35, str(len(lessons)))
check("unique lesson IDs", len(set(ids)) == len(ids))
check("unit counts 7/6/5/7/5/5", [u["lessonCount"] for u in manifest["units"]] == [7,6,5,7,5,5])
check("all lessons have YouTube IDs", all(bool(l.get("youtubeId")) for l in lessons))
check("all lessons have segments", all(bool(l.get("segments")) for l in lessons))
check("all segments ordered", all(s["end"] > s["start"] for l in lessons for s in l["segments"]))
check("only 6.1 is multi-segment", [l["id"] for l in lessons if len(l["segments"]) > 1] == ["6.1"])
lesson61 = next(l for l in lessons if l["id"] == "6.1")
check("6.1 expected spans", [(s["start"],s["end"]) for s in lesson61["segments"]] == [(473.0,663.0),(1631.0,2031.0)])
check("6.1 has bridge", bool(lesson61.get("bridge")))
check("caption lesson set", [l["id"] for l in lessons if l.get("captionsNeeded") == "tr"] == ["2.1","5.3","5.4","5.5"])
check("player uses 200ms polling", "const POLL_MS = 200" in player)
check("player enforces end", "current >= active.end" in player and "player.pauseVideo()" in player)
check("player enforces seek guard", "current < active.start" in player and "player.seekTo(active.start, true)" in player)
check("player destroys instance", "playerRef.current?.destroy()" in player)
check("player clears interval", "clearInterval(timerRef.current)" in player)
check("manifest-driven lesson lookup", "PROGRAM_LESSONS.find((item) => item.id === lessonId)" in player)
check("progress key", 'ainm:v1:progress' in progress)
check("idempotent completion", "if (!progress[lessonId])" in progress)
check("resume helper", "getResumeLessonId" in progress)
check("caption preference", 'cc_lang_pref: "tr"' in player)
check("caption autoload conditional", "lesson.captionsNeeded === \"tr\"" in player and "cc_load_policy: 1" in player)
check("internal source title not rendered", "internal.sourceTitle" not in player)
check("internal conference not rendered", "internal.conference" not in player)

print("Phase D static validation")
for name, ok, detail in checks:
    suffix = f" ({detail})" if detail else ""
    print(f"  {'PASS' if ok else 'FAIL'}  {name}{suffix}")
print(f"\n{sum(ok for _,ok,_ in checks)}/{len(checks)} checks passed")
if errors:
    raise SystemExit(1)
print("Static validation PASS. Real browser playback QA is still required.")
