import { useRef, useState } from "react";
import { attachFailure } from "../logic.ts";
import { prepareImage } from "../image.ts";
import { PICKER_SILENT, watchPicker } from "../pickerWatch.ts";
import { takePicked } from "../picked.ts";
import { CameraIcon, PaperclipIcon } from "./icons.tsx";
import { RecentPictures, type Picture } from "./RecentPictures.tsx";

export interface Attached {
  path: string;
  name: string;
  preview: string | null;
}
/** Files picked for a message: a picture is scaled down when the browser can, a document goes up as-is; each is uploaded by `onAttach` and kept with a thumbnail or its name. */
export function useAttachments(onAttach: (file: Blob, name: string, isImage: boolean) => Promise<string>) {
  const [files, setFiles] = useState<Attached[]>([]);
  const [uploading, setUploading] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [browsing, setBrowsing] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);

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
        const isImage = file.type.startsWith("image/") || /\.(png|jpe?g|gif|webp|heic|heif)$/i.test(file.name);
        const blob = isImage ? await prepareImage(file).catch(() => file) : file;
        const path = await onAttach(blob, file.name, isImage);
        setFiles((old) => [...old, { path, name: file.name, preview: isImage ? URL.createObjectURL(blob) : null }]);
      } catch (err) {
        setError(attachFailure(err, file));
      } finally {
        setUploading((n) => n - 1);
      }
    }
  };
  // Already on this machine, so nothing is uploaded: the message carries the path the earlier upload has.
  const choose = (p: Picture) => {
    setError(null);
    const name = p.path.split("/").pop() ?? "picture";
    setFiles((old) => (old.some((f) => f.path === p.path) ? old : [...old, { path: p.path, name, preview: p.url }]));
    setBrowsing(false);
  };
  const openWith = (input: HTMLInputElement | null) => {
    if (!input) return;
    setError(null);
    watchPicker({ win: window, doc: document, input }, 1500, () => setError(PICKER_SILENT));
    input.click();
  };
  const open = () => openWith(picker.current);
  const shoot = () => openWith(camera.current);
  const drop = (f: Attached) => {
    if (f.preview?.startsWith("blob:")) URL.revokeObjectURL(f.preview);
    setFiles((old) => old.filter((x) => x !== f));
  };
  const clear = () => {
    files.forEach((f) => {
      if (f.preview?.startsWith("blob:")) URL.revokeObjectURL(f.preview);
    });
    setFiles([]);
  };
  return { files, uploading, error, setError, picker, camera, open, shoot, attach, drop, clear, choose, browsing, toggleBrowse: () => setBrowsing((on) => !on) };
}

type Pics = ReturnType<typeof useAttachments>;

export function AttachmentStrip({ pics }: { pics: Pick<Pics, "files" | "uploading" | "error" | "drop" | "choose" | "browsing"> }) {
  return (
    <>
      <RecentStrip pics={pics} />
      <AttachmentThumbs pics={pics} />
    </>
  );
}

/** The recent-pictures picker alone, for a form that seats the attached thumbnails in a row of its own choosing. */
export function RecentStrip({ pics }: { pics: Pick<Pics, "files" | "choose" | "browsing"> }) {
  return pics.browsing ? <RecentPictures taken={pics.files.map((f) => f.path)} onChoose={pics.choose} /> : null;
}

/** What is attached (and uploading, or failed): a wrapping row of thumbnails, empty when there is nothing to show. */
export function AttachmentThumbs({ pics }: { pics: Pick<Pics, "files" | "uploading" | "error" | "drop"> }) {
  const { files, uploading, error, drop } = pics;
  if (files.length === 0 && uploading === 0 && !error) return null;
  return (
    <div className="attachments">
      {files.map((f) => (
        <button key={f.path} type="button" className={f.preview ? "attachment" : "attachment file"} aria-label={`Remove ${f.name}`} onClick={() => drop(f)}>
          {f.preview ? <img src={f.preview} alt="" /> : <span className="attachment-file">{f.name}</span>}
          <span aria-hidden="true">{"\u00d7"}</span>
        </button>
      ))}
      {uploading > 0 && <span className="attachment-note">Uploading…</span>}
      {error && <span className="attachment-note error" role="alert">{error}</span>}
      {error === PICKER_SILENT && <button type="button" onClick={() => location.reload()}>Reload the app</button>}
    </div>
  );
}

type PickProps = { pics: Pick<Pics, "picker" | "camera" | "open" | "shoot" | "attach" | "browsing" | "toggleBrowse"> };

// The file picker alone: the composer keeps it inside the message box, one tap from a file, since it was the tool nearly every + opened for.
export function PaperclipButton({ pics, className = "attach-btn" }: PickProps & { className?: string }) {
  const { picker, open, attach } = pics;
  return (
    <>
      <input ref={picker} type="file" accept="image/*,.doc,.docx,.xls,.xlsx,.xlsm,.ppt,.pptx,.pdf,.txt,.md,.csv,.json,.log" multiple hidden onChange={(e) => void attach(takePicked(e.target))} />
      <button type="button" className={className} aria-label="Attach a picture or file" onClick={open}><PaperclipIcon /></button>
    </>
  );
}

// What is left behind the +: the camera and the recent pictures.
export function AttachMore({ pics }: PickProps) {
  const { camera, shoot, attach, browsing, toggleBrowse } = pics;
  return (
    <>
      {/* capture asks the phone for its camera straight away; a browser without one shows the ordinary picker. */}
      <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={(e) => void attach(takePicked(e.target))} />
      <button type="button" className="attach-btn" data-track="Take a photo" aria-label="Take a photo" onClick={shoot}><CameraIcon /></button>
      <button type="button" className="attach-recent" data-track="Recent pictures" aria-label="Pick a recent picture" aria-expanded={browsing} onClick={toggleBrowse}>Recent</button>
    </>
  );
}

export function AttachButton({ pics }: PickProps) {
  return (
    <>
      <PaperclipButton pics={pics} />
      <AttachMore pics={pics} />
    </>
  );
}
