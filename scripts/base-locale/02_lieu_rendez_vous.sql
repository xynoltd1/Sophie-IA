\set ON_ERROR_STOP on
begin;

-- Le lieu du rendez-vous : le métier propose, l'entreprise décide.
insert into auth.users (id, email) values ('77777777-7777-7777-7777-777777777777', 'cabinet@test.be');
insert into public.organizations (id, name, slug, country_code)
  values ('88888888-8888-8888-8888-888888888888', 'Cabinet Martin', 'cabinet-martin', 'BE');
insert into public.organization_members (organization_id, user_id, role, status)
  values ('88888888-8888-8888-8888-888888888888', '77777777-7777-7777-7777-777777777777', 'OWNER', 'ACTIVE');

insert into public.business_profiles (organization_id, custom_profession_label, address_line1, postal_code, city)
  values ('88888888-8888-8888-8888-888888888888', 'Dentiste', 'Grote Markt 1', '3700', 'Tongeren');

insert into public.sophie_configurations (organization_id, is_active, answer_mode)
  values ('88888888-8888-8888-8888-888888888888', true, 'ALWAYS');

insert into public.phone_numbers (organization_id, e164, is_active, is_test)
  values ('88888888-8888-8888-8888-888888888888', '+32460000001', true, false);

\echo '--- sans rien decider : la valeur de terrain, et l adresse composee'
select service_location, business_address
from public.sophie_runtime_for_number('+32460000001');

\echo '--- le metier dit « les deux » (garagiste), l entreprise n a rien dit'
update public.business_profiles
set profession_template_id = (select id from public.profession_templates where slug = 'garagiste')
where organization_id = '88888888-8888-8888-8888-888888888888';
select service_location from public.sophie_runtime_for_number('+32460000001');

\echo '--- l entreprise decide « au cabinet » : elle l emporte sur son metier'
update public.business_profiles
set service_location = 'AU_CABINET'
where organization_id = '88888888-8888-8888-8888-888888888888';
select service_location from public.sophie_runtime_for_number('+32460000001');

\echo '--- elle revient a « comme mon metier » : le metier reprend la main'
update public.business_profiles
set service_location = null
where organization_id = '88888888-8888-8888-8888-888888888888';
select service_location from public.sophie_runtime_for_number('+32460000001');

rollback;
