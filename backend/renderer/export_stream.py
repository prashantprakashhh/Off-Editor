"""
Streamed FFmpeg video exporter for SpriteGraph Studio v2.
Receives raw RGBA frames over a local WebSocket and pipes them directly into FFmpeg
with flat RAM usage, multi-track audio mixing + music ducking, exact duration,
and clean cancellation / partial-file cleanup.
"""
import shutil
import subprocess
import uuid
from pathlib import Path
from typing import Any, Dict, List, Optional

from config import MAX_SCENE_DURATION_SEC, is_safe_filename


class StreamExportError(Exception):
    pass


class FFmpegStreamSession:
    def __init__(
        self,
        width: int,
        height: int,
        fps: int,
        duration: float,
        fmt: str,
        audio_tracks: List[Dict[str, Any]],
        audio_dir: Path,
        exports_dir: Path,
    ):
        if width < 64 or height < 64 or width > 3840 or height > 3840:
            raise StreamExportError("Invalid video dimensions.")
        if width % 2 != 0 or height % 2 != 0:
            raise StreamExportError("Video width and height must be even numbers.")
        if fps < 1 or fps > 60:
            raise StreamExportError("Invalid frame rate.")
        if duration <= 0 or duration > MAX_SCENE_DURATION_SEC:
            raise StreamExportError(f"Story length must be between 0.5 and {int(MAX_SCENE_DURATION_SEC)} seconds.")
        if fmt not in ("mp4", "gif"):
            raise StreamExportError("Export format must be mp4 or gif.")

        ffmpeg_bin = shutil.which("ffmpeg")
        if not ffmpeg_bin:
            raise StreamExportError(
                "FFmpeg is not installed on this computer, so video export cannot run. "
                "Install FFmpeg and try again."
            )

        # Validate all audio tracks up front (never accept client paths)
        resolved_tracks: List[Dict[str, Any]] = []
        for track in audio_tracks or []:
            fname = str(track.get("filename", ""))
            if not is_safe_filename(fname):
                raise StreamExportError("Invalid audio file reference.")
            candidate = (audio_dir / fname).resolve()
            if candidate.parent != audio_dir.resolve() or not candidate.exists():
                raise StreamExportError(f"Audio clip '{fname}' could not be found.")
            resolved_tracks.append({
                "path": candidate,
                "startTime": max(0.0, float(track.get("startTime", 0.0))),
                "volume": max(0.0, min(2.0, float(track.get("volume", 1.0)))),
                "kind": str(track.get("kind", "voice")),
            })

        self.width = width
        self.height = height
        self.fps = fps
        self.duration = duration
        self.fmt = fmt
        self.frame_byte_size = width * height * 4
        self.frames_written = 0
        self.job_id = uuid.uuid4().hex[:10]
        exports_dir.mkdir(parents=True, exist_ok=True)
        self.out_path = exports_dir / f"story_{self.job_id}.{fmt}"
        self.closed = False

        cmd = self._build_ffmpeg_cmd(ffmpeg_bin, resolved_tracks)
        self.proc = subprocess.Popen(
            cmd,
            stdin=subprocess.PIPE,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.PIPE,
        )

    def _build_ffmpeg_cmd(self, ffmpeg_bin: str, tracks: List[Dict[str, Any]]) -> List[str]:
        cmd: List[str] = [
            ffmpeg_bin,
            "-y",
            "-v", "error",
            "-f", "rawvideo",
            "-vcodec", "rawvideo",
            "-s", f"{self.width}x{self.height}",
            "-pix_fmt", "rgba",
            "-r", str(self.fps),
            "-i", "-",
        ]

        if self.fmt == "gif":
            cmd += [
                "-t", f"{self.duration:.3f}",
                "-vf", "split[s0][s1];[s0]palettegen=max_colors=128[p];[s1][p]paletteuse=dither=bayer",
                str(self.out_path),
            ]
            return cmd

        # MP4 with optional multi-track audio mixing + music ducking
        for tr in tracks:
            cmd += ["-i", str(tr["path"])]

        if not tracks:
            cmd += [
                "-map", "0:v",
                "-t", f"{self.duration:.3f}",
                "-c:v", "libx264",
                "-preset", "veryfast",
                "-pix_fmt", "yuv420p",
                "-movflags", "+faststart",
                str(self.out_path),
            ]
            return cmd

        # Build filter_complex for audio
        filter_parts: List[str] = []
        voice_labels: List[str] = []
        music_labels: List[str] = []
        sfx_labels: List[str] = []

        for idx, tr in enumerate(tracks, start=1):
            delay_ms = int(round(tr["startTime"] * 1000))
            vol = tr["volume"]
            lbl = f"a{idx}"
            filter_parts.append(
                f"[{idx}:a]aresample=44100,aformat=channel_layouts=stereo,"
                f"volume={vol:.3f},adelay={delay_ms}|{delay_ms},"
                f"apad=whole_dur={self.duration:.3f},atrim=0:{self.duration:.3f}[{lbl}]"
            )
            if tr["kind"] == "music":
                music_labels.append(f"[{lbl}]")
            elif tr["kind"] == "sfx":
                sfx_labels.append(f"[{lbl}]")
            else:
                voice_labels.append(f"[{lbl}]")

        mix_inputs: List[str] = []
        if voice_labels:
            if len(voice_labels) == 1:
                v_bus = voice_labels[0]
            else:
                filter_parts.append(
                    f"{''.join(voice_labels)}amix=inputs={len(voice_labels)}:normalize=0[vbus]"
                )
                v_bus = "[vbus]"

            if music_labels:
                if len(music_labels) == 1:
                    m_bus = music_labels[0]
                else:
                    filter_parts.append(
                        f"{''.join(music_labels)}amix=inputs={len(music_labels)}:normalize=0[mbus]"
                    )
                    m_bus = "[mbus]"
                # Split voice bus so one copy feeds sidechaincompress to duck music
                filter_parts.append(f"{v_bus}asplit=2[vmain][vsc]")
                filter_parts.append(
                    f"{m_bus}[vsc]sidechaincompress=threshold=0.02:ratio=6:attack=40:release=300[mduck]"
                )
                mix_inputs.extend(["[vmain]", "[mduck]"])
            else:
                mix_inputs.append(v_bus)
        elif music_labels:
            if len(music_labels) == 1:
                mix_inputs.append(music_labels[0])
            else:
                filter_parts.append(
                    f"{''.join(music_labels)}amix=inputs={len(music_labels)}:normalize=0[mbus]"
                )
                mix_inputs.append("[mbus]")

        mix_inputs.extend(sfx_labels)

        if len(mix_inputs) == 1:
            final_a = mix_inputs[0]
        else:
            filter_parts.append(
                f"{''.join(mix_inputs)}amix=inputs={len(mix_inputs)}:normalize=0[aout]"
            )
            final_a = "[aout]"

        cmd += [
            "-filter_complex", ";".join(filter_parts),
            "-map", "0:v",
            "-map", final_a,
            "-t", f"{self.duration:.3f}",
            "-c:v", "libx264",
            "-preset", "veryfast",
            "-pix_fmt", "yuv420p",
            "-c:a", "aac",
            "-b:a", "192k",
            "-movflags", "+faststart",
            str(self.out_path),
        ]
        return cmd

    def write_frame(self, rgba_bytes: bytes) -> int:
        if self.closed:
            raise StreamExportError("Export session already closed.")
        if len(rgba_bytes) != self.frame_byte_size:
            raise StreamExportError(
                f"Expected {self.frame_byte_size} RGBA bytes per frame, got {len(rgba_bytes)}."
            )
        assert self.proc.stdin is not None
        try:
            self.proc.stdin.write(rgba_bytes)
        except BrokenPipeError as exc:
            stderr_msg = ""
            if self.proc.stderr:
                stderr_msg = self.proc.stderr.read().decode("utf-8", errors="replace").strip()[-300:]
            self.cancel()
            raise StreamExportError(f"Video encoder stopped early: {stderr_msg or 'broken pipe'}") from exc
        self.frames_written += 1
        return self.frames_written

    def finish(self) -> Dict[str, Any]:
        if self.closed:
            raise StreamExportError("Export session already closed.")
        self.closed = True
        assert self.proc.stdin is not None
        try:
            self.proc.stdin.close()
        except Exception:
            pass
        stderr_bytes = self.proc.stderr.read() if self.proc.stderr else b""
        self.proc.wait()
        if self.proc.returncode != 0 or not self.out_path.exists():
            self.out_path.unlink(missing_ok=True)
            err = stderr_bytes.decode("utf-8", errors="replace").strip()[-300:]
            raise StreamExportError(f"Could not finish video: {err or 'encoder failed'}")
        return {
            "status": "ok",
            "format": self.fmt,
            "filename": self.out_path.name,
            "url": f"/exports/{self.out_path.name}",
            "frames": self.frames_written,
        }

    def cancel(self) -> None:
        self.closed = True
        if self.proc.poll() is None:
            try:
                if self.proc.stdin:
                    self.proc.stdin.close()
            except Exception:
                pass
            self.proc.kill()
            self.proc.wait()
        self.out_path.unlink(missing_ok=True)
