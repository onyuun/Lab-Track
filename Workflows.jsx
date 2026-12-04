import React, { useMemo, useState } from "react";
import {
  dateFmt,
  timeFmt,
  itemNames,
  availability,
  StatusBadge,
  PageHeading,
  Stat,
  Empty,
  Panel,
  Table,
  RequestTable,
  Field,
} from "./Ui.jsx";

export function ClassesPage({
  classes = [],
  groups = [],
  profiles = [],
  currentUser,
  onCreateClass,
  onCreateSection,
  onCreateGroup,
  onAssignGroupLeader,
}) {
  const staffRole = String(currentUser?.role || "").toLowerCase();
  const canManage = ["faculty", "laboratory personnel", "admin", "staff"].includes(staffRole);
  const sections = classes.flatMap((c) =>
    (c.sections || []).map((s) => ({ ...s, classItem: c })),
  );
  const students = profiles.filter((p) => String(p.role).toLowerCase() === "student");
  return (
    <>
      <PageHeading
        title="Classes & sections"
        copy={canManage ? "Set up your classes, sections, groups, and student leaders." : "Your class, section, and group workspace."}
      />
      {canManage && (
        <div className="dashboard-grid">
          <Panel title="Add a class" copy="Create a class owned by your faculty account.">
            <form className="panel-body form-grid" onSubmit={(e) => { e.preventDefault(); onCreateClass(Object.fromEntries(new FormData(e.currentTarget))); e.currentTarget.reset(); }}>
              <Field label="Subject code"><input name="subjectCode" placeholder="CPE 311" required /></Field>
              <Field label="Subject name"><input name="subjectName" placeholder="Embedded Systems Laboratory" required /></Field>
              <Field label="Semester"><input name="semester" placeholder="1st Semester" /></Field>
              <Field label="School year"><input name="schoolYear" placeholder="2026–2027" /></Field>
              <div className="form-actions full-width"><button className="primary-btn">Create class</button></div>
            </form>
          </Panel>
          <Panel title="Add a section" copy="Sections organize the class roster and groups.">
            <form className="panel-body form-grid" onSubmit={(e) => { e.preventDefault(); onCreateSection(Object.fromEntries(new FormData(e.currentTarget))); e.currentTarget.reset(); }}>
              <Field label="Class" full><select name="classId" required defaultValue=""><option value="" disabled>Select a class</option>{classes.map((c) => <option key={c.id} value={c.id}>{c.subject_code} · {c.subject_name}</option>)}</select></Field>
              <Field label="Section code"><input name="sectionCode" placeholder="Section 04" required /></Field>
              <Field label="Schedule"><input name="schedule" placeholder="Tue / Thu · 13:00–16:00" /></Field>
              <div className="form-actions full-width"><button className="primary-btn" disabled={!classes.length}>Create section</button></div>
            </form>
          </Panel>
          <Panel title="Add a group" copy="Create the groups students will use for borrowing requests.">
            <form className="panel-body form-grid" onSubmit={(e) => { e.preventDefault(); onCreateGroup(Object.fromEntries(new FormData(e.currentTarget))); e.currentTarget.reset(); }}>
              <Field label="Section" full><select name="sectionId" required defaultValue=""><option value="" disabled>Select a section</option>{sections.map((s) => <option key={s.id} value={s.id}>{s.classItem.subject_code} · {s.section_code}</option>)}</select></Field>
              <Field label="Group name"><input name="groupName" placeholder="Group 04" required /></Field>
              <Field label="Group code"><input name="groupCode" placeholder="G04" required /></Field>
              <div className="form-actions full-width"><button className="primary-btn" disabled={!sections.length}>Create group</button></div>
            </form>
          </Panel>
          <Panel title="Assign a Group Leader" copy="Add a student to a group and mark them as its leader.">
            <form className="panel-body form-grid" onSubmit={(e) => { e.preventDefault(); onAssignGroupLeader(Object.fromEntries(new FormData(e.currentTarget))); e.currentTarget.reset(); }}>
              <Field label="Group" full><select name="groupId" required defaultValue=""><option value="" disabled>Select a group</option>{groups.map((g) => <option key={g.id} value={g.id}>{g.group_name} · {g.group_code}</option>)}</select></Field>
              <Field label="Student" full><select name="userId" required defaultValue=""><option value="" disabled>Select a student</option>{students.map((p) => <option key={p.id} value={p.id}>{p.display_name || p.email}{p.student_id ? ` · ${p.student_id}` : ""}</option>)}</select></Field>
              <div className="form-actions full-width"><button className="primary-btn" disabled={!groups.length || !students.length}>Assign leader</button></div>
            </form>
          </Panel>
        </div>
      )}
      <div className="dashboard-grid">
        {classes.length ? (
          classes.map((c) => (
            <Panel
              key={c.id}
              title={`${c.subject_code || c.subject || "Class"} · ${c.subject_name || c.title || c.name || ""}`}
              copy={c.faculty || ""}
            >
              <div className="panel-body">
                {(c.sections || []).map((s) => (
                  <p key={s.id}>
                    {s.section_code || s.name} ·{" "}
                    {s.schedule || "Schedule not set"} ·{" "}
                    {groups.filter((g) => g.section_id === s.id).length} groups
                  </p>
                ))}
              </div>
            </Panel>
          ))
        ) : (
          <Empty
            title="No classes available"
            copy="Class assignments will appear here when configured."
          />
        )}
      </div>
    </>
  );
}
export function PresetsPage({ presets = [] }) {
  return (
    <>
      <PageHeading
        title="Material presets"
        copy="Browse prepared materials for class activities."
      />
      <Panel title="Presets">
        <Table headers={["Preset", "Class", "Status", "Updated"]}>
          {presets.map((p) => (
            <tr key={p.id}>
              <td>{p.name || p.title}</td>
              <td>{p.class_name || p.subject_code || "—"}</td>
              <td>
                <StatusBadge>{p.status}</StatusBadge>
              </td>
              <td>{dateFmt(p.updated_at || p.updated)}</td>
            </tr>
          ))}
        </Table>
      </Panel>
    </>
  );
}
export function RosterPage({ classes = [], groups = [], profiles = [], roster = [] }) {
  const profileMap = new Map(profiles.map((p) => [p.id, p]));
  const sectionMap = new Map(
    classes.flatMap((c) => (c.sections || []).map((s) => [s.id, { ...s, classItem: c }])),
  );
  return (
    <>
      <PageHeading title="Class roster" copy="Review groups and assigned student leaders across your classes." />
      <Panel title="Groups and leaders">
        <Table headers={["Class / section", "Group", "Members", "Group Leaders"]}>
          {groups.map((group) => {
            const section = sectionMap.get(group.section_id);
            const members = group.group_members || [];
            const leaders = members.filter((m) => m.membership_role === "Group Leader");
            return (
              <tr key={group.id}>
                <td>{section ? `${section.classItem.subject_code} · ${section.section_code}` : "—"}</td>
                <td>{group.group_name} · {group.group_code}</td>
                <td>{members.length || "—"}</td>
                <td>{leaders.length ? leaders.map((m) => profileMap.get(m.user_id)?.display_name || profileMap.get(m.user_id)?.email || m.user_id).join(", ") : "Not assigned"}</td>
              </tr>
            );
          })}
        </Table>
        {!groups.length && <div className="panel-body"><Empty title="No groups yet" copy="Create groups from Classes & sections first." /></div>}
      </Panel>
      {roster.length > 0 && (
        <Panel title="Roster notifications" copy="Recent class activity summaries.">
          <div className="activity-list">
            {roster.map((item) => <div className="activity-row" key={item.id}><span className="activity-dot" /><div className="activity-copy"><strong>{item.summary}</strong><span>{item.joined_count} students joined</span></div><span className="activity-time">{timeFmt(item.created_at)}</span></div>)}
          </div>
        </Panel>
      )}
    </>
  );
}
export function DutyQueuePage({ items = [] }) {
  return (
    <>
      <PageHeading
        title="Live Duty Queue"
        copy="Current handoffs and requests assigned to the laboratory desk."
      />
      <Panel title="Duty queue">
        <Table
          headers={[
            "Request",
            "Section / group",
            "Action",
            "Status",
            "Submitted",
          ]}
        >
          {items.map((q, i) => (
            <tr key={q.id || i}>
              <td>{q.request_id || q.id}</td>
              <td>{q.section || q.group_name || "—"}</td>
              <td>{q.action || "Review request"}</td>
              <td>
                <StatusBadge>{q.status}</StatusBadge>
              </td>
              <td>{timeFmt(q.submitted_at || q.created_at)}</td>
            </tr>
          ))}
        </Table>
      </Panel>
    </>
  );
}
