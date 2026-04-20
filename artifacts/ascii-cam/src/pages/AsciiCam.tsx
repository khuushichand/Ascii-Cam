import { useEffect, useRef, useState, useCallback } from "react";

const ALL_ASCII_CHARS = "@#S%?*+;:,. ";

function brightnessToChar(brightness: number, chars: string): string {
  const index = Math.floor((brightness / 255) * (chars.length - 1));
  return chars[index];
}

function triggerDownload(url: string, filename: string) {
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function AsciiCam() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const animFrameRef = useRef<number | null>(null);
  const [asciiArt, setAsciiArt] = useState<string>("");
  const [error, setError] = useState<string>("");
  const [started, setStarted] = useState(false);
  const [cols, setCols] = useState(100);
  const [density, setDensity] = useState(ALL_ASCII_CHARS.length);
  const [brightness, setBrightness] = useState(0);

  const CHAR_ASPECT = 0.5;

  const activeChars = ALL_ASCII_CHARS.slice(0, density);

  const startCamera = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        setStarted(true);
        setError("");
      }
    } catch (err) {
      setError(
        "Could not access camera. Please allow camera permissions and try again."
      );
    }
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || !started) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    function renderFrame() {
      if (!video || !canvas || video.readyState < 2) {
        animFrameRef.current = requestAnimationFrame(renderFrame);
        return;
      }

      const vidW = video.videoWidth;
      const vidH = video.videoHeight;
      if (!vidW || !vidH) {
        animFrameRef.current = requestAnimationFrame(renderFrame);
        return;
      }

      const rows = Math.floor(cols * CHAR_ASPECT * (vidH / vidW));
      canvas.width = cols;
      canvas.height = rows;

      ctx.drawImage(video, 0, 0, cols, rows);
      const imageData = ctx.getImageData(0, 0, cols, rows);
      const pixels = imageData.data;

      const chars = ALL_ASCII_CHARS.slice(0, density);

      let art = "";
      for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
          const idx = (row * cols + col) * 4;
          const r = pixels[idx];
          const g = pixels[idx + 1];
          const b = pixels[idx + 2];
          const raw = 0.299 * r + 0.587 * g + 0.114 * b;
          const adjusted = Math.min(255, Math.max(0, raw + brightness));
          art += brightnessToChar(adjusted, chars);
        }
        art += "\n";
      }

      setAsciiArt(art);
      animFrameRef.current = requestAnimationFrame(renderFrame);
    }

    animFrameRef.current = requestAnimationFrame(renderFrame);

    return () => {
      if (animFrameRef.current !== null) {
        cancelAnimationFrame(animFrameRef.current);
      }
    };
  }, [started, cols, density, brightness]);

  useEffect(() => {
    return () => {
      if (videoRef.current && videoRef.current.srcObject) {
        const tracks = (videoRef.current.srcObject as MediaStream).getTracks();
        tracks.forEach((t) => t.stop());
      }
    };
  }, []);

  const downloadTxt = useCallback(() => {
    if (!asciiArt) return;
    const blob = new Blob([asciiArt], { type: "text/plain" });
    triggerDownload(URL.createObjectURL(blob), `ascii-cam-${Date.now()}.txt`);
  }, [asciiArt]);

  const downloadPng = useCallback(() => {
    if (!asciiArt) return;
    const lines = asciiArt.split("\n").filter(Boolean);
    const fontSize = 12;
    const offscreen = document.createElement("canvas");
    const ctx = offscreen.getContext("2d");
    if (!ctx) return;

    ctx.font = `${fontSize}px monospace`;
    const charWidth = ctx.measureText("W").width;
    const lineHeight = fontSize;

    offscreen.width = Math.ceil(charWidth * (lines[0]?.length ?? 0));
    offscreen.height = lineHeight * lines.length;

    ctx.fillStyle = "#000000";
    ctx.fillRect(0, 0, offscreen.width, offscreen.height);
    ctx.fillStyle = "#4ade80";
    ctx.font = `${fontSize}px monospace`;
    ctx.textBaseline = "top";

    lines.forEach((line, i) => {
      ctx.fillText(line, 0, i * lineHeight);
    });

    offscreen.toBlob((blob) => {
      if (!blob) return;
      triggerDownload(URL.createObjectURL(blob), `ascii-cam-${Date.now()}.png`);
    });
  }, [asciiArt]);

  return (
    <div className="min-h-screen bg-black text-green-400 flex flex-col items-center p-4">
      <h1 className="text-2xl font-mono font-bold mt-4 mb-2 tracking-widest text-green-300">
        ASCII CAM
      </h1>
      <p className="text-xs font-mono text-green-600 mb-4">
        Real-time webcam to ASCII art
      </p>

      {!started && (
        <button
          onClick={startCamera}
          className="mt-4 px-6 py-3 bg-green-700 hover:bg-green-600 text-black font-mono font-bold rounded transition-colors text-sm"
        >
          START CAMERA
        </button>
      )}

      {error && (
        <p className="mt-4 text-red-400 font-mono text-sm text-center max-w-sm">
          {error}
        </p>
      )}

      {started && (
        <div className="flex flex-col gap-2 mb-4 w-full max-w-md font-mono text-xs text-green-500">
          <div className="flex items-center gap-3">
            <label htmlFor="cols-range" className="w-32 shrink-0">
              Width: {cols} chars
            </label>
            <input
              id="cols-range"
              type="range"
              min={40}
              max={160}
              step={5}
              value={cols}
              onChange={(e) => setCols(Number(e.target.value))}
              className="accent-green-500 flex-1"
            />
          </div>

          <div className="flex items-center gap-3">
            <label htmlFor="density-range" className="w-32 shrink-0">
              Density: {density} chars
            </label>
            <input
              id="density-range"
              type="range"
              min={2}
              max={ALL_ASCII_CHARS.length}
              step={1}
              value={density}
              onChange={(e) => setDensity(Number(e.target.value))}
              className="accent-green-500 flex-1"
            />
          </div>

          <div className="flex items-center gap-3">
            <label htmlFor="brightness-range" className="w-32 shrink-0">
              Brightness: {brightness > 0 ? `+${brightness}` : brightness}
            </label>
            <input
              id="brightness-range"
              type="range"
              min={-128}
              max={128}
              step={4}
              value={brightness}
              onChange={(e) => setBrightness(Number(e.target.value))}
              className="accent-green-500 flex-1"
            />
            {brightness !== 0 && (
              <button
                onClick={() => setBrightness(0)}
                className="text-green-700 hover:text-green-400 text-xs transition-colors"
              >
                reset
              </button>
            )}
          </div>

          <div className="text-green-700 text-center tracking-widest">
            Using:{" "}
            <span className="text-green-400">
              {activeChars === " " ? "[ space ]" : activeChars}
            </span>
          </div>
        </div>
      )}

      {asciiArt && (
        <div className="flex gap-3 mb-4">
          <button
            onClick={downloadTxt}
            className="px-4 py-2 border border-green-700 hover:border-green-400 hover:text-green-300 text-green-600 font-mono text-xs rounded transition-colors"
          >
            ↓ Download .txt
          </button>
          <button
            onClick={downloadPng}
            className="px-4 py-2 border border-green-700 hover:border-green-400 hover:text-green-300 text-green-600 font-mono text-xs rounded transition-colors"
          >
            ↓ Download .png
          </button>
        </div>
      )}

      <video ref={videoRef} className="hidden" playsInline muted />
      <canvas ref={canvasRef} className="hidden" />

      {asciiArt && (
        <pre
          className="font-mono leading-none text-green-400 overflow-auto max-w-full"
          style={{ fontSize: `${Math.max(5, Math.floor(700 / cols))}px` }}
        >
          {asciiArt}
        </pre>
      )}

      {started && !asciiArt && (
        <p className="font-mono text-green-600 text-sm mt-8 animate-pulse">
          Loading camera...
        </p>
      )}
    </div>
  );
}
