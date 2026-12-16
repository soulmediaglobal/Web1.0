-- Record where a sign-in location came from: the device (browser location, accurate)
-- or the IP address (approximate; often the ISP's or VPN relay's city).
begin;

alter table public.login_history
  add column location_source text check (location_source in ('device', 'ip'));

update public.login_history
set location_source = 'ip'
where location_source is null and (city is not null or country is not null);

commit;
