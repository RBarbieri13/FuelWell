# Supabase Migration Manifest

Generated: 2026-12-05T18:46:06.217Z
Source: `supabase/migrations`
Migration count: 46

This manifest is the review artifact for the W2 schema apply path. It records migration order and SHA-256 checksums without containing credentials or live database data.

## Migration Order

| Order | Version | Name | SHA-256 | Safety notes |
|---:|---|---|---|---|
| 1 | `20260611180000` | `base_schema` | `ba27607b31e22601608cc734edcb64e56e347a2a3f4814e256531464b7239b46` | missing tracking insert; idempotency signals; alters table; security definer function |
| 2 | `20260611180100` | `coach_tables` | `713a5fe34810159f04051d42320d836851533c89984f2a6a3e61f690fa541d17` | missing tracking insert; idempotency signals; destructive statement present; alters table |
| 3 | `20260612120000` | `profiles_preferences_jsonb` | `9cd42166829408bec6ec83b320fa6d32e83b43e878d51a39bd6792480ebbecb3` | missing tracking insert; idempotency signals; alters table |
| 4 | `20260612170000` | `goal_loop_integrations` | `e852074f07b31a6ff1b028f51567a47148ff5fc6ca4ee1bd6770200bd7e83016` | missing tracking insert; idempotency signals; alters table |
| 5 | `20260620170000` | `coach_knowledge_bases` | `91feb284c548d3b48ab665648b742d7815f00bc2f5fcc8583e01794ab4611c07` | missing tracking insert; idempotency signals; alters table |
| 6 | `20260627042014` | `coach_uploaded_artifacts` | `0a83add2a2a42894d00db4b8303091b28fcfaf01d508abb2d479e5a70949ade4` | missing tracking insert; idempotency signals; destructive statement present; alters table |
| 7 | `20260627043000` | `tighten_coach_artifact_privileges` | `d6da40a0c21f87b3c8f41cdbae4cc2e925345310225eebe4f7176b18c6ab270a` | missing tracking insert; review idempotency; standard schema migration |
| 8 | `20260712200713` | `fitness_grocery_foundation` | `b23ff108c61585570ac29c58b7f2df54c9b15a2d1cc207e6883bfcb4b29262db` | missing tracking insert; review idempotency; destructive statement present; alters table |
| 9 | `20260712213000` | `body_log_entries` | `34ae386cb76d832b157a9b751ddb80cab5593e5b2cb109045791782730cc10cb` | missing tracking insert; review idempotency; destructive statement present; alters table |
| 10 | `20260715210000` | `grant_anon_select_for_live_probe` | `241f77924fa38d10a198c384df68e6c787a8d4045ae77fb50510e3abb299339c` | missing tracking insert; review idempotency; standard schema migration |
| 11 | `20260809173000` | `account_controls_and_authenticated_grants` | `d1ff2f03f31e09211f4e4788e189845c798ea45130c1a37bee079ba5ba903f26` | missing tracking insert; review idempotency; delete statement present; security definer function |
| 12 | `20260809174000` | `coach_confirmation_uses` | `8e336cc87bafcaa017b1636d7e020305814bf5d7c54d4be937dbbdf8f6cb550f` | missing tracking insert; idempotency signals; destructive statement present; alters table |
| 13 | `20260809174500` | `account_delete_confirmation_uses` | `3ef77c6c6f996fa41f2cf256b32e9a83f9b52b753eb7fefb2c5a78325d5a7c40` | missing tracking insert; idempotency signals; destructive statement present; alters table |
| 14 | `20260810014631` | `user_weekly_meal_plans` | `78fff108b5a71a5c5ab75d8c3c50217f2262c72f2195e6c0042398598b7b6ca2` | missing tracking insert; review idempotency; destructive statement present; alters table |
| 15 | `20260810040034` | `server_authoritative_user_app_state` | `d043d58620005b85b4e605f1718ed2a2a581f39b3fbb3c540dcb87ff47bc68c8` | missing tracking insert; review idempotency; destructive statement present; alters table |
| 16 | `20260810172000` | `release_security_hardening` | `a7aab17a6c0f6a7e315717f898aa58db107b58b21a7f92de983b8ebfafd86d4f` | missing tracking insert; idempotency signals; standard schema migration |
| 17 | `20261118000000` | `coach_knowledge_authority` | `342c0f2870e291668bb16f01799af4b03a5560d6f6a0817ed5728b008a96ba8c` | missing tracking insert; review idempotency; destructive statement present; alters table |
| 18 | `20261118000150` | `coach_undo_storage` | `e6a1fd7b64bea34b4eb14b1f31215b605385b1ebe18c877a3c702c59f1cc1099` | missing tracking insert; idempotency signals; delete statement present; alters table; security definer function |
| 19 | `20261118000200` | `coach_atomic_confirmations` | `011f157e2bc91a6bb9008fdce8c9470bb2bd0c98c3e1cc76d1177b96258d9563` | missing tracking insert; idempotency signals; destructive statement present; delete statement present; alters table; security definer function |
| 20 | `20261118090000` | `coach_paid_usage` | `a140733f6897230654b9470b134add458d26d1e04260c9dc6021cfb55d9340ec` | missing tracking insert; idempotency signals; destructive statement present; alters table |
| 21 | `20261118093000` | `marketing_signup_capture` | `4f1821998e946300912ac4f0818d1d679ec450a1c14fd45b7fb60ec6d1c02c48` | missing tracking insert; idempotency signals; touches founders_100; destructive statement present; alters table; security definer function |
| 22 | `20261120000100` | `goal_target_policy` | `eddf45681b756f7f2d6774d21276b3fa1174c89c8bc67ecf8a3c79ef14532401` | missing tracking insert; review idempotency; alters table |
| 23 | `20261120000200` | `photo_network_limit` | `f0ac34ea1c5a64f1c94bd2a6b6bcf86116cea09169108291edc1dfe00779a047` | missing tracking insert; idempotency signals; delete statement present; alters table; security definer function |
| 24 | `20261120001100` | `owner_relationships` | `8ccb9b329e0d0018bb7d5d95ec795fb8a333597d92c3006e93562b602e852b20` | missing tracking insert; idempotency signals; alters table |
| 25 | `20261120001200` | `local_coach_days` | `7e26d5af376c563a72f361d5751948641d00d0976d9a4e2cf4e115eaab9c66d4` | missing tracking insert; review idempotency; security definer function |
| 26 | `20261120001300` | `log_transactions` | `dbf24d7a1c5f5a78e12bec71b0278e9ebd9893afc201d999bd1de353705a1e90` | missing tracking insert; idempotency signals; delete statement present; alters table; security definer function |
| 27 | `20261120001400` | `coach_tool_transactions` | `c7f03a1593ab2f06f8ba0441a2132912f4e3c74a366ec677c5dad41d07f493fd` | missing tracking insert; idempotency signals; delete statement present; alters table; security definer function |
| 28 | `20261120001500` | `goal_context_transactions` | `a745a5743ffd2fae931a36e2942e4754b1d8107758a5c167b3ff6669571b7d27` | missing tracking insert; idempotency signals; standard schema migration |
| 29 | `20261120001600` | `coach_incident_outbox` | `a1e53d23dd0b7c58fcb6843be2ea99b6bde330fe32e2c1f2e88bb41cd0793b99` | missing tracking insert; idempotency signals; delete statement present; alters table; security definer function |
| 30 | `20261120110000` | `marketing_signup_delivery` | `7ba0d4456bde82d7ca0763a096c5b03155593d015f1f470619f66d5fa5e9a4b0` | missing tracking insert; idempotency signals; touches founders_100; destructive statement present; delete statement present; alters table; security definer function |
| 31 | `20261120110100` | `legacy_account_commerce` | `cdc8e3251902885afb253b742101bc011a2c4584cfddc957c90799a2b6f0184c` | missing tracking insert; idempotency signals; touches founders_100; destructive statement present; security definer function |
| 32 | `20261120110200` | `account_storage_lifecycle` | `cecd12c41db0ab246218936251c5325ccb5b1e44a10ea5ba749d6543829ecacb` | missing tracking insert; review idempotency; touches founders_100; delete statement present; security definer function |
| 33 | `20261120121500` | `release_probe_observations` | `d6be27df99bcd3b687a84fb96ed89bc34f3e4326dc86140cfc5dca09dff1648a` | missing tracking insert; idempotency signals; alters table |
| 34 | `20261203090000` | `coach_release_usage` | `1cd94c72d2c352c66bda5fbb1c6cd17b402269d1c9c39533bd708a0b1e0da2db` | missing tracking insert; review idempotency; delete statement present; security definer function |
| 35 | `20261203090100` | `coach_spend_survives_account_deletion` | `a0068cb162937c3b0801ebaa13c28c7a9ea2d23a958a423c93347511e905d4fd` | missing tracking insert; review idempotency; touches founders_100; delete statement present; alters table; security definer function |
| 36 | `20261203090200` | `drop_redundant_single_column_fks` | `a62423a6552b845daf2daba9a66a480e3e17ef7fe77a6d6984a401b08fa0a40b` | missing tracking insert; review idempotency; alters table |
| 37 | `20261203100000` | `owner_keys_for_remaining_references` | `df204d5e768eaadd863f3f7f965f203e68e2c4acb6e59b5c61b714a21bd3000d` | missing tracking insert; idempotency signals; alters table |
| 38 | `20261203100100` | `goal_macro_energy_rule` | `3c0275e85c23edb180a4b0f539db59da02c7aa7c56142bcb09bce4fbb42c4d46` | missing tracking insert; review idempotency; standard schema migration |
| 39 | `20261203100200` | `purge_detached_coach_spend` | `f1d52e065bbab99fc735d675a423f643611d35ee2c834b24d022cee145628f76` | missing tracking insert; review idempotency; delete statement present; security definer function |
| 40 | `20261203100300` | `audit_coach_receipt_replays` | `8f815f1f94b0c486f9697d01aa746df663ec26d5fe2b5da2bc25f7eb0129b52e` | missing tracking insert; idempotency signals; delete statement present; security definer function |
| 41 | `20261203110000` | `coach_release_keeps_the_hold` | `b3eb30cbbd864db06ec2e8367fa6dc90ee4c74e6dd93d038391247b301908e81` | missing tracking insert; idempotency signals; delete statement present; alters table; security definer function |
| 42 | `20261203110100` | `unlink_detached_coach_holds` | `5322480efaf5f8d25bbab535159efec20e0d228595385b1f0379021f77f30e07` | missing tracking insert; review idempotency; security definer function |
| 43 | `20261203120000` | `coach_incident_trace_and_edited_meal_source` | `3d916ad85440e8ec5671c487b4f27c8848f50a9f7c2def059c6e53cdc8eff04c` | missing tracking insert; idempotency signals; security definer function |
| 44 | `20261203130000` | `goal_writes_through_the_server` | `fb60302130dc6e5891b3186b8da6d1e6fcdedb1027a2acfd4ce9834a4e9f3ffe` | missing tracking insert; idempotency signals; destructive statement present; delete statement present; alters table; security definer function |
| 45 | `20261203140000` | `coach_photo_review_commit` | `bc78cb9eb8d94c734278a7bd13a850604e4284fe5abebca4ddae70b6595d0fc8` | missing tracking insert; idempotency signals; security definer function |
| 46 | `20261205120000` | `coach_default_plan_enrolment` | `aba169a95218026a79064e76ea26abfa409df2d6c659a96852a5adbee28e2e65` | missing tracking insert; idempotency signals; alters table; security definer function |

## Apply Guardrails

- Run `tools/supabase/generate-migration-manifest.mjs --write` before applying migrations.
- Run `tools/supabase/apply-migrations.sh plan` before any apply.
- For production, export `founders_100` first and require Robert approval before `FUELWELL_SUPABASE_ALLOW_PRODUCTION_APPLY=1`.
- After apply, rerun the staging schema evidence probe and kill-switch drill.
