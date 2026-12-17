import { upload } from "./api.ts";

/** Uploads one attachment for a message box that has no pane to address, and returns the path an agent reads it at. */
export async function uploadAttachment(file: Blob, name: string, isImage: boolean): Promise<string> {
  return (await upload<{ path: string }>(isImage ? "/api/upload/image" : `/api/upload/file?name=${encodeURIComponent(name)}`, file)).path;
}
