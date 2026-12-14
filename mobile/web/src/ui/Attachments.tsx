import { useRef, useState, type RefObject } from "react";
import { attachFailure } from "../logic.ts";
import { prepareImage } from "../image.ts";
import { PICKER_SILENT, watchPicker } from "../pickerWatch.ts";
import { takePicked } from "../picked.ts";
import { PaperclipIcon } from "./icons.tsx";

export interface Attached {
  path: string;
  preview: string;
}

/** Pictures picked for a message: each is scaled down when the browser can, uploaded by `onAttach`, and kept with a thumbnail. */
export function useAttachments(onAttach: (file: Blob) => Promise<string>) {
  const [files, setFiles] = useState<Attached[]>([]);
  const [uploading, setUploading] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const picker = useRef<HTMLInputElement>(null);

  const attach = async (picked: ArrayLike<File>) => {
    setError(null);
    // A picker that closes without a file sends nothing; say so rather than doing nothing.
    if (picked.length === 0) {
      setError("The picker gave no file. Try again, or pick from Gallery or Files.");
      return;
    }
    for (const file of Array.from(picked)) {
      setUploading((n) => n + 1);
      try {
        // A picture the phone's browser cannot decode goes up as picked, and the server checks the format from its bytes.
        const blob = await prepareImage(file).catch(() => file);
        const path = await onAttach(blob);
        setFiles((old) => [...old, { path, preview: URL.createObjectURL(blob) }]);
      } catch (err) {
        setError(attachFailure(err, file));
      } finally {
        setUploading((n) => n - 1);
      }
    }
  };
  const open = () => {
    const input = picker.current;
    if (!input) return;
    setError(null);
    watchPicker({ win: window, doc: document, input }, 1500, () => setError(PICKER_SILENT));
    input.click();
  };
  const drop = (f: Attached) => {
    URL.revokeObjectURL(f.preview);
    setFiles((old) => old.filter((x) => x !== f));
  };
  const clear = () => {
    files.forEach((f) => URL.revokeObjectURL(f.preview));
    setFiles([]);
  };
  return { files, uploading, error, setError, picker, open, attach, drop, clear };
}

export function AttachmentStrip({ files, uploading, error, drop }: { files: Attached[]; uploading: number; error: string | null; drop: (f: Attached) => void }) {
  if (files.length === 0 && uploading === 0 && !error) return null;
  return (
    <div className="attachments">
      {files.map((f) => (
        <button key={f.path} type="button" className="attachment" aria-label="Remove picture" onClick={() => drop(f)}>
          <img src={f.preview} alt="" />
          <span aria-hidden="true">{"\u00d7"}</span>
        </button>
      ))}
      {uploading > 0 && <span className="attachment-note">Uploading…</span>}
      {error && <span className="attachment-note error" role="alert">{error}</span>}
      {error === PICKER_SILENT && <button type="button" onClick={() => location.reload()}>Reload the app</button>}
    </div>
  );
}

export function AttachButton({ picker, open, attach }: { picker: RefObject<HTMLInputElement | null>; open: () => void; attach: (picked: ArrayLike<File>) => Promise<void> }) {
  return (
    <>
      <input ref={picker} type="file" accept="image/*" multiple hidden onChange={(e) => void attach(takePicked(e.target))} />
      <button type="button" className="attach-btn" aria-label="Attach a picture" onClick={open}><PaperclipIcon /></button>
    </>
  );
}
