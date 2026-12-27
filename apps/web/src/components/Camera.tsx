import { useEffect, useRef, useState } from "react";
import { Camera, Flashlight, Grid3X3, Undo2, X } from "lucide-react";
import { Button } from "./ui/button";

type Options = { torch?: boolean; zoom?: number };
type CameraFeatures = { torch?: boolean; zoom?: { min: number; max: number; step: number } };
type Props = {
  onPhoto: (file: File) => void;
  onClose: () => void;
  disabled: boolean;
  status: string;
  count?: number;
  last?: string;
  undo?: () => void;
};

function cameraError(reason: unknown) {
  if (!window.isSecureContext) return "Aparat wymaga połączenia HTTPS.";
  if (reason instanceof DOMException) {
    if (reason.name === "NotAllowedError")
      return "Brak zgody na dostęp do aparatu. Zmień uprawnienia witryny w przeglądarce.";
    if (reason.name === "NotReadableError") return "Aparat jest zajęty lub niedostępny.";
  }
  return "Nie znaleziono dostępnego aparatu.";
}

export function CameraView({ onPhoto, onClose, disabled, status, count, last, undo }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const track = useRef<MediaStreamTrack | null>(null);
  const [features, setFeatures] = useState<CameraFeatures>({});
  const [torch, setTorch] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [grid, setGrid] = useState(false);
  const [ready, setReady] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [warning, setWarning] = useState("");

  useEffect(() => {
    const modal = dialog.current!;
    const player = video.current!;
    let disposed = false;
    let lock: WakeLockSentinel | undefined;
    modal.showModal();
    async function wake() {
      if (disposed || document.hidden || !navigator.wakeLock || (lock && !lock.released)) return;
      try {
        const next = await navigator.wakeLock.request("screen");
        if (disposed) await next.release();
        else lock = next;
      } catch {
        /* Screen lock is optional. */
      }
    }
    async function open() {
      if (disposed) return;
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: { ideal: "environment" },
            width: { ideal: 4096 },
            height: { ideal: 3072 },
          },
        });
        if (disposed) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        const camera = stream.getVideoTracks()[0]!;
        track.current = camera;
        camera.onended = () => {
          setReady(false);
          setError("Aparat został odłączony. Otwórz go ponownie.");
        };
        player.srcObject = stream;
        await player.play();
        if (disposed) return;
        setReady(true);
        void wake();
        document.addEventListener("visibilitychange", wake);
        const capabilities = camera.getCapabilities?.() as CameraFeatures | undefined;
        setFeatures(capabilities ?? {});
        setZoom((camera.getSettings() as Options).zoom ?? 1);
      } catch (reason) {
        if (!disposed) {
          track.current?.stop();
          setReady(false);
          setError(cameraError(reason));
        }
      }
    }
    void Promise.resolve().then(open);
    return () => {
      disposed = true;
      document.removeEventListener("visibilitychange", wake);
      void lock?.release();
      track.current?.stop();
      track.current = null;
      player.srcObject = null;
      modal.close();
    };
  }, []);

  async function adjust(options: Options) {
    const camera = track.current;
    if (!camera) return;
    try {
      const current: Options = {};
      if (features.torch) current.torch = torch;
      if (features.zoom) current.zoom = zoom;
      await camera.applyConstraints({
        advanced: [{ ...current, ...options } as MediaTrackConstraintSet],
      });
      if (options.torch !== undefined) setTorch(options.torch);
      if (options.zoom !== undefined) setZoom(options.zoom);
      setWarning("");
    } catch {
      setWarning("Aparat nie przyjął tego ustawienia.");
    }
  }

  function capture() {
    const player = video.current;
    if (!player?.videoWidth || player.readyState < 2 || saving || disabled) return;
    const canvas = document.createElement("canvas");
    canvas.width = player.videoWidth;
    canvas.height = player.videoHeight;
    const context = canvas.getContext("2d");
    if (!context) {
      setWarning("Nie można zapisać obrazu.");
      return;
    }
    context.drawImage(player, 0, 0);
    setSaving(true);
    canvas.toBlob(
      (blob) => {
        setSaving(false);
        if (!blob) {
          setWarning("Nie udało się zapisać ujęcia. Spróbuj ponownie.");
          return;
        }
        if (track.current)
          onPhoto(new File([blob], "skan-" + Date.now() + ".jpg", { type: "image/jpeg" }));
      },
      "image/jpeg",
      0.97,
    );
  }

  return (
    <dialog
      ref={dialog}
      aria-label="Aparat"
      className="camera-view"
      onCancel={(e) => {
        e.preventDefault();
        if (!saving) onClose();
      }}
    >
      <div className="flex items-center justify-between gap-2 px-4 py-2">
        <strong>{count === undefined ? "Okładka" : "Zdjęcia · " + count}</strong>
        <div className="flex gap-2">
          {features.torch && (
            <button
              className="p-3"
              aria-label="Latarka"
              aria-pressed={torch}
              onClick={() => adjust({ torch: !torch })}
            >
              <Flashlight />
            </button>
          )}
          <button className="p-3" aria-label="Siatka" aria-pressed={grid} onClick={() => setGrid(!grid)}>
            <Grid3X3 />
          </button>
          <button className="p-3" aria-label="Zamknij aparat" disabled={saving} onClick={onClose}>
            <X />
          </button>
        </div>
      </div>
      <div className="relative grid min-h-0 place-items-center overflow-hidden">
        <div className="relative grid max-h-full max-w-full place-items-center overflow-hidden">
          <video
            ref={video}
            className="max-h-full max-w-full object-contain"
            autoPlay
            playsInline
            muted
          />
          {grid && ready && <div className="camera-grid pointer-events-none absolute inset-0" />}
        </div>
        {!ready && (
          <div className="absolute max-h-full max-w-sm space-y-4 overflow-auto p-4 text-center">
            {error ? (
              <>
                <p role="alert">{error}</p>
                <Button onClick={onClose}>Wróć do importu zdjęć</Button>
              </>
            ) : (
              <p>Uruchamianie aparatu…</p>
            )}
          </div>
        )}
      </div>
      <div className="space-y-2 px-5 py-3 text-center text-sm">
        {features.zoom && (
          <label className="flex justify-center gap-3">
            Zoom {zoom.toFixed(1)}×
            <input
              type="range"
              min={features.zoom.min}
              max={features.zoom.max}
              step={features.zoom.step || 0.1}
              value={zoom}
              onChange={(e) => adjust({ zoom: e.target.valueAsNumber })}
            />
          </label>
        )}
        <p role="status">{warning || status}</p>
        <div className="grid grid-cols-3 items-center justify-items-center">
          <div>
            {last && (
              <img
                className="size-14 rounded-lg border border-white/60 object-cover"
                alt="Ostatnie ujęcie"
                src={last}
              />
            )}
          </div>
          <button
            className="grid size-16 place-items-center rounded-full border-4 border-teal-400 bg-white text-stone-900 disabled:opacity-40"
            aria-label="Zrób zdjęcie"
            disabled={!ready || saving || disabled}
            onClick={capture}
          >
            <Camera size={28} />
          </button>
          <div>
            {count !== undefined && (
              <button
                className="flex flex-col items-center p-2 disabled:opacity-40"
                disabled={!undo || saving}
                onClick={undo}
              >
                <Undo2 />
                Cofnij
              </button>
            )}
          </div>
        </div>
      </div>
    </dialog>
  );
}
