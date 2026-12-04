const isLeader = (profile, membership) =>
  String(
    membership?.membership_role ||
      profile?.groupRole ||
      profile?.group_role ||
      "Member",
  ).toLowerCase() === "group leader";

/** Group requests can be submitted only by the assigned leader and while the group is not frozen. */
export function canSubmitGroupRequest(
  profile,
  groups = [],
  incidents = [],
  membership = null,
) {
  if (!isLeader(profile, membership)) return false;
  if (!membership?.active || !membership?.group_id) return false;
  const group = groups.find(
    (row) =>
      row.id === membership.group_id ||
      row.group_id === membership.group_id ||
      row.leader_id === profile?.id ||
      row.leaderId === profile?.id,
  );
  if (!group) return false;
  const frozen = Boolean(group.request_frozen ?? group.requestFrozen);
  const unresolved = incidents.some(
    (incident) =>
      (incident.group_id === group.id || incident.groupId === group.id) &&
      !["Resolved", "Cleared"].includes(incident.status),
  );
  return !frozen && !unresolved;
}

export function getAvailabilityLabel(item) {
  if (item.available <= 0) return "Unavailable";
  return item.available <= Math.ceil(item.total * 0.35)
    ? "Limited"
    : "Available";
}
