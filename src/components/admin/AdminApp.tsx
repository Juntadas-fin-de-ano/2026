"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { AllData, Award, Candidate, Vote } from "@/lib/types";
import { fetchAllAdmin } from "@/lib/data";
import { adminCall } from "@/lib/adminApi";
import { computeAwardResult } from "@/lib/results";
import { compressImage, uploadToR2 } from "@/lib/upload";
import { linkKind, prettyHost, youtubeId } from "@/lib/media";
import { STEP_LABELS, stepName } from "@/lib/showFlow";
import { Avatar } from "@/components/shared/Avatar";
import { ErrorScreen, Loading } from "@/components/shared/Screens";

type Tab = "votantes" | "votos" | "candidatos" | "premios" | "gala";

const TABS: { id: Tab; label: string }[] = [
  { id: "votantes", label: "Votantes" },
  { id: "votos", label: "Votos" },
  { id: "candidatos", label: "Candidatos" },
  { id: "premios", label: "Premios" },
  { id: "gala", label: "Gala" },
];

export function AdminApp({ adminKey }: { adminKey: string }) {
  const [data, setData] = useState<AllData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("votantes");
  const [busy, setBusy] = useState(false);

  const reload = useCallback(
    () =>
      fetchAllAdmin(adminKey).then(
        (d) => {
          setData(d);
          setError(null);
        },
        (e) => setError(e instanceof Error ? e.message : "Error cargando datos"),
      ),
    [adminKey],
  );

  useEffect(() => {
    fetchAllAdmin(adminKey).then(setData, (e) => setError(e instanceof Error ? e.message : "Error cargando datos"));
  }, [adminKey]);

  const act = useCallback(
    async (body: Record<string, unknown>) => {
      setBusy(true);
      try {
        await adminCall(adminKey, body);
        await reload();
      } catch (e) {
        alert(e instanceof Error ? e.message : "Algo salió mal");
      } finally {
        setBusy(false);
      }
    },
    [adminKey, reload],
  );

  if (error && !data) return <ErrorScreen message={error} />;
  if (!data) return <Loading />;

  return (
    <div className="gala-bg min-h-dvh pb-16">
      <header className="safe-top sticky top-0 z-20 border-b border-gold/15 bg-ink/90 px-4 pb-3 backdrop-blur-md">
        <div className="mx-auto max-w-5xl">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h1 className="font-display text-3xl italic text-gold">Backstage</h1>
            <div className="flex items-center gap-2">
              <button
                onClick={reload}
                className="min-h-11 rounded-full border border-gold/30 px-4 text-sm font-semibold"
              >
                ↻ Actualizar
              </button>
              <button
                disabled={busy}
                onClick={() => act({ action: "setVotingOpen", open: !data.settings.voting_open })}
                className={`min-h-11 rounded-full px-4 text-sm font-bold ${
                  data.settings.voting_open ? "btn-gold" : "bg-wine text-ivory"
                }`}
              >
                {data.settings.voting_open ? "🟢 Votación abierta" : "🔒 Votación cerrada"}
              </button>
            </div>
          </div>
          <nav className="no-scrollbar mt-3 flex gap-2 overflow-x-auto">
            {TABS.map((t) => (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`min-h-11 shrink-0 rounded-full px-4 text-sm font-semibold ${
                  tab === t.id ? "bg-ivory text-ink" : "text-ivory/70"
                }`}
              >
                {t.label}
                {t.id === "votos" && ` (${data.votes.length})`}
                {t.id === "votantes" &&
                  ` (${new Set(data.votes.map((v) => v.voter_name).filter(Boolean)).size}/${data.candidates.length})`}
              </button>
            ))}
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 pt-5">
        {tab === "votantes" && <VotersTab data={data} act={act} busy={busy} />}
        {tab === "votos" && <VotesTab data={data} act={act} busy={busy} />}
        {tab === "candidatos" && (
          <CandidatesTab candidates={data.candidates} act={act} adminKey={adminKey} busy={busy} />
        )}
        {tab === "premios" && <AwardsTab awards={data.awards} act={act} busy={busy} />}
        {tab === "gala" && <GalaTab data={data} act={act} adminKey={adminKey} />}
      </main>
    </div>
  );
}

type Act = (body: Record<string, unknown>) => Promise<void>;

/* ---------------- Votantes ---------------- */

const REASON_ICON: Record<Vote["content_type"], string> = {
  text: "💬",
  image: "📸",
  video: "🎬",
  link: "🔗",
  none: "🤷",
};

function VotersTab({ data, act, busy }: { data: AllData; act: Act; busy: boolean }) {
  const byVoter = useMemo(() => {
    const m = new Map<string, Vote[]>();
    for (const v of data.votes) {
      if (!v.voter_name) continue;
      m.set(v.voter_name, [...(m.get(v.voter_name) ?? []), v]);
    }
    return m;
  }, [data.votes]);

  const done = data.candidates.filter((c) => byVoter.has(c.name));
  const missing = data.candidates.filter((c) => !byVoter.has(c.name));
  // Votos con un nombre que ya no es candidato (por ejemplo, si se renombró a alguien).
  const others = [...byVoter.keys()].filter((n) => !data.candidates.some((c) => c.name === n));

  return (
    <div className="space-y-5">
      <div className="gold-border rounded-3xl p-4">
        <div className="mb-3 flex items-baseline justify-between">
          <h2 className="font-display text-2xl italic text-gold">¿Quién falta?</h2>
          <span className="text-sm text-muted">
            {done.length} de {data.candidates.length} votaron
          </span>
        </div>
        {missing.length === 0 ? (
          <p className="text-ivory/80">¡Votaron todos! 🎉</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {missing.map((c) => (
              <span key={c.id} className="flex items-center gap-2 rounded-full bg-wine/30 py-1 pr-3 pl-1 text-sm">
                <span className="h-7 w-7 overflow-hidden rounded-full">
                  <Avatar candidate={c} textClass="text-[10px]" />
                </span>
                {c.name}
              </span>
            ))}
          </div>
        )}
      </div>

      {[...done.map((c) => c.name), ...others].map((name) => (
        <VoterVotes
          key={name}
          name={name}
          votes={byVoter.get(name) ?? []}
          awards={data.awards}
          candidates={data.candidates}
          act={act}
          busy={busy}
        />
      ))}
    </div>
  );
}

function VoterVotes({
  name,
  votes,
  awards,
  candidates,
  act,
  busy,
}: {
  name: string;
  votes: Vote[];
  awards: Award[];
  candidates: Candidate[];
  act: Act;
  busy: boolean;
}) {
  const voter = candidates.find((c) => c.name === name);
  const byAward = new Map(votes.map((v) => [v.award_id, v]));
  const candName = (v: Vote) => candidates.find((c) => c.id === v.candidate_id)?.name ?? v.candidate_name ?? "?";
  const when = votes[0] ? new Date(votes[0].created_at).toLocaleString("es-AR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "";

  return (
    <section className="gold-border rounded-3xl p-4">
      <div className="mb-3 flex items-center gap-3">
        <span className="h-11 w-11 shrink-0 overflow-hidden rounded-full">
          <Avatar candidate={voter ?? { name, photo_url: null }} textClass="text-sm" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="font-semibold text-gold">{name}</div>
          <div className="text-xs text-muted">
            {votes.length} votos · {when}
          </div>
        </div>
        <button
          disabled={busy}
          onClick={() =>
            confirm(`¿Borrar los ${votes.length} votos de ${name}? Así puede volver a votar. No hay vuelta atrás.`) &&
            act({ action: "deleteVoterVotes", voterName: name })
          }
          className="min-h-11 rounded-full border border-wine px-3 text-xs font-semibold text-red-300"
        >
          Borrar sus votos
        </button>
      </div>
      <table className="w-full text-sm">
        <tbody>
          {awards.map((a) => {
            const v = byAward.get(a.id);
            return (
              <tr key={a.id} className="border-t border-gold/10">
                <td className="py-2 pr-2 text-ivory/70">
                  {a.emoji} {a.title}
                </td>
                <td className="py-2 pr-2 text-right font-semibold">
                  {v ? candName(v) : <span className="text-muted">—</span>}
                </td>
                <td className="w-6 py-2 text-right" title={v?.content_type}>
                  {v ? REASON_ICON[v.content_type] : ""}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}

/* ---------------- Votos ---------------- */

function VotesTab({ data, act, busy }: { data: AllData; act: Act; busy: boolean }) {
  const voters = useMemo(() => {
    const names = new Set(data.votes.map((v) => v.voter_name?.trim()).filter(Boolean));
    return names.size;
  }, [data.votes]);

  return (
    <div className="space-y-5">
      <p className="text-sm text-muted">
        {data.votes.length} votos en total · {voters} votantes con nombre
      </p>
      {data.awards.map((a) => (
        <AwardVotes key={a.id} award={a} data={data} act={act} busy={busy} />
      ))}
    </div>
  );
}

function AwardVotes({ award, data, act, busy }: { award: Award; data: AllData; act: Act; busy: boolean }) {
  const [open, setOpen] = useState(false);
  const result = computeAwardResult(award, data.votes, data.candidates);
  const votes = data.votes.filter((v) => v.award_id === award.id);
  const byId = new Map(data.candidates.map((c) => [c.id, c]));
  const max = result.tally[0]?.count ?? 1;
  const withContent = votes.filter((v) => v.content_type !== "none");

  return (
    <section className="gold-border rounded-3xl p-4">
      <h2 className="font-display text-2xl italic">
        {award.emoji} <span className="text-gold">{award.title}</span>
      </h2>
      <p className="mb-3 text-sm text-muted">
        {result.total} votos
        {result.isTie && " · ¡empate!"}
      </p>
      <div className="space-y-1.5">
        {result.tally.length === 0 && <p className="text-sm text-muted">Nadie votó todavía.</p>}
        {result.tally.map((t) => (
          <div key={t.candidate.id} className="flex items-center gap-2 text-sm">
            <span className="w-24 shrink-0 truncate sm:w-32">{t.candidate.name}</span>
            <div className="h-5 flex-1 overflow-hidden rounded-full bg-smoke">
              <div className="btn-gold h-full rounded-full" style={{ width: `${(t.count / max) * 100}%` }} />
            </div>
            <span className="w-6 text-right font-bold text-gold">{t.count}</span>
          </div>
        ))}
      </div>

      {withContent.length > 0 && (
        <button
          onClick={() => setOpen(!open)}
          className="mt-4 min-h-11 rounded-full border border-gold/30 px-4 text-sm font-semibold"
        >
          {open ? "Ocultar" : "Ver"} contenidos ({withContent.length})
        </button>
      )}

      {open && (
        <ul className="mt-4 grid gap-3 sm:grid-cols-2">
          {votes.map((v) => (
            <VoteItem key={v.id} vote={v} candidate={byId.get(v.candidate_id)} act={act} busy={busy} />
          ))}
        </ul>
      )}
    </section>
  );
}

function VoteItem({
  vote,
  candidate,
  act,
  busy,
}: {
  vote: Vote;
  candidate?: Candidate;
  act: Act;
  busy: boolean;
}) {
  return (
    <li
      className={`rounded-2xl border p-3 ${vote.featured ? "border-gold bg-gold/10" : "border-gold/15 bg-ink/60"}`}
    >
      <div className="mb-2 flex items-center justify-between gap-2 text-sm">
        <span>
          <b className="text-gold">{candidate?.name ?? "?"}</b>
          <span className="text-muted"> · por {vote.voter_name || "anónimo"}</span>
        </span>
      </div>
      <VotePreview vote={vote} />
      <div className="mt-3 flex gap-2">
        <button
          disabled={busy}
          onClick={() => act({ action: "setFeatured", id: vote.id, featured: !vote.featured })}
          className={`min-h-11 flex-1 rounded-full text-sm font-semibold ${
            vote.featured ? "btn-gold" : "border border-gold/30"
          }`}
        >
          {vote.featured ? "★ Destacado" : "☆ Destacar"}
        </button>
        <button
          disabled={busy}
          onClick={() => confirm("¿Borrar este voto? No hay vuelta atrás.") && act({ action: "deleteVote", id: vote.id })}
          className="min-h-11 rounded-full border border-wine px-4 text-sm font-semibold text-red-300"
        >
          Borrar
        </button>
      </div>
    </li>
  );
}

function VotePreview({ vote }: { vote: Vote }) {
  switch (vote.content_type) {
    case "text":
      return <p className="font-display text-lg italic">“{vote.text}”</p>;
    case "image":
      return (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={vote.media_url!} alt="" className="max-h-56 w-full rounded-xl object-contain bg-ink" loading="lazy" />
      );
    case "video":
      return <video src={vote.media_url!} controls playsInline preload="metadata" className="max-h-56 w-full rounded-xl bg-ink" />;
    case "link": {
      const yt = youtubeId(vote.media_url!);
      return (
        <a href={vote.media_url!} target="_blank" rel="noreferrer" className="flex items-center gap-2 break-all text-sm text-gold underline">
          {yt ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={`https://i.ytimg.com/vi/${yt}/mqdefault.jpg`} alt="" className="h-14 rounded-lg" />
          ) : null}
          {linkKind(vote.media_url!) === "other" ? prettyHost(vote.media_url!) : vote.media_url}
        </a>
      );
    }
    default:
      return <p className="text-sm text-muted">🤷 Solo porque sí</p>;
  }
}

/* ---------------- Candidatos ---------------- */

function CandidatesTab({
  candidates,
  act,
  adminKey,
  busy,
}: {
  candidates: Candidate[];
  act: Act;
  adminKey: string;
  busy: boolean;
}) {
  return (
    <div className="space-y-3">
      {candidates.map((c) => (
        <CandidateRow key={c.id} candidate={c} act={act} adminKey={adminKey} busy={busy} />
      ))}
      <button
        disabled={busy}
        onClick={() =>
          act({ action: "saveCandidate", name: "Nuevo candidato", photo_url: null, sort_order: candidates.length + 1 })
        }
        className="min-h-12 w-full rounded-2xl border border-dashed border-gold/40 font-semibold text-gold"
      >
        + Agregar candidato
      </button>
    </div>
  );
}

function CandidateRow({
  candidate,
  act,
  adminKey,
  busy,
}: {
  candidate: Candidate;
  act: Act;
  adminKey: string;
  busy: boolean;
}) {
  const [name, setName] = useState(candidate.name);
  const [order, setOrder] = useState(candidate.sort_order);
  const [photo, setPhoto] = useState(candidate.photo_url);
  const [progress, setProgress] = useState<number | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const dirty = name !== candidate.name || order !== candidate.sort_order || photo !== candidate.photo_url;

  async function onFile(file?: File) {
    if (!file) return;
    setProgress(0);
    try {
      const blob = await compressImage(file);
      const url = await uploadToR2(blob, { purpose: "candidate", adminKey, onProgress: setProgress });
      setPhoto(url);
      await act({ action: "saveCandidate", id: candidate.id, name, photo_url: url, sort_order: order });
    } catch (e) {
      alert(e instanceof Error ? e.message : "No se pudo subir");
    } finally {
      setProgress(null);
    }
  }

  return (
    <div className="gold-border flex flex-wrap items-center gap-3 rounded-2xl p-3">
      <button
        onClick={() => fileRef.current?.click()}
        className="relative h-20 w-20 shrink-0 overflow-hidden rounded-2xl"
        title="Cambiar foto"
      >
        <Avatar candidate={{ name, photo_url: photo }} textClass="text-2xl" />
        <span className="absolute inset-x-0 bottom-0 bg-ink/80 py-0.5 text-center text-[11px]">
          {progress !== null ? `${Math.round(progress * 100)}%` : "📷 Foto"}
        </span>
      </button>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          onFile(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="min-h-11 w-full rounded-xl border border-gold/25 bg-ink/70 px-3 text-ivory focus:border-gold focus:outline-none"
        />
        <label className="flex items-center gap-2 text-sm text-muted">
          Orden
          <input
            type="number"
            value={order}
            onChange={(e) => setOrder(Number(e.target.value))}
            className="min-h-10 w-20 rounded-xl border border-gold/25 bg-ink/70 px-3 text-ivory"
          />
        </label>
      </div>
      <div className="flex w-full gap-2 sm:w-auto sm:flex-col">
        <button
          disabled={!dirty || busy}
          onClick={() => act({ action: "saveCandidate", id: candidate.id, name, photo_url: photo, sort_order: order })}
          className="btn-gold min-h-11 flex-1 rounded-full px-4 text-sm font-bold"
        >
          Guardar
        </button>
        <button
          disabled={busy}
          onClick={() =>
            confirm(`¿Borrar a ${candidate.name}? Se borran también sus votos.`) &&
            act({ action: "deleteCandidate", id: candidate.id })
          }
          className="min-h-11 rounded-full border border-wine px-4 text-sm text-red-300"
        >
          Borrar
        </button>
      </div>
    </div>
  );
}

/* ---------------- Premios ---------------- */

function AwardsTab({ awards, act, busy }: { awards: Award[]; act: Act; busy: boolean }) {
  return (
    <div className="space-y-3">
      {awards.map((a) => (
        <AwardRow key={a.id} award={a} act={act} busy={busy} />
      ))}
      <button
        disabled={busy}
        onClick={() =>
          act({ action: "saveAward", title: "Nuevo premio", description: null, emoji: "🏆", sort_order: awards.length + 1 })
        }
        className="min-h-12 w-full rounded-2xl border border-dashed border-gold/40 font-semibold text-gold"
      >
        + Agregar premio
      </button>
    </div>
  );
}

function AwardRow({ award, act, busy }: { award: Award; act: Act; busy: boolean }) {
  const [f, setF] = useState({
    title: award.title,
    description: award.description ?? "",
    emoji: award.emoji ?? "",
    sort_order: award.sort_order,
  });
  const dirty =
    f.title !== award.title ||
    f.description !== (award.description ?? "") ||
    f.emoji !== (award.emoji ?? "") ||
    f.sort_order !== award.sort_order;
  const input =
    "min-h-11 rounded-xl border border-gold/25 bg-ink/70 px-3 text-ivory focus:border-gold focus:outline-none";

  return (
    <div className="gold-border grid gap-2 rounded-2xl p-3 sm:grid-cols-[4rem_1fr_5rem]">
      <input
        value={f.emoji}
        onChange={(e) => setF({ ...f, emoji: e.target.value })}
        className={`${input} text-center text-2xl`}
        aria-label="Emoji"
      />
      <input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} className={input} aria-label="Título" />
      <input
        type="number"
        value={f.sort_order}
        onChange={(e) => setF({ ...f, sort_order: Number(e.target.value) })}
        className={input}
        aria-label="Orden"
      />
      <textarea
        value={f.description}
        onChange={(e) => setF({ ...f, description: e.target.value })}
        rows={2}
        placeholder="Descripción: el chiste del premio. Se ve al votar y en la presentación de la tele."
        className={`${input} py-2 sm:col-span-3`}
      />
      <div className="flex gap-2 sm:col-span-3">
        <button
          disabled={!dirty || busy}
          onClick={() => act({ action: "saveAward", id: award.id, ...f })}
          className="btn-gold min-h-11 flex-1 rounded-full text-sm font-bold"
        >
          Guardar
        </button>
        <button
          disabled={busy}
          onClick={() =>
            confirm(`¿Borrar "${award.title}"? Se borran también sus votos.`) && act({ action: "deleteAward", id: award.id })
          }
          className="min-h-11 rounded-full border border-wine px-4 text-sm text-red-300"
        >
          Borrar
        </button>
      </div>
    </div>
  );
}

/* ---------------- Gala ---------------- */

function GalaTab({ data, act, adminKey }: { data: AllData; act: Act; adminKey: string }) {
  // Este componente solo se renderiza en el cliente (después de cargar datos).
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const { show_award_index: ai, show_step: st } = data.settings;
  const award = data.awards[ai];
  const q = `?key=${encodeURIComponent(adminKey)}`;

  return (
    <div className="space-y-4">
      <div className="gold-border rounded-3xl p-4">
        <h2 className="mb-1 font-display text-2xl italic text-gold">Estado de la gala</h2>
        <p className="text-ivory/80">
          {award ? (
            <>
              Premio {ai + 1}/{data.awards.length}: <b>{award.title}</b> · {STEP_LABELS[stepName(st)]}
            </>
          ) : (
            "Pantalla final de ganadores"
          )}
        </p>
        <button
          onClick={() => confirm("¿Volver la gala al principio?") && act({ action: "setShow", award: 0, step: 0 })}
          className="mt-3 min-h-11 rounded-full border border-gold/30 px-4 text-sm font-semibold"
        >
          ⏮ Reiniciar gala
        </button>
      </div>
      {[
        { href: `/show${q}`, title: "📺 Pantalla de la TV", desc: "Abrila en la compu conectada a la tele." },
        { href: `/control${q}`, title: "🎮 Control remoto", desc: "Abrilo en tu celu para manejar la gala." },
        { href: "/", title: "🗳️ Link para votar", desc: "Este es el que mandás al grupo." },
      ].map((l) => (
        <a key={l.href} href={l.href} target="_blank" rel="noreferrer" className="gold-border block rounded-3xl p-4">
          <div className="text-lg font-semibold text-gold">{l.title}</div>
          <div className="text-sm text-muted">{l.desc}</div>
          <div className="mt-1 break-all text-xs text-ivory/60">{origin + l.href}</div>
        </a>
      ))}
    </div>
  );
}
