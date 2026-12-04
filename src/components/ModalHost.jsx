import React, { useState } from "react";

export default function ModalHost({
  modal,
  equipment,
  requester,
  groups = [],
  requests = [],
  classes = [],
  onClose,
  onRequestItem,
  onReject,
  onReturn,
  onIncident,
}) {
  const r = modal.item;
  const [busy, setBusy] = useState(false);
  const title = {
    request: `Request ${r?.id}`,
    equipment: "Equipment details",
    reject: "Reject request",
    return: "Process return",
    incident: "Report an incident",
  }[modal.type];
  const submit = async (e, cb) => {
    e.preventDefault();
    setBusy(true);
    try {
      await cb(Object.fromEntries(new FormData(e.currentTarget)));
    } finally {
      setBusy(false);
    }
  };
  const activeRequests = requests.filter((item) =>
    ["Pending", "Approved", "Released", "Overdue"].includes(item.status),
  );
  const facultyIds = [
    ...new Set(classes.map((item) => item.faculty_id).filter(Boolean)),
  ];
  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section className="modal modal-wide" role="dialog" aria-modal="true">
        <header className="modal-head">
          <div>
            <h2>{title}</h2>
            <p>{r?.id || "LabTrack workspace"}</p>
          </div>
          <button className="modal-close" onClick={onClose}>
            ×
          </button>
        </header>
        <div className="modal-body">
          {modal.type === "equipment" && (
            <>
              <h3>{r.name}</h3>
              <p>{r.description}</p>
              <p>
                {r.category} · {r.location}
              </p>
              <p>
                {r.available} of {r.total} units available · {r.condition}
              </p>
              {requester && r.available > 0 && (
                <button
                  className="primary-btn"
                  onClick={() => onRequestItem(r)}
                >
                  Request this item →
                </button>
              )}
            </>
          )}
          {modal.type === "request" && (
            <>
              <h3>{r.purpose}</h3>
              <p>
                {r.requester} · {r.requesterRole}
              </p>
              <p>
                Items: {" "}
                {(r.items || [])
                  .map(
                    (i) =>
                      `${equipment.find((x) => x.id === i.equipmentId)?.name || "Equipment"} × ${i.quantity}`,
                  )
                  .join(", ")}
              </p>
              <p>
                Borrow {r.borrowDate} · Due {r.dueDate} ·{" "}
                <strong>{r.status}</strong>
              </p>
              {r.rejectionReason && <p>{r.rejectionReason}</p>}
            </>
          )}
          {modal.type === "reject" && (
            <form onSubmit={(e) => submit(e, (d) => onReject(r, d.reason))}>
              <label className="field-label">
                Reason
                <textarea name="reason" required />
              </label>
              <div className="form-actions">
                <button type="button" className="secondary-btn" onClick={onClose}>
                  Cancel
                </button>
                <button className="danger-btn" disabled={busy}>
                  Reject request
                </button>
              </div>
            </form>
          )}
          {modal.type === "return" && (
            <form className="form-grid" onSubmit={(e) => submit(e, (d) => onReturn(r, d))}>
              <label className="field-label">
                Return date
                <input name="returnedAt" type="date" defaultValue={new Date().toISOString().slice(0, 10)} required />
              </label>
              <label className="field-label">
                Condition
                <select name="condition">
                  <option>Good</option>
                  <option>Fair</option>
                  <option>Needs Repair</option>
                  <option>Damaged</option>
                </select>
              </label>
              <label className="field-label full-width">
                Check-in note
                <textarea name="note" />
              </label>
              <button className="primary-btn" disabled={busy}>Complete return</button>
            </form>
          )}
          {modal.type === "incident" && (
            <form className="form-grid" onSubmit={(e) => submit(e, onIncident)}>
              <label className="field-label">
                Equipment
                <select name="equipment">
                  {equipment.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                </select>
              </label>
              <label className="field-label">
                Incident type
                <select name="type"><option>Damaged</option><option>Missing</option></select>
              </label>
              <label className="field-label full-width">
                Group to freeze (optional)
                <select name="targetGroup" defaultValue="">
                  <option value="">Save as ordinary incident</option>
                  {groups.map((group) => <option key={group.id} value={group.id}>{group.group_name || group.group_code || group.id}</option>)}
                </select>
              </label>
              <label className="field-label full-width">
                Related request (required for escalation)
                <select name="targetRequest" defaultValue="">
                  <option value="">No related request</option>
                  {activeRequests.map((request) => <option key={request.id} value={request.id}>{request.id} · {request.purpose}</option>)}
                </select>
              </label>
              <label className="field-label full-width">
                Faculty to notify (required for escalation)
                <select name="targetFaculty" defaultValue="">
                  <option value="">No Faculty notification</option>
                  {facultyIds.map((id) => <option key={id} value={id}>{id}</option>)}
                </select>
              </label>
              <label className="field-label full-width">
                Notes
                <textarea name="note" required />
              </label>
              <button className="danger-btn" disabled={busy}>Save incident report</button>
            </form>
          )}
        </div>
      </section>
    </div>
  );
}
