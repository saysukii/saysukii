-- an invoice sent on its own that's been paid books its lead, the same as a proposal's. leads paid
-- before that rule (an invoice paid, the lead still waiting) are booked now. closed leads stay closed.
update public.inquiries as i
set status = 'booked',
    booked_at = coalesce(i.booked_at, paid.first_paid)
from (
  select inquiry_id, min(coalesce(paid_at, updated_at, created_at)) as first_paid
  from public.inquiry_invoices
  where paid_cents > 0
  group by inquiry_id
) as paid
where i.id = paid.inquiry_id
  and i.status not in ('booked', 'closed');
