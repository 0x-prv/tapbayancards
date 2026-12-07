"use client";
import { QrCode, Share, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
const LABELS = { gcash: "GCash", maya: "Maya", "bank-transfer": "Bank Transfer", "qr-ph": "QR Ph" };
export function PaymentSheet({ methods }: any) {
    const dialog = useRef<any>(null);
    const trigger = useRef<any>(null);
    const closeButton = useRef<any>(null);
    const [selected, setSelected] = useState(0);
    const [message, setMessage] = useState("");
    const available = methods.filter((method: any) => method.enabled && method.imageUrl);
    const active = available[selected];
    function open() {
        setSelected(0);
        setMessage("");
        dialog.current?.showModal();
        requestAnimationFrame(() => closeButton.current?.focus());
    }
    function close() {
        dialog.current?.close();
    }
    useEffect(() => {
        const node = dialog.current;
        if (!node) return;
        const restore = () => trigger.current?.focus();
        node.addEventListener("close", restore);
        return () => node.removeEventListener("close", restore);
    }, []);
    async function saveImage() {
        if (!active) return;
        setMessage("");
        try {
            const response = await fetch(active.imageUrl, { cache: "no-store" });
            if (!response.ok) throw new Error("Image unavailable");
            const blob = await response.blob();
            const file = new File([
                blob
            ], `${active.method}-payment-qr.${blob.type === "image/png" ? "png" : "jpg"}`, { type: blob.type });
            if (navigator.share && navigator.canShare?.({ files: [file] })) await navigator.share({
                files: [
                    file
                ],
                title: `${LABELS[active.method as keyof typeof LABELS]} payment QR`
            });
            else {
                const url = URL.createObjectURL(blob);
                const link = document.createElement("a");
                link.href = url;
                link.download = file.name;
                link.click();
                URL.revokeObjectURL(url);
            }
        } catch  {
            setMessage("Your browser could not save this image. Take a screenshot of the QR code instead.");
        }
    }
    if (!available.length) return null;
    return <>
      <button ref={trigger} type="button" onClick={open} className="profile-primary-action payment-trigger">
        <QrCode aria-hidden="true" size={18} />
        <span>Send Payment</span>
      </button>
      <dialog ref={dialog} className="payment-dialog" aria-labelledby="payment-title" onClick={(event) => { if (event.target === event.currentTarget) close(); }}>
        <section className="payment-sheet">
          <div className="payment-grab" aria-hidden="true" />
          <header className="payment-heading">
            <div>
              <h2 id="payment-title">Send Payment</h2>
              <p>Choose a payment method.</p>
            </div>
            <button ref={closeButton} type="button" className="payment-close" aria-label="Close" onClick={close}>
              <X size={19} />
            </button>
          </header>
          {available.length > 1 ? <div className="payment-method-picker" role="group" aria-label="Payment method">
            {available.map((method: any, index: any) => <button type="button" aria-pressed={index === selected} className={index === selected ? "is-selected" : ""} onClick={() => setSelected(index)} key={method.method}>
              {method.method === "bank-transfer" ? "Bank" : LABELS[method.method as keyof typeof LABELS]}
            </button>)}
          </div> : null}
          <h3 className="payment-method-title">
            {active.method === "bank-transfer" && active.bankName ? active.bankName : LABELS[active.method as keyof typeof LABELS]}
          </h3>
          <div className="payment-qr-frame">
            <img src={active.imageUrl} alt={`${LABELS[active.method as keyof typeof LABELS]} payment QR code`} />
          </div>
          <button type="button" className="payment-save" onClick={() => void saveImage()}>
            <Share aria-hidden="true" size={17} />
            Save QR Image
          </button>
          {message ? <p role="status" className="payment-fallback">{message}</p> : null}
          <p className="payment-instructions">
            Scan this QR or save it and import it into your payment app.
          </p>
          <p className="payment-warning">Check the recipient and amount before sending money.</p>
        </section>
      </dialog>
    </>;
}
