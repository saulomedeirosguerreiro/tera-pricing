-- Extensions needed across the schema: pgcrypto for gen_random_uuid()/digest() (invitation tokens).
create extension if not exists pgcrypto;
