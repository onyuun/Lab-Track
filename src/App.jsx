import React from "react";
import useLabTrack from "./hooks/useLabTrack.js";
import AppShell, { ToastStack } from "./components/AppShell.jsx";
import ModalHost from "./components/ModalHost.jsx";
import PageView, { LoginPage } from "./pages/Pages.jsx";

export default function App() {
  const model = useLabTrack();
  if (model.loading)
    return (
      <main className="empty-state">
        <h2>Connecting to LabTrack…</h2>
        {model.error && <p>{model.error}</p>}
      </main>
    );
  if (!model.user)
    return (
      <>
        {model.error && (
          <div className="auth-feedback" data-type="error">
            Connection error: {model.error}
          </div>
        )}
        <LoginPage
          onSubmit={model.authSubmit}
          feedback={model.feedback}
          busy={model.busy}
        />
      </>
    );
  return (
    <>
      <AppShell
        user={model.user}
        page={model.page}
        navigate={model.navigate}
        onLogout={model.logout}
        sidebarOpen={model.sidebarOpen}
        setSidebarOpen={model.setSidebarOpen}
        unread={model.notifications.filter((n) => !n.read_at).length}
      >
        <PageView page={model.page} data={model.data} actions={model.actions} />
      </AppShell>
      <ToastStack toasts={model.toasts} />
      {model.modal && (
        <ModalHost
          modal={model.modal}
          equipment={model.equipment}
          requester={model.requester}
          onClose={model.closeModal}
          onRequestItem={model.requestItem}
          onReject={model.rejectRequest}
          onReturn={model.returnRequest}
          onIncident={model.createIncident}
          groups={model.groups}
          requests={model.requests}
          classes={model.classes}
        />
      )}
      <a
        ref={model.downloadRef}
        href={model.csvData || undefined}
        download="labtrack-records.csv"
        hidden
      />
    </>
  );
}
