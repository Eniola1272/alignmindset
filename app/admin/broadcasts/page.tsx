import { AdminCampaignStudio } from "@/components/admin-campaign-studio";
import { getAdminDashboardData } from "@/lib/admin-data";

export const dynamic = "force-dynamic";

export default async function AdminBroadcastsPage() {
  const dashboard = await getAdminDashboardData();
  const emailConnected = Boolean(
    process.env.RESEND_API_KEY && process.env.RESEND_FROM_EMAIL
  );
  const smsConnected = Boolean(process.env.BROADCAST_WEBHOOK_URL);

  return (
    <section className="adminPanel adminPanel--wide">
      <AdminCampaignStudio
        campaigns={dashboard.campaigns}
        subscriberCount={dashboard.stats.newsletterSubscribers}
        smsCount={dashboard.stats.smsSubscribers}
        emailConnected={emailConnected}
        smsConnected={smsConnected}
      />
    </section>
  );
}
