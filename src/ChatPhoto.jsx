import React, { useEffect, useState, useRef } from "react";
import { X, Expand } from "lucide-react";

export async function preparePhoto(file) {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type))
    throw Error("Choose a JPEG, PNG or WebP photo.");
  if (file.size > 16 * 1024 * 1024)
    throw Error("Choose a photo smaller than 16 MB.");
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.9),
    );
    if (!blob || blob.size > 4 * 1024 * 1024) throw Error();
    return blob;
  } catch {
    throw Error("Can’t open that photo. Try another image.");
  }
}

export function PhotoPreview({ photo, remove, busy }) {
  const [src, setSrc] = useState("");
  useEffect(() => {
    const url = URL.createObjectURL(photo);
    setSrc(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);
  return (
    <div className="photoPreview">
      {src && <img src={src} alt="Selected photo" />}
      <b>Photo ready</b>
      <button
        className="plain"
        disabled={busy}
        onClick={remove}
        aria-label="Remove photo"
      >
        <X />
      </button>
    </div>
  );
}

export function ChatPhoto({ id }) {
  const dialog = useRef();
  const [open, setOpen] = useState(false);
  const src = "/api/messages/" + id + "/photo";
  return (
    <>
      <button
        className="messagePhoto"
        aria-label="View photo"
        onClick={() => {
          setOpen(true);
          dialog.current.showModal();
        }}
      >
        <img loading="lazy" src={src} alt="Chat photo" />
        <Expand />
      </button>
      <dialog
        className="photoViewer"
        ref={dialog}
        aria-label="Chat photo"
        onClose={() => setOpen(false)}
        onClick={() => dialog.current.close()}
      >
        <button aria-label="Close photo">
          <X />
        </button>
        {open && (
          <img
            src={src}
            alt="Full size photo"
            onClick={(e) => e.stopPropagation()}
          />
        )}
      </dialog>
    </>
  );
}
