import React from "react";
import { LoginPage } from "./AuthPage.jsx";
import { RequesterDashboard } from "./RequesterOverview.jsx";
import CatalogPage from "./RequesterCatalog.jsx";
import NewRequestPage from "./NewRequestPage.jsx";
import {
  RequestsPage,
  HistoryPage,
  NotificationsPage,
} from "./RequesterActivity.jsx";
import { StaffDashboard, QueuePage } from "./StaffQueue.jsx";
import EquipmentPage from "./EquipmentManagement.jsx";
import { ProcessingPage, OverduePage } from "./HandoffsPage.jsx";
import { RecordsPage, ConditionsPage } from "./RecordsPages.jsx";
import AdminApprovalsPage from "./AdminApprovals.jsx";
import { ClassesPage, PresetsPage, RosterPage, DutyQueuePage } from "./Workflows.jsx";
export { LoginPage };

export default function PageView({ page, data, actions }) {
  const props = { ...data, ...actions };
  switch (page) {
    case "dashboard":
      return <RequesterDashboard {...props} />;
    case "catalog":
      return <CatalogPage {...props} />;
    case "request":
      return <NewRequestPage {...props} />;
    case "requests":
      return <RequestsPage {...props} />;
    case "history":
      return <HistoryPage {...props} />;
    case "notifications":
      return <NotificationsPage {...props} />;
    case "staff-dashboard":
      return <StaffDashboard {...props} />;
    case "queue":
      return <QueuePage {...props} />;
    case "equipment":
      return <EquipmentPage {...props} />;
    case "processing":
      return <ProcessingPage {...props} />;
    case "overdue":
      return <OverduePage {...props} />;
    case "records":
      return <RecordsPage {...props} />;
    case "conditions":
      return <ConditionsPage {...props} />;
    case "admin-approvals":
      return <AdminApprovalsPage {...props} items={data.roles} />;
    case "class-archive":
      return <ClassesPage {...props} />;
    case "presets":
      return <PresetsPage {...props} />;
    case "duty-queue":
      return <DutyQueuePage {...props} items={data.dutyQueue} />;
    case "roster":
      return <RosterPage {...props} />;
    default:
      return <RequesterDashboard {...props} />;
  }
}
