-- Starter CPE inventory from the CpE 361 manual (quantities set by the Admin later),
-- link existing experiment materials to it, and put CPE361 classes in the CPE lab.
insert into public.inventory_items (department_id, name, kind, unit)
select d.id, v.name, v.kind, v.unit
from public.departments d,
  (values
    ('Logic Lab / Digital Trainer', 'equipment', 'units'),
    ('Multitester', 'equipment', 'units'),
    ('Connectors', 'component', 'pcs'),
    ('7400 IC', 'component', 'pcs'),
    ('7402 IC', 'component', 'pcs'),
    ('7404 IC', 'component', 'pcs'),
    ('7408 IC', 'component', 'pcs'),
    ('7420 IC', 'component', 'pcs'),
    ('7432 IC', 'component', 'pcs'),
    ('7486 IC', 'component', 'pcs'),
    ('4001 CMOS IC', 'component', 'pcs')
  ) as v(name, kind, unit)
where d.code = 'CPE'
on conflict do nothing;

update public.classes set department_id = (select id from public.departments where code = 'CPE')
where department_id is null and subject_code ilike 'CPE%';

update public.experiment_materials m set item_id = i.id
from public.inventory_items i
where m.item_id is null and i.department_id = (select id from public.departments where code = 'CPE')
  and (lower(m.item_name) = lower(i.name)
    or (i.name = 'Connectors' and m.item_name ilike 'connectors%')
    or (i.name like '74__ IC' and m.item_name ilike '%(' || left(i.name, 4) || ')%')
    or (i.name = '4001 CMOS IC' and m.item_name ilike '4001%'));

update public.request_items ri set item_id = m.item_id
from public.material_requests r, public.experiment_materials m
where ri.item_id is null and r.id = ri.request_id and m.experiment_id = r.experiment_id
  and lower(m.item_name) = lower(ri.item_name) and m.item_id is not null;
