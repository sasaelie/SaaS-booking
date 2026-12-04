-- A fictional catalogue owned by the public demo only. Never copy participant records.
DO $demo$
DECLARE
  tenant constant uuid := '7c9a13a2-82db-4e1f-ab96-663fb7eaa4ad';
  pottery constant uuid := '837ba510-9951-46c0-a828-b79e3184032b';
  movement constant uuid := 'ab566227-7480-4bdb-97cf-f448b42093da';
  demo_slug constant text := 'ateliers-mtvc-demo';
BEGIN
  INSERT INTO booking_public_test.organizations(id,name,slug,timezone,stripe_ready,merchant_account_id)
    VALUES (tenant,'Les ateliers MTVC',demo_slug,'Europe/Brussels',true,'acct_simulation')
    ON CONFLICT (id) DO NOTHING;
  IF NOT EXISTS (SELECT FROM booking_public_test.organizations WHERE id=tenant AND slug=demo_slug AND merchant_account_id='acct_simulation') THEN
    RAISE EXCEPTION 'Unexpected demo organization';
  END IF;
  INSERT INTO booking_public_test.organization_access(organization_id,complimentary,status)
    VALUES (tenant,true,'ACTIVE') ON CONFLICT (organization_id) DO NOTHING;
  INSERT INTO booking_public_test.activities(id,organization_id,name,description,price_cents,audience_policy,payment_mode,address)
    VALUES (pottery,tenant,'Une parenthèse céramique','Façonnez un bol à la main. Le matériel est inclus dans cet atelier fictif.',3000,'ADULTS_ONLY','STRIPE','Atelier fictif de la démonstration MTVC'),
           (movement,tenant,'Bouger en plein air','Une séance collective de mouvement doux, accessible à tous les niveaux.',1500,'ADULTS_ONLY','STRIPE','Parc fictif de la démonstration MTVC')
    ON CONFLICT (id) DO NOTHING;
  INSERT INTO booking_public_test.time_slots(organization_id,activity_id,day_of_week,start_time_local,end_time_local,capacity)
    SELECT tenant,course.id,day.number,course.start_time,course.end_time,course.places
    FROM (VALUES (pottery,'10:00','12:00',8),(movement,'14:00','15:00',12)) AS course(id,start_time,end_time,places)
    CROSS JOIN generate_series(0,6) AS day(number)
    ON CONFLICT (activity_id,day_of_week,start_time_local) DO NOTHING;
  INSERT INTO booking_public_test.publication(organization_id,slug,enabled)
    VALUES (tenant,demo_slug,true) ON CONFLICT (organization_id) DO NOTHING;
END $demo$;
