import React from "react";
import { itemNames, PageHeading, Panel, Table, StatusBadge } from "./Ui.jsx";

export function RecordsPage({ requests, equipment, onExport }) {
  return (
    <>
      <PageHeading
        title="Records & reports"
        copy="Review borrowing records and export a CSV snapshot."
        action={
          <button className="primary-btn" onClick={onExport}>
            ↓ Export CSV
          </button>
        }
      />
      <Panel title="All borrowing records">
        <Table
          headers={[
            "Request",
            "Borrower",
            "Equipment",
            "Submitted",
            "Due",
            "Status",
          ]}
        >
          {requests.map((r) => (
            <tr key={r.id}>
              <td>{r.id}</td>
              <td>
                {r.requester} · {r.requesterRole}
              </td>
              <td>{itemNames(r, equipment)}</td>
              <td>
                {r.submittedAt
                  ? new Date(r.submittedAt).toLocaleDateString()
                  : "—"}
              </td>
              <td>{r.dueDate || "—"}</td>
              <td>
                <StatusBadge>{r.status}</StatusBadge>
              </td>
            </tr>
          ))}
        </Table>
      </Panel>
    </>
  );
}

export function ConditionsPage({ logs, incidents, onIncident }) {
  return (
    <>
      <PageHeading
        title="Condition & incidents"
        copy="Track equipment condition changes and incident reports."
        action={
          <button className="primary-btn" onClick={onIncident}>
            ＋ Report incident
          </button>
        }
      />
      <div className="dashboard-grid">
        <Panel title="Condition log">
          <Table
            headers={["Equipment", "Condition", "Note", "Updated by", "Date"]}
          >
            {logs.map((x) => (
              <tr key={x.id}>
                <td>{x.equipment || x.equipment_name}</td>
                <td>
                  <StatusBadge>{x.condition}</StatusBadge>
                </td>
                <td>{x.note}</td>
                <td>{x.updatedBy || "—"}</td>
                <td>
                  {x.timestamp
                    ? new Date(x.timestamp).toLocaleDateString()
                    : "—"}
                </td>
              </tr>
            ))}
          </Table>
        </Panel>
        <Panel title="Incident reports">
          <Table
            headers={["Type", "Equipment", "Reported by", "Notes", "Date"]}
          >
            {incidents.map((x) => (
              <tr key={x.id}>
                <td>{x.type}</td>
                <td>{x.equipment}</td>
                <td>{x.requester}</td>
                <td>{x.note}</td>
                <td>{x.when ? new Date(x.when).toLocaleDateString() : "—"}</td>
              </tr>
            ))}
          </Table>
        </Panel>
      </div>
    </>
  );
}
