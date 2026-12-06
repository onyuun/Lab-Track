-- The room a class meets in, typed by the teacher (e.g. "NGE 205").
alter table public.classes add column if not exists room text check (room is null or length(room) <= 40);
