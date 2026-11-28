import { Logo } from "./Logo";
import type { BackendState } from "../api/client";
import type { TerritoryType } from "../api/types";
import type { Route } from "../lib/router";

export type ToolTab = "calendario" | "simulacion";

export interface NavContext {
  department: string | null;
  territoryName: string;
  territoryType: TerritoryType;
  dateLabel: string;
  dateIso: string;
}

interface Props {
  route: Route;
  onRoute: (r: Route) => void;
  /** Pestañas de la herramienta. Solo en la página del mapa. */
  tab?: ToolTab;
  onTab?: (t: ToolTab) => void;
  backend?: BackendState;
  navContext?: NavContext | null;
  onStartTour?: () => void;
}

const STATE: Record<BackendState, { dot: string; text: string; title: string }> = {
  checking: { dot: "dot", text: "Checking", title: "Checking whether the backend responds" },
  online: { dot: "dot dot--live", text: "Connected", title: "Data comes from /api/v1" },
  offline: {
    dot: "dot dot--fixture",
    text: "Sample data",
    title: "The backend is not responding: the interface is using its sample dataset",
  },
};

export function SiteNav({ route, onRoute, tab, onTab, backend, navContext, onStartTour }: Props) {
  const s = backend ? STATE[backend] : null;
  const dept = navContext?.department?.trim() || null;
  const territory = navContext?.territoryName?.trim() || "";
  const showTerritory =
    Boolean(territory) && (!dept || territory.toLowerCase() !== dept.toLowerCase());
  const placeTitle = [
    dept ? `Department: ${dept}` : null,
    territory ? `${navContext?.territoryType === "hydro_unit" ? "Basin" : "Province"}: ${territory}` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <header className={`hdr${route !== "mapa" ? " hdr--over" : ""}`}>
      <button className="brand" onClick={() => onRoute("inicio")} title="Go to home">
        {/* Blanco: las pantallas comparten cabecera oscura, y la marca
            monocroma se lee mejor sobre negro que cualquier versión con
            color. `tone="dark"` queda disponible para fondos claros.
            `compact={false}`: en la cabecera va la marca completa (globo
            con meridianos, doble órbita y satélite) propuesta por el
            equipo, no la versión reducida de abajo de 44px. */}
        <Logo size={36} tone="light" compact={false} animate />
        <span className="brand__text">
          <span className="brand__name">McHanaq</span>
          <span className="brand__tag">Thermal activity</span>
        </span>
      </button>

      <nav className="hdr__nav" aria-label="Site sections">
        <button className="tab" aria-selected={route === "inicio"} onClick={() => onRoute("inicio")}>
          Home
        </button>
        <button className="tab" aria-selected={route === "mapa"} onClick={() => onRoute("mapa")}>
          Map
        </button>
        <button className="tab" aria-selected={route === "geobot"} onClick={() => onRoute("geobot")}>
          GeoBot Áncash
        </button>
        <button
          className="tab"
          aria-selected={route === "tecnologia"}
          onClick={() => onRoute("tecnologia")}
        >
          Technology
        </button>
        <button
          className="tab"
          aria-selected={route === "convenciones"}
          onClick={() => onRoute("convenciones")}
        >
          Regulatory framework
        </button>
      </nav>

      {route === "mapa" && tab && onTab && (
        <>
          <span className="hdr__sep" aria-hidden="true" />
          <nav className="hdr__nav" role="tablist" aria-label="Tool views">
            <button
              role="tab"
              className="tab tab--sub"
              aria-selected={tab === "calendario"}
              onClick={() => onTab("calendario")}
            >
              Calendar
            </button>
            <button
              role="tab"
              className="tab tab--sub"
              aria-selected={tab === "simulacion"}
              onClick={() => onTab("simulacion")}
              data-tour="tab-simulacion"
            >
              Simulation
            </button>
          </nav>
        </>
      )}

      <div className="hdr__spacer" />

      {route === "mapa" && navContext && (
        <div
          className="hdr__ctx"
          aria-label="Selected department, region and date"
          title={`${placeTitle} · Date: ${navContext.dateIso}`}
        >
          <span className="hdr__ctx-loc">
            <strong className="hdr__ctx-dept">{dept ?? territory}</strong>
            {dept && showTerritory && (
              <span className="hdr__ctx-sub">· {territory}</span>
            )}
          </span>
          <span className="hdr__ctx-sep" aria-hidden="true" />
          <span className="hdr__ctx-date">
            <time dateTime={navContext.dateIso}>{navContext.dateLabel}</time>
          </span>
        </div>
      )}

      {route === "mapa" && (
        <div className="hdr__right">
          {onStartTour && (
            <button
              type="button"
              className="btn hdr__tour-btn"
              onClick={onStartTour}
              title="Open the tool's interactive visual guide"
            >
              ? Guide
            </button>
          )}
          {s && (
            <div className="hdr__conn" title={s.title}>
              <i className={s.dot} />
              <span>{s.text}</span>
            </div>
          )}
        </div>
      )}
    </header>
  );
}
