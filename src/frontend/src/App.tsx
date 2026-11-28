import { Logo } from "./components/Logo";
import { GeoBotAncash } from "./pages/GeoBotAncash";

export default function App() {
  return (
    <div className="app app--geobot">
      <header className="hdr">
        <div className="brand" style={{ cursor: "default" }}>
          <Logo size={36} tone="light" compact={false} animate />
          <span className="brand__text">
            <span className="brand__name">GeoBot Áncash</span>
            <span className="brand__tag">Susceptibilidad a botaderos · GA144 FIA-UNI</span>
          </span>
        </div>

        <div className="hdr__spacer" />

        <div className="hdr__right" style={{ fontSize: 11, color: "var(--fg-dim)" }}>
          <span>EPSG:32718 · Random Forest (100 árboles · 17 variables)</span>
        </div>
      </header>

      <GeoBotAncash />
    </div>
  );
}
