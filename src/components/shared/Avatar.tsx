import type { Candidate } from "@/lib/types";

function initials(name: string) {
  return name
    .replace(/^(el|la|los|las)\s+/i, "")
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

interface Props {
  candidate: Pick<Candidate, "name" | "photo_url">;
  className?: string;
  /** Tamaño de las iniciales, ej. "text-3xl" o "text-[8vh]". */
  textClass?: string;
}

/** Foto del candidato, o iniciales doradas si no tiene. Ocupa el contenedor. */
export function Avatar({ candidate, className = "", textClass = "text-3xl" }: Props) {
  if (candidate.photo_url) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={candidate.photo_url}
        alt={candidate.name}
        className={`h-full w-full object-cover ${className}`}
        draggable={false}
      />
    );
  }
  return (
    <div
      className={`flex h-full w-full items-center justify-center bg-[radial-gradient(circle_at_30%_25%,#3a2d18,#15110c_70%)] ${className}`}
      aria-label={candidate.name}
    >
      <span className={`font-display italic text-gold ${textClass}`}>{initials(candidate.name)}</span>
    </div>
  );
}
