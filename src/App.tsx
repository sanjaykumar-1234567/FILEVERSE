import React, { Suspense, lazy, useState } from 'react';
import { ConfirmDialog } from './components/common/ConfirmDialog';
import { FilePreviewModal } from './components/common/FilePreviewModal';
import { OnboardingModal } from './components/common/OnboardingModal';
import { ToastContainer } from './components/common/ToastContainer';
import { Header } from './components/layout/Header';
import { Sidebar } from './components/layout/Sidebar';
import { OverviewDashboard } from './components/modules/OverviewDashboard';
import { FileverseProvider, useFileverse } from './context/FileverseContext';

// Lazy-load modules for faster initial bundle load and clean code splitting
const MyFilesView = lazy(() => import('./components/modules/MyFilesView').then((m) => ({ default: m.MyFilesView })));
const DocuMindView = lazy(() => import('./components/modules/DocuMindView').then((m) => ({ default: m.DocuMindView })));
const AIControlCenterView = lazy(() => import('./components/modules/AIControlCenterView').then((m) => ({ default: m.AIControlCenterView })));
const AutoPilotView = lazy(() => import('./components/modules/AutoPilotView').then((m) => ({ default: m.AutoPilotView })));
const DocuCompareView = lazy(() => import('./components/modules/DocuCompareView').then((m) => ({ default: m.DocuCompareView })));
const AskMyFilesView = lazy(() => import('./components/modules/AskMyFilesView').then((m) => ({ default: m.AskMyFilesView })));
const FileGraphView = lazy(() => import('./components/modules/FileGraphView').then((m) => ({ default: m.FileGraphView })));
const VersionHistoryPanel = lazy(() => import('./components/modules/VersionHistoryPanel').then((m) => ({ default: m.VersionHistoryPanel })));
const SmartRedactionView = lazy(() => import('./components/modules/SmartRedactionView').then((m) => ({ default: m.SmartRedactionView })));
const SpaceSaverView = lazy(() => import('./components/modules/SpaceSaverView').then((m) => ({ default: m.SpaceSaverView })));
const VaultXView = lazy(() => import('./components/modules/VaultXView').then((m) => ({ default: m.VaultXView })));
const SnapSortView = lazy(() => import('./components/modules/SnapSortView').then((m) => ({ default: m.SnapSortView })));
const FileForgeView = lazy(() => import('./components/modules/FileForgeView').then((m) => ({ default: m.FileForgeView })));
const SyncSpaceView = lazy(() => import('./components/modules/SyncSpaceView').then((m) => ({ default: m.SyncSpaceView })));
const FindlyView = lazy(() => import('./components/modules/FindlyView').then((m) => ({ default: m.FindlyView })));
const SettingsView = lazy(() => import('./components/modules/SettingsView').then((m) => ({ default: m.SettingsView })));

// Advanced Storage, Distributed Systems & Cloud-Ready Modules
const CloudVaultView = lazy(() => import('./components/modules/CloudVaultView').then((m) => ({ default: m.CloudVaultView })));
const BackupCenterView = lazy(() => import('./components/modules/BackupCenterView').then((m) => ({ default: m.BackupCenterView })));
const StorageOptimizerView = lazy(() => import('./components/modules/StorageOptimizerView').then((m) => ({ default: m.StorageOptimizerView })));
const DeduplicationView = lazy(() => import('./components/modules/DeduplicationView').then((m) => ({ default: m.DeduplicationView })));
const SyncEngineView = lazy(() => import('./components/modules/SyncEngineView').then((m) => ({ default: m.SyncEngineView })));
const EventFlowView = lazy(() => import('./components/modules/EventFlowView').then((m) => ({ default: m.EventFlowView })));
const ProcessingPipelineView = lazy(() => import('./components/modules/ProcessingPipelineView').then((m) => ({ default: m.ProcessingPipelineView })));
const KnowledgeGraphView = lazy(() => import('./components/modules/KnowledgeGraphView').then((m) => ({ default: m.KnowledgeGraphView })));
const SecureStoreView = lazy(() => import('./components/modules/SecureStoreView').then((m) => ({ default: m.SecureStoreView })));
const CloudOpsView = lazy(() => import('./components/modules/CloudOpsView').then((m) => ({ default: m.CloudOpsView })));
const ModuleRegistryView = lazy(() => import('./components/modules/ModuleRegistryView').then((m) => ({ default: m.ModuleRegistryView })));

const MainShell: React.FC = () => {
  const { activeModule, loading } = useFileverse();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const renderModule = () => {
    switch (activeModule) {
      case 'overview':
        return <OverviewDashboard />;
      case 'my-files':
        return <MyFilesView />;
      case 'documind':
        return <DocuMindView />;
      case 'aicontrol':
        return <AIControlCenterView />;
      case 'autopilot':
        return <AutoPilotView />;
      case 'docucompare':
        return <DocuCompareView />;
      case 'askmyfiles':
        return <AskMyFilesView />;
      case 'filegraph':
        return <FileGraphView />;
      case 'timemachine':
        return <VersionHistoryPanel />;
      case 'privacy':
        return <SmartRedactionView />;
      case 'spacesaver':
        return <SpaceSaverView />;
      case 'vaultx':
        return <VaultXView />;
      case 'snapsort':
        return <SnapSortView />;
      case 'fileforge':
        return <FileForgeView />;
      case 'syncspace':
        return <SyncSpaceView />;
      case 'findly':
        return <FindlyView />;
      case 'cloudvault':
        return <CloudVaultView />;
      case 'backup':
        return <BackupCenterView />;
      case 'storage-optimizer':
        return <StorageOptimizerView />;
      case 'deduplication':
        return <DeduplicationView />;
      case 'syncengine':
        return <SyncEngineView />;
      case 'eventflow':
        return <EventFlowView />;
      case 'pipeline':
        return <ProcessingPipelineView />;
      case 'knowledgegraph':
        return <KnowledgeGraphView />;
      case 'securestore':
        return <SecureStoreView />;
      case 'cloudops':
        return <CloudOpsView />;
      case 'registry':
        return <ModuleRegistryView />;
      case 'settings':
        return <SettingsView />;
      default:
        return <OverviewDashboard />;
    }
  };

  return (
    <div className="bg-cyber-grid relative flex h-screen overflow-hidden text-[#F5F7FF]">
      <Sidebar
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="relative flex min-w-0 flex-1 flex-col overflow-hidden">
        <Header onOpenMobileMenu={() => setMobileMenuOpen(true)} />

        <main className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6">
          <div className="mx-auto w-full max-w-7xl">
            {loading ? (
              <div className="flex h-64 items-center justify-center">
                <div className="flex items-center gap-3 rounded-2xl border border-[#3478FF]/30 bg-[#0D1528] px-6 py-4 text-sm text-[#00E5FF]">
                  <span className="h-3 w-3 animate-ping rounded-full bg-[#00E5FF]" />
                  Initializing local IndexedDB engine...
                </div>
              </div>
            ) : (
              <Suspense
                fallback={
                  <div className="flex h-48 items-center justify-center text-xs text-[#00E5FF]">
                    Loading module...
                  </div>
                }
              >
                {renderModule()}
              </Suspense>
            )}
          </div>
        </main>
      </div>

      <FilePreviewModal />
      <ConfirmDialog />
      <OnboardingModal />
      <ToastContainer />
    </div>
  );
};

export function App() {
  return (
    <FileverseProvider>
      <MainShell />
    </FileverseProvider>
  );
}

export default App;
