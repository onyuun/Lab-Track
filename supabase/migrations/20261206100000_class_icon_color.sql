-- Teachers can give each class an emoji and a tile colour.
alter table public.classes
  add column if not exists icon text check (icon is null or char_length(icon) between 1 and 8),
  add column if not exists color text check (color is null or color in ('sky', 'amber', 'orange', 'emerald', 'rose', 'violet', 'pink', 'lime', 'teal', 'slate'));
