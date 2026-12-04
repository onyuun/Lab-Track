import React from "react";

const requesterNav = [
  ["dashboard", "Dashboard", "⌂"],
  ["class-archive", "My class & group", "♙"],
  ["catalog", "Equipment catalog", "□"],
  ["presets", "Material presets", "▤"],
  ["request", "New request", "↗"],
  ["requests", "My requests", "◷"],
  ["history", "My history", "↻"],
  ["notifications", "Notifications", "◌"],
];
const staffNav = [
  ["staff-dashboard", "Overview", "⌂"],
  ["duty-queue", "Live Duty Queue", "ϟ"],
  ["class-archive", "Classes & sections", "♙"],
  ["roster", "Class roster", "☷"],
  ["queue", "Request queue", "◷"],
  ["presets", "Material presets", "▤"],
  ["equipment", "Equipment", "□"],
  ["processing", "Release & return", "↩"],
  ["overdue", "Overdue monitor", "!"],
  ["records", "Records & reports", "◈"],
  ["conditions", "Condition log", "≡"],
];
const names = {
  dashboard: "Dashboard",
  catalog: "Equipment catalog",
  request: "New request",
  requests: "My requests",
  history: "My history",
  notifications: "Notifications",
  "class-archive": "Classes & sections",
  presets: "Material presets",
  "staff-dashboard": "Staff dashboard",
  queue: "Request queue",
  "duty-queue": "Live Duty Queue",
  equipment: "Equipment management",
  processing: "Release & return",
  overdue: "Overdue monitor",
  records: "Records & reports",
  conditions: "Condition & incidents",
  "admin-approvals": "Role approvals",
  roster: "Class roster",
};
function Brand() {
  return (
    <div className="brand-lockup">
      <div className="brand-mark">LT</div>
      <div className="brand-name">
        Lab<span>Track</span>
      </div>
    </div>
  );
}
function NavButton({ item, page, navigate, compact = false }) {
  const [key, label, symbol] = item;
  return (
    <button
      type="button"
      className={`${compact ? "mobile-dock-item" : "nav-item"} ${page === key ? "active" : ""}`}
      onClick={() => navigate(key)}
    >
      <span className={compact ? "" : "nav-icon"}>{symbol}</span>
      {compact ? <small>{label}</small> : label}
    </button>
  );
}
export default function AppShell({
  user,
  page,
  navigate,
  onLogout,
  sidebarOpen,
  setSidebarOpen,
  unread,
  children,
}) {
  const staff = ["faculty", "laboratory personnel", "staff", "admin"].includes(
    String(user?.role || "").toLowerCase(),
  );
  const nav = staff ? staffNav : requesterNav;
  const admin = String(user?.role).toLowerCase() === "admin";
  const mobile = staff
    ? admin
      ? [
          ["staff-dashboard", "Overview", "⌂"],
          ["admin-approvals", "Approvals", "♙"],
          ["duty-queue", "Duty", "ϟ"],
          ["equipment", "Equipment", "□"],
          ["conditions", "Log", "≡"],
        ]
      : [
          ["staff-dashboard", "Overview", "⌂"],
          ["duty-queue", "Duty", "ϟ"],
          ["class-archive", "Classes", "♙"],
          ["roster", "Roster", "☷"],
          ["equipment", "Equipment", "□"],
          ["conditions", "Log", "≡"],
        ]
    : [
        ["dashboard", "Home", "⌂"],
        ["class-archive", "Class", "♙"],
        ["request", "Request", "↗"],
        ["requests", "Requests", "◷"],
        ["notifications", "Alerts", "◌"],
      ];
  return (
    <>
      <div className="app-shell">
        <aside className={`sidebar ${sidebarOpen ? "open" : ""}`}>
          <Brand />
          <p className="workspace-label">
            {staff ? "Operations workspace" : "Requester workspace"}
          </p>
          <nav className="nav-list">
            {nav.map((x) => (
              <NavButton key={x[0]} item={x} page={page} navigate={navigate} />
            ))}
            {admin && (
              <>
                <div className="nav-separator" />
                <NavButton
                  item={["admin-approvals", "Role approvals", "♙"]}
                  page={page}
                  navigate={navigate}
                />
              </>
            )}
          </nav>
          <div className="sidebar-foot">
            <div className="profile-mini">
              <div className="avatar">
                {(user?.name || "?")
                  .split(" ")
                  .map((s) => s[0])
                  .slice(0, 2)
                  .join("")
                  .toUpperCase()}
              </div>
              <div>
                <div className="profile-name">{user?.name}</div>
                <div className="profile-role">{user?.role}</div>
              </div>
              <button
                className="logout-mini"
                onClick={onLogout}
                title="Sign out"
              >
                ↪
              </button>
            </div>
          </div>
        </aside>
        <div className="main-column">
          <header className="topbar">
            <button
              className="mobile-menu"
              onClick={() => setSidebarOpen(!sidebarOpen)}
            >
              ☰
            </button>
            <div className="breadcrumb">
              LabTrack{" "}
              <span style={{ color: "var(--muted-2)", padding: "0 8px" }}>
                /
              </span>
              <strong>{names[page] || "Dashboard"}</strong>
            </div>
            <div className="topbar-actions">
              <button
                className="top-icon-btn"
                onClick={() => navigate("notifications")}
                title="Notifications"
              >
                ◌{unread > 0 && <span className="unread-dot" />}
              </button>
              <div className="top-user">
                <div className="avatar">
                  {(user?.name || "?")
                    .split(" ")
                    .map((s) => s[0])
                    .slice(0, 2)
                    .join("")
                    .toUpperCase()}
                </div>
                <div className="profile-copy">
                  <div className="profile-name">{user?.name}</div>
                  <div className="profile-role">{user?.role}</div>
                </div>
              </div>
            </div>
          </header>
          <main className={`content page-${page}`}>{children}</main>
        </div>
      </div>
      <nav className="mobile-dock" aria-label="Mobile navigation">
        {mobile.map((x) => (
          <NavButton
            compact
            key={x[0]}
            item={x}
            page={page}
            navigate={navigate}
          />
        ))}
      </nav>
    </>
  );
}
export function ToastStack({ toasts }) {
  return (
    <div className="toast-stack" aria-live="polite">
      {toasts.map((t) => (
        <div className="toast" key={t.id}>
          <span className="toast-mark">✓</span>
          <div>
            <strong>{t.title}</strong>
            <small>{t.message}</small>
          </div>
        </div>
      ))}
    </div>
  );
}
