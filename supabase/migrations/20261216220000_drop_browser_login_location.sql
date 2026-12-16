-- Sign-in locations are filled server-side by the cms-login-location Edge Function since 1.12.0.
-- The browser-side RPC from 1.11.0 is no longer called; remove it so it cannot be used to write
-- arbitrary city/country values into one's own sign-in record.

begin;

drop function if exists public.cms_set_login_location(text, text);

commit;
