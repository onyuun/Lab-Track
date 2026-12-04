import React from "react";
import {
  itemNames,
  StatusBadge,
  PageHeading,
  Stat,
  Panel,
  Table,
  RequestTable,
} from "./Ui.jsx";

export function StaffDashboard({ requests, equipment, navigate }) {
  const pending = requests.filter((r) => r.status === "Pending").length;
  const overdue = requests.filter((r) => r.status === "Overdue").length;
  return (
    <>
      <PageHeading
        title="Staff dashboard"
        copy="An operational overview of equipment and borrowing."
      />
      <div className="stats-grid">
        <Stat
          label="Pending requests"
          value={pending}
          note="Awaiting review"
          icon="◷"
          variant="amber"
        />
        <Stat
          label="Overdue"
          value={overdue}
          note="Require follow-up"
          icon="!"
          variant="amber"
        />
        <Stat
          label="Equipment records"
          value={equipment.length}
          note="Active inventory"
          icon="□"
        />
        <Stat
          label="Open requests"
          value={
            requests.filter(
              (r) => !["Returned", "Rejected", "Cancelled"].includes(r.status),
            ).length
          }
          note="Across all requesters"
          icon="↗"
        />
      </div>
      <div className="dashboard-grid">
        <Panel
          title="Request queue"
          action={
            <button className="section-link" onClick={() => navigate("queue")}>
              Open queue →
            </button>
          }
        >
          <div className="panel-body">
            <RequestTable
              requests={requests.slice(0, 5)}
              equipment={equipment}
              onOpen={() => navigate("queue")}
            />
          </div>
        </Panel>
        <Panel
          title="Inventory"
          action={
            <button
              className="section-link"
              onClick={() => navigate("equipment")}
            >
              Manage →
            </button>
          }
        >
          <div className="panel-body">
            {equipment.slice(0, 5).map((item) => (
              <p key={item.id}>
                {item.name} · {item.available}/{item.total} available
              </p>
            ))}
          </div>
        </Panel>
      </div>
    </>
  );
}

export function QueuePage({
  requests,
  equipment,
  onApprove,
  onReject,
  onOpen,
}) {
  const pending = requests.filter((r) => r.status === "Pending");
  return (
    <>
      <PageHeading
        title="Request queue"
        copy="Review incoming borrowing requests."
      />
      <Panel
        title="Pending requests"
        copy={`${pending.length} awaiting review`}
      >
        <Table headers={["Request", "Borrower", "Due", "Actions"]}>
          {pending.map((r) => (
            <tr key={r.id}>
              <td>
                <button className="table-primary" onClick={() => onOpen(r)}>
                  {r.id}
                </button>
                <span className="table-secondary">
                  {itemNames(r, equipment)}
                </span>
              </td>
              <td>
                {r.requester} · {r.requesterRole}
              </td>
              <td>{r.dueDate}</td>
              <td>
                <div className="approval-actions">
                  <button className="primary-btn" onClick={() => onApprove(r)}>
                    Approve
                  </button>
                  <button className="danger-btn" onClick={() => onReject(r)}>
                    Reject
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </Table>
      </Panel>
    </>
  );
}
