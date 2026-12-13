import { randomUUID } from "node:crypto";
import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { extFor, validateUpload } from "@/lib/limits";
import { isAdminKey } from "@/lib/adminAuth";

let s3: S3Client | null = null;
function getS3() {
  if (s3) return s3;
  const accountId = process.env.R2_ACCOUNT_ID;
  const accessKeyId = process.env.R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
  if (!accountId || !accessKeyId || !secretAccessKey) {
    throw new Error("Faltan las variables de R2.");
  }
  s3 = new S3Client({
    region: "auto",
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId, secretAccessKey },
    forcePathStyle: true,
    // Evita que el SDK agregue headers de checksum que el navegador no manda.
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
  });
  return s3;
}

const UUID_RE = /^[0-9a-f-]{36}$/i;

export async function POST(req: Request) {
  let body: { contentType?: string; size?: number; awardId?: string; purpose?: string };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "JSON inválido." }, { status: 400 });
  }

  const contentType = String(body.contentType ?? "");
  const size = Number(body.size);
  const problem = validateUpload(contentType, size);
  if (problem) return Response.json({ error: problem }, { status: 400 });

  let key: string;
  if (body.purpose === "nominee") {
    if (!isAdminKey(req.headers.get("x-admin-key"))) {
      return Response.json({ error: "Clave de admin inválida." }, { status: 401 });
    }
    key = `nominees/${randomUUID()}.${extFor(contentType)}`;
  } else if (body.purpose === "candidate" || body.purpose === "recap") {
    if (!isAdminKey(req.headers.get("x-admin-key"))) {
      return Response.json({ error: "Clave de admin inválida." }, { status: 401 });
    }
    if (!contentType.startsWith("image/")) {
      return Response.json({ error: "Acá solo van fotos." }, { status: 400 });
    }
    key = `${body.purpose === "recap" ? "recap" : "candidates"}/${randomUUID()}.${extFor(contentType)}`;
  } else {
    // En los votos solo se suben videos (las frases van como texto).
    if (!contentType.startsWith("video/")) {
      return Response.json({ error: "En los votos solo se pueden subir videos." }, { status: 400 });
    }
    if (!body.awardId || !UUID_RE.test(body.awardId)) {
      return Response.json({ error: "Falta el premio." }, { status: 400 });
    }
    key = `votes/${body.awardId}/${randomUUID()}.${extFor(contentType)}`;
  }

  const bucket = process.env.R2_BUCKET;
  const publicBase = process.env.NEXT_PUBLIC_R2_PUBLIC_URL;
  if (!bucket || !publicBase) {
    return Response.json({ error: "R2 no está configurado." }, { status: 500 });
  }

  try {
    const uploadUrl = await getSignedUrl(
      getS3(),
      new PutObjectCommand({ Bucket: bucket, Key: key, ContentType: contentType }),
      { expiresIn: 600 },
    );
    return Response.json({
      uploadUrl,
      publicUrl: `${publicBase.replace(/\/$/, "")}/${key}`,
    });
  } catch (e) {
    console.error(e);
    return Response.json({ error: "No se pudo generar la URL de subida." }, { status: 500 });
  }
}
