import { PageHeader } from "@/components/dashboard/page-header";
import { TripsList } from "../trips/_components/trips-list";

export default function PrivateToursDashboardPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Private & VIP Tours"
        description="Manage private and VIP offerings"
        createButtonLabel="Add Trip"
        createButtonLink="/dashboard/trips/create"
      />
      <TripsList privateToursOnly />
    </div>
  );
}
