import React from "react";

export const dateFmt = (v) =>
  v
    ? new Intl.DateTimeFormat("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      }).format(new Date(v))
    : "—";
export const timeFmt = (v) =>
  v
    ? new Intl.DateTimeFormat("en-US", {
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
      }).format(new Date(v))
    : "—";
export const availability = (e) =>
  e.available <= 0
    ? "Unavailable"
    : e.available <= Math.ceil(e.total * 0.35)
      ? "Limited"
      : "Available";
export const itemNames = (r, equipment) =>
  (r.items || [])
    .map(
      (i) =>
        `${equipment.find((e) => e.id === i.equipmentId)?.name || "Equipment"} × ${i.quantity}`,
    )
    .join(", ");

export function StatusBadge({ children }) {
  return (
    <span
      className={`badge ${String(children || "")
        .toLowerCase()
        .replaceAll(" ", "-")}`}
    >
      {children}
    </span>
  );
}
export function PageHeading({
  eyebrow = "LabTrack workspace",
  title,
  copy,
  action,
}) {
  return (
    <div className="page-heading">
      <div>
        <p
          className="eyebrow"
          style={{ color: "var(--teal)", marginBottom: 10 }}
        >
          {eyebrow}
        </p>
        <h1>{title}</h1>
        <p>{copy}</p>
      </div>
      {action && <div className="page-heading-actions">{action}</div>}
    </div>
  );
}
export function Stat({ label, value, note, icon = "□", variant = "" }) {
  return (
    <div className={`stat-card ${variant}`}>
      <div className="stat-top">
        <span className="stat-label">{label}</span>
        <span className="stat-icon">{icon}</span>
      </div>
      <div className="stat-number">{value}</div>
      <div className="stat-note">{note}</div>
    </div>
  );
}
export function Empty({ title, copy, action }) {
  return (
    <div className="empty-state">
      <div className="empty-symbol">◌</div>
      <h3>{title}</h3>
      <p>{copy}</p>
      {action}
    </div>
  );
}
export function Panel({ title, copy, action, children }) {
  return (
    <section className="panel">
      <div className="panel-head">
        <div>
          <h2>{title}</h2>
          {copy && <p>{copy}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}
export function Table({ headers, children }) {
  return (
    <div className="data-table-wrap">
      <table className="data-table">
        <thead>
          <tr>
            {headers.map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}
export function RequestTable({ requests, equipment, onOpen }) {
  return requests.length ? (
    <Table headers={["Request", "Submitted", "Due", "Status"]}>
      {requests.map((r) => (
        <tr key={r.id} onClick={() => onOpen(r)} className="clickable-row">
          <td>
            <span className="table-primary">{r.id}</span>
            <span className="table-secondary">{itemNames(r, equipment)}</span>
          </td>
          <td>{dateFmt(r.submittedAt)}</td>
          <td>{dateFmt(r.dueDate)}</td>
          <td>
            <StatusBadge>{r.status}</StatusBadge>
          </td>
        </tr>
      ))}
    </Table>
  ) : (
    <Empty
      title="No requests yet"
      copy="Your equipment requests will appear here."
    />
  );
}

export function Field({ label, children, full = false }) {
  return (
    <div className={`field ${full ? "full-width" : ""}`}>
      <label className="field-label">{label}</label>
      {children}
    </div>
  );
}
