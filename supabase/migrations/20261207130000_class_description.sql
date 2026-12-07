-- A short "About this class" note the teacher writes (what to bring, consultation hours, rules...).
alter table public.classes add column if not exists description text;
alter table public.classes drop constraint if exists classes_description_len;
alter table public.classes add constraint classes_description_len check (char_length(description) <= 1000);
