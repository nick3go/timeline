-- Expand the palette without changing existing events, passwords or API privileges.
begin;
alter table timeline_private.events drop constraint events_color_check;
alter table timeline_private.events add constraint events_color_check check (color in ('red','blue','green','amber','purple','teal','pink'));
do $palette$
declare definition text; old_palette text := '(''red'',''blue'',''green'',''amber'',''purple'')'; new_palette text := '(''red'',''blue'',''green'',''amber'',''purple'',''teal'',''pink'')';
begin
  definition := pg_get_functiondef('public.timeline_api(jsonb)'::regprocedure);
  if position(old_palette in definition)=0 then
    if position(new_palette in definition)=0 then raise exception 'Unexpected timeline color validator'; end if;
  else
    execute replace(definition,old_palette,new_palette);
  end if;
end $palette$;
notify pgrst, 'reload schema';
commit;
