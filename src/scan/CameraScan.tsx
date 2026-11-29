import React, { useEffect, useRef, useState } from "react";
import { CameraIcon, XMarkIcon } from "@heroicons/react/24/outline";
import { t } from "../i18n/i18n";
import { cameraScanAvailable, detectorClass } from "./scan";

/** The camera scan button and its dialog (9.1.3 step 1); the reading logic is in scan.ts. */

const FORMATS = ["ean_13", "ean_8", "upc_a", "upc_e", "code_128", "code_39", "code_93", "itf", "codabar", "qr_code", "data_matrix"];

/** A camera button: opens the camera, reads the first barcode it sees and gives it to onScan. */
export const CameraScanButton: React.FC<{ onScan: (code: string) => void; className?: string }> = ({ onScan, className }) => {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} title={t("Scan with the camera")} aria-label={t("Scan with the camera")}
        className={className ?? "inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-gray-700 dark:bg-[#1f1f1f] dark:text-gray-200"}>
        <CameraIcon className="h-4 w-4" /> {t("Camera")}
      </button>
      {open && <CameraScanDialog onClose={() => setOpen(false)} onScan={(code) => { setOpen(false); onScan(code); }} />}
    </>
  );
};

const CameraScanDialog: React.FC<{ onScan: (code: string) => void; onClose: () => void }> = ({ onScan, onClose }) => {
  const video = useRef<HTMLVideoElement>(null);
  // The page gives a new function on every draw; the camera must not restart each time
  const scanned = useRef(onScan);
  scanned.current = onScan;
  const [problem, setProblem] = useState<string | null>(cameraScanAvailable() ? null
    : t("This browser can't read barcodes with the camera here (it needs Chrome on Android, and the app opened over https). Use a barcode scanner or type the code."));

  useEffect(() => {
    if (problem) return;
    const Detector = detectorClass();
    if (!Detector) return;
    let stream: MediaStream | null = null;
    let timer: number | undefined;
    let stopped = false;
    // Only the kinds this device can read: asking for others may be refused
    const formats = async () => {
      const supported = await Detector.getSupportedFormats?.().catch(() => null);
      return supported ? FORMATS.filter((format) => supported.includes(format)) : FORMATS;
    };
    navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } }).then(async (s) => {
      if (stopped) {
        s.getTracks().forEach((track) => track.stop());
        return;
      }
      stream = s;
      const readable = await formats();
      if (stopped) return;
      const detector = new Detector(readable.length ? { formats: readable } : undefined);
      if (video.current) {
        video.current.srcObject = s;
        void video.current.play();
      }
      const look = async () => {
        if (stopped || !video.current || video.current.readyState < 2) {
          timer = window.setTimeout(look, 250);
          return;
        }
        try {
          const found = await detector.detect(video.current);
          if (found.length > 0 && found[0].rawValue) {
            scanned.current(found[0].rawValue);
            return;
          }
        } catch {
          // a frame that couldn't be read: try the next one
        }
        timer = window.setTimeout(look, 250);
      };
      void look();
    }).catch(() => setProblem(t("The camera couldn't be opened: allow the camera for this site, or use a barcode scanner.")));
    return () => {
      stopped = true;
      if (timer) window.clearTimeout(timer);
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, [problem]);

  return (
    <div data-overlay-dim data-overlay className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-4">
      <div data-overlay-panel className="w-full max-w-md overflow-hidden rounded-xl bg-white shadow-xl dark:bg-[#1f1f1f]">
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2 dark:border-gray-800">
          <span className="text-sm font-semibold text-slate-800 dark:text-gray-100">{t("Point the camera at the barcode")}</span>
          <button type="button" onClick={onClose} className="rounded-lg p-1 text-slate-400 hover:text-slate-600" aria-label={t("Close")}>
            <XMarkIcon className="h-5 w-5" />
          </button>
        </div>
        {problem ? (
          <p className="px-4 py-6 text-sm text-slate-600 dark:text-gray-300">{problem}</p>
        ) : (
          <video ref={video} muted playsInline className="aspect-[4/3] w-full bg-black object-cover" />
        )}
      </div>
    </div>
  );
};
