import re
from pathlib import Path


def seconds(value: str) -> float:
    parts = value.replace(",", ".").split(":")
    if len(parts) == 2:
        minutes, secs = parts
        return int(minutes) * 60 + float(secs)
    hours, minutes, secs = parts
    return int(hours) * 3600 + int(minutes) * 60 + float(secs)


def extract_srt(path: Path, start: float, end: float) -> list[str]:
    text = path.read_text(encoding="utf-8-sig")
    blocks = re.split(r"\n\s*\n", text.strip())
    output = []
    for block in blocks:
        lines = block.splitlines()
        timing_index = next((i for i, line in enumerate(lines) if "-->" in line), None)
        if timing_index is None:
            continue
        left, right = [part.strip() for part in lines[timing_index].split("-->")]
        block_start, block_end = seconds(left), seconds(right)
        if block_end < start or block_start > end:
            continue
        body = " ".join(line.strip() for line in lines[timing_index + 1 :] if line.strip())
        output.append(f"[{left} --> {right}] {body}")
    return output


def extract_bracketed(path: Path, start: float, end: float) -> list[str]:
    output = []
    for line in path.read_text(encoding="utf-8").splitlines():
        match = re.match(r"\[(\d{2}:\d{2}(?::\d{2})?)\]", line)
        if match and start <= seconds(match.group(1)) <= end:
            output.append(line)
    return output


jobs = [
    (
        "lesson-3.2",
        Path("/tmp/mac_transcript_text/2025_12_20_NEXT_in_Modeling_the_Living_Turkiye_with_AI_Agent_Technology_Deeper_Alive.txt"),
        616,
        1041,
        "bracketed",
    ),
    (
        "lesson-4.7",
        Path("/Users/emon/Downloads/next conf transcripts/[Turkish (auto-generated)] NEXT! in Redefining Relevance  AI and the Future of Growth Experience  Al.srt"),
        379,
        898,
        "srt",
    ),
    (
        "lesson-6.1-segment-1",
        Path("/tmp/mac_transcript_text/2025_12_07_NEXT_in_Customer_Centric_AI.txt"),
        473,
        663,
        "bracketed",
    ),
    (
        "lesson-6.1-segment-2",
        Path("/tmp/mac_transcript_text/2025_12_07_NEXT_in_Customer_Centric_AI.txt"),
        1631,
        2031,
        "bracketed",
    ),
    (
        "lesson-6.3",
        Path("/tmp/mac_transcript_text/2025_12_22_NEXT_in_Marketing_Media_Alliance.txt"),
        1031,
        1273,
        "bracketed",
    ),
    (
        "lesson-6.4",
        Path("/Users/emon/Downloads/next conf transcripts/[Turkish (auto-generated)] NEXT! in Content Safety  REPİD [DownSub.com].srt"),
        429.96,
        760.6,
        "srt",
    ),
]

out_dir = Path("artifacts/methodology-statistics/evidence")
out_dir.mkdir(parents=True, exist_ok=True)
for label, path, start, end, kind in jobs:
    lines = extract_srt(path, start, end) if kind == "srt" else extract_bracketed(path, start, end)
    output = out_dir / f"{label}.txt"
    output.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"{label}: {len(lines)} timestamped lines -> {output}")
