import React from "react";
import {
  itemNames,
  StatusBadge,
  PageHeading,
  Stat,
  Empty,
  Panel,
  RequestTable,
} from "./Ui.jsx";

export function RequesterDashboard({
  requests,
  equipment,
  notifications,
  currentUser,
  navigate,
  onOpen,
}) {
  const active = requests.filter((r) =>
    ["Released", "Overdue"].includes(r.status),
  );
  const pending = requests.filter((r) => r.status === "Pending").length;
  const overdue = requests.filter((r) => r.status === "Overdue").length;
  return (
    <>
      <PageHeading
        title={`Good morning, ${(currentUser?.name || "there").split(" ")[0]}.`}
        copy="Here’s what needs your attention in the lab today."
        action={
          <button className="primary-btn" onClick={() => navigate("request")}>
            ＋ New borrowing request
          </button>
        }
      />
      {overdue > 0 && (
        <div className="alert-banner">
          <div className="alert-mark">!</div>
          <div>
            <strong>
              You have {overdue} overdue borrowing{overdue > 1 ? "s" : ""}.
            </strong>
            <p>Return equipment or contact the lab team.</p>
          </div>
          <button className="section-link" onClick={() => navigate("history")}>
            View borrowing →
          </button>
        </div>
      )}
      <div className="stats-grid">
        <Stat
          label="Active borrowings"
          value={active.length}
          note="Currently checked out"
          icon="□"
        />
        <Stat
          label="Pending requests"
          value={pending}
          note="Awaiting staff review"
          icon="◷"
          variant="amber"
        />
        <Stat
          label="Due soon"
          value={active[0]?.dueDate || "—"}
          note="Next expected return"
          icon="▢"
          variant="violet"
        />
        <Stat
          label="Available to borrow"
          value={equipment.filter((e) => e.available > 0).length}
          note="Across the catalog"
          icon="✓"
        />
      </div>
      <div className="dashboard-grid">
        <Panel
          title="Recent requests"
          copy="Your latest equipment activity and status changes."
          action={
            <button
              className="section-link"
              onClick={() => navigate("requests")}
            >
              View all →
            </button>
          }
        >
          <div className="panel-body">
            <RequestTable
              requests={requests.slice(0, 4)}
              equipment={equipment}
              onOpen={onOpen}
            />
          </div>
        </Panel>
        <Panel
          title="Quick search"
          copy="Find equipment and check availability."
        >
          <div className="panel-body">
            <button className="primary-btn" onClick={() => navigate("catalog")}>
              Browse equipment catalog →
            </button>
          </div>
        </Panel>
      </div>
      <div className="dashboard-grid">
        <Panel title="Upcoming due dates">
          <div className="panel-body">
            {active.length ? (
              active.map((r) => (
                <p key={r.id}>
                  {itemNames(r, equipment)} · due {r.dueDate}{" "}
                  <StatusBadge>{r.status}</StatusBadge>
                </p>
              ))
            ) : (
              <Empty
                title="Nothing due soon"
                copy="Your active borrowings are all in good shape."
              />
            )}
          </div>
        </Panel>
        <Panel title="Notifications">
          <div className="panel-body">
            {notifications.slice(0, 3).map((n) => (
              <p key={n.id}>{n.message || n.title}</p>
            ))}
          </div>
        </Panel>
      </div>
    </>
  );
}
