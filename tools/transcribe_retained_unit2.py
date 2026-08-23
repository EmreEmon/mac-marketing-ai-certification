import json
from pathlib import Path

import mlx_whisper


MODEL = "mlx-community/whisper-large-v3-turbo"
OUT_DIR = Path("artifacts/source-recovery/transcripts")
CLIPS = [
    ("lesson-2.2", 172.0, 588.0, Path("artifacts/source-recovery/audio/lesson-2.2-172-588.wav")),
    ("lesson-2.3", 863.0, 1154.0, Path("artifacts/source-recovery/audio/lesson-2.3-863-1154.wav")),
]


def stamp(seconds: float) -> str:
    whole = int(round(seconds))
    return f"{whole // 60:02d}:{whole % 60:02d}"


OUT_DIR.mkdir(parents=True, exist_ok=True)
for lesson_id, offset, end, clip in CLIPS:
    result = mlx_whisper.transcribe(
        str(clip),
        path_or_hf_repo=MODEL,
        language="en",
        word_timestamps=True,
        condition_on_previous_text=True,
        verbose=False,
    )
    for segment in result.get("segments", []):
        segment["source_start"] = offset + float(segment["start"])
        segment["source_end"] = min(end, offset + float(segment["end"]))
        for word in segment.get("words", []):
            word["source_start"] = offset + float(word["start"])
            word["source_end"] = min(end, offset + float(word["end"]))
    payload = {
        "lessonId": lesson_id.replace("lesson-", ""),
        "sourceVideoId": "e_uxvfPLBKc",
        "retainedSpan": {"start": offset, "end": end},
        "transcriptionModel": MODEL,
        "language": result.get("language", "en"),
        "segments": result.get("segments", []),
    }
    (OUT_DIR / f"{lesson_id}-audio-derived.json").write_text(
        json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    lines = [
        f"# {lesson_id} audio-derived transcript",
        f"# source e_uxvfPLBKc retained span {offset:g}-{end:g} seconds",
        f"# model {MODEL}",
        "",
    ]
    for segment in payload["segments"]:
        lines.append(
            f"[{stamp(segment['source_start'])}-{stamp(segment['source_end'])}] "
            f"{segment['text'].strip()}"
        )
    (OUT_DIR / f"{lesson_id}-audio-derived.txt").write_text(
        "\n".join(lines) + "\n", encoding="utf-8"
    )
    print(f"{lesson_id}: {len(payload['segments'])} segments")
