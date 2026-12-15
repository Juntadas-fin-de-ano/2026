# Los Premios 2026 🏆

App para votar los premios del grupo desde el celular y revelarlos en la tele.

| Ruta | Qué es |
| --- | --- |
| `/` | Votación (mobile first). El link que mandás al grupo. |
| `/admin?key=ADMIN_KEY` | Abrir/cerrar votación, ver votos, destacar/borrar contenidos, editar candidatos y premios. |
| `/show?key=ADMIN_KEY` | La gala para la TV (16:9, pantalla completa). |
| `/control?key=ADMIN_KEY` | Control remoto para el celular del presentador. |

Stack: Next.js (App Router) + TypeScript + Tailwind + Framer Motion · Supabase (Postgres + Realtime) · Cloudflare R2 · Vercel.

---

## 1. Supabase

1. Creá un proyecto en [supabase.com](https://supabase.com) (plan gratis).
2. **SQL Editor → New query**: pegá [`supabase/schema.sql`](supabase/schema.sql) y dale **Run**.
3. Otra query: pegá [`supabase/seed.sql`](supabase/seed.sql) y **Run** (8 candidatos y 8 premios de ejemplo; después los editás desde `/admin`).
4. **Project Settings → API Keys**: copiá la **Project URL**, la **publishable key** (`sb_publishable_…`, va en `NEXT_PUBLIC_SUPABASE_ANON_KEY`) y una **secret key** (`sb_secret_…`, va en `SUPABASE_SECRET_KEY`; solo servidor, nunca en una variable `NEXT_PUBLIC`).

El schema ya habilita Realtime en `settings`. Para verificarlo: **Database → Publications → supabase_realtime** tiene que incluir `settings`.

## 2. Cloudflare R2

1. En el dashboard de Cloudflare: **R2 → Create bucket** (ej. `premios`).
2. **Acceso público**: en el bucket → **Settings → Public access → R2.dev subdomain → Allow**. Copiá la URL `https://pub-xxxx.r2.dev`, que es tu `NEXT_PUBLIC_R2_PUBLIC_URL`. También podés conectar un dominio propio en **Custom Domains**.
3. **Token de API**: **R2 → Manage R2 API Tokens → Create API token**
   - Permisos: **Object Read & Write**
   - Alcance: solo el bucket `premios`
   - Copiá el **Access Key ID** y el **Secret Access Key**. El secreto se muestra una sola vez.
   - El **Account ID** aparece en la página principal de R2.
4. **CORS**: en el bucket → **Settings → CORS policy → Edit**, pegá esto y reemplazá el dominio de Vercel:

```json
[
  {
    "AllowedOrigins": [
      "http://localhost:3000",
      "https://TU-APP.vercel.app"
    ],
    "AllowedMethods": ["PUT", "GET", "HEAD"],
    "AllowedHeaders": ["Content-Type"],
    "ExposeHeaders": ["ETag"],
    "MaxAgeSeconds": 3600
  }
]
```

> Si usás dominio propio en Vercel, agregalo también. Las URLs de preview de Vercel cambian en cada deploy: si querés probar subidas ahí, agregá esa URL puntual.

Los archivos van directo del navegador a R2 con URLs prefirmadas (no pasan por Vercel). Las keys quedan como `votes/{award_id}/{uuid}.{ext}` y `candidates/{uuid}.{ext}`. Límites: imágenes 10 MB (se comprimen en el celu a 1920px antes de subir) y videos 50 MB.

## 3. Probar en local

```bash
cp .env.local.example .env.local   # y completá los valores
npm install
npm run dev
```

- Votar: http://localhost:3000
- Admin: http://localhost:3000/admin?key=TU_ADMIN_KEY
- Gala: http://localhost:3000/show?key=TU_ADMIN_KEY
- Control: http://localhost:3000/control?key=TU_ADMIN_KEY

Para probar desde el celu en la misma red: `npm run dev -- -H 0.0.0.0` y entrá a `http://IP-DE-TU-COMPU:3000`. Para que las subidas funcionen así, agregá ese origen al CORS de R2.

## 4. Deploy en Vercel

1. Subí el repo a GitHub.
2. En [vercel.com](https://vercel.com): **Add New → Project →** importá el repo (framework: Next.js, sin cambios).
3. En **Environment Variables** cargá las 9 variables de `.env.local.example` (`ADMIN_KEY`, `SUPABASE_SECRET_KEY` y las claves de R2 como **Secret**):
   `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SECRET_KEY`, `ADMIN_KEY`, `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`, `NEXT_PUBLIC_R2_PUBLIC_URL`.
4. **Deploy**. Después agregá la URL final (`https://TU-APP.vercel.app`) al CORS de R2.

> Si cambiás una variable `NEXT_PUBLIC_*`, hacé **Redeploy**, porque se meten en el build.

## El día de la gala

1. Cerrá la votación en `/admin`. Revisá los contenidos y marcá con ★ los mejores: si un ganador tiene destacados, el carrusel muestra solo esos.
2. Compu conectada a la tele → `/show?key=…` → **Comenzar** (activa la pantalla completa y el sonido).
3. Tu celu → `/control?key=…`. Con **Siguiente** avanzás y la tele reacciona al instante. El botón 👁/🙈 muestra u oculta quién gana.
4. En la tele también se avanza con **Espacio / → / clic** y se vuelve con **←**. **R** reinicia el premio y **F** activa o desactiva la pantalla completa. Los clickers de presentación funcionan (mandan PageDown/PageUp).

En "¿Por qué ganó?", las frases se leen en voz alta (igual que las descripciones).

La gala arranca en **la Isla de los Premios**: una escena 3D (three.js, al atardecer) con un lugar por premio (Termas, Circo, Teatro, Jaula, Mirador, Biblioteca, Banco, Cine y Celular gigante, en el orden de los premios). Tocando un lugar (en la tele o desde `/control`) la cámara vuela hacia ahí y arranca ese premio; al terminar se vuelve al mapa, y el lugar queda con el trofeo y la foto del ganador. Con todos entregados aparece el botón de **la gran final**. Tocando **la fuente** del medio se abre el **rewind del año**: las fotos y videos mes por mes con una línea de tiempo, que se avanza con el control; al terminar se vuelve al mapa. Cada uno puede llevar una descripción, que se lee en voz alta. Se cargan en **/admin → Rewind** (los meses vacíos se saltean). En la tele: 1–9 elige un lugar, 0 abre el rewind y M vuelve al mapa. Por la isla andan sueltos los amigos; cuando dos se cruzan, bardean a otro (las frases están en `src/lib/banter.ts`). Conviene una compu con placa de video o gráficos integrados decentes; three.js se carga solo en `/show`.

Cada premio tiene 6 pasos: presentación → descripción leída en voz alta → nominados → redoble (pasa solo a la revelación) → ganador → ¿por qué ganó?. La voz es la del navegador (Web Speech API, en español): no hay que configurar nada; en Chrome/Edge suena mejor. Si un premio no tiene descripción, ese paso se saltea. Después del último premio sale la pantalla final con todos los ganadores. Si se recarga la página, la gala sigue donde estaba, porque la posición vive en `settings`.

## Seguridad

No hay usuarios: alcanza con `ADMIN_KEY`.

- La **publishable key** (la del navegador) solo puede leer candidatos, premios y settings, e **insertar** votos. No puede leer votos ni modificar nada (RLS).
- `/admin`, `/show` y `/control` leen los votos por `/api/admin/data`, que valida `ADMIN_KEY` y usa `SUPABASE_SECRET_KEY` del lado del servidor.
- `/api/voters` es público pero solo devuelve **quiénes** ya votaron, no qué votaron.
- En la base: un voto por persona y por premio (índice único), y nadie se puede votar a sí mismo (trigger).
- Para ver quién votó qué: Supabase → Table Editor → `votos_legibles` (y `segunda_vuelta_legible`). El admin no lo muestra: la pestaña **Votantes** solo dice quién votó y quién falta.

## Cómo se vota cada premio

Cada premio tiene un campo **"Al votar se pide"** en /admin → Premios: *Solo voto (porque sí)*, *Frase*, *Video* o *Frase o video*. Si pide frase o video, es obligatorio para pasar al siguiente premio. Los videos se suben (hasta 50 MB); no hay imágenes ni links.

**Premios con nominados** (Video y Sticker del año): con la opción *Elegir entre nominados*, los videos o stickers los carga el admin en **/admin → Nominados**, indicando de quién es cada uno. Al votar se elige un video o sticker y el voto suma para su dueño; en estos premios sí se puede votar lo propio. Si hay empate, a la segunda vuelta pasan los nominados empatados. Un premio sin nominados cargados no aparece en la votación.

## Segunda vuelta

En **/admin → Votos → ⚔️ Segunda vuelta**, el botón **Armar segunda vuelta** toma los votos de ese momento y arma un desempate solo para los premios empatados en el primer puesto, con los empatados como finalistas (si no hay ningún empate, no se arma). Se cierra la votación normal y la página `/` pasa a modo desempate: por cada premio se muestran las frases y videos que mandaron en la primera vuelta para los finalistas, y cada uno elige el mejor; eso suma un voto para su candidato. Si un finalista no tiene ninguno, se lo puede votar igual.

- En la gala, el ganador sale de la segunda vuelta (si alguien votó en ella); los nominados son los de la primera, y el "¿Por qué ganó?" muestra la frase o video más elegido en la segunda.
- Si sigue el empate (o no se hizo segunda vuelta), en la revelación de la gala aparecen los empatados y se elige al ganador tocándolo en la tele (o con las teclas 1, 2…). La elección se guarda; desde **/admin → Votos** se puede deshacer.
- Se puede cerrar/reabrir, rearmar con los votos actuales o cancelar (borra finalistas y votos del desempate).

## Amigo invisible (aparte)

No tiene nada que ver con los premios ni con la gala. Cada uno entra a **`/amigo`**, dice quién es, elige a quién le regala (cualquiera de los otros, a mano) y escribe una pista para que el regalado adivine de quién es, y si quiere, qué le regala (se muestra al descubrirlo). Se manda una sola vez. Quién le regala a quién no lo ve nadie: la tabla `secret_gifts` no tiene políticas y solo la lee el servidor. En **/admin → Amigo invisible** se ve quién ya eligió (no a quién), se puede borrar lo de alguien para que vuelva a elegir y avisa si, cuando eligieron todos, alguien se quedó sin regalo o recibe más de uno (sin decir quién).

La gala propia está en **`/amigo/gala?key=ADMIN_KEY`**: por cada regalo muestra para quién es, la pista (leída en voz alta), un redoble y quién le regala. Va en cadena: después de descubrir a alguien, le toca adivinar a esa persona. Al final, todos los regalos juntos. Se maneja con → / clic (avanza), ← (vuelve), R (desde el principio) y F (pantalla completa); recuerda por dónde iba.
