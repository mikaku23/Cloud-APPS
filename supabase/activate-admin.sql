-- AURA Cloud does not need an extra admin allow-list table.
-- Create exactly one trusted user manually in Supabase Dashboard > Authentication > Users.
-- Then disable public sign-ups in Authentication > Settings > User Signups.
-- Verify that an Auth user exists:
select id, email, created_at
from auth.users
order by created_at desc;

-- The app uses Supabase Auth + RLS. Every row and storage object is isolated
-- to auth.uid() (the signed-in owner's UUID). Do not add service_role to the browser.
