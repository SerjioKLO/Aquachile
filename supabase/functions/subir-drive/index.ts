// Supabase Edge Function — subir-drive
// Crea una carpeta por postulante en Google Drive y sube su CV mediante Google Drive API v3
// Autenticación OAuth2 Service Account (JWT RS256 firmado con Web Crypto API nativa de Deno)

declare const Deno: any;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
const GOOGLE_DRIVE_FILES_URL = "https://www.googleapis.com/drive/v3/files";
const GOOGLE_DRIVE_UPLOAD_URL = "https://www.googleapis.com/upload/drive/v3/files";
const GOOGLE_DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.file";

function jsonResponse(payload: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json",
    },
  });
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function stringToBase64Url(str: string): string {
  return bytesToBase64Url(new TextEncoder().encode(str));
}

function pemToArrayBuffer(pem: string): ArrayBuffer {
  const cleaned = pem
    .replace(/-----BEGIN [A-Z ]+-----/g, "")
    .replace(/-----END [A-Z ]+-----/g, "")
    .replace(/\s+/g, "");

  const binary = atob(cleaned);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

async function obtenerAccessTokenGoogle(clientEmail: string, privateKeyPem: string): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const header = { alg: "RS256", typ: "JWT" };
  const claimSet = {
    iss: clientEmail,
    scope: GOOGLE_DRIVE_SCOPE,
    aud: GOOGLE_TOKEN_URL,
    iat: now,
    exp: now + 3600,
  };

  const encodedHeader = stringToBase64Url(JSON.stringify(header));
  const encodedClaims = stringToBase64Url(JSON.stringify(claimSet));
  const signingInput = `${encodedHeader}.${encodedClaims}`;

  const keyData = pemToArrayBuffer(privateKeyPem);
  const cryptoKey = await crypto.subtle.importKey(
    "pkcs8",
    keyData,
    {
      name: "RSASSA-PKCS1-v1_5",
      hash: "SHA-256",
    },
    false,
    ["sign"]
  );

  const signatureBuffer = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    cryptoKey,
    new TextEncoder().encode(signingInput)
  );

  const encodedSignature = bytesToBase64Url(new Uint8Array(signatureBuffer));
  const jwt = `${signingInput}.${encodedSignature}`;

  const tokenParams = new URLSearchParams({
    grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
    assertion: jwt,
  });

  const tokenRes = await fetch(GOOGLE_TOKEN_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: tokenParams.toString(),
  });

  const tokenJson = await tokenRes.json().catch(() => ({}));
  if (!tokenRes.ok || !tokenJson?.access_token) {
    const detalle = tokenJson?.error_description || tokenJson?.error || tokenRes.statusText;
    throw new Error(`Error al autenticar con Google OAuth2 (${tokenRes.status}): ${detalle}`);
  }

  return tokenJson.access_token as string;
}

function inferirMimeType(fileName: string, providedType?: string): string {
  if (providedType && providedType.trim()) {
    return providedType.trim();
  }
  const ext = fileName.split(".").pop()?.toLowerCase();
  if (ext === "pdf") return "application/pdf";
  if (ext === "docx") {
    return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  }
  if (ext === "doc") return "application/msword";
  return "application/octet-stream";
}

function construirMultipartRelated(
  metadata: Record<string, unknown>,
  fileBytes: Uint8Array,
  mimeType: string,
  boundary: string
): Uint8Array<ArrayBuffer> {
  const encoder = new TextEncoder();

  const headerPart = encoder.encode(
    `--${boundary}\r\n` +
      `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
      `${JSON.stringify(metadata)}\r\n` +
      `--${boundary}\r\n` +
      `Content-Type: ${mimeType}\r\n\r\n`
  );

  const footerPart = encoder.encode(`\r\n--${boundary}--`);

  const buffer = new ArrayBuffer(headerPart.length + fileBytes.length + footerPart.length);
  const body = new Uint8Array(buffer);
  body.set(headerPart, 0);
  body.set(fileBytes, headerPart.length);
  body.set(footerPart, headerPart.length + fileBytes.length);

  return body;
}

async function crearCarpetaDrive(
  accessToken: string,
  folderName: string,
  parentFolderId: string
): Promise<{ id: string; webViewLink?: string }> {
  const res = await fetch(
    `${GOOGLE_DRIVE_FILES_URL}?fields=id,name,webViewLink&supportsAllDrives=true`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        name: folderName,
        mimeType: "application/vnd.google-apps.folder",
        parents: [parentFolderId],
      }),
    }
  );

  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.id) {
    const detalle = data?.error?.message || res.statusText;
    throw new Error(`Error al crear carpeta en Google Drive (${res.status}): ${detalle}`);
  }

  return data;
}

async function subirArchivoDrive(
  accessToken: string,
  file: File,
  parentFolderId: string
): Promise<{ id: string; name?: string; webViewLink?: string }> {
  const fileName = file.name || "curriculum.pdf";
  const mimeType = inferirMimeType(fileName, file.type);
  const fileBytes = new Uint8Array(await file.arrayBuffer());
  const boundary = `aquachile_drive_${crypto.randomUUID().replace(/-/g, "")}`;

  const metadata = {
    name: fileName,
    mimeType,
    parents: [parentFolderId],
  };

  const multipartBody = construirMultipartRelated(metadata, fileBytes, mimeType, boundary);

  const res = await fetch(
    `${GOOGLE_DRIVE_UPLOAD_URL}?uploadType=multipart&fields=id,name,webViewLink&supportsAllDrives=true`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": `multipart/related; boundary=${boundary}`,
      },
      body: multipartBody,
    }
  );

  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.id) {
    const detalle = data?.error?.message || res.statusText;
    throw new Error(`Error al subir archivo CV a Google Drive (${res.status}): ${detalle}`);
  }

  return data;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { status: 200, headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return jsonResponse(
      { success: false, error: "Método no permitido. Utilice POST." },
      405
    );
  }

  try {
    const clientEmail = Deno.env.get("GOOGLE_CLIENT_EMAIL")?.trim();
    const rawPrivateKey = Deno.env.get("GOOGLE_PRIVATE_KEY");
    const parentFolderId = Deno.env.get("GOOGLE_DRIVE_PARENT_FOLDER_ID")?.trim();

    if (!clientEmail || !rawPrivateKey || !parentFolderId) {
      return jsonResponse(
        {
          success: false,
          error:
            "Faltan secretos de Google Drive en Supabase Edge Functions (GOOGLE_CLIENT_EMAIL, GOOGLE_PRIVATE_KEY, GOOGLE_DRIVE_PARENT_FOLDER_ID).",
        },
        500
      );
    }

    const privateKey = rawPrivateKey.replace(/\\n/g, "\n").trim();

    let formData: FormData;
    try {
      formData = await req.formData();
    } catch {
      return jsonResponse(
        {
          success: false,
          error: "La solicitud debe enviarse como multipart/form-data.",
        },
        400
      );
    }

    const fileEntry = formData.get("file");
    const nombreCompleto = String(formData.get("nombreCompleto") || "").trim();
    const rut = String(formData.get("rut") || "").trim();

    if (!(fileEntry instanceof File)) {
      return jsonResponse(
        { success: false, error: "Debe adjuntar un archivo válido en el campo 'file'." },
        400
      );
    }

    if (!nombreCompleto || !rut) {
      return jsonResponse(
        {
          success: false,
          error: "Los campos 'nombreCompleto' y 'rut' son obligatorios.",
        },
        400
      );
    }

    // 1. Autenticar con Google OAuth2 (Service Account JWT RS256)
    const accessToken = await obtenerAccessTokenGoogle(clientEmail, privateKey);

    // 2. Paso A: Crear carpeta del postulante en Google Drive
    const nombreCarpeta = `${nombreCompleto} - ${rut}`;
    const carpeta = await crearCarpetaDrive(accessToken, nombreCarpeta, parentFolderId);

    // 3. Paso B: Subir archivo CV dentro de la carpeta recién creada
    const archivoSubido = await subirArchivoDrive(accessToken, fileEntry, carpeta.id);

    const folderUrl =
      carpeta.webViewLink || `https://drive.google.com/drive/folders/${carpeta.id}`;

    return jsonResponse(
      {
        success: true,
        folderId: carpeta.id,
        fileId: archivoSubido.id,
        folderUrl,
      },
      200
    );
  } catch (err: any) {
    console.error("Error en Edge Function subir-drive:", err);
    return jsonResponse(
      {
        success: false,
        error: err?.message || "Error inesperado al subir el currículum a Google Drive.",
      },
      500
    );
  }
});
