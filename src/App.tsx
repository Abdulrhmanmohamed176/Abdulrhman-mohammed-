import { MimarProvider, useMimar } from './context/MimarContext';
import { WelcomeScreen } from './components/layout/WelcomeScreen';
import { AppShell } from './components/layout/AppShell';
import { ConfirmDialogHost, ToastHost } from './components/ui/Shared';
import { DashboardModule } from './components/modules/DashboardModule';
import { BuildingsModule } from './components/modules/BuildingsModule';
import { WbsActivitiesModule } from './components/modules/WbsActivitiesModule';
import { SchedulingModule } from './components/modules/SchedulingModule';
import { MasterScheduleModule } from './components/modules/MasterScheduleModule';
import { ContractorsModule } from './components/modules/ContractorsModule';
import { ContractorPlannerModule } from './components/modules/ContractorPlannerModule';
import { StatementsModule } from './components/modules/StatementsModule';
import { WednesdayFollowupModule } from './components/modules/WednesdayFollowupModule';
import { MaterialsModule } from './components/modules/MaterialsModule';
import { ConsumptionRatesModule } from './components/modules/ConsumptionRatesModule';
import { CostManagementModule } from './components/modules/CostManagementModule';
import { ReportsModule } from './components/modules/ReportsModule';
import { ArchiveModule } from './components/modules/ArchiveModule';
import { SettingsModule } from './components/modules/SettingsModule';

function MimarWorkspace() {
  const { db, activeSection } = useMimar();

  if (!db) {
    return <WelcomeScreen />;
  }

  const renderSection = () => {
    switch (activeSection) {
      case 'dashboard':
        return <DashboardModule />;
      case 'buildings':
        return <BuildingsModule />;
      case 'wbs-activities':
        return <WbsActivitiesModule />;
      case 'scheduling':
        return <SchedulingModule />;
      case 'master-schedule':
        return <MasterScheduleModule />;
      case 'contractors':
        return <ContractorsModule />;
      case 'contractor-planner':
        return <ContractorPlannerModule />;
      case 'statements':
        return <StatementsModule />;
      case 'wednesday-followup':
        return <WednesdayFollowupModule />;
      case 'materials':
        return <MaterialsModule />;
      case 'consumption-rates':
        return <ConsumptionRatesModule />;
      case 'cost-management':
        return <CostManagementModule />;
      case 'reports':
        return <ReportsModule />;
      case 'archive':
        return <ArchiveModule />;
      case 'settings':
        return <SettingsModule />;
      default:
        return <DashboardModule />;
    }
  };

  return <AppShell>{renderSection()}</AppShell>;
}

export default function App() {
  return (
    <MimarProvider>
      <MimarWorkspace />
      <ConfirmDialogHost />
      <ToastHost />
    </MimarProvider>
  );
}
