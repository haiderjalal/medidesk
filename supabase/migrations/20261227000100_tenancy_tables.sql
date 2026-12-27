-- Phase 1: identity, tenants, access control, subscriptions and audit tables.
-- Policies and workflow functions are in the next two migrations, but RLS is
-- enabled here so that no table is ever exposed without it.

-- Supabase grants new public objects to the API roles by default. Turn that off:
-- every grant in this project is explicit.
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke execute on functions from anon, authenticated;
alter default privileges revoke execute on functions from public;

-- Not exposed through the Data API.
create schema if not exists private;
revoke all on schema private from public;

-- ---------------------------------------------------------------------------
-- Identity
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete restrict,
  full_name text not null default '' check (char_length(full_name) <= 120),
  email text,
  phone text check (char_length(phone) <= 20),
  avatar_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.platform_admins (
  user_id uuid primary key references public.profiles (id) on delete restrict,
  status text not null default 'active' check (status in ('active', 'revoked')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Clinics
-- ---------------------------------------------------------------------------
create table public.clinics (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 2 and 120),
  slug text not null unique
    check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 3 and 60)
    check (slug not in ('admin', 'api', 'app', 'auth', 'book', 'clinic', 'clinics',
                        'login', 'medidesk', 'platform', 'portal', 'register', 'support')),
  email text check (char_length(email) <= 254),
  phone text check (char_length(phone) <= 20),
  address text check (char_length(address) <= 300),
  city text check (char_length(city) <= 80),
  province text check (char_length(province) <= 80),
  country_code text not null default 'PK' check (country_code ~ '^[A-Z]{2}$'),
  timezone text not null default 'Asia/Karachi',
  currency text not null default 'PKR' check (currency ~ '^[A-Z]{3}$'),
  logo_path text,
  is_public boolean not null default false,
  status text not null default 'active' check (status in ('active', 'suspended')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.clinic_locations (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics (id) on delete restrict,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  address text check (char_length(address) <= 300),
  phone text check (char_length(phone) <= 20),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (clinic_id, id)
);

create table public.medical_specialties (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  code text not null unique,
  active boolean not null default true
);

create table public.clinic_specialties (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics (id) on delete restrict,
  specialty_id uuid not null references public.medical_specialties (id) on delete restrict,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (clinic_id, specialty_id)
);
create index clinic_specialties_specialty_idx on public.clinic_specialties (specialty_id);

-- ---------------------------------------------------------------------------
-- Roles, permissions, membership
-- ---------------------------------------------------------------------------
create table public.permissions (
  id uuid primary key default gen_random_uuid(),
  key text not null unique check (key ~ '^[a-z_]+(\.[a-z_]+)+$'),
  description text not null,
  -- A lapsed clinic becomes read-only: these permissions stop working until renewal.
  requires_active_subscription boolean not null
);

create table public.roles (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid references public.clinics (id) on delete restrict,
  key text not null check (key ~ '^[a-z0-9_]+$'),
  name text not null check (char_length(btrim(name)) between 2 and 60),
  is_system_role boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (is_system_role = (clinic_id is null)),
  unique nulls not distinct (clinic_id, key)
);

create table public.role_permissions (
  role_id uuid not null references public.roles (id) on delete cascade,
  permission_id uuid not null references public.permissions (id) on delete restrict,
  primary key (role_id, permission_id)
);
create index role_permissions_permission_idx on public.role_permissions (permission_id);

create table public.clinic_members (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics (id) on delete restrict,
  user_id uuid not null references public.profiles (id) on delete restrict,
  role_id uuid not null references public.roles (id) on delete restrict,
  status text not null default 'active' check (status in ('active', 'suspended', 'removed')),
  joined_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (clinic_id, user_id),
  unique (clinic_id, id)
);
create index clinic_members_user_idx on public.clinic_members (user_id);
create index clinic_members_role_idx on public.clinic_members (role_id);

create table public.member_permissions (
  clinic_id uuid not null,
  member_id uuid not null,
  permission_id uuid not null references public.permissions (id) on delete restrict,
  effect text not null check (effect in ('grant', 'deny')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (member_id, permission_id),
  foreign key (clinic_id, member_id) references public.clinic_members (clinic_id, id) on delete restrict
);
create index member_permissions_member_idx on public.member_permissions (clinic_id, member_id);
create index member_permissions_permission_idx on public.member_permissions (permission_id);

create table public.doctor_profiles (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null,
  user_id uuid not null,
  specialty_id uuid references public.medical_specialties (id) on delete restrict,
  registration_number text check (char_length(registration_number) <= 60),
  qualifications text check (char_length(qualifications) <= 300),
  signature_path text,
  is_public boolean not null default false,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (clinic_id, user_id),
  foreign key (clinic_id, user_id) references public.clinic_members (clinic_id, user_id) on delete restrict
);
create index doctor_profiles_specialty_idx on public.doctor_profiles (specialty_id);

create table public.clinic_invitations (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics (id) on delete restrict,
  email text not null check (email = lower(btrim(email)) and char_length(email) <= 254),
  role_id uuid not null references public.roles (id) on delete restrict,
  -- SHA-256 of the token. The token itself is shown once and never stored.
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  invited_by uuid not null references public.profiles (id) on delete restrict,
  expires_at timestamptz not null,
  accepted_at timestamptz,
  accepted_by uuid references public.profiles (id) on delete restrict,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index clinic_invitations_one_open_idx
  on public.clinic_invitations (clinic_id, email)
  where accepted_at is null and revoked_at is null;
create index clinic_invitations_role_idx on public.clinic_invitations (role_id);
create index clinic_invitations_invited_by_idx on public.clinic_invitations (invited_by);
create index clinic_invitations_accepted_by_idx on public.clinic_invitations (accepted_by);

-- ---------------------------------------------------------------------------
-- Subscriptions
-- ---------------------------------------------------------------------------
create table public.subscription_plans (
  id uuid primary key default gen_random_uuid(),
  key text not null unique,
  name text not null,
  price_minor bigint not null check (price_minor >= 0),
  currency text not null default 'PKR' check (currency ~ '^[A-Z]{3}$'),
  billing_interval text not null check (billing_interval in ('trial', 'month', 'year')),
  trial_days integer check (trial_days between 1 and 90),
  limits jsonb not null default '{}'::jsonb,
  features jsonb not null default '{}'::jsonb,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((billing_interval = 'trial') = (trial_days is not null))
);

create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics (id) on delete restrict,
  plan_id uuid not null references public.subscription_plans (id) on delete restrict,
  status text not null check (status in ('trialing', 'active', 'past_due', 'suspended', 'cancelled')),
  starts_at timestamptz not null default now(),
  expires_at timestamptz not null,
  provider_reference text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (clinic_id, id),
  check (expires_at > starts_at)
);
create unique index subscriptions_one_current_idx
  on public.subscriptions (clinic_id) where status <> 'cancelled';
create index subscriptions_plan_idx on public.subscriptions (plan_id);

create table public.subscription_events (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null,
  subscription_id uuid not null,
  event_type text not null,
  old_status text,
  new_status text,
  actor_id uuid,
  reason text,
  created_at timestamptz not null default now(),
  foreign key (clinic_id, subscription_id) references public.subscriptions (clinic_id, id) on delete restrict
);
create index subscription_events_subscription_idx on public.subscription_events (clinic_id, subscription_id);

-- ---------------------------------------------------------------------------
-- Audit, security and internal bookkeeping
-- ---------------------------------------------------------------------------
create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid references public.clinics (id) on delete restrict,
  actor_id uuid,
  action text not null,
  resource_type text not null,
  resource_id uuid,
  -- Identifiers and changed field names only. Never clinical or personal values.
  metadata jsonb not null default '{}'::jsonb,
  ip_address inet,
  request_id text,
  created_at timestamptz not null default now()
);
create index audit_logs_clinic_idx on public.audit_logs (clinic_id, created_at desc);

create table public.security_events (
  id uuid primary key default gen_random_uuid(),
  event_type text not null,
  actor_id uuid,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index security_events_created_idx on public.security_events (created_at desc);

create table public.rate_limits (
  key_hash text not null,
  window_start timestamptz not null,
  request_count integer not null default 1,
  primary key (key_hash, window_start)
);
create index rate_limits_window_idx on public.rate_limits (window_start);

create table public.clinic_counters (
  clinic_id uuid not null references public.clinics (id) on delete restrict,
  kind text not null check (kind in ('patient', 'invoice', 'prescription')),
  next_value bigint not null default 1 check (next_value > 0),
  primary key (clinic_id, kind)
);

-- Enable RLS on everything and remove any grant the platform applied.
do $$
declare t record;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t.tablename);
    execute format('revoke all on public.%I from public, anon, authenticated', t.tablename);
  end loop;
end $$;
