-- Contador de acessos da bancada (rodar uma vez em Supabase > SQL Editor, projeto educaweb-bancada-nivel)
create table if not exists public.acessos_dia (
  dia date primary key,
  n   bigint not null default 0
);
alter table public.acessos_dia enable row level security;

-- só o professor logado (authenticated) lê; ninguém escreve direto na tabela
drop policy if exists "professor le acessos" on public.acessos_dia;
create policy "professor le acessos" on public.acessos_dia for select to authenticated using (true);
grant select on public.acessos_dia to authenticated;   -- sem isto a leitura dá erro 403

-- o visitante só chama esta função: soma 1 no dia de hoje (fuso de Campo Grande)
create or replace function public.registrar_acesso()
returns void language sql security definer set search_path = public as $$
  insert into public.acessos_dia (dia, n)
  values ((now() at time zone 'America/Campo_Grande')::date, 1)
  on conflict (dia) do update set n = public.acessos_dia.n + 1;
$$;
revoke all on function public.registrar_acesso() from public;
grant execute on function public.registrar_acesso() to anon, authenticated;
