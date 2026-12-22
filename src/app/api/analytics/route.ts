import { query } from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import { json, unauthorized } from '@/lib/http';

export const runtime = 'nodejs';

/** GET /api/analytics — MVP summary */
export async function GET(req: Request) {
  try {
    const payload = await requireAuth(req);

    const [kpi] = await query<{
      total_leads: string;
      new_leads: string;
      won_leads: string;
      lost_leads: string;
      quotes_sent: string;
      quotes_accepted: string;
      revenue_minor: string;
      quotes_total_minor: string;
      avg_value: string;
    }>(
      `SELECT
         COUNT(DISTINCT l.id)::text                                     AS total_leads,
         COUNT(DISTINCT l.id) FILTER (WHERE l.status IN ('NEW','CONTACTED','QUALIFIED'))::text AS new_leads,
         COUNT(DISTINCT l.id) FILTER (WHERE l.status = 'WON')::text     AS won_leads,
         COUNT(DISTINCT l.id) FILTER (WHERE l.status = 'LOST')::text     AS lost_leads,
         COUNT(DISTINCT q.id) FILTER (WHERE q.status = 'SENT')::text    AS quotes_sent,
         COUNT(DISTINCT q.id) FILTER (WHERE q.status = 'ACCEPTED')::text AS quotes_accepted,
         COALESCE(SUM(q.total) FILTER (WHERE q.status = 'ACCEPTED'), 0)::text AS revenue_minor,
         COALESCE(SUM(q.total), 0)::text                                AS quotes_total_minor,
         COALESCE(AVG(l.estimated_value) / 100, 0)::text                AS avg_value
       FROM "leads" l
       LEFT JOIN "quotes" q ON q.lead_id = l.id
       WHERE l.company_id = $1 AND l.deleted_at IS NULL`,
      [payload.companyId]
    );

    const byStatus = await query<{ status: string; count: string }>(
      `SELECT status, count(*)::text AS count FROM "leads" WHERE company_id = $1 AND deleted_at IS NULL GROUP BY status`,
      [payload.companyId]
    );

    const monthly = await query<{ month: string; count: string }>(
      `SELECT to_char(date_trunc('month', created_at), 'YYYY-MM') AS month, count(*)::text AS count
       FROM "leads" WHERE company_id = $1 AND deleted_at IS NULL AND created_at >= now() - interval '6 months'
       GROUP BY 1 ORDER BY 1 ASC`,
      [payload.companyId]
    );

    const wonQuotes = await query<{ total: string; created_at: string }>(
      `SELECT total, accepted_at FROM "quotes" WHERE company_id = $1 AND status = 'ACCEPTED' ORDER BY accepted_at DESC LIMIT 5`,
      [payload.companyId]
    );

    const recent = await query<any>(
      `SELECT l.id, l.title, l.status, l.created_at, c.display_name AS contact_name
       FROM "leads" l LEFT JOIN "contacts" c ON c.id = l.contact_id
       WHERE l.company_id = $1 AND l.deleted_at IS NULL
       ORDER BY l.created_at DESC LIMIT 5`,
      [payload.companyId]
    );

    return json({
      kpi: {
        totalLeads: Number(kpi?.total_leads ?? 0),
        newLeads: Number(kpi?.new_leads ?? 0),
        wonLeads: Number(kpi?.won_leads ?? 0),
        lostLeads: Number(kpi?.lost_leads ?? 0),
        quotesSent: Number(kpi?.quotes_sent ?? 0),
        quotesAccepted: Number(kpi?.quotes_accepted ?? 0),
        revenueMinor: Number(kpi?.revenue_minor ?? 0),
        quotesTotalMinor: Number(kpi?.quotes_total_minor ?? 0),
        avgValue: Number(kpi?.avg_value ?? 0),
      },
      byStatus: byStatus.map((r) => ({ status: r.status, count: Number(r.count) })),
      monthly: monthly.map((r) => ({ month: r.month, count: Number(r.count) })),
      topQuotes: wonQuotes.map((r) => ({ total: Number(r.total ?? 0), acceptedAt: r.created_at })),
      recent: recent.map((r) => ({ id: r.id, title: r.title, status: r.status, contactName: r.contact_name, createdAt: r.created_at })),
    });
  } catch (err) {
    if (err instanceof Error && err.name === 'AuthError') return unauthorized(err.message);
    console.error('analytics GET error', err);
    return json({ error: 'Napaka analitike.' }, 500);
  }
}
