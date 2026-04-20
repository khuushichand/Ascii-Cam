import { useEffect, useRef, useState, useCallback } from "react";

const ALL_ASCII_CHARS = "@#S%?*+;:,. ";

const RESOLUTION_PRESETS = [
  { label: "Low", cols: 50 },
  { label: "Medium", cols: 100 },
  { label: "High", cols: 150 },
] as const;

type PresetLabel = (typeof RESOLUTION_PRESETS)[number]["label"] | "Custom";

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

function Slider({
  id,
  label,
  value,
  min,
  max,
  step,
  onChange,
  displayValue,
  onReset,
}: {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
  displayValue?: string;
  onReset?: () => void;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between">
        <label htmlFor={id} className="text-xs font-medium text-zinc-400 uppercase tracking-wider">
          {label}
        </label>
        <div className="flex items-center gap-2">
          <span className="text-xs font-mono text-emerald-400 bg-zinc-800 px-2 py-0.5 rounded">
            {displayValue ?? value}
          </span>
          {onReset && (
            <button
              onClick={onReset}
              className="text-xs text-zinc-600 hover:text-zinc-300 transition-colors"
            >
              reset
            </button>
          )}
        </div>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full h-1.5 appearance-none rounded-full bg-zinc-700 accent-emerald-500 cursor-pointer"
      />
    </div>
  );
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
  const [resolution, setResolution] = useState<PresetLabel>("Medium");

  const handlePresetChange = useCallback((label: PresetLabel) => {
    setResolution(label);
    const preset = RESOLUTION_PRESETS.find((p) => p.label === label);
    if (preset) setCols(preset.cols);
  }, []);

  const handleColsChange = useCallback((value: number) => {
    setCols(value);
    const match = RESOLUTION_PRESETS.find((p) => p.cols === value);
    setResolution(match ? match.label : "Custom");
  }, []);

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
    } catch {
      setError("Camera access denied. Please allow permissions and try again.");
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
      if (animFrameRef.current !== null) cancelAnimationFrame(animFrameRef.current);
    };
  }, [started, cols, density, brightness]);

  useEffect(() => {
    return () => {
      if (videoRef.current?.srcObject) {
        (videoRef.current.srcObject as MediaStream).getTracks().forEach((t) => t.stop());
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
    offscreen.width = Math.ceil(charWidth * (lines[0]?.length ?? 0));
    offscreen.height = fontSize * lines.length;
    ctx.fillStyle = "#09090b";
    ctx.fillRect(0, 0, offscreen.width, offscreen.height);
    ctx.fillStyle = "#34d399";
    ctx.font = `${fontSize}px monospace`;
    ctx.textBaseline = "top";
    lines.forEach((line, i) => ctx.fillText(line, 0, i * fontSize));
    offscreen.toBlob((blob) => {
      if (!blob) return;
      triggerDownload(URL.createObjectURL(blob), `ascii-cam-${Date.now()}.png`);
    });
  }, [asciiArt]);

  const fontSize = Math.max(5, Math.floor(700 / cols));

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col">
      {/* Header */}
      <header className="border-b border-zinc-800 px-6 py-4 flex items-center justify-between">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-zinc-100">ASCII Cam</h1>
          <p className="text-xs text-zinc-500 mt-0.5">Real-time webcam to ASCII art</p>
        </div>
        {asciiArt && (
          <div className="flex gap-2">
            <button
              onClick={downloadTxt}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-zinc-700 text-zinc-400 hover:border-zinc-500 hover:text-zinc-200 transition-colors"
            >
              <span>↓</span> .txt
            </button>
            <button
              onClick={downloadPng}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-emerald-600 hover:bg-emerald-500 text-white transition-colors"
            >
              <span>↓</span> .png
            </button>
          </div>
        )}
      </header>

      <div className="flex flex-1 overflow-hidden">
        {/* ASCII Display */}
        <main className="flex-1 flex items-center justify-center bg-zinc-950 overflow-auto p-4">
          {!started && !error && (
            <div className="flex flex-col items-center gap-6 text-center">
              <div className="w-20 h-20 rounded-full border-2 border-dashed border-zinc-700 flex items-center justify-center text-3xl text-zinc-600">
                ◉
              </div>
              <div>
                <p className="text-zinc-300 font-medium mb-1">No camera feed</p>
                <p className="text-zinc-600 text-sm">Allow access to start streaming</p>
              </div>
              <button
                onClick={startCamera}
                className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-medium rounded-lg text-sm transition-colors"
              >
                Start Camera
              </button>
            </div>
          )}

          {error && (
            <div className="flex flex-col items-center gap-4 text-center max-w-sm">
              <div className="w-12 h-12 rounded-full bg-red-900/30 border border-red-800 flex items-center justify-center text-red-400 text-xl">
                ✕
              </div>
              <p className="text-red-400 text-sm">{error}</p>
              <button
                onClick={startCamera}
                className="px-5 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 rounded-lg text-sm transition-colors"
              >
                Try Again
              </button>
            </div>
          )}

          {started && !asciiArt && (
            <p className="text-zinc-600 text-sm animate-pulse font-mono">Initializing...</p>
          )}

          {asciiArt && (
            <pre
              className="font-mono leading-none text-emerald-400 select-none"
              style={{ fontSize: `${fontSize}px` }}
            >
              {asciiArt}
            </pre>
          )}
        </main>

        {/* Controls Sidebar */}
        {started && (
          <aside className="w-64 shrink-0 border-l border-zinc-800 bg-zinc-900 flex flex-col">
            <div className="px-4 py-3 border-b border-zinc-800">
              <p className="text-xs font-semibold text-zinc-400 uppercase tracking-wider">Controls</p>
            </div>

            <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-6">
              {/* Resolution Preset */}
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-medium text-zinc-400 uppercase tracking-wider">
                  Resolution
                </label>
                <div className="grid grid-cols-3 gap-1 bg-zinc-800 rounded-lg p-1">
                  {RESOLUTION_PRESETS.map((preset) => (
                    <button
                      key={preset.label}
                      onClick={() => handlePresetChange(preset.label)}
                      className={`py-1.5 text-xs font-medium rounded-md transition-colors ${
                        resolution === preset.label
                          ? "bg-emerald-600 text-white"
                          : "text-zinc-400 hover:text-zinc-200"
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
                {resolution === "Custom" && (
                  <p className="text-xs text-zinc-600 text-center">Custom ({cols} chars)</p>
                )}
              </div>

              {/* Width */}
              <Slider
                id="cols-range"
                label="Width"
                value={cols}
                min={40}
                max={160}
                step={5}
                onChange={handleColsChange}
                displayValue={`${cols} chars`}
              />

              {/* Density */}
              <div className="flex flex-col gap-1.5">
                <Slider
                  id="density-range"
                  label="Density"
                  value={density}
                  min={2}
                  max={ALL_ASCII_CHARS.length}
                  step={1}
                  onChange={setDensity}
                  displayValue={`${density} chars`}
                />
                <div className="font-mono text-xs text-zinc-600 bg-zinc-800/60 rounded px-2 py-1 tracking-widest truncate">
                  {activeChars === " " ? "[ space ]" : activeChars}
                </div>
              </div>

              {/* Brightness */}
              <Slider
                id="brightness-range"
                label="Brightness"
                value={brightness}
                min={-128}
                max={128}
                step={4}
                onChange={setBrightness}
                displayValue={brightness > 0 ? `+${brightness}` : String(brightness)}
                onReset={brightness !== 0 ? () => setBrightness(0) : undefined}
              />

              <div className="border-t border-zinc-800 pt-4 flex flex-col gap-2">
                <p className="text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-1">Export</p>
                <button
                  onClick={downloadTxt}
                  disabled={!asciiArt}
                  className="w-full py-2 text-xs font-medium rounded-md border border-zinc-700 text-zinc-400 hover:border-zinc-500 hover:text-zinc-200 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                >
                  Download .txt
                </button>
                <button
                  onClick={downloadPng}
                  disabled={!asciiArt}
                  className="w-full py-2 text-xs font-medium rounded-md bg-emerald-600 hover:bg-emerald-500 disabled:opacity-30 disabled:cursor-not-allowed text-white transition-colors"
                >
                  Download .png
                </button>
              </div>
            </div>
          </aside>
        )}
      </div>

      <video ref={videoRef} className="hidden" playsInline muted />
      <canvas ref={canvasRef} className="hidden" />
    </div>
  );
}
