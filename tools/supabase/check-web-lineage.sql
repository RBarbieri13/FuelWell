-- Inspect only catalog metadata. Existing tables must have their original web
-- shape before the runner can treat CREATE TABLE IF NOT EXISTS as a no-op.
do $$
declare
  missing_columns text;
begin
  select string_agg(format('%I.%I', required.table_name, required.column_name), ', ' order by required.table_name)
  into missing_columns
  from (values
    ('profiles', 'calorie_target'),
    ('meals', 'meal_type'),
    ('grocery_items', 'grocery_list_id'),
    ('recipes', 'name'),
    ('foods', 'calories_per_serving'),
    ('coach_messages', 'conversation_id'),
    ('coach_messages', 'content_jsonb')
  ) as required(table_name, column_name)
  where to_regclass(format('public.%I', required.table_name)) is not null
    and not exists (
      select 1 from information_schema.columns c
      where c.table_schema = 'public' and c.table_name = required.table_name and c.column_name = required.column_name
    );
  if missing_columns is not null then
    raise exception 'Existing tables are missing web schema columns: %. Review target lineage before applying migrations.', missing_columns;
  end if;
end $$;
