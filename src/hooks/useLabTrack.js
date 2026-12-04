import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { supabaseAdapter, supabaseConfig } from "../services/supabase.js";
import { canSubmitGroupRequest } from "../services/group-workflows.js";

const routePaths = {
  dashboard: "/dashboard",
  catalog: "/catalog",
  request: "/request",
  requests: "/requests",
  history: "/history",
  notifications: "/notifications",
  "staff-dashboard": "/staff",
  queue: "/staff/queue",
  "duty-queue": "/staff/duty-queue",
  equipment: "/staff/equipment",
  processing: "/staff/processing",
  overdue: "/staff/overdue",
  records: "/staff/records",
  conditions: "/staff/conditions",
  "admin-approvals": "/admin/approvals",
  "class-archive": "/classes",
  presets: "/presets",
  roster: "/faculty/roster",
};
const pathPages = Object.fromEntries(
  Object.entries(routePaths).map(([k, v]) => [v, k]),
);
const asEquipment = (row, i) => ({
  id: row.id || `equipment-${i}`,
  name: row.name || row.title || "Unnamed equipment",
  category: row.category || "Other",
  description: row.description || "",
  total: Number(row.total ?? row.quantity ?? 0),
  available: Number(
    row.available ?? row.available_quantity ?? row.quantity ?? 0,
  ),
  condition: row.condition || "Good",
  status: row.status || "Available",
  location: row.location || "Lab inventory",
  symbol: row.symbol || "□",
});
const roleIsStaff = (role) =>
  ["staff", "faculty", "laboratory personnel", "admin"].includes(
    String(role || "").toLowerCase(),
  );
const displayError = (e) => e?.message || String(e || "Unknown error");

export default function useLabTrack() {
  const [user, setUser] = useState(null);
  const [page, setPage] = useState(
    pathPages[window.location.pathname] || "dashboard",
  );
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState(null);
  const [equipment, setEquipment] = useState([]);
  const [requests, setRequests] = useState([]);
  const [logs, setLogs] = useState([]);
  const [incidents, setIncidents] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [roles, setRoles] = useState([]);
  const [classes, setClasses] = useState([]);
  const [groups, setGroups] = useState([]);
  const [profiles, setProfiles] = useState([]);
  const [membership, setMembership] = useState(null);
  const [presets, setPresets] = useState([]);
  const [dutyQueue, setDutyQueue] = useState([]);
  const [roster, setRoster] = useState([]);
  const [modal, setModal] = useState(null);
  const [requestEquipmentId, setRequestEquipmentId] = useState("");
  const [toasts, setToasts] = useState([]);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [csvData, setCsvData] = useState("");
  const downloadRef = useRef(null);
  const requester = !roleIsStaff(user?.role);
  const admin = String(user?.role || "").toLowerCase() === "admin";
  const toast = useCallback(
    (title, message) =>
      setToasts((prev) =>
        [...prev, { id: Date.now() + Math.random(), title, message }].slice(-3),
      ),
    [],
  );
  useEffect(() => {
    if (!toasts.length) return;
    const timer = window.setTimeout(
      () => setToasts((items) => items.slice(1)),
      3600,
    );
    return () => window.clearTimeout(timer);
  }, [toasts]);
  useEffect(() => {
    if (csvData && downloadRef.current) {
      downloadRef.current.click();
      setCsvData("");
    }
  }, [csvData]);
  const navigate = useCallback((next, { replace = false } = {}) => {
    setPage(next);
    setSidebarOpen(false);
    const path = routePaths[next] || "/";
    if (window.location.pathname !== path) {
      if (replace) window.history.replaceState({ page: next }, "", path);
      else window.history.pushState({ page: next }, "", path);
    }
  }, []);
  useEffect(() => {
    const onPop = () =>
      setPage(pathPages[window.location.pathname] || "dashboard");
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  const hydrate = useCallback(
    async (profile = user) => {
      if (!profile) return;
      const staff = roleIsStaff(profile.role);
      const tolerate = (promise) => promise.catch(() => []);
      const tolerateValue = (promise) => promise.catch(() => null);
      const [
        eq,
        req,
        conditionRows,
        incidentRows,
        noticeRows,
        roleRows,
        classRows,
        groupRows,
        profileRows,
        presetRows,
        dutyRows,
        rosterRows,
        membershipRow,
      ] = await Promise.all([
        supabaseAdapter.listEquipment(),
        supabaseAdapter.listRequests({ userId: profile.id, staff }),
        staff
          ? tolerate(supabaseAdapter.listConditionLogs())
          : Promise.resolve([]),
        staff ? tolerate(supabaseAdapter.listIncidents()) : Promise.resolve([]),
        supabaseAdapter.listNotifications(profile.id),
        String(profile.role).toLowerCase() === "admin"
          ? tolerate(supabaseAdapter.listRoleRequests())
          : Promise.resolve([]),
        tolerate(supabaseAdapter.listClasses()),
        tolerate(supabaseAdapter.listGroups()),
        staff ? tolerate(supabaseAdapter.listProfiles()) : Promise.resolve([]),
        tolerate(supabaseAdapter.listPresets()),
        staff ? tolerate(supabaseAdapter.listDutyQueue()) : Promise.resolve([]),
        tolerate(supabaseAdapter.listRosterSummaries(profile.id)),
        tolerateValue(supabaseAdapter.getMyGroupMembership(profile.id)),
      ]);
      setEquipment((eq || []).map(asEquipment));
      setRequests(req || []);
      setLogs(
        (conditionRows || []).map((r) => ({
          id: r.id,
          equipment: r.equipment?.name || "",
          condition: r.condition,
          status: r.status,
          note: r.note || "",
          updatedBy: r.profiles?.display_name || "",
          timestamp: r.created_at,
        })),
      );
      setIncidents(
        (incidentRows || []).map((r) => ({
          id: r.id,
          type: r.type,
          equipment: r.equipment?.name || "",
          requester: r.profiles?.display_name || "",
          when: r.created_at,
          note: r.note || "",
        })),
      );
      setNotifications(noticeRows || []);
      setRoles(roleRows || []);
      setClasses(classRows || []);
      setGroups(groupRows || []);
      setProfiles(profileRows || []);
      setPresets(presetRows || []);
      setDutyQueue(dutyRows || []);
      setRoster(rosterRows || []);
      setMembership(
        membershipRow?.group_id
          ? {
              id: membershipRow.id,
              group_id: membershipRow.group_id,
              user_id: membershipRow.user_id,
              membership_role: membershipRow.membership_role,
              active: membershipRow.active !== false,
              group: membershipRow.groups || null,
            }
          : null,
      );
      setError("");
    },
    [user],
  );
  useEffect(() => {
    let live = true;
    (async () => {
      try {
        if (!supabaseConfig.configured)
          throw new Error(
            "Supabase is not configured. Check src/services/supabase-config.js.",
          );
        const result = await supabaseAdapter.getSession();
        if (!live) return;
        if (result.data.session && result.data.profile) {
          setUser(result.data.profile);
          const role = result.data.profile.role;
          const initial =
            String(role).toLowerCase() === "admin"
              ? "admin-approvals"
              : roleIsStaff(role)
                ? "staff-dashboard"
                : "dashboard";
          navigate(initial, { replace: true });
        } else setLoading(false);
      } catch (e) {
        if (live) {
          setError(displayError(e));
          setLoading(false);
        }
      }
    })();
    return () => {
      live = false;
    };
  }, []);
  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }
    let live = true;
    setLoading(true);
    hydrate(user)
      .catch((e) => {
        if (live) {
          setError(displayError(e));
          toast("Could not load data", displayError(e));
        }
      })
      .finally(() => {
        if (live) setLoading(false);
      });
    return () => {
      live = false;
    };
  }, [user, hydrate, toast]);
  const run = async (title, action, success) => {
    try {
      await action();
      if (user) await hydrate(user);
      if (success) toast(title, success);
      return true;
    } catch (e) {
      toast(`${title} failed`, displayError(e));
      return false;
    }
  };
  const authSubmit = async (kind, data) => {
    setBusy(true);
    setFeedback({
      message: kind === "login" ? "Signing in…" : "Creating your account…",
      type: "info",
    });
    try {
      const result =
        kind === "login"
          ? await supabaseAdapter.signIn({
              email: data.email,
              password: data.password,
            })
          : await supabaseAdapter.signUp({
              email: data.email,
              password: data.password,
              metadata: {
                display_name: data.name,
                requested_role:
                  data.requestedRole === "Student" ? "" : data.requestedRole,
              },
            });
      if (result.error) throw result.error;
      if (kind === "signup" && !result.data?.session) {
        setFeedback({
          message:
            data.requestedRole === "Student"
              ? "Account created. Check your email and confirm the address before signing in."
              : `Account created. Confirm your email; your ${data.requestedRole} request is pending Admin approval.`,
          type: "success",
        });
        return;
      }
      if (result.data?.session && result.data?.profile) {
        setUser(result.data.profile);
        navigate(
          String(result.data.profile.role).toLowerCase() === "admin"
            ? "admin-approvals"
            : roleIsStaff(result.data.profile.role)
              ? "staff-dashboard"
              : "dashboard",
          { replace: true },
        );
        setFeedback(null);
        toast(
          kind === "login" ? "Signed in" : "Account created",
          "Your LabTrack account is connected.",
        );
      } else throw new Error("The account profile could not be loaded.");
    } catch (e) {
      setFeedback({
        message: `${kind === "login" ? "Sign-in" : "Account creation"} failed: ${displayError(e)}`,
        type: "error",
      });
    } finally {
      setBusy(false);
    }
  };
  const logout = async () => {
    try {
      await supabaseAdapter.signOut();
      setUser(null);
      setEquipment([]);
      setRequests([]);
      navigate("dashboard", { replace: true });
    } catch (e) {
      toast("Sign out failed", displayError(e));
    }
  };
  const visibleRequests = useMemo(
    () =>
      requester ? requests.filter((r) => r.requesterId === user?.id) : requests,
    [requests, requester, user],
  );
  const requestLocked = !canSubmitGroupRequest(
    user,
    groups,
    incidents,
    membership,
  );
  const submitRequest = async (form) => {
    if (requestLocked) {
      toast(
        "Request not submitted",
        "Only the assigned Group Leader can submit while there are no unresolved group incidents.",
      );
      return;
    }
    const item = equipment.find((e) => e.id === form.equipmentId),
      quantity = Number(form.quantity);
    if (!item || quantity < 1 || quantity > item.available) {
      toast(
        "Quantity unavailable",
        `Only ${item?.available || 0} unit(s) are currently available.`,
      );
      return;
    }
    const requestPayload = {
      purpose: form.purpose,
      borrow_date: form.borrowDate,
      due_date: form.dueDate,
      notes: form.notes || "",
    };
    const ok = await run(
      "Request submitted",
      () =>
        membership?.group_id
          ? supabaseAdapter.submitGroupRequest({
              request_payload: requestPayload,
              items_payload: [{ equipment_id: item.id, quantity }],
              target_group: membership.group_id,
              target_preset: form.presetId || null,
            })
          : supabaseAdapter.createBorrowRequest({
              request: requestPayload,
              items: [{ equipment_id: item.id, quantity }],
            }),
      "Your request is waiting for staff review.",
    );
    if (ok) navigate("requests");
  };
  const cancelRequest = (r) =>
    run(
      "Request cancelled",
      () => supabaseAdapter.cancelBorrowRequest(r.id),
      `${r.id} is no longer in the review queue.`,
    );
  const approveRequest = (r) =>
    run(
      "Request approved",
      () =>
        supabaseAdapter.updateBorrowRequest(r.id, {
          status: "Approved",
          reviewer_id: user.id,
          reviewer_name: user.name,
        }),
      `${r.id} is ready for release.`,
    );
  const rejectRequest = async (r, reason) => {
    const ok = await run(
      "Request rejected",
      () =>
        supabaseAdapter.updateBorrowRequest(r.id, {
          status: "Rejected",
          reviewer_id: user.id,
          rejection_reason: reason,
        }),
      `${r.id} was updated.`,
    );
    if (ok) setModal(null);
  };
  const releaseRequest = (r) =>
    run(
      "Equipment released",
      () => supabaseAdapter.releaseBorrowRequest(r.id),
      `${r.id} is now marked as borrowed.`,
    );
  const returnRequest = async (r, form) => {
    const ok = await run(
      "Return processed",
      () =>
        supabaseAdapter.returnBorrowRequest({
          id: r.id,
          returnedAt: form.returnedAt,
          condition: form.condition,
          note: form.note,
        }),
      `${r.id} is closed with a ${form.condition.toLowerCase()} condition.`,
    );
    if (ok) setModal(null);
  };
  const saveEquipment = (id, row) =>
    run(
      id ? "Equipment updated" : "Equipment added",
      () =>
        id
          ? supabaseAdapter.updateEquipment(id, {
              ...row,
              total: Number(row.total),
              available: Number(row.available),
            })
          : supabaseAdapter.createEquipment({
              ...row,
              total: Number(row.total),
              available: Number(row.available),
            }),
      `${row.name} was saved.`,
    );
  const archiveEquipment = (e) =>
    run(
      "Equipment archived",
      () => supabaseAdapter.archiveEquipment(e.id),
      `${e.name} was removed from the active catalog.`,
    );
  const createClass = (form) =>
    run(
      "Class created",
      () =>
        supabaseAdapter.createClass({
          faculty_id: user.id,
          subject_code: form.subjectCode,
          subject_name: form.subjectName,
          semester: form.semester || null,
          school_year: form.schoolYear || null,
        }),
      `${form.subjectCode} is ready for sections and groups.`,
    );
  const createSection = (form) =>
    run(
      "Section created",
      () =>
        supabaseAdapter.createSection({
          class_id: form.classId,
          section_code: form.sectionCode,
          schedule: form.schedule || null,
        }),
      `${form.sectionCode} was added.`,
    );
  const createGroup = (form) =>
    run(
      "Group created",
      () =>
        supabaseAdapter.createGroup({
          section_id: form.sectionId,
          group_name: form.groupName,
          group_code: form.groupCode,
        }),
      `${form.groupName} was added.`,
    );
  const assignGroupLeader = (form) =>
    run(
      "Group Leader assigned",
      () =>
        supabaseAdapter.upsertGroupMember({
          group_id: form.groupId,
          user_id: form.userId,
          membership_role: "Group Leader",
          active: true,
        }),
      "The student is now a Group Leader for this group.",
    );
  const resolveRole = (r, approved) =>
    run(
      approved ? "Access approved" : "Request rejected",
      () =>
        supabaseAdapter.resolveRoleRequest(
          r.id,
          approved
            ? { role: r.requested_role, approval_status: "Approved" }
            : { approval_status: "Rejected" },
        ),
      approved
        ? `${r.display_name || r.email || "Applicant"} is now ${r.requested_role}.`
        : `${r.display_name || r.email || "Applicant"} remains a Student.`,
    );
  const markRead = () =>
    run(
      "Inbox updated",
      () => supabaseAdapter.markNotificationsRead(user.id),
      "Notifications were marked as read.",
    );
  const createIncident = async (form) => {
    const item = equipment.find((e) => e.id === form.equipment);
    const escalated =
      form.targetGroup && form.targetRequest && form.targetFaculty;
    const ok = await run(
      escalated ? "Incident escalated" : "Incident saved",
      () =>
        escalated
          ? supabaseAdapter.createIncident({
              equipment_id: item?.id,
              type: form.type,
              note: form.note,
              reported_by: user.id,
            }).then((incident) =>
              supabaseAdapter.createEscalatedIncident({
                incident_uuid: incident.id,
                target_group: form.targetGroup,
                target_request: form.targetRequest,
                target_faculty: form.targetFaculty,
              }),
            )
          : supabaseAdapter.createIncident({
              equipment_id: item?.id,
              type: form.type,
              note: form.note,
              reported_by: user.id,
            }),
      escalated
        ? "The request was flagged, the group was frozen, and Faculty was notified."
        : "The incident was added to the equipment record.",
    );
    if (ok) setModal(null);
  };
  const exportCsv = () => {
    const rows = [
      [
        "Request ID",
        "Borrower",
        "Role",
        "Equipment",
        "Borrow date",
        "Due date",
        "Status",
      ],
      ...requests.map((r) => [
        r.id,
        r.requester,
        r.requesterRole,
        (r.items || [])
          .map(
            (i) =>
              `${equipment.find((e) => e.id === i.equipmentId)?.name || "Equipment"} × ${i.quantity}`,
          )
          .join(", "),
        r.borrowDate,
        r.dueDate,
        r.status,
      ]),
    ];
    const csv = rows
      .map((row) =>
        row
          .map((value) => `"${String(value ?? "").replaceAll('"', '""')}"`)
          .join(","),
      )
      .join("\n");
    setCsvData(`data:text/csv;charset=utf-8,${encodeURIComponent(csv)}`);
    toast(
      "CSV exported",
      "Your current borrowing records are ready to download.",
    );
  };
  const data = {
    requests: visibleRequests,
    equipment,
    notifications,
    logs,
    incidents,
    roles,
    classes,
    groups,
    profiles,
    presets,
    membership,
    dutyQueue,
    roster,
    currentUser: user,
    initialEquipment: requestEquipmentId,
    locked: requestLocked,
  };
  const actions = {
    navigate,
    onOpen: (r) => setModal({ type: "request", item: r }),
    onCancel: cancelRequest,
    onApprove: approveRequest,
    onReject: (r) => setModal({ type: "reject", item: r }),
    onRelease: (r) =>
      run(
        "Equipment released",
        () => supabaseAdapter.releaseBorrowRequest(r.id),
        `${r.id} is now marked as borrowed.`,
      ),
    onReturn: (r) => setModal({ type: "return", item: r }),
    onSave: saveEquipment,
    onArchive: archiveEquipment,
    onDetails: (e) => setModal({ type: "equipment", item: e }),
    onRequestItem: (e) => {
      setRequestEquipmentId(e.id);
      setModal(null);
      navigate("request");
    },
    onMarkRead: markRead,
    onResolve: resolveRole,
    onExport: exportCsv,
    onContact: (r) =>
      toast(
        "Contact workflow unavailable",
        "Connect an email or messaging provider to send borrower reminders.",
      ),
    onIncident: () => setModal({ type: "incident" }),
    onCreateClass: createClass,
    onCreateSection: createSection,
    onCreateGroup: createGroup,
    onAssignGroupLeader: assignGroupLeader,
  };
  return {
    user,
    page,
    loading,
    busy,
    error,
    feedback,
    equipment,
    requests,
    logs,
    incidents,
    notifications,
    roles,
    classes,
    groups,
    presets,
    membership,
    dutyQueue,
    roster,
    profiles,
    modal,
    requester,
    sidebarOpen,
    setSidebarOpen,
    csvData,
    downloadRef,
    toasts,
    data,
    actions: { ...actions, onSubmit: submitRequest },
    authSubmit,
    logout,
    navigate,
    closeModal: () => setModal(null),
    requestItem: (item) => {
      setRequestEquipmentId(item.id);
      setModal(null);
      navigate("request");
    },
    rejectRequest,
    returnRequest,
    createIncident,
  };
}
