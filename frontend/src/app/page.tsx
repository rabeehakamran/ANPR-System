"use client";

import { useState, useRef, useCallback } from "react";

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:8000";

interface PlateResult {
  box: { x: number; y: number; w: number; h: number };
  text: string;
  confidence: number;
  warning: string | null;
}

interface ScanResponse {
  success: boolean;
  processing_time_ms: number;
  plates_detected: number;
  results: PlateResult[];
  records_saved: { id: number; text: string }[];
}

interface HistoryRecord {
  id: number;
  plate_text: string;
  confidence: number | null;
  image_filename: string;
  scan_timestamp: string;
  processing_time_ms: number | null;
}

export default function Home() {
  const [preview, setPreview] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ScanResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<HistoryRecord[] | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFile = (f: File) => {
    if (!f.type.startsWith("image/")) {
      setError("Please select an image file.");
      return;
    }
    setFile(f);
    setResult(null);
    setError(null);
    const reader = new FileReader();
    reader.onload = (e) => setPreview(e.target?.result as string);
    reader.readAsDataURL(f);
  };

  const onDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const dropped = e.dataTransfer.files[0];
    if (dropped) handleFile(dropped);
  }, []);

  const onDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const onDragLeave = () => setIsDragging(false);

  const handleScan = async () => {
    if (!file) return;
    setLoading(true);
    setError(null);
    setResult(null);

    const formData = new FormData();
    formData.append("file", file);

    try {
      const res = await fetch(`${API_BASE}/api/v1/scan-plate`, {
        method: "POST",
        body: formData,
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.detail ?? `Server error: ${res.status}`);
      }
      const data: ScanResponse = await res.json();
      setResult(data);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Unknown error occurred.");
    } finally {
      setLoading(false);
    }
  };

  const loadHistory = async () => {
    setHistoryLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/v1/history?limit=20`);
      if (!res.ok) throw new Error(`Server error: ${res.status}`);
      const data: HistoryRecord[] = await res.json();
      setHistory(data);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to load history.");
    } finally {
      setHistoryLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 font-sans">
      {/* Header */}
      <header className="border-b border-zinc-800 px-6 py-4">
        <div className="max-w-4xl mx-auto flex items-center gap-3">
          <div className="w-8 h-8 rounded bg-emerald-500 flex items-center justify-center text-black font-bold text-sm">
            LP
          </div>
          <h1 className="text-lg font-semibold tracking-tight">ANPR Engine</h1>
          <span className="ml-auto text-xs text-zinc-500">Automatic Number Plate Recognition</span>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-6 py-10 space-y-8">
        {/* Upload area */}
        <section className="space-y-4">
          <h2 className="text-sm font-medium text-zinc-400 uppercase tracking-widest">Scan a Plate</h2>

          <div
            className={`relative border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-colors ${
              isDragging
                ? "border-emerald-500 bg-emerald-500/5"
                : "border-zinc-700 hover:border-zinc-500 bg-zinc-900"
            }`}
            onClick={() => fileInputRef.current?.click()}
            onDrop={onDrop}
            onDragOver={onDragOver}
            onDragLeave={onDragLeave}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])}
            />

            {preview ? (
              <div className="space-y-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={preview}
                  alt="Preview"
                  className="max-h-64 mx-auto rounded-lg object-contain"
                />
                <p className="text-sm text-zinc-400">{file?.name}</p>
                <p className="text-xs text-zinc-600">Click or drag to replace</p>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="text-4xl">🚗</div>
                <p className="text-zinc-300 font-medium">Drop an image here</p>
                <p className="text-sm text-zinc-500">or click to browse — JPG, PNG, WEBP</p>
              </div>
            )}
          </div>

          <button
            onClick={handleScan}
            disabled={!file || loading}
            className="w-full py-3 rounded-lg bg-emerald-500 text-black font-semibold text-sm transition-opacity disabled:opacity-40 hover:opacity-90"
          >
            {loading ? "Scanning…" : "Scan Plate"}
          </button>
        </section>

        {/* Error */}
        {error && (
          <div className="rounded-lg bg-red-500/10 border border-red-500/30 px-4 py-3 text-sm text-red-400">
            {error}
          </div>
        )}

        {/* Results */}
        {result && (
          <section className="space-y-4">
            <h2 className="text-sm font-medium text-zinc-400 uppercase tracking-widest">Results</h2>
            <div className="rounded-xl bg-zinc-900 border border-zinc-800 divide-y divide-zinc-800">
              <div className="px-5 py-4 flex items-center justify-between">
                <span className="text-sm text-zinc-400">Plates detected</span>
                <span className="font-semibold text-emerald-400">{result.plates_detected}</span>
              </div>
              <div className="px-5 py-4 flex items-center justify-between">
                <span className="text-sm text-zinc-400">Processing time</span>
                <span className="font-semibold">{result.processing_time_ms.toFixed(1)} ms</span>
              </div>
            </div>

            {result.plates_detected === 0 ? (
              <p className="text-sm text-zinc-500 text-center py-4">No plates detected in this image.</p>
            ) : (
              <div className="space-y-3">
                {result.results.map((plate, i) => (
                  <div
                    key={i}
                    className="rounded-xl bg-zinc-900 border border-zinc-800 px-5 py-4 flex items-center justify-between gap-4"
                  >
                    <div>
                      <p className="text-xs text-zinc-500 mb-1">Plate {i + 1}</p>
                      <p className="text-2xl font-mono font-bold tracking-widest text-emerald-400">
                        {plate.text || <span className="text-zinc-600 text-base font-normal">No text read</span>}
                      </p>
                      {plate.warning && (
                        <p className="text-xs text-amber-400 mt-1">⚠ {plate.warning}</p>
                      )}
                    </div>
                    <div className="text-right text-xs text-zinc-600 shrink-0">
                      <p className="text-zinc-400 font-medium">{(plate.confidence * 100).toFixed(1)}% confidence</p>
                      <p className="mt-1">{plate.box.w} x {plate.box.h} px</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* History */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-medium text-zinc-400 uppercase tracking-widest">Scan History</h2>
            <button
              onClick={loadHistory}
              disabled={historyLoading}
              className="text-xs text-emerald-400 hover:text-emerald-300 disabled:opacity-40 transition-colors"
            >
              {historyLoading ? "Loading…" : "Load history"}
            </button>
          </div>

          {history && (
            history.length === 0 ? (
              <p className="text-sm text-zinc-500 text-center py-4">No scans recorded yet.</p>
            ) : (
              <div className="rounded-xl border border-zinc-800 overflow-hidden">
                <table className="w-full text-sm">
                  <thead className="bg-zinc-900 text-zinc-500 text-xs uppercase tracking-wider">
                    <tr>
                      <th className="px-4 py-3 text-left">Plate</th>
                      <th className="px-4 py-3 text-left">Timestamp</th>
                      <th className="px-4 py-3 text-right">Time (ms)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800 bg-zinc-950">
                    {history.map((rec) => (
                      <tr key={rec.id} className="hover:bg-zinc-900 transition-colors">
                        <td className="px-4 py-3 font-mono font-semibold text-emerald-400">
                          {rec.plate_text || <span className="text-zinc-600 font-normal">—</span>}
                        </td>
                        <td className="px-4 py-3 text-zinc-400">
                          {new Date(rec.scan_timestamp).toLocaleString()}
                        </td>
                        <td className="px-4 py-3 text-right text-zinc-400">
                          {rec.processing_time_ms != null ? rec.processing_time_ms.toFixed(1) : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          )}
        </section>
      </main>
    </div>
  );
}
