import fullLogoSrc from "../assets/brand/retrivium-logo.png";

function Footer() {
  return (
    <footer style={{
      borderTop: "1px solid var(--border)",
      padding: "32px 24px",
    }}>
      <div style={{
        maxWidth: "1280px",
        margin: "0 auto",
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        flexWrap: "wrap",
        gap: "16px",
      }}>

        {/* Brand */}
        <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
          <img
            src={fullLogoSrc}
            alt="Retrivium — Find, Report, Reclaim"
            style={{ width: "48px", height: "48px", objectFit: "contain" }}
          />
          <div>
            <p style={{ fontFamily: "var(--font-body)", fontSize: "12px", color: "var(--text-muted)" }}>
              Intelligent Campus Recovery Network
            </p>
          </div>
        </div>

        {/* Center tag */}
        <div style={{
          display: "flex", alignItems: "center", gap: "6px",
          fontFamily: "var(--font-mono)",
          fontSize: "11px", color: "var(--text-muted)",
          letterSpacing: "0.06em",
        }}>
          <span style={{
            width: "5px", height: "5px", borderRadius: "50%",
            background: "var(--cyan)", opacity: 0.6,
          }} />
          <span>2026 RETRIVIUM. All rights reserved.</span>
          <span style={{
            width: "5px", height: "5px", borderRadius: "50%",
            background: "var(--cyan)", opacity: 0.6,
          }} />
        </div>

        {/* Built with */}
        <p style={{
          fontFamily: "var(--font-mono)",
          fontSize: "11px", color: "var(--text-muted)",
          letterSpacing: "0.04em",
        }}>
          Built with React + Vite
        </p>
      </div>
    </footer>
  );
}

export default Footer;
