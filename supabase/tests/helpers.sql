-- Helpers shared by the checks. They run as the API roles do, so they are plain functions of the
-- 'tests' schema that every role may execute.

create schema tests;
grant usage on schema tests to public;

-- True when the statement is refused for lack of permission, as the API roles are.
create function tests.denied(stmt text) returns boolean
  language plpgsql
  as $$
begin
  execute stmt;
  return false;
exception when insufficient_privilege then
  return true;
end $$;

-- True when the statement breaks a check of the table.
create function tests.breaks_check(stmt text) returns boolean
  language plpgsql
  as $$
begin
  execute stmt;
  return false;
exception when check_violation then
  return true;
end $$;

create function tests.rows_changed(stmt text) returns integer
  language plpgsql
  as $$
declare n integer;
begin
  execute stmt;
  get diagnostics n = row_count;
  return n;
end $$;

grant execute on all functions in schema tests to public;
