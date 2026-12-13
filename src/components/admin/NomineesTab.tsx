"use client";

import { useState } from "react";
import type { AllData, Award, Candidate, Nomination } from "@/lib/types";
import { nominationsOf } from "@/lib/results";
import { adminCall } from "@/lib/adminApi";
import { compressImage, detectType, uploadToR2 } from "@/lib/upload";

interface Props {
  data: AllData;
  act: (body: Record<string, unknown>) => Promise<void>;
  reload: () => Promise<void>;
  adminKey: string;
  busy: boolean;
}

/** Los videos y stickers que compiten en los premios con nominados, y de quién es cada uno. */
export function NomineesTab({ data, ...rest }: Props) {
  const awards = data.awards.filter((a) => a.nominated);
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted">
        Subí cada video o sticker y elegí de quién es. Al votar, cada uno elige el que más le gustó y el voto suma para
        esa persona. Los stickers de WhatsApp se suben tal cual, también los animados. Un premio sin nominados no aparece en la votación.
      </p>
      {awards.length === 0 && (
        <p className="text-muted">
          Ningún premio usa nominados. Se activa en Premios, en &quot;Al votar se pide&quot;.
        </p>
      )}
      {awards.map((a) => (
        <AwardNominees key={a.id} award={a} nominations={nominationsOf(a.id, data.nominations)} data={data} {...rest} />
      ))}
    </div>
  );
}

function AwardNominees({
  award,
  nominations,
  data,
  act,
  reload,
  adminKey,
  busy,
}: Props & { award: Award; nominations: Nomination[] }) {
  const [owner, setOwner] = useState("");
  const [status, setStatus] = useState<string | null>(null);
  const locked = busy || status != null;
  const ownerName = data.candidates.find((c) => c.id === owner)?.name;

  async function onFiles(files: File[]) {
    if (files.length === 0 || !owner) return;
    let order = Math.max(-1, ...nominations.map((n) => n.sort_order)) + 1;
    const failed: string[] = [];
    for (const [i, file] of files.entries()) {
      const step = files.length > 1 ? `${i + 1} de ${files.length}` : "";
      setStatus(`Subiendo ${step}…`);
      try {
        const type = await detectType(file);
        const video = type.startsWith("video/");
        // Los stickers (WebP) van sin tocar: así no pierden la animación ni la transparencia.
        const keep = video || type === "image/webp";
        const typed = file.type === type ? file : new File([file], file.name, { type });
        const blob = keep ? typed : await compressImage(typed);
        if (/hei[cf]/i.test(blob.type)) throw new Error("es HEIC y este navegador no lo abre; pasala a JPG");
        const url = await uploadToR2(blob, {
          purpose: "nominee",
          adminKey,
          onProgress: (p) => setStatus(`Subiendo ${step} ${Math.round(p * 100)}%`),
        });
        await adminCall(adminKey, {
          action: "addNomination",
          award_id: award.id,
          candidate_id: owner,
          media_type: video ? "video" : "image",
          media_url: url,
          sort_order: order++,
        });
      } catch (e) {
        failed.push(`${file.name}: ${e instanceof Error ? e.message : "no se pudo subir"}`);
      }
    }
    await reload();
    setStatus(null);
    if (failed.length > 0) alert(`No se subieron:\n\n${failed.join("\n")}`);
    else setOwner("");
  }

  function move(from: number, to: number) {
    const ids = nominations.map((n) => n.id);
    ids.splice(to, 0, ...ids.splice(from, 1));
    return act({ action: "orderNominations", ids });
  }

  function remove(n: Nomination) {
    const votes =
      data.votes.filter((v) => v.nomination_id === n.id).length +
      data.runoffVotes.filter((v) => v.nomination_id === n.id).length;
    const warn = votes > 0 ? `\n\nOjo: se borran también los ${votes} votos que tiene.` : "";
    if (confirm(`¿Sacar este nominado?${warn}`)) act({ action: "deleteNomination", id: n.id });
  }

  return (
    <section className="gold-border rounded-3xl p-4">
      <h2 className="mb-3 flex items-baseline justify-between gap-2 font-display text-2xl italic">
        <span>
          {award.emoji} <span className="text-gold">{award.title}</span>
        </span>
        <span className="font-sans text-sm text-muted not-italic">
          {nominations.length === 1 ? "1 nominado" : `${nominations.length} nominados`}
        </span>
      </h2>

      <div className="mb-4 flex flex-wrap gap-2">
        <OwnerSelect
          candidates={data.candidates}
          value={owner}
          onChange={setOwner}
          disabled={locked}
          placeholder="¿De quién es?"
          className="flex-1"
        />
        <label
          className={`btn-gold flex min-h-11 cursor-pointer items-center justify-center rounded-full px-5 text-sm font-bold ${
            locked || !owner ? "pointer-events-none opacity-50" : ""
          }`}
        >
          {status ?? (ownerName ? `+ Subir de ${ownerName}` : "+ Subir")}
          <input
            type="file"
            accept="image/*,video/*,.webp,.was"
            multiple
            disabled={locked || !owner}
            className="sr-only"
            onChange={(e) => {
              const files = [...(e.target.files ?? [])];
              e.target.value = "";
              void onFiles(files);
            }}
          />
        </label>
      </div>

      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {nominations.map((n, i) => (
          <li key={n.id} className="overflow-hidden rounded-2xl border border-gold/15 bg-ink/60">
            <div className="relative aspect-square">
              {n.media_type === "video" ? (
                <video
                  src={`${n.media_url}#t=0.1`}
                  controls
                  playsInline
                  preload="metadata"
                  className="h-full w-full bg-black object-contain"
                />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={n.media_url} alt="" loading="lazy" className="h-full w-full object-contain p-2" />
              )}
              <span className="absolute top-2 left-2 rounded-full bg-ink/80 px-2 py-0.5 text-xs font-bold text-ivory">
                #{i + 1}
              </span>
            </div>
            <div className="p-2 pb-0">
              <OwnerSelect
                candidates={data.candidates}
                value={n.candidate_id}
                onChange={(id) => act({ action: "setNominationOwner", id: n.id, candidate_id: id })}
                disabled={locked}
                className="w-full"
              />
            </div>
            <div className="flex">
              <button
                aria-label="Mover antes"
                disabled={locked || i === 0}
                onClick={() => move(i, i - 1)}
                className="min-h-11 flex-1 disabled:opacity-25"
              >
                ←
              </button>
              <button
                aria-label="Sacar nominado"
                disabled={locked}
                onClick={() => remove(n)}
                className="min-h-11 flex-1 text-red-300 disabled:opacity-25"
              >
                ✕
              </button>
              <button
                aria-label="Mover después"
                disabled={locked || i === nominations.length - 1}
                onClick={() => move(i, i + 1)}
                className="min-h-11 flex-1 disabled:opacity-25"
              >
                →
              </button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

function OwnerSelect({
  candidates,
  value,
  onChange,
  disabled,
  placeholder,
  className = "",
}: {
  candidates: Candidate[];
  value: string;
  onChange: (id: string) => void;
  disabled: boolean;
  placeholder?: string;
  className?: string;
}) {
  return (
    <select
      aria-label="De quién es"
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value)}
      className={`min-h-11 rounded-xl border border-gold/25 bg-ink px-3 text-sm text-ivory focus:border-gold focus:outline-none ${className}`}
    >
      {placeholder && <option value="">{placeholder}</option>}
      {candidates.map((c) => (
        <option key={c.id} value={c.id}>
          {c.name}
        </option>
      ))}
    </select>
  );
}
