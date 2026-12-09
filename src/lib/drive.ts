import "server-only";
import { JWT, OAuth2Client } from "google-auth-library";

/**
 * Google Drive integráció.
 * GOOGLE_DRIVE_MODE=workspace → szolgáltatásfiók egy közös meghajtón (Shared Drive). A szolgáltatásfióknak nincs saját tárhelye,
 *   ezért a gyökérmappának közös meghajtón kell lennie, és a fiókot tagként hozzá kell adni.
 * GOOGLE_DRIVE_MODE=oauth → egy stúdió Google-fiók nevében, refresh tokennel (sima Gmailhez).
 */
const SCOPES = ["https://www.googleapis.com/auth/drive"];
export const driveEnabled = () => !!process.env.GOOGLE_DRIVE_ROOT_FOLDER_ID;

let jwt: JWT | null = null;
let oauth: OAuth2Client | null = null;

async function token(): Promise<string> {
  if ((process.env.GOOGLE_DRIVE_MODE || "workspace") === "oauth") {
    oauth ??= new OAuth2Client(process.env.GOOGLE_OAUTH_CLIENT_ID, process.env.GOOGLE_OAUTH_CLIENT_SECRET);
    oauth.setCredentials({ refresh_token: process.env.GOOGLE_OAUTH_REFRESH_TOKEN });
    const t = await oauth.getAccessToken();
    if (!t.token) throw new Error("Drive OAuth token hiba");
    return t.token;
  }
  jwt ??= new JWT({
    email: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
    key: (process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY || "").replace(/\\n/g, "\n"),
    scopes: SCOPES,
  });
  const t = await jwt.getAccessToken();
  if (!t.token) throw new Error("Drive szolgáltatásfiók token hiba");
  return t.token;
}

async function gfetch(url: string, init: RequestInit = {}) {
  const res = await fetch(url, { ...init, headers: { Authorization: `Bearer ${await token()}`, ...(init.headers || {}) } });
  if (!res.ok) throw new Error(`Drive ${res.status}: ${await res.text()}`);
  return res;
}

export async function createFolder(name: string, parentId = process.env.GOOGLE_DRIVE_ROOT_FOLDER_ID!) {
  const res = await gfetch("https://www.googleapis.com/drive/v3/files?supportsAllDrives=true&fields=id", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, mimeType: "application/vnd.google-apps.folder", parents: [parentId] }),
  });
  return ((await res.json()) as { id: string }).id;
}

/** Folytatható feltöltési munkamenet: a böngésző ezt az URL-t kapja meg, és közvetlenül a Drive-ra tölt. */
export async function createUploadSession(folderId: string, name: string, mime: string, size: number, origin: string) {
  const res = await gfetch(
    "https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&supportsAllDrives=true&fields=id,name,mimeType,size,parents",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json; charset=UTF-8",
        "X-Upload-Content-Type": mime || "application/octet-stream",
        "X-Upload-Content-Length": String(size),
        Origin: origin,
      },
      body: JSON.stringify({ name, parents: [folderId] }),
    },
  );
  const url = res.headers.get("location");
  if (!url) throw new Error("Nem jött létre feltöltési munkamenet");
  return url;
}

export async function getFile(fileId: string) {
  const res = await gfetch(`https://www.googleapis.com/drive/v3/files/${fileId}?supportsAllDrives=true&fields=id,name,mimeType,size,parents,webViewLink`);
  return (await res.json()) as { id: string; name: string; mimeType: string; size?: string; parents?: string[]; webViewLink?: string };
}

export async function downloadStream(fileId: string) {
  const res = await gfetch(`https://www.googleapis.com/drive/v3/files/${fileId}?alt=media&supportsAllDrives=true`);
  return res;
}

export async function trashFile(fileId: string) {
  await gfetch(`https://www.googleapis.com/drive/v3/files/${fileId}?supportsAllDrives=true`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ trashed: true }),
  });
}

/** Drive link → fájl ID (drive.google.com/file/d/ID/..., ?id=ID, docs.google.com/.../d/ID/...). */
export function driveIdFromUrl(url: string) {
  const m = url.match(/\/d\/([a-zA-Z0-9_-]{10,})/) || url.match(/[?&]id=([a-zA-Z0-9_-]{10,})/);
  return m ? m[1] : null;
}
