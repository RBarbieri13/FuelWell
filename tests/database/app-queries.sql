-- Executes the application's own queries against the migrated schema: every table the app
-- reads or writes with the real column list, and every RPC with the real argument names,
-- each as the database role the app uses (a signed-in member, the service key, or the
-- public key). A missing relation, column, function or grant fails here. The row-level
-- content is not under test; use the other fixtures for behaviour.
-- tests/unit/dat-04-05-app-query-coverage.test.ts fails when src/ names a table or RPC
-- that is not listed below, or selects or writes a column that no statement below selects
-- from or writes to the same table, or filters or orders on a column no statement below
-- names on that table, or upserts on a conflict target no statement below uses, or calls an
-- RPC with argument names no call below uses, so new queries must be added to this file.
begin;
insert into auth.users(id,email) values
  ('f0000000-0000-4000-8000-00000000000f','app-queries@example.invalid');
insert into public.coach_conversations(id,user_id) values
  ('f1000000-0000-4000-8000-000000000001','f0000000-0000-4000-8000-00000000000f');
insert into public.coach_billing_plans values ('f2000000-0000-4000-8000-000000000001',100,60,true);
insert into public.coach_billing_members values ('f0000000-0000-4000-8000-00000000000f','f2000000-0000-4000-8000-000000000001');
insert into public.coach_provider_rates values ('app-queries-model',90000,100,1000,null);

create temp table app_queries(position serial, label text, role text, sql text, allowed text default '');
-- label 'table-name' or 'rpc:function-name'; allowed lists extra SQLSTATEs a business rule may raise.
insert into app_queries(label, role, sql, allowed) values
  -- Reads and writes made with the member's session
  ('profiles','authenticated',$q$select display_name, goal, activity_level, dietary_preference, weight_kg, height_cm from public.profiles where id = auth.uid()$q$,''),
  ('profiles','authenticated',$q$select calorie_target, protein_target, carbs_target, fat_target, goal from public.profiles where id = auth.uid()$q$,''),
  ('profiles','authenticated',$q$select display_name, calorie_target, protein_target, carbs_target, fat_target, onboarding_complete, goal, dietary_preference, allergies from public.profiles where id = auth.uid()$q$,''),
  ('profiles','authenticated',$q$select display_name, calorie_target, protein_target, carbs_target, fat_target, goal, activity_level, weight_kg, height_cm, onboarding_complete from public.profiles where id = auth.uid()$q$,''),
  ('profiles','authenticated',$q$select display_name, preferences_jsonb, date_of_birth, gender, height_cm, weight_kg, activity_level, goal, dietary_preference, allergies, meals_per_day, experience_level from public.profiles where id = auth.uid()$q$,''),
  ('profiles','authenticated',$q$select display_name, goal, activity_level, dietary_preference, weight_kg, height_cm, allergies, meals_per_day, experience_level, preferences_jsonb from public.profiles where id = auth.uid()$q$,''),
  ('profiles','authenticated',$q$select display_name, meals_per_day, experience_level, goal, activity_level, dietary_preference, weight_kg, height_cm, preferences_jsonb, allergies, calorie_target, protein_target, carbs_target, fat_target from public.profiles where id = auth.uid()$q$,''),
  ('profiles','authenticated',$q$select preferences_jsonb from public.profiles where id = auth.uid()$q$,''),
  ('profiles','authenticated',$q$select goal from public.profiles where id = auth.uid()$q$,''),
  ('profiles','authenticated',$q$select * from public.profiles where id = auth.uid()$q$,''),
  ('profiles','authenticated',$q$update public.profiles set display_name = 'App', date_of_birth = '1990-01-01', gender = 'other', height_cm = 170, weight_kg = 70, activity_level = 'moderate', goal = 'maintain', dietary_preference = 'none', allergies = array['none'], meals_per_day = 3, experience_level = 'beginner', preferences_jsonb = '{}' where id = auth.uid() returning id, display_name, date_of_birth, gender, height_cm, weight_kg, activity_level, goal, dietary_preference, allergies, meals_per_day, experience_level, calorie_target, protein_target, carbs_target, fat_target, onboarding_complete, preferences_jsonb$q$,''),
  ('daily_logs','authenticated',$q$select calories_consumed, protein_consumed, carbs_consumed, fat_consumed from public.daily_logs where user_id = auth.uid() and log_date = current_date$q$,''),
  ('daily_logs','authenticated',$q$select * from public.daily_logs where user_id = auth.uid() order by id limit 500$q$,''),
  ('meals','authenticated',$q$select m.id, m.meal_type, m.name, m.logged_at, i.id, i.custom_name, i.nutrition_source, i.servings, i.calories, i.protein, i.carbs, i.fat from public.meals m left join public.meal_items i on i.meal_id = m.id where m.user_id = auth.uid() and m.logged_at >= now() - interval '1 day' and m.logged_at < now() order by m.logged_at$q$,''),
  ('meals','authenticated',$q$select * from public.meals where user_id = auth.uid() order by id limit 500$q$,''),
  ('meal_items','authenticated',$q$select * from public.meal_items where meal_id in (select id from public.meals) order by id limit 500$q$,''),
  ('foods','authenticated',$q$select * from public.foods where created_by = auth.uid() order by id limit 500$q$,''),
  ('recipes','authenticated',$q$select * from public.recipes where user_id = auth.uid() order by id limit 500$q$,''),
  ('recipe_ingredients','authenticated',$q$select * from public.recipe_ingredients where recipe_id in (select id from public.recipes) order by id limit 500$q$,''),
  ('recipe_quality_status','authenticated',$q$select * from public.recipe_quality_status where recipe_id in (select id from public.recipes) order by recipe_id limit 500$q$,''),
  ('user_goals','authenticated',$q$select * from public.user_goals where user_id = auth.uid() order by id limit 500$q$,''),
  ('progress_photos','authenticated',$q$select * from public.progress_photos where user_id = auth.uid() order by id limit 500$q$,''),
  ('ai_conversations','authenticated',$q$select * from public.ai_conversations where user_id = auth.uid() order by id limit 500$q$,''),
  ('coach_conversations','authenticated',$q$select * from public.coach_conversations where user_id = auth.uid() order by id limit 500$q$,''),
  ('coach_conversations','authenticated',$q$select id from public.coach_conversations where id = 'f1000000-0000-4000-8000-000000000001' and user_id = auth.uid() and archived_at is null$q$,''),
  ('coach_conversations','authenticated',$q$select id from public.coach_conversations where user_id = auth.uid() and archived_at is null order by started_at desc limit 1$q$,''),
  ('coach_conversations','authenticated',$q$insert into public.coach_conversations(user_id) values (auth.uid()) returning id$q$,''),
  ('coach_messages','authenticated',$q$insert into public.coach_messages(id, conversation_id, role, content_jsonb, tool_calls_jsonb, artifacts_jsonb, model, tokens_in, tokens_out) values ('f3000000-0000-4000-8000-000000000001', 'f1000000-0000-4000-8000-000000000001', 'user', '{"text":"hi"}', '[]', '[]', 'm', 0, 0) on conflict (id) do nothing$q$,''),
  ('coach_messages','authenticated',$q$select id, role, content_jsonb, artifacts_jsonb, created_at from public.coach_messages where conversation_id = 'f1000000-0000-4000-8000-000000000001' and created_at < now() order by created_at desc limit 31$q$,''),
  ('coach_messages','authenticated',$q$select * from public.coach_messages where conversation_id in (select id from public.coach_conversations) order by id limit 500$q$,''),
  ('coach_uploaded_artifacts','authenticated',$q$insert into public.coach_uploaded_artifacts(user_id, conversation_id, attachment_id, file_name, media_type, kind, size_bytes, storage_bucket, storage_path, text_excerpt, metadata_jsonb) values (auth.uid(), 'f1000000-0000-4000-8000-000000000001', 'a1', 'f.txt', 'text/plain', 'text', 1, 'coach-artifacts', null, null, '{}') on conflict (user_id, attachment_id) do nothing$q$,''),
  ('coach_uploaded_artifacts','authenticated',$q$select id, file_name, media_type, kind, size_bytes, storage_path, created_at from public.coach_uploaded_artifacts where user_id = auth.uid() order by created_at desc limit 50$q$,''),
  ('coach_uploaded_artifacts','authenticated',$q$select * from public.coach_uploaded_artifacts where user_id = auth.uid() order by id limit 500$q$,''),
  ('coach_usage','authenticated',$q$select * from public.coach_usage where user_id = auth.uid() order by id limit 500$q$,''),
  ('coach_audit','authenticated',$q$select id, correlation_id, tool, result_summary, ts from public.coach_audit where user_id = auth.uid() order by ts desc limit 50$q$,''),
  ('coach_audit','authenticated',$q$select * from public.coach_audit where user_id = auth.uid() order by id limit 500$q$,''),
  ('goal_plans','authenticated',$q$select id, primary_goal, goal_reason, target_weight_kg, weekly_rate_kg, protein_strategy, training_priority, calorie_floor, calorie_ceiling, macro_targets, adaptation_policy, status, updated_at from public.goal_plans where user_id = auth.uid() and status = 'active'$q$,''),
  ('goal_plans','authenticated',$q$select * from public.goal_plans where user_id = auth.uid() order by id limit 500$q$,''),
  ('goal_events','authenticated',$q$select * from public.goal_events where user_id = auth.uid() order by id limit 500$q$,''),
  ('connected_accounts','authenticated',$q$select * from public.connected_accounts where user_id = auth.uid() order by id limit 500$q$,''),
  ('integration_daily_summaries','authenticated',$q$select provider, summary_date, steps, active_calories, sleep_hours, stress_level, body_battery, recovery_label, workout_planned, raw_jsonb, updated_at from public.integration_daily_summaries where user_id = auth.uid() and provider = 'garmin' and summary_date = current_date$q$,''),
  ('integration_daily_summaries','authenticated',$q$select * from public.integration_daily_summaries where user_id = auth.uid() order by id limit 500$q$,''),
  ('daily_goal_contexts','authenticated',$q$select * from public.daily_goal_contexts where user_id = auth.uid() order by id limit 500$q$,''),
  ('workout_sessions','authenticated',$q$select s.id, s.idempotency_key, s.workout_library_id, s.title, s.session_date, s.started_at, s.duration_minutes, s.calories_burned, s.source, s.notes, e.id, e.name, e.position, e.target_sets, e.target_reps, t.set_number, t.reps, t.weight_kg from public.workout_sessions s left join public.workout_exercises e on e.workout_session_id = s.id left join public.workout_sets t on t.workout_exercise_id = e.id where s.user_id = auth.uid() and s.session_date = current_date order by s.created_at$q$,''),
  ('workout_sessions','authenticated',$q$select * from public.workout_sessions where user_id = auth.uid() order by id limit 500$q$,''),
  ('workout_exercises','authenticated',$q$select * from public.workout_exercises where workout_session_id in (select id from public.workout_sessions) order by id limit 500$q$,''),
  ('workout_sets','authenticated',$q$select * from public.workout_sets where workout_exercise_id in (select id from public.workout_exercises) order by id limit 500$q$,''),
  ('activity_entries','authenticated',$q$select idempotency_key, activity_date, activity_type, source, started_at, duration_minutes, calories_burned, distance_meters, metadata, notes from public.activity_entries where user_id = auth.uid() and activity_date = current_date order by created_at$q$,''),
  ('activity_entries','authenticated',$q$select * from public.activity_entries where user_id = auth.uid() order by id limit 500$q$,''),
  ('grocery_lists','authenticated',$q$select id from public.grocery_lists where user_id = auth.uid() and list_date = current_date and name = 'Coach grocery list'$q$,''),
  ('grocery_lists','authenticated',$q$select * from public.grocery_lists where user_id = auth.uid() order by id limit 500$q$,''),
  ('grocery_items','authenticated',$q$select id, name, quantity, unit, quantity_text, category, checked, position, notes from public.grocery_items where user_id = auth.uid() and grocery_list_id in (select id from public.grocery_lists) order by position$q$,''),
  ('grocery_items','authenticated',$q$select * from public.grocery_items where grocery_list_id in (select id from public.grocery_lists) order by id limit 500$q$,''),
  ('body_log_entries','authenticated',$q$select entry_date, weight_kg, mood, water_ml from public.body_log_entries where user_id = auth.uid() order by entry_date, recorded_at$q$,''),
  ('body_log_entries','authenticated',$q$insert into public.body_log_entries(user_id, idempotency_key, entry_date, weight_kg, mood, water_ml, recorded_at, updated_at) values (auth.uid(), gen_random_uuid(), current_date, 70, null, null, now(), now()) on conflict (user_id, entry_date) do update set weight_kg = excluded.weight_kg$q$,''),
  ('body_log_entries','authenticated',$q$select weight_kg, mood, water_ml from public.body_log_entries where user_id = auth.uid() and entry_date = current_date$q$,''),
  ('body_log_entries','authenticated',$q$select * from public.body_log_entries where user_id = auth.uid() order by id limit 500$q$,''),
  ('user_weekly_meal_plans','authenticated',$q$insert into public.user_weekly_meal_plans(user_id, week_start, plan_days) values (auth.uid(), date_trunc('week', current_date)::date, '[]') on conflict (user_id, week_start) do update set plan_days = excluded.plan_days returning plan_days$q$,''),
  ('user_weekly_meal_plans','authenticated',$q$select plan_days from public.user_weekly_meal_plans where user_id = auth.uid() and week_start = date_trunc('week', current_date)::date$q$,''),
  ('user_weekly_meal_plans','authenticated',$q$select * from public.user_weekly_meal_plans where user_id = auth.uid() order by id limit 500$q$,''),
  ('user_app_state','authenticated',$q$insert into public.user_app_state(user_id, store_key, state_jsonb) values (auth.uid(), 'onboarding_draft', '{}') on conflict (user_id, store_key) do update set state_jsonb = excluded.state_jsonb returning state_jsonb$q$,''),
  ('user_app_state','authenticated',$q$select state_jsonb from public.user_app_state where user_id = auth.uid() and store_key = 'onboarding_draft'$q$,''),
  ('user_app_state','authenticated',$q$select * from public.user_app_state where user_id = auth.uid() order by store_key limit 500$q$,''),
  ('user_app_state','authenticated',$q$delete from public.user_app_state where user_id = auth.uid() and store_key = 'onboarding_draft'$q$,''),
  ('coach_knowledge_bases','authenticated',$q$select * from public.coach_knowledge_bases where user_id = auth.uid() order by user_id limit 500$q$,''),
  ('coach_knowledge_bases','authenticated',$q$select knowledge_jsonb from public.coach_knowledge_bases where source_version = 1 and user_id = auth.uid()$q$,''),
  ('coach_action_revisions','authenticated',$q$select revision from public.coach_action_revisions where user_id = auth.uid()$q$,''),
  ('account_delete_confirmation_uses','authenticated',$q$insert into public.account_delete_confirmation_uses(nonce_hash, user_id, expires_at) values ('app-queries', auth.uid(), now() + interval '5 minutes')$q$,''),
  -- Server-side work with the service key
  ('coach_knowledge_bases','service_role',$q$insert into public.coach_knowledge_bases(user_id, knowledge_jsonb, source_version, updated_at) values ('f0000000-0000-4000-8000-00000000000f', '{}', 1, now()) on conflict (user_id) do update set knowledge_jsonb = excluded.knowledge_jsonb$q$,''),
  ('coach_audit','service_role',$q$insert into public.coach_audit(user_id, correlation_id, tool, args_jsonb, result_summary) values ('f0000000-0000-4000-8000-00000000000f', gen_random_uuid(), 'app-queries', '{}', 'ok')$q$,''),
  ('coach_confirmation_uses','service_role',$q$select consumed_at from public.coach_confirmation_uses where user_id = 'f0000000-0000-4000-8000-00000000000f' and nonce_hash = 'none'$q$,''),
  ('coach_audit','service_role',$q$select result_summary from public.coach_audit where user_id = 'f0000000-0000-4000-8000-00000000000f' and tool = 'delete_meal' and ts = now() and result_summary in ('mutation-saved','cancelled-confirmation') limit 2$q$,''),
  ('coach_audit','service_role',$q$select id from public.coach_audit where user_id = 'f0000000-0000-4000-8000-00000000000f' and tool = 'log_meal' and result_summary = 'receipt-replayed' and args_jsonb->>'request_id' = 'none' and ts > now() - interval '1 minute' limit 1$q$,''),
  ('coach_action_revisions','service_role',$q$select revision from public.coach_action_revisions where user_id = 'f0000000-0000-4000-8000-00000000000f'$q$,''),
  ('coach_tool_receipts','service_role',$q$select conversation_id, tool, input_hash, result from public.coach_tool_receipts where user_id = 'f0000000-0000-4000-8000-00000000000f' and request_id = gen_random_uuid() and expires_at > now()$q$,''),
  ('coach_workout_drafts','service_role',$q$select state from public.coach_workout_drafts where user_id = 'f0000000-0000-4000-8000-00000000000f' and conversation_id = 'f1000000-0000-4000-8000-000000000001' and expires_at > now()$q$,''),
  ('release_probe_observations','service_role',$q$insert into public.release_probe_observations(deployment, provider, database_ok, provider_ok, failure_class) values ('app-queries', 'anthropic', true, true, null) returning id, checked_at, database_ok, provider_ok, failure_class, workflow_at$q$,''),
  ('release_probe_observations','service_role',$q$select id, checked_at, database_ok, provider_ok, failure_class, workflow_at from public.release_probe_observations where deployment = 'app-queries' and provider = 'anthropic' order by checked_at desc limit 1$q$,''),
  ('release_probe_observations','service_role',$q$update public.release_probe_observations set workflow_at = clock_timestamp() where deployment = 'app-queries' and workflow_at is null$q$,''),
  ('founders_welcome_deliveries','service_role',$q$update public.founders_welcome_deliveries set state = 'sent', updated_at = now() where id = gen_random_uuid()$q$,''),
  ('coach_billing_plans','service_role',$q$select * from public.coach_billing_plans$q$,''),
  ('coach_billing_members','service_role',$q$select * from public.coach_billing_members$q$,''),
  ('coach_provider_rates','service_role',$q$select * from public.coach_provider_rates$q$,''),
  ('coach_usage_reservations','service_role',$q$select * from public.coach_usage_reservations$q$,'');

insert into app_queries(label, role, sql, allowed) values
  ('rpc:merge_own_profile_preferences','authenticated',$q$select public.merge_own_profile_preferences(patch => '{"units":"metric"}'::jsonb)$q$,''),
  ('rpc:own_coach_object_paths','authenticated',$q$select * from public.own_coach_object_paths(after_path => '')$q$,''),
  ('rpc:own_additional_export_records','authenticated',$q$select public.own_additional_export_records()$q$,''),
  ('rpc:apply_log_change','authenticated',$q$select public.apply_log_change(p_owner => auth.uid(), p_day => current_date, p_zone => 'UTC', p_kind => 'save_meal', p_value => jsonb_build_object('id','f4000000-0000-4000-8000-000000000001','name','Lunch','mealType','lunch','loggedAt',(current_date::timestamp at time zone 'UTC' + interval '12 hours')::text,'items',jsonb_build_array(jsonb_build_object('id','f4100000-0000-4000-8000-000000000001','name','Rice','calories',200,'protein',4,'carbs',40,'fat',1,'servings',1,'nutritionSource','manual'))), p_revision => null, p_request => gen_random_uuid())$q$,''),
  ('rpc:apply_log_change','authenticated',$q$select public.apply_log_change(p_owner => auth.uid(), p_day => current_date, p_zone => 'UTC', p_kind => 'delete_meal', p_value => '{"mealId":"f4000000-0000-4000-8000-000000000001"}'::jsonb, p_revision => null, p_request => gen_random_uuid())$q$,''),
  -- Goal targets and onboarding_complete are written by the server with the service key (20261203130000):
  -- it reads the stored state, then saves with that state as the value the change was judged against.
  ('rpc:goal_target_state','service_role',$q$select public.goal_target_state(p_owner => 'f0000000-0000-4000-8000-00000000000f')$q$,''),
  ('rpc:save_profile_targets_with_history','service_role',$q$select public.save_profile_targets_with_history(p_owner => 'f0000000-0000-4000-8000-00000000000f', p_targets => '{"calories":2000,"protein":120,"carbs":200,"fat":60}'::jsonb, p_before => public.goal_target_state('f0000000-0000-4000-8000-00000000000f'), p_confirmed => false, p_complete_onboarding => true, p_reason => 'fixture', p_key => gen_random_uuid())$q$,''),
  ('rpc:save_goal_with_history','service_role',$q$select public.save_goal_with_history(p_owner => 'f0000000-0000-4000-8000-00000000000f', p_goal => '{"id":"goal-default-1","primaryGoal":"lose","goalReason":"fixture","proteinStrategy":"standard","trainingPriority":"general","calorieFloor":1500,"calorieCeiling":2500,"macroTargets":{"calories":2000,"protein":120,"carbs":200,"fat":60},"adaptationPolicy":"conservative","status":"active"}'::jsonb, p_before => public.goal_target_state('f0000000-0000-4000-8000-00000000000f'), p_confirmed => false, p_reason => 'fixture', p_key => gen_random_uuid())$q$,''),
  ('rpc:save_integration_with_summary','authenticated',$q$select public.save_integration_with_summary(p_owner => auth.uid(), p_summary => jsonb_build_object('provider','garmin','status','connected','date',current_date,'steps',1,'activeCalories',1,'sleepHours',7,'stressLevel','low','bodyBattery',50,'recoveryLabel','ready','workoutPlanned','rest','lastSyncAt',now()))$q$,''),
  ('rpc:founders_claimed_count','anon',$q$select public.founders_claimed_count()$q$,''),
  ('rpc:capture_marketing_signup','service_role',$q$select public.capture_marketing_signup(signup_email => 'app-queries@example.invalid', signup_name => null, signup_source => 'signup', caller_hash => repeat('c', 64), recipient_hash => repeat('d', 64))$q$,''),
  ('rpc:coach_check_photo_network','service_role',$q$select public.coach_check_photo_network(p_user => 'f0000000-0000-4000-8000-00000000000f', p_network => repeat('a', 64))$q$,''),
  ('rpc:coach_reserve_usage','service_role',$q$select public.coach_reserve_usage(p_id => 'f5000000-0000-4000-8000-000000000001', p_user => 'f0000000-0000-4000-8000-00000000000f', p_operation => 'chat', p_model => 'app-queries-model', p_output_limit => 100, p_search_limit => 0, p_member_cap => 1000)$q$,''),
  ('rpc:coach_settle_usage','service_role',$q$select public.coach_settle_usage(p_id => 'f5000000-0000-4000-8000-000000000001', p_user => 'f0000000-0000-4000-8000-00000000000f', p_input => 10, p_output => 10, p_search => 0)$q$,''),
  ('rpc:coach_release_usage','service_role',$q$select public.coach_release_usage(p_id => gen_random_uuid(), p_user => 'f0000000-0000-4000-8000-00000000000f')$q$,''),
  ('rpc:read_coach_undo','service_role',$q$select public.read_coach_undo(p_owner => 'f0000000-0000-4000-8000-00000000000f', p_conversation => 'f1000000-0000-4000-8000-000000000001', p_revision => gen_random_uuid())$q$,''),
  ('rpc:commit_coach_confirmation_in_zone','service_role',$q$select public.commit_coach_confirmation_in_zone(p_zone => 'UTC', p_owner => 'f0000000-0000-4000-8000-00000000000f', p_conversation => 'f1000000-0000-4000-8000-000000000001', p_tool => 'delete_meal', p_nonce => 'app-queries', p_expires => now() + interval '1 minute', p_day => current_date, p_revision => (select revision from public.coach_action_revisions where user_id = 'f0000000-0000-4000-8000-00000000000f'), p_cancel => true, p_mutation => null, p_context => null)$q$,''),
  ('rpc:commit_coach_tool','service_role',$q$select public.commit_coach_tool(p_owner => 'f0000000-0000-4000-8000-00000000000f', p_conversation => 'f1000000-0000-4000-8000-000000000001', p_request => gen_random_uuid(), p_tool => 'log_meal', p_hash => 'h', p_revision => (select revision from public.coach_action_revisions where user_id = 'f0000000-0000-4000-8000-00000000000f'), p_day => current_date, p_zone => 'UTC', p_result => '{"persisted":false,"modelResult":{}}'::jsonb, p_context => null, p_workout => null, p_undo => null, p_grocery => null)$q$,''),
  ('rpc:commit_coach_photo_review','service_role',$q$select public.commit_coach_photo_review(p_owner => 'f0000000-0000-4000-8000-00000000000f', p_conversation => 'f1000000-0000-4000-8000-000000000001', p_request => gen_random_uuid(), p_tool => 'log_meal', p_hash => 'h', p_nonce => 'app-queries-photo', p_expires => now() + interval '1 minute', p_photo => gen_random_uuid(), p_cancel => true, p_revision => null, p_day => null, p_zone => 'UTC', p_result => null, p_context => null, p_undo => null)$q$,''),
  ('rpc:queue_coach_incident','service_role',$q$select public.queue_coach_incident(p_owner => 'f0000000-0000-4000-8000-00000000000f', p_trace => gen_random_uuid(), p_incident => '{}'::jsonb)$q$,''),
  -- Raises 42501 for an account with no fresh confirmation; that still proves the signature.
  ('rpc:finish_confirmed_account_deletion','service_role',$q$select public.finish_confirmed_account_deletion(account_id => gen_random_uuid(), confirmation_hash => 'none')$q$,'42501');
-- The release preflight reads these tables with the public key (the first group) or the
-- service key (the second) and expects zero rows without an error.
insert into app_queries(label, role, sql)
  select t, 'anon', format('select * from public.%I limit 0', t) from unnest(array['profiles','meals','workout_sessions',
    'grocery_lists','body_log_entries','goal_plans','integration_daily_summaries','daily_goal_contexts','coach_conversations',
    'coach_messages','coach_usage','coach_audit']) as t;
insert into app_queries(label, role, sql)
  select t, 'service_role', format('select * from public.%I limit 0', t) from unnest(array['coach_knowledge_bases',
    'coach_confirmation_uses','coach_action_revisions','coach_billing_plans','coach_billing_members','coach_provider_rates',
    'coach_usage_reservations','release_probe_observations']) as t;
-- Archiving ends the member's open conversations, so it runs after everything that needs one.
insert into app_queries(label, role, sql) values
  ('coach_conversations','authenticated',$q$update public.coach_conversations set archived_at = now() where user_id = auth.uid() and archived_at is null$q$);

do $$
declare
  q record;
  claims text;
  failures text := '';
begin
  for q in select * from app_queries order by position loop
    claims := case q.role
      when 'authenticated' then '{"sub":"f0000000-0000-4000-8000-00000000000f","role":"authenticated"}'
      else json_build_object('role', q.role)::text end;
    begin
      perform set_config('request.jwt.claims', claims, true);
      execute format('set local role %I', q.role);
      execute q.sql;
      reset role;
    exception when others then
      reset role;
      if position(sqlstate in q.allowed) = 0 then
        failures := failures || E'\n' || q.label || ' as ' || q.role || ' [' || sqlstate || '] ' || sqlerrm;
      end if;
    end;
  end loop;
  if failures <> '' then raise exception 'Application queries failed against the migrated schema:%', failures; end if;
end $$;

rollback;
