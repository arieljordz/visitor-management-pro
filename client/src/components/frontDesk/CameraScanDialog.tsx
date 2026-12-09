// components/frontDesk/CameraScanDialog.tsx
// Scans a visitor's QR with the device camera. html5-qrcode is loaded only when the
// dialog opens, so it stays out of the main bundle. A USB/Bluetooth scanner needs
// none of this: it types into the front-desk search box.
import React, { useEffect, useId, useRef, useState } from "react";
import { Dialog, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ResponsiveDialogContent } from "@/components/ui/responsive-dialog";

interface CameraScanDialogProps {
  isOpen: boolean;
  onClose: () => void;
  /** Called once with the decoded text (the visit's token). */
  onScan: (text: string) => void;
}

type Scanner = { stop: () => Promise<void>; clear: () => void; isScanning: boolean };

const CameraScanDialog: React.FC<CameraScanDialogProps> = ({ isOpen, onClose, onScan }) => {
  const regionId = `qr-region-${useId().replace(/:/g, "")}`;
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const onScanRef = useRef(onScan);
  onScanRef.current = onScan;

  useEffect(() => {
    if (!isOpen) return;
    let scanner: Scanner | null = null;
    let cancelled = false;
    let done = false;
    setError(null);
    setStarting(true);

    const stop = async () => {
      if (scanner?.isScanning) await scanner.stop().catch(() => undefined);
      scanner?.clear();
    };

    // Wait a frame so the dialog's region element exists.
    const raf = requestAnimationFrame(async () => {
      try {
        const { Html5Qrcode } = await import("html5-qrcode");
        if (cancelled) return;
        const instance = new Html5Qrcode(regionId, { verbose: false });
        scanner = instance as unknown as Scanner;
        await instance.start(
          { facingMode: "environment" },
          { fps: 10, qrbox: { width: 220, height: 220 } },
          (text) => {
            if (done) return;
            done = true;
            void stop().then(() => onScanRef.current(text.trim()));
          },
          () => undefined, // "no code in this frame": normal while aiming
        );
        if (cancelled) await stop();
      } catch (err) {
        if (!cancelled) {
          const name = (err as { name?: string })?.name ?? String(err);
          setError(
            /NotAllowed|Permission/i.test(name)
              ? "Camera access was blocked. Allow the camera for this site, or use the search box."
              : /NotFound|Requested device not found/i.test(name)
                ? "No camera was found. Use a scanner or the search box instead."
                : "The camera could not start. Use the search box instead.",
          );
        }
      } finally {
        if (!cancelled) setStarting(false);
      }
    });

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      void stop();
    };
  }, [isOpen, regionId]);

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <ResponsiveDialogContent fullScreen className="sm:max-w-md max-md:content-start">
        <DialogHeader>
          <DialogTitle>Scan QR code</DialogTitle>
          <DialogDescription>Hold the visitor's QR code up to the camera.</DialogDescription>
        </DialogHeader>
        <div id={regionId} className="min-h-[240px] w-full overflow-hidden rounded-md bg-muted max-md:min-h-[60dvh]" />
        {starting && !error && <p className="text-sm text-muted-foreground">Starting the camera…</p>}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </ResponsiveDialogContent>
    </Dialog>
  );
};

export default CameraScanDialog;
